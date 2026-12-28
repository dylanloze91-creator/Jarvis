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
  type Followed,
  type News,
  type PriceHistory,
  type ReportRow,
  type Settings,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

const MAX_VALUES = 30;
const CHECK_MS = 30 * 60_000;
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
  log?(line: string): void;
}

const SOURCE_DOWN = 'Je n’arrive pas à lire les cours en ce moment. Réessaie dans quelques minutes.';
const ORDINALS: ReadonlyArray<RegExp> = [/^(?:la |le )?(?:premiere?|1(?:er|ere)?)$/, /^(?:la |le )?(?:deuxieme|seconde?|2e?)$/, /^(?:la |le )?(?:troisieme|derniere?|3e?)$/];

export class BourseService {
  private state: State | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null;
  private question: { values: Followed[]; device: string; until: number } | null = null;

  constructor(private readonly deps: BourseDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.check().catch((error: unknown) => this.failed(error)), this.deps.checkMs ?? CHECK_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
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
    if (chosen) return this.follow(chosen);
    const order = readBourse(text);
    if (!order) return null;
    const options = signal ? { signal } : {};
    if (order.kind === 'liste') return this.list();
    if (order.kind === 'point') return this.report(signal);
    if (order.kind === 'cours') {
      const value: Followed = { ...order.crypto, kind: 'crypto' };
      const history = await this.read(value, options);
      return history ? quoteLine(value, history, new Date(this.now())) : SOURCE_DOWN;
    }
    if (order.kind === 'oublier') return this.forget(order.name, order.sure);
    // « Suis Airbus et le bitcoin » : chacune, si toutes se trouvent sans hésiter.
    const parts = order.name.split(/ et |, */).map((part) => part.trim()).filter(Boolean);
    if (parts.length > 1) {
      const all = await Promise.all(parts.map((part) => (this.deps.find ?? findValue)(part.replace(/^(?:l'|la |le |les )/i, ''), options).catch(() => null)));
      const sure = all.flatMap((one) => (one?.kind === 'trouve' && one.exact ? [one.value] : []));
      if (sure.length === parts.length) {
        const said: string[] = [];
        for (const value of sure) said.push(await this.follow(value));
        return said.join(' ');
      }
    }
    let found: Awaited<ReturnType<typeof findValue>>;
    try {
      found = await (this.deps.find ?? findValue)(order.name, options);
    } catch {
      return order.sure ? SOURCE_DOWN : null;
    }
    if (found.kind === 'rien') return order.sure ? `Je n’ai pas trouvé « ${order.name} » en bourse. Donne-moi son nom complet ou son symbole.` : null;
    if (found.kind === 'trouve' && found.exact) return this.follow(found.value);
    // « Suis Marie » : une société commence peut-être par ce nom, mais rien ne dit qu'il parle de bourse.
    if (!order.sure) return null;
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
    return asked.values.find((value) => companyKey(value.name) === said || value.symbol.toLowerCase() === said) ?? null;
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
    return `C’est fait, je suis ${value.name} (${value.symbol}${value.kind === 'crypto' ? ', en euros' : ''}).`;
  }

  private async forget(name: string, sure: boolean): Promise<string | null> {
    const { values } = await this.load();
    const crypto = knownCrypto(name);
    const key = companyKey(name);
    const match = (value: Followed): boolean => value.symbol === crypto?.symbol || value.symbol.toLowerCase() === name.toLowerCase() || companyKey(value.name) === key;
    const close = values.filter((value) => match(value));
    const found = close.length ? close : values.filter((value) => companyKey(value.name).startsWith(`${key} `));
    if (!found.length) return sure ? `Tu ne suivais pas ${name}.` : null;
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

  /** Toutes les trente minutes : le point du dimanche s'il est l'heure, et les alertes du jour. */
  async check(): Promise<void> {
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

/** Le dimanche dont le point est dû maintenant (« 2026-12-27 »), ou `null`. */
export function dueSunday(now: Date, hour: number): string | null {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay(), hour);
  const late = now.getTime() - at.getTime();
  if (late < 0 || late > LATE_HOURS * 3_600_000) return null;
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}
