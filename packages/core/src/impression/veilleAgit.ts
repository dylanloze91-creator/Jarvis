/**
 * La surveillance qui agit, dans la veille des impressions (cahier
 * `docs/specs/surveillance-qui-agit.md`). Ce fichier est le point d'entrée du paquet autonome
 * `surveillance-veille.mjs` (script `build:veille`), copié à côté de `observer-impressions.mjs`.
 *
 * Il ne contient AUCUNE règle de surveillance : les règles sont dans `surveillance.ts`
 * (`stepSurveillance`, `answerSurveillance`, `SURVEILLANCE_LIMITS`). Ici, seulement le branchement :
 * - lire Klipper et passer la lecture aux règles ;
 * - faire les gestes qu'elles rendent (pause, annulation, coupure de la prise si elle est réglée) ;
 * - décider de ce qui part en notification, sans le nom du fichier d'impression ;
 * - ouvrir une alerte avec un jeton aléatoire, valable le temps de l'alerte ;
 * - servir la page de décision (`/decision`) et la page d'activation (`/surveillance`).
 *
 * Sans Electron, sans `node:` : horloge, hasard, disque et réseau sont donnés par le script.
 * La vision n'entre jamais ici : le champ `vision` de l'observation reste vide, et la caméra
 * ne sert qu'à illustrer l'alerte.
 */
import type { PrintStatus } from '../quotidien/moonraker.js';
import { PrinterWatchClient, PrinterWatchError } from './printerWatch.js';
import type { KlippyState } from './surveillance.js';
import {
  answerSurveillance,
  initialSurveillanceState,
  nomImpression,
  stepSurveillance,
  SURVEILLANCE_LIMITS,
  type Observation,
  type SurveillanceAction,
  type SurveillanceSettings,
  type SurveillanceState,
} from './surveillance.js';

export { ShellyPlug } from './shelly.js';
export { readWatchStatus, PrinterWatchClient } from './printerWatch.js';
export { SURVEILLANCE_LIMITS } from './surveillance.js';

export const VEILLE_AGIT = {
  delaiDefautMin: 10,
  delaiMinMin: 5,
  delaiMaxMin: 60,
  /** Lecture de Klipper pendant une impression (cahier d'origine). */
  rythmeImpressionMs: 10_000,
  /** Hors impression, comme la veille d'avant. */
  rythmeReposMs: 30_000,
  /** Après un geste demandé sur la page : nombre de relectures, et attente entre deux. */
  relectures: 6,
  attenteRelectureMs: 2_000,
  /** Un état gardé sur le disque plus vieux que cela n'est pas repris au redémarrage. */
  etatMaxAgeMs: 2 * 3_600_000,
  /** Longueur minimale d'un jeton (32 caractères hexadécimaux = 128 bits). */
  jetonMin: 32,
} as const;

// ---------------------------------------------------------------- réglage (veille\surveillance.json)

export interface ReglageSurveillance {
  /** Coupée par défaut : la veille ne fait alors que des GET. */
  active: boolean;
  /** Minutes entre la pause constatée et l'annulation, sans réponse. */
  delaiMin: number;
  /** Recevoir aussi les points 25, 50 et 75 % en notification. */
  etapes: boolean;
  /** Coupure de secours de la prise. Sans prise réglée, n'a aucun effet. */
  coupureSecours: boolean;
  activeLe: string | null;
}

export const REGLAGE_COUPE: ReglageSurveillance = {
  active: false,
  delaiMin: VEILLE_AGIT.delaiDefautMin,
  etapes: false,
  coupureSecours: false,
  activeLe: null,
};

/** Lit le réglage. Tout ce qui est absent, illisible ou hors bornes retombe sur le plus prudent. */
export function lireReglage(brut: unknown): ReglageSurveillance {
  if (!brut || typeof brut !== 'object') return { ...REGLAGE_COUPE };
  const r = brut as Record<string, unknown>;
  const delai = typeof r.delaiMin === 'number' && Number.isFinite(r.delaiMin) ? Math.round(r.delaiMin) : VEILLE_AGIT.delaiDefautMin;
  return {
    active: r.active === true,
    delaiMin: Math.min(VEILLE_AGIT.delaiMaxMin, Math.max(VEILLE_AGIT.delaiMinMin, delai)),
    etapes: r.etapes === true,
    coupureSecours: r.coupureSecours === true,
    activeLe: typeof r.activeLe === 'string' ? r.activeLe : null,
  };
}

// ---------------------------------------------------------------- ce que le script fournit

export interface LectureImprimante {
  status: PrintStatus;
  klippy: KlippyState;
}

export interface ImprimantePort {
  read(): Promise<LectureImprimante>;
  pause(): Promise<void>;
  cancel(): Promise<void>;
  /** Seulement après « Reprendre » puis « Oui, reprendre » sur la page de décision. */
  resume(): Promise<void>;
}

export interface NotificationVeille {
  priorite: 'haute' | 'normale' | 'basse';
  /** Sans le nom du fichier d'impression. */
  texte: string;
  /** Jeton de la page de décision, quand une alerte est ouverte. Le script en fait un lien. */
  decision: string | null;
}

export interface SauvegardeVeille {
  a: number;
  etat: SurveillanceState;
  alerte: { raison: string; depuis: number; empreintes: string[] } | null;
}

