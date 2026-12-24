/**
 * Bases du quotidien — les outils proposés au modèle (filet pour les phrases floues que les règles
 * ne prennent pas), et la même action écrite comme un appel d'outil (pour que l'historique d'une
 * demande faite par règles ressemble à celui d'une demande faite par le modèle).
 *
 * Tous sont `safe` : rien n'est supprimé pour de bon, tout se reprend.
 */
import { z } from 'zod';
import type { PenseBeteAction } from './actions.js';
import { MAX_NOTE_NAME, MAX_NOTE_TEXT } from './notes.js';
import { MAX_REMINDER_TEXT } from './rappels.js';
import { MAX_LIST_NAME, MAX_TASK_TEXT } from './taches.js';

const liste = z.string().max(MAX_LIST_NAME).optional().describe('Nom de la liste (« rover », « courses »). Rien = la liste principale.');
const tache = z.string().min(1).max(MAX_TASK_TEXT);
const type = z.enum(['rappel', 'minuteur', 'reveil']);

export interface PenseBeteToolSpec<Shape extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  description: string;
  schema: z.ZodObject<Shape>;
  /** La phrase de la bulle d'outil. */
  summarize(input: z.infer<z.ZodObject<Shape>>): string;
  toAction(input: z.infer<z.ZodObject<Shape>>): PenseBeteAction;
}

function spec<Shape extends z.ZodRawShape>(value: PenseBeteToolSpec<Shape>): PenseBeteToolSpec<Shape> {
  return value;
}

