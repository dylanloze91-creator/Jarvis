import { timingSafeEqual, randomBytes, randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  PHONE_PAIRING_MAX_ATTEMPTS,
  PHONE_PAIRING_TTL_MS,
  phoneChatRequestSchema,
  PHONE_PHOTO_MAX_BASE64,
  typeDesOctets,
  phoneConfirmRequestSchema,
  phonePairRequestSchema,
  phonePushRequestSchema,
  phoneSettingChangeSchema,
  phoneShortcutRequestSchema,
  deviceLabel,
  discussionMark,
  hidePrivateAnswers,
  scrubSharedPaths,
  shownMessages,
  SIRI_BAD_KEY,
  SIRI_LATE_FAILED,
  SIRI_LATE_READY,
  SIRI_PATH,
  siriRequestText,
  SharedPathStream,
  type PhoneSharedFile,
  type ScrubOptions,
  phoneSpeakRequestSchema,
  phoneTeamValidationSchema,
  pensebeteActionSchema,
  retainedActionSchema,
  speechTextForSpeaker,
  type AtelierEtat,
  type Conversation,
  type PenseBeteAction,
  type RetainedAction,
  type RetainedView,
  type PenseBeteSnapshot,
  type PhoneSettingValue,
  type PhoneSettingsView,
  ANSWER_API_PREFIX,
  ANSWER_PAGE_PREFIX,
} from '@jarvis/core';
import type { ChatEvent, SendChatInput, TeamValidationInput } from '../../shared/ipc.js';
import type { InitiativeService } from '../initiative/service.js';
import { answeredPage, askPage, sendAnswerPage } from './pageReponse.js';
import { PHONE_NUEE_CSS, PHONE_NUEE_HTML, PHONE_NUEE_JS } from './pageNuee.js';
import { PHONE_CSS, PHONE_HTML, PHONE_JS, PHONE_MANIFEST, PHONE_SW } from './page.js';
import type { PhoneFilesBridge } from './partage.js';
import type { PhonePushBridge } from './push.js';
import { PhoneSiri, type PhoneSiriDeps } from './siri.js';
import type { PhoneDevice, PhoneStore } from './store.js';

/**
 * 5.0.63 — serveur du téléphone. Écoute **seulement 127.0.0.1** : c'est `tailscale serve` qui le
 * publie en HTTPS sur le réseau privé de l'utilisateur (jamais sur Internet, jamais sur le Wi-Fi).
 * Chaque appel `/api/*` (sauf le jumelage) exige le jeton d'un appareil relié. Le téléphone a les
 * mêmes pouvoirs que la fenêtre de discussion, avec les mêmes cartes de confirmation.
 */

/** Ce que la session de chat attend de « l'émetteur » (ici, la réponse HTTP en flux). */
export interface PhoneSender {
  isDestroyed(): boolean;
  send(channel: string, event: ChatEvent): void;
  once(event: 'destroyed', listener: () => void): void;
  removeListener(event: 'destroyed', listener: () => void): void;
}

export interface PhoneChat {
  send(sender: PhoneSender, input: SendChatInput): Promise<void>;
  respondConfirmation(requestId: string, approved: boolean): void;
  cancel(): void;
}

/**
 * Onglet « Réglages » du téléphone (22 décembre 2026). La liste blanche et les contrôles vivent
 * dans le cœur (`phoneSettings.ts`) : le serveur ne fait que passer la vue et le changement.
 */
export interface PhoneSettingsBridge {
  /** Les réglages offerts au téléphone : jamais une clé, une adresse ni un dossier. */
  view: () => PhoneSettingsView;
  /** Applique un changement par le chemin d'enregistrement du PC. Refusé : la phrase à montrer, rien n'est écrit. */
  change: (path: string, value: PhoneSettingValue) => Promise<{ ok: true } | { ok: false; error: string }>;
}

/**
 * Bases du quotidien sur le téléphone : listes de choses à faire, rappels, notes. Le téléphone voit
 * les mêmes données que le PC, sans le chemin du dossier des notes.
 */
export interface PhonePenseBeteBridge {
  snapshot: () => Promise<PenseBeteSnapshot>;
  act: (action: PenseBeteAction) => Promise<{ ok: boolean; text: string }>;
  readNote: (name: string) => Promise<{ name: string; content: string; updatedAt: number } | null>;
}

/** Le texte d'une note envoyé au téléphone, au plus (le reste se lit sur le PC). */
export const PHONE_NOTE_MAX_CHARS = 60_000;

/** Ce que le téléphone reçoit : jamais le dossier des notes du PC. */
function phoneDailyView(snapshot: PenseBeteSnapshot): Omit<PenseBeteSnapshot, 'notesFolder'> {
  return { lists: snapshot.lists, reminders: snapshot.reminders, notes: snapshot.notes, now: snapshot.now };
}

/** Lot 5b — ce que Jarvis a retenu tout seul, montré et corrigé depuis le téléphone. */
export interface PhoneMemoryBridge {
  view: () => Promise<RetainedView>;
  act: (action: RetainedAction) => Promise<{ ok: boolean; text: string }>;
  latest: () => Promise<{ id: string; content: string }[]>;
}

/** Carte 09e — la boîte à idées : ce qui reste à trier, et le choix pour une idée. */
export interface PhoneIdeasBridge {
  fresh: () => Promise<readonly { id: string; texte: string; date: string; projet: string | null; propose?: { titre: string; projet: string | null; commeTexte: string | null } }[]>;
  decide: (id: string, choix: 'garder' | 'ecarter' | 'donner') => Promise<{ ok: boolean; text: string }>;
}
const IDEA_CHOICES = ['garder', 'ecarter', 'donner'] as const;
/** Rien d'autre qu'un numéro d'idée et un des trois choix : pas de texte, pas de chemin. */
function readIdeaChoice(body: unknown): { id: string; choix: (typeof IDEA_CHOICES)[number] } | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { id, choix, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length > 0 || typeof id !== 'string' || !id || id.length > 80) return null;
  const chosen = IDEA_CHOICES.find((one) => one === choix);
  return chosen ? { id, choix: chosen } : null;
}
/** Seulement ce que la page montre : ni l'état, ni rien d'autre du carnet. */
const ideasView = async (bridge: PhoneIdeasBridge) => ({ idees: (await bridge.fresh()).map(({ id, texte, date, projet, propose }) => ({ id, texte, date, projet, ...(propose ? { propose: { titre: propose.titre, projet: propose.projet, commeTexte: propose.commeTexte } } : {}) })) });

