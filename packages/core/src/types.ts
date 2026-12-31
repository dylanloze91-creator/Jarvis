import type { AtelierEtat } from './atelier/discussion.js';
import type { ToolCategory, ToolQuestion } from './tools/types.js';
import type { ChatMissionEnvelope } from './developer/chatMissions/envelope.js';

export type MessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/**
 * Comment l'exécution a-t-elle été autorisée ?
 * - `auto`     : outil `safe`, aucune confirmation n'était nécessaire.
 * - `approved` : outil `confirm`, l'utilisateur a accepté.
 * - `refused`  : outil `confirm`, l'utilisateur a refusé.
 * - `blocked`  : outil `denied` ou inconnu, jamais soumis à l'utilisateur.
 */
export type ToolDecision = 'auto' | 'approved' | 'refused' | 'blocked';

export interface ToolCallOutcome {
  callId: string;
  name: string;
  status: 'ok' | 'error' | 'denied';
  content: string;
  /** Arguments exacts transmis à l'outil, pour le journal d'audit. */
  arguments: Record<string, unknown>;
  decision: ToolDecision;
  /** Durée d'exécution en millisecondes, confirmation utilisateur comprise. */
  durationMs: number;
  category?: ToolCategory;
  /**
   * Classification additive (§23). Absente sur les anciens résultats :
   * `ok` → succès, `error` → définitif, `denied` → annulation ou blocage.
   */
  outcome?:
    | 'success'
    | 'recoverable'
    | 'definitive'
    | 'timeout'
    | 'cancelled'
    | 'missing_dependency';
  /** Détail technique déjà rédigé, réservé au journal. */
  technicalDetail?: string;
  /** Charge utile structurée de l'outil (`ToolResult.data`), jamais envoyée au modèle ni au journal. */
  data?: unknown;
  /** L'outil n'a rien fait et pose une question (`ToolResult.ask`) : une équipe la pose telle quelle. */
  ask?: ToolQuestion;
  /**
   * Le même appel avait déjà raté deux fois pendant ce tour : il n'a pas été relancé, et la réponse
   * dit l'échec (`tools/teamView.ts`, équipes du chef d'orchestre).
   */
  gaveUp?: boolean;
  /** Contenu privé (`ToolResult.private`) : pour ce tour seulement, gardé nulle part. */
  private?: boolean;
}

/**
 * Module images : une photo jointe par l'utilisateur à son message, enregistrée sur le
 * disque par le processus principal (jamais envoyée au modèle de langage : seul son chemin
 * lui est dit, pour l'outil `generer_image`).
 */
export interface ChatAttachment {
  /** Nom d'origine du fichier (affiché). */
  name: string;
  /** Chemin de la copie faite par Jarvis (dossier des images, sous `_references`). */
  path: string;
  mime: string;
  kind: 'image';
}