export const PENSEBETE_TOOL_SPECS = [
  spec({
    name: 'taches_ajouter',
    description:
      'Ajoute une ou plusieurs choses à faire à une liste de l’utilisateur (« il faudrait que je pense à… », « ajoute… à ma liste »). La liste nommée est créée si elle n’existe pas.',
    schema: z.object({
      taches: z.array(tache).min(1).max(20).describe('Les choses à faire, une par élément, avec les mots de l’utilisateur.'),
      liste,
    }),
    summarize: ({ taches, liste: name }) => `Ajouter à ${name ? `la liste « ${name} »` : 'la liste'} : ${taches.join(', ')}.`,
    toAction: ({ taches, liste: name }) => ({ type: 'task-add', texts: taches, ...(name?.trim() ? { list: name.trim() } : {}) }),
  }),
  spec({
    name: 'taches_lire',
    description: 'Lit les choses à faire d’une liste (« qu’est-ce que j’ai à faire ? »). Avec toutes=true : le nom des listes.',
    schema: z.object({ liste, toutes: z.boolean().optional().describe('true pour dire quelles listes existent.') }),
    summarize: ({ liste: name, toutes }) => (toutes ? 'Lire les listes.' : `Lire ${name ? `la liste « ${name} »` : 'la liste de choses à faire'}.`),
    toAction: ({ liste: name, toutes }) => (toutes ? { type: 'lists-read' } : { type: 'tasks-read', ...(name?.trim() ? { list: name.trim() } : {}) }),
  }),
  spec({
    name: 'taches_cocher',
    description: 'Coche une chose faite (« j’ai acheté les inserts », « coche… »). Elle reste reprenable.',
    schema: z.object({ tache: tache.describe('Quelques mots de la tâche.'), liste }),
    summarize: ({ tache: text }) => `Cocher « ${text} ».`,
    toAction: ({ tache: text, liste: name }) => ({ type: 'task-check', query: text, ...(name?.trim() ? { list: name.trim() } : {}) }),
  }),
  spec({
    name: 'taches_supprimer',
    description: 'Retire une chose à faire d’une liste (elle reste reprenable). Pour supprimer une liste entière, l’utilisateur dit « supprime la liste … ».',
    schema: z.object({ tache: tache.describe('Quelques mots de la tâche.'), liste }),
    summarize: ({ tache: text }) => `Retirer « ${text} » de la liste.`,
    toAction: ({ tache: text, liste: name }) => ({ type: 'task-delete', query: text, ...(name?.trim() ? { list: name.trim() } : {}) }),
  }),
  spec({
    name: 'taches_reprendre',
    description: 'Remet sur la liste une chose cochée ou retirée par erreur.',
    schema: z.object({ tache: tache.describe('Quelques mots de la tâche.'), liste }),
    summarize: ({ tache: text }) => `Remettre « ${text} » sur la liste.`,
    toAction: ({ tache: text, liste: name }) => ({ type: 'task-uncheck', query: text, ...(name?.trim() ? { list: name.trim() } : {}) }),
  }),
  spec({
    name: 'rappels_creer',
    description:
      'Crée un rappel (« rappelle-moi… », « fais-moi penser à… »), un minuteur (« minuteur 10 minutes ») ou un réveil (« réveille-moi à 7 h »). Il sonne et parle sur le PC et les enceintes.',
    schema: z.object({
      type: type.describe('rappel, minuteur ou reveil.'),
      quand: z.string().min(1).max(120).describe('Le moment, avec les mots de l’utilisateur : « dans une heure », « demain à 8 h », « 10 minutes », « lundi matin ».'),
      texte: z.string().max(MAX_REMINDER_TEXT).optional().describe('Ce qu’il faut rappeler (« appeler le garage »). Vide pour un minuteur ou un réveil simple.'),
    }),
    summarize: ({ type: kind, quand, texte }) => `Créer un ${kind === 'reveil' ? 'réveil' : kind} ${quand}${texte ? ` : ${texte}` : ''}.`,
    toAction: ({ type: kind, quand, texte }) => ({ type: 'reminder-create', kind, when: quand, ...(texte?.trim() ? { text: texte.trim() } : {}) }),
  }),
  spec({
    name: 'rappels_lire',
    description: 'Dit les rappels, minuteurs et réveils en attente (« j’ai des rappels ? », « il reste combien au minuteur ? »).',
    schema: z.object({ type: type.optional().describe('Seulement ce type. Rien = tous.') }),
    summarize: () => 'Lire les rappels, minuteurs et réveils.',
    toAction: ({ type: kind }) => ({ type: 'reminders-read', ...(kind ? { kind } : {}) }),
  }),
  spec({
    name: 'rappels_annuler',
    description: 'Annule un rappel, un minuteur ou un réveil, ou arrête celui qui sonne.',
    schema: z.object({
      type: type.optional(),
      texte: z.string().max(MAX_TASK_TEXT).optional().describe('Quelques mots du rappel visé (« garage »).'),
      tous: z.boolean().optional().describe('true pour tous les annuler.'),
    }),
    summarize: ({ type: kind, texte }) => `Annuler ${kind === 'reveil' ? 'le réveil' : kind ? `le ${kind}` : 'le rappel'}${texte ? ` « ${texte} »` : ''}.`,
    toAction: ({ type: kind, texte, tous }) => ({ type: 'reminder-cancel', ...(kind ? { kind } : {}), ...(texte?.trim() ? { query: texte.trim() } : {}), ...(tous ? { all: true } : {}) }),
  }),
  spec({
    name: 'rappels_decaler',
    description: 'Décale un rappel, un minuteur ou un réveil (« encore dix minutes », « repousse le réveil à 8 h »).',
    schema: z.object({
      quand: z.string().min(1).max(120).describe('De combien (« 10 minutes ») ou à quel moment (« à 8 h », « demain matin »).'),
      type: type.optional(),
      texte: z.string().max(MAX_TASK_TEXT).optional().describe('Quelques mots du rappel visé.'),
    }),
    summarize: ({ quand }) => `Décaler : ${quand}.`,
    toAction: ({ quand, type: kind, texte }) => ({ type: 'reminder-postpone', when: quand, ...(kind ? { kind } : {}), ...(texte?.trim() ? { query: texte.trim() } : {}) }),
  }),
  spec({
    name: 'carnet_ecrire',
    description:
      'Écrit dans le carnet de notes de l’utilisateur, de vrais fichiers texte sur son PC (« note que… », « ajoute à ma note rover… »). À ne pas confondre avec la mémoire de Jarvis sur l’utilisateur (« retiens que… »).',
    schema: z.object({
      texte: z.string().min(1).max(MAX_NOTE_TEXT).describe('Ce qu’il faut noter, avec les mots de l’utilisateur.'),
      note: z.string().max(MAX_NOTE_NAME).optional().describe('Titre de la note (« rover »). Rien = les notes rapides.'),
    }),
    summarize: ({ note }) => `Écrire dans ${note ? `la note « ${note} »` : 'les notes'}.`,
    toAction: ({ texte, note }) => ({ type: 'note-write', text: texte, ...(note?.trim() ? { note: note.trim() } : {}) }),
  }),
  spec({
    name: 'carnet_lire',
    description: 'Relit une note du carnet (« relis ma note rover »), ou sans titre les dernières notes et la liste des notes.',
    schema: z.object({ note: z.string().max(MAX_NOTE_NAME).optional().describe('Titre de la note. Rien = les dernières notes.') }),
    summarize: ({ note }) => (note ? `Relire la note « ${note} ».` : 'Relire les notes.'),
    toAction: ({ note }) => (note?.trim() ? { type: 'note-read', note: note.trim() } : { type: 'notes-list' }),
  }),
  spec({
    name: 'carnet_chercher',
    description: 'Cherche un mot ou un sujet dans toutes les notes du carnet (« qu’est-ce que j’ai noté sur le filament ? »).',
    schema: z.object({ recherche: z.string().min(1).max(200).describe('Les mots à chercher.') }),
    summarize: ({ recherche }) => `Chercher « ${recherche} » dans les notes.`,
    toAction: ({ recherche }) => ({ type: 'notes-search', query: recherche }),
  }),
] as const;

export const PENSEBETE_TOOL_NAMES: readonly string[] = PENSEBETE_TOOL_SPECS.map((tool) => tool.name);

const KIND_WORDS = { rappel: 'rappel', minuteur: 'minuteur', reveil: 'reveil' } as const;

