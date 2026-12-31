/**
 * Le point du retour (outils manquants, lot 6) : au premier message de la journée, Jarvis répond
 * d'abord, puis ajoute une ou deux phrases sur ce qui attend. Trois choses au plus, le reste en nombre ;
 * rien à dire, rien de dit. Et la réponse à « quoi de neuf ? ». Pur, sans modèle.
 */
import type { ReminderKind } from '../pensebete/rappels.js';
import { sayMoment } from '../pensebete/temps.js';
import { BAVARD_SILENCE_MS, dayKey, endOfDay, type InitiativeLevel, type InitiativeState, type News } from './etat.js';
import { newsSentence } from './nouvelles.js';
import { greets } from './phrases.js';

const DAY = 86_400_000;
/** Une tâche plus vieille « traîne ». */
export const STALE_DAYS = 3;
/** « Trois choses au plus » : au-delà, une phrase de vive voix ne se retient plus. */
const THINGS = 3;

export interface OpenTask {
  id: string;
  text: string;
  createdAt: number;
}
export interface ComingReminder {
  kind: ReminderKind;
  /** Vide : un minuteur ou un réveil sans nom. */
  text: string;
  dueAt: number;
}
export interface DayFacts {
  tasks: readonly OpenTask[];
  reminders: readonly ComingReminder[];
  /** Ce qui attend sa réponse, une phrase chacun (« Un plan attend ta réponse : « … ». »). */
  waiting: readonly string[];
  /** Une phrase de plus, à la fin : les ratés corrigés (carte 11b). */
  also?: string;
}

/** Est-ce le moment de faire le point ? Une seule fois par jour, sauf en bavard après un long silence. */
export function returnDue(state: InitiativeState, at: { now: Date; level: InitiativeLevel; text: string }): boolean {
  const today = dayKey(at.now);
  if (at.level === 'discret') return state.returnDay !== today && greets(at.text);
  if (state.returnDay !== today) return true;
  return at.level === 'bavard' && state.heardAt !== null && at.now.getTime() - state.heardAt >= BAVARD_SILENCE_MS;
}

const PRESSED = /\b(?:vite|urgent|urgence|urgemment|tout de suite|immediatement|depeche(?: toi)?|au secours|a l aide|alerte|au feu|incendie|fuite)\b/u;
/** Équipes dont la réponse parle déjà des tâches, ou dont l'ordre est un geste (« mets la musique »). */
const NOT_AFTER = new Set(['quotidien', 'musique']);

export interface AnsweredTurn {
  /** Ce qu'il a dit, et ce que Jarvis a répondu. */
  text: string;
  reply: string;
  team: string | null;
  /** Un outil a agi (musique, lumières, minuteur…). */
  acted: boolean;
  speaker: boolean;
  /** Jarvis vient de poser une question : rien ne passe devant sa réponse. */
  asks: boolean;
}

/** La demande laisse-t-elle la place au point ? Sinon, il attend le message suivant. */
export function returnFits(turn: AnsweredTurn, plain: string): boolean {
  if (turn.asks || !turn.reply.trim() || /\?\s*$/.test(turn.reply)) return false;
  if (PRESSED.test(plain)) return false;
  if (turn.team && NOT_AFTER.has(turn.team)) return false;
  // À une enceinte, un ordre se fait et se tait.
  return !(turn.speaker && turn.acted);
}

const quote = (text: string): string => `« ${text.length > 80 ? `${text.slice(0, 77).trimEnd()}…` : text} »`;

function reminderThing(reminder: ComingReminder, now: Date): string {
  const at = sayMoment(new Date(reminder.dueAt), now);
  if (reminder.text) return `${quote(reminder.text)} ${at}`;
  return `${reminder.kind === 'reveil' ? 'un réveil' : reminder.kind === 'minuteur' ? 'un minuteur' : 'un rappel'} ${at}`;
}

/** Jours pleins depuis que la tâche est notée. */
const ageInDays = (task: OpenTask, now: Date): number => Math.floor((now.getTime() - task.createdAt) / DAY);

/** La tâche qui traîne à citer aujourd'hui : une seule par jour, jamais celle d'hier. */
export function staleTask(tasks: readonly OpenTask[], state: Pick<InitiativeState, 'stale'>, now: Date): OpenTask | null {
  const today = dayKey(now);
  if (state.stale.some((one) => one.day === today)) return null;
  const yesterday = dayKey(now, 1);
  const lastDay = new Map(state.stale.map((one) => [one.id, one.day]));
  const old = tasks.filter((task) => ageInDays(task, now) >= STALE_DAYS && lastDay.get(task.id) !== yesterday);
  // Celle qui a été citée il y a le plus longtemps (ou jamais), puis la plus ancienne.
  old.sort((a, b) => (lastDay.get(a.id) ?? '').localeCompare(lastDay.get(b.id) ?? '') || a.createdAt - b.createdAt);
  return old[0] ?? null;
}

