/**
 * Bases du quotidien — les actions possibles, les mêmes pour la voix (règles ou modèle), la fenêtre
 * du PC et la page du téléphone. Une action venue d'un écran est bornée par ce schéma avant d'être faite.
 */
import { z } from 'zod';
import { MAX_NOTE_NAME, MAX_NOTE_TEXT } from './notes.js';
import { MAX_REMINDER_TEXT, REMINDER_KINDS, type ReminderKind, type ReminderState } from './rappels.js';
import { MAX_LIST_NAME, MAX_TASK_TEXT } from './taches.js';

const listName = z.string().trim().max(MAX_LIST_NAME).optional();
const query = z.string().trim().min(1).max(MAX_TASK_TEXT);
const noteName = z.string().trim().min(1).max(MAX_NOTE_NAME);
const kind = z.enum(REMINDER_KINDS);
/** Un moment dit en français (« dans une heure », « demain 8 h ») : lu par `findWhen`. */
const when = z.string().trim().min(1).max(120);
const id = z.string().min(1).max(60);

export const pensebeteActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('task-add'), texts: z.array(z.string().trim().min(1).max(MAX_TASK_TEXT)).min(1).max(20), list: listName }),
  z.object({ type: z.literal('task-check'), query, list: listName }),
  z.object({ type: z.literal('task-uncheck'), query, list: listName }),
  z.object({ type: z.literal('task-delete'), query, list: listName }),
  z.object({ type: z.literal('tasks-read'), list: listName }),
  z.object({ type: z.literal('lists-read') }),
  z.object({ type: z.literal('list-create'), name: z.string().trim().min(1).max(MAX_LIST_NAME) }),
  /** `confirmed` : la question « tu veux vraiment… ? » a reçu un oui (voix), ou le bouton en deux temps (écrans). */
  z.object({ type: z.literal('list-delete'), name: listName, clear: z.boolean().optional(), confirmed: z.boolean().optional() }),
  z.object({ type: z.literal('list-restore'), name: z.string().trim().min(1).max(MAX_LIST_NAME) }),
  z.object({
    type: z.literal('reminder-create'),
    kind,
    when: when.optional(),
    dueAt: z.number().optional(),
    durationMs: z.number().positive().optional(),
    text: z.string().trim().max(MAX_REMINDER_TEXT).optional(),
    defaultedTime: z.boolean().optional(),
  }),
  z.object({ type: z.literal('reminders-read'), kind: kind.optional() }),
  z.object({ type: z.literal('reminder-cancel'), id: id.optional(), kind: kind.optional(), query: query.optional(), all: z.boolean().optional() }),
  z.object({
    type: z.literal('reminder-postpone'),
    id: id.optional(),
    kind: kind.optional(),
    query: query.optional(),
    when: when.optional(),
    byMs: z.number().positive().optional(),
    dueAt: z.number().optional(),
    durationMs: z.number().positive().optional(),
    /** Le dernier posé, pas le prochain à sonner (« non, 20 minutes » juste après). */
    latest: z.boolean().optional(),
    /** Une correction : l'heure dite remplace celle d'avant, elle ne s'y ajoute pas. */
    correct: z.boolean().optional(),
  }),
  z.object({ type: z.literal('reminder-ack'), id: id.optional() }),
  /** Sans `note` : les notes rapides. `text` vide avec `note` : crée la note. */
  z.object({ type: z.literal('note-write'), text: z.string().trim().max(MAX_NOTE_TEXT), note: noteName.optional() }),
  /** Sans `note` : les dernières notes rapides. */
  z.object({ type: z.literal('note-read'), note: noteName.optional() }),
  z.object({ type: z.literal('notes-list') }),
  z.object({ type: z.literal('notes-search'), query: z.string().trim().min(1).max(200) }),
  z.object({ type: z.literal('note-delete'), note: noteName }),
  z.object({ type: z.literal('note-restore'), note: noteName }),
]);

export type PenseBeteAction = z.infer<typeof pensebeteActionSchema>;
export type PenseBeteActionType = PenseBeteAction['type'];

/** Ce qu'un écran (fenêtre du PC, page du téléphone) reçoit pour afficher listes, rappels et notes. */
export interface PenseBeteSnapshot {
  lists: Array<{
    id: string;
    name: string;
    /** La liste par défaut : elle se vide, elle ne se supprime pas. */
    main: boolean;
    open: Array<{ id: string; text: string }>;
    /** Les dernières cochées ou supprimées, à reprendre d'un clic. */
    past: Array<{ id: string; text: string; state: 'done' | 'gone' }>;
  }>;
  reminders: Array<{
    id: string;
    kind: ReminderKind;
    text: string;
    dueAt: number;
    state: ReminderState;
    missed: boolean;
    /** Une ligne prête à lire : « appeler le garage, demain à 8 h ». */
    label: string;
  }>;
  notes: Array<{ name: string; updatedAt: number; size: number }>;
  /** Dossier des notes sur le PC (affiché dans la fenêtre seulement). */
  notesFolder: string;
  /** L'heure du PC, pour les comptes à rebours des écrans. */
  now: number;
}

/** Tâches cochées ou supprimées montrées par liste. */
export const SNAPSHOT_PAST_TASKS = 15;
/** Rappels finis ou annulés montrés (les plus récents). */
export const SNAPSHOT_PAST_REMINDERS = 15;
