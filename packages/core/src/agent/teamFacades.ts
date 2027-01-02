/**
 * Les outils regroupés des équipes du chef d'orchestre (24 décembre 2026, mission « outils
 * manquants », § 2 « les pièges »). Pur : noms, descriptions et traductions, rien d'autre.
 *
 * Constat de l'audit du 23 décembre : le petit modèle qui choisit se trompait entre des outils trop
 * proches (onze outils de mémoire et de personnalisation, quatre outils de recherche dont deux
 * faisaient la même chose), et prenait `run_command` à la place d'un outil dédié.
 *
 * Chaque outil d'ici est une façade (`tools/teamView.ts`) : l'équipe voit un nom et une description
 * clairs, et l'appel est traduit vers l'outil réel d'avant, qui garde sa confirmation et son entrée
 * au journal. Le chat sans chef d'orchestre ne voit rien de tout cela : son catalogue ne change pas.
 */
import type { ToolManager } from '../tools/manager.js';
import { TeamToolView, type FacadeResolution, type TeamToolViewOptions, type ToolFacade } from '../tools/teamView.js';
import { isProgramName } from '../files/fileRules.js';
import { ORCHESTRA_TEAMS, TEAM_SPECS, teamHasTool, type OrchestraTeam } from './orchestraTeams.js';
import { OPEN_PAGE_TOOL } from './webIntents.js';

export const MEMORY_SEARCH_TOOL = 'memoire_chercher';
export const MEMORY_KEEP_TOOL = 'memoire_retenir';
export const PREFERENCES_TOOL = 'mes_preferences';
export const FIND_FILE_TOOL = 'fichiers_trouver';
export const SEARCH_DOCUMENTS_TOOL = 'documents_chercher';
export const INDEX_FOLDER_TOOL = 'dossier_indexer';
export const RUN_COMMAND_TOOL = 'run_command';

/* ------------------------------------------------------------------ */
/* Lecture tolérante des paramètres (un petit modèle écrit parfois le   */
/* nom anglais de l'ancien outil)                                       */
/* ------------------------------------------------------------------ */

function str(args: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = args[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function int(args: Record<string, unknown>, min: number, max: number, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const raw = args[key];
    const value = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
    if (typeof value === 'number' && Number.isFinite(value)) return Math.min(max, Math.max(min, Math.round(value)));
  }
  return undefined;
}

function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[\s-]+/g, '_')
    .trim();
}

function missing(tool: string, what: string): FacadeResolution {
  return { error: `Il manque ${what} pour « ${tool} ». Rien n’a été fait.` };
}

function absent(what: string): FacadeResolution {
  return { error: `${what} n’est pas disponible sur ce PC. Rien n’a été fait.` };
}

/* ------------------------------------------------------------------ */
/* Mémoire : trois outils au lieu de onze                               */
/* ------------------------------------------------------------------ */

const memorySearch: ToolFacade = {
  name: MEMORY_SEARCH_TOOL,
  description:
    'Cherche dans ce que Jarvis sait déjà : ce qu’il a retenu, les documents préparés et les discussions passées (« tu te souviens de… », « qu’est-ce que tu sais sur… »). Avec etat=true et sans question : dit seulement ce que la mémoire contient.',
  parameters: {
    type: 'object',
    properties: {
      question: { type: 'string', description: 'Ce qu’il faut retrouver, en quelques mots.' },
      limite: { type: 'integer', minimum: 1, maximum: 8, description: 'Nombre de passages (6 si absent).' },
      etat: { type: 'boolean', description: 'true : seulement le nombre de souvenirs et de documents en mémoire.' },
    },
  },
  targets: ['search_jarvis_memory', 'get_jarvis_memory_stats'],
  resolve(args, has) {
    const question = str(args, 'question', 'query', 'recherche', 'texte');
    if (!question) {
      if (args.etat === true || args.etat === 'true') {
        return has('get_jarvis_memory_stats') ? { name: 'get_jarvis_memory_stats', arguments: {} } : absent('L’état de la mémoire');
      }
      return missing(MEMORY_SEARCH_TOOL, '« question » (ce qu’il faut chercher)');
    }
    if (!has('search_jarvis_memory')) return absent('La recherche dans la mémoire');
    if (question.length < 2) return missing(MEMORY_SEARCH_TOOL, 'une « question » d’au moins deux lettres');
    const limit = int(args, 1, 8, 'limite', 'limit');
    return { name: 'search_jarvis_memory', arguments: { query: question.slice(0, 500), ...(limit ? { limit } : {}) } };
  },
  reverse(name, args) {
    if (name === 'get_jarvis_memory_stats') return { etat: true };
    if (name !== 'search_jarvis_memory') return null;
    const question = str(args, 'query');
    if (!question) return null;
    const limit = int(args, 1, 8, 'limit');
    return { question, ...(limit ? { limite: limit } : {}) };
  },
};

