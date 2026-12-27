import type { z } from 'zod';
import type { ChatMessage } from '../types.js';

/**
 * Niveau de risque déclaré par chaque outil.
 * - `safe`    : lecture seule, exécuté sans interruption.
 * - `confirm` : modifie le système, exige un accord explicite de l'utilisateur
 *               (sauf si la politique de permissions de sa catégorie l'assouplit).
 * - `denied`  : enregistré mais désactivé, jamais exposé au modèle.
 */
export type RiskLevel = 'safe' | 'confirm' | 'denied';

/**
 * Regroupement des outils `confirm` pour la politique de permissions
 * configurable par l'utilisateur. Les outils `safe` et `denied` n'ont pas de
 * catégorie : leur traitement ne dépend jamais des réglages.
 */
export type ToolCategory = 'apps' | 'files' | 'capture' | 'shell';

export const TOOL_CATEGORIES: ToolCategory[] = ['apps', 'files', 'capture', 'shell'];

export interface ConfirmationRequest {
  callId: string;
  toolName: string;
  title: string;
  details: string;
  /**
   * Représentation exacte de l'action à exécuter (commande shell, chemin
   * ciblé…), affichée telle quelle dans la fenêtre de confirmation. Obligatoire
   * pour `run_command` : l'utilisateur doit voir la commande exacte avant de
   * l'autoriser.
   */
  command?: string;
  /** Vrai si la fenêtre de confirmation doit être signalée comme incompressible. */
  forced?: boolean;
}

export interface ToolContext {
  requestConfirmation(request: ConfirmationRequest): Promise<boolean>;
  /** Politique de permissions courante. Absente = comportement le plus prudent (toujours confirmer). */
  policies?: CategoryPolicies;
  signal?: AbortSignal;
  /** Texte français affiché dans le chat pendant un outil long (écoute YouTube, etc.). */
  onProgress?: (message: string) => void;
  /** Journal technique. Même activé, les secrets sont retirés avant l'écriture. */
  debug?: boolean;
  /** Session (fenêtre, téléphone, enceinte) qui garde une question Spotify 60 s. */
  spotifyVoiceSessionId?: string;
  /** Horloge du tour, pour l'échéance de la question Spotify. Défaut : l'heure du PC. */
  spotifyNowMs?: number;
  /**
   * Chemin bourse express seulement. Absent : `get_stock_quote` pour le modèle
   * ne demande pas Paris. Le schéma de l'outil ne change pas.
   */
  stockPrefer?: 'paris' | null;
  /**
   * Ce que les outils réservés aux équipes savent du tour (`ToolDefinition.teamsOnly`), posé par la
   * vue d'équipe (`tools/teamView.ts`) et par elle seule. Absent : le chat sans chef d'orchestre.
   */
  turn?: ToolTurn;
}

/** Le tour vu par un outil réservé aux équipes (24 décembre 2026, outils manquants, lot 3a). */
export interface ToolTurn {
  /** La phrase de l'utilisateur, complétée par sa réponse s'il en a donné une à une question. */
  request: string;
  /** D'où vient la phrase. */
  place: 'fenetre' | 'telephone' | 'enceinte';
  /** `enceinte` : son nom (« baisse ta voix » vise celle-là). */
  speaker?: string;
  /** Enceinte ou raccourci Siri : aucune carte ne peut s'y afficher, elle est refusée d'office. */
  noCard?: true;
  /** Dernière réponse de Jarvis avant ce tour (« copie ça »). Vide s'il n'y en a pas. */
  lastReply: string;
  /** Ce que les outils ont rendu pendant ce tour et les derniers échanges : une adresse de page doit en venir. */
  read: readonly string[];
  /** Les trois demandes d'avant, la plus récente en dernier : « et à Lille ? » se lit avec elles. */
  before?: readonly string[];
  /** La discussion d'avant ce tour, pour la fiche de travail (`discussionWork.ts`). Jamais donnée telle quelle au modèle. */
  history?: readonly ChatMessage[];
}

/**
 * La question d'un outil qui n'a rien fait parce qu'il lui manque une réponse (24 décembre 2026) :
 * « Un fichier notes.txt existe déjà dans Archives. Je le remplace ? », « Quel site veux-tu
 * bloquer ? ». Une équipe du chef d'orchestre la pose telle quelle et garde la demande en attente
 * (`safetyNet.ts`) ; le chat sans chef d'orchestre l'ignore et reçoit `content`, comme avant.
 */
export interface ToolQuestion {
  question: string;
  choices?: readonly string[];
  /** Ce qui complète la demande quand l'utilisateur répond « oui » (« oui, remplace « notes.txt » »). */
  yes?: string;
}

/**
 * Issue d'un outil, additive par rapport à `ok`.
 * - `success` : l'action est faite et vérifiée quand une vérification existe.
 * - `recoverable` : échec temporaire, un nouvel essai a du sens.
 * - `definitive` : l'action ne peut pas aboutir telle quelle.
 * - `timeout` : pas de réponse dans le délai.
 * - `cancelled` : annulé (signal ou utilisateur pendant l'exécution).
 * - `missing_dependency` : un composant requis est absent.
 */
export type ToolOutcomeKind =
  | 'success'
  | 'recoverable'
  | 'definitive'
  | 'timeout'
  | 'cancelled'
  | 'missing_dependency';