export interface PortsVeille {
  imprimante: ImprimantePort;
  /** Absente : pas de prise, la coupure de secours reste éteinte et invisible. */
  prise?: { status(): Promise<{ on: boolean; watts: number }>; off(): Promise<unknown> };
  /** Puissance (W) au-dessus de laquelle l'imprimante chauffe, mesurée par l'utilisateur. */
  seuilChauffeWatts?: number | null;
  /** Une photo au moment de l'alerte (gardée en mémoire pour la page). */
  photo?: () => Promise<Uint8Array | null>;
  notifier: (n: NotificationVeille) => Promise<void> | void;
  journal: (ligne: string) => void;
  /** Jeton aléatoire d'au moins 128 bits, en hexadécimal. */
  jeton: () => string;
  /** Empreinte (SHA-256) d'un jeton : seul ce qui est gardé sur le disque. */
  empreinte: (jeton: string) => string;
  enregistrerReglage: (r: ReglageSurveillance) => void;
  enregistrerEtat?: (e: SauvegardeVeille | null) => void;
  attendre: (ms: number) => Promise<void>;
  maintenant: () => number;
}

/**
 * L'imprimante vue par la veille. Lire, mettre en pause et annuler passent par le client de la
 * surveillance (`PrinterWatchClient`, qui n'a volontairement aucun moyen de reprendre). La reprise
 * est ici, à part : elle ne peut venir que de la page de décision.
 */
export class ImprimanteVeille implements ImprimantePort {
  private readonly client: PrinterWatchClient;

  constructor(
    baseUrl: string,
    private readonly apiKey = '',
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 5_000,
  ) {
    this.client = new PrinterWatchClient(baseUrl, apiKey, fetchImpl, timeoutMs);
  }

  read(): Promise<LectureImprimante> {
    return this.client.read();
  }

  pause(): Promise<void> {
    return this.client.pause();
  }

  cancel(): Promise<void> {
    return this.client.cancel();
  }

