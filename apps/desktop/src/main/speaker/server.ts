import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  ASK_PRECISION_TOOL,
  SPEAKER_HEADER_CONTINUE,
  SPEAKER_HEADER_FOLLOW_UP,
  SPEAKER_HEADER_TRANSCRIPT,
  SPEAKER_MAX_BODY_BYTES,
  SPEAKER_NO_REPLY,
  SPEAKER_SESSION_IDLE_MS,
  SPEAKER_TRANSCRIBE_FAILED,
  SPEAKER_TURN_TIMEOUT_MS,
  SPEAKER_HEADER_CAPTURE_MS,
  SPEAKER_WAKE_INTERVAL_MS,
  SPEAKER_CONFIRMATION_REFUSAL,
  SPEAKER_MISSION_PROPOSAL,
  SPEAKER_DETAIL_ON_PC,
  SpokenHead,
  asksForMore,
  SPEAKER_IMAGE_WAIT,
  SPEAKER_SAMPLE_RATE,
  SentenceStreamer,
  checkTurnWav,
  streamingWavHeader,
  scaleSpeakerWav,
  wavPcmBytes,
  classifySpokenTurn,
  collapseRepeatedSentences,
  speakerReplyForEars,
  speakerReflexPhrase,
  followUpWindowMs,
  isClarificationQuestion,
  missingInfoQuestion,
  isSpotifyDeviceQuestion,
  imageAgainRequest,
  looksLikeImageIntent,
  lireIdeeDictee,
  isPrivateAddress,
  speakerGreeting,
  readHelloHeaders,
  isWavContentType,
  readCaptureMs,
  BARGE_IN_ECHO_MEMORY_MS,
  SPEAKER_HEADER_BARGE_IN,
  classifyBargeIn,
  SPEAKER_SCREEN_HEADER,
  speakerScreenHeader,
  speakerScreenSeconds,
  isPenseBeteQuestion,
  speechTextForSpeaker,
  wavWithChime,
  type ReminderKind,
  type SpeakerScreenInfo,
  type SpeakerChrono,
  type SpeakerChronoPath,
  type SpeakerChronoSample,
  type ChatMessage,
  type ConversationStore,
  type VoiceSettings,
} from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import type { Speaker, SpeakerStore } from './store.js';
import type { SpeakerSynthesizer } from './synth.js';

/**
 * 5.0.64 — le pont des enceintes. `node:http` sur **toutes les interfaces** (la carte est sur le
 * Wi-Fi, pas sur la boucle locale) mais toute requête dont l'adresse distante n'est pas privée est
 * refusée : jamais d'Internet. Jeton obligatoire sur chaque route, comparé en temps constant.
 * Une phrase (WAV 16 kHz mono) → Whisper (dans la fenêtre) → session de chat de l'enceinte →
 * réponse vocale (WAV) renvoyée à la carte.
 */

/** Ce que la session de chat attend de « l'émetteur » (ici, la réponse HTTP). */
export interface SpeakerSender {
  isDestroyed(): boolean;
  send(channel: string, event: ChatEvent): void;
  once(event: 'destroyed', listener: () => void): void;
  removeListener(event: 'destroyed', listener: () => void): void;
}

export interface SpeakerChat {
  send(sender: SpeakerSender, input: SendChatInput): Promise<void>;
  respondConfirmation(requestId: string, approved: boolean): void;
  cancel(): void;
}

export interface SpeakerServerDeps {
  store: Pick<SpeakerStore, 'verify' | 'noteHello' | 'takeHelloActions' | 'speakers'>;
  /** Une session de chat par enceinte, créée à sa première phrase. */
  chatFor: (speaker: Speaker) => SpeakerChat;
  /** Transcription Whisper (dans la fenêtre) d'un PCM 16 kHz. */
  transcribe: (pcm: Float32Array) => Promise<string>;
  synthesizer: SpeakerSynthesizer;
  voiceSettings: () => Pick<VoiceSettings, 'wakeWord' | 'wakeWordVariants' | 'followUpSeconds'>;
  version: () => string;
  /** Historique du PC : la discussion d'une enceinte y prend son nom en titre. */
  conversations?: Pick<ConversationStore, 'update'>;
  /**
   * Lot 5a — la discussion est-elle commune au PC, au téléphone et aux enceintes ? Chaque phrase va
   * alors dans la discussion en cours, sans titre au nom de l'enceinte. Absent : une par enceinte.
   */
  sharedDiscussion?: () => boolean;
  /** Une phrase vient d'arriver (heure gardée en mémoire pour les réglages). */
  onTurn?: (speaker: Speaker, at: number) => void;
  /** Ouvre la discussion de l'enceinte sur l'écran du PC, sans prendre le clavier. */
  onShowOnPc?: (conversationId: string) => void;
  log?: (line: string) => void;
  now?: () => number;
  /** Délai maximal d'une phrase côté PC (défaut `SPEAKER_TURN_TIMEOUT_MS`) ; court dans les tests. */
  turnTimeoutMs?: number;
  /** Adresse distante d'une requête ; remplaçable dans les tests (tout vient de 127.0.0.1). */
  remoteAddress?: (req: IncomingMessage) => string | undefined;
  /** Durées des phrases (jamais le texte). */
  chrono?: SpeakerChrono;
  /** Suivi d'enceinte jugé par les règles seulement. */
  rulesOnlyAddressee?: () => boolean;
  /** Le préchauffage au mot « Jarvis » est activé. */
  warmupEnabled?: () => boolean;
  /** Longue première phrase envoyée dès sa première virgule (`speakerQuickStart`). */
  quickStart?: () => boolean;
  /** Charge Whisper, les modèles et Piper. Ne doit rien générer. */
  warm?: () => void | Promise<void>;
  /** « stop » dit à une enceinte : le pont n'appelle pas la discussion, mais un rappel qui sonne doit se taire. */
  onStop?: (speaker: Speaker) => void;
}

/** Une annonce à faire sonner sur les enceintes (rappel, fin de minuteur, réveil). */
export interface SpeakerAnnouncement {
  /** Identifiant du rappel : une répétition remplace l'annonce d'avant du même rappel. */
  id: string;
  kind: ReminderKind;
  /** La phrase dite après la sonnerie. */
  text: string;
}

/** Une annonce demandée par l'utilisateur : « stop » ou « j'ai vu » dit à un rappel ne l'efface pas. */
const SPOKEN_ANNOUNCE_PREFIX = 'annonce-';
/** Délai d'une annonce : carte qui pose la question toutes les 5 s, ou à son signe de vie (30 s). */
export const SPEAKER_ANNOUNCE_SOON_SECONDS = 5;
export const SPEAKER_ANNOUNCE_HELLO_SECONDS = 30;
/** Sans nouvelle depuis ce temps, une enceinte est dite injoignable (deux signes de vie manqués). */
const SPEAKER_SILENT_MS = 75_000;
const SPEAKER_ASKS_MS = 20_000;

/** Sans appel de la carte pendant ce temps, l'annonce est jetée (le PC la répète de lui-même). */
export const SPEAKER_ANNOUNCE_TTL_MS = 90_000;
/** Annonces en attente par enceinte ; au-delà, la plus ancienne saute. */
export const SPEAKER_ANNOUNCE_QUEUE_MAX = 3;
/** En-tête d'une réponse qui porte une annonce : son type (`rappel`, `minuteur`, `reveil`). */
export const SPEAKER_HEADER_ANNOUNCE = 'X-Jarvis-Annonce';