export interface ToolResult {
  ok: boolean;
  /** Phrase française renvoyée au modèle. Jamais un code brut (`ECONNRESET`). */
  content: string;
  /** Charge utile structurée, exploitable par l'interface. */
  data?: unknown;
  /**
   * Classification additive. Absente : déduite de `ok`
   * (`true` → succès, `false` → erreur définitive).
   */
  outcome?: ToolOutcomeKind;
  /** Détail technique pour le journal développeur, jamais montré tel quel. */
  technicalDetail?: string;
  /** Rien n'a été fait : la question à poser à l'utilisateur. Voir `ToolQuestion`. */
  ask?: ToolQuestion;
  /**
   * Contenu privé (le presse-papiers) : le modèle de ce tour le reçoit, mais ni le journal d'audit,
   * ni la mémoire, ni l'apprentissage, ni l'historique ne le gardent.
   */
  private?: boolean;
}

export interface ToolDefinition<S extends z.ZodType> {
  name: string;
  description: string;
  risk: RiskLevel;
  /** Requis pour les outils `confirm` : catégorie utilisée par la politique de permissions. */
  category?: ToolCategory;
  /**
   * Incompressible : cet outil demande toujours confirmation, quelle que soit
   * la politique choisie par l'utilisateur pour sa catégorie. Réservé à la
   * suppression, l'élévation administrateur et l'exécution de commande
   * arbitraire.
   */
  forceConfirm?: boolean;
  /**
   * Comme `forceConfirm`, mais seulement pour certains appels (24 décembre 2026) : écraser un
   * fichier demande toujours l'accord, même si la catégorie Fichiers est réglée sur « jamais ».
   */
  confirmAlways?: (input: z.infer<S>) => boolean;
  /**
   * Contrôle fait **avant** la carte de confirmation (24 décembre 2026) : un appel qui ne peut pas
   * réussir (fichier déjà là, nom de site inventé) rend son échec tout de suite, sans faire
   * confirmer pour rien. Lecture seulement, jamais d'effet ; `null` : la carte, puis `execute`, qui
   * refait ses propres contrôles.
   */
  precheck?: (input: z.infer<S>, context: ToolContext) => Promise<ToolResult | null>;
  /**
   * Cet appel est-il destructeur ? Statique, ou dépendant des arguments (par
   * exemple `close_application` n'est destructeur que si `forceKill` est
   * demandé). Utilisé par la politique « confirmation seulement pour les
   * actions destructrices ».
   */
  isDestructive?: boolean | ((input: z.infer<S>) => boolean);
  schema: S;
  /** Phrase affichée dans la fenêtre de confirmation avant exécution. */
  summarize?: (input: z.infer<S>) => string;
  /**
   * Représentation exacte de la commande/action, affichée dans la fenêtre de
   * confirmation en plus du résumé (voir `ConfirmationRequest.command`).
   */
  describeCommand?: (input: z.infer<S>) => string;
  /**
   * Disponibilité au moment de l'appel (compte externe connecté…). Absent =
   * toujours disponible. Indisponible : l'outil sort du catalogue du modèle,
   * et un appel reçoit `unavailableMessage` sans confirmation ni exécution.
   */
  isAvailable?: () => boolean;
  unavailableMessage?: string | (() => string);
  /**
   * Outil appelé par l'agent lui-même (intention forcée), absent du catalogue
   * envoyé au modèle. Toujours exécuté par le Tool Manager, donc audité.
   */
  internal?: boolean;
  /**
   * Outil réservé aux équipes du chef d'orchestre (24 décembre 2026, outils manquants, lots 3a et
   * suivants). Il n'est jamais dans `ToolManager.schemas()` (le catalogue du chat sans chef
   * d'orchestre, figé), seulement dans `teamSchemas()`, et il ne s'exécute que depuis une vue
   * d'équipe. À poser par `teamOnlyTools(…)`, pas à la main.
   */
  teamsOnly?: boolean;
  /** Ce que le journal d'audit garde des paramètres. Absent : tout, secrets masqués. */
  auditArguments?: (input: z.infer<S>) => Record<string, unknown>;
  execute: (input: z.infer<S>, context: ToolContext) => Promise<ToolResult>;
}

/** Version sans générique, manipulable de façon homogène par le registre. */
export interface RegisteredTool {
  name: string;
  description: string;
  risk: RiskLevel;
  category?: ToolCategory;
  forceConfirm: boolean;
  isDestructive: (input: unknown) => boolean;
  jsonSchema: Record<string, unknown>;
  summarize: (input: unknown) => string;
  describeCommand: (input: unknown) => string | undefined;
  /** 5.0.64 : message d'erreur si les arguments ne passent pas le schéma, `null` sinon. */
  validate?: (input: unknown) => string | null;
  /** Voir `ToolDefinition.confirmAlways`. */
  confirmAlways?: (input: unknown) => boolean;
  /** Voir `ToolDefinition.precheck`. */
  precheck?: (input: unknown, context: ToolContext) => Promise<ToolResult | null>;
  /** Voir `ToolDefinition.isAvailable`. Absent = toujours disponible. */
  isAvailable?: () => boolean;
  unavailableMessage?: () => string;
  /** Voir `ToolDefinition.internal`. */
  internal?: boolean;
  /** Voir `ToolDefinition.teamsOnly`. */
  teamsOnly?: boolean;
  /** Voir `ToolDefinition.auditArguments`. */
  auditArguments?: (input: unknown) => Record<string, unknown>;
  run: (input: unknown, context: ToolContext) => Promise<ToolResult>;
}

/** Politique de confirmation choisie par l'utilisateur pour une catégorie d'outils. */
export type ConfirmationPolicy = 'always' | 'destructive-only' | 'never';

export type CategoryPolicies = Record<ToolCategory, ConfirmationPolicy>;