const SECTIONS: Record<string, string> = {
  profil: 'profile',
  profile: 'profile',
  preferences: 'preferences',
  projets: 'projects',
  projects: 'projects',
  discussions: 'conversations',
  conversations: 'conversations',
};
const SECTION_LABELS: Record<string, string> = {
  profile: 'profil',
  preferences: 'preferences',
  projects: 'projets',
  conversations: 'discussions',
};
/** Détails d'une vidéo : nom montré à l'équipe → nom de l'outil réel. */
const VIDEO_FIELDS: Record<string, string> = {
  themes: 'themes',
  concepts: 'concepts',
  chiffres: 'figures',
  entreprises: 'companies',
  risques: 'risks',
  conclusions: 'conclusions',
  reperes: 'timestamps',
};

function listText(value: unknown): string {
  if (Array.isArray(value)) return value.filter((item) => typeof item === 'string' || typeof item === 'number').join(', ');
  return typeof value === 'string' ? value.trim() : '';
}

const memoryKeep: ToolFacade = {
  name: MEMORY_KEEP_TOOL,
  description:
    'Retient ou efface, seulement si l’utilisateur le demande (il confirme toujours). action=retenir : garde un fait ou une information (« retiens que… », « souviens-toi que… »). action=retenir_video : garde le résumé de la vidéo dont on vient de parler. action=tout_effacer : vide toute la mémoire et les documents préparés, seulement s’il le demande mot pour mot. Pour un prénom, un ton ou une règle à suivre toujours : mes_preferences.',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['retenir', 'retenir_video', 'tout_effacer'] },
      texte: { type: 'string', description: 'Ce qu’il faut retenir, avec les mots de l’utilisateur (ou le résumé de la vidéo).' },
      titre: { type: 'string', description: 'Titre court du souvenir (facultatif).' },
      rubrique: { type: 'string', enum: ['profil', 'preferences', 'projets', 'discussions'], description: 'Facultatif (projets si absent).' },
      video: {
        type: 'object',
        description: 'Pour retenir_video, facultatif : themes, concepts, chiffres, entreprises, risques, conclusions, reperes (du texte).',
        properties: Object.fromEntries(Object.keys(VIDEO_FIELDS).map((key) => [key, { type: 'string' }])),
      },
    },
    required: ['action'],
  },
  targets: ['remember_jarvis', 'remember_video', 'clear_jarvis_memory'],
  resolve(args, has) {
    const text = str(args, 'texte', 'text', 'information', 'summary');
    const action = fold(str(args, 'action')) || (text ? 'retenir' : '');
    if (action === 'tout_effacer' || action === 'effacer' || action === 'tout_oublier') {
      return has('clear_jarvis_memory') ? { name: 'clear_jarvis_memory', arguments: {} } : absent('L’effacement de la mémoire');
    }
    if (action === 'retenir_video') {
      if (!has('remember_video')) return absent('La mémoire des vidéos');
      if (!text) return missing(MEMORY_KEEP_TOOL, '« texte » (le résumé de la vidéo)');
      const details = args.video && typeof args.video === 'object' && !Array.isArray(args.video) ? (args.video as Record<string, unknown>) : {};
      const extra: Record<string, string> = {};
      for (const [shown, real] of Object.entries(VIDEO_FIELDS)) {
        const value = listText(details[shown] ?? details[real] ?? args[shown]);
        if (value) extra[real] = value;
      }
      return { name: 'remember_video', arguments: { summary: text.slice(0, 4000), ...extra } };
    }
    if (action === 'retenir') {
      if (!has('remember_jarvis')) return absent('La mémoire');
      if (!text) return missing(MEMORY_KEEP_TOOL, '« texte » (ce qu’il faut retenir)');
      const title = str(args, 'titre', 'title');
      const section = SECTIONS[fold(str(args, 'rubrique', 'section'))];
      return {
        name: 'remember_jarvis',
        arguments: { text: text.slice(0, 8000), ...(title ? { title: title.slice(0, 120) } : {}), ...(section ? { section } : {}) },
      };
    }
    return missing(MEMORY_KEEP_TOOL, '« action » (retenir, retenir_video ou tout_effacer)');
  },
  reverse(name, args) {
    if (name === 'clear_jarvis_memory') return { action: 'tout_effacer' };
    if (name === 'remember_jarvis') {
      const text = str(args, 'text');
      if (!text) return null;
      const title = str(args, 'title');
      const section = SECTION_LABELS[str(args, 'section')];
      return { action: 'retenir', texte: text, ...(title ? { titre: title } : {}), ...(section ? { rubrique: section } : {}) };
    }
    if (name === 'remember_video') {
      const text = str(args, 'summary');
      if (!text) return null;
      const video: Record<string, string> = {};
      for (const [shown, real] of Object.entries(VIDEO_FIELDS)) {
        const value = listText(args[real]);
        if (value) video[shown] = value;
      }
      return { action: 'retenir_video', texte: text, ...(Object.keys(video).length ? { video } : {}) };
    }
    return null;
  },
};