  async resume(): Promise<void> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) headers['X-Api-Key'] = this.apiKey;
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.client.origin}/printer/print/resume`, {
        method: 'POST',
        headers,
        body: '{}',
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new PrinterWatchError(`Imprimante injoignable (${error instanceof Error ? error.message : String(error)}).`);
    }
    if (!response.ok) throw new PrinterWatchError(`Moonraker a répondu ${response.status}.`);
  }
}

// ---------------------------------------------------------------- mode essai

/**
 * Mode essai, pour vérifier la chaîne sur la vraie imprimante sans attendre une vraie panne
 * (cahier d'origine, § 5 : « pause provoquée par Jarvis en simulant un signal »).
 *
 * Baisser la consigne depuis Mainsail ne déclenche rien, et c'est voulu : les règles comparent la
 * température à la consigne, et une nouvelle consigne est simplement atteinte. Le mode essai décale
 * donc la température de la buse LUE (jamais la vraie), pendant 30 minutes au plus, le temps que les
 * règles voient un écart et mettent en pause. Il ne peut mener qu'à une pause ou une annulation.
 */
export interface EssaiSurveillance {
  /** Degrés ajoutés à la température de buse lue (négatif : « la buse est trop froide »). */
  ecartBuse: number;
  /** Début de l'essai, en millisecondes. */
  depuis: number;
}

export const ESSAI_MAX_MS = 30 * 60_000;

export function lireEssai(brut: unknown, maintenant: number): EssaiSurveillance | null {
  if (!brut || typeof brut !== 'object') return null;
  const e = brut as Record<string, unknown>;
  const depuis = typeof e.depuis === 'string' ? Date.parse(e.depuis) : e.depuis;
  if (typeof depuis !== 'number' || !Number.isFinite(depuis) || maintenant < depuis || maintenant - depuis > ESSAI_MAX_MS) return null;
  if (typeof e.ecartBuse !== 'number' || !Number.isFinite(e.ecartBuse) || Math.abs(e.ecartBuse) < 1 || Math.abs(e.ecartBuse) > 80) return null;
  return { ecartBuse: e.ecartBuse, depuis };
}

/** La même imprimante, dont la température de buse lue est décalée tant qu'un essai est en cours. */
export function imprimanteAvecEssai(
  imprimante: ImprimantePort,
  essai: () => EssaiSurveillance | null,
  journal: (ligne: string) => void = () => undefined,
): ImprimantePort {
  let annonce: number | null = null;
  return {
    pause: () => imprimante.pause(),
    cancel: () => imprimante.cancel(),
    resume: () => imprimante.resume(),
    async read() {
      const lecture = await imprimante.read();
      const e = essai();
      // Seulement pendant que ça imprime : une fois en pause, la page montre les vraies températures.
      if (!e || lecture.status.state !== 'printing' || lecture.status.extruderTarget <= 0) return lecture;
      if (annonce !== e.depuis) {
        annonce = e.depuis;
        journal(`surveillance : MODE ESSAI — la température de buse lue est décalée de ${e.ecartBuse}° pendant 30 minutes au plus (la vraie ne change pas)`);
      }
      return { ...lecture, status: { ...lecture.status, extruder: lecture.status.extruder + e.ecartBuse } };
    },
  };
}

// ---------------------------------------------------------------- petits outils

const ETATS: Record<string, string> = {
  printing: 'en cours',
  paused: 'en pause',
  cancelled: 'annulée',
  complete: 'terminée',
  error: 'en erreur',
  standby: 'au repos',
};

export function etatLisible(state: string): string {
  return ETATS[state] ?? state;
}

/** Retire le nom du fichier d'impression d'une phrase des règles (« Impression de cube : 25 % »). */
export function sansNomFichier(texte: string, filename: string): string {
  let t = texte;
  for (const nom of [filename, nomImpression(filename)]) {
    if (!nom || nom === 'en cours') continue;
    t = t.split(` de ${nom}`).join('');
    if (nom.length >= 4) t = t.split(nom).join('…');
  }
  return t;
}

/** Même règle que le questionnaire : le PC lui-même, ou un nom du tailnet. */
export function hoteAccepte(hote: string | undefined): boolean {
  const h = String(hote ?? '')
    .replace(/:\d+$/, '')
    .toLowerCase();
  return h === '127.0.0.1' || h === 'localhost' || /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(h);
}

/** Un geste n'est accepté que s'il vient d'une page servie par ce même serveur. */
export function origineAcceptee(origine: string | undefined, hote: string | undefined): boolean {
  if (!origine || !hote) return false;
  try {
    return new URL(origine).host.toLowerCase() === hote.toLowerCase();
  } catch {
    return false;
  }
}

function memeTexte(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const echapper = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

function restaurer(brut: unknown, maintenant: number): SauvegardeVeille | null {
  if (!brut || typeof brut !== 'object') return null;
  const s = brut as Partial<SauvegardeVeille>;
  if (typeof s.a !== 'number' || maintenant - s.a > VEILLE_AGIT.etatMaxAgeMs || maintenant < s.a) return null;
  const modele = initialSurveillanceState() as unknown as Record<string, unknown>;
  const etat = s.etat as unknown as Record<string, unknown> | undefined;
  if (!etat || typeof etat !== 'object') return null;
  for (const cle of Object.keys(modele)) {
    if (!(cle in etat)) return null;
    if (modele[cle] !== null && typeof etat[cle] !== typeof modele[cle]) return null;
  }
  let alerte: SauvegardeVeille['alerte'] = null;
  if (s.alerte && typeof s.alerte === 'object') {
    const a = s.alerte;
    if (typeof a.raison !== 'string' || typeof a.depuis !== 'number' || !Array.isArray(a.empreintes)) return null;
    alerte = { raison: a.raison, depuis: a.depuis, empreintes: a.empreintes.filter((e): e is string => typeof e === 'string') };
  }
  return { a: s.a, etat: s.etat as SurveillanceState, alerte };
}

// ---------------------------------------------------------------- le moteur

interface Alerte {
  raison: string;
  depuis: number;
  /** Jeton en clair : en mémoire seulement, pour écrire le lien des notifications. */
  jeton: string | null;
  empreintes: string[];
  photo: Uint8Array | null;
}

export type Geste = 'garder' | 'annuler' | 'reprendre';

export interface ResultatGeste {
  code: 200 | 403 | 409;
  /** Ce qui a été constaté à la relecture de l'imprimante, jamais seulement ce qui a été envoyé. */
  constat: string;
  /** L'alerte est terminée : le lien ne sert plus. */
  fini: boolean;
}

export interface VueDecision {
  raison: string;
  depuis: number;
  phase: SurveillanceState['phase'];
  pauseVerifiee: boolean;
  garde: boolean;
  /** Millisecondes avant l'annulation automatique ; `null` : pas d'annulation prévue. */
  resteMs: number | null;
  imprimante: LectureImprimante | null;
  luA: number | null;
  photo: boolean;
}

export interface RequeteVeille {
  methode: string;
  hote: string | undefined;
  origine: string | undefined;
  chemin: string;
  recherche: URLSearchParams;
  typeContenu: string | undefined;
  corps: () => Promise<string>;
}

export interface ReponseVeille {
  code: number;
  type: string;
  corps: string | Uint8Array;
}

export class SurveillanceVeille {
  private etat: SurveillanceState = initialSurveillanceState();
  private reglage: ReglageSurveillance;
  private alerte: Alerte | null = null;
  private derniere: { lecture: LectureImprimante; a: number } | null = null;
  private file: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly ports: PortsVeille,
    options: { reglage?: unknown; etat?: unknown } = {},
  ) {
    this.reglage = lireReglage(options.reglage);
    const repris = this.reglage.active ? restaurer(options.etat, ports.maintenant()) : null;
    if (repris) {
      this.etat = repris.etat;
      if (repris.alerte) this.alerte = { ...repris.alerte, jeton: null, photo: null };
      ports.journal(`surveillance : état repris après un redémarrage (${this.etat.phase}${this.alerte ? ', une alerte ouverte' : ''})`);
    }
  }

  get active(): boolean {
    return this.reglage.active;
  }

  get reglageCourant(): ReglageSurveillance {
    return { ...this.reglage };
  }

  /** Une impression est suivie : le script lit alors toutes les 10 secondes. */
  get enImpression(): boolean {
    return this.reglage.active && (this.etat.printing || this.etat.phase !== 'idle');
  }

  get rythmeMs(): number {
    return this.enImpression ? VEILLE_AGIT.rythmeImpressionMs : VEILLE_AGIT.rythmeReposMs;
  }

  get alerteOuverte(): boolean {
    return this.alerte !== null;
  }

  /** Une lecture de Klipper. Coupée, la surveillance ne lit rien et n'envoie rien. */
  tic(): Promise<void> {
    return this.enFile(async () => {
      if (!this.reglage.active) return;
      await this.passer(await this.lire());
    });
  }

  private enFile<T>(travail: () => Promise<T>): Promise<T> {
    const suite = this.file.then(travail, travail);
    this.file = suite.catch(() => undefined);
    return suite;
  }

  private reglagesDuCoeur(): SurveillanceSettings {
    const prise = Boolean(this.ports.prise);
    return {
      cancelAfterMs: this.reglage.delaiMin * 60_000,
      emergencyCut: prise && this.reglage.coupureSecours,
      heatingWatts: prise ? (this.ports.seuilChauffeWatts ?? null) : null,
    };
  }

  private async lire(): Promise<Observation> {
    const at = this.ports.maintenant();
    let printer: Observation['printer'];
    try {
      const lecture = await this.ports.imprimante.read();
      printer = { reachable: true, status: lecture.status, klippy: lecture.klippy };
      this.derniere = { lecture, a: at };
    } catch {
      printer = { reachable: false };
    }
    // La prise n'est lue que quand elle peut servir : imprimante muette, ou coupure en cours.
    if (this.ports.prise && (!printer.reachable || this.etat.phase === 'cut_announced' || this.etat.phase === 'cut_sent')) {
      try {
        const s = await this.ports.prise.status();
        return { at, printer, plug: { reachable: true, on: s.on, watts: s.watts } };
      } catch {
        return { at, printer, plug: { reachable: false } };
      }
    }
    // Ni `camera` ni `vision` : seul ce que dit Klipper peut déclencher un geste.
    return { at, printer };
  }

  private async passer(obs: Observation): Promise<void> {
    const { state, actions } = stepSurveillance(this.etat, obs, this.reglagesDuCoeur());
    this.etat = state;
    await this.executer(actions, obs);
    this.suivreAlerte();
    this.sauver();
  }

  private async executer(actions: SurveillanceAction[], obs: Observation | null): Promise<void> {
    const avecGeste = actions.some((a) => a.kind !== 'say');
    for (const action of actions) {
      if (action.kind === 'pause') {
        await this.ouvrirAlerte(action.reason);
        await this.envoyer('pause', () => this.ports.imprimante.pause());
      } else if (action.kind === 'cancel') {
        await this.envoyer('annulation', () => this.ports.imprimante.cancel());
      } else if (action.kind === 'cut') {
        const prise = this.ports.prise;
        if (prise) await this.envoyer('coupure de la prise', async () => void (await prise.off()));
      } else {
        this.ports.journal(`surveillance [${action.level}] ${action.text}`);
        await this.prevenir(action, avecGeste, obs);
      }
    }
  }

  private async envoyer(nom: string, geste: () => Promise<void>): Promise<void> {
    try {
      await geste();
      this.ports.journal(`surveillance : ${nom} envoyée, vérification à la lecture suivante`);
    } catch (error) {
      // Les règles relisent l'imprimante et diront « demandé, mais pas fait » si rien ne change.
      this.ports.journal(`surveillance : ${nom} demandée, mais l'envoi a raté (${error instanceof Error ? error.message : String(error)})`);
    }
  }

  /** Ce qui part sur le téléphone. Le reste va seulement au journal. */
  private async prevenir(action: Extract<SurveillanceAction, { kind: 'say' }>, avecGeste: boolean, obs: Observation | null): Promise<void> {
    let priorite: NotificationVeille['priorite'];
    if (action.level === 'info') return;
    if (action.level === 'etape') {
      // La fin d'impression garde sa notification d'avant (le questionnaire).
      const enCours = obs?.printer.reachable === true && obs.printer.status.state === 'printing';
      if (!enCours || !this.reglage.etapes) return;
      priorite = 'basse';
    } else if (action.level === 'doute') {
      priorite = 'normale';
    } else {
      // « Je mets en pause », « j'annule » : on prévient quand c'est constaté, à la lecture suivante.
      if (avecGeste) return;
      priorite = 'haute';
    }
    const fichier = this.etat.filename || (obs?.printer.reachable ? obs.printer.status.filename : '') || this.derniere?.lecture.status.filename || '';
    const notification: NotificationVeille = {
      priorite,
      texte: sansNomFichier(action.text, fichier),
      // Pas de lien sur le dernier message d'une alerte (« annulée, vérifié ») : il ne mènerait nulle part.
      decision: priorite === 'haute' && this.alerte && this.alerteEnCours() ? this.jetonDuLien() : null,
    };
    try {
      await this.ports.notifier(notification);
    } catch (error) {
      this.ports.journal(`surveillance : notification ratée (${error instanceof Error ? error.message : String(error)})`);
    }
  }

  private async ouvrirAlerte(raison: string): Promise<void> {
    const jeton = this.ports.jeton();
    if (jeton.length < VEILLE_AGIT.jetonMin) throw new Error('jeton trop court');
    let photo: Uint8Array | null = null;
    try {
      photo = (await this.ports.photo?.()) ?? null;
    } catch {
      photo = null;
    }
    this.alerte = { raison, depuis: this.ports.maintenant(), jeton, empreintes: [this.ports.empreinte(jeton)], photo };
  }

  /** Après un redémarrage, le jeton d'avant n'est plus connu en clair : on en ajoute un. */
  private jetonDuLien(): string | null {
    if (!this.alerte) return null;
    if (!this.alerte.jeton) {
      this.alerte.jeton = this.ports.jeton();
      this.alerte.empreintes.push(this.ports.empreinte(this.alerte.jeton));
    }
    return this.alerte.jeton;
  }

  /** L'alerte dure tant qu'une pause de Jarvis ou une annulation est en cours. */
  private alerteEnCours(): boolean {
    return (this.etat.phase === 'paused_by_jarvis' && this.etat.pause !== null) || this.etat.phase === 'cancel_sent';
  }

  private suivreAlerte(): void {
    if (!this.alerte) return;
    if (!this.alerteEnCours()) {
      this.alerte = null;
      this.ports.journal('surveillance : alerte terminée, le lien de décision ne sert plus');
    }
  }

  private sauver(): void {
    if (!this.ports.enregistrerEtat) return;
    try {
      this.ports.enregistrerEtat(
        this.reglage.active
          ? {
              a: this.ports.maintenant(),
              etat: this.etat,
              alerte: this.alerte ? { raison: this.alerte.raison, depuis: this.alerte.depuis, empreintes: this.alerte.empreintes } : null,
            }
          : null,
      );
    } catch {
      /* l'état sur le disque n'est qu'un secours */
    }
  }

  // -------------------------------------------------------------- décision de l'utilisateur

  private jetonValide(jeton: string | null | undefined): boolean {
    if (!this.alerte || typeof jeton !== 'string' || jeton.length < VEILLE_AGIT.jetonMin || jeton.length > 200) return false;
    const empreinte = this.ports.empreinte(jeton);
    let ok = false;
    for (const e of this.alerte.empreintes) if (memeTexte(e, empreinte)) ok = true;
    return ok;
  }

  vue(jeton: string | null | undefined): VueDecision | null {
    if (!this.jetonValide(jeton) || !this.alerte) return null;
    const pause = this.etat.pause;
    const maintenant = this.ports.maintenant();
    return {
      raison: this.alerte.raison,
      depuis: this.alerte.depuis,
      phase: this.etat.phase,
      pauseVerifiee: pause?.confirmedAt != null,
      garde: pause?.userKeeps === true,
      resteMs: this.etat.phase === 'paused_by_jarvis' && pause && pause.deadline !== null ? Math.max(0, pause.deadline - maintenant) : null,
      imprimante: this.derniere?.lecture ?? null,
      luA: this.derniere?.a ?? null,
      photo: this.alerte.photo !== null,
    };
  }

  photoAlerte(jeton: string | null | undefined): Uint8Array | null {
    return this.jetonValide(jeton) ? (this.alerte?.photo ?? null) : null;
  }

  geste(jeton: string | null | undefined, geste: Geste, confirme = false): Promise<ResultatGeste> {
    return this.enFile(async () => {
      if (!this.reglage.active || !this.jetonValide(jeton)) {
        return { code: 403, constat: "Ce lien n'est plus valable : l'alerte est terminée.", fini: true };
      }
      if (geste === 'garder') return this.garder();
      if (geste === 'annuler') return this.annuler();
      return this.reprendre(confirme);
    });
  }

  private etatRelu(): string {
    return this.derniere ? `« ${etatLisible(this.derniere.lecture.status.state)} »` : 'inconnu';
  }

  private async relire(): Promise<Observation> {
    const obs = await this.lire();
    await this.passer(obs);
    return obs;
  }

  /** Relit jusqu'à voir l'état attendu, ou jusqu'au bout des essais. */
  private async relireJusqua(attendu: (state: string) => boolean): Promise<Observation> {
    let obs = await this.relire();
    for (let i = 1; i < VEILLE_AGIT.relectures; i += 1) {
      if (obs.printer.reachable && attendu(obs.printer.status.state)) break;
      await this.ports.attendre(VEILLE_AGIT.attenteRelectureMs);
      obs = await this.relire();
    }
    return obs;
  }

  private async repondre(reponse: 'garder' | 'annuler'): Promise<SurveillanceAction[]> {
    const { state, actions } = answerSurveillance(this.etat, reponse, this.ports.maintenant());
    this.etat = state;
    await this.executer(actions, null);
    this.sauver();
    return actions;
  }

  private async garder(): Promise<ResultatGeste> {
    await this.repondre('garder');
    const obs = await this.relire();
    const garde = this.etat.pause?.userKeeps === true;
    if (!obs.printer.reachable) {
      return { code: 200, constat: "D'accord, je n'annulerai pas. Mais je n'arrive pas à relire l'imprimante en ce moment.", fini: !this.alerte };
    }
    return {
      code: 200,
      constat: garde
        ? `D'accord : je laisse l'impression en pause et je ne l'annulerai pas. État relu sur l'imprimante : ${this.etatRelu()}.`
        : `Il n'y a plus de pause de ma part en cours. État relu sur l'imprimante : ${this.etatRelu()}.`,
      fini: !this.alerte,
    };
  }

  private async annuler(): Promise<ResultatGeste> {
    await this.repondre('annuler');
    const obs = await this.relireJusqua((s) => s !== 'printing' && s !== 'paused');
    if (!obs.printer.reachable) {
      return { code: 200, constat: "J'ai demandé l'annulation, mais je n'arrive pas à relire l'imprimante. Va la voir.", fini: !this.alerte };
    }
    const state = obs.printer.status.state;
    if (state === 'cancelled') return { code: 200, constat: "Impression annulée, vérifié sur l'imprimante.", fini: !this.alerte };
    if (state !== 'printing' && state !== 'paused') {
      return { code: 200, constat: `L'impression est arrêtée. État relu sur l'imprimante : ${this.etatRelu()}.`, fini: !this.alerte };
    }
    return {
      code: 200,
      constat: `J'ai demandé l'annulation, mais l'imprimante répond encore ${this.etatRelu()}. Je continue à vérifier : va voir l'imprimante.`,
      fini: !this.alerte,
    };
  }

  private async reprendre(confirme: boolean): Promise<ResultatGeste> {
    if (!confirme) {
      return { code: 409, constat: 'Reprendre demande une confirmation : appuie sur « Oui, reprendre ».', fini: false };
    }
    const avant = await this.relire();
    if (!this.alerte) return { code: 403, constat: "Ce lien n'est plus valable : l'alerte est terminée.", fini: true };
    if (!avant.printer.reachable || avant.printer.status.state !== 'paused' || this.etat.phase !== 'paused_by_jarvis') {
      return { code: 409, constat: `L'impression n'est pas en pause : il n'y a rien à reprendre. État relu sur l'imprimante : ${this.etatRelu()}.`, fini: false };
    }
    // Tu veux reprendre : quoi qu'il arrive ensuite, je n'annule plus tout seul.
    await this.repondre('garder');
    try {
      await this.ports.imprimante.resume();
      this.ports.journal("surveillance : reprise envoyée à ta demande (page de décision), vérification à la relecture");
    } catch (error) {
      this.ports.journal(`surveillance : reprise demandée, mais l'envoi a raté (${error instanceof Error ? error.message : String(error)})`);
      return { code: 200, constat: "La demande de reprise n'est pas arrivée à l'imprimante. L'impression reste en pause, et je ne l'annulerai pas.", fini: false };
    }
    const obs = await this.relireJusqua((s) => s === 'printing');
    if (obs.printer.reachable && obs.printer.status.state === 'printing') {
      return { code: 200, constat: "Impression reprise, vérifié sur l'imprimante. Je continue à surveiller.", fini: !this.alerte };
    }
    return {
      code: 200,
      constat: `J'ai demandé la reprise, mais l'imprimante répond encore ${this.etatRelu()}. Je ne l'annulerai pas. Va voir l'imprimante.`,
      fini: !this.alerte,
    };
  }

  // -------------------------------------------------------------- activation

  /** Enregistre le réglage choisi sur la page d'activation. Couper oublie tout ce qui était en cours. */
  regler(brut: unknown): Promise<ReglageSurveillance> {
    return this.enFile(async () => {
      const avant = this.reglage;
      const nouveau = lireReglage(brut);
      nouveau.activeLe = nouveau.active ? (avant.active ? avant.activeLe : new Date(this.ports.maintenant()).toISOString()) : null;
      if (!this.ports.prise) nouveau.coupureSecours = false;
      this.ports.enregistrerReglage(nouveau);
      this.reglage = nouveau;
      if (!nouveau.active) {
        this.etat = initialSurveillanceState();
        this.alerte = null;
      }
      this.sauver();
      this.ports.journal(
        nouveau.active
          ? `surveillance qui agit : ACTIVÉE (pause sur un problème sûr, annulation après ${nouveau.delaiMin} min sans réponse${nouveau.etapes ? ', points 25/50/75 % notifiés' : ''}${nouveau.coupureSecours ? ', coupure de secours de la prise' : ''})`
          : 'surveillance qui agit : COUPÉE (la veille ne fait plus que lire)',
      );
      return { ...nouveau };
    });
  }

  // -------------------------------------------------------------- pages (même serveur que le questionnaire)

  /** Rend `null` si l'adresse n'est pas une page de la surveillance : le script continue ses routes. */
  async repondreRequete(req: RequeteVeille): Promise<ReponseVeille | null> {
    const chemin = req.chemin.replace(/\/+$/, '') || '/';
    if (chemin !== '/decision' && !chemin.startsWith('/decision/') && chemin !== '/surveillance' && !chemin.startsWith('/surveillance/')) return null;
    const texte = (code: number, corps: string): ReponseVeille => ({ code, type: 'text/plain; charset=utf-8', corps });
    const json = (code: number, corps: unknown): ReponseVeille => ({ code, type: 'application/json; charset=utf-8', corps: JSON.stringify(corps) });
    const html = (code: number, corps: string): ReponseVeille => ({ code, type: 'text/html; charset=utf-8', corps });
    if (!hoteAccepte(req.hote)) return texte(403, 'hôte refusé');
    const methode = req.methode.toUpperCase();

    if (chemin === '/surveillance/style.css' && methode === 'GET') return { code: 200, type: 'text/css; charset=utf-8', corps: CSS };
    if (chemin === '/decision/app.js' && methode === 'GET') return { code: 200, type: 'text/javascript; charset=utf-8', corps: JS_DECISION };
    if (chemin === '/surveillance/app.js' && methode === 'GET') return { code: 200, type: 'text/javascript; charset=utf-8', corps: JS_SURVEILLANCE };

    const corpsJson = async (): Promise<Record<string, unknown> | ReponseVeille> => {
      if (!origineAcceptee(req.origine, req.hote)) return texte(403, 'origine refusée');
      if (!String(req.typeContenu ?? '').startsWith('application/json')) return texte(415, 'JSON seulement');
      try {
        const lu: unknown = JSON.parse(await req.corps());
        if (!lu || typeof lu !== 'object') return texte(400, 'demande illisible');
        return lu as Record<string, unknown>;
      } catch {
        return texte(400, 'demande illisible');
      }
    };
    const estReponse = (v: Record<string, unknown> | ReponseVeille): v is ReponseVeille => typeof (v as ReponseVeille).code === 'number' && 'type' in v;

    if (chemin === '/decision') {
      if (methode === 'GET') {
        const jeton = req.recherche.get('j');
        const vue = this.vue(jeton);
        if (!vue) return html(403, pageLienPerime());
        return html(200, pageDecision(vue, jeton ?? '', this.ports.maintenant(), this.reglage.delaiMin));
      }
      if (methode === 'POST') {
        const corps = await corpsJson();
        if (estReponse(corps)) return corps;
        const geste = corps.geste;
        if (geste !== 'garder' && geste !== 'annuler' && geste !== 'reprendre') return texte(400, 'geste inconnu');
        const resultat = await this.geste(typeof corps.j === 'string' ? corps.j : null, geste, corps.confirme === true);
        return json(resultat.code, { constat: resultat.constat, fini: resultat.fini });
      }
      return texte(405, 'méthode refusée');
    }
    if (chemin === '/decision/photo' && methode === 'GET') {
      const photo = this.photoAlerte(req.recherche.get('j'));
      return photo ? { code: 200, type: 'image/jpeg', corps: photo } : texte(404, 'pas de photo');
    }
    if (chemin === '/surveillance') {
      if (methode === 'GET') return html(200, pageSurveillance(this.reglage, Boolean(this.ports.prise), this.alerte !== null));
      if (methode === 'POST') {
        const corps = await corpsJson();
        if (estReponse(corps)) return corps;
        return json(200, { ok: true, reglage: await this.regler(corps) });
      }
      return texte(405, 'méthode refusée');
    }
    return texte(404, 'introuvable');
  }
}