interface PendingAnnouncement extends SpeakerAnnouncement {
  expiresAt: number;
}

/** Cible de `showOnSpeaker` : toutes les enceintes reliées. */
export const SPEAKER_SCREEN_ALL = 'toutes';
/** Informations en attente par enceinte ; au-delà, la plus ancienne saute. */
export const SPEAKER_SCREEN_QUEUE_MAX = 3;

interface PendingScreen {
  /** Valeur de l'en-tête `X-Jarvis-Ecran`, déjà encodée. */
  header: string;
  /** Passé ce moment sans réponse à l'enceinte, l'information est jetée. */
  expiresAt: number;
}

function foldName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface SpeakerState {
  speaker: Speaker;
  /** Créée à la première phrase réellement envoyée au chat. */
  chat: SpeakerChat | null;
  conversationId: string | null;
  lastTurnAt: number;
  busy: boolean;
  /**
   * Image en cours sur sa propre session. Les phrases d'après vont ailleurs
   * jusqu'à la fin : `send` d'une même session annulerait le calcul.
   */
  image: { chat: SpeakerChat; conversationId: string | null } | null;
  /** Réponse déjà partie : la suite du modèle continue sans être annulée par la phrase d'après. */
  live: { chat: SpeakerChat; conversationId: string | null } | null;
  /** Phrases envoyées à la carte (pour retirer leur écho d'une phrase dite en coupant la parole). */
  spoken: Array<{ text: string; at: number }>;
  /** Flux de son en cours vers la carte (réponse, ou sa suite après « Le détail est sur le PC »). */
  streams: Set<SpeakerStream>;
}

/** Lien avec la carte pendant une phrase : rompu (fermé ou trop long) = plus rien ne lui est dû. */
interface TurnLink {
  gone: boolean;
  timedOut: boolean;
  /** Génération laissée tourner sur le PC : fermer la réponse HTTP ne l'annule pas. */
  detached: boolean;
  listeners: Set<() => void>;
  /** Session de CE tour : un raccrochage n'annule pas une image partie sur une autre. */
  bind(chat: SpeakerChat): void;
  release(): void;
  detach(): void;
}

/** Une réponse faite pour l'oral : la fin d'une demande en plusieurs étapes, une liste lue, « dis-m'en plus ». */
const SPEAKER_WHOLE_SENTENCES = 8;
/** « Dis-m'en plus » attend au plus ça la fin d'une réponse qui s'écrit encore. */
const MORE_WAIT_MS = 6_000;
const SPEAKER_STILL_WRITING = 'J’écris encore la suite. Redemande-moi dans un instant.';

/** File de phrases en cours d'envoi à la carte (réponse en flux). */
interface SpeakerStream {
  /** Entêtes HTTP et WAV déjà partis (première phrase envoyée). */
  started: boolean;
  /** Phrases de la réponse mises en file (0 = rien à dire). */
  queued: number;
  /** Première erreur de synthèse, s'il y en a eu une. */
  failed: string | null;
  /** `news` : une phrase d'attente (« Je cherche. »), pas encore la réponse. */
  enqueue(sentence: string, news?: boolean): void;
  /** Jette les phrases pas encore synthétisées (une carte refusée) ; ce qui est parti reste. */
  discard(): void;
  /** Attend la fin de la file et termine la réponse. */
  finish(): Promise<void>;
  /** Coupure demandée par la carte : plus rien n'est synthétisé ni envoyé, la réponse se termine. */
  stop(): void;
}

interface ChatOutcome {
  reply: string;
  refused: boolean;
  notAddressed: boolean;
  error: string | null;
  conversationId: string | null;
  missionProposal: boolean;
  tools: string[];
  /** Dernier texte rendu par chacun de ces outils (le vrai volume, « je n'ai pas pu vérifier »). */
  toolTexts: Record<string, string>;
  /** Une équipe a posé une question (`demander_precision`) : l'enceinte garde le micro ouvert pour la réponse. */
  asked: boolean;
  /** Une demande en plusieurs étapes : ses cases sont sur l'écran du PC. */
  plan: boolean;
  path: SpeakerChronoPath;
  firstAt: number | null;
  /** Texte du dernier message assistant quand le chat n'a rien diffusé en deltas. */
  fromMessages: string;
  /** Ce que Jarvis ajoute de lui-même (le point du retour) : dit après la réponse, jamais à sa place. */
  news: string;
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

function bearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  const match = typeof header === 'string' ? /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(header.trim()) : null;
  return match ? match[1]! : null;
}

async function readBody(req: IncomingMessage, max: number): Promise<Uint8Array> {
  const announced = Number(req.headers['content-length']);
  if (Number.isFinite(announced) && announced > max) throw new HttpError(413, 'Audio trop long (1,5 Mo au plus, environ 45 s).');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > max) throw new HttpError(413, 'Audio trop long (1,5 Mo au plus, environ 45 s).');
    chunks.push(buffer);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** Texte des messages de l'assistant après le dernier message de l'utilisateur. */
function chronoPath(how: string, model: string): SpeakerChronoPath {
  if (how === 'calcul' || model === 'sans modèle') return 'reflexe';
  if (how === 'express' || how === 'ordre' || how === 'direct') return 'express';
  if (how === 'trieur') return 'trieur';
  return 'cerveau';
}

function lastAssistantText(messages: readonly ChatMessage[]): string {
  const lastUser = messages.map((message) => message.role).lastIndexOf('user');
  return messages
    .slice(lastUser + 1)
    .filter((message) => message.role === 'assistant' && !message.news && message.content.trim())
    .map((message) => message.content.trim())
    .join('\n');
}

export class SpeakerServer {
  private server: Server | null = null;
  private boundPort: number | null = null;
  private readonly states = new Map<string, SpeakerState>();
  private queue: Promise<void> = Promise.resolve();
  private lastWarmAt = Number.NEGATIVE_INFINITY;
  /** Informations à afficher sur l'écran, par enceinte (au plus `SPEAKER_SCREEN_QUEUE_MAX`). */
  private readonly screens = new Map<string, PendingScreen[]>();
  /** Annonces à faire sonner, par enceinte (au plus `SPEAKER_ANNOUNCE_QUEUE_MAX`). */
  private readonly announcements = new Map<string, PendingAnnouncement[]>();
  /** Dernier appel de chaque enceinte, et dernière question « as-tu une annonce ? ». */
  private readonly seen = new Map<string, { at: number; asked?: number }>();
  private announceCount = 0;

  constructor(private readonly deps: SpeakerServerDeps) {}

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  get port(): number | null {
    return this.boundPort;
  }

  get running(): boolean {
    return this.server !== null;
  }

  /**
   * `start` et `stop` s'enchaînent toujours dans l'ordre où ils sont demandés (l'interrupteur
   * cliqué deux fois vite, ou coupé pendant le démarrage) : jamais un port qui reste ouvert.
   */
  private serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** Démarre sur toutes les interfaces. Port déjà pris : erreur, rien ne reste ouvert. */
  start(port: number): Promise<void> {
    return this.serialize(() => this.doStart(port));
  }

  stop(): Promise<void> {
    return this.serialize(() => this.doStop());
  }

