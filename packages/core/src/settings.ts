import { MODELE_DISCUSSION } from './modeles/fiches.js';
import { z } from 'zod';
import { DEFAULT_SYSTEM_PROMPT } from './agent/agent.js';
import { FIX_ATTEMPTS_MAX, FIX_ATTEMPTS_MIN } from './developer/taskPlan.js';
import { SPECIALIST_ROLES } from './developer/engine/roles.js';
import { MODEL_PLACES, ORCHESTRA_TEAMS } from './agent/orchestraTeams.js';
import { BRAIN_CHOICES } from './agent/brainChoice.js';
import { GPU_LAYOUTS } from './agent/gpuSplit.js';
import { PERSONA_STYLES } from './agent/persona.js';
import { DEFAULT_SITEBLOCK_BASE_URL } from './siteblock/url.js';
import { defaultCategoryPolicies } from './tools/permissions.js';

const confirmationPolicySchema = z.enum(['always', 'destructive-only', 'never']);

/**
 * Politique de confirmation par catégorie d'outils. `shell` y figure pour que
 * le schéma reste homogène, mais elle n'a aucun effet : `run_command` est
 * incompressible (voir `ToolDefinition.forceConfirm`) et l'interface ne
 * propose pas de la modifier.
 */
export const toolPoliciesSchema = z
  .object({
    apps: confirmationPolicySchema.default(defaultCategoryPolicies.apps),
    files: confirmationPolicySchema.default(defaultCategoryPolicies.files),
    capture: confirmationPolicySchema.default(defaultCategoryPolicies.capture),
    shell: confirmationPolicySchema.default(defaultCategoryPolicies.shell),
  })
  .default(defaultCategoryPolicies);

/** Réglages de la commande vocale : écoute permanente, mot de réveil, voix. */
export const voiceSettingsSchema = z.object({
  /** Écoute permanente en arrière-plan, avec détection locale du mot de réveil. */
  enabled: z.boolean().default(false),
  wakeWord: z.string().min(1).default('jarvis'),
  /**
   * Gabarits d'énergie du déclencheur « Jarvis » nu, qui tourne à côté
   * d'openWakeWord (modèle « hey jarvis ») et que Whisper confirme. Micro
   * ou import WAV/MP3. L'audio brut n'est jamais conservé.
   */
  wakeWordProfiles: z.array(z.array(z.number())).default([]),
  /** `best` compare au gabarit le plus proche, `average` à leur moyenne. */
  wakeWordMatchStrategy: z.enum(['best', 'average']).default('best'),
  /** 0 (strict, peu de faux positifs) à 1 (très sensible). */
  wakeWordSensitivity: z.number().min(0).max(1).default(0.7),
  /**
   * Variantes orthographiques supplémentaires du mot de réveil, en plus des
   * variantes intégrées — utilisées par la confirmation Whisper. Éditable
   * dans les réglages.
   */
  wakeWordVariants: z.array(z.string()).default([]),
  /**
   * Apprentissage du réveil (opt-in) : courts extraits gardés dans le
   * dossier de données de l'appli, vérificateur personnel entraîné sur ce
   * PC. Coupé = détection exactement comme en 0.4.16.
   */
  wakeLearning: z.boolean().default(false),
  /** Identifiant du périphérique micro choisi ; vide = périphérique par défaut du système. */
  microphoneId: z.string().default(''),
  /**
   * Moteur de reconnaissance vocale : identifiant enregistré dans le
   * registre STT. `local-whisper` (Whisper local, gratuit et hors ligne
   * après le premier téléchargement) est le défaut — la reconnaissance
   * intégrée du navigateur (`browser-local`) est structurellement cassée
   * dans Electron (dépend de serveurs Google absents des builds Electron)
   * et n'est plus proposée.
   */
  sttProvider: z.string().min(1).default('local-whisper'),
  /** Moteur de synthèse vocale : identifiant enregistré dans le registre TTS. */
  ttsProvider: z.string().min(1).default('browser-local'),
  /** Réponse vocale de l'assistant, activable indépendamment de l'écoute permanente. */
  ttsEnabled: z.boolean().default(true),
  /** Identifiant de la voix choisie pour le moteur de synthèse actif. */
  ttsVoice: z.string().default(''),
  /**
   * Clé API OpenAI dédiée à la voix. Laissée vide, elle réutilise la clé du
   * fournisseur de modèle si celui-ci est déjà OpenAI.
   */
  apiKey: z.string().default(''),
  /**
   * 5.0.62 — secondes, après la fin d'une réponse, pour enchaîner sans redire « Jarvis ».
   * Absent = 8 s ; 0 = « Jarvis » à chaque fois. Sans défaut Zod (réglages figés).
   */
  followUpSeconds: z.number().int().min(0).max(120).optional(),
  /**
   * 5.0.62 — vérifie qu'une phrase dite sans « Jarvis » pendant la discussion lui est adressée
   * (règles, puis une question courte au modèle). Absent = activé ; `false` = tout est envoyé.
   */
  addresseeCheck: z.boolean().optional(),
});