// ---------------------------------------------------------------- pages

const CSS = `body{font:17px/1.45 -apple-system,system-ui,sans-serif;margin:0;padding:14px;background:#0d1117;color:#e6edf3}
h1{font-size:22px;margin:6px 0 12px}h2{font-size:17px;margin:0 0 6px}.carte{background:#161b22;border:1px solid #30363d;border-radius:10px;padding:12px;margin:10px 0}
.info{color:#8b949e;font-size:14px}img{width:100%;border-radius:8px;display:block}ul{margin:6px 0;padding-left:20px}li{margin:5px 0}
label{display:block;padding:8px 2px}select{font-size:17px;padding:6px;background:#0d1117;color:#e6edf3;border:1px solid #30363d;border-radius:6px}
button{font-size:18px;padding:14px 16px;border-radius:9px;border:0;color:#fff;width:100%;margin:8px 0;background:#30363d}
button.vert{background:#238636}button.rouge{background:#b62324}button.bleu{background:#1f6feb}button:disabled{opacity:.5}
.constat{border-color:#1f6feb;font-weight:600}.alerte{border-color:#f85149}`;

const JS_DECISION = `const j=new URLSearchParams(location.search).get('j');
const constat=document.getElementById('constat'),boutons=document.getElementById('boutons'),confirmer=document.getElementById('confirmer');
let occupe=false;
async function geste(g,confirme){
  occupe=true;boutons.querySelectorAll('button').forEach(b=>b.disabled=true);
  constat.hidden=false;constat.textContent='Je le fais, puis je relis l\\u2019imprimante\\u2026';
  try{
    const r=await fetch('/decision',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({j,geste:g,confirme:!!confirme})});
    const d=await r.json();constat.textContent=d.constat;
    if(d.fini){boutons.hidden=true;confirmer.hidden=true;}else{setTimeout(()=>location.reload(),7000);}
  }catch(e){constat.textContent='Le PC ne r\\u00e9pond pas. R\\u00e9essaie, ou va voir l\\u2019imprimante.';boutons.querySelectorAll('button').forEach(b=>b.disabled=false);occupe=false;}
}
document.getElementById('garder').addEventListener('click',()=>geste('garder'));
document.getElementById('annuler').addEventListener('click',()=>geste('annuler'));
document.getElementById('reprendre').addEventListener('click',()=>{occupe=true;confirmer.hidden=false;});
document.getElementById('non').addEventListener('click',()=>{occupe=false;confirmer.hidden=true;});
document.getElementById('oui').addEventListener('click',()=>{confirmer.hidden=true;geste('reprendre',true);});
setInterval(()=>{if(!occupe)location.reload();},20000);`;

