/**
 * Les valeurs suivies (carte 09g). La liste reste dans `userData/bourse/suivi.json` : ni journal, ni ntfy,
 * ni réglages. Les chiffres viennent de Yahoo Finance et sont calculés par du code ; les raisons, d'un titre
 * d'article avec son lien. Aucun modèle, aucun compte, aucun ordre passé.
 */
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import {
  ALERT_ACTION,
  ALERT_CRYPTO,
  alertNews,
  companyKey,
  dayAlert,
  findValue,
  isNight,
  knownCrypto,
  knownValues,
  nightOf,
  pickReason,
  quoteLine,
  readBourse,
  readHistory,
  reportHeadline,
  reportNews,
  weekMove,
  weekReport,
  NOTHING_FOLLOWED,
  type Article,
  type BourseOrder,
  type FoundValue,
  type Followed,
  type News,
  type PriceHistory,
  type ReportRow,
  type Settings,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

const MAX_VALUES = 30;
const CHECK_MS = 30 * 60_000;
const FIRST_MS = 60_000;
const QUESTION_MS = 3 * 60_000;
/** Le PC était éteint dimanche soir : le point arrive encore le lendemain. */
const LATE_HOURS = 36;
export const REPORT_HOUR = 19;

const stateSchema = z.object({
  version: z.literal(1),
  values: z.array(z.object({ symbol: z.string().min(1).max(40), name: z.string().min(1).max(120), kind: z.enum(['action', 'crypto']), points: z.boolean().optional() })).max(MAX_VALUES),
  /** Le dimanche du dernier point donné tout seul. */
  reported: z.string().max(10).nullable(),
});
type State = z.infer<typeof stateSchema>;
const parse = jsonParser((data) => stateSchema.parse(data));

export interface BourseDeps {
  file(): string;
  settings(): Settings;
  /** Chef d'orchestre allumé : sans lui, rien n'est lu. */
  on(): boolean;
  /** « Prendre les devants » est allumé : sans lui, ni point du dimanche ni alerte. */
  tells(): boolean;
  news(news: News): Promise<void>;
  /** Titres de la semaine. */
  articles(query: string, signal: AbortSignal): Promise<Article[]>;
  find?: typeof findValue;
  read?: typeof readHistory;
  now?(): number;
  checkMs?: number;
  firstMs?: number;
  log?(line: string): void;
}

const SOURCE_DOWN = 'Je n’arrive pas à lire les cours en ce moment. Réessaie dans quelques minutes.';
const ORDINALS: ReadonlyArray<RegExp> = [/^(?:la |le )?(?:premiere?|1(?:er|ere)?)$/, /^(?:la |le )?(?:deuxieme|seconde?|2e?)$/, /^(?:la |le )?(?:troisieme|derniere?|3e?)$/];

export class BourseService {
  private state: State | null = null;
  private checking: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null;
  private question: { values: Followed[]; device: string; until: number } | null = null;

  constructor(private readonly deps: BourseDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** Premier contrôle une minute après le démarrage, puis toutes les trente minutes. */
  start(): void {
    this.stop();
    this.arm(this.deps.firstMs ?? FIRST_MS);
  }

  /** Sortie de veille : l'heure du point est peut-être passée. */
  resync(): void {
    if (this.timer) this.arm(this.deps.firstMs ?? FIRST_MS);
  }

  private arm(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    const timer = setTimeout(() => {
      void this.check()
        .catch((error: unknown) => this.failed(error))
        .finally(() => {
          if (this.timer === timer) this.arm(this.deps.checkMs ?? CHECK_MS);
        });
    }, ms);
    timer.unref?.();
    this.timer = timer;
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Jamais le nom d'une valeur dans un journal. */
  private failed(error: unknown): void {
    this.deps.log?.(`[bourse] contrôle non fait (${error instanceof Error ? error.name : 'erreur'}).`);
  }

  private async load(): Promise<State> {
    if (this.state) return this.state;
    // Fichier occupé : l'erreur remonte, une liste vide ne s'écrit jamais par-dessus la vraie.
    const read = await readStateFile(this.deps.file(), parse);
    return (this.state = read.status === 'ok' || read.status === 'restored' ? read.value : { version: 1, values: [], reported: null });
  }

  /** Une écriture à la fois ; la mémoire ne change que si le disque a suivi. */
  private change(edit: (state: State) => State): Promise<void> {
    const work = this.queue.then(async () => {
      const next = edit(await this.load());
      await mkdir(dirname(this.deps.file()), { recursive: true });
      await writeStateFile(this.deps.file(), JSON.stringify(next, null, 2), { parse });
      this.state = next;
    });
    this.queue = work.catch(() => undefined);
    return work;
  }

  /** `null` : la phrase n'est pas pour la bourse, elle suit son chemin. */
  async answer(text: string, device = 'fenetre', signal?: AbortSignal): Promise<string | null> {
    if (!this.deps.on()) return null;
    const chosen = this.chosen(text, device);
    const order = chosen ? null : readBourse(text);
    if (!chosen && !order) return null;
    try {
      return chosen ? await this.follow(chosen) : await this.obey(order!, device, signal ? { signal } : {});
    } catch (error) {
      if (signal?.aborted) throw error;
      this.failed(error);
      return 'Je n’arrive pas à lire ta liste de valeurs en ce moment. Réessaie dans quelques instants.';
    }
  }

  private async obey(order: BourseOrder, device: string, options: { signal?: AbortSignal }): Promise<string | null> {
    switch (order.kind) {
      case 'liste':
        return this.list();
      case 'point':
        return this.report(options.signal);
      case 'cours': {
        const value: Followed = { ...order.crypto, kind: 'crypto' };
        const history = await this.read(value, options);
        return history ? quoteLine(value, history, new Date(this.now())) : SOURCE_DOWN;
      }
      case 'oublier':
        return this.forgetAll(order.name, order.sure);
      case 'suivre':
        return this.followAll(order.name, order.sure, device, options);
    }
  }

  /**
   * Une phrase qui ne parle pas clairement de bourse (« suis Marie ») n'appelle jamais la source : seul un
   * nom connu compte. `null` : pas pour la bourse.
   */
  private async resolve(name: string, sure: boolean, options: { signal?: AbortSignal }): Promise<FoundValue | 'panne' | null> {
    if (!sure && !knownCrypto(name) && !knownValues(name).length) return null;
    return (this.deps.find ?? findValue)(name, options).catch(() => 'panne' as const);
  }

  private async followAll(name: string, sure: boolean, device: string, options: { signal?: AbortSignal }): Promise<string | null> {
    const parts = splitNames(name);
    if (parts.length > 1) {
      // « Procter et Gamble » : un seul nom, si la source le connaît tel quel.
      const joined = sure && !parts.some((part) => knownCrypto(part) || knownValues(part).length) ? await this.resolve(name, true, options) : null;
      if (joined === 'panne') return SOURCE_DOWN;
      if (joined?.kind === 'trouve' && joined.exact) return this.follow(joined.value);
      // « … et dis-moi l'heure » n'est pas un nom : rien ne part chez la source.
      const found = await Promise.all(parts.map(async (part) => ({ part, found: await this.resolve(part, sure && !REQUEST.test(part), options) })));
      if (found.some((one) => one.found)) {
        const said: string[] = [];
        for (const one of found) {
          if (one.found === 'panne') said.push(`Pour ${one.part}, je n’arrive pas à joindre la source des cours.`);
          else if (one.found?.kind === 'trouve' && one.found.exact) said.push(await this.follow(one.found.value));
          else if (one.found) said.push(`Pour ${one.part}, je n’ai pas trouvé une valeur sûre : redis « suis l’action ${one.part} ».`);
          else said.push(`Je n’ai pas traité « ${one.part} » : redis-le à part${REQUEST.test(one.part) ? '' : `, ou « suis l’action ${one.part} » si c’en est une`}.`);
        }
        return said.join(' ');
      }
    }
    const found = await this.resolve(name, sure, options);
    if (!found) {
      // Il s'en sert déjà et le nom a sa majuscule : dire comment faire vaut mieux que laisser croire que c'est fait.
      return (await this.load()).values.length && /^\p{Lu}/u.test(name) ? `Je ne connais pas ${name} en bourse. Si c’est une action, dis « suis l’action ${name} ».` : null;
    }
    if (found === 'panne') return SOURCE_DOWN;
    if (found.kind === 'rien') return `Je n’ai pas trouvé « ${name} » en bourse. Donne-moi son nom complet ou son symbole.`;
    if (found.kind === 'trouve' && found.exact) return this.follow(found.value);
    const values = found.kind === 'choix' ? found.values : [found.value];
    this.question = { values, device, until: this.now() + QUESTION_MS };
    const names = values.map((value) => `${value.name} (${value.symbol})`);
    return names.length === 1 ? `Tu veux dire ${names[0]} ?` : `Laquelle : ${names.slice(0, -1).join(', ')} ou ${names.at(-1)} ?`;
  }

  /** La réponse à « Laquelle ? », sur le même appareil. Toute autre phrase efface la question. */
  private chosen(text: string, device: string): Followed | null {
    const asked = this.question;
    if (!asked || asked.device !== device) return null;
    this.question = null;
    if (asked.until < this.now()) return null;
    const said = companyKey(text.replace(/[.!?]+\s*$/, ''));
    if (asked.values.length === 1 && /^(?:oui|ouais|ok|c'est ca|exactement|voila)(?:[ ,].*)?$/.test(said)) return asked.values[0]!;
    const place = ORDINALS.findIndex((one) => one.test(said));
    if (place >= 0) return asked.values[/derniere?$/.test(said) ? asked.values.length - 1 : place] ?? null;
    const symbol = text.replace(/[.!?\s]+$/, '').trim().toLowerCase();
    const exact = asked.values.find((value) => companyKey(value.name) === said || value.symbol.toLowerCase() === symbol);
    // « Aviation » : un mot qu'une seule des deux porte.
    const partial = asked.values.filter((value) => said.length > 2 && ` ${companyKey(value.name)} `.includes(` ${said} `));
    return exact ?? (partial.length === 1 ? partial[0]! : null);
  }

  private async follow(value: Followed): Promise<string> {
    const { values } = await this.load();
    if (values.some((one) => one.symbol === value.symbol)) return `Tu suis déjà ${value.name}.`;
    if (values.length >= MAX_VALUES) return `Ta liste est pleine (${MAX_VALUES} valeurs). Dis « ne suis plus » et un nom pour faire de la place.`;
    try {
      await this.change((state) => ({ ...state, values: [...state.values, value] }));
    } catch {
      return `Je n’ai pas pu enregistrer ${value.name} : le disque a refusé.`;
    }
    const done = `C’est fait, je suis ${value.name} (${value.symbol}${value.kind === 'crypto' ? ', en euros' : ''}).`;
    return values.length || this.deps.tells() ? done : `${done} Demande-moi « point bourse » quand tu veux. Pour le point du dimanche et les alertes, allume « Prendre les devants » dans Réglages → Parler à Jarvis → Initiative.`;
  }

  private async forgetAll(name: string, sure: boolean): Promise<string | null> {
    const parts = splitNames(name);
    if (parts.length < 2) return this.forget(name, sure);
    const said = await parts.reduce<Promise<Array<string | null>>>(async (before, part) => [...(await before), await this.forget(part, sure)], Promise.resolve([]));
    if (said.every((one) => one === null)) return null;
    return said.map((one, index) => one ?? `Tu ne suivais pas ${parts[index]}.`).join(' ');
  }

  private async forget(name: string, sure: boolean): Promise<string | null> {
    const { values } = await this.load();
    const crypto = knownCrypto(name);
    const known = knownValues(name);
    const key = companyKey(name);
    const match = (value: Followed): boolean => value.symbol === crypto?.symbol || known.some((one) => one.symbol === value.symbol) || value.symbol.toLowerCase() === name.toLowerCase() || companyKey(value.name) === key;
    const close = values.filter((value) => match(value));
    const found = close.length ? close : values.filter((value) => ` ${companyKey(value.name)} `.includes(` ${key} `));
    // Un mot du nom ne suffit pas pour retirer : « France » n'est pas Air France, ni « bitcoin » Bitcoin Cash.
    if (!close.length && found.length === 1 && (crypto || !companyKey(found[0]!.name).startsWith(`${key} `))) return `Tu ne suis pas ${name}, mais ${found[0]!.name}. Pour l’enlever, dis « ne suis plus ${found[0]!.name} ».`;
    if (!found.length) return sure || known.length ? `Tu ne suivais pas ${name}.` : null;
    if (found.length > 1) return `Laquelle : ${found.map((value) => value.name).join(' ou ')} ? Redis-le avec son nom entier.`;
    try {
      await this.change((state) => ({ ...state, values: state.values.filter((one) => one.symbol !== found[0]!.symbol) }));
    } catch {
      return `Je n’ai pas pu retirer ${found[0]!.name} : le disque a refusé.`;
    }
    return `C’est fait, je ne suis plus ${found[0]!.name}.`;
  }

  private async list(): Promise<string> {
    const { values } = await this.load();
    if (!values.length) return NOTHING_FOLLOWED;
    const names = values.map((value) => value.name);
    return `Tu suis ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`}.`;
  }

  private read(value: Followed, options: { signal?: AbortSignal } = {}): Promise<PriceHistory | null> {
    return (this.deps.read ?? readHistory)(value, options).catch(() => null);
  }

  private async rows(signal?: AbortSignal): Promise<ReportRow[]> {
    const { values } = await this.load();
    const now = this.now();
    return Promise.all(
      values.map(async (value) => {
        const history = await this.read(value, signal ? { signal } : {});
        const week = history ? weekMove(history) : null;
        if (!week) return { value, history, reason: null };
        const timeout = AbortSignal.timeout(8_000);
        const articles = await this.deps
          .articles(value.kind === 'crypto' ? value.name : `${value.name} bourse`, signal ? AbortSignal.any([signal, timeout]) : timeout)
          .catch(() => []);
        return { value, history, reason: pickReason(value.name, week.percent, articles, now) };
      }),
    );
  }

  private async report(signal?: AbortSignal): Promise<string> {
    const rows = await this.rows(signal);
    if (rows.length && rows.every((row) => !row.history)) return SOURCE_DOWN;
    return weekReport(rows, new Date(this.now()));
  }

  /** Un contrôle à la fois : deux en même temps donneraient deux points. */
  check(): Promise<void> {
    return (this.checking ??= this.checkNow().finally(() => (this.checking = null)));
  }

  /** Toutes les trente minutes : le point du dimanche s'il est l'heure, et les alertes du jour. */
  private async checkNow(): Promise<void> {
    if (!this.deps.on() || !this.deps.tells()) return;
    const { values, reported } = await this.load();
    if (!values.length) return;
    const now = this.now();
    const settings = this.deps.settings();
    const { report, reportHour = REPORT_HOUR, alerts, alertAction = ALERT_ACTION, alertCrypto = ALERT_CRYPTO } = settings.bourse ?? {};
    const sunday = report === false ? null : dueSunday(new Date(now), reportHour);
    if (sunday && sunday !== reported) {
      const rows = await this.rows();
      const headline = reportHeadline(rows);
      // Source en panne : on réessaie dans une demi-heure.
      if (headline) {
        await this.change((state) => ({ ...state, reported: sunday }));
        await this.deps.news(reportNews(sunday, headline, weekReport(rows, new Date(now)), now));
      }
    }
    if (alerts === false || isNight(new Date(now), nightOf(settings))) return;
    for (const value of values) {
      const history = await this.read(value);
      const alert = history ? dayAlert(value, history, { action: alertAction, crypto: alertCrypto }, now) : null;
      if (history && alert) await this.deps.news(alertNews(value, alert, history.asOf, now));
    }
  }
}

/** Une autre demande jointe à la phrase, pas un nom. */
const REQUEST = /^(?:dis|donne|mets|fais|lance|ouvre|ferme|montre|cherche|envoie|rappelle|ajoute|enleve|enlève|coupe|baisse|monte|allume|eteins|éteins|joue|explique|arrete|arrête|quelle?|combien|comment)(?:$|[ -])/i;

/** « Airbus, LVMH et le bitcoin » : trois noms. */
function splitNames(name: string): string[] {
  return name
    .split(/ et |, */)
    .map((part) => part.replace(/^(?:l[’']action |la |le |les )/i, '').trim())
    .filter(Boolean);
}

/** Le dimanche dont le point est dû maintenant (« 2026-12-27 »), ou `null`. */
export function dueSunday(now: Date, hour: number): string | null {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay(), hour);
  const late = now.getTime() - at.getTime();
  if (late < 0 || late > LATE_HOURS * 3_600_000) return null;
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}
