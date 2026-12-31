/**
 * Réglages offerts au téléphone (22 décembre 2026). Le téléphone ne voit et ne change que les
 * réglages de cette liste blanche : des interrupteurs, des choix, des nombres et des textes courts.
 * Ce fichier est pur (ni Electron, ni disque, ni réseau) ; le serveur du téléphone et le processus
 * principal ne font que l'appeler.
 *
 * Jamais dans la liste, jamais envoyés, jamais acceptés (`isSensitiveSettingPath`) : les clés, les
 * jetons, les secrets, les identifiants client, les adresses de serveurs, les dossiers, les
 * confirmations des outils et tout l'onglet « Sécurité », le mode Développeur, les consignes de
 * base, le raccourci, le fournisseur de modèle, la sauvegarde. Le téléphone, le jumelage et les
 * enceintes reliées ne sont pas dans `settings.json` : ils ne passent pas par ici non plus.
 *
 * Aucun réglage n'est ajouté au schéma : `parseSettings({})` ne gagne aucune clé.
 */
import { TETE_REPOND_A_TOUT } from '../modeles/fiches.js';
import { teteRepondATout } from '../modeles/roles.js';
import { z } from 'zod';
import { PERSONA_STYLES, PERSONA_STYLE_LABELS } from '../agent/persona.js';
import { isSecretObjectKey, redactSecrets } from '../security/redact.js';
import { parseSettings, type Settings } from '../settings.js';
import { NIGHT_END_DEFAULT, NIGHT_START_DEFAULT } from '../initiative/etat.js';
import { SETTINGS_CATEGORY_LABELS } from '../settingsMap/categories.js';
import { DEFAULT_FOLLOW_UP_SECONDS } from '../speech/addressee.js';
import { PIPER_TTS_ID } from '../speech/piper.js';
import { SECRET_SETTING_PATHS } from '../vault/secrets.js';

export type PhoneSettingKind = 'toggle' | 'choice' | 'number' | 'text';
export type PhoneSettingValue = boolean | number | string;

export interface PhoneSettingOption {
  value: string;
  label: string;
}

/** Les catégories du PC (5.0.70), sans « Sécurité ». */
export const PHONE_SETTING_SECTIONS = [
  SETTINGS_CATEGORY_LABELS.moi,
  SETTINGS_CATEGORY_LABELS.parler,
  SETTINGS_CATEGORY_LABELS.services,
  SETTINGS_CATEGORY_LABELS.brain,
  SETTINGS_CATEGORY_LABELS.application,
] as const;

export interface PhoneSettingField {
  /** Chemin dans `settings.json`, en notation pointée (`voice.followUpSeconds`). */
  path: string;
  /** Catégorie du PC. */
  section: string;
  /** Sous-titre dans la catégorie (le nom du bloc sur le PC). */
  group: string;
  label: string;
  help?: string;
  kind: PhoneSettingKind;
  options?: readonly PhoneSettingOption[];
  min?: number;
  max?: number;
  step?: number;
  /** Nombre entier exigé. */
  integer?: boolean;
  /** Longueur maximale d'un texte. */
  maxLength?: number;
  /** Valeur montrée quand le réglage est absent : ce que fait vraiment Jarvis sans la clé. */
  fallback: PhoneSettingValue;
  /** Le bloc facultatif peut être créé par ce champ seul (il reste valide sans rien d'autre). */
  createsBlock?: boolean;
  /** Revenir à la valeur par défaut retire la clé, comme le fait le PC. */
  unsetOnFallback?: boolean;
  /**
   * Réglage que le PC ne prendrait en compte qu'à son prochain démarrage (aucun aujourd'hui : la
   * fenêtre reçoit `settings:changed` et reprend les réglages tout de suite).
   */
  pcRestart?: boolean;
  /** `null` : le champ est offert. Sinon la phrase dite au téléphone, et le champ n'est pas montré. */
  available?: (settings: Settings) => string | null;
  /** Autres réglages écrits avec celui-ci, comme le fait le PC (jamais un réglage sensible). */
  also?: (value: PhoneSettingValue) => Record<string, PhoneSettingValue>;
}

/** Phrase du bas de l'onglet : ce qui ne se règle que sur le PC. */
export const PHONE_SETTINGS_PC_ONLY = 'Sécurité, téléphone et jumelage, code d’accès et clés : à régler sur le PC.';
/** Ajoutée sous un réglage que la fenêtre du PC ne relit qu'à son démarrage. */
export const PHONE_SETTING_PC_RESTART_NOTE = 'Sur le PC, pris en compte au prochain démarrage de Jarvis.';