function scopeOf(args: Record<string, unknown>): 'user' | 'assistant' {
  const who = fold(str(args, 'pour', 'scope'));
  return who === 'jarvis' || who === 'assistant' ? 'assistant' : 'user';
}

const preferences: ToolFacade = {
  name: PREFERENCES_TOOL,
  description:
    'Les préférences durables de l’utilisateur et la façon d’être de Jarvis : prénom, ton, tutoiement, habitudes, règles à suivre toujours. action=lire : les montre. action=regler : enregistre une préférence (cle, valeur). action=ajouter_regle : ajoute une règle (regle). action=oublier : supprime une préférence (cle). action=tout_effacer : les efface toutes. Tout changement est confirmé par l’utilisateur.',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['lire', 'regler', 'ajouter_regle', 'oublier', 'tout_effacer'] },
      cle: { type: 'string', description: 'Nom court de la préférence : prenom, ton, langue…' },
      valeur: { type: 'string', description: 'Sa valeur, pour regler.' },
      regle: { type: 'string', description: 'La règle à suivre toujours, pour ajouter_regle.' },
      pour: { type: 'string', enum: ['utilisateur', 'jarvis'], description: 'À qui elle s’applique (utilisateur si absent).' },
    },
    required: ['action'],
  },
  targets: [
    'get_jarvis_personalization',
    'set_jarvis_personalization',
    'add_jarvis_personalization_rule',
    'forget_jarvis_personalization',
    'reset_jarvis_personalization',
  ],
  resolve(args, has) {
    const key = str(args, 'cle', 'key');
    const value = str(args, 'valeur', 'value');
    const rule = str(args, 'regle', 'rule');
    const action = fold(str(args, 'action')) || (rule ? 'ajouter_regle' : key && value ? 'regler' : 'lire');
    const call = (name: string, real: Record<string, unknown>): FacadeResolution =>
      has(name) ? { name, arguments: real } : absent('Cette action sur les préférences');
    switch (action) {
      case 'lire':
        return call('get_jarvis_personalization', {});
      case 'regler':
        if (!key || !value) return missing(PREFERENCES_TOOL, '« cle » et « valeur »');
        return call('set_jarvis_personalization', { scope: scopeOf(args), key: key.slice(0, 80), value: value.slice(0, 1000) });
      case 'ajouter_regle':
        if (!rule) return missing(PREFERENCES_TOOL, '« regle »');
        return call('add_jarvis_personalization_rule', { rule: rule.slice(0, 1000) });
      case 'oublier':
        if (!key) return missing(PREFERENCES_TOOL, '« cle » (la préférence à oublier)');
        return call('forget_jarvis_personalization', { scope: scopeOf(args), key: key.slice(0, 80) });
      case 'tout_effacer':
        return call('reset_jarvis_personalization', {});
      default:
        return missing(PREFERENCES_TOOL, '« action » (lire, regler, ajouter_regle, oublier ou tout_effacer)');
    }
  },
  reverse(name, args) {
    const who = str(args, 'scope') === 'assistant' ? { pour: 'jarvis' } : {};
    switch (name) {
      case 'get_jarvis_personalization':
        return { action: 'lire' };
      case 'set_jarvis_personalization': {
        const key = str(args, 'key');
        const value = str(args, 'value');
        return key && value ? { action: 'regler', cle: key, valeur: value, ...who } : null;
      }
      case 'add_jarvis_personalization_rule': {
        const rule = str(args, 'rule');
        return rule ? { action: 'ajouter_regle', regle: rule } : null;
      }
      case 'forget_jarvis_personalization': {
        const key = str(args, 'key');
        return key ? { action: 'oublier', cle: key, ...who } : null;
      }
      case 'reset_jarvis_personalization':
        return { action: 'tout_effacer' };
      default:
        return null;
    }
  },
};