const JS_SURVEILLANCE = `const f=document.getElementById('f'),msg=document.getElementById('msg');
f.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(f);
  const corps={active:d.get('active')==='on',delaiMin:Number(d.get('delaiMin')),etapes:d.get('etapes')==='on',coupureSecours:d.get('coupureSecours')==='on'};
  msg.hidden=false;msg.textContent='J\\u2019enregistre\\u2026';
  try{const r=await fetch('/surveillance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(corps)});
    if(!r.ok){msg.textContent='Refus\\u00e9 : '+await r.text();return;}
    const rep=await r.json();msg.textContent=rep.reglage.active?'Surveillance activ\\u00e9e.':'Surveillance coup\\u00e9e : la veille ne fait plus que lire.';
    setTimeout(()=>location.reload(),1500);
  }catch(e){msg.textContent='Le PC ne r\\u00e9pond pas.';}});`;

function page(titre: string, corps: string, script: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${echapper(titre)}</title><link rel="stylesheet" href="/surveillance/style.css"></head><body>${corps}${script ? `<script src="${script}"></script>` : ''}</body></html>`;
}

function pageLienPerime(): string {
  return page(
    'Lien périmé',
    `<h1>Ce lien ne sert plus</h1><div class="carte">L'alerte est terminée, ou le lien n'est pas le bon. Rien n'a été fait.</div><p><a class="info" href="/">Voir les impressions</a></p>`,
    '',
  );
}

