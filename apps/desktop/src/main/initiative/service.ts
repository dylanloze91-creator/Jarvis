/**
 * « Prendre les devants » (outils manquants, lot 6) — la seule porte de sortie de ce que Jarvis dit sans
 * qu'on le lui demande. Les sources donnent des nouvelles (`print`, `workDone`) ; ici on les garde sur le
 * disque, on attend le bon moment (`decideNews`, dans le cœur) et on choisit la sortie : à la maison,
 * une enceinte ou la fenêtre ; dehors, une notification. Aucun modèle.
 *
 * `userData/initiative/etat.json` est écrit **avant** de parler : après un redémarrage ou un réveil du
 * PC, une nouvelle peut manquer, jamais se répéter.
 */
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  addNews,
  ANSWER_TTL_MS,
  decideNews,
  dropNews,
  emptyInitiativeState,
  groupNews,
  initiativeLevel,
  initiativeOn,
  initiativeStateSchema,
  isNight,
  LEAVING_GRACE_MS,
  livingNews,
  markReturn,
  markTold,
  NEXT_PRINT_QUESTION,
  NEXT_PRINT_REQUEST,
  NEXT_PRINT_SPEAKER,
  newsWanted,
  nightOf,
  printNews,
  readInitiative,
  readYesNo,
  returnDue,
  returnFits,
  returnLine,
  toPhrase,
  trimState,
  whatsNew,
  workNews,
  type AnsweredTurn,
  type ChatDevice,
  type DayFacts,
  type FinishedWork,
  type InitiativeOrder,
  type InitiativeState,
  type News,
  type NewsSort,
  type NtfyMessage,
  type PhoneNotification,
  type PrintEvent,
  type Settings,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import { AnswerTokens } from './questions.js';

/** Une minuterie longue ne survit ni à une veille ni à un changement d'heure : on revient voir. */
const MAX_SLEEP_MS = 10 * 60_000;
/** Une discussion vient de finir : il en est peut-être encore à lire ou à écouter la réponse. */
export const NEWS_AFTER_TALK_MS = 30_000;
/** Aucun téléphone n'a reçu la notification : nouvel essai. */
const RETRY_MS = 10 * 60_000;
/** « Tais-toi avec ça » parle de la nouvelle qu'il vient d'entendre. */
const JUST_TOLD_MS = 10 * 60_000;
/** Le « oui » d'un bouton part aussitôt : passé ce délai, il s'est perdu en route. */
const CLAIM_MS = 10_000;
const PUSH_KEEP_SECONDS = 12 * 3600;

const parse = jsonParser((data) => initiativeStateSchema.parse(data));

/** Une ligne dans la discussion de la fenêtre. */
export interface NewsLine {
  id: string;
  title: string;
  text: string;
  /** Ce qui se lit à voix haute, quand c'est plus court que ce qui s'écrit. */
  aloud?: string;
  /** Déjà dite ailleurs (une enceinte, le téléphone) : écrite, pas dite. */
  mute: boolean;
  /** Elle attend un « oui » ou un « non ». */
  asks: boolean;
}

export interface InitiativeDeps {
  file(): string;
  settings(): Settings;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  /** Listes, rappels, et ce qui attend sa réponse. */
  facts(): Promise<DayFacts>;
  /** Une discussion, une dictée ou une lecture est en cours. */
  busy(): boolean;
  /** Une autre pièce attend dans la file, et l'imprimante est libre. */
  nextPrint(): Promise<boolean>;
  /** Le téléphone peut lancer une impression (réglage de l'atelier 3D) et la page est ouverte au téléphone. */
  phoneMayPrint(): boolean;
  /** L'adresse Tailscale de la page du téléphone ; `null` : pas de lien de réponse. */
  phoneOrigin(): Promise<string | null>;
  window(line: NewsLine): void;
  /** La fenêtre est à l'écran. */
  windowSeen(): boolean;
  /** L'enceinte de la pièce où il est, sinon celle des annonces. `false` : aucune ne répond. */
  speaker(text: string): Promise<boolean>;
  /** Une notification sur les téléphones reliés. `false` : aucun ne l'a reçue. */
  push(notification: PhoneNotification): Promise<boolean>;
  /** `null` : pas d'adresse réglée. */
  ntfy(message: NtfyMessage): Promise<boolean | null>;
  /** Un téléphone peut-il recevoir quelque chose ? */
  phoneReachable(): Promise<boolean>;
  /** Le mode vient de changer : les écrans se mettent à jour. */
  changed?(): void;
  now?(): number;
  setTimer?(work: () => void, ms: number): unknown;
  clearTimer?(timer: unknown): void;
  log?(line: string): void;
}