/* ------------------------------------------------------------------ */
/* Recherche : trois noms qui ne se ressemblent plus                    */
/* ------------------------------------------------------------------ */

const findFile: ToolFacade = {
  name: FIND_FILE_TOOL,
  description:
    'Trouve un fichier ou un dossier sur le disque d’après son NOM (un bout du nom suffit, « * » accepté) et rend son chemin. Ne lit pas le contenu : pour retrouver une phrase écrite DANS des documents, c’est documents_chercher.',
  parameters: {
    type: 'object',
    properties: {
      nom: { type: 'string', description: 'Nom ou bout de nom du fichier, par exemple « devis » ou « rapport*.pdf ».' },
      dossier: { type: 'string', description: 'Dossier de départ (le dossier personnel si absent).' },
      profondeur: { type: 'integer', minimum: 1, maximum: 24, description: 'Sous-dossiers explorés (8 si absent).' },
      maximum: { type: 'integer', minimum: 1, maximum: 500, description: 'Nombre de résultats (50 si absent).' },
    },
    required: ['nom'],
  },
  targets: ['search_files'],
  resolve(args) {
    const query = str(args, 'nom', 'query', 'fichier', 'recherche');
    if (!query) return missing(FIND_FILE_TOOL, '« nom » (le nom du fichier cherché)');
    const root = str(args, 'dossier', 'root');
    const depth = int(args, 1, 24, 'profondeur', 'maxDepth');
    const max = int(args, 1, 500, 'maximum', 'maxResults');
    return {
      name: 'search_files',
      arguments: {
        query: query.slice(0, 200),
        ...(root ? { root: root.slice(0, 500) } : {}),
        ...(depth ? { maxDepth: depth } : {}),
        ...(max ? { maxResults: max } : {}),
      },
    };
  },
  reverse(name, args) {
    const query = str(args, 'query');
    if (name !== 'search_files' || !query) return null;
    const root = str(args, 'root');
    const depth = int(args, 1, 24, 'maxDepth');
    const max = int(args, 1, 500, 'maxResults');
    return { nom: query, ...(root ? { dossier: root } : {}), ...(depth ? { profondeur: depth } : {}), ...(max ? { maximum: max } : {}) };
  },
};