export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;

/** Apprentissage local (exemples + adaptateur QLoRA sur ce PC, sans cloud). */
export const localLearningSettingsSchema = z
  .object({
    enabled: z.boolean().default(true),
    /** Modèle Ollama à utiliser pour le chat quand l’adaptateur est prêt. */
    activeOllamaModel: z.string().optional(),
    trainBaseModel: z.string().optional(),
    lastTrainedAt: z.number().optional(),
    lastTrainExampleCount: z.number().int().optional(),
    /** Précision affichée une ligne dans la discussion après entraînement. */
    statusHint: z.string().max(240).optional(),
    /** Absent ou faux : pas d’entraînement automatique après un message. */
    autoTrain: z.boolean().optional(),
    previousOllamaModel: z.string().max(200).optional(),
    lastEvalNote: z.string().max(240).optional(),
    /** Venv + torch/peft/trl prêts sous userData (installés automatiquement). */
    pythonDepsReady: z.boolean().optional(),
  })
  .default({ enabled: true });

export type LocalLearningSettings = z.infer<typeof localLearningSettingsSchema>;

/**
 * Jarvis Développeur. Coupé par défaut : tant qu'il l'est, aucune session
 * développeur n'existe et le chat reste celui de 0.4.22.
 */
export const developerSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  /** Copie de travail Git de Jarvis (vide = pas encore choisie ; `C:\dev\Jarvis` est proposé). */
  repoPath: z.string().max(400).default(''),
  /** Modèle de code choisi après le banc (vide = pas encore choisi). Jamais utilisé par le chat. */
  codeModel: z.string().max(200).default(''),
  /**
   * Modèle de la discussion projet (barre latérale). Ne remplace pas le codeur de mission.
   */
  chatModel: z.string().max(200).default(''),
  /** Dossier des copies isolées (vide = à côté de la copie de travail : `<copie>-taches`). */
  worktreeRoot: z.string().max(400).default(''),
  /**
   * Corrections tentées après un échec de tests. Absent : 3. Pas de défaut
   * Zod : un bloc developer déjà enregistré ne gagne pas de clé.
   */
  maxFixAttempts: z.number().int().min(FIX_ATTEMPTS_MIN).max(FIX_ATTEMPTS_MAX).optional(),
  /**
   * Modèle choisi par l'utilisateur pour un rôle, après le banc réel. Rôle
   * absent : le modèle de code. Jamais rempli par Jarvis ; pas de défaut Zod.
   */
  roleModels: z.partialRecord(z.enum(SPECIALIST_ROLES), z.string().max(200)).optional(),
  /** Dossier des nouveaux projets (absent ou vide : `C:\dev\Projets` sous Windows, décision D2). */
  projectsRoot: z.string().max(400).optional(),
  /**
   * Manuel technique local injecté dans les prompts Codeur (absent : activé).
   * Mettre à `false` pour couper la récupération de passages.
   */
  knowledgeManual: z.boolean().optional(),
  /**
   * Mémoriser une fiche « solution validée » après mission réussie (absent : activé).
   */
  knowledgeLearning: z.boolean().optional(),
  /**
   * Injecter une expérience dans le codeur. Absent : le défaut du banc 5.0.47.
   * Indépendant de la bibliothèque de compétences. Les fiches restent en mémoire.
   */
  memoryRetrieval: z.boolean().optional(),
  /**
   * Injecter ou lancer une compétence. Absent : le défaut du banc 5.0.47.
   * Indépendant de la récupération des expériences.
   */
  skillLibrary: z.boolean().optional(),
  /**
   * Lancer les missions de code depuis la discussion (5.0.68). Absent ou faux : inchangé.
   * Actif seulement si le mode Développeur et le chef d'orchestre sont activés.
   */
  chatMissions: z.boolean().optional(),
  /** Carte 12 — une mission « modifier » ou « corriger » suit la boucle libre. Absent ou faux : les étapes d'avant. */
  boucleLibre: z.boolean().optional(),
  /** Recherche web périodique. Absente ou fausse : coupée. */
  periodicWebResearch: z.boolean().optional(),
  /** Sujets surveillés, trois au plus sont vraiment interrogés. */
  watchTopics: z.array(z.string().max(80)).max(8).optional(),
});

export type DeveloperSettings = z.infer<typeof developerSettingsSchema>;