export interface InitiativeView {
  on: boolean;
  away: boolean;
  since: number;
  /** La question qui attend, pour la page du téléphone. `ready` : « oui » a déjà été dit dans la notification. */
  question: { text: string; ready: boolean } | null;
}

interface OpenQuestion {
  /** La nouvelle qui la pose (`NewsLine.id`). */
  id: string;
  text: string;
  request: string;
  expiresAt: number;
  ready: boolean;
  /** Il a touché un bouton de cette question : le « oui » qui arrive est pour elle, sans doute possible. */
  claimedAt?: number;
}

export interface FinishedTurn extends AnsweredTurn {
  conversationId?: string;
  device?: ChatDevice;
}

const SORT_NAMES: Record<NewsSort, string> = { impression: 'la fin des impressions', travail: 'la fin des longs travaux', taches: 'ce qui traîne sur ta liste', bourse: 'le point de la semaine et les alertes de bourse' };
const WHERE = 'dans Réglages → Parler → Initiative';
const NOWHERE_TO_WRITE =
  'Aucun téléphone ne reçoit mes notifications : je garde les nouvelles pour ton retour, et tes rappels ne sonneront que sur le PC. ' +
  'Pour les recevoir : sur ton téléphone, ouvre la page de Jarvis, ⚙, « Ce téléphone », puis « Activer les notifications ». ' +
  'Téléphone pas encore relié ? Sur le PC : Réglages → Téléphone.';
const AWAY_HELLO = 'Mode dehors : je te préviens ici.';
const AWAY_HELLO_TTL_SECONDS = 600;

export class InitiativeService {
  private state: InitiativeState | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private timer: unknown = null;
  private started = false;
  private question: OpenQuestion | null = null;
  private readonly tokens: AnswerTokens;
  private retryAt = 0;