const PC_ONLY_ERROR = 'Ce réglage se change seulement sur le PC.';
const UNKNOWN_ERROR = 'Réglage inconnu.';
const REJECTED_ERROR = 'Jarvis n’a pas accepté cette valeur. Rien n’a été changé.';

const MOI = SETTINGS_CATEGORY_LABELS.moi;
const PARLER = SETTINGS_CATEGORY_LABELS.parler;
const SERVICES = SETTINGS_CATEGORY_LABELS.services;
const BRAIN = SETTINGS_CATEGORY_LABELS.brain;
const APPLICATION = SETTINGS_CATEGORY_LABELS.application;

const SPEAKER_PIECES = ['speakerPreloadWhisper', 'speakerWarmup', 'speakerRulesAddressee', 'speakerKeepAwake'] as const;

/** Le chef d'orchestre a été mis en place sur le PC (Ollama, un cerveau choisi). */
function orchestraSetUp(settings: Settings): boolean {
  return settings.provider === 'ollama' && Boolean(settings.orchestra?.brain.trim());
}

function needsOrchestraSetUp(settings: Settings): string | null {
  return orchestraSetUp(settings)
    ? null
    : 'Le chef d’orchestre se met d’abord en place sur le PC (Réglages → Le cerveau de Jarvis).';
}

function needsOrchestra(settings: Settings): string | null {
  return orchestraSetUp(settings) && settings.orchestra?.enabled === true ? null : 'Active d’abord le chef d’orchestre.';
}

function needsInitiative(settings: Settings): string | null {
  return needsOrchestra(settings) ?? (settings.initiative?.enabled === true ? null : 'Allume d’abord « Prendre les devants ».');
}

function needsPersona(settings: Settings): string | null {
  return settings.persona?.enabled === true ? null : 'Active d’abord le caractère de Jarvis.';
}

function needsImages(settings: Settings): string | null {
  return settings.images?.enabled === true ? null : 'Active d’abord Jarvis Imager.';
}

function needsSlowSpeakers(settings: Settings): string | null {
  return settings.speakerFastMode === true ? 'Le mode enceinte rapide allume déjà ce réglage : coupe-le d’abord.' : null;
}

/**
 * La liste blanche. Libellés repris des réglages du PC. `fallback` = le comportement du code
 * quand la clé est absente (vérifié : `followUpWindowMs`, `addresseeCheckEnabled`,
 * `speakerQuickStartOn`, `speakerNativeWhisperOn`, `teteOn`, `outils3dOn`, `exemplesOn`,
 * `SpotifyBridge` (70), `adresseImprimante`, `ImagesService`).
 */