/**
 * Défaut après le banc 5.0.47. A (modèle seul) tant que la mémoire sélective
 * ou les compétences ne font pas mieux. Les fiches restent stockées.
 */
export const DEFAULT_MEMORY_RETRIEVAL = false;
export const DEFAULT_SKILL_LIBRARY = false;

export function memoryRetrievalEnabled(developer: { memoryRetrieval?: boolean } | undefined): boolean {
  return developer?.memoryRetrieval ?? DEFAULT_MEMORY_RETRIEVAL;
}

export function skillLibraryEnabled(developer: { skillLibrary?: boolean } | undefined): boolean {
  return developer?.skillLibrary ?? DEFAULT_SKILL_LIBRARY;
}

export const settingsSchema = z.object({
  provider: z.string().min(1).default('mock'),
  model: z.string().min(1).default('jarvis-demo'),
  apiKey: z.string().default(''),
  /** Laisser vide pour l'URL officielle du provider. */
  baseUrl: z.string().default(''),
  hotkey: z.string().min(1).default('Control+Space'),
  systemPrompt: z.string().default(DEFAULT_SYSTEM_PROMPT),
  temperature: z.number().min(0).max(2).default(0.4),
  /**
   * Modèle utilisé si le modèle choisi n'est pas disponible. Le défaut
   * reste `qwen2.5:3b` : `qwen3.5:4b` est recommandé, mais l'appel d'outils
   * sur une RTX 2060 6 Go n'est pas encore vérifié.
   */
  fallbackModel: z.string().min(1).default(MODELE_DISCUSSION),
  /** Journal technique. Les secrets restent masqués même quand il est actif. */
  debugLogging: z.boolean().default(false),
  /** Fournisseur utilisé par l'outil `web_search`. Google HTML sans clé par défaut. */
  searchProvider: z.string().min(1).default('google'),
  /** Clé optionnelle, requise seulement par certains fournisseurs (ex. Brave Search). */
  searchApiKey: z.string().default(''),
  /** Identifiant du moteur Google Programmable Search (Custom Search), si searchProvider = google. */
  googleCseId: z.string().default(''),
  /** Fournisseur utilisé par l'outil `get_stock_quote`. */
  marketDataProvider: z.string().min(1).default('yahoo-finance'),
  /** Clé optionnelle, requise seulement par certains fournisseurs (ex. Finnhub). */
  marketDataApiKey: z.string().default(''),
  /**
   * Identifiant client (« Client ID ») de l'application Spotify for
   * Developers, utilisé par les outils `spotify_*`. Volontairement pas une
   * variable d'environnement : une application Windows installée n'a pas de
   * shell pour la définir. Comme les autres clés, elle vit uniquement dans
   * `settings.json`, sur la machine de l'utilisateur. Il n'y a pas de Client
   * Secret : l'authentification utilise PKCE, conçu pour ne jamais en avoir
   * besoin côté application desktop/mobile.
   */
  spotifyClientId: z.string().default(''),
  /**
   * Nom de l'enceinte Spotify Connect cible (ex. Devialet). Vide = application
   * Spotify de bureau sur ce PC, comme avant. Comparaison insensible à la
   * casse et aux accents ; correspondance exacte puis « contient ».
   */
  spotifyDeviceName: z.string().optional(),
  /**
   * Demander « Devialet ou PC ? » quand une lecture ne nomme pas d'appareil.
   * Absent ou faux : l'appareil du réglage, sinon le PC. Pas de défaut Zod :
   * `parseSettings({})` ne gagne pas la clé.
   */
  spotifyAskDevice: z.boolean().optional(),
  /**
   * Voix des enceintes. Absente : la voix de Jarvis (`voice.ttsProvider`).
   * `local-piper` : Piper pour les enceintes seulement. Pas de défaut Zod.
   */
  speakerVoice: z.enum(['local-piper']).nullable().optional(),
  /** Précharger Whisper pour les enceintes et le garder. Absent : le comportement d'aujourd'hui. */
  speakerPreloadWhisper: z.boolean().optional(),
  /** Au mot « Jarvis », charger les modèles et Piper. Absent : pas de préchauffage. */
  speakerWarmup: z.boolean().optional(),
  /** Suivi d'enceinte : règles seulement, sans question au modèle. Absent : comme la fenêtre. */
  speakerRulesAddressee: z.boolean().optional(),
  /** Garder le modèle qui trie chargé (`keep_alive` long). La carte graphique reste occupée. */
  speakerKeepAwake: z.boolean().optional(),
  /** Active d'un coup Piper (s'il est prêt), Whisper, préchauffage, règles et modèle éveillé. */
  speakerFastMode: z.boolean().optional(),
  /**
   * Enceinte : une longue première phrase part dès sa première virgule (le son commence plus tôt).
   * Absent : allumé (décision de l'utilisateur, 21 décembre 2026) ; `false` : la première phrase
   * entière, comme avant.
   */
  speakerQuickStart: z.boolean().optional(),
  /**
   * Enceinte : Whisper tourne dans le processus principal (moteur ONNX natif, environ 2 s par
   * phrase au lieu de 4,7 s dans la fenêtre). Absent : allumé (décision de l'utilisateur,
   * 21 décembre 2026) ; `false` : la fenêtre transcrit, comme avant. Si le moteur natif manque,
   * la fenêtre reprend d'elle-même.
   */
  speakerNativeWhisper: z.boolean().optional(),
  /**
   * Plafond de volume (0–100) pour les appareils Spotify de type Speaker
   * quand Jarvis règle le volume. Les ordinateurs ne sont pas plafonnés.
   * Absent des réglages par défaut : 70 en code (`SpotifyBridge`).
   */
  spotifySpeakerMaxVolume: z.number().int().min(1).max(100).optional(),
  /**
   * Identifiant client OAuth Google (type « Application de bureau ») de
   * l'utilisateur, pour Gmail, Agenda, Drive, Docs et Sheets. Comme
   * Spotify : dans `settings.json`, jamais une variable d'environnement.
   * Vide = Google absent du catalogue d'outils.
   */
  googleClientId: z.string().default(''),
  /**
   * Secret du client « Application de bureau ». Google le délivre une seule
   * fois à la création et l'exige encore à l'échange du code PKCE. Il n'est
   * envoyé qu'à `oauth2.googleapis.com`. Les jetons, eux, sont chiffrés à
   * part (`safeStorage`), jamais dans ce fichier.
   */
  googleClientSecret: z.string().default(''),
  /** `readonly` : seules les autorisations de lecture sont demandées, les outils d'écriture disparaissent. */
  googleAccess: z.enum(['full', 'readonly']).default('full'),
  /**
   * URL loopback de l'API locale SiteBlock. Pas une variable
   * d'environnement : comme Spotify, elle vit dans `settings.json`.
   * Défaut : `http://127.0.0.1:18741`. Seules les adresses locales
   * (127.0.0.1 / localhost / ::1) sont acceptées par le pont.
   */
  siteBlockBaseUrl: z.string().default(DEFAULT_SITEBLOCK_BASE_URL),
  /**
   * Jeton Bearer de l'API ControlApi de SiteBlock. Secret local, jamais
   * une variable d'environnement. Laissé vide, Jarvis tente de le lire
   * dans `%APPDATA%\\SiteBlock\\api.json` si SiteBlock tourne.
   */
  siteBlockToken: z.string().default(''),
  /**
   * Adresse du service du robot Jarvis Rover (Raspberry Pi, réseau local
   * seulement : `checkRoverBaseUrl`). Vide = robot absent : outils `rover_*`
   * hors catalogue, prompt inchangé. Pas de défaut Zod : les réglages par
   * défaut restent ceux de 0.4.22 (`chat-unchanged.test.ts`) et un ancien
   * `settings.json` relu ne gagne pas de clé.
   */
  roverBaseUrl: z.string().optional(),
  /** Jeton Bearer affiché par l'installation du robot. Comme les autres clés : `settings.json` seulement. */
  roverToken: z.string().optional(),
  /**
   * Imprimante 3D de l'atelier (Moonraker, réseau local). Absent : l'atelier prépare le fichier et
   * n'envoie rien. Pas de défaut Zod : les réglages figés et un ancien `settings.json` ne gagnent pas de clé.
   * `apiKey` est un secret : le coffre le retire du fichier de réglages.
   */
  printer: z
    .object({
      enabled: z.boolean().optional(),
      baseUrl: z.string().max(300).optional(),
      apiKey: z.string().max(200).optional(),
      /**
       * `false` : aucune impression lancée depuis le téléphone (la file d'attente reste permise, en
       * pause). Absent : le téléphone peut lancer après une carte.
       */
      phoneStart: z.boolean().optional(),
      /**
       * `true` : Jarvis suit les impressions et annonce quand l'une finit, rate ou se met en pause.
       * Absent = coupé : l'imprimante n'est alors jamais lue toute seule (`main/imprimante/suivi.ts`).
       */
      announce: z.boolean().optional(),
    })
    .optional(),
  /**
   * Lieu « Chez moi » pour météo et recherches locales sans ville nommée.
   * Pas de défaut Zod : les réglages figés et un ancien `settings.json` ne gagnent pas de clé.
   */
  homeLocation: z
    .object({
      label: z.string().min(1).max(120),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .optional(),
  /**
   * Garder la fenêtre visible quand une autre application prend le focus.
   * Masquage uniquement via Ctrl+Espace, Échap, ou le bouton fermer.
   * Remplace l'ancien `hideOnBlur` (défaut true) : la clé historique est
   * ignorée pour que les installations 0.4.0 passent au nouveau défaut.
   */
  stayVisibleOnBlur: z.boolean().default(true),
  launchAtLogin: z.boolean().default(false),
  /** Politique de confirmation par catégorie d'outils. Voir `packages/core/src/tools/permissions.ts`. */
  toolPolicies: toolPoliciesSchema,
  voice: voiceSettingsSchema.default(voiceSettingsSchema.parse({})),
  developer: developerSettingsSchema.default(developerSettingsSchema.parse({})),
  localLearning: localLearningSettingsSchema,
  /**
   * Analyse vidéo (YouTube, mémoire vidéo). Absente : comme en 0.4.25, activée.
   * Seul `false` (profil modeste) la coupe. Pas de défaut Zod : un ancien
   * `settings.json` relu ne gagne pas de clé.
   */
  videoAnalysis: z.boolean().optional(),
  /**
   * Fenêtre de contexte du chat Ollama. Absente : 8192, comme en 0.4.25.
   * Le profil modeste enregistre 4096.
   */
  ollamaNumCtx: z.number().int().min(512).max(32768).optional(),
  /**
   * Profil matériel enregistré au premier lancement. Absent : installation
   * déjà configurée, le comportement reste celui d’avant ce réglage.
   */
  /**
   * 5.0.60 — chef d'orchestre : le modèle `brain` choisit l'équipe de chaque demande, chaque
   * équipe a son modèle (`teams`) et ses seuls outils. Absent ou `enabled: false` : le chat
   * d'avant, à l'identique. Pas de défaut Zod : un ancien `settings.json` ne gagne pas de clé.
   */
  orchestra: z
    .object({
      enabled: z.boolean(),
      brain: z.string().max(200),
      teams: z
        .partialRecord(
          z.enum(ORCHESTRA_TEAMS),
          z.object({ model: z.string().max(200), place: z.enum(MODEL_PLACES) }),
        )
        .optional(),
      /** 5.0.68 — trieur : modèle dédié au choix d'équipe. Absent : le cerveau trie. */
      router: z.object({ model: z.string().max(200), place: z.enum(MODEL_PLACES) }).optional(),
      /** Dossier des données du trieur (`valide.jsonl`, etc.). Absent : pas de validation en direct. */
      trieurDataDir: z.string().max(500).optional(),
      /** Proposer ✓ / Changer sous la pastille d'équipe (nécessite `trieurDataDir`). */
      teamValidation: z.boolean().optional(),
      /**
       * Cerveau choisi (`agent/brainChoice.ts`). Absent ou `actuel` : `brain`, `teams` et `router`
       * comme avant. `qwen4` : Qwen 4 trie et répond pour toutes les équipes. Pas de défaut Zod.
       */
      cerveau: z.enum(BRAIN_CHOICES).optional(),
      /** Modèle de la tête (étiquette Ollama), quel qu'il soit : le nom du champ date de Qwen 4 et reste, pour les réglages déjà enregistrés. Absent : `MODELE_TETE`. */
      qwen4Model: z.string().max(200).optional(),
      /**
       * La « tête » (Qwen 4) pour le travail lourd, quand le cerveau est le 7B. Absent : proposée
       * au cerveau si son modèle est installé (sinon rien ne change) ; `false` : jamais.
       */
      tete: z.boolean().optional(),
      /**
       * Outils 3D (`cao_*`, moteur FreeCAD sans fenêtre) donnés à la tête, à côté de l'atelier.
       * Absent : allumés (décision de l'utilisateur, 21 décembre 2026) ; `false` : coupés, les
       * demandes de pièce suivent le chemin d'avant (l'atelier).
       */
      outils3d: z.boolean().optional(),
      /**
       * Mode « exemples » : les phrases du recueil « style Dylan » les plus proches de la demande
       * sont ajoutées aux consignes de l'équipe. Absent : allumé (même décision) ; `false` : coupé.
       */
      exemples: z.boolean().optional(),
      /**
       * Lot 5a — la même discussion sur le PC, le téléphone, Siri et les enceintes. Absent : oui
       * (demande de l'utilisateur, 25 décembre 2026) ; `false` : une discussion par appareil, comme avant.
       */
      discussionCommune: z.boolean().optional(),
      /**
       * Lot 5b — Jarvis retient tout seul ce que l'utilisateur dit de durable sur lui ou ses projets.
       * Absent : oui (demande de l'utilisateur, 25 décembre 2026) ; `false` : seulement ce qu'il demande.
       */
      retenir: z.boolean().optional(),
      /** Lot 5b — après une demande en plusieurs étapes réussie, Jarvis propose de garder la recette. Absent : oui. */
      recettes: z.boolean().optional(),
      /**
       * 22 décembre 2026 — une carte graphique par modèle (`agent/gpuSplit.ts`). Absent ou
       * `partagees` : un seul serveur de modèles, comme avant. `separees` : Jarvis lance deux
       * serveurs à lui, le cerveau qui parle sur une carte, Qwen 4 seul sur l'autre. Pas de défaut Zod.
       */
      cartes: z.enum(GPU_LAYOUTS).optional(),
    })
    .optional(),
  /**
   * Caractère de Jarvis (fiche de personnage ajoutée au prompt, accueil de l'interface).
   * Absent ou `enabled: false` : le prompt d'avant, à l'identique. Pas de défaut Zod et
   * jamais posé par le profil du premier lancement (prompts figés) : c'est un choix de
   * l'utilisateur, Réglages → Modèle IA → « Caractère de Jarvis ».
   */
  persona: z
    .object({
      enabled: z.boolean(),
      style: z.enum(PERSONA_STYLES).default('complice'),
      humour: z.boolean().default(true),
    })
    .optional(),
  /**
   * L'aspect des fenêtres du PC (carte 18). Absent ou `avant` : exactement celui d'avant ; `nuee` : la discussion en grand
   * et la sphère de points bleus. Pas de défaut Zod. Une valeur inconnue ne touche à rien d'autre.
   */
  aspect: z.enum(['nuee', 'avant']).optional(),
  /**
   * VX, le logiciel de montage (`docs/specs/jarvis-et-vx.md`) : où il en est, ses demandes, chacun son tour sur Qwen 4. Absent ou coupé :
   * aucun fichier partagé, rien ne change. Pas de défaut Zod.
   */
  vx: z.object({ enabled: z.boolean().optional() }).optional(),
  /**
   * Un jeu passe avant tout (`main/jeu/gameWatch.ts`) : Jarvis lui rend la carte graphique dès qu'il s'ouvre.
   * Absent : allumé (demandé par l'utilisateur le 28 décembre 2026) ; `false` : comme avant. Pas de défaut Zod.
   */
  jeu: z.object({ enabled: z.boolean().optional() }).optional(),
  /**
   * Qwen 4 par Strata (tâche 05d, `main/strata/`) : dès qu'on se sert de Qwen 4, la demande part à Strata, sur ce PC ;
   * les autres modèles restent sur Ollama. Absent ou coupé : Jarvis d'avant. `url` : l'adresse de Strata, en boucle
   * locale (absente : `http://127.0.0.1:8099`). Avec `dossier` (le dossier de Strata) et `config` (le fichier de
   * configuration que `strata launch` a écrit une fois : modèle, taille du contexte, carte), Jarvis lance et arrête
   * Strata lui-même ; `composants` : le dossier des moteurs de Strata, si `config` en nomme un sans son chemin
   * (`component:…`). Pas de défaut Zod.
   */
  strata: z
    .object({
      enabled: z.boolean().optional(),
      url: z.string().max(200).optional(),
      dossier: z.string().max(260).optional(),
      config: z.string().max(260).optional(),
      composants: z.string().max(260).optional(),
    })
    .optional(),
  /**
   * Les yeux de Jarvis : une photo jointe avec une question est regardée par un modèle local. Absent ou
   * coupé : les photos jointes suivent le chemin d'avant. Pas de défaut Zod.
   */
  yeux: z
    .object({
      enabled: z.boolean().optional(),
      /** Les webcams permises, une par une, avec la pièce qu'elles montrent. Absent : aucune. */
      webcams: z.array(z.object({ nom: z.string().min(1).max(120), piece: z.string().max(40) })).max(6).optional(),
    })
    .optional(),
  /**
   * Le Holo desk (`docs/specs/holo-desk.md`) : la pièce de l'atelier manipulée à la
   * main dans l'image de la webcam. Absent ou coupé : rien ne change. Pas de défaut Zod.
   */
  holo: z
    .object({
      enabled: z.boolean().optional(),
      /** Nom des deux webcams. Absent : la webcam par défaut, seule. */
      camFace: z.string().max(120).optional(),
      camGauche: z.string().max(120).optional(),
      /** Cotes au dixième de millimètre (absent) ou au millimètre. */
      arrondi: z.enum(['dixieme', 'mm']).optional(),
    })
    .optional(),
  /**
   * Module images (Forge + SDXL, en local). Absent ou `enabled: false` : aucun outil
   * d'image, aucune équipe « images », chat inchangé. Pas de défaut Zod : un ancien
   * `settings.json` relu ne gagne pas de clé et les réglages figés ne bougent pas.
   */
  images: z
    .object({
      enabled: z.boolean(),
      /** Dossier de Forge (contient `lancer_forge.bat`). Absent : `C:\\dev\\Forge`. */
      forgeDir: z.string().max(400).optional(),
      /** Adresse de l'API de Forge, boucle locale seulement. Absent : `http://127.0.0.1:7860`. */
      forgeUrl: z.string().max(200).optional(),
      /** Racine des images produites. Absent : `C:\\dev\\Jarvis_images`. */
      outputRoot: z.string().max(400).optional(),
      /** Laisser Forge allumé après une image (le 7B est quand même rechargé). Absent : Forge est arrêté. */
      keepForgeRunning: z.boolean().optional(),
      /** Ouvrir l'image dans la visionneuse Windows dès qu'elle est faite. Absent : oui. */
      openAfterGeneration: z.boolean().optional(),
      /** Faire réécrire la demande en consigne SDXL (anglais structuré) par le modèle de langage avant de le décharger. Absent : oui. */
      refinePrompts: z.boolean().optional(),
      /** Mode direct : garder Forge chargé tant que le panneau « Imager direct » est ouvert (le modèle de langage revient à sa fermeture). Absent : non. */
      directHoldForge: z.boolean().optional(),
      /** Mode direct : pas de fichier .txt des réglages pour le projet perso. Absent : le .txt est écrit. */
      directNoTxtPerso: z.boolean().optional(),
    })
    .optional(),
  machine: z
    .object({
      profile: z.enum(['modest', 'standard', 'full']),
      cpuOnly: z.boolean(),
      measureFailed: z.boolean(),
      detected: z.string().max(500),
      chosen: z.string().max(500),
    })
    .optional(),
  /**
   * Sauvegarde automatique. Absente : rien n'est copié, comme avant.
   * Pas de défaut Zod : `parseSettings({})` ne gagne aucune clé.
   * Le nombre gardé, s'il est absent, vaut 4 dans le code (`BACKUP_KEEP_DEFAULT`).
   */
  backup: z
    .object({
      /** Dossier choisi par l'utilisateur (disque externe ou dossier synchronisé). */
      directory: z.string().max(500).optional(),
      frequency: z.enum(['daily', 'weekly']).optional(),
      keep: z.number().int().min(1).max(48).optional(),
      includeTrainingData: z.boolean().optional(),
      includeModels: z.boolean().optional(),
      /** Dossier jarvis-data, seulement si l'utilisateur l'a choisi. */
      trainingDir: z.string().max(500).optional(),
      /** Dossier des fichiers .gguf, seulement si l'utilisateur l'a choisi. */
      modelsDir: z.string().max(500).optional(),
    })
    .optional(),
  /**
   * Le point de la semaine et les alertes sur les valeurs suivies (carte 09g). La liste n'est pas ici :
   * `userData/bourse/suivi.json`. Dits par « prendre les devants » seulement. Pas de défaut Zod.
   */
  bourse: z
    .object({
      /** `false` : pas de point le dimanche ; « fais-moi le point bourse » marche toujours. */
      report: z.boolean().optional(),
      reportHour: z.number().int().min(8).max(21).optional(),
      alerts: z.boolean().optional(),
      /** En %, dans la journée. */
      alertAction: z.number().min(1).max(50).optional(),
      alertCrypto: z.number().min(1).max(50).optional(),
    })
    .optional(),
  /**
   * L'assistant qui sait (carte 10) : une question sur la voiture, l'électronique, la robotique ou les machines
   * est cherchée, et chaque affirmation retrouvée dans une page. Il faut la tête. Coupé tant que `enabled` n'est
   * pas vrai. Pas de défaut Zod.
   */
  savoir: z.object({ enabled: z.boolean().optional() }).optional(),
  /**
   * « Prendre les devants » (outils manquants, lot 6) : ce que Jarvis dit sans qu'on le lui demande.
   * Chef d'orchestre seulement, et coupé tant que `enabled` n'est pas vrai : Jarvis est alors celui
   * d'avant. Niveau absent : normal, nuit de 22 h à 8 h. Pas de défaut Zod.
   * Les annonces de l'imprimante sont `printer.announce`, coupées par défaut. Maison ou dehors n'est
   * pas un réglage : `userData/initiative/etat.json`.
   */
  initiative: z
    .object({
      enabled: z.boolean().optional(),
      level: z.enum(['discret', 'normal', 'bavard']).optional(),
      /** La nuit, rien n'est dit ni notifié (heures pleines). Un rappel posé par l'utilisateur sonne. */
      nightStart: z.number().int().min(0).max(23).optional(),
      nightEnd: z.number().int().min(0).max(23).optional(),
      /** `false` : la fin d'un long travail n'est pas annoncée. */
      longWork: z.boolean().optional(),
      /** `false` : les choses à faire ne sont pas citées au retour. */
      tasks: z.boolean().optional(),
      /** `https://<serveur>/<sujet>`. Un secret : le coffre le retire du fichier de réglages. */
      ntfyAddress: z.string().max(300).optional(),
      /** `true` : le topo de l'équipe par ntfy (carte 11c), même si « Prendre les devants » est coupé. */
      topo: z.boolean().optional(),
      /** Les heures du topo ; absentes : 7, 10, 13, 16 et 19 h. */
      topoHours: z.array(z.number().int().min(0).max(23)).max(8).optional(),
      /** `false` : le testeur ne relit plus avant l'envoi. Absent : il relit jusqu'à dix topos bons de suite. */
      topoCheck: z.boolean().optional(),
      /** `true` : le chef d'atelier relance un agent arrêté (carte 11d). Absent : éteint ; Dylan décidera. Aucune case ne l'allume. */
      relancer: z.boolean().optional(),
    })
    .optional(),
});

export type Settings = z.infer<typeof settingsSchema>;

export function speakerFastOn(settings: { speakerFastMode?: boolean }): boolean {
  return settings.speakerFastMode === true;
}

export function speakerWhisperHeld(settings: { speakerFastMode?: boolean; speakerPreloadWhisper?: boolean }): boolean {
  return settings.speakerFastMode === true || settings.speakerPreloadWhisper === true;
}

export function speakerWarmupEnabled(settings: { speakerFastMode?: boolean; speakerWarmup?: boolean }): boolean {
  return settings.speakerFastMode === true || settings.speakerWarmup === true;
}

export function speakerRulesOnly(settings: { speakerFastMode?: boolean; speakerRulesAddressee?: boolean }): boolean {
  return settings.speakerFastMode === true || settings.speakerRulesAddressee === true;
}

/** Allumé sauf si l'utilisateur l'a coupé (décision du 21 décembre 2026 : allumé par défaut). */
export function speakerQuickStartOn(settings: { speakerQuickStart?: boolean }): boolean {
  return settings.speakerQuickStart !== false;
}

/** Whisper des enceintes dans le processus principal, sauf si l'utilisateur l'a coupé. */
export function speakerNativeWhisperOn(settings: { speakerNativeWhisper?: boolean }): boolean {
  return settings.speakerNativeWhisper !== false;
}

export function speakerStaysAwake(settings: { speakerFastMode?: boolean; speakerKeepAwake?: boolean }): boolean {
  return settings.speakerFastMode === true || settings.speakerKeepAwake === true;
}

/** Piper pour l'enceinte : réglage dédié, ou la voix de Jarvis si elle est déjà Piper. */
export function speakerUsesPiper(settings: {
  speakerVoice?: 'local-piper' | null;
  voice: { ttsProvider: string };
}): boolean {
  if (settings.speakerVoice === 'local-piper') return true;
  if (settings.speakerVoice === null) return false;
  return settings.voice.ttsProvider === 'local-piper';
}
export type HomeLocation = NonNullable<Settings['homeLocation']>;

export const defaultSettings: Settings = settingsSchema.parse({});

/**
 * Un champ invalide (modèle vidé, raccourci effacé…) ne doit jamais faire
 * perdre le reste de la configuration, clés API comprises : seul ce champ
 * reprend la valeur de `fallback` (les réglages précédents lors d'un
 * enregistrement, les défauts à la lecture du disque).
 */
export function parseSettings(input: unknown, fallback: Settings = defaultSettings): Settings {
  const result = settingsSchema.safeParse(input ?? {});
  if (result.success) return result.data;
  if (!isRecord(input)) return fallback;

  let candidate: Record<string, unknown> = { ...input };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const retry = settingsSchema.safeParse(candidate);
    if (retry.success) return retry.data;
    const repaired = replaceInvalidFields(candidate, retry.error.issues, fallback);
    if (!repaired) break;
    candidate = repaired;
  }
  return fallback;
}

function replaceInvalidFields(
  value: Record<string, unknown>,
  issues: z.core.$ZodIssue[],
  fallback: Settings,
): Record<string, unknown> | null {
  const next: Record<string, unknown> = { ...value };
  const defaults = fallback as unknown as Record<string, unknown>;
  for (const issue of issues) {
    const [top, nested] = issue.path;
    if (typeof top !== 'string') return null;
    const child = next[top];
    const fallbackChild = defaults[top];
    if (typeof nested === 'string' && isRecord(child) && isRecord(fallbackChild)) {
      next[top] = { ...child, [nested]: fallbackChild[nested] };
    } else {
      next[top] = fallbackChild;
    }
  }
  return next;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