export type PhoneInitiativeBridge = Pick<InitiativeService, 'on' | 'view' | 'setMode' | 'pending' | 'answered' | 'take' | 'claim'>;

export interface PhoneServerDeps {
  store: Pick<PhoneStore, 'verify' | 'addDevice' | 'shortcutOf' | 'createShortcut' | 'removeShortcut' | 'verifyShortcut'>;
  chat: PhoneChat;
  validateTeam: (input: TeamValidationInput) => Promise<{ ok: true } | { ok: false; error: string }>;
  conversation: (id: string) => Promise<Conversation | null>;
  /**
   * Lot 5a — la discussion commune au PC, au téléphone et aux enceintes. `state` rend `null` quand chaque
   * appareil a la sienne ; `id` nul : aucune en cours. Absent : la page garde sa discussion, comme avant.
   */
  discussion?: {
    state: () => Promise<{ id: string | null; changedAt: number } | null>;
    startNew: () => Promise<string>;
  };
  icon: () => Promise<Buffer | null>;
  version: () => string;
  /** `piper` si le PC peut servir un WAV Piper, sinon le téléphone garde sa voix. */
  phoneVoice: () => Promise<'piper' | 'device'>;
  /** Synthèse locale pour `/api/speak` (texte déjà nettoyé). */
  synthesizeSpeech?: (text: string) => Promise<Uint8Array>;
  onPaired?: (device: PhoneDevice) => void;
  /**
   * Atelier 3D (Jarvis Test) : lit une image ou le STL d'une version, par le même contrôle que la
   * fenêtre (nom simple, dossier de pièce, sous le dossier de l'atelier). Absent : pas de carte de
   * pièce sur le téléphone, le texte seulement.
   */
  fichierAtelier?: (dossier: string, fichier: string) => Promise<Uint8Array>;
  /** Listes, rappels et notes. Absent : `/api/quotidien` répond 404 et le bouton reste caché. */
  pensebete?: PhonePenseBeteBridge;
  /** Lot 5b — ce que Jarvis a retenu. Absent : `/api/memoire` répond 404 et l'entrée reste cachée. */
  memory?: PhoneMemoryBridge;
  /** Carte 09e — la boîte à idées. Absent : `/api/idees` répond 404. */
  ideas?: PhoneIdeasBridge;
  /**
   * Lot 6 — maison ou dehors, et la question d'une nouvelle (« je lance la suivante ? »). Absent, ou sans
   * chef d'orchestre : `/api/mode` répond 404 et la page est celle d'avant.
   */
  initiative?: PhoneInitiativeBridge;
  /** Carte 18b : l'aspect choisi sur le PC est « Nuée ». Absent ou faux : la page d'avant. */
  nuee?: () => boolean;
  /** Réglages offerts au téléphone. Absent : `/api/settings` répond 404 et l'onglet reste caché. */
  settings?: PhoneSettingsBridge;
  /**
   * Fichiers fabriqués pendant un tour du téléphone (image, pièce 3D, capture), offerts à ce
   * téléphone sous un identifiant opaque. Absent : rien n'est joint et les textes partent tels quels.
   */
  files?: PhoneFilesBridge;
  /**
   * Notifications des rappels (Web Push de la page installée sur l'écran d'accueil). Absent :
   * `/api/push` répond 404 et la page ne propose rien.
   */
  push?: PhonePushBridge;
  /**
   * Raccourci de l'iPhone (« Dis Siri, Jarvis ») : une session de chat par clé de raccourci.
   * Absent : `/api/siri` et `/api/raccourci` répondent 404 et la page ne propose rien.
   */
  siri?: Pick<PhoneSiriDeps, 'chatFor' | 'conversations' | 'deadlineMs' | 'sharedDiscussion'>;
  /** Vrai si les yeux sont allumés. Absent ou faux : pas de bouton photo, et une photo envoyée est refusée. */
  yeux?: () => boolean;
  /** Silence au bout duquel le flux d'une réponse envoie une ligne « ping » (essais). Absent : 10 s. */
  keepAliveMs?: number;
  log?: (line: string) => void;
  now?: () => number;
}

/**
 * 22 décembre 2026 — le tour en cours (ou le dernier) d'un téléphone, gardé en mémoire seulement.
 * Le 22 décembre, « Je passe la main à Qwen 4 » n'a été suivi de rien pendant plus de 8 minutes :
 * rien ne partait vers le téléphone pendant l'attente (sa connexion pouvait se couper sans bruit),
 * et une erreur dite pendant ce temps n'était écrite nulle part. Désormais le flux envoie une
 * ligne au moins toutes les 10 secondes, et `GET /api/turn` dit où en est la demande : la page
 * qui a perdu sa connexion, ou qui a été rechargée, retrouve la suite.
 */
export interface PhoneTurn {
  id: string;
  conversationId: string | null;
  /** La demande du téléphone (rendue à lui seul). */
  text: string;
  /** Le texte de la réponse reçu jusqu'ici. */
  reply: string;
  /** Dernière nouvelle d'attente (« Je charge Qwen 4… »). */
  news: string | null;
  error: string | null;
  active: boolean;
  startedAt: number;
  endedAt: number | null;
}