export const PHONE_SETTING_FIELDS: readonly PhoneSettingField[] = [
  // ----- Moi -----
  {
    path: 'persona.enabled',
    section: MOI,
    group: 'Caractère de Jarvis',
    label: 'Donner un caractère à Jarvis',
    help: 'Ajoute sa fiche de personnage aux consignes des équipes du chef d’orchestre et change l’accueil.',
    kind: 'toggle',
    fallback: false,
    createsBlock: true,
  },
  {
    path: 'persona.style',
    section: MOI,
    group: 'Caractère de Jarvis',
    label: 'Ton',
    help: 'Complice : chaleureux, tutoiement. Majordome : courtois, vouvoiement. Direct : peu de mots.',
    kind: 'choice',
    options: PERSONA_STYLES.map((style) => ({ value: style, label: PERSONA_STYLE_LABELS[style].label })),
    fallback: 'complice',
    available: needsPersona,
  },
  {
    path: 'persona.humour',
    section: MOI,
    group: 'Caractère de Jarvis',
    label: 'Traits d’humour',
    help: 'Secs et rares, jamais sur une erreur ni un sujet grave.',
    kind: 'toggle',
    fallback: true,
    available: needsPersona,
  },
  {
    path: 'localLearning.enabled',
    section: MOI,
    group: 'Mémoire',
    label: 'Apprentissage continu',
    help: 'Une correction ou une préférence est reprise au tour suivant. Un ordre ponctuel n’est pas mémorisé.',
    kind: 'toggle',
    fallback: true,
  },

  // ----- Parler à Jarvis -----
  {
    path: 'voice.enabled',
    section: PARLER,
    group: 'Voix et micro',
    label: 'Écoute permanente',
    help: 'Sur le PC, Jarvis écoute en continu et n’envoie rien avant d’avoir entendu le mot de réveil.',
    kind: 'toggle',
    fallback: false,
  },
  {
    path: 'voice.wakeWordSensitivity',
    section: PARLER,
    group: 'Voix et micro',
    label: 'Sensibilité du mot de réveil',
    help: '0 : stricte (peu de faux réveils). 1 : sensible (se déclenche facilement).',
    kind: 'number',
    min: 0,
    max: 1,
    step: 0.05,
    fallback: 0.7,
  },
  {
    path: 'voice.ttsEnabled',
    section: PARLER,
    group: 'Voix et micro',
    label: 'Réponse vocale',
    help: 'Sur le PC, Jarvis lit ses réponses à voix haute, même pour un message tapé.',
    kind: 'toggle',
    fallback: true,
  },
  {
    path: 'voice.ttsProvider',
    section: PARLER,
    group: 'Voix et micro',
    label: 'Moteur de synthèse vocale',
    help: 'La voix de Jarvis sur le PC, les enceintes et ce téléphone. La voix en ligne (avec une clé) se choisit sur le PC.',
    kind: 'choice',
    options: [
      { value: 'browser-local', label: 'Voix de Windows' },
      { value: PIPER_TTS_ID, label: 'Piper (voix locale gratuite, sans Internet)' },
    ],
    fallback: 'browser-local',
    // Comme sur le PC : la voix choisie appartient à l'ancien moteur.
    also: () => ({ 'voice.ttsVoice': '' }),
  },
  {
    path: 'voice.followUpSeconds',
    section: PARLER,
    group: 'Discussion',
    label: 'Enchaîner sans « Jarvis » (secondes)',
    help: 'Après sa réponse, Jarvis écoute encore ce temps-là sans mot de réveil, puis se remet en veille. 0 : « Jarvis » à chaque fois.',
    kind: 'number',
    min: 0,
    max: 30,
    step: 1,
    integer: true,
    fallback: DEFAULT_FOLLOW_UP_SECONDS,
  },
  {
    path: 'voice.addresseeCheck',
    section: PARLER,
    group: 'Discussion',
    label: 'Vérifier que c’est à Jarvis que je parle',
    help: 'Pendant ce temps d’écoute, une phrase dite sans « Jarvis » est vérifiée avant qu’il réponde. S’il juge qu’elle n’est pas pour lui, il se tait.',
    kind: 'toggle',
    fallback: true,
  },

  {
    path: 'initiative.enabled',
    section: PARLER,
    group: 'Initiative',
    label: 'Prendre les devants',
    help: 'Jarvis parle de lui-même : ce qui t’attend au premier message de la journée, la fin d’un long travail. Allume aussi « je sors » et « je suis rentré ».',
    kind: 'toggle',
    fallback: false,
    createsBlock: true,
    available: needsOrchestra,
  },
  {
    path: 'initiative.level',
    section: PARLER,
    group: 'Initiative',
    label: 'Combien il en dit de lui-même',
    help: 'Discret : le point du jour seulement si tu dis bonjour ou « quoi de neuf ? ». Normal : au premier message de la journée. Bavard : aussi après quatre heures de silence.',
    kind: 'choice',
    options: [
      { value: 'discret', label: 'Discret' },
      { value: 'normal', label: 'Normal' },
      { value: 'bavard', label: 'Bavard' },
    ],
    fallback: 'normal',
    createsBlock: true,
    available: needsInitiative,
  },
  {
    path: 'initiative.nightStart',
    section: PARLER,
    group: 'Initiative',
    label: 'Début de la nuit (heure)',
    help: 'La nuit, aucune nouvelle ni notification : elles attendent le matin. Un rappel ou un réveil que tu as posé sonne toujours.',
    kind: 'number',
    min: 0,
    max: 23,
    step: 1,
    integer: true,
    fallback: NIGHT_START_DEFAULT,
    createsBlock: true,
    available: needsInitiative,
  },
  {
    path: 'initiative.nightEnd',
    section: PARLER,
    group: 'Initiative',
    label: 'Fin de la nuit (heure)',
    kind: 'number',
    min: 0,
    max: 23,
    step: 1,
    integer: true,
    fallback: NIGHT_END_DEFAULT,
    createsBlock: true,
    available: needsInitiative,
  },
  {
    path: 'initiative.longWork',
    section: PARLER,
    group: 'Initiative',
    label: 'La fin d’un long travail',
    help: 'Quand une réponse a pris plus de trois minutes et que tu n’étais plus devant.',
    kind: 'toggle',
    fallback: true,
    createsBlock: true,
    available: needsInitiative,
  },
  {
    path: 'initiative.tasks',
    section: PARLER,
    group: 'Initiative',
    label: 'Mes choses à faire dans le point du jour',
    kind: 'toggle',
    fallback: true,
    createsBlock: true,
    available: needsInitiative,
  },

  // ----- Ce que Jarvis sait faire -----
  {
    path: 'spotifyAskDevice',
    section: SERVICES,
    group: 'Spotify',
    label: 'Me demander où jouer la musique',
    help: 'Si la phrase ne dit pas où, Jarvis demande « Sur la Devialet ou sur le PC ? ». Coupé : l’enceinte choisie, ou le PC.',
    kind: 'toggle',
    fallback: false,
  },
  {
    path: 'spotifyDeviceName',
    section: SERVICES,
    group: 'Spotify',
    label: 'Enceinte de lecture',
    help: 'Le nom d’une enceinte Spotify Connect (par exemple Devialet). Vide : l’application Spotify de ce PC.',
    kind: 'text',
    maxLength: 80,
    fallback: '',
  },
  {
    path: 'spotifySpeakerMaxVolume',
    section: SERVICES,
    group: 'Spotify',
    label: 'Volume maximum sur une enceinte',
    help: 'Plafond, de 1 à 100, quand Jarvis règle le volume d’une enceinte Spotify. Le PC n’est pas plafonné.',
    kind: 'number',
    min: 1,
    max: 100,
    step: 1,
    integer: true,
    fallback: 70,
  },
  {
    path: 'speakerFastMode',
    section: SERVICES,
    group: 'Enceintes',
    label: 'Mode enceinte rapide',
    help: 'Whisper déjà chargé, préchauffage dès « Jarvis », vérification sans attendre un modèle, et le modèle qui trie reste en mémoire : la carte graphique reste occupée par ce modèle. La voix Piper des enceintes se choisit sur le PC.',
    kind: 'toggle',
    fallback: false,
    // Comme sur le PC : l'interrupteur allume ou coupe ses quatre morceaux avec lui.
    also: (value) => Object.fromEntries(SPEAKER_PIECES.map((piece) => [piece, value === true])),
  },
  {
    path: 'speakerPreloadWhisper',
    section: SERVICES,
    group: 'Enceintes',
    label: 'Whisper toujours prêt',
    help: 'Chargé après l’ouverture de la fenêtre, et gardé.',
    kind: 'toggle',
    fallback: false,
    available: needsSlowSpeakers,
  },
  {
    path: 'speakerWarmup',
    section: SERVICES,
    group: 'Enceintes',
    label: 'Préchauffage au mot Jarvis',
    help: 'Dès que l’enceinte entend « Jarvis », le PC charge les modèles et Piper, sans rien écrire.',
    kind: 'toggle',
    fallback: false,
    available: needsSlowSpeakers,
  },
  {
    path: 'speakerRulesAddressee',
    section: SERVICES,
    group: 'Enceintes',
    label: 'Vérification par règles',
    help: 'Une suite sans « Jarvis » est jugée par des règles, pas par un modèle. En cas de doute, Jarvis répond.',
    kind: 'toggle',
    fallback: false,
    available: needsSlowSpeakers,
  },
  {
    path: 'speakerKeepAwake',
    section: SERVICES,
    group: 'Enceintes',
    label: 'Garder Jarvis éveillé',
    help: 'Le modèle qui trie est chargé dès le réveil d’une enceinte et reste prêt tant que tu te sers de Jarvis. Dix minutes sans usage, et il rend la carte graphique.',
    kind: 'toggle',
    fallback: false,
    available: needsSlowSpeakers,
  },
  {
    path: 'speakerQuickStart',
    section: SERVICES,
    group: 'Enceintes',
    label: 'Début de réponse plus rapide',
    help: 'Une longue première phrase est dite dès sa première virgule, sans attendre le point.',
    kind: 'toggle',
    fallback: true,
  },
  {
    path: 'speakerNativeWhisper',
    section: SERVICES,
    group: 'Enceintes',
    label: 'Whisper rapide',
    help: 'Les phrases des enceintes sont transcrites par le programme principal (environ 2 s au lieu de 4,7 s). Coupé : la fenêtre les transcrit, comme avant.',
    kind: 'toggle',
    fallback: true,
  },
  {
    path: 'yeux.enabled',
    section: SERVICES,
    group: 'Les yeux',
    label: 'Regarder les photos que j’envoie',
    help: 'Un bouton 📷 apparaît à côté du message : la photo est regardée sur ton PC, jamais envoyée sur Internet ni enregistrée. Aucune webcam ne s’allume depuis le téléphone.',
    kind: 'toggle',
    fallback: false,
    createsBlock: true,
  },
  {
    path: 'images.enabled',
    section: SERVICES,
    group: 'Jarvis Imager',
    label: 'Activer Jarvis Imager',
    help: 'Images faites sur le PC (Forge). Coupé : rien ne change dans Jarvis.',
    kind: 'toggle',
    fallback: false,
    createsBlock: true,
  },
  {
    path: 'images.refinePrompts',
    section: SERVICES,
    group: 'Jarvis Imager',
    label: 'Reformuler la demande pour Stable Diffusion',
    help: 'Avant de générer, le cerveau réécrit la demande en consigne pour le modèle d’images. Si la réécriture échoue, la demande part telle quelle.',
    kind: 'toggle',
    fallback: true,
    available: needsImages,
  },
  {
    path: 'images.openAfterGeneration',
    section: SERVICES,
    group: 'Jarvis Imager',
    label: 'Ouvrir l’image dès qu’elle est prête',
    help: 'Sur le PC, la première image de chaque demande s’ouvre dans la visionneuse de Windows.',
    kind: 'toggle',
    fallback: true,
    available: needsImages,
  },
  {
    path: 'images.keepForgeRunning',
    section: SERVICES,
    group: 'Jarvis Imager',
    label: 'Laisser Forge allumé après une image',
    help: 'Plus rapide pour enchaîner des images, mais Forge garde de la mémoire vidéo : le modèle de langage peut tourner plus lentement.',
    kind: 'toggle',
    fallback: false,
    available: needsImages,
  },
  {
    path: 'images.directHoldForge',
    section: SERVICES,
    group: 'Jarvis Imager',
    label: 'Garder Forge chargé tant que le panneau Imager direct est ouvert',
    help: 'Pour enchaîner plusieurs images sans attendre le redémarrage de Forge.',
    kind: 'toggle',
    fallback: false,
    available: needsImages,
  },
  {
    path: 'images.directNoTxtPerso',
    section: SERVICES,
    group: 'Jarvis Imager',
    label: 'Projet perso : ne pas garder le fichier texte du prompt',
    help: 'Seule l’image est enregistrée pour le projet perso. Les autres projets gardent leur fichier texte.',
    kind: 'toggle',
    fallback: false,
    available: needsImages,
  },
  {
    path: 'printer.enabled',
    section: SERVICES,
    group: 'Atelier 3D',
    label: 'Envoyer les pièces à mon imprimante 3D',
    help: 'Chaque envoi demande ta confirmation et rappelle de vérifier le plateau. Coupé : le fichier est préparé, rien n’est envoyé.',
    kind: 'toggle',
    fallback: true,
    createsBlock: true,
  },
  {
    path: 'printer.announce',
    section: SERVICES,
    group: 'Atelier 3D',
    label: 'Me prévenir pour mes impressions',
    help: 'Quand une impression finit, rate ou se met en pause.',
    kind: 'toggle',
    fallback: false,
    createsBlock: true,
  },

  // ----- Le cerveau de Jarvis -----
  {
    path: 'orchestra.enabled',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'Chef d’orchestre',
    help: 'Le cerveau lit chaque demande et la confie à une équipe, qui a son modèle et seulement ses outils. Coupé : Jarvis répond comme avant.',
    kind: 'toggle',
    fallback: false,
    available: needsOrchestraSetUp,
  },
  {
    path: 'orchestra.cerveau',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'Quel cerveau ?',
    help: '« Rapide » : un petit modèle et ses équipes. « La tête seule » : un seul grand modèle trie et répond à tout ; plus lent.',
    kind: 'choice',
    options: [
      { value: 'actuel', label: 'Rapide' },
      { value: TETE_REPOND_A_TOUT, label: 'La tête seule' },
    ],
    fallback: 'actuel',
    unsetOnFallback: true,
    available: needsOrchestra,
  },
  {
    path: 'orchestra.tete',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'La tête pour le travail lourd',
    help: 'Le petit modèle garde la parole ; pour un travail lourd (pièce 3D, projet vidéo, comparer avant un achat, tâche pour la nuit), Jarvis prend son grand modèle et te dit d’attendre. La première réponse peut prendre une à deux minutes.',
    kind: 'toggle',
    fallback: true,
    unsetOnFallback: true,
    available: (settings) =>
      needsOrchestra(settings) ??
      (teteRepondATout(settings.orchestra) ? 'La tête répond déjà à tout : ce réglage ne sert pas.' : null),
  },
  {
    path: 'orchestra.outils3d',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'Outils 3D',
    help: 'La tête dessine elle-même les pièces que l’atelier ne sait pas faire. Coupé : seulement l’atelier, comme avant.',
    kind: 'toggle',
    fallback: true,
    unsetOnFallback: true,
    available: needsOrchestra,
  },
  {
    path: 'orchestra.exemples',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'Mode « exemples »',
    help: 'À chaque demande, Jarvis montre à l’équipe qui répond quelques phrases proches, dites à ta façon. Coupé : les consignes d’avant.',
    kind: 'toggle',
    fallback: true,
    unsetOnFallback: true,
    available: needsOrchestra,
  },
  {
    path: 'orchestra.discussionCommune',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'Même discussion partout',
    help: 'Le PC, le téléphone, Siri et les enceintes suivent la même discussion. Coupé : une discussion par appareil.',
    kind: 'toggle',
    fallback: true,
    unsetOnFallback: true,
    available: needsOrchestra,
  },
  {
    path: 'orchestra.retenir',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'Retenir tout seul',
    help: 'Jarvis retient ce que tu dis de durable sur toi ou tes projets. Tout se voit, se corrige et s’efface. Coupé : seulement ce que tu lui demandes de retenir.',
    kind: 'toggle',
    fallback: true,
    unsetOnFallback: true,
    available: needsOrchestra,
  },
  {
    path: 'orchestra.recettes',
    section: BRAIN,
    group: 'Chef d’orchestre',
    label: 'Proposer des recettes',
    help: 'Après une demande en plusieurs étapes réussie, Jarvis demande une fois « Je garde la recette ? ». Rien n’est gardé sans ton oui.',
    kind: 'toggle',
    fallback: true,
    unsetOnFallback: true,
    available: needsOrchestra,
  },
  {
    path: 'temperature',
    section: BRAIN,
    group: 'Modèle',
    label: 'Température du modèle',
    help: 'De 0 à 2. Bas : des réponses stables. Haut : des réponses plus variées.',
    kind: 'number',
    min: 0,
    max: 2,
    step: 0.1,
    fallback: 0.4,
  },

  // ----- Application -----
  {
    path: 'stayVisibleOnBlur',
    section: APPLICATION,
    group: 'Fenêtre',
    label: 'Rester ouverte',
    help: 'La fenêtre du PC reste visible si tu cliques ailleurs.',
    kind: 'toggle',
    fallback: true,
  },
  {
    path: 'launchAtLogin',
    section: APPLICATION,
    group: 'Fenêtre',
    label: 'Lancer au démarrage de Windows',
    kind: 'toggle',
    fallback: false,
  },
];