  private doStart(port: number): Promise<void> {
    if (this.server) return Promise.resolve();
    const server = createServer((req, res) => {
      void this.handle(req, res).catch((error: unknown) => {
        if (error instanceof HttpError) sendJson(res, error.status, { error: error.message });
        else {
          this.deps.log?.(`[enceinte] erreur : ${error instanceof Error ? error.message : String(error)}`);
          sendJson(res, 500, { error: 'Erreur de Jarvis.' });
        }
      });
    });
    // Une phrase peut prendre plus d'une minute (Whisper, outils, modèle, synthèse).
    server.requestTimeout = 0;
    server.headersTimeout = 30_000;
    // Posé tout de suite : un `stop` demandé pendant `listen` trouvera ce serveur à fermer.
    this.server = server;
    return new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => {
        if (this.server === server) this.server = null;
        reject(error);
      };
      server.once('error', onError);
      server.listen(port, () => {
        server.off('error', onError);
        server.on('error', (error) => this.deps.log?.(`[enceinte] serveur : ${error.message}`));
        const address = server.address();
        this.boundPort = typeof address === 'object' && address ? address.port : port;
        resolve();
      });
    });
  }

  private async doStop(): Promise<void> {
    const server = this.server;
    this.server = null;
    this.boundPort = null;
    for (const state of this.states.values()) {
      state.chat?.cancel();
      state.image?.chat.cancel();
      state.live?.chat.cancel();
    }
    this.states.clear();
    this.screens.clear();
    this.announcements.clear();
    if (!server) return;
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }

  /**
   * Affiche une information sur l'écran d'une enceinte (son nom) ou de toutes (`SPEAKER_SCREEN_ALL`).
   * Rien n'est envoyé tout de suite : l'information part **une seule fois**, dans l'en-tête
   * `X-Jarvis-Ecran` de la prochaine réponse à cette enceinte (`hello` ou `turn`). Elle est jetée
   * si sa durée d'affichage passe avant. Rend le nombre d'enceintes servies (0 : pont coupé,
   * nom inconnu ou titre vide).
   */
  showOnSpeaker(target: string, info: SpeakerScreenInfo): number {
    if (!this.server) return 0;
    const header = speakerScreenHeader(info);
    if (!header) return 0;
    const wanted = foldName(target);
    const all = wanted === SPEAKER_SCREEN_ALL;
    const speakers = this.deps.store.speakers().filter((speaker) => !speaker.pending && (all || foldName(speaker.name) === wanted));
    const expiresAt = this.now() + speakerScreenSeconds(info.seconds) * 1000;
    for (const speaker of speakers) {
      const queue = this.screens.get(speaker.id) ?? [];
      queue.push({ header, expiresAt });
      while (queue.length > SPEAKER_SCREEN_QUEUE_MAX) queue.shift();
      this.screens.set(speaker.id, queue);
    }
    return speakers.length;
  }

  /** La plus ancienne information encore valable de cette enceinte, retirée de sa file. */
  private takeScreen(speakerId: string): string | null {
    const queue = this.screens.get(speakerId);
    if (!queue) return null;
    const now = this.now();
    while (queue.length > 0 && queue[0]!.expiresAt <= now) queue.shift();
    const next = queue.shift();
    if (queue.length === 0) this.screens.delete(speakerId);
    return next ? next.header : null;
  }

  /**
   * Fait sonner une annonce (rappel, fin de minuteur, réveil) sur toutes les enceintes reliées.
   * La carte ne reçoit rien toute seule : l'annonce attend son prochain appel. Une carte récente
   * pose la question toutes les 5 s (`GET /api/speaker/annonce`) ; une carte plus ancienne la reçoit
   * à son signe de vie (30 s au plus), qui lui dit de « se faire reconnaître » : le son qu'elle vient
   * alors chercher est l'annonce. Jetée après `SPEAKER_ANNOUNCE_TTL_MS` sans appel. Rend le nombre
   * d'enceintes servies (0 : pont coupé, aucune enceinte, texte vide). Si une enceinte est choisie
   * pour les rappels (`setReminderSpeaker`), elle seule sonne ; retirée, toutes sonnent à nouveau.
   */
  announce(info: SpeakerAnnouncement, ttlMs: number = SPEAKER_ANNOUNCE_TTL_MS): number {
    if (!this.server) return 0;
    const text = speechTextForSpeaker(info.text);
    if (!text) return 0;
    const linked = this.deps.store.speakers().filter((speaker) => !speaker.pending);
    const chosen = linked.filter((speaker) => speaker.reminders);
    const speakers = chosen.length > 0 ? chosen : linked;
    for (const speaker of speakers) this.queueAnnouncement(speaker.id, { id: info.id, kind: info.kind, text }, ttlMs);
    return speakers.length;
  }

  private queueAnnouncement(speakerId: string, info: SpeakerAnnouncement, ttlMs: number): void {
    const queue = (this.announcements.get(speakerId) ?? []).filter((pending) => pending.id !== info.id);
    queue.push({ ...info, expiresAt: this.now() + ttlMs });
    while (queue.length > SPEAKER_ANNOUNCE_QUEUE_MAX) queue.shift();
    this.announcements.set(speakerId, queue);
  }

  /** Tout ce qui sonnait a reçu une réponse : les rappels pas encore partis sont oubliés. */
  quietAnnouncements(): void {
    for (const [speakerId, queue] of this.announcements) {
      const kept = queue.filter((pending) => pending.id.startsWith(SPOKEN_ANNOUNCE_PREFIX));
      if (kept.length > 0) this.announcements.set(speakerId, kept);
      else this.announcements.delete(speakerId);
    }
  }

  /** Dans combien de secondes, au plus, cette enceinte jouera une annonce ; `null` : elle ne répond plus. */
  private announceDelay(speaker: Speaker): number | null {
    const seen = this.seen.get(speaker.id);
    const now = this.now();
    if (now - Math.max(seen?.at ?? 0, speaker.lastHelloAt ?? 0) > SPEAKER_SILENT_MS) return null;
    return now - (seen?.asked ?? 0) <= SPEAKER_ASKS_MS ? SPEAKER_ANNOUNCE_SOON_SECONDS : SPEAKER_ANNOUNCE_HELLO_SECONDS;
  }

  /**
   * « Annonce sur toutes les enceintes que… » (outils manquants, lot 3b) : la même file que les
   * rappels, sur les enceintes demandées. Une enceinte qui ne répond plus ne reçoit rien (`seconds: null`).
   */
  say(speakerIds: readonly string[], text: string): Array<{ id: string; seconds: number | null }> {
    const said = speechTextForSpeaker(text);
    const id = `${SPOKEN_ANNOUNCE_PREFIX}${(this.announceCount += 1)}`;
    return this.deps.store
      .speakers()
      .filter((speaker) => !speaker.pending && speakerIds.includes(speaker.id))
      .map((speaker) => {
        const seconds = this.server && said ? this.announceDelay(speaker) : null;
        if (seconds !== null) this.queueAnnouncement(speaker.id, { id, kind: 'rappel', text: said }, SPEAKER_ANNOUNCE_TTL_MS);
        return { id: speaker.id, seconds };
      });
  }

  /** Le son d'une enceinte, à son volume. Tout ce qui part vers une carte passe par ici. */
  private atVolume(speakerId: string, wav: Uint8Array): Uint8Array {
    const speaker = this.deps.store.speakers().find((item) => item.id === speakerId);
    return scaleSpeakerWav(wav, speaker?.muted ? 0 : speaker?.volume);
  }

  private async voice(speakerId: string, text: string): Promise<Uint8Array> {
    return this.atVolume(speakerId, await this.deps.synthesizer.synthesize(text));
  }

  private liveAnnouncements(speakerId: string): PendingAnnouncement[] {
    const queue = this.announcements.get(speakerId);
    if (!queue) return [];
    const now = this.now();
    const live = queue.filter((pending) => pending.expiresAt > now);
    if (live.length === 0) this.announcements.delete(speakerId);
    else this.announcements.set(speakerId, live);
    return live;
  }

  /** La plus ancienne annonce encore valable de cette enceinte, retirée de sa file. */
  private takeAnnouncement(speakerId: string): PendingAnnouncement | null {
    const live = this.liveAnnouncements(speakerId);
    const next = live.shift() ?? null;
    if (live.length === 0) this.announcements.delete(speakerId);
    return next;
  }

  /** La sonnerie puis la phrase, en un seul WAV ; sans voix disponible, la sonnerie seule. */
  private async announcementWav(speakerId: string, pending: PendingAnnouncement): Promise<Uint8Array> {
    const speech = await this.deps.synthesizer.synthesize(pending.text).catch((error: unknown) => {
      this.deps.log?.(`[enceinte] annonce sans voix : ${error instanceof Error ? error.message : String(error)}`);
      return null;
    });
    return this.atVolume(speakerId, wavWithChime(pending.kind, speech));
  }

  /** Enceinte retirée : sa discussion est oubliée. */
  forget(speakerId: string): void {
    this.screens.delete(speakerId);
    this.announcements.delete(speakerId);
    this.seen.delete(speakerId);
    const state = this.states.get(speakerId);
    if (!state) return;
    state.chat?.cancel();
    state.image?.chat.cancel();
    state.live?.chat.cancel();
    this.states.delete(speakerId);
  }

  private stateFor(speaker: Speaker): SpeakerState {
    let state = this.states.get(speaker.id);
    if (!state) {
      state = {
        speaker,
        chat: null,
        conversationId: null,
        lastTurnAt: 0,
        busy: false,
        image: null,
        live: null,
        spoken: [],
        streams: new Set(),
      };
      this.states.set(speaker.id, state);
    }
    return state;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const remote = this.deps.remoteAddress ? this.deps.remoteAddress(req) : req.socket.remoteAddress;
    if (!isPrivateAddress(remote)) {
      this.deps.log?.(`[enceinte] requête refusée depuis une adresse non locale (${remote ?? '?'})`);
      throw new HttpError(403, 'Réseau local seulement.');
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const method = req.method ?? 'GET';
    const path = url.pathname;

    const speaker = this.deps.store.verify(bearer(req));
    if (!speaker) throw new HttpError(401, 'Cette enceinte n’est pas reliée à Jarvis : vérifie le jeton dans secrets.h.');
    this.seen.set(speaker.id, { ...this.seen.get(speaker.id), at: this.now(), ...(path === '/api/speaker/annonce' ? { asked: this.now() } : {}) });

    if (path === '/api/speaker/hello') {
      if (method !== 'GET') throw new HttpError(405, 'Méthode refusée.');
      const flat: Record<string, string | undefined> = {};
      for (const [key, value] of Object.entries(req.headers)) flat[key] = Array.isArray(value) ? value[0] : value;
      const signs = readHelloHeaders(flat);
      if (signs.fw || signs.mac || typeof signs.rssi === 'number') {
        await this.deps.store.noteHello(speaker.id, signs, this.now());
      }
      const actions = await this.deps.store.takeHelloActions(speaker.id);
      const body: { name: string; version: string; followUpMs: number; identify?: true; rename?: string } = {
        name: actions.rename ?? speaker.name,
        version: this.deps.version(),
        followUpMs: followUpWindowMs(this.deps.voiceSettings()),
      };
      // Une annonce attend : la carte vient chercher son son comme pour « se faire reconnaître ».
      if (actions.identify || this.liveAnnouncements(speaker.id).length > 0) body.identify = true;
      if (actions.rename) body.rename = actions.rename;
      const screen = this.takeScreen(speaker.id);
      return sendJson(res, 200, body, screen ? { [SPEAKER_SCREEN_HEADER]: screen } : {});
    }
    if (path === '/api/speaker/greeting') {
      if (method !== 'GET') throw new HttpError(405, 'Méthode refusée.');
      const pending = this.takeAnnouncement(speaker.id);
      const wav = pending ? await this.announcementWav(speaker.id, pending) : await this.voice(speaker.id, speakerGreeting(speaker.name));
      if (pending) this.deps.log?.(`[enceinte] ${speaker.name} : annonce (${pending.kind}) partie avec le signe de vie`);
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': String(wav.byteLength),
        ...(pending ? { [SPEAKER_HEADER_ANNOUNCE]: pending.kind } : {}),
      });
      res.end(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength));
      return;
    }
    if (path === '/api/speaker/annonce') {
      // « As-tu une annonce ? » : 204 = rien, 200 = un son à jouer tout de suite. Pendant une phrase
      // de cette enceinte, l'annonce attend (elle ne parle pas par-dessus la réponse).
      if (method !== 'GET') throw new HttpError(405, 'Méthode refusée.');
      const screen = this.takeScreen(speaker.id);
      const headers: Record<string, string> = screen ? { [SPEAKER_SCREEN_HEADER]: screen } : {};
      const pending = this.states.get(speaker.id)?.busy ? null : this.takeAnnouncement(speaker.id);
      if (!pending) {
        res.writeHead(204, headers);
        res.end();
        return;
      }
      const wav = await this.announcementWav(speaker.id, pending);
      this.deps.log?.(`[enceinte] ${speaker.name} : annonce (${pending.kind})`);
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': String(wav.byteLength),
        [SPEAKER_HEADER_ANNOUNCE]: pending.kind,
        ...headers,
      });
      res.end(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength));
      return;
    }
    if (path === '/api/speaker/turn') {
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      this.screenOnHeaders(res, speaker.id);
      return this.turn(req, res, speaker);
    }
    if (path === '/api/speaker/interrupt') {
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const stopped = this.interrupt(speaker);
      res.writeHead(204, { [SPEAKER_HEADER_CONTINUE]: '0', 'X-Jarvis-Interrupted': stopped ? '1' : '0' });
      res.end();
      return;
    }
    if (path === '/api/speaker/wake') {
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      res.writeHead(204);
      res.end();
      this.scheduleWarm();
      return;
    }
    throw new HttpError(404, 'Introuvable.');
  }

  /**
   * L'information en attente part avec les en-têtes de la réponse, quel que soit le chemin
   * (WAV, 204, erreur) : elle est prise au moment où ils sont écrits, pas à l'arrivée de la
   * phrase. Une information demandée pendant ce tour part donc avec sa réponse.
   */
  private screenOnHeaders(res: ServerResponse, speakerId: string): void {
    const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => ServerResponse;
    res.writeHead = ((...args: unknown[]) => {
      if (!res.headersSent) {
        const screen = this.takeScreen(speakerId);
        if (screen) res.setHeader(SPEAKER_SCREEN_HEADER, screen);
      }
      return writeHead(...args);
    }) as ServerResponse['writeHead'];
  }

  /**
   * Couper la parole (la carte a entendu « Jarvis » ou « stop » pendant qu'elle parlait) : le son en
   * cours s'arrête, le modèle et les outils de la réponse sont annulés. Une image en cours sur sa propre
   * session continue (elle n'est pas « en train de parler »). Vrai si quelque chose a été coupé.
   */
  private interrupt(speaker: Speaker): boolean {
    const state = this.stateFor(speaker);
    const streams = [...state.streams];
    for (const stream of streams) stream.stop();
    state.streams.clear();
    const talking = streams.length > 0 || state.busy || state.live !== null;
    state.chat?.cancel();
    state.live?.chat.cancel();
    if (state.live) {
      // La suite détachée est abandonnée : la session revient à l'enceinte pour la phrase d'après.
      if (state.chat === null) {
        state.chat = state.live.chat;
        state.conversationId = state.live.conversationId;
      }
      state.live = null;
    }
    this.deps.log?.(`[enceinte] ${speaker.name} : parole coupée${talking ? '' : ' (rien en cours)'}`);
    return talking;
  }

  /** Phrases dites récemment à cette enceinte, pour reconnaître leur écho. */
  private recentSpoken(state: SpeakerState): string[] {
    const since = this.now() - BARGE_IN_ECHO_MEMORY_MS;
    state.spoken = state.spoken.filter((entry) => entry.at >= since);
    return state.spoken.map((entry) => entry.text);
  }

  private scheduleWarm(): void {
    if (!this.deps.warmupEnabled?.()) return;
    const now = this.now();
    if (now - this.lastWarmAt < SPEAKER_WAKE_INTERVAL_MS) return;
    this.lastWarmAt = now;
    void Promise.resolve(this.deps.warm?.()).catch((error: unknown) => {
      this.deps.log?.(`[enceinte] préchauffage : ${error instanceof Error ? error.message : String(error)}`);
    });
  }

  private async turn(req: IncomingMessage, res: ServerResponse, speaker: Speaker): Promise<void> {
    if (!isWavContentType(req.headers['content-type'])) throw new HttpError(415, 'Format attendu : audio/wav (PCM 16 bits, mono, 16 kHz).');
    const started = this.now();
    const mark: SpeakerChronoSample = {
      audioMs: 0,
      captureMs: readCaptureMs(req.headers[SPEAKER_HEADER_CAPTURE_MS]),
      transcriptionMs: 0,
      decisionMs: 0,
      path: 'cerveau',
      firstTextMs: null,
      spokenReadyMs: null,
      synthesisMs: null,
      firstSoundMs: null,
      responseMs: null,
      totalMs: 0,
    };
    let noted = false;
    const note = (path?: SpeakerChronoPath): void => {
      if (noted) return;
      noted = true;
      if (path) mark.path = path;
      mark.totalMs = Math.max(0, this.now() - started);
      this.deps.chrono?.record(mark);
    };
    const body = await readBody(req, SPEAKER_MAX_BODY_BYTES);
    const state = this.stateFor(speaker);
    const bargeIn = String(req.headers[SPEAKER_HEADER_BARGE_IN] ?? '') === '1';
    if (bargeIn && state.busy) {
      // La carte a coupé la parole puis enchaîné : la réponse coupée finit de se refermer (2 s au plus).
      this.interrupt(speaker);
      for (let waited = 0; state.busy && waited < 2_000; waited += 50) await new Promise((done) => setTimeout(done, 50));
    }
    // Une phrase à la fois : la seconde est refusée tout de suite, sans refaire
    // la transcription (le test et la carte comptent sur ce 429 immédiat).
    if (state.busy) {
      note();
      throw new HttpError(429, 'Une phrase de cette enceinte est déjà en cours.');
    }
    state.busy = true;
    const check = checkTurnWav(body);
    if (!check.ok) {
      state.busy = false;
      throw new HttpError(400, `WAV refusé : ${check.error}`);
    }
    mark.audioMs = Math.round((check.pcm.length / SPEAKER_SAMPLE_RATE) * 1000);
    const transcribeStarted = this.now();
    let transcript: string;
    try {
      transcript = collapseRepeatedSentences((await this.deps.transcribe(check.pcm)).trim());
    } catch (error) {
      mark.transcriptionMs = Math.max(0, this.now() - transcribeStarted);
      note();
      state.busy = false;
      this.deps.log?.(`[enceinte] ${speaker.name} : transcription impossible (${error instanceof Error ? error.message : String(error)})`);
      return this.sayOnce(res, 503, SPEAKER_TRANSCRIBE_FAILED, speaker.id);
    }
    mark.transcriptionMs = Math.max(0, this.now() - transcribeStarted);
    const followUp = String(req.headers[SPEAKER_HEADER_FOLLOW_UP] ?? '') === '1';
    const voice = this.deps.voiceSettings();
    const wake = { word: voice.wakeWord, variants: voice.wakeWordVariants };
    const classifiedAt = this.now();
    const decision = bargeIn
      ? classifyBargeIn(transcript, this.recentSpoken(state), wake)
      : classifySpokenTurn(transcript, followUp ? 'follow-up' : 'command', wake);
    mark.decisionMs = Math.max(0, this.now() - classifiedAt);
    // Un « stop » n'attend ni la phrase en cours, ni la fin de la transcription suivante.
    if (decision.kind === 'stop') {
      state.chat?.cancel();
      state.live?.chat.cancel();
      state.image?.chat.cancel();
      // Un rappel qui sonnait se tait aussi (la discussion ne voit jamais ce « stop »).
      try {
        this.deps.onStop?.(speaker);
      } catch {
        // Un arrêt ne doit jamais échouer à cause de la sonnerie.
      }
      note('reflexe');
      state.busy = false;
      return this.noReply(res, transcript);
    }
    const link = this.watchLink(res);
    let parked = false;
    try {
      // « Dis-m'en plus » pendant que la réponse s'écrit encore : sa suite se lit dès qu'elle est finie.
      if (state.live && decision.kind === 'send' && asksForMore(decision.text)) {
        for (let waited = 0; state.live && !link.gone && waited < MORE_WAIT_MS; waited += 50) await new Promise((done) => setTimeout(done, 50));
        if (state.live) {
          note('reflexe');
          return this.sayOnce(res, 200, SPEAKER_STILL_WRITING, speaker.id);
        }
      }
      const now = this.now();
      this.deps.onTurn?.(speaker, now);
      this.deps.log?.(`[enceinte] ${speaker.name}${followUp ? ' (suivi)' : ''} : « ${transcript.slice(0, 120)} »`);
      if (decision.kind !== 'send') {
        note('reflexe');
        return this.noReply(res, transcript);
      }
      const shared = this.deps.sharedDiscussion?.() === true;
      if (shared || (state.conversationId && now - state.lastTurnAt > SPEAKER_SESSION_IDLE_MS)) state.conversationId = null;
      state.lastTurnAt = now;
      const wasNew = !shared && state.conversationId === null;
      // « Refais la dernière image avec… » prend aussi une minute ou deux (lot 3b).
      // Carte 09e — « idée : dessine un logo sur le portail » est une idée à garder, pas une image à faire.
      if (!lireIdeeDictee(decision.text) && (looksLikeImageIntent(decision.text) || imageAgainRequest(decision.text) === 'refaire')) {
        mark.path = 'reflexe';
        mark.spokenReadyMs = Math.max(0, this.now() - started);
        const synthStarted = this.now();
        await this.backgroundImage(res, state, speaker, decision.text, transcript, followUp, link);
        mark.synthesisMs = Math.max(0, this.now() - synthStarted);
        mark.firstSoundMs = mark.synthesisMs;
        note('reflexe');
        return;
      }

      const imageAtStart = state.image;
      let conversationSeen: string | null = state.conversationId;
      const streamer = new SentenceStreamer(undefined, this.deps.quickStart?.() === true);
      let earCount = 0;
      let earClosed = false;
      let reflexPhrase: string | null = null;
      /** Une équipe a posé une question (`demander_precision`) : le micro reste ouvert pour la réponse. */
      let teamAsked = false;
      let earFinish: Promise<void> = Promise.resolve();
      const stream = this.openStream(
        res,
        link,
        state,
        (first) => ({
          // Une question de Jarvis (appareil Spotify, « Tu veux dire 1000 watts ? », « tu peux répéter ? ») attend sa réponse.
          [SPEAKER_HEADER_CONTINUE]:
            followUpWindowMs(voice) > 0 ||
            teamAsked ||
            isSpotifyDeviceQuestion(first) ||
            isClarificationQuestion(first) ||
            isPenseBeteQuestion(first) ||
            // Une équipe l'a écrite dans sa réponse, sans passer par `demander_precision`.
            missingInfoQuestion(first, { request: decision.text }) !== null
              ? '1'
              : '0',
          [SPEAKER_HEADER_TRANSCRIPT]: encodeURIComponent(transcript),
        }),
        () => {
          if (mark.firstSoundMs === null) mark.firstSoundMs = Math.max(0, this.now() - started);
        },
        (synthMs) => {
          mark.synthesisMs = (mark.synthesisMs ?? 0) + synthMs;
        },
      );
      const park = (): void => {
        if (parked) return;
        parked = true;
        link.detach();
        const chat = state.chat;
        if (chat) {
          state.live = { chat, conversationId: state.conversationId };
          state.chat = null;
          state.conversationId = null;
        }
        state.busy = false;
      };
      /** `finished` : la réponse est entière, plus rien ne travaille pour cette phrase. */
      const closeEar = (finished: boolean): void => {
        if (earClosed) return;
        earClosed = true;
        mark.spokenReadyMs = Math.max(0, this.now() - started);
        stream.enqueue(SPEAKER_DETAIL_ON_PC);
        const showId = state.conversationId ?? conversationSeen;
        if (showId) this.deps.onShowOnPc?.(showId);
        if (finished) return;
        park();
        earFinish = stream.finish();
      };
      /** Une ou deux phrases avant « Le détail est sur le PC. » ; une réponse faite pour l'oral se dit en entier. */
      let head = new SpokenHead();
      let wholeReply = false;
      const say = (sentences: string[], when: 'flux' | 'annonce' | 'fin' = 'flux'): void => {
        for (const sentence of sentences) {
          if (earClosed || reflexPhrase) return;
          if (when !== 'annonce' && !head.take(sentence)) {
            closeEar(when === 'fin');
            return;
          }
          if (mark.spokenReadyMs === null) mark.spokenReadyMs = Math.max(0, this.now() - started);
          stream.enqueue(sentence);
          earCount += 1;
        }
      };
      const pending = this.runChat(
        state,
        decision.text,
        followUp,
        link,
        (conversationId) => {
          conversationSeen = conversationId;
          if (wasNew) void this.titleConversation(conversationId, speaker);
        },
        undefined,
        {
          onDelta: (delta, kind) => {
            if (reflexPhrase) return;
            if (kind === 'entier' && !wholeReply) {
              wholeReply = true;
              head = new SpokenHead(SPEAKER_WHOLE_SENTENCES);
            }
            say(streamer.push(delta), kind === 'annonce' ? 'annonce' : 'flux');
          },
          // Fenêtre de suivi coupée : l'en-tête « micro ouvert » part avec le premier son, avant qu'on
          // sache si Jarvis finira par une question. Dans ce cas, pas de phrase d'attente.
          onNews: (news) => {
            if (earCount === 0 && !earClosed && !reflexPhrase && followUpWindowMs(voice) > 0) stream.enqueue(news, true);
          },
          onUpdate: (outcome) => {
            if (outcome.asked) teamAsked = true;
            if (outcome.path) mark.path = outcome.path;
            if (outcome.firstAt !== null && mark.firstTextMs === null) {
              mark.firstTextMs = Math.max(0, outcome.firstAt - started);
            }
            if (reflexPhrase || outcome.refused) return;
            for (const toolName of outcome.tools) {
              const phrase = speakerReflexPhrase(toolName, decision.text, outcome.toolTexts[toolName]);
              if (!phrase) continue;
              reflexPhrase = phrase;
              mark.path = 'reflexe';
              stream.discard();
              earClosed = true;
              mark.spokenReadyMs = Math.max(0, this.now() - started);
              stream.enqueue(phrase);
              if (outcome.conversationId) this.deps.onShowOnPc?.(outcome.conversationId);
              break;
            }
          },
        },
      );
      const outcome = await pending;
      if (!parked && outcome.conversationId) {
        const imageStillRunning = imageAtStart !== null && state.image === imageAtStart;
        const imageEndedDuring = imageAtStart !== null && state.image === null;
        if (!imageStillRunning && !imageEndedDuring) {
          state.conversationId = outcome.conversationId;
          if (wasNew) await this.titleConversation(outcome.conversationId, speaker);
        } else if (wasNew) {
          await this.titleConversation(outcome.conversationId, speaker);
        }
      } else if (parked) {
        const jobChat = state.live?.chat ?? null;
        void Promise.resolve(outcome).then((final) => {
          if (!jobChat || state.live?.chat !== jobChat) return;
          state.live = null;
          if (state.chat === null) {
            state.chat = jobChat;
            state.conversationId = final.conversationId;
          }
          if (final.conversationId && (final.refused || final.missionProposal)) {
            this.deps.onShowOnPc?.(final.conversationId);
          }
        });
      }
      if (link.gone && !stream.started) {
        note(mark.path);
        return;
      }
      if (outcome.notAddressed && !stream.started) {
        note('reflexe');
        return this.noReply(res, transcript);
      }
      if (outcome.refused) {
        stream.discard();
        earClosed = true;
        stream.enqueue(SPEAKER_CONFIRMATION_REFUSAL);
      } else if (!reflexPhrase && !earClosed) {
        say(streamer.flush(), 'fin');
        const full = outcome.reply || outcome.fromMessages;
        if (!stream.queued && full) {
          const late = new SentenceStreamer();
          say([...late.push(full), ...late.flush()], 'fin');
        }
        const ears = speakerReplyForEars(full);
        if (outcome.plan || wholeReply) {
          if ((outcome.plan || ears.showOnPc) && outcome.conversationId) this.deps.onShowOnPc?.(outcome.conversationId);
        } else if (ears.showOnPc && ears.spoken.includes(SPEAKER_DETAIL_ON_PC) && !earClosed) {
          stream.enqueue(SPEAKER_DETAIL_ON_PC);
          if (outcome.conversationId) this.deps.onShowOnPc?.(outcome.conversationId);
        } else if (ears.showOnPc && outcome.conversationId) {
          this.deps.onShowOnPc?.(outcome.conversationId);
        }
        if (outcome.missionProposal) stream.enqueue(SPEAKER_MISSION_PROPOSAL);
      }
      if (!stream.queued && outcome.error) stream.enqueue(SPEAKER_NO_REPLY);
      if (outcome.news) {
        // Le micro s'est déjà refermé sur « Le détail est sur le PC. » : une annonce à part.
        if (parked) this.say([speaker.id], outcome.news);
        else stream.enqueue(outcome.news);
      }
      if (!stream.queued && !stream.started) {
        note(mark.path);
        return this.noReply(res, transcript);
      }
      if (earClosed && parked) await earFinish;
      else {
        const responseStarted = this.now();
        await stream.finish();
        mark.responseMs = Math.max(0, this.now() - responseStarted);
      }
      if (stream.failed && !stream.started) throw new HttpError(500, stream.failed);
      note(mark.path);
    } finally {
      note();
      link.release();
      if (!parked) state.busy = false;
    }
  }

  /**
   * Flux de réponse : une file de phrases, synthétisées une à une et envoyées dès que possible ;
   * l'entête HTTP et l'entête WAV partent avec la première. Une synthèse qui échoue avant la
   * première phrase remonte en erreur ; après, le flux s'arrête proprement.
   */
  private openStream(
    res: ServerResponse,
    link: TurnLink,
    state: SpeakerState,
    headersFor: (firstSentence: string) => Record<string, string>,
    onFirstSound: () => void,
    onSynth: (ms: number) => void,
  ): SpeakerStream {
    let stopped = false;
    const stream: SpeakerStream = {
      started: false,
      queued: 0,
      failed: null,
      discard: () => {
        generation += 1;
        if (!stream.started) stream.queued = 0;
      },
      stop: () => {
        stopped = true;
        generation += 1;
        state.streams.delete(stream);
        if (stream.started && !res.writableEnded) res.end();
      },
      enqueue: (sentence: string, news = false) => {
        if (stopped) return;
        if (!news) stream.queued += 1;
        const mine = generation;
        chain = chain.then(async () => {
          if (link.gone || stream.failed || stopped || mine !== generation) return;
          let wav: Uint8Array;
          const synthStarted = this.now();
          try {
            wav = await this.voice(state.speaker.id, sentence);
          } catch (error) {
            stream.failed = error instanceof Error ? error.message : String(error);
            this.deps.log?.(`[enceinte] synthèse impossible : ${stream.failed}`);
            return;
          }
          onSynth(Math.max(0, this.now() - synthStarted));
          if (link.gone || stopped || mine !== generation) return;
          state.spoken.push({ text: sentence, at: this.now() });
          if (!stream.started) {
            stream.started = true;
            res.writeHead(200, { 'Content-Type': 'audio/wav', ...headersFor(sentence) });
            res.write(Buffer.from(streamingWavHeader()));
          }
          const pcm = wavPcmBytes(wav);
          await new Promise<void>((resolve) => {
            if (!res.write(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength))) res.once('drain', () => resolve());
            else resolve();
          });
          if (!news) onFirstSound();
        });
      },
      finish: async () => {
        await chain;
        state.streams.delete(stream);
        if (stream.started && !res.writableEnded) res.end();
        else if (stopped && !res.headersSent) {
          // Coupé avant le premier son : rien à jouer, la carte écoute déjà la suite.
          res.writeHead(204, { [SPEAKER_HEADER_CONTINUE]: '0' });
          res.end();
        }
      },
    };
    let chain: Promise<void> = Promise.resolve();
    let generation = 0;
    state.streams.add(stream);
    return stream;
  }

  /**
   * Suit la connexion d'une phrase : fermée par la carte, ou trop longue côté PC. Dans les deux cas
   * la session de chat est annulée tout de suite (le modèle et les outils s'arrêtent, rien n'est
   * exécuté pour personne) et `busy` est rendu par `turn`.
   */
  private watchLink(res: ServerResponse): TurnLink {
    const listeners = new Set<() => void>();
    let bound: SpeakerChat | null = null;
    const link: TurnLink = {
      gone: false,
      timedOut: false,
      detached: false,
      listeners,
      bind: (chat) => {
        bound = chat;
      },
      release: () => {
        clearTimeout(timer);
        res.off('close', onClose);
        listeners.clear();
      },
      detach: () => {
        link.detached = true;
        clearTimeout(timer);
        res.off('close', onClose);
      },
    };
    const drop = (): void => {
      if (link.detached || link.gone) return;
      link.gone = true;
      bound?.cancel();
      for (const listener of listeners) listener();
      listeners.clear();
    };
    const onClose = (): void => {
      if (!res.writableEnded) drop();
    };
    const timer = setTimeout(() => {
      link.timedOut = true;
      drop();
      if (!res.headersSent) sendJson(res, 504, { error: 'Jarvis a mis trop longtemps à répondre.' }, { [SPEAKER_HEADER_CONTINUE]: '0' });
      else res.destroy();
    }, this.deps.turnTimeoutMs ?? SPEAKER_TURN_TIMEOUT_MS);
    res.on('close', onClose);
    return link;
  }

  /** Rien à dire : 204, l'enceinte retourne en veille. */
  private noReply(res: ServerResponse, transcript: string): void {
    res.writeHead(204, {
      [SPEAKER_HEADER_CONTINUE]: '0',
      [SPEAKER_HEADER_TRANSCRIPT]: encodeURIComponent(transcript),
    });
    res.end();
  }

  /** Une seule phrase, dite hors de la discussion (Whisper indisponible…) ; si même la voix manque, JSON. */
  private async sayOnce(res: ServerResponse, status: number, text: string, speakerId: string): Promise<void> {
    let wav: Uint8Array;
    try {
      wav = await this.voice(speakerId, text);
    } catch {
      return sendJson(res, status, { error: text }, { [SPEAKER_HEADER_CONTINUE]: '0' });
    }
    res.writeHead(status, {
      'Content-Type': 'audio/wav',
      'Content-Length': String(wav.byteLength),
      [SPEAKER_HEADER_CONTINUE]: '0',
    });
    res.end(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength));
  }

  /**
   * Image : la carte reçoit tout de suite la phrase d'attente. Le calcul continue sur le PC
   * (fermer cette réponse HTTP ne l'annule pas). La phrase de fin est dans la discussion,
   * pas renvoyée à l'enceinte : il n'y a pas de canal pour la prévenir plus tard.
   */
  private async backgroundImage(
    res: ServerResponse,
    state: SpeakerState,
    speaker: Speaker,
    text: string,
    transcript: string,
    followUp: boolean,
    link: TurnLink,
  ): Promise<void> {
    link.detach();
    const imageChat = state.chat ?? this.deps.chatFor(speaker);
    const imageConversationId = state.conversationId;
    // La phrase suivante ne doit pas entrer dans cette session : send() annulerait l'image.
    state.chat = null;
    state.conversationId = null;
    const job = { chat: imageChat, conversationId: imageConversationId };
    state.image = job;
    link.bind(imageChat);

    const show = (conversationId: string): void => {
      if (!conversationId) return;
      if (state.image === job) {
        const fresh = job.conversationId === null;
        job.conversationId = conversationId;
        if (fresh) void this.titleConversation(conversationId, speaker);
      }
      this.deps.onShowOnPc?.(conversationId);
    };
    void this.runChat(state, text, followUp, link, show, {
      chat: imageChat,
      conversationId: imageConversationId,
    }).then((outcome) => {
      const id = outcome.conversationId ?? job.conversationId;
      if (outcome.news) this.say([speaker.id], outcome.news);
      if (id) {
        void this.titleConversation(id, speaker);
        this.deps.onShowOnPc?.(id);
      }
      if (state.image !== job) return;
      state.image = null;
      state.chat = imageChat;
      state.conversationId = id;
    });
    const wav = await this.voice(speaker.id, SPEAKER_IMAGE_WAIT);
    if (res.headersSent) return;
    res.writeHead(200, {
      'Content-Type': 'audio/wav',
      'Content-Length': String(wav.byteLength),
      // Pas de suivi : le micro se referme. Une phrase dite pendant l'image ne doit pas partir dans ce tour.
      [SPEAKER_HEADER_CONTINUE]: '0',
      [SPEAKER_HEADER_TRANSCRIPT]: encodeURIComponent(transcript),
    });
    res.end(Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength));
  }

  /**
   * Un tour de la session de l'enceinte. Une carte de confirmation est **refusée** tout de suite
   * (aucun écran sur une enceinte) et Jarvis le dira ; `not_addressed` (5.0.62) = rien à dire.
   */
  private runChat(
    state: SpeakerState,
    text: string,
    followUp: boolean,
    link: TurnLink,
    onConversation?: (conversationId: string) => void,
    /** Session déjà choisie (l'image), qui ne doit pas devenir celle des phrases d'après. */
    bound?: { chat: SpeakerChat; conversationId: string | null },
    hooks?: {
      /** `entier` : une réponse déjà faite pour l'oral ; `annonce` : ce qui se dit avant la réponse. */
      onDelta?: (text: string, kind: 'entier' | 'annonce' | null) => void;
      /** Une phrase d'attente, à dire avant la réponse. */
      onNews?: (text: string) => void;
      onUpdate?: (outcome: ChatOutcome, finished: boolean) => void;
    },
  ): Promise<ChatOutcome> {
    const conversationId = bound ? bound.conversationId : state.conversationId;
    const outcome: ChatOutcome = {
      reply: '',
      refused: false,
      notAddressed: false,
      error: null,
      conversationId,
      missionProposal: false,
      tools: [],
      toolTexts: {},
      asked: false,
      plan: false,
      path: 'cerveau',
      firstAt: null,
      fromMessages: '',
      news: '',
    };
    let fromMessages = '';
    const chat = bound?.chat ?? state.chat ?? (state.chat = this.deps.chatFor(state.speaker));
    link.bind(chat);
    const sender: SpeakerSender = {
      isDestroyed: () => link.gone && !link.detached,
      send: (_channel, event) => {
        if (link.gone && !link.detached) return;
        switch (event.type) {
          case 'started':
            outcome.conversationId = event.conversationId;
            onConversation?.(event.conversationId);
            break;
          case 'route':
            // Une équipe a passé la demande à une autre : le chemin du chrono reste celui du départ.
            if (event.how !== 'changement') outcome.path = chronoPath(event.how, event.model);
            hooks?.onUpdate?.(outcome, false);
            break;
          case 'delta':
            if (!event.notice) outcome.reply += event.text;
            if (outcome.firstAt === null) outcome.firstAt = this.now();
            hooks?.onUpdate?.(outcome, false);
            // Après une carte refusée, le texte du modèle (« tu as refusé… ») ne s'adresse pas à l'enceinte.
            if (!outcome.refused) hooks?.onDelta?.(event.text, event.whole ? 'entier' : event.notice ? 'annonce' : null);
            break;
          case 'tool_result':
            // 5.0.77 : « Sur la Devialet ou sur le PC ? » est un résultat « ok » de spotify_play qui
            // n'a rien lancé : pas de phrase réflexe « C'est parti » à sa place, la question est dite.
            // Une étape d'un plan n'a pas sa phrase réflexe : « C'est parti » ferait taire la suite.
            if (event.status === 'ok' && !event.step && !isSpotifyDeviceQuestion(event.content)) {
              outcome.tools.push(event.toolName);
              outcome.toolTexts[event.toolName] = event.content;
            }
            // La question d'une équipe arrive juste après ce résultat : elle est dite, et sa réponse attendue.
            if (event.asks || (event.status === 'ok' && event.toolName === ASK_PRECISION_TOOL)) outcome.asked = true;
            hooks?.onUpdate?.(outcome, false);
            break;
          case 'mission_proposal':
            outcome.missionProposal = true;
            hooks?.onUpdate?.(outcome, false);
            break;
          case 'waiting':
            if (event.say) hooks?.onNews?.(event.say);
            break;
          case 'news':
            outcome.news = event.message.content;
            break;
          case 'plan':
            // Une étape attend une réponse, ou « Je continue ? » : le micro reste ouvert.
            if (event.plan.state === 'pause') outcome.asked = true;
            outcome.plan = true;
            hooks?.onUpdate?.(outcome, false);
            break;
          case 'confirm':
            chat.respondConfirmation(event.requestId, false);
            // Pendant un plan, sa réponse finale dit ce qui est fait et ce qui attend un accord.
            if (event.step) break;
            outcome.refused = true;
            hooks?.onUpdate?.(outcome, true);
            break;
          case 'not_addressed':
            outcome.notAddressed = true;
            hooks?.onUpdate?.(outcome, true);
            break;
          case 'error':
            outcome.error = event.message;
            break;
          case 'done':
            fromMessages = lastAssistantText(event.messages);
            if (!outcome.reply.trim() && fromMessages) outcome.reply = fromMessages;
            outcome.fromMessages = fromMessages;
            hooks?.onUpdate?.(outcome, true);
            break;
          default:
            break;
        }
      },
      once: (_event, listener) => {
        link.listeners.add(listener);
      },
      removeListener: (_event, listener) => {
        link.listeners.delete(listener);
      },
    };
    const rulesOnly = followUp && this.deps.rulesOnlyAddressee?.() === true;
    return chat
      .send(sender, {
        conversationId,
        text,
        source: 'voice',
        ...(followUp ? { followUp: true } : {}),
        ...(rulesOnly ? { rulesOnlyAddressee: true } : {}),
        place: { kind: 'enceinte', name: state.speaker.name },
      })
      .then(() => ({ ...outcome, reply: outcome.reply.trim(), fromMessages }))
      .catch((error: unknown) => {
        outcome.error = error instanceof Error ? error.message : String(error);
        hooks?.onUpdate?.(outcome, true);
        return { ...outcome, fromMessages };
      });
  }

  /** Titre de l'historique préfixé du nom de l'enceinte (format inchangé par ailleurs). */
  private async titleConversation(conversationId: string, speaker: Speaker): Promise<void> {
    const store = this.deps.conversations;
    if (!store || this.deps.sharedDiscussion?.()) return;
    try {
      const prefix = `${speaker.name} · `;
      await store.update(conversationId, (conversation) =>
        !conversation || conversation.title.startsWith(prefix) ? null : { ...conversation, title: `${prefix}${conversation.title}` },
      );
    } catch (error) {
      this.deps.log?.(`[enceinte] titre non changé : ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