const heure = (ms: number): string => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function minutesRestantes(ms: number): string {
  const m = Math.ceil(ms / 60_000);
  return m <= 1 ? "moins d'une minute" : `${m} minutes`;
}

export function pageDecision(vue: VueDecision, jeton: string, maintenant: number, delaiMin: number): string {
  const s = vue.imprimante?.status;
  const etat = s
    ? `${echapper(etatLisible(s.state))} · ${Math.round(s.progress * 100)} % · buse ${Math.round(s.extruder)}° (consigne ${Math.round(s.extruderTarget)}°) · plateau ${Math.round(s.bed)}° (consigne ${Math.round(s.bedTarget)}°)`
    : "je n'ai pas encore pu relire l'imprimante";
  let suite: string;
  if (vue.phase === 'cancel_sent') suite = "J'ai demandé l'annulation. Je vérifie sur l'imprimante.";
  else if (!vue.pauseVerifiee) suite = "J'ai demandé la pause. Je vérifie sur l'imprimante.";
  else if (vue.garde) suite = "Tu as choisi de la laisser en pause : je ne l'annulerai pas.";
  else if (vue.resteMs !== null) suite = `Sans réponse de ta part, j'annule l'impression dans ${minutesRestantes(vue.resteMs)} (délai choisi : ${delaiMin} minutes).`;
  else suite = "Je ne l'annulerai pas tout seul.";
  const corps = `<h1>${vue.pauseVerifiee ? 'Impression en pause' : 'Problème sur l’impression'}</h1>
<div class="carte alerte"><h2>Pourquoi</h2>${echapper(vue.raison)}<div class="info">Alerte de ${heure(vue.depuis)}.</div></div>
${vue.photo ? `<div class="carte"><img src="/decision/photo?j=${encodeURIComponent(jeton)}" alt="Photo de l’imprimante au moment de l’alerte"><div class="info">Photo prise au moment de l'alerte.</div></div>` : '<div class="carte info">Pas de photo : la caméra n\'a pas répondu.</div>'}
<div class="carte"><h2>État de l'imprimante</h2>${etat}${vue.luA ? `<div class="info">Relu à ${heure(vue.luA)} (page affichée à ${heure(maintenant)}).</div>` : ''}</div>
<div class="carte">${echapper(suite)}</div>
<div class="carte constat" id="constat" hidden></div>
<div id="boutons">
<button class="bleu" id="garder" type="button">Laisser en pause</button>
<button class="rouge" id="annuler" type="button">Annuler l'impression</button>
<button id="reprendre" type="button">Reprendre</button>
</div>
<div class="carte" id="confirmer" hidden><h2>Reprendre l'impression ?</h2>Elle repartira là où elle s'est arrêtée. Fais-le seulement si tu as vu l'imprimante ou réglé la cause.
<button class="vert" id="oui" type="button">Oui, reprendre</button><button id="non" type="button">Non</button></div>
<p class="info">Jarvis ne reprend jamais une impression tout seul.</p>`;
  return page('Décision', corps, '/decision/app.js');
}

export function pageSurveillance(reglage: ReglageSurveillance, prise: boolean, alerteOuverte: boolean): string {
  const coche = (v: boolean): string => (v ? ' checked' : '');
  const delais = [5, 10, 15, 20, 30, 45, 60];
  if (!delais.includes(reglage.delaiMin)) delais.push(reglage.delaiMin);
  const options = delais
    .sort((a, b) => a - b)
    .map((d) => `<option value="${d}"${d === reglage.delaiMin ? ' selected' : ''}>${d} minutes</option>`)
    .join('');
  const L = SURVEILLANCE_LIMITS;
  const corps = `<h1>La surveillance qui agit</h1>