const FIELD_BY_PATH = new Map(PHONE_SETTING_FIELDS.map((field) => [field.path, field]));

/** Blocs entiers qui ne se règlent que sur le PC. */
const SENSITIVE_TOP_LEVEL = new Set([
  'toolPolicies',
  'developer',
  'systemPrompt',
  'hotkey',
  'backup',
  // Le fournisseur décide où part la discussion (ce PC, ou un service en ligne).
  'provider',
]);
/** Services reliés par une clé, un jeton ou un compte. */
const SENSITIVE_PREFIX = /^(google|siteBlock|rover)/;
/** Identifiants client, jetons, secrets, mots de passe. */
const SENSITIVE_NAME = /(client[_-]?id|token|secret|password|passwd)/i;
/** Adresses de serveurs et dossiers. */
const SENSITIVE_SUFFIX = /(url|dir|directory|path|root)$/i;
/** Ce que le téléphone a le droit de faire ne se décide pas depuis le téléphone. */
const SENSITIVE_PATHS = new Set(['printer.phoneStart']);

/**
 * Vrai pour un réglage qui ne doit jamais partir vers le téléphone ni en venir : clé, jeton,
 * secret, identifiant client, adresse de serveur, dossier, sécurité, Développeur, consignes de
 * base, raccourci, fournisseur, sauvegarde. Un chemin illisible est traité comme sensible.
 */