const searchDocuments: ToolFacade = {
  name: SEARCH_DOCUMENTS_TOOL,
  description:
    'Cherche un passage DANS LE TEXTE des documents déjà préparés avec dossier_indexer, et rend les passages trouvés. Ne cherche pas un fichier par son nom (c’est fichiers_trouver) et ne voit pas un dossier qui n’a pas été préparé.',
  parameters: {
    type: 'object',
    properties: {
      question: { type: 'string', description: 'Ce qu’on cherche dans les documents, en quelques mots.' },
      limite: { type: 'integer', minimum: 1, maximum: 8, description: 'Nombre de passages (6 si absent).' },
    },
    required: ['question'],
  },
  targets: ['search_documents'],
  resolve(args) {
    const question = str(args, 'question', 'query', 'recherche', 'texte');
    if (question.length < 2) return missing(SEARCH_DOCUMENTS_TOOL, '« question » (ce qu’il faut chercher dans les documents)');
    const limit = int(args, 1, 8, 'limite', 'limit');
    return { name: 'search_documents', arguments: { query: question.slice(0, 500), ...(limit ? { limit } : {}) } };
  },
  reverse(name, args) {
    const question = str(args, 'query');
    if (name !== 'search_documents' || !question) return null;
    const limit = int(args, 1, 8, 'limit');
    return { question, ...(limit ? { limite: limit } : {}) };
  },
};