/** Une photo montrée à Jarvis, rattachée à un message : la référence seule, l'image reste en mémoire dans le PC. */
export interface PhotoDiscussion {
  photoId: string;
  prisA: number;
  /** D'où elle vient : « Photo jointe », une webcam, l'iPhone. */
  camera: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  /** Réflexion du modèle de code, renvoyée au tour suivant de la même boucle ; jamais affichée ni gardée dans une discussion. */
  thinking?: string;
  /** Images jointes (base64 brut, API Ollama). */
  images?: string[];
  /** Photos jointes par l'utilisateur (module images). */
  attachments?: ChatAttachment[];
  /** Les yeux de Jarvis : la photo de cette question. */
  yeux?: PhotoDiscussion;
  /** Présent sur les messages `assistant` qui demandent l'exécution d'outils. */
  toolCalls?: ToolCall[];
  /** Présent sur les messages `tool`, référence l'appel auquel ils répondent. */
  toolCallId?: string;
  toolName?: string;
  /** Présent sur les messages `tool` : un refus ne doit pas se relire « terminé » dans l'historique. */
  toolStatus?: ToolCallOutcome['status'];
  /** 5.0.68 — carte mission, suivi ou rapport dans la discussion unifiée. */
  chatMission?: ChatMissionEnvelope;
  /** Atelier 3D : question en cours, ou pièce rendue avec ses versions (écran 3D). */
  atelier?: AtelierEtat;
  /** Mission Jarvis Développeur rattachée à ce message (historique). */
  missionId?: string;
  /** Mode direct de Jarvis Imager (`/image`, règles) : ce tour n'est jamais renvoyé au modèle de langage. */
  direct?: 'image';
  /** Message utilisateur direct : la consigne réellement confiée à Imager (sert aux suites « la même en anime »). */
  directPrompt?: string;
  /**
   * Message utilisateur : la demande complète suivie par ce tour, quand ce n'est pas ce qui a été dit
   * (« non, Excel » → « Ouvre Excel », « oui » → la demande corrigée). Jamais affichée.
   */
  asked?: string;
  /**
   * Contenu privé (le presse-papiers, l'état d'un montage VX) : montré dans la discussion en cours, jamais envoyé à la mémoire
   * ni à l'apprentissage. Le texte lu par l'outil n'est pas gardé dans l'historique non plus.
   */
  private?: true;
  /**
   * « Oublie ça » (carte 04l) : l'échange se lit encore dans la discussion, mais plus aucun modèle, résumé, souvenir ni
   * apprentissage ne le relit. Écrit sur le disque : un nouveau rangement ne le ramène pas.
   */
  forgotten?: true;
  /**
   * Phrase enregistrée dès qu'elle est dite, tour pas encore fini (ou coupé avant toute réponse) : elle
   * se lit dans la discussion, le modèle ne la reçoit pas comme une demande restée sans réponse.
   */
  pending?: true;
  /** Message utilisateur : l'appareil d'où il vient (discussion commune au PC, au téléphone et aux enceintes). */
  from?: ChatDevice;
  /** Message utilisateur : une demande en plusieurs étapes, et où en est chacune (cochées à l'écran). */
  plan?: ChatPlan;
  /** Message du tour d'une étape. `answer` : ce que l'utilisateur a répondu à sa question, à montrer. */
  step?: { plan: string; index: number; answer?: true };
  /** Paroles autour d'un plan (la réponse finale, « oui, continue ») : montrées, jamais envoyées au modèle. */
  planTalk?: string;
  /**
   * Ajouté par Jarvis de lui-même après une réponse (le point du retour, « je repasse en mode maison ») :
   * montré et dit, jamais envoyé au modèle, à la mémoire ni à l'apprentissage.
   */
  news?: true;
  createdAt: number;
}

export type PlanStepState = 'attente' | 'cours' | 'fait' | 'rate' | 'refuse' | 'question' | 'saute';

export interface PlanStep {
  /** L'étape, avec les mots de la demande. */
  text: string;
  state: PlanStepState;
}

/** Le plan d'une demande en plusieurs étapes, gardé avec elle dans la discussion et montré coché à l'écran. */
export interface ChatPlan {
  id: string;
  steps: PlanStep[];
  /** Plus de quatre étapes : jusqu'où aller avant de redemander. */
  until?: number;
  /** `pause` : Jarvis attend une réponse ; `arrete` : une étape a raté, ou le tour a été arrêté. */
  state: 'cours' | 'pause' | 'fini' | 'arrete';
}

/** L'appareil d'où vient une phrase. `name` : le nom de l'enceinte. */
export interface ChatDevice {
  kind: 'fenetre' | 'telephone' | 'siri' | 'enceinte';
  name?: string;
}

/** Le début d'une longue discussion en quelques lignes. Ses messages, eux, restent tous enregistrés. */
export interface ConversationRecap {
  /** Dernier message couvert ; tout ce qui suit part mot pour mot au modèle. */
  upTo: string;
  decisions: string[];
  sujets: string[];
  aFaire: string[];
  faits: string[];
  updatedAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  recap?: ConversationRecap;
  /** Jusqu'où Jarvis a cherché ce qu'il pouvait retenir de l'utilisateur (`learning/autoMemory.ts`). */
  remembered?: { upTo: string; at: number };
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

export function createMessage(
  role: MessageRole,
  content: string,
  extra: Partial<Omit<ChatMessage, 'id' | 'role' | 'content' | 'createdAt'>> = {},
): ChatMessage {
  return { id: randomId(), role, content, createdAt: Date.now(), ...extra };
}

export function randomId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Titre dérivé du premier message utilisateur, utilisé dans la liste d'historique. */
export function deriveTitle(messages: ChatMessage[], fallback = 'Nouvelle conversation'): string {
  const first = messages.find((m) => m.role === 'user' && m.content.trim().length > 0);
  if (!first) return fallback;
  const oneLine = first.content.replace(/\s+/g, ' ').trim();
  return oneLine.length > 60 ? `${oneLine.slice(0, 57)}…` : oneLine;
}
