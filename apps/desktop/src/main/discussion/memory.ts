import {
  CLARIFICATION_TTL_MS,
  readingAfter,
  type ChatDevice,
  type PenseBetePending,
  type PendingClarification,
  type ReadingPlace,
  type Recipe,
  type RecipeChange,
  type RecipeDraft,
} from '@jarvis/core';
import type { PausedPlan } from '../planTurn.js';

/** « Je garde la recette ? » (`offer`), ou « Je refais ta recette « … » ? » (`replay`) : lot 5b. */
export type RecipeTalk =
  | { kind: 'offer'; draft: RecipeDraft; /** `null` : la question n'attend plus, « garde la recette » marche encore. */ askedAt: number | null }
  | { kind: 'replay'; recipe: Recipe; changes: RecipeChange[]; /** Sa phrase : « non » la rend au chemin habituel. */ text: string; askedAt: number };

/** « Dis-m'en plus » reprend une réponse dite il y a dix minutes au plus. */
const READING_TTL_MS = 10 * 60_000;

/**
 * Ce que Jarvis garde en tête d'une discussion entre deux phrases, sans l'écrire : la dernière équipe,
 * la question qu'il vient de poser, la pièce 3D en cours. Partagé par les sessions de tous les appareils
 * (lot 5a) : une question posée sur le PC peut recevoir sa réponse depuis une enceinte.
 *
 * Une question posée ailleurs n'est pas perdue parce qu'un autre appareil parle d'autre chose : elle ne
 * s'efface que si la phrase y répond, ou si elle vient de l'appareil qui a reçu la question.
 */
export class DiscussionMemory {
  /** Dernière équipe d'un tour d'orchestre, pour une correction (« non », « passe par »). */
  readonly lastTeam = new Map<string, string>();
  /** Heure du dernier tour, quand il parlait de VX : « et la vidéo ? » en est la suite, d'où qu'elle vienne. */
  readonly vxTalk = new Map<string, { at: number }>();
  /** Discussions où la dernière pièce a été dessinée par les outils 3D (`cao_*`). */
  readonly pieces3d = new Set<string>();
  /** Question posée dans le doute, ou par une équipe (« Tu veux dire 1000 watts ? »). Posée par `ask`. */
  readonly questions = new Map<string, PendingClarification>();
  /** Question des bases du quotidien (« Qu'est-ce que je note ? », « Oui ou non ? »). */
  readonly dailyQuestions = new Map<string, PenseBetePending>();
  /** Demande en plusieurs étapes en pause : une étape attend une réponse, ou « Je continue ? ». */
  private readonly plans = new Map<string, PausedPlan>();
  /** La recette dont on parle dans chaque discussion. */
  readonly recipes = new Map<string, RecipeTalk>();
  /** La réponse dite en une ou deux phrases sur un appareil sans écran : où sa lecture s'est arrêtée. */
  private readonly readings = new Map<string, { place: ReadingPlace; device: string; at: number }>();
  /** L'appareil où la question en attente a été posée, par discussion. */
  private readonly askedOn = new Map<string, string>();

  /** Jarvis pose une question sur cet appareil : la phrase suivante peut y répondre, d'où qu'elle vienne. */
  ask(conversationId: string, question: PendingClarification, device: ChatDevice | undefined): void {
    this.questions.set(conversationId, question);
    this.askedOn.set(conversationId, deviceKey(device));
  }

  askDaily(conversationId: string, question: PenseBetePending, device: ChatDevice | undefined): void {
    this.dailyQuestions.set(conversationId, question);
    this.askedOn.set(conversationId, deviceKey(device));
  }

  askPlan(conversationId: string, plan: PausedPlan, device: ChatDevice | undefined): void {
    this.plans.set(conversationId, plan);
    this.askedOn.set(conversationId, deviceKey(device));
  }

  pausedPlan(conversationId: string, now: number = Date.now()): PausedPlan | null {
    const plan = this.plans.get(conversationId);
    if (!plan || now - plan.at <= CLARIFICATION_TTL_MS) return plan ?? null;
    this.settlePlan(conversationId);
    return null;
  }

  get hasPlans(): boolean {
    return this.plans.size > 0;
  }

  settlePlan(conversationId: string): void {
    this.plans.delete(conversationId);
    this.forgetDevice(conversationId);
  }

  /** `place` : où reprendre (« dis-m'en plus ») ; une réponse neuve : après ce qui vient d'en être dit. */
  toldAloud(conversationId: string, device: ChatDevice | undefined, told: string | ReadingPlace | null): void {
    const place = typeof told === 'string' ? readingAfter(told) : told;
    if (place) this.readings.set(conversationId, { place, device: deviceKey(device), at: Date.now() });
    else this.readings.delete(conversationId);
  }

  /** La suite d'une réponse, pour l'appareil qui en a dit le début. */
  leftToRead(conversationId: string, device: ChatDevice | undefined): ReadingPlace | null {
    const reading = this.readings.get(conversationId);
    return reading && reading.device === deviceKey(device) && Date.now() - reading.at <= READING_TTL_MS ? reading.place : null;
  }

  get hasReadings(): boolean {
    return this.readings.size > 0;
  }

  /** La question en attente a-t-elle été posée sur un autre appareil ? */
  askedElsewhere(conversationId: string, device: ChatDevice | undefined): boolean {
    const on = this.askedOn.get(conversationId);
    return on !== undefined && on !== deviceKey(device);
  }

  /** La question a eu sa réponse, ou l'appareil qui l'a reçue parle d'autre chose. */
  settle(conversationId: string, which: 'questions' | 'dailyQuestions'): void {
    this[which].delete(conversationId);
    this.forgetDevice(conversationId);
  }

  private forgetDevice(id: string): void {
    if (!this.questions.has(id) && !this.dailyQuestions.has(id) && !this.plans.has(id)) this.askedOn.delete(id);
  }
}

/** « fenetre », « enceinte:Salon » : de quoi reconnaître l'appareil d'une question. */
export function deviceKey(device: ChatDevice | undefined): string {
  return device ? `${device.kind}${device.name ? `:${device.name}` : ''}` : 'fenetre';
}