/** `index_folder` et `index_jarvis_folder` faisaient exactement la même chose : un seul outil. */
const indexFolder: ToolFacade = {
  name: INDEX_FOLDER_TOOL,
  description:
    'Prépare un dossier, seulement si l’utilisateur le demande (il confirme toujours) : lit ses documents pour que documents_chercher et memoire_chercher puissent ensuite chercher dedans. Ne cherche rien lui-même.',
  parameters: {
    type: 'object',
    properties: { dossier: { type: 'string', description: 'Chemin complet du dossier à préparer.' } },
    required: ['dossier'],
  },
  targets: ['index_folder', 'index_jarvis_folder'],
  resolve(args, has) {
    const path = str(args, 'dossier', 'path', 'chemin');
    if (!path) return missing(INDEX_FOLDER_TOOL, '« dossier » (le chemin complet du dossier)');
    // 24 décembre 2026 : « ouvre la calculatrice » → dossier_indexer(« …\\calculatrice.exe »).
    if (/\.(?:exe|lnk|msi|bat|cmd|com|ps1|url|dll)["']?$/iu.test(path)) {
      return { error: `« ${path} » est un programme, pas un dossier : ${INDEX_FOLDER_TOOL} n’ouvre rien. Rien n’a été fait. Pour ouvrir un programme, passe la demande à l’équipe pc.` };
    }
    return { name: has('index_folder') ? 'index_folder' : 'index_jarvis_folder', arguments: { path } };
  },
  reverse(name, args) {
    const path = str(args, 'path');
    return (name === 'index_folder' || name === 'index_jarvis_folder') && path ? { dossier: path } : null;
  },
};

/* ------------------------------------------------------------------ */
/* run_command : le dernier recours                                     */
/* ------------------------------------------------------------------ */

/** Outils réservés aux équipes du lot 3a (24 décembre 2026) qui prennent la place d'une commande. */
export const RENAME_TOOL = 'fichier_renommer';
export const ZIP_TOOL = 'zip_creer';
export const OPEN_FILE_TOOL = 'fichier_ouvrir';
export const POWER_TOOL = 'pc_alimentation';
export const CLIPBOARD_READ_TOOL = 'presse_papiers_lire';
export const CLIPBOARD_COPY_TOOL = 'presse_papiers_copier';

/** `move_file` sait aussi renommer : dit autrement quand l'équipe a l'outil fait pour ça. */
const moveFile: ToolFacade = {
  name: 'move_file',
  description:
    'Déplace un fichier ou un dossier vers un autre dossier (chemins complets). Pour changer seulement son nom, sans le déplacer : fichier_renommer.',
  targets: ['move_file'],
  needs: RENAME_TOOL,
  resolve: (args) => ({ name: 'move_file', arguments: { ...args } }),
  reverse: (name, args) => (name === 'move_file' ? { ...args } : null),
};

export interface DedicatedTool {
  /** L'outil dédié qui fait ce que la commande voulait faire. */
  tool: string;
  /** Ce que fait cet outil, en quelques mots (pour la phrase rendue au modèle). */
  what: string;
  /** Un outil plus précis, s'il est là (les outils réservés aux équipes ne le sont pas toujours). */
  better?: { tool: string; what: string };
}

/** Enchaînement, redirection, variable, joker : la commande fait plus qu'un outil dédié, on ne la juge pas. */
const NOT_SIMPLE = /[|&;<>`]|\$\(|[*?]|%[a-z_]+%|\$env:/i;
const WRAPPERS = /^(?:cmd(?:\.exe)?\s+\/[ck]\s+|(?:powershell|pwsh)(?:\.exe)?\s+(?:-(?:command|c|noprofile|nologo)\s+)*)/i;

function tokens(line: string): string[] {
  return (line.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((token) => token.replace(/^["']|["']$/g, ''));
}

/**
 * Une commande simple qu'un outil dédié sait faire (« tasklist », « start chrome », « del fichier »).
 * `null` dès que la commande fait autre chose ou davantage : dans le doute, elle garde `run_command`
 * (et sa carte de confirmation). Pur, testé phrase par phrase.
 */
export function dedicatedToolFor(command: string, args: readonly string[] = []): DedicatedTool | null {
  let line = [command, ...args].join(' ').trim();
  if (!line || line.length > 300) return null;
  line = line.replace(WRAPPERS, '').trim().replace(/^"(.*)"$/, '$1').trim();
  if (!line || NOT_SIMPLE.test(line)) return null;
  const [first = '', ...rest] = tokens(line);
  const program = first.toLowerCase().replace(/\.exe$/, '');
  const flags = rest.filter((token) => /^[-/][a-z]/i.test(token));
  const plain = rest.filter((token) => !/^[-/][a-z]/i.test(token));

  if (program === 'tasklist') return { tool: 'list_processes', what: 'lister les programmes en cours' };
  if ((program === 'get-process' || program === 'gps' || program === 'ps') && rest.length <= 1) {
    return { tool: 'list_processes', what: 'lister les programmes en cours' };
  }
  if (program === 'systeminfo' || program === 'get-computerinfo') return { tool: 'get_system_info', what: 'lire l’état du PC' };
  if (['start', 'start-process', 'saps', 'explorer'].includes(program) && rest.length === 1 && /^https?:\/\//i.test(rest[0]!)) {
    return { tool: OPEN_PAGE_TOOL, what: 'ouvrir une page dans le navigateur' };
  }
  if ((program === 'start' || program === 'start-process' || program === 'saps') && rest.length === 1 && !/[\\/]/.test(rest[0]!) && !/^https?:/i.test(rest[0]!)) {
    // « start rapport.pdf » : un document, pas une application.
    if (/\.[a-z0-9]{2,5}$/i.test(rest[0]!) && !isProgramName(rest[0]!)) return { tool: OPEN_FILE_TOOL, what: 'ouvrir un fichier dans son application' };
    return { tool: 'open_application', what: 'ouvrir une application' };
  }
  // « shutdown /s /t 0 » fermerait tout sans délai ni « annule » : l'outil a les deux.
  if (program === 'shutdown' && flags.some((flag) => /^[-/][srh]g?$/i.test(flag))) return { tool: POWER_TOOL, what: 'mettre en veille, redémarrer ou éteindre le PC' };
  if (program === 'stop-computer' || program === 'restart-computer') return { tool: POWER_TOOL, what: 'mettre en veille, redémarrer ou éteindre le PC' };
  if (program === 'get-clipboard' || program === 'gcb') return { tool: CLIPBOARD_READ_TOOL, what: 'lire le presse-papiers' };
  if (program === 'set-clipboard' || program === 'scb' || program === 'clip') return { tool: CLIPBOARD_COPY_TOOL, what: 'copier un texte dans le presse-papiers' };
  if (program === 'compress-archive') return { tool: ZIP_TOOL, what: 'compresser un fichier ou un dossier' };
  if (program === 'taskkill' && flags.some((flag) => /^\/im$/i.test(flag)) && plain.length === 1) {
    return { tool: 'close_application', what: 'fermer une application' };
  }
  if ((program === 'stop-process' || program === 'spps' || program === 'kill') && flags.some((flag) => /^-name$/i.test(flag)) && plain.length === 1) {
    return { tool: 'close_application', what: 'fermer une application' };
  }
  if ((program === 'type' || program === 'get-content' || program === 'gc' || program === 'cat') && rest.length === 1) {
    return { tool: 'read_file', what: 'lire un fichier' };
  }
  if ((program === 'mkdir' || program === 'md') && rest.length === 1) return { tool: 'create_folder', what: 'créer un dossier' };
  if (['del', 'erase', 'rd', 'rmdir', 'rm', 'remove-item', 'ri'].includes(program) && plain.length === 1) {
    return { tool: 'delete_file', what: 'supprimer un fichier ou un dossier (il part à la corbeille)' };
  }
  if (['move', 'mv', 'move-item', 'mi', 'ren', 'rename', 'rename-item', 'rni'].includes(program) && plain.length === 2 && flags.length === 0) {
    const renames = /^(?:ren|rename|rename-item|rni)$/.test(program);
    return {
      tool: 'move_file',
      what: 'déplacer ou renommer un fichier',
      ...(renames ? { better: { tool: RENAME_TOOL, what: 'renommer un fichier' } } : {}),
    };
  }
  if (['copy', 'cp', 'copy-item', 'cpi'].includes(program) && plain.length === 2 && flags.length === 0) {
    return { tool: 'copy_file', what: 'copier un fichier' };
  }
  if ((program === 'date' || program === 'time') && rest.length === 1 && /^\/t$/i.test(rest[0]!)) {
    return { tool: 'get_current_time', what: 'lire la date et l’heure' };
  }
  if (program === 'get-date' && rest.length === 0) return { tool: 'get_current_time', what: 'lire la date et l’heure' };
  if (['curl', 'wget', 'invoke-webrequest', 'iwr'].includes(program) && rest.length === 1 && /^https?:\/\//i.test(rest[0]!)) {
    return { tool: 'fetch_page', what: 'lire une page web' };
  }
  return null;
}

/** L'équipe (hors tête) qui a cet outil réel. */
function teamOfTool(tool: string): OrchestraTeam | null {
  return ORCHESTRA_TEAMS.find((team) => team !== 'tete' && teamHasTool(team, tool)) ?? null;
}

/** La phrase rendue au modèle quand `run_command` est refusé au profit d'un outil dédié. */
export function dedicatedToolNotice(found: DedicatedTool, team?: OrchestraTeam): string {
  const lead = `Pas de commande pour ça : ${found.what} se fait avec l’outil ${found.tool}. Rien n’a été lancé.`;
  if (!team || teamHasTool(team, found.tool)) return `${lead} Appelle ${found.tool}.`;
  const owner = teamOfTool(found.tool);
  return owner
    ? `${lead} Cet outil est celui de l’équipe ${TEAM_SPECS[owner].label} : appelle changer_de_famille avec famille="${owner}".`
    : `${lead} Appelle ${found.tool}.`;
}

function runCommandFacade(team?: OrchestraTeam): ToolFacade {
  return {
    name: RUN_COMMAND_TOOL,
    description:
      'DERNIER RECOURS : lance une commande Windows, toujours après confirmation de l’utilisateur. Seulement quand AUCUN autre outil ne fait la demande (git, npm, ollama, nvidia-smi…). Jamais pour ouvrir ou fermer une application, lister les programmes, lire l’état du PC ou l’heure, ni chercher, lire, déplacer, copier ou supprimer un fichier : il y a un outil pour chacun.',
    targets: [RUN_COMMAND_TOOL],
    resolve(args, has) {
      const command = str(args, 'command', 'commande');
      if (!command) return missing(RUN_COMMAND_TOOL, '« command » (la commande à lancer)');
      const list = Array.isArray(args.args) ? args.args.filter((item): item is string => typeof item === 'string') : [];
      const found = dedicatedToolFor(command, list);
      // L'outil dédié n'existe pas sur ce PC : la commande reste le seul moyen.
      if (found?.better && has(found.better.tool)) return { error: dedicatedToolNotice(found.better, team) };
      if (found && has(found.tool)) return { error: dedicatedToolNotice(found, team) };
      const real: Record<string, unknown> = { ...args, command };
      delete real.commande;
      return { name: RUN_COMMAND_TOOL, arguments: real };
    },
    reverse(name, args) {
      return name === RUN_COMMAND_TOOL ? { ...args } : null;
    },
  };
}

/* ------------------------------------------------------------------ */
/* La liste, la vue et les noms                                         */
/* ------------------------------------------------------------------ */

/** Les outils regroupés vus par une équipe (`team` : pour dire à quelle équipe passer la main). */
export function teamFacades(team?: OrchestraTeam): ToolFacade[] {
  return [runCommandFacade(team), memorySearch, memoryKeep, preferences, findFile, searchDocuments, indexFolder, moveFile];
}

export const TEAM_FACADES: readonly ToolFacade[] = teamFacades();

/** Le gestionnaire d'outils tel qu'une équipe le voit. Le gestionnaire d'origine n'est pas modifié. */
export function teamToolView(base: ToolManager, team?: OrchestraTeam, options: TeamToolViewOptions = {}): TeamToolView {
  return new TeamToolView(base, teamFacades(team), team && team !== 'logiciels' ? { ...options, withoutSoftware: true } : options);
}

/**
 * Les noms d'outils vus par les équipes, à partir des noms réels enregistrés : un outil regroupé
 * existe dès qu'un de ses outils réels est là. Des noms déjà traduits restent tels quels.
 */
export function teamViewToolNames(names: readonly string[]): string[] {
  const present = new Set(names);
  const active = TEAM_FACADES.filter((facade) => facade.targets.some((target) => present.has(target)));
  const hidden = new Set(active.flatMap((facade) => [...facade.targets]));
  return [...new Set([...names.filter((name) => !hidden.has(name)), ...active.map((facade) => facade.name)])];
}

/** L'appel d'outil regroupé qui fait la même chose qu'un appel réel (`null` : l'outil n'est pas regroupé). */
export function teamViewCall(name: string, args: Record<string, unknown>): { name: string; arguments: Record<string, unknown> } | null {
  for (const facade of TEAM_FACADES) {
    if (!facade.targets.includes(name)) continue;
    const viewed = facade.reverse?.(name, args);
    if (viewed) return { name: facade.name, arguments: viewed };
  }
  return null;
}

/**
 * Consigne de l'équipe Mémoire (à la place du fragment du chat, qui cite les anciens noms).
 * Ajoutée par la session pour cette équipe seulement.
 */
export const TEAM_MEMORY_PROMPT =
  `Pour retrouver une information personnelle, un projet passé, une décision ou un document déjà préparé, utilise ${MEMORY_SEARCH_TOOL} : ` +
  'ne réponds qu’avec les passages qu’il renvoie, et n’affirme jamais qu’une information vient de la mémoire si tu ne l’as pas retrouvée. ' +
  `Pour retenir un fait sur demande (« retiens que… »), utilise ${MEMORY_KEEP_TOOL} ; pour un prénom, un ton, une habitude ou une règle à suivre toujours, ${PREFERENCES_TOOL}. ` +
  'Toute cette mémoire reste sur ce PC ; tu n’as pas accès à un nuage ni à ChatGPT.';