/** Silence maximal du flux d'une réponse : au-delà, une ligne « ping » part vers le téléphone. */
export const PHONE_KEEPALIVE_MS = 10_000;
/** Un tour fini reste lisible par `/api/turn` pendant ce temps (erreur à montrer après un rechargement). */
export const PHONE_TURN_KEPT_MS = 30 * 60_000;
const MAX_TURN_REPLY = 20_000;

/** Lien d'un fichier de l'atelier vers le téléphone : à usage unique, 2 minutes, un seul appareil. */
export const PHONE_ATELIER_TTL_MS = 2 * 60_000;

type EtatPiece = Extract<AtelierEtat, { etape: 'piece' }>;

/** Ce que le téléphone reçoit d'une pièce : le résumé et des liens, jamais un chemin ni un dossier. */
export interface CartePieceTelephone {
  type: 'atelier';
  nom: string;
  numero: number;
  fiche: string;
  changement?: string;
  mesures: { nom: string; valeur: string }[];
  images: { vue: 'trois-quarts' | 'dessus'; url: string }[];
  /** Le STL de la version, pour la vue 3D qu'on tourne au doigt. */
  modele?: string;
}

/** Un fichier joint à la discussion du téléphone : un nom et un lien, jamais un chemin du PC. */
export interface FichierTelephone extends PhoneSharedFile {
  type: 'fichier';
  url: string;
}

function fichierTelephone(file: PhoneSharedFile): FichierTelephone {
  return { type: 'fichier', id: file.id, nom: file.nom, genre: file.genre, taille: file.taille, url: `/api/fichier/${file.id}` };
}

/** Passe chaque texte d'une valeur (objet, liste) par `clean` ; le reste est recopié tel quel. */
function mapStrings(value: unknown, clean: (text: string) => string): unknown {
  if (typeof value === 'string') return clean(value);
  if (Array.isArray(value)) return value.map((entry) => mapStrings(entry, clean));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, mapStrings(entry, clean)]));
  }
  return value;
}

export interface PhonePairing {
  code: string;
  expiresAt: number;
}

const MAX_BODY = 64 * 1024;
const MAX_HISTORY = 80;

const PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  // `blob:` : les images de l'atelier, lues avec le jeton puis montrées depuis la mémoire de la page.
  "img-src 'self' blob:",
  "connect-src 'self'",
  "manifest-src 'self'",
  // Le service worker des notifications (`/sw.js`), servi par ce serveur et par lui seul.
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Hôtes acceptés : la boucle locale et les noms `*.ts.net` de Tailscale. Un autre nom (site piégé
 * qui fait pointer son domaine sur 127.0.0.1) est refusé.
 */
export function allowedPhoneHost(host: string | undefined): boolean {
  if (!host) return false;
  const name = host.trim().toLowerCase().replace(/:\d+$/, '');
  return name === '127.0.0.1' || name === 'localhost' || name === '[::1]' || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(name);
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readText(req: IncomingMessage, max = MAX_BODY): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > max) throw new HttpError(413, 'Message trop long.');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readJson(req: IncomingMessage, max = MAX_BODY): Promise<unknown> {
  const type = String(req.headers['content-type'] ?? '');
  // JSON obligatoire : une page d'un autre site ne peut pas l'envoyer sans autorisation préalable (CORS).
  if (!/^application\/json\b/i.test(type)) throw new HttpError(415, 'Format attendu : JSON.');
  const text = await readText(req, max);
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw new HttpError(400, 'JSON illisible.');
  }
}

function bearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  const match = typeof header === 'string' ? /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(header.trim()) : null;
  return match ? match[1]! : null;
}