const upcoming = (facts: DayFacts, now: Date): ComingReminder[] => {
  const end = endOfDay(now).getTime();
  return facts.reminders.filter((one) => one.dueAt > now.getTime() && one.dueAt < end).sort((a, b) => a.dueAt - b.dueAt);
};

const list = (things: readonly string[]): string => (things.length < 2 ? (things[0] ?? '') : `${things.slice(0, -1).join(', ')} et ${things.at(-1)}`);

interface Point {
  sentences: string[];
  /** Ce qui n'a pas été cité, en nombre. */
  left: string;
  stale: OpenTask | null;
  news: News[];
}

function point(facts: DayFacts, news: readonly News[], state: Pick<InitiativeState, 'stale'>, now: Date, things: number): Point {
  let room = things;
  const take = <T,>(from: readonly T[]): T[] => {
    const taken = from.slice(0, Math.max(0, room));
    room -= taken.length;
    return taken;
  };
  const waiting = take(facts.waiting);
  const told = take(news);
  const soon = upcoming(facts, now);
  const reminders = take(soon);
  const stale = take([staleTask(facts.tasks, state, now)].filter((task) => task !== null))[0] ?? null;
  // Une vieille tâche ne se cite que par la règle d'au-dessus : sinon elle reviendrait tous les jours.
  const fresh = facts.tasks.filter((task) => ageInDays(task, now) < STALE_DAYS).sort((a, b) => b.createdAt - a.createdAt);
  const tasks = take(fresh);
  const sentences = [
    ...waiting,
    ...told.map((one) => newsSentence(one, now)),
    ...(reminders.length ? [`Aujourd’hui, je te rappelle ${list(reminders.map((one) => reminderThing(one, now)))}.`] : []),
    ...(tasks.length ? [`Sur ta liste : ${list(tasks.map((task) => quote(task.text)))}.`] : []),
    ...(stale ? [`${quote(stale.text)} attend sur ta liste depuis ${ageInDays(stale, now)} jours.`] : []),
  ];
  if (facts.also) sentences.push(facts.also);
  const leftTasks = facts.tasks.length - tasks.length - (stale ? 1 : 0);
  const leftReminders = soon.length - reminders.length;
  const leftOther = facts.waiting.length - waiting.length + news.length - told.length;
  const left = [
    ...(leftTasks > 0 ? [leftTasks === 1 ? 'une autre chose à faire' : `${leftTasks} autres choses à faire`] : []),
    ...(leftReminders > 0 ? [leftReminders === 1 ? 'un autre rappel' : `${leftReminders} autres rappels`] : []),
    ...(leftOther > 0 ? [leftOther === 1 ? 'une autre nouvelle' : `${leftOther} autres nouvelles`] : []),
  ];
  return { sentences, left: left.length ? `Et ${list(left)}.` : '', stale, news: told };
}

/** Un premier mot qui n'est pas un nom : il perd sa majuscule après « Au fait : ». */
const PLAIN_START = /^(?:Aujourd|Sur|Une? |L’|J’|Je |Ça |Le |La )/u;

export interface ReturnLine {
  text: string;
  /** Nouvelles dites avec le point : elles ne le seront plus autrement. */
  news: News[];
  stale: string | null;
}

/** Ce qui s'ajoute après la réponse. `null` : rien à dire, donc rien de dit. */
export function returnLine(facts: DayFacts, news: readonly News[], state: Pick<InitiativeState, 'stale'>, now: Date): ReturnLine | null {
  const made = point(facts, news, state, now, THINGS);
  // Seulement un nombre (« 4 autres choses à faire ») : ça ne vaut pas d'interrompre.
  if (!made.sentences.length) return null;
  const text = [...made.sentences, ...(made.left ? [made.left] : [])].join(' ');
  return { text: `Au fait : ${text.replace(PLAIN_START, (word) => word.toLowerCase())}`, news: made.news, stale: made.stale?.id ?? null };
}

/** « Quoi de neuf ? » : la même chose, demandée ; rien à dire se dit. */
export function whatsNew(facts: DayFacts, news: readonly News[], state: Pick<InitiativeState, 'stale'>, now: Date): ReturnLine {
  const made = point(facts, news, state, now, THINGS);
  const left = made.sentences.length ? made.left : facts.tasks.length ? `Rien de neuf. Tu as ${facts.tasks.length === 1 ? 'une chose' : `${facts.tasks.length} choses`} à faire sur ta liste.` : '';
  const text = [...made.sentences, ...(left ? [left] : [])].join(' ');
  return { text: text || 'Rien de neuf : aucune nouvelle, aucun rappel aujourd’hui et rien à faire sur tes listes.', news: made.news, stale: made.stale?.id ?? null };
}

/** Le jour est noté même quand il n'y avait rien à dire : Jarvis ne cherche pas toute la journée. */
export function markReturn(state: InitiativeState, now: Date, line: ReturnLine | null): InitiativeState {
  const day = dayKey(now);
  return {
    ...state,
    returnDay: day,
    ...(line?.stale ? { stale: [...state.stale.filter((one) => one.id !== line.stale), { id: line.stale, day }] } : {}),
  };
}