  constructor(private readonly deps: InitiativeDeps) {
    this.tokens = new AnswerTokens(() => this.now());
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  on(): boolean {
    return initiativeOn(this.deps.settings());
  }

  /** Dehors, les enceintes se taisent : lu à chaque rappel, sans attendre le disque. */
  away(): boolean {
    return this.on() && this.state?.mode.away === true;
  }

  /** `firstMs` : au démarrage de Jarvis, laisser la fenêtre et les enceintes revenir. */
  async start(firstMs = 0): Promise<void> {
    await this.serial(() => this.load()).catch((error: unknown) => this.failed('état non lu', error));
    this.started = true;
    this.arm(firstMs);
  }

  stop(): void {
    this.started = false;
    this.disarm();
  }

  /** Réglages enregistrés, sortie de veille : regarder tout de suite. */
  sync(): void {
    if (this.started) this.arm(0);
  }

  /** Rend la main quand le travail en cours est fini (essais). */
  async idle(): Promise<void> {
    let seen: unknown;
    do {
      seen = this.queue;
      await this.queue;
    } while (seen !== this.queue);
  }

  /* ---------------------------------------------------------------- */
  /* Les nouvelles qui arrivent                                          */
  /* ---------------------------------------------------------------- */

  async print(event: PrintEvent): Promise<void> {
    if (!this.on() || !newsWanted(this.deps.settings(), 'impression')) return;
    // Il a repris, relancé ou annulé l'impression : sa pause n'est plus une nouvelle.
    if (event.kind === 'reprise' || event.kind === 'annulee' || event.kind === 'commencee') {
      return this.update((state) => dropNews(state, (one) => one.what.about === 'impression' && one.what.event === 'en-pause'));
    }
    await this.add(printNews(event, false, this.now()));
  }

  /**
   * Un travail de plus de trois minutes. Une nouvelle seulement s'il n'a pas vu la réponse arriver :
   * fenêtre cachée, page du téléphone fermée (`gone`), ou demande faite à une enceinte. Siri a déjà sa notification.
   */
  async workDone({ device, gone, ...work }: FinishedWork & { device?: ChatDevice; gone: boolean }): Promise<void> {
    const kind = device?.kind ?? 'fenetre';
    const there = kind === 'siri' || (kind === 'telephone' && !gone) || (kind === 'fenetre' && this.deps.windowSeen());
    if (there || !this.on() || !newsWanted(this.deps.settings(), 'travail')) return;
    await this.add(workNews(work));
  }

  /** Une nouvelle toute faite : une valeur suivie qui bouge, le point de la semaine (`bourse/service.ts`). */
  async told(news: News): Promise<void> {
    if (this.on() && newsWanted(this.deps.settings(), news.sort)) await this.add(news);
  }

  /**
   * Le topo de l'équipe (carte 11c) : une case à part, qui vaut même si les autres nouvelles sont coupées et
   * même la nuit, à l'heure choisie. Par ntfy seulement, jamais une enceinte.
   */
  async teamBrief(title: string, text: string): Promise<boolean> {
    if (this.deps.settings().initiative?.topo !== true) return false;
    const open = await this.deps.phoneOrigin().catch(() => null);
    return (await this.deps.ntfy({ title, text, topo: { open } })) === true;
  }

  private async add(news: News | null): Promise<void> {
    if (!news) return;
    await this.update((state) => addNews(state, news));
    this.sync();
  }

  /* ---------------------------------------------------------------- */
  /* Dire, attendre ou se taire                                          */
  /* ---------------------------------------------------------------- */

  private disarm(): void {
    if (this.timer !== null) (this.deps.clearTimer ?? ((timer) => clearTimeout(timer as NodeJS.Timeout)))(this.timer);
    this.timer = null;
  }

  private arm(ms: number): void {
    this.disarm();
    const set =
      this.deps.setTimer ??
      ((work: () => void, after: number) => {
        const timer = setTimeout(work, after);
        timer.unref?.();
        return timer;
      });
    this.timer = set(() => {
      this.timer = null;
      void this.tick();
    }, Math.min(Math.max(ms, 0), MAX_SLEEP_MS));
  }

  /** Regarde s'il faut parler. Public pour les essais. */
  async tick(): Promise<void> {
    if (!this.started || !this.on()) return;
    const claimed = await this.serial(async () => {
      const before = await this.load();
      const now = this.now();
      // Dehors sans téléphone : personne ne l'entendrait. Elle attend son retour.
      if (!livingNews(before, this.moment(now)).length || (before.mode.away && !(await this.deps.phoneReachable()))) return null;
      if (this.retryAt > now) return this.later(this.retryAt - now);
      const decision = decideNews(before, { ...this.moment(now), busy: this.deps.busy() });
      if (decision.kind === 'rien') return null;
      if (decision.kind === 'attendre') return this.later(decision.until - now);
      await this.save(markTold(before, decision.news, now));
      return { before, now, news: decision.news };
    }).catch((error: unknown) => this.failed('nouvelle non dite', error));
    if (!claimed) return;
    const { before, now, news } = claimed;
    const out = await this.deliver(news, now).catch((error: unknown) => {
      this.failed('nouvelle non partie', error);
      return false;
    });
    if (out) {
      this.later(0);
      return;
    }
    // Rien n'est parti : elle n'a pas été dite.
    this.retryAt = now + RETRY_MS;
    const ids = new Set(news.map((one) => one.id));
    await this.update((state) => ({
      ...state,
      pending: [...news, ...state.pending],
      told: state.told.filter((one) => !ids.has(one.id)),
      spokenAt: before.spokenAt,
      last: before.last,
    }));
    this.later(RETRY_MS);
  }

  private later(ms: number): null {
    if (this.started) this.arm(ms);
    return null;
  }

  private moment(now: number): { now: Date; level: ReturnType<typeof initiativeLevel>; night: ReturnType<typeof nightOf>; wanted: (sort: NewsSort) => boolean } {
    const settings = this.deps.settings();
    return { now: new Date(now), level: initiativeLevel(settings), night: nightOf(settings), wanted: (sort) => newsWanted(settings, sort) };
  }

  /** `false` : personne ne l'a reçue. */
  private async deliver(news: readonly News[], now: number): Promise<boolean> {
    const finished = news.some((one) => one.what.about === 'impression' && one.what.event === 'finie');
    const next = finished && (await this.deps.nextPrint().catch(() => false));
    const fresh = news.map((one) =>
      one.what.about === 'impression' ? { ...one, what: { ...one.what, next: next && one.what.event === 'finie' } } : one,
    );
    const { text, written, neutral, asks } = groupNews(fresh, new Date(now));
    const id = `nouvelle-${now.toString(36)}`;
    const title = fresh.some((one) => one.sort === 'impression') ? 'Imprimante' : fresh.every((one) => one.sort === 'bourse') ? 'Bourse' : 'Jarvis';
    const asked = asks ? `${text} ${NEXT_PRINT_QUESTION}` : text;
    // Le point de la semaine s'écrit en entier dans la fenêtre ; à voix haute, sa première phrase.
    const inWindow = asks ? `${written} ${NEXT_PRINT_QUESTION}` : written;
    if (!this.state?.mode.away) {
      const spoken = await this.deps.speaker(asks ? `${text} ${NEXT_PRINT_SPEAKER}` : text).catch(() => false);
      this.deps.window({ id, title, text: inWindow, ...(inWindow === asked ? {} : { aloud: asked }), mute: spoken, asks });
      if (asks) this.ask(id, asked, now);
      return true;
    }
    const phoneAsks = asks && this.deps.phoneMayPrint();
    // Une seule notification. La page du téléphone d'abord : ntfy dit « reçu » même sans aucun abonné.
    let sent = await this.deps.push({ title, body: phoneAsks ? asked : text, tag: id, ttlSeconds: PUSH_KEEP_SECONDS, url: '/#nouvelles' }).catch(() => false);
    if (!sent) {
      const origin = phoneAsks ? await this.deps.phoneOrigin().catch(() => null) : null;
      const token = origin ? this.tokens.issue() : null;
      sent = Boolean(
        await this.deps
          .ntfy({ title: 'Jarvis', text: phoneAsks ? `${neutral} ${NEXT_PRINT_QUESTION}` : neutral, ...(origin && token ? { answer: { origin, token } } : {}) })
          .catch(() => false),
      );
      if (!sent) this.tokens.clear();
    }
    if (!sent) return false;
    if (phoneAsks) this.ask(id, asked, now);
    this.deps.window({ id, title, text: phoneAsks ? inWindow : written, mute: true, asks: phoneAsks });
    return true;
  }

  private ask(id: string, text: string, now: number): void {
    this.question = { id, text, request: NEXT_PRINT_REQUEST, expiresAt: now + ANSWER_TTL_MS, ready: false };
    this.deps.changed?.();
  }

  private openQuestion(): OpenQuestion | null {
    if (this.question && this.question.expiresAt <= this.now()) this.question = null;
    return this.question;
  }

  /* ---------------------------------------------------------------- */
  /* Ce qu'il dit à Jarvis                                               */
  /* ---------------------------------------------------------------- */

  /**
   * Le message répond-il à la question d'une nouvelle ? Une seule question, dix minutes ; toute autre
   * phrase l'efface (`null` : une photo). `asksHere` : Jarvis a aussi une question sur cet appareil, qui
   * passe avant, sauf si l'utilisateur a touché un bouton de la nouvelle.
   */
  reply(text: string | null, device: ChatDevice | undefined, asksHere = false): { request: string } | { text: string } | null {
    const asked = this.asking(device) ? this.openQuestion() : null;
    if (!asked) return null;
    const answer = text === null ? null : readYesNo(text);
    if (answer !== null && asksHere && this.now() - (asked.claimedAt ?? -Infinity) > CLAIM_MS) return null;
    this.close();
    if (answer === null) return null;
    return answer ? { request: asked.request } : { text: 'D’accord, la file attend.' };
  }

  /** Une question attend, et cet appareil peut y répondre : une enceinte ou Siri ne l'ont jamais posée. */
  asking(device: ChatDevice | undefined): boolean {
    return device?.kind !== 'enceinte' && device?.kind !== 'siri' && this.on() && this.openQuestion() !== null;
  }

  /** Un bouton « Oui » ou « Non » est touché. `false` : la question n'attend plus, il ne faut rien envoyer. */
  claim(id?: string): boolean {
    const asked = this.on() ? this.openQuestion() : null;
    if (!asked || (id !== undefined && asked.id !== id)) return false;
    asked.claimedAt = this.now();
    return true;
  }

  private close(): void {
    this.question = null;
    this.tokens.clear();
    this.deps.changed?.();
  }

  /** Une phrase sur les initiatives de Jarvis. `null` : elle suit son chemin. */
  async answer(text: string, device: ChatDevice | undefined): Promise<string | null> {
    if (!this.on()) return null;
    const order = readInitiative(text);
    return order ? this.obey(order, device) : null;
  }

  private async obey(order: InitiativeOrder, device: ChatDevice | undefined): Promise<string | null> {
    switch (order.kind) {
      case 'mode':
        return this.setMode(order.away, device);
      case 'quel-mode':
        return (await this.current()).mode.away
          ? 'Je te crois dehors : mes nouvelles vont sur ton téléphone. Dis « je suis rentré » pour repasser en mode maison.'
          : 'Je te crois à la maison : mes nouvelles se disent à voix haute. Dis « je sors » pour les recevoir sur ton téléphone.';
      case 'neuf':
        return this.whatsNew();
      case 'rappels':
        return 'Les rappels, minuteurs et réveils que tu poses sonnent toujours. Pour en enlever un, dis « annule le rappel » avec son nom.';
      case 'annonces':
        return this.announcements(order.sort, order.on, order.part);
    }
  }

  /** Le point de la semaine et les alertes se coupent chacun, ou ensemble. */
  private async stocks(parts: ReadonlyArray<'report' | 'alerts'>, on: boolean): Promise<string> {
    const what = parts.length > 1 ? SORT_NAMES.bourse : parts[0] === 'report' ? 'le point bourse du dimanche' : 'les alertes de bourse';
    const done = (): boolean => parts.every((part) => (this.deps.settings().bourse?.[part] !== false) === on);
    if (done()) return on ? `C’est déjà le cas : je t’annonce ${what}.` : `C’est déjà coupé : je n’annonce pas ${what}.`;
    await this.deps.saveSettings({ bourse: { ...this.deps.settings().bourse, ...Object.fromEntries(parts.map((part) => [part, on])) } });
    if (!done()) return `Le réglage n’a pas pu être enregistré. Change-le ${WHERE}.`;
    return on ? `D’accord, je t’annoncerai ${what}.` : `D’accord, je n’annonce plus ${what}. Ça se remet ${WHERE}.`;
  }

  private async announcements(sort: NewsSort | null, on: boolean, part?: 'report' | 'alerts'): Promise<string | null> {
    const { last } = await this.current();
    const which = sort ?? (last && this.now() - last.at <= JUST_TOLD_MS ? last.sort : null);
    if (!which) return null;
    if (which === 'bourse') return this.stocks(part ? [part] : ['report', 'alerts'], on);
    const settings = this.deps.settings();
    if (newsWanted(settings, which) === on) return on ? `C’est déjà le cas : je t’annonce ${SORT_NAMES[which]}.` : `C’est déjà coupé : je n’annonce pas ${SORT_NAMES[which]}.`;
    const patch: Partial<Settings> =
      which === 'impression'
        ? { printer: { ...settings.printer, announce: on } }
        : { initiative: { ...settings.initiative, [which === 'travail' ? 'longWork' : 'tasks']: on } };
    await this.deps.saveSettings(patch);
    if (newsWanted(this.deps.settings(), which) !== on) return `Le réglage n’a pas pu être enregistré. Change-le ${WHERE}.`;
    return on ? `D’accord, je t’annoncerai ${SORT_NAMES[which]}.` : `D’accord, je n’annonce plus ${SORT_NAMES[which]}. Ça se remet ${WHERE}.`;
  }

  /** Maison ou dehors, dit par lui, par le bouton du téléphone ou les réglages. */
  async setMode(away: boolean, device?: ChatDevice): Promise<string> {
    const now = this.now();
    let same = false;
    await this.update((state) => {
      same = state.mode.away === away;
      // « Je sors » redit repart de maintenant : la phrase d'après ne le fait pas rentrer.
      return same && !away ? state : { ...state, mode: { away, since: now } };
    });
    this.modeChanged();
    if (away) {
      if (!(await this.deps.phoneReachable())) return `C’est noté, tu es dehors. ${NOWHERE_TO_WRITE}`;
      return same ? 'C’est déjà noté : tu es dehors.' : `C’est noté, tu es dehors. ${await this.sayWhereItGoes()}`;
    }
    const point = await this.point(device, now);
    return [same ? 'C’est déjà noté : tu es à la maison.' : 'Bon retour ! Je repasse en mode maison.', ...(point ? [point] : [])].join(' ');
  }

  /** La notification d'essai du départ : la page du téléphone d'abord, comme les nouvelles. */
  private async sayWhereItGoes(): Promise<string> {
    const pushed = await this.deps
      .push({ title: 'Jarvis', body: AWAY_HELLO, tag: 'mode-dehors', ttlSeconds: AWAY_HELLO_TTL_SECONDS, url: '/' })
      .catch(() => false);
    if (pushed) return 'Je viens de t’envoyer une notification d’essai sur ton téléphone : mes nouvelles et tes rappels iront là, rien sur les enceintes.';
    // ntfy dit « reçu » même quand personne n'est abonné : on n'affirme pas que c'est arrivé.
    if (await this.deps.ntfy({ title: 'Jarvis', text: AWAY_HELLO }).catch(() => false)) {
      return 'J’ai envoyé une notification d’essai par ntfy, rien sur les enceintes. Si tu ne la vois pas, ouvre l’appli ntfy et abonne-toi à ton sujet.';
    }
    return 'La notification d’essai n’est pas partie : vérifie que le PC a Internet. Je réessaierai avec tes nouvelles, rien sur les enceintes.';
  }

  /** Une nouvelle gardée faute de téléphone n'a plus d'horloge : la sortie a changé, on revient voir. */
  private modeChanged(): void {
    this.retryAt = 0;
    this.deps.changed?.();
    this.sync();
  }

  /** Au retour : ce qui a attendu, dit une seule fois. */
  private async point(device: ChatDevice | undefined, now: number): Promise<string | null> {
    if (device?.kind === 'enceinte' && isNight(new Date(now), nightOf(this.deps.settings()))) return null;
    const facts = await this.facts();
    let text: string | null = null;
    await this.update((state) => {
      const line = returnLine(facts, livingNews(state, this.moment(now)), state, new Date(now));
      text = line?.text ?? null;
      return line ? markReturn(markTold(state, line.news, now, { aloud: false }), new Date(now), line) : state;
    });
    return text;
  }

  private async whatsNew(): Promise<string> {
    const facts = await this.facts();
    const now = this.now();
    let text = '';
    await this.update((state) => {
      const line = whatsNew(facts, livingNews(state, this.moment(now)), state, new Date(now));
      text = line.text;
      return markReturn(markTold(state, line.news, now, { aloud: false }), new Date(now), line);
    });
    return text;
  }

  /** Les choses à faire coupées : les rappels et ce qui attend sa réponse restent. */
  private async facts(): Promise<DayFacts> {
    const facts = await this.deps.facts();
    return newsWanted(this.deps.settings(), 'taches') ? facts : { ...facts, tasks: [] };
  }

  /**
   * Un tour vient de finir : ce qui s'ajoute après la réponse. Il parle au PC ou à une enceinte alors
   * qu'il est noté dehors : il est rentré, et Jarvis le dit. `null` : rien à ajouter.
   */
  async after(turn: FinishedTurn): Promise<string | null> {
    if (!this.on()) return null;
    const now = this.now();
    const settings = this.deps.settings();
    const kind = turn.device?.kind ?? 'fenetre';
    const at = new Date(now);
    const plain = toPhrase(turn.text).plain;
    const quiet = kind === 'enceinte' && isNight(at, nightOf(settings));
    const before = await this.current();
    const due = returnDue(before, { now: at, level: initiativeLevel(settings), text: turn.text });
    const speaks = due && !quiet && returnFits(turn, plain);
    const facts = speaks ? await this.facts() : null;
    const said: string[] = [];
    await this.update((state) => {
      let next = state;
      if (next.mode.away && (kind === 'fenetre' || kind === 'enceinte') && now - next.mode.since > LEAVING_GRACE_MS) {
        next = { ...next, mode: { away: false, since: now } };
        said.push('Te revoilà : je repasse en mode maison.');
      }
      // Relu ici : un autre tour, fini en même temps, a pu faire le point.
      if (facts && returnDue(next, { now: at, level: initiativeLevel(settings), text: turn.text })) {
        const line = returnLine(facts, livingNews(next, this.moment(now)), next, at);
        if (line) said.push(line.text);
        next = markReturn(line ? markTold(next, line.news, now, { aloud: false }) : next, at, line);
      }
      // Il lit cette discussion : la réponse qui l'y attendait n'est plus une nouvelle.
      if (turn.conversationId && (kind === 'fenetre' || kind === 'telephone')) next = dropNews(next, (one) => one.id.startsWith(`travail:${turn.conversationId}:`));
      // Le point attend encore une demande qui lui laisse la place : le silence n'est pas fini.
      return due && !speaks ? next : { ...next, heardAt: now };
    });
    if (before.mode.away !== this.state?.mode.away) this.modeChanged();
    return said.length ? said.join(' ') : null;
  }

  /* ---------------------------------------------------------------- */
  /* Le téléphone                                                        */
  /* ---------------------------------------------------------------- */

  async view(): Promise<InitiativeView> {
    const { mode } = await this.current();
    const asked = this.on() ? this.openQuestion() : null;
    return { on: this.on(), away: mode.away, since: mode.since, question: asked ? { text: asked.text, ready: asked.ready } : null };
  }

  /** La page de la notification : la question que ce jeton attend encore, sinon `null`. */
  pending(token: string): string | null {
    const asked = this.openQuestion();
    return asked && this.tokens.valid(token) ? asked.text : null;
  }

  /** « Oui » ou « non » dans la notification. « Oui » ne lance rien : la page du téléphone ouvrira la carte. */
  answered(token: string, yes: boolean): boolean {
    const asked = this.openQuestion();
    if (!this.tokens.use(token) || !asked) return false;
    // Dix minutes de plus : le temps d'ouvrir la page et de lire la carte.
    this.question = yes ? { ...asked, ready: true, expiresAt: this.now() + ANSWER_TTL_MS } : null;
    this.deps.changed?.();
    return true;
  }

  /** La page du téléphone prend le « oui » de la notification, une seule fois : elle le dit à sa place. */
  take(): boolean {
    const asked = this.openQuestion();
    if (!asked?.ready) return false;
    asked.ready = false;
    asked.claimedAt = this.now();
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Le fichier                                                          */
  /* ---------------------------------------------------------------- */

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async current(): Promise<InitiativeState> {
    return this.serial(() => this.load());
  }

  /** Relu à chaque fois : un autre Jarvis a pu y écrire (la même nouvelle ne se dit pas deux fois). */
  private async load(): Promise<InitiativeState> {
    const read = await readStateFile(this.deps.file(), parse).catch(() => null);
    this.state = read && (read.status === 'ok' || read.status === 'restored') ? read.value : (read?.status === 'absent' ? null : this.state) ?? emptyInitiativeState(this.now());
    return this.state;
  }

  private async save(state: InitiativeState): Promise<void> {
    const kept = trimState(state, this.now());
    this.state = kept;
    await mkdir(dirname(this.deps.file()), { recursive: true });
    await writeStateFile(this.deps.file(), JSON.stringify(kept, null, 2), { parse });
  }

  private update(change: (state: InitiativeState) => InitiativeState): Promise<void> {
    return this.serial(async () => {
      const before = await this.load();
      const after = change(before);
      if (after !== before) await this.save(after);
    });
  }

  private failed(what: string, error: unknown): null {
    this.deps.log?.(`[initiative] ${what} : ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