function sameCode(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export class PhoneServer {
  private server: Server | null = null;
  private pairing: (PhonePairing & { attempts: number }) | null = null;
  private boundPort: number | null = null;

  /** Le raccourci de l'iPhone, s'il est branché. */
  private readonly siri: PhoneSiri | null;

  constructor(private readonly deps: PhoneServerDeps) {
    this.siri = deps.siri
      ? new PhoneSiri({
          ...deps.siri,
          files: deps.files,
          now: () => this.now(),
          log: deps.log,
          // La réponse est arrivée après la phrase d'attente : une notification, si ce téléphone en reçoit.
          onLateAnswer: (deviceId, ok) => {
            void deps.push
              ?.notifyDevice?.(deviceId, {
                title: 'Jarvis',
                body: ok ? SIRI_LATE_READY : SIRI_LATE_FAILED,
                tag: 'raccourci',
                ttlSeconds: 3600,
                url: '/#siri',
              })
              .catch(() => undefined);
          },
        })
      : null;
  }

  /** Un téléphone vient d'être retiré : sa clé de raccourci n'existe plus, sa discussion s'arrête. */
  forgetDevice(deviceId: string): void {
    this.siri?.forgetDevice(deviceId);
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  get port(): number | null {
    return this.boundPort;
  }

  get running(): boolean {
    return this.server !== null;
  }

  /** Démarre sur 127.0.0.1. Port déjà pris : erreur, rien ne reste ouvert. */
  start(port: number): Promise<void> {
    if (this.server) return Promise.resolve();
    const server = createServer((req, res) => {
      void this.handle(req, res).catch((error: unknown) => {
        if (error instanceof HttpError) sendJson(res, error.status, { error: error.message });
        else {
          this.deps.log?.(`[téléphone] erreur : ${error instanceof Error ? error.message : String(error)}`);
          sendJson(res, 500, { error: 'Erreur de Jarvis.' });
        }
      });
    });
    // Le flux d'une réponse peut durer plusieurs minutes (outils, confirmation).
    server.requestTimeout = 0;
    server.headersTimeout = 30_000;
    return new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', reject);
        server.on('error', (error) => this.deps.log?.(`[téléphone] serveur : ${error.message}`));
        this.server = server;
        const address = server.address();
        this.boundPort = typeof address === 'object' && address ? address.port : port;
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    this.boundPort = null;
    this.pairing = null;
    if (!server) return;
    this.deps.chat.cancel();
    this.siri?.stop();
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }

  /** Nouveau code de jumelage (remplace le précédent). */
  startPairing(): PhonePairing {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    this.pairing = { code, expiresAt: this.now() + PHONE_PAIRING_TTL_MS, attempts: 0 };
    return { code, expiresAt: this.pairing.expiresAt };
  }

  cancelPairing(): void {
    this.pairing = null;
  }

  currentPairing(): PhonePairing | null {
    if (!this.pairing || this.now() > this.pairing.expiresAt) return null;
    return { code: this.pairing.code, expiresAt: this.pairing.expiresAt };
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    if (!allowedPhoneHost(req.headers.host)) throw new HttpError(421, 'Adresse non reconnue.');
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const method = req.method ?? 'GET';
    const path = url.pathname;

    if (!path.startsWith('/api/')) {
      if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'Méthode refusée.');
      if (path.startsWith(ANSWER_PAGE_PREFIX) && this.deps.initiative) {
        // La regarder n'use pas le jeton : un aperçu de lien ne répond pas à sa place.
        const token = path.slice(ANSWER_PAGE_PREFIX.length);
        return sendAnswerPage(res, askPage(this.deps.initiative.pending(token), token));
      }
      return this.serveStatic(path, res);
    }

    // Le bouton d'une notification n'a pas le jeton du téléphone : le sien ne vaut que pour cette question.
    if (path.startsWith(ANSWER_API_PREFIX) && this.deps.initiative) {
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const form = /^application\/x-www-form-urlencoded\b/i.test(String(req.headers['content-type'] ?? ''));
      const reply = form ? new URLSearchParams(await readText(req)).get('r') : ((await readJson(req)) as { r?: unknown } | null)?.r;
      if (reply !== 'oui' && reply !== 'non') throw new HttpError(400, 'Réponse illisible.');
      const ok = this.deps.initiative.answered(path.slice(ANSWER_API_PREFIX.length), reply === 'oui');
      if (form) return sendAnswerPage(res, answeredPage(ok ? reply : null));
      return sendJson(res, ok ? 200 : 410, { ok });
    }

    if (path === '/api/pair') {
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      return this.pair(await readJson(req), res);
    }

    // Le raccourci de l'iPhone a sa propre clé, qui n'ouvre que cette route.
    if (path === SIRI_PATH) return this.siriTurn(req, res, method);

    const device = this.deps.store.verify(bearer(req));
    if (!device) throw new HttpError(401, 'Ce téléphone n’est pas relié à Jarvis.');

    if (path === '/api/raccourci') {
      const siri = this.siri;
      if (!siri) throw new HttpError(404, 'Raccourci indisponible.');
      const { store } = this.deps;
      // Ce que la page montre : la date de la clé (jamais la clé), la discussion du raccourci, une réponse en attente.
      const view = (): Record<string, unknown> => {
        const shortcut = store.shortcutOf(device.id);
        return { key: shortcut ? { createdAt: shortcut.createdAt } : null, path: SIRI_PATH, ...siri.view(shortcut) };
      };
      if (method === 'GET') return sendJson(res, 200, view());
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const parsed = phoneShortcutRequestSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Demande incomplète.');
      const previous = store.shortcutOf(device.id);
      if (parsed.data.action === 'seen') {
        siri.seen(previous);
        return sendJson(res, 200, { ok: true, ...view() });
      }
      // Clé supprimée ou remplacée : l'ancienne ne marche plus, sa discussion s'arrête là.
      if (previous) siri.forget(previous.id);
      if (parsed.data.action === 'remove') {
        await store.removeShortcut(device.id);
        this.deps.log?.(`[téléphone] clé de raccourci supprimée pour ${device.name}`);
        return sendJson(res, 200, { ok: true, ...view() });
      }
      const made = await store.createShortcut(device.id, this.now());
      if (!made) throw new HttpError(401, 'Ce téléphone n’est pas relié à Jarvis.');
      this.deps.log?.(`[téléphone] clé de raccourci créée pour ${device.name}`);
      // La clé n'est rendue que cette fois-ci : le PC n'en garde que l'empreinte.
      return sendJson(res, 200, { ok: true, secret: made.token, ...view() });
    }

    if (path === '/api/me' && method === 'GET') {
      const voice = await this.deps.phoneVoice();
      return sendJson(res, 200, { device: device.name, version: this.deps.version(), voice, ...(this.deps.yeux?.() ? { yeux: true } : {}) });
    }
    if (path === '/api/conversation' && method === 'GET') {
      const id = url.searchParams.get('id') ?? '';
      if (!/^[\w-]{1,80}$/.test(id)) throw new HttpError(400, 'Discussion inconnue.');
      const conversation = await this.deps.conversation(id);
      if (!conversation) throw new HttpError(404, 'Discussion introuvable.');
      const share = this.deps.files;
      // La demande encore en cours de ce téléphone est montrée par la page elle-même (`/api/turn`). Une
      // réponse tirée d'un contenu privé du PC (le presse-papiers) ne quitte pas le PC.
      const running = this.turns.get(device.id)?.active ? this.turnMessages.get(device.id) : undefined;
      const shown = shownMessages(hidePrivateAnswers(conversation.messages)).filter((message) => message.id !== running);
      const messages = shown
        .slice(-MAX_HISTORY)
        .map((message) => {
          const from = {
            ...(message.from && message.from.kind !== 'telephone' ? { from: deviceLabel(message.from) } : {}),
            ...(message.plan ? { plan: message.plan } : {}),
            ...(message.yeux ? { photo: true } : {}),
          };
          if (!share || message.role !== 'assistant') return { role: message.role, content: message.content, ...from };
          // Relecture : jamais un chemin du PC. Un fichier encore offert à ce téléphone revient avec
          // son lien ; sinon son nom, « à revoir sur le PC ».
          const cleaned = scrubSharedPaths(message.content, {
            roots: share.roots(),
            lookup: (path) => share.known(device.id, path),
            expiredNote: true,
          });
          const files = new Map<string, PhoneSharedFile>();
          for (const file of [...cleaned.files, ...share.forMessage(device.id, conversation.id, message.id)]) files.set(file.id, file);
          return {
            role: message.role,
            content: cleaned.text,
            ...(files.size ? { files: [...files.values()].map(fichierTelephone) } : {}),
          };
        });
      return sendJson(res, 200, { id: conversation.id, title: conversation.title, messages, mark: discussionMark(shown) });
    }
    if (path === '/api/discussion' && (method === 'GET' || method === 'POST')) {
      const shared = this.deps.discussion;
      if (method === 'POST') {
        await readJson(req);
        // « Nouvelle discussion » : une page blanche pour le PC, le téléphone et les enceintes.
        if (await shared?.state()) await shared?.startNew();
      }
      const state = (await shared?.state()) ?? null;
      const retained = (await this.deps.memory?.latest()) ?? [];
      return sendJson(res, 200, { ...(state ? { shared: true, ...state } : { shared: false, id: null }), ...(retained.length ? { retained } : {}) });
    }
    if (path === '/api/turn' && method === 'GET') {
      const turn = this.turns.get(device.id);
      if (turn && !turn.active && turn.endedAt !== null && this.now() - turn.endedAt > PHONE_TURN_KEPT_MS) {
        this.turns.delete(device.id);
        return sendJson(res, 200, { turn: null });
      }
      return sendJson(res, 200, { turn: turn ? { ...turn, elapsedMs: (turn.endedAt ?? this.now()) - turn.startedAt } : null });
    }
    if (path === '/api/chat' && method === 'POST') {
      const parsed = phoneChatRequestSchema.safeParse(await readJson(req, PHONE_PHOTO_MAX_BASE64 + MAX_BODY));
      if (!parsed.success) throw new HttpError(400, 'Message vide ou trop long.');
      if (parsed.data.photo) {
        if (!this.deps.yeux?.()) throw new HttpError(409, 'Les yeux de Jarvis sont coupés : allume-les dans les réglages, « Les yeux ».');
        if (!typeDesOctets(Buffer.from(parsed.data.photo.slice(0, 32), 'base64'))) throw new HttpError(400, 'Photo illisible : JPEG ou PNG seulement.');
      }
      return this.chat(parsed.data, device, res);
    }
    if (path === '/api/confirm' && method === 'POST') {
      const parsed = phoneConfirmRequestSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Réponse illisible.');
      this.deps.chat.respondConfirmation(parsed.data.requestId, parsed.data.approved);
      return sendJson(res, 200, { ok: true });
    }
    if (path === '/api/cancel' && method === 'POST') {
      await readJson(req);
      this.deps.chat.cancel();
      return sendJson(res, 200, { ok: true });
    }
    if (path === '/api/validate-team' && method === 'POST') {
      const parsed = phoneTeamValidationSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Validation illisible.');
      const result = await this.deps.validateTeam(parsed.data);
      if (!result.ok) throw new HttpError(400, result.error);
      return sendJson(res, 200, { ok: true });
    }
    if (path.startsWith('/api/atelier/fichier/') && method === 'GET') {
      const cle = path.slice('/api/atelier/fichier/'.length);
      const lien = /^[0-9a-f]{32}$/.test(cle) ? this.liensAtelier.get(cle) : undefined;
      // Usage unique : le lien est effacé dès la première lecture, bonne ou non.
      this.liensAtelier.delete(cle);
      if (!lien || this.now() > lien.expire || lien.appareil !== device.id || !this.deps.fichierAtelier) {
        throw new HttpError(404, 'Image expirée : redemande la pièce.');
      }
      const octets = await this.deps.fichierAtelier(lien.dossier, lien.fichier).catch(() => null);
      if (!octets) throw new HttpError(404, 'Image expirée : redemande la pièce.');
      const type = lien.fichier.toLowerCase().endsWith('.png') ? 'image/png' : 'model/stl';
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': octets.byteLength, 'Cache-Control': 'no-store' });
      res.end(Buffer.from(octets));
      return;
    }
    if (path.startsWith('/api/fichier/') && method === 'GET' && this.deps.files) {
      // L'identifiant ne vaut que pour ce téléphone ; le PC revérifie le fichier au moment de le lire.
      const opened = await this.deps.files.open(device.id, path.slice('/api/fichier/'.length));
      if (!opened) throw new HttpError(404, 'Fichier expiré : à revoir sur le PC.');
      res.writeHead(200, {
        'Content-Type': opened.mime,
        'Content-Length': opened.data.byteLength,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(opened.nom)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      res.end(Buffer.from(opened.data));
      return;
    }
    // Ce que l'utilisateur a envoyé depuis le PC (« envoie devis.pdf sur mon téléphone ») : jamais un chemin.
    if (path === '/api/envois' && method === 'GET' && this.deps.files) {
      return sendJson(res, 200, {
        files: this.deps.files.sentTo(device.id).map((file) => ({ ...fichierTelephone(file), quand: file.quand })),
      });
    }
    if (path === '/api/memoire' && this.deps.memory) {
      const bridge = this.deps.memory;
      if (method === 'GET') return sendJson(res, 200, await bridge.view());
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const parsed = retainedActionSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Action illisible.');
      const result = await bridge.act(parsed.data);
      return sendJson(res, 200, { ...result, view: await bridge.view() });
    }
    if (path === '/api/idees' && this.deps.ideas) {
      const bridge = this.deps.ideas;
      if (method === 'GET') return sendJson(res, 200, await ideasView(bridge));
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const chosen = readIdeaChoice(await readJson(req));
      if (!chosen) throw new HttpError(400, 'Choix illisible.');
      const result = await bridge.decide(chosen.id, chosen.choix);
      return sendJson(res, 200, { ...result, ...(await ideasView(bridge)) });
    }
    if (path === '/api/quotidien' && this.deps.pensebete) {
      const bridge = this.deps.pensebete;
      if (method === 'GET') return sendJson(res, 200, phoneDailyView(await bridge.snapshot()));
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      // Même schéma que la fenêtre du PC : textes bornés, aucune action hors de la liste.
      const parsed = pensebeteActionSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Action illisible.');
      const result = await bridge.act(parsed.data);
      return sendJson(res, 200, { ok: result.ok, text: result.text.slice(0, 2_000), view: phoneDailyView(await bridge.snapshot()) });
    }
    if (path === '/api/quotidien/note' && method === 'GET' && this.deps.pensebete) {
      const name = url.searchParams.get('name') ?? '';
      if (!name || name.length > 120) throw new HttpError(400, 'Note inconnue.');
      const note = await this.deps.pensebete.readNote(name);
      if (!note) throw new HttpError(404, 'Note introuvable.');
      const cut = note.content.length > PHONE_NOTE_MAX_CHARS;
      return sendJson(res, 200, { name: note.name, content: cut ? note.content.slice(-PHONE_NOTE_MAX_CHARS) : note.content, cut, updatedAt: note.updatedAt });
    }
    if (path === '/api/mode' && this.deps.initiative?.on()) {
      const { initiative } = this.deps;
      if (method === 'GET') return sendJson(res, 200, await initiative.view());
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const body = (await readJson(req)) as { away?: unknown; take?: unknown; claim?: unknown } | null;
      if (body?.take === true) return sendJson(res, 200, { ok: initiative.take() });
      if (body?.claim === true) return sendJson(res, 200, { ok: initiative.claim() });
      if (typeof body?.away !== 'boolean') throw new HttpError(400, 'Demande incomplète.');
      const text = await initiative.setMode(body.away, { kind: 'telephone' });
      return sendJson(res, 200, { ok: true, text, ...(await initiative.view()) });
    }
    if (path === '/api/settings' && this.deps.settings) {
      const bridge = this.deps.settings;
      if (method === 'GET') return sendJson(res, 200, bridge.view());
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const parsed = phoneSettingChangeSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Réglage illisible.');
      // Un changement à la fois : deux réglages du même bloc envoyés ensemble ne s'écrasent pas.
      const result = await this.queueSettingChange(() => bridge.change(parsed.data.path, parsed.data.value));
      if (!result.ok) throw new HttpError(400, result.error);
      this.deps.log?.(`[téléphone] réglage changé par « ${device.name} » : ${parsed.data.path}`);
      return sendJson(res, 200, { ok: true, view: bridge.view() });
    }
    if (path === '/api/push' && this.deps.push) {
      const bridge = this.deps.push;
      if (method === 'GET') return sendJson(res, 200, await bridge.status(device.id));
      if (method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
      const parsed = phonePushRequestSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Demande illisible.');
      if (parsed.data.action === 'subscribe') {
        // L'adresse de l'abonnement vient du téléphone : seuls les services de notification connus passent.
        const result = await bridge.subscribe(device.id, parsed.data.subscription);
        if (!result.ok) throw new HttpError(400, result.error);
        return sendJson(res, 200, { ok: true, subscribed: true });
      }
      if (parsed.data.action === 'unsubscribe') {
        await bridge.unsubscribe(device.id);
        return sendJson(res, 200, { ok: true, subscribed: false });
      }
      const result = await bridge.test(device.id);
      if (!result.ok) throw new HttpError(502, result.error);
      return sendJson(res, 200, { ok: true });
    }
    if (path === '/api/speak' && method === 'POST') {
      if ((await this.deps.phoneVoice()) !== 'piper') throw new HttpError(503, 'La voix Piper n’est pas disponible sur ce PC.');
      if (!this.deps.synthesizeSpeech) throw new HttpError(503, 'Synthèse vocale indisponible.');
      const parsed = phoneSpeakRequestSchema.safeParse(await readJson(req));
      if (!parsed.success) throw new HttpError(400, 'Texte vide ou trop long (1 500 caractères maximum).');
      const spoken = speechTextForSpeaker(parsed.data.text);
      if (!spoken) throw new HttpError(400, 'Rien à dire après nettoyage du texte.');
      const wav = await this.deps.synthesizeSpeech(spoken);
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': wav.byteLength,
        'Cache-Control': 'no-store',
      });
      res.end(Buffer.from(wav));
      return;
    }
    throw new HttpError(404, 'Introuvable.');
  }

  /**
   * Le raccourci de l'iPhone : une phrase dictée, une réponse courte à dire (pas de flux). La clé du
   * raccourci n'ouvre que cette route ; le jeton d'un téléphone n'y est pas accepté. Chaque refus
   * porte une phrase à dire (`dire`) : le raccourci la lit telle quelle.
   */
  private async siriTurn(req: IncomingMessage, res: ServerResponse, method: string): Promise<void> {
    const siri = this.siri;
    if (!siri) throw new HttpError(404, 'Raccourci indisponible.');
    const say = (status: number, dire: string): void => sendJson(res, status, { dire, continuer: 'non', error: dire });
    if (method !== 'POST') return say(405, 'Méthode refusée.');
    const found = this.deps.store.verifyShortcut(bearer(req));
    if (!found) return say(401, SIRI_BAD_KEY);
    let body: unknown;
    try {
      body = await readJson(req);
    } catch (error) {
      if (error instanceof HttpError) return say(error.status, error.message);
      throw error;
    }
    const request = siriRequestText(body);
    if (!request.ok) return say(request.status, request.dire);
    const result = await siri.ask(found.shortcut, request.text);
    sendJson(res, result.status, result.body);
  }

  private async serveStatic(path: string, res: ServerResponse): Promise<void> {
    const nuee = this.deps.nuee?.() === true;
    const html = nuee ? PHONE_NUEE_HTML : PHONE_HTML;
    const files: Record<string, { type: string; body: string }> = {
      '/': { type: 'text/html; charset=utf-8', body: html },
      '/index.html': { type: 'text/html; charset=utf-8', body: html },
      ...(nuee
        ? {
            '/nuee.css': { type: 'text/css; charset=utf-8', body: PHONE_NUEE_CSS },
            '/nuee.js': { type: 'text/javascript; charset=utf-8', body: PHONE_NUEE_JS },
          }
        : {}),
      '/app.js': { type: 'text/javascript; charset=utf-8', body: PHONE_JS },
      '/app.css': { type: 'text/css; charset=utf-8', body: PHONE_CSS },
      '/manifest.webmanifest': { type: 'application/manifest+json; charset=utf-8', body: PHONE_MANIFEST },
      // Service worker des notifications : à la racine, pour que sa portée soit toute la page.
      '/sw.js': { type: 'text/javascript; charset=utf-8', body: PHONE_SW },
    };
    const file = files[path];
    if (file) {
      res.writeHead(200, {
        'Content-Type': file.type,
        'Cache-Control': 'no-cache',
        ...(file.type.startsWith('text/html') ? { 'Content-Security-Policy': PAGE_POLICY } : {}),
      });
      res.end(file.body);
      return;
    }
    if (path === '/icon.png' || path === '/apple-touch-icon.png') {
      const icon = await this.deps.icon().catch(() => null);
      if (!icon) throw new HttpError(404, 'Introuvable.');
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
      res.end(icon);
      return;
    }
    throw new HttpError(404, 'Introuvable.');
  }

  /** Tour en cours ou dernier tour de chaque téléphone (mémoire seulement, rien sur le disque). */
  private readonly turns = new Map<string, PhoneTurn>();
  /** L'identifiant de la phrase de ce tour, telle qu'elle est écrite dans la discussion. */
  private readonly turnMessages = new Map<string, string>();

  private settingsQueue: Promise<unknown> = Promise.resolve();

  /** Les changements de réglages passent l'un après l'autre, même si l'un d'eux échoue. */
  private queueSettingChange<T>(job: () => Promise<T>): Promise<T> {
    const run = this.settingsQueue.then(job);
    this.settingsQueue = run.catch(() => undefined);
    return run;
  }

  private readonly liensAtelier = new Map<string, { dossier: string; fichier: string; appareil: string; expire: number }>();

  private lienAtelier(dossier: string, fichier: string, device: PhoneDevice): string {
    const maintenant = this.now();
    for (const [cle, lien] of this.liensAtelier) if (maintenant > lien.expire) this.liensAtelier.delete(cle);
    const cle = randomBytes(16).toString('hex');
    this.liensAtelier.set(cle, { dossier, fichier, appareil: device.id, expire: maintenant + PHONE_ATELIER_TTL_MS });
    return `/api/atelier/fichier/${cle}`;
  }

  /** La pièce rendue, pour le téléphone : résumé, mesures, liens à usage unique vers ses images et son STL. */
  private cartePiece(etat: EtatPiece, device: PhoneDevice): CartePieceTelephone | null {
    if (!this.deps.fichierAtelier) return null;
    const version = etat.versions.find((v) => v.numero === etat.versionChoisie) ?? etat.versions.at(-1);
    if (!version) return null;
    const images: CartePieceTelephone['images'] = [];
    if (version.image) images.push({ vue: 'trois-quarts', url: this.lienAtelier(etat.dossier, version.image, device) });
    if (version.imageDessus) images.push({ vue: 'dessus', url: this.lienAtelier(etat.dossier, version.imageDessus, device) });
    return {
      type: 'atelier',
      nom: etat.nom,
      numero: version.numero,
      fiche: version.fiche,
      ...(version.changement ? { changement: version.changement } : {}),
      mesures: version.mesures,
      images,
      ...(version.stl ? { modele: this.lienAtelier(etat.dossier, version.stl, device) } : {}),
    };
  }

  private async pair(body: unknown, res: ServerResponse): Promise<void> {
    const parsed = phonePairRequestSchema.safeParse(body);
    const pairing = this.pairing;
    if (!pairing || this.now() > pairing.expiresAt) {
      this.pairing = null;
      throw new HttpError(401, 'Aucun code en cours : sur le PC, Réglages → Téléphone → « Relier un téléphone ».');
    }
    if (!parsed.success || !sameCode(parsed.data.code, pairing.code)) {
      pairing.attempts += 1;
      if (pairing.attempts >= PHONE_PAIRING_MAX_ATTEMPTS) {
        this.pairing = null;
        throw new HttpError(401, 'Code faux, trop d’essais : demande un nouveau code sur le PC.');
      }
      throw new HttpError(401, 'Code faux : vérifie les 6 chiffres affichés sur le PC.');
    }
    this.pairing = null;
    const { device, token } = await this.deps.store.addDevice(parsed.data.name);
    this.deps.log?.(`[téléphone] appareil relié : ${device.name}`);
    this.deps.onPaired?.(device);
    sendJson(res, 200, { token, device: { id: device.id, name: device.name } });
  }

  private async chat(
    input: { text: string; conversationId?: string | null | undefined; source?: 'text' | 'voice' | undefined; photo?: string | undefined },
    device: PhoneDevice,
    res: ServerResponse,
  ): Promise<void> {
    const turnId = randomBytes(8).toString('hex');
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
      // Numéro du tour : la page sait quelle erreur elle a déjà montrée (voir `/api/turn`).
      'X-Jarvis-Turn': turnId,
    });
    res.flushHeaders();
    let closed = false;
    const listeners = new Set<() => void>();
    const turn: PhoneTurn = {
      id: turnId,
      conversationId: input.conversationId ?? null,
      text: input.text,
      reply: '',
      news: null,
      error: null,
      active: true,
      startedAt: this.now(),
      endedAt: null,
    };
    this.turns.set(device.id, turn);
    // La connexion ne reste jamais muette : sans rien à dire depuis 10 s, une ligne « ping » part.
    const keepAliveMs = this.deps.keepAliveMs ?? PHONE_KEEPALIVE_MS;
    let lastWriteAt = Date.now();
    const write = (line: string): void => {
      lastWriteAt = Date.now();
      res.write(line);
    };
    const beat = setInterval(
      () => {
        if (closed || res.writableEnded) return;
        if (Date.now() - lastWriteAt >= keepAliveMs) write('{"type":"ping"}\n');
      },
      Math.max(10, Math.floor(keepAliveMs / 4)),
    );
    res.on('close', () => {
      closed = true;
      clearInterval(beat);
      if (turn.active) {
        // Le tour continue sans le téléphone : la réponse sera dans la discussion, et `/api/turn` le dit.
        this.deps.log?.(
          `[téléphone] connexion de « ${device.name} » fermée avant la fin de la réponse (après ${Math.round((this.now() - turn.startedAt) / 1000)} s) : le tour continue`,
        );
      }
      for (const listener of listeners) listener();
      listeners.clear();
    });
    // Ce que Jarvis fabrique pendant ce tour (image, pièce 3D, capture) part vers ce téléphone
    // comme un fichier joint ; son chemin sur le PC est retiré de tout texte envoyé.
    const share = this.deps.files;
    const scrub: ScrubOptions | null = share ? { roots: share.roots(), lookup: (path) => share.offer(device.id, turnId, path) } : null;
    const replyStream = scrub ? new SharedPathStream(scrub) : null;
    const joined = new Set<string>();
    const sender: PhoneSender = {
      isDestroyed: () => closed || res.writableEnded,
      send: (_channel, raw) => {
        let event = raw;
        /** Texte retenu jusque-là, à écrire avant l'événement ; fichiers trouvés, à joindre. */
        const before: unknown[] = [];
        const found: FichierTelephone[] = [];
        const join = (files: readonly PhoneSharedFile[]): void => {
          for (const file of files) {
            if (joined.has(file.id)) continue;
            joined.add(file.id);
            found.push(fichierTelephone(file));
          }
        };
        if (scrub && replyStream) {
          if (raw.type === 'delta') {
            // Un chemin coupé entre deux morceaux est retenu jusqu'à ce qu'il soit entier.
            const cleaned = replyStream.push(raw.text);
            join(cleaned.files);
            event = { ...raw, text: cleaned.text };
          } else {
            const held = replyStream.flush();
            join(held.files);
            if (held.text) {
              turn.reply = (turn.reply + held.text).slice(0, MAX_TURN_REPLY);
              before.push({ type: 'delta', text: held.text });
            }
            if (raw.type === 'tool_start' || raw.type === 'tool_progress' || raw.type === 'tool_result' || raw.type === 'error' || raw.type === 'done') {
              event = mapStrings(raw, (text) => {
                const cleaned = scrubSharedPaths(text, scrub);
                join(cleaned.files);
                return cleaned.text;
              }) as typeof raw;
            }
            if (raw.type === 'done' && share) {
              // Les fichiers du tour restent rattachés à la réponse, pour la relecture de la discussion.
              const answer = [...raw.messages].reverse().find((message) => message.role === 'assistant' && !message.news);
              const conversationId = raw.conversationId || turn.conversationId;
              if (answer && conversationId) share.anchor(device.id, turnId, conversationId, answer.id);
            }
          }
        }
        // Le journal du tour se remplit même si le téléphone n'écoute plus.
        if (event.type === 'started') {
          turn.conversationId = event.conversationId;
          this.turnMessages.set(device.id, event.message.id);
        }
        else if (event.type === 'delta') turn.reply = (turn.reply + event.text).slice(0, MAX_TURN_REPLY);
        else if (event.type === 'waiting') turn.news = event.message;
        else if (event.type === 'error') turn.error = event.message;
        else if (event.type === 'done') {
          turn.active = false;
          turn.endedAt = this.now();
          if (event.conversationId) turn.conversationId = event.conversationId;
        }
        if (closed || res.writableEnded) return;
        const line = (value: unknown): void => write(`${JSON.stringify(value)}\n`);
        before.forEach(line);
        if (event.type === 'delta') {
          // Le texte d'abord, l'image ou le fichier dessous. Un morceau entièrement retenu (début
          // d'un chemin) n'est pas une ligne à envoyer.
          if (event.text) line(event);
          found.forEach(line);
          return;
        }
        found.forEach(line);
        // Une pièce de l'atelier part comme une carte avec des liens à usage unique, jamais l'état
        // brut (dossier, noms de fichiers). Sans lecteur de fichiers, elle n'est pas envoyée.
        const sortie =
          event.type === 'atelier'
            ? event.etat.etape === 'piece'
              ? this.cartePiece(event.etat, device)
              : null
            : event.type === 'done'
              ? { ...event, ...(event.messages.length ? { mark: discussionMark(event.messages) } : {}), messages: event.messages.map(({ atelier: _atelier, ...message }) => message) }
              : event;
        if (sortie) write(`${JSON.stringify(sortie)}\n`);
      },
      once: (_event, listener) => {
        listeners.add(listener);
      },
      removeListener: (_event, listener) => {
        listeners.delete(listener);
      },
    };
    this.deps.log?.(`[téléphone] message de ${device.name} (${input.text.length} caractères)`);
    try {
      await this.deps.chat.send(sender, {
        conversationId: input.conversationId ?? null,
        text: input.text,
        source: input.source ?? 'text',
        place: { kind: 'telephone' },
        ...(input.photo ? { attachments: [{ name: 'photo-telephone.jpg', mime: 'image/jpeg', dataBase64: input.photo }] } : {}),
      });
    } catch (error) {
      sender.send('', { type: 'error', message: error instanceof Error ? error.message : String(error) });
      sender.send('', { type: 'done', conversationId: input.conversationId ?? '', messages: [] });
    } finally {
      clearInterval(beat);
      if (turn.active) {
        turn.active = false;
        turn.endedAt = this.now();
      }
      if (!res.writableEnded) res.end();
    }
  }
}