export function isSensitiveSettingPath(path: string): boolean {
  if (typeof path !== 'string') return true;
  const parts = path.split('.');
  const top = parts[0] ?? '';
  if (!top || parts.some((part) => !/^[A-Za-z][A-Za-z0-9]*$/.test(part) || part === 'constructor' || part === 'prototype')) {
    return true;
  }
  if (SENSITIVE_TOP_LEVEL.has(top) || SENSITIVE_PREFIX.test(top)) return true;
  if (SENSITIVE_PATHS.has(path) || SECRET_SETTING_PATHS.includes(path)) return true;
  return parts.some((part) => isSecretObjectKey(part) || SENSITIVE_NAME.test(part) || SENSITIVE_SUFFIX.test(part));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readPath(source: unknown, path: string): unknown {
  let current = source;
  for (const part of path.split('.')) {
    if (!isRecord(current) || !Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

/** Écrit (ou retire, pour `undefined`) une valeur ; ne crée un bloc absent que si c'est permis. */
function writePath(target: Record<string, unknown>, path: string, value: PhoneSettingValue | undefined, createBlock: boolean): boolean {
  const parts = path.split('.');
  const leaf = parts.pop();
  if (!leaf) return false;
  let node = target;
  for (const part of parts) {
    const child = node[part];
    if (child === undefined || child === null) {
      if (!createBlock) return false;
      const block: Record<string, unknown> = {};
      node[part] = block;
      node = block;
      continue;
    }
    if (!isRecord(child)) return false;
    node = child;
  }
  if (value === undefined) delete node[leaf];
  else node[leaf] = value;
  return true;
}

/** Valeur actuelle d'un champ : celle des réglages, sinon ce que fait Jarvis quand elle manque. */
function fieldValue(field: PhoneSettingField, settings: Settings): PhoneSettingValue {
  const raw = readPath(settings, field.path);
  if (field.kind === 'toggle') return typeof raw === 'boolean' ? raw : field.fallback;
  if (field.kind === 'number') return typeof raw === 'number' && Number.isFinite(raw) ? raw : field.fallback;
  return typeof raw === 'string' ? raw : field.fallback;
}

export interface PhoneSettingViewField {
  path: string;
  group: string;
  label: string;
  help?: string;
  /** Remarque à part de l'aide (réglage pris en compte au prochain démarrage du PC). */
  note?: string;
  kind: PhoneSettingKind;
  options?: PhoneSettingOption[];
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  value: PhoneSettingValue;
}

export interface PhoneSettingsView {
  sections: { title: string; fields: PhoneSettingViewField[] }[];
  /** Ce qui ne se règle que sur le PC, dit en bas de l'onglet. */
  pcOnly: string;
}

/**
 * Ce que le téléphone reçoit : les champs de la liste blanche offerts en ce moment, avec leur
 * valeur. Rien d'autre des réglages n'y entre (ni clé, ni adresse, ni dossier).
 */
export function phoneSettingsView(settings: Settings): PhoneSettingsView {
  const sections: PhoneSettingsView['sections'] = [];
  for (const title of PHONE_SETTING_SECTIONS) {
    const fields: PhoneSettingViewField[] = [];
    for (const field of PHONE_SETTING_FIELDS) {
      if (field.section !== title) continue;
      if (field.available && field.available(settings) !== null) continue;
      const value = fieldValue(field, settings);
      fields.push({
        path: field.path,
        group: field.group,
        label: field.label,
        ...(field.help ? { help: field.help } : {}),
        ...(field.pcRestart ? { note: PHONE_SETTING_PC_RESTART_NOTE } : {}),
        kind: field.kind,
        ...(field.options ? { options: field.options.map((option) => ({ ...option })) } : {}),
        ...(field.min !== undefined ? { min: field.min } : {}),
        ...(field.max !== undefined ? { max: field.max } : {}),
        ...(field.step !== undefined ? { step: field.step } : {}),
        ...(field.maxLength !== undefined ? { maxLength: field.maxLength } : {}),
        // Un texte libre passe quand même par le masquage des secrets, par précaution.
        value: typeof value === 'string' ? redactSecrets(value) : value,
      });
    }
    if (fields.length > 0) sections.push({ title, fields });
  }
  return { sections, pcOnly: PHONE_SETTINGS_PC_ONLY };
}

/** Corps de `POST /api/settings` : un chemin et une valeur simple. */
export const phoneSettingChangeSchema = z.object({
  path: z.string().min(1).max(80),
  value: z.union([z.boolean(), z.number(), z.string().max(400)]),
});

export type PhoneSettingChange =
  | {
      ok: true;
      /** Les réglages après le changement, relus par le schéma. */
      next: Settings;
      /** Les seuls blocs de premier niveau touchés : ce que le PC enverrait à l'enregistrement. */
      patch: Partial<Settings>;
      /** Faux quand la valeur demandée est déjà celle en place : rien à écrire. */
      changed: boolean;
    }
  | { ok: false; error: string };

function refuse(error: string): PhoneSettingChange {
  return { ok: false, error };
}

// Caractères de contrôle (retour à la ligne, tabulation, etc.) : jamais dans un texte court.
// eslint-disable-next-line no-control-regex -- recherche voulue des caractères de contrôle
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f\u2028\u2029]/;

function checkValue(field: PhoneSettingField, value: unknown): { ok: true; value: PhoneSettingValue } | { ok: false; error: string } {
  if (field.kind === 'toggle') {
    return typeof value === 'boolean' ? { ok: true, value } : { ok: false, error: 'Valeur attendue : allumé ou coupé.' };
  }
  if (field.kind === 'choice') {
    const known = typeof value === 'string' && (field.options ?? []).some((option) => option.value === value);
    return known ? { ok: true, value: value as string } : { ok: false, error: 'Ce choix n’existe pas.' };
  }
  if (field.kind === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return { ok: false, error: 'Valeur attendue : un nombre.' };
    const min = field.min ?? Number.NEGATIVE_INFINITY;
    const max = field.max ?? Number.POSITIVE_INFINITY;
    if (value < min || value > max) return { ok: false, error: `Le nombre doit être entre ${field.min} et ${field.max}.` };
    if (field.integer && !Number.isInteger(value)) return { ok: false, error: 'Valeur attendue : un nombre entier.' };
    return { ok: true, value: field.integer ? value : Math.round(value * 1000) / 1000 };
  }
  if (typeof value !== 'string') return { ok: false, error: 'Valeur attendue : un texte.' };
  if (CONTROL_CHARACTERS.test(value)) return { ok: false, error: 'Le texte doit tenir sur une seule ligne.' };
  const text = value.trim();
  const maxLength = field.maxLength ?? 80;
  if (text.length > maxLength) return { ok: false, error: `Texte trop long (${maxLength} caractères au plus).` };
  return { ok: true, value: text };
}

/**
 * Applique un changement venu du téléphone. Refuse tout ce qui n'est pas dans la liste blanche,
 * une valeur du mauvais type, hors bornes ou hors choix, un texte trop long ou sur plusieurs
 * lignes, et un champ dont le bloc n'est pas encore en place sur le PC (rien n'est inventé).
 * Le résultat est relu par `parseSettings` ; si le schéma ne garde pas la valeur, c'est un refus.
 */
export function applyPhoneSettingChange(settings: Settings, path: unknown, value: unknown): PhoneSettingChange {
  if (typeof path !== 'string') return refuse(UNKNOWN_ERROR);
  const field = FIELD_BY_PATH.get(path);
  if (!field) return refuse(isSensitiveSettingPath(path) ? PC_ONLY_ERROR : UNKNOWN_ERROR);
  const blocked = field.available ? field.available(settings) : null;
  if (blocked !== null) return refuse(blocked);
  const checked = checkValue(field, value);
  if (!checked.ok) return refuse(checked.error);

  if (checked.value === fieldValue(field, settings)) return { ok: true, next: settings, patch: {}, changed: false };

  const writes = new Map<string, PhoneSettingValue | undefined>();
  writes.set(field.path, field.unsetOnFallback && checked.value === field.fallback ? undefined : checked.value);
  if (field.also) {
    for (const [other, otherValue] of Object.entries(field.also(checked.value))) {
      if (isSensitiveSettingPath(other)) return refuse(PC_ONLY_ERROR);
      writes.set(other, otherValue);
    }
  }

  const draft = structuredClone(settings) as unknown as Record<string, unknown>;
  for (const [target, wanted] of writes) {
    if (!writePath(draft, target, wanted, field.createsBlock === true)) return refuse(REJECTED_ERROR);
  }
  const next = parseSettings(draft, settings);
  for (const [target, wanted] of writes) {
    if (readPath(next, target) !== wanted) return refuse(REJECTED_ERROR);
  }

  const patch: Record<string, unknown> = {};
  for (const target of writes.keys()) {
    const top = target.split('.')[0]!;
    patch[top] = (next as unknown as Record<string, unknown>)[top];
  }
  return { ok: true, next, patch: patch as Partial<Settings>, changed: true };
}