/**
 * L'action écrite comme un appel d'outil : nom et arguments, pour l'historique et le journal d'audit.
 * Une action sans outil pour le modèle (supprimer une liste, corbeille des notes) garde un nom parlant.
 */
export function toolCallForAction(action: PenseBeteAction): { name: string; arguments: Record<string, unknown> } {
  const list = (name?: string): Record<string, unknown> => (name ? { liste: name } : {});
  switch (action.type) {
    case 'task-add':
      return { name: 'taches_ajouter', arguments: { taches: action.texts, ...list(action.list) } };
    case 'tasks-read':
      return { name: 'taches_lire', arguments: list(action.list) };
    case 'lists-read':
      return { name: 'taches_lire', arguments: { toutes: true } };
    case 'task-check':
      return { name: 'taches_cocher', arguments: { tache: action.query, ...list(action.list) } };
    case 'task-delete':
      return { name: 'taches_supprimer', arguments: { tache: action.query, ...list(action.list) } };
    case 'task-uncheck':
      return { name: 'taches_reprendre', arguments: { tache: action.query, ...list(action.list) } };
    case 'list-create':
      return { name: 'taches_creer_liste', arguments: { liste: action.name } };
    case 'list-delete':
      return { name: action.clear ? 'taches_vider_liste' : 'taches_supprimer_liste', arguments: list(action.name) };
    case 'list-restore':
      return { name: 'taches_reprendre_liste', arguments: { liste: action.name } };
    case 'reminder-create':
      return {
        name: 'rappels_creer',
        arguments: {
          type: KIND_WORDS[action.kind],
          quand: action.when ?? (action.dueAt !== undefined ? new Date(action.dueAt).toISOString() : ''),
          ...(action.text ? { texte: action.text } : {}),
        },
      };
    case 'reminders-read':
      return { name: 'rappels_lire', arguments: action.kind ? { type: action.kind } : {} };
    case 'reminder-cancel':
      return { name: 'rappels_annuler', arguments: { ...(action.kind ? { type: action.kind } : {}), ...(action.query ? { texte: action.query } : {}), ...(action.all ? { tous: true } : {}) } };
    case 'reminder-postpone':
      return {
        name: 'rappels_decaler',
        arguments: {
          quand: action.when ?? (action.byMs ? `${Math.round(action.byMs / 1000)} secondes` : action.dueAt !== undefined ? new Date(action.dueAt).toISOString() : ''),
          ...(action.kind ? { type: action.kind } : {}),
          ...(action.query ? { texte: action.query } : {}),
        },
      };
    case 'reminder-ack':
      return { name: 'rappels_arreter', arguments: {} };
    case 'note-write':
      return { name: 'carnet_ecrire', arguments: { texte: action.text, ...(action.note ? { note: action.note } : {}) } };
    case 'note-read':
      return { name: 'carnet_lire', arguments: action.note ? { note: action.note } : {} };
    case 'notes-list':
      return { name: 'carnet_lire', arguments: {} };
    case 'notes-search':
      return { name: 'carnet_chercher', arguments: { recherche: action.query } };
    case 'note-delete':
      return { name: 'carnet_supprimer', arguments: { note: action.note } };
    case 'note-restore':
      return { name: 'carnet_reprendre', arguments: { note: action.note } };
  }
}

/** Les questions que Jarvis pose avant d'agir : une enceinte garde le micro ouvert pour la réponse. */
export function isPenseBeteQuestion(text: string): boolean {
  const said = text.trim();
  return /^(?:Je t'écoute : qu'est-ce que je note|Qu'est-ce que j'ajoute à |Quand veux-tu que je te le rappelle|Et quand veux-tu que je te le rappelle|Te rappeler quoi, et quand|Un minuteur de combien de temps|Un réveil à quelle heure|Tu veux vraiment (?:supprimer|vider) )/.test(said);
}

/** La phrase de la bulle d'outil pour une action faite par règles. */
export function summaryForAction(action: PenseBeteAction): string {
  const call = toolCallForAction(action);
  const spec = PENSEBETE_TOOL_SPECS.find((tool) => tool.name === call.name);
  if (spec) {
    const parsed = spec.schema.safeParse(call.arguments);
    if (parsed.success) return (spec.summarize as (input: unknown) => string)(parsed.data);
  }
  switch (action.type) {
    case 'list-create':
      return `Créer la liste « ${action.name} ».`;
    case 'list-delete':
      return action.clear ? `Vider ${action.name ? `la liste « ${action.name} »` : 'la liste'}.` : `Supprimer ${action.name ? `la liste « ${action.name} »` : 'la liste'}.`;
    case 'list-restore':
      return `Reprendre la liste « ${action.name} ».`;
    case 'note-delete':
      return `Mettre la note « ${action.note} » à la corbeille des notes.`;
    case 'note-restore':
      return `Reprendre la note « ${action.note} ».`;
    case 'reminder-ack':
      return 'Arrêter ce qui sonne.';
    default:
      return 'Listes, rappels et notes.';
  }
}