<div class="carte${reglage.active ? ' constat' : ''}">${reglage.active ? `Elle est <b>activée</b>${reglage.activeLe ? ` depuis le ${echapper(new Date(reglage.activeLe).toLocaleString('fr-FR'))}` : ''}.` : 'Elle est <b>coupée</b> : la veille regarde l’imprimante, mais ne lui envoie rien.'}${alerteOuverte ? ' Une alerte est en cours.' : ''}</div>
<div class="carte"><h2>Ce que Jarvis fera, une fois activée</h2><ul>
<li>Pendant une impression, il lit l'imprimante toutes les ${VEILLE_AGIT.rythmeImpressionMs / 1000} secondes.</li>
<li><b>Il met en pause</b> si un problème est sûr : une température qui s'écarte de plus de ${L.tempGap}° de sa consigne pendant ${L.tempProblemMs / 60_000} minutes (une fois la consigne atteinte), ou une impression qui n'avance plus depuis ${L.stuckMs / 60_000} minutes.</li>
<li>Il vérifie que la pause a bien eu lieu, puis t'envoie une notification avec un lien pour décider : laisser en pause, annuler ou reprendre.</li>
<li><b>Sans réponse</b> au bout du délai choisi ci-dessous, <b>il annule l'impression</b>, et vérifie.</li>
<li>Si Klipper s'arrête lui-même sur une erreur, ou si l'imprimante ne répond plus : il te prévient seulement.</li>
</ul></div>
<div class="carte"><h2>Ce qu'il ne fera jamais</h2><ul>
<li>Reprendre, lancer ou chauffer tout seul. Reprendre passe par toi, en deux temps.</li>
<li>Agir d'après la caméra : la photo sert seulement à te montrer l'imprimante.</li>
</ul></div>
<form id="f"><div class="carte">
<label><input type="checkbox" name="active"${coche(reglage.active)}> <b>J'active la surveillance qui agit</b></label>
<label>Annuler après <select name="delaiMin">${options}</select> sans réponse</label>
<label><input type="checkbox" name="etapes"${coche(reglage.etapes)}> Me prévenir aussi à 25, 50 et 75 %</label>
${prise ? `<label><input type="checkbox" name="coupureSecours"${coche(reglage.coupureSecours)}> Coupure de secours : couper la prise si l'imprimante ne répond plus depuis ${L.unreachableCutMs / 60_000} minutes alors qu'elle chauffe encore (après ${L.cutNoticeMs / 60_000} minute d'annonce)</label>` : ''}
</div><button class="vert" type="submit">Enregistrer</button></form>
<div class="carte constat" id="msg" hidden></div>
<p class="info">Pour tout couper d'un coup : décoche la première case, ou lance « veille-impressions.ps1 pause » sur le PC. Un détecteur de fumée près de l'imprimante reste la vraie sécurité.</p>`;
  return page('Surveillance', corps, '/surveillance/app.js');
}
