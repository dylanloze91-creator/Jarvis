/**
 * Le topo de l'équipe sur le téléphone (carte 11c) : Qwen 4 choisit les phrases de l'équipe, le code les recopie, le testeur le
 * confirme, Jarvis l'envoie. Une horloge toutes les trente secondes ; à chaque passage, une étape au plus.
 *
 * L'horaire est noté fait **avant** l'envoi (`userData/initiative/topo.json`) : après un redémarrage, un topo
 * peut manquer, jamais partir deux fois. PC éteint ou en veille à l'heure dite : pas de topo, rien à rattraper.
 */
import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import {
  assembleTopo,
  checkTopo,
  createMessage,
  fitsNotification,
  nothingNew,
  readTopoDraft,
  shortTopo,
  TOPO_GRACE_MS,
  TOPO_HOURS,
  TOPO_SYSTEM,
  topoRequest,
  topoSlotAt,
  topoTitle,
  type LLMProvider,
  type Settings,
  type ShortReason,
  type TeamState,
  type TopoSlot,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import type { TopoFolder } from './relecture.js';

const TICK_MS = 30_000;
/** Pas de passage depuis plus longtemps : le PC dormait. */
const ASLEEP_MS = 5 * 60_000;
const WRITE_MS = 12 * 60_000;
const REPLY_TOKENS = 900;
const CORRECTIONS = 2;
const SENDS = 3;
const SEND_AGAIN_MS = 2 * 60_000;
/** Autant de topos bons du premier coup, à la suite : le testeur ne relit plus avant l'envoi. */
export const TRUST_AFTER = 10;

const stateSchema = z.object({
  version: z.literal(1),
  slot: z.string().max(20),
  sentAt: z.number(),
  /** Empreinte de ce que l'équipe avait écrit : la même, rien de neuf. */
  seen: z.string().max(64),
  statuses: z.record(z.string(), z.string()).nullable(),
  /** Topos confirmés du premier coup, de suite, avec ce modèle. */
  streak: z.number().int().min(0),
  model: z.string().max(200),
  /** Partis sans relecture : le testeur peut encore dire que l'un d'eux était faux. */
  unread: z.array(z.string().max(12)).max(50),
});
type State = z.infer<typeof stateSchema>;
const EMPTY: State = { version: 1, slot: '', sentAt: 0, seen: '', statuses: null, streak: 0, model: '', unread: [] };
const parse = jsonParser((data) => stateSchema.parse(data));

export interface TopoDeps {
  file(): string;
  settings(): Settings;
  read(): Promise<TeamState>;
  /** La tête (Qwen 4) ; `null` : pas installée, ou coupée. */
  model(): Promise<{ name: string; provider: LLMProvider } | null>;
  /** Un jeu, une discussion, une mission, une image : le topo attend. */
  busy(): boolean;
  folder: Pick<TopoFolder, 'deposit' | 'answer'>;
  /** Par `InitiativeService`. `false` : pas parti. */
  send(title: string, text: string): Promise<boolean>;
  /** Ce qui s'ajoute au topo, à dire une fois : ce qui bloque l'équipe (11d), l'idée de la nuit (15c). */
  plus?: readonly ((state: TeamState) => Promise<LigneTopo>)[];
  now?(): number;
  tickMs?: number;
  log?(line: string): void;
}

/** Une ligne de plus, écrite sans modèle. */
export interface LigneTopo {
  /** « Bloqué : … ». Vide : rien à dire. */
  texte: string;
  /** Le message est parti : ne plus la redire. */
  dit(): Promise<void>;
}

interface Run {
  slot: TopoSlot;
  state: TeamState | null;
  title: string;
  /** Prêt à partir. */
  text: string | null;
  /** Parti sans relecture : déposé après l'envoi. */
  direct: boolean;
  firstTry: boolean;
  /** Des choix de Qwen 4 étaient hors des listes : le code les a faits. */
  repaired: boolean;
  /** Version courte, ou rapport illisible : les nouvelles restent à dire au topo suivant. */
  partial: boolean;
  waiting: { digest: string; text: string; until: number } | null;
  corrections: number;
  wrong: string[];
  reply: string;
  model: string;
  sends: number;
  sendAt: number;
  /** Demandées une fois, avec l'état lu. */
  plus: LigneTopo[];
}

export class TopoService {
  private run: Run | null = null;
  private timer: NodeJS.Timeout | null = null;
  private ticking: Promise<void> | null = null;
  /** Dernier passage de l'horloge ; elle bat aussi pendant que Qwen 4 écrit. */
  private lastBeat = 0;
  private wokeAt = 0;
  private writing: AbortController | null = null;
  private saved: State | null = null;

  constructor(private readonly deps: TopoDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.tick(), this.deps.tickMs ?? TICK_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.cancel();
  }

  /** Un jeu ou une discussion commence : la carte leur est rendue, le topo reprendra. */
  cancel(): void {
    this.writing?.abort();
  }

  get working(): boolean {
    return this.writing !== null;
  }

  /** L'horloge s'est arrêtée longtemps : le PC dormait. */
  private beat(): void {
    const now = this.now();
    if (this.lastBeat && now - this.lastBeat > ASLEEP_MS) this.wokeAt = now;
    this.lastBeat = now;
  }

  tick(): Promise<void> {
    this.beat();
    // Une mission ou une image a commencé pendant l'écriture.
    if (this.writing && this.deps.busy()) this.cancel();
    return (this.ticking ??= this.step()
      .catch((error: unknown) => this.deps.log?.(`[topo] ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => (this.ticking = null)));
  }

  private async step(): Promise<void> {
    const now = this.now();
    const wanted = this.deps.settings().initiative;
    if (wanted?.topo !== true) {
      this.run = null;
      return;
    }
    if (this.run) this.dropIfLate(this.run);
    if (!this.run) {
      const slot = topoSlotAt(now, wanted.topoHours ?? TOPO_HOURS);
      if (!slot || (await this.load()).slot >= slot.key) return;
      this.run = { slot, state: null, title: '', text: null, direct: false, firstTry: false, repaired: false, partial: false, waiting: null, corrections: 0, wrong: [], reply: '', model: '', sends: 0, sendAt: 0, plus: [] };
    }
    const run = this.run;
    if (!run.state) await this.readLateAnswers();
    if (run.waiting) await this.readAnswer(run, now);
    if (run.text === null && !run.waiting) await this.prepare(run);
    // Le PC a pu s'endormir pendant l'écriture : l'horloge le voit ici, avant l'envoi.
    this.beat();
    if (this.dropIfLate(run)) return;
    if (run.text !== null && this.now() >= run.slot.at) await this.leave(run);
  }

  /** Trop tard, ou réveil après l'heure : ce topo ne part pas, et le journal le dit. */
  private dropIfLate(run: Run): boolean {
    const now = this.now();
    if (now < run.slot.expires && this.wokeAt <= run.slot.at) return false;
    this.deps.log?.(`[topo] ${run.slot.key} abandonné : ${now >= run.slot.expires ? 'trop tard' : 'le PC dormait à l’heure dite'}.`);
    if (this.run === run) this.run = null;
    return true;
  }

  /** Lit l'équipe et fait écrire le texte. */
  private async prepare(run: Run): Promise<void> {
    if (!run.state) {
      try {
        run.state = await this.deps.read();
      } catch (error) {
        this.deps.log?.(`[topo] rapport non lu : ${error instanceof Error ? error.message : String(error)}`);
        // Encore un essai à chaque passage, jusqu'à l'heure.
        if (this.now() < run.slot.at) return;
        run.title = topoTitle(run.slot, null);
        run.text = 'Je n’arrive pas à lire le rapport de l’équipe en ce moment.';
        run.partial = true;
        return;
      }
      run.title = topoTitle(run.slot, run.state);
      const team = run.state;
      // Une ligne de plus qui rate ne retient jamais le topo.
      run.plus = (await Promise.all((this.deps.plus ?? []).map((one) => one(team).catch(() => null)))).filter((one): one is LigneTopo => Boolean(one?.texte));
    }
    const team = run.state;
    const before = await this.load();
    if (before.seen && before.seen === seenOf(team)) {
      run.text = nothingNew(team, before.sentAt, this.now(), lignesDe(run));
      return;
    }
    if (this.deps.busy()) return;
    const model = await this.deps.model().catch(() => null);
    if (!model) return this.short(run, 'sans-modele');
    run.model = model.name;
    const reply = await this.write(model.provider, team, before.statuses, run);
    if (reply === 'arrete') return;
    if (reply === null) return this.short(run, 'sans-modele');
    // Encore un choix hors des listes après la seconde demande : le code fait celui-là, les autres sont gardés.
    if (reply.repair) await this.save({ streak: 0 });
    run.repaired = reply.repair;
    run.reply = reply.text;
    const text = fitsNotification(assembleTopo(readTopoDraft(reply.text), team, before.statuses, this.now(), lignesDe(run)));
    if (!(await this.mustBeRead(model.name))) {
      run.text = text;
      run.direct = true;
      return;
    }
    const digest = await this.deps.folder.deposit({ horaire: run.slot.key, titre: run.title, texte: text, commit: team.commit, correction: run.corrections, envoye: false, ...noteDe(run) }, this.now()).catch(() => null);
    if (!digest) return this.short(run, 'pas-depose');
    run.waiting = { digest, text, until: Math.max(run.slot.at, this.now()) + TOPO_GRACE_MS };
  }

  /** `arrete` : un jeu ou une discussion l'a coupé. `null` : pas de réponse. `repair` : raté deux fois aux contrôles. */
  private async write(provider: LLMProvider, team: TeamState, before: Record<string, string> | null, run: Run): Promise<{ text: string; repair: boolean } | 'arrete' | null> {
    const stop = new AbortController();
    this.writing = stop;
    try {
      let wrong = run.wrong;
      let previous = run.reply;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const reply = await ask(provider, topoRequest(team, before, wrong, previous), AbortSignal.any([stop.signal, AbortSignal.timeout(WRITE_MS)]));
        if (stop.signal.aborted) return 'arrete';
        if (reply === null) return null;
        const found = checkTopo(readTopoDraft(reply), team, before);
        if (!found.length) return { text: reply, repair: false };
        this.deps.log?.(`[topo] contrôles : ${found.length} point(s) à corriger.`);
        // Ce que le testeur a dit reste à corriger, en plus.
        wrong = [...run.wrong, ...found];
        previous = reply;
      }
      return { text: previous, repair: true };
    } finally {
      this.writing = null;
    }
  }

  private async readAnswer(run: Run, now: number): Promise<void> {
    const { digest, text, until } = run.waiting!;
    const answer = await this.deps.folder.answer(digest);
    if (!answer) {
      if (now >= until) this.short(run, 'testeur-absent');
      return;
    }
    if (answer.confirme) {
      run.text = text;
      run.firstTry = run.corrections === 0 && !run.repaired;
      run.waiting = null;
      return;
    }
    // Un premier jet faux remet le compte à zéro, même si la correction est bonne.
    await this.save({ streak: 0 });
    if (run.corrections >= CORRECTIONS) return this.short(run, 'toujours-faux');
    run.corrections += 1;
    run.wrong = answer.erreurs.length ? answer.erreurs : ['Le testeur dit que ce texte ne va pas : reprends le rapport ligne par ligne.'];
    run.waiting = null;
  }

  private short(run: Run, reason: ShortReason): void {
    run.waiting = null;
    run.partial = true;
    run.text = fitsNotification(shortTopo(run.state!, reason, this.now(), lignesDe(run)));
  }

  private async leave(run: Run): Promise<void> {
    if (this.now() < run.sendAt) return;
    // Noté avant : après un redémarrage, il ne part pas une seconde fois.
    if (run.sends === 0) await this.save({ slot: run.slot.key });
    run.sends += 1;
    run.sendAt = this.now() + SEND_AGAIN_MS;
    if (!(await this.deps.send(run.title, run.text!).catch(() => false))) {
      if (run.sends < SENDS) return;
      this.deps.log?.('[topo] pas parti : ntfy n’a rien pris. Les nouvelles attendent le suivant.');
      this.run = null;
      return;
    }
    // Parti : plus rien ne doit le renvoyer, même si la suite rate.
    this.run = null;
    this.deps.log?.('[topo] envoyé.');
    for (const one of run.plus) await one.dit().catch(() => undefined);
    const before = await this.load();
    const digest = run.direct ? await this.deps.folder.deposit({ horaire: run.slot.key, titre: run.title, texte: run.text!, commit: run.state!.commit, correction: 0, envoye: true, ...noteDe(run) }, this.now()).catch(() => null) : null;
    await this.save({
      ...(run.state && !run.partial ? { sentAt: run.slot.at, seen: seenOf(run.state), statuses: Object.fromEntries(run.state.cards.map((card) => [card.id, card.status])) } : {}),
      ...(run.model ? { model: run.model, streak: (before.model === run.model ? before.streak : 0) + (run.firstTry ? 1 : 0) } : {}),
      ...(digest ? { unread: [...before.unread, digest].slice(-50) } : {}),
    });
  }

  /** Le testeur relit avant l'envoi : jusqu'à dix bons de suite, avec ce modèle, et de nouveau dès qu'un topo parti était faux. */
  private async mustBeRead(model: string): Promise<boolean> {
    if (this.deps.settings().initiative?.topoCheck === false) return false;
    const state = await this.load();
    return state.model !== model || state.streak < TRUST_AFTER;
  }

  /** Les relectures d'après coup : un seul topo faux ramène la relecture avant l'envoi. */
  private async readLateAnswers(): Promise<void> {
    const { unread } = await this.load();
    if (!unread.length) return;
    const answers = await Promise.all(unread.map(async (digest) => ({ digest, answer: await this.deps.folder.answer(digest) })));
    if (!answers.some((one) => one.answer)) return;
    await this.save({ unread: answers.filter((one) => !one.answer).map((one) => one.digest), ...(answers.some((one) => one.answer?.confirme === false) ? { streak: 0 } : {}) });
  }

  private async load(): Promise<State> {
    if (this.saved) return this.saved;
    const read = await readStateFile(this.deps.file(), parse);
    return (this.saved = read.status === 'ok' || read.status === 'restored' ? read.value : EMPTY);
  }

  private async save(change: Partial<State>): Promise<State> {
    const next = { ...(await this.load()), ...change };
    await mkdir(dirname(this.deps.file()), { recursive: true });
    await writeStateFile(this.deps.file(), JSON.stringify(next, null, 2), { parse });
    return (this.saved = next);
  }
}

const lignesDe = (run: Run): string[] => run.plus.map((one) => one.texte);
/** Ces lignes ne viennent pas du rapport : le testeur doit le savoir. */
const noteDe = (run: Run): { note?: string } => (run.plus.length ? { note: 'Les lignes « Bloqué » (carte 11d) et « Cette nuit » (carte 15c) sont écrites par le code, pas tirées du rapport : la première se compare aux cartes, la seconde n’est pas à contrôler.' } : {});

function seenOf(team: TeamState): string {
  return createHash('sha256').update(JSON.stringify([team.report, team.cards.map((card) => [card.id, card.status])])).digest('hex');
}

async function ask(provider: LLMProvider, request: string, signal: AbortSignal): Promise<string | null> {
  let reply = '';
  try {
    for await (const event of provider.streamChat({ system: TOPO_SYSTEM, messages: [createMessage('user', request)], temperature: 0.3, maxTokens: REPLY_TOKENS, signal })) {
      if (event.type === 'text') reply += event.delta;
      if (event.type === 'error') return null;
    }
  } catch {
    return null;
  }
  return reply.trim() || null;
}
