/**
 * Bases du quotidien — les listes de choses à faire. Tout est pur : un carnet en entrée, un carnet
 * et une phrase en sortie. Rien n'est jamais retiré pour de bon : une tâche cochée ou supprimée
 * garde sa ligne (`doneAt`, `deletedAt`) et se reprend ; une liste supprimée aussi.
 */
import { z } from 'zod';
import { plainOf } from './phrase.js';

export const DEFAULT_LIST_ID = 'perso';
export const DEFAULT_LIST_NAME = 'Perso';
export const MAX_TASK_TEXT = 300;
export const MAX_LIST_NAME = 40;
export const MAX_LISTS = 30;
/** Tâches encore à faire dans une liste. */
export const MAX_OPEN_TASKS = 300;

const taskItemSchema = z.object({
  id: z.string().min(1).max(60),
  text: z.string().min(1).max(MAX_TASK_TEXT),
  createdAt: z.number(),
  doneAt: z.number().optional(),
  deletedAt: z.number().optional(),
});
const taskListSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().min(1).max(MAX_LIST_NAME),
  createdAt: z.number(),
  deletedAt: z.number().optional(),
  items: z.array(taskItemSchema),
});
export const taskBookSchema = z.object({ version: z.literal(1), lists: z.array(taskListSchema) });

export type TaskItem = z.infer<typeof taskItemSchema>;
export type TaskList = z.infer<typeof taskListSchema>;
export type TaskBook = z.infer<typeof taskBookSchema>;

/** Réponse d'une action : `text` pour l'écran, `spoken` (plus courte) pour la voix. */
export interface PenseBeteReply {
  ok: boolean;
  text: string;
  spoken?: string;
  /** Les données ont changé (à enregistrer, écrans à rafraîchir). */
  changed?: boolean;
}

export interface TaskOutcome {
  book: TaskBook;
  reply: PenseBeteReply;
}

export function emptyTaskBook(now: number): TaskBook {
  return { version: 1, lists: [{ id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME, createdAt: now, items: [] }] };
}

/** Un carnet lu sur le disque : la liste par défaut existe toujours. */
export function normalizeTaskBook(book: TaskBook, now: number): TaskBook {
  if (book.lists.some((list) => list.id === DEFAULT_LIST_ID && !list.deletedAt)) return book;
  const kept = book.lists.filter((list) => list.id !== DEFAULT_LIST_ID);
  const old = book.lists.find((list) => list.id === DEFAULT_LIST_ID);
  return {
    version: 1,
    lists: [{ id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME, createdAt: old?.createdAt ?? now, items: old?.items ?? [] }, ...kept],
  };
}

const NAME_LEAD = /^(?:(?:la|ma|une|cette) liste |liste )?(?:(?:de|des|du|d|pour|sur) )?(?:(?:le|la|l|les|mon|ma|mes) )?/;

/** Clé de comparaison d'un nom de liste ou de note : « Driver's Ink », « drivers ink » et « de Driver's Ink » sont la même. */
export function nameKey(name: string): string {
  return plainOf(name).replace(NAME_LEAD, '').replace(/ /g, '');
}

/** Nom propre d'une liste créée à la voix : sans « de », « la », espaces en trop ni ponctuation de fin. */
export function tidyName(name: string): string {
  const cleaned = name
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:de|des|du|pour|sur)\s+|d['’]\s*)/iu, '')
    .replace(/^(?:(?:le|la|les|mon|ma|mes)\s+|l['’]\s*)/iu, '')
    .replace(/[\s.,;:!?]+$/u, '')
    .slice(0, MAX_LIST_NAME)
    .trim();
  return cleaned;
}

const DEFAULT_KEYS = new Set(['perso', 'personnelle', 'personnel', 'principale', 'normale', 'pardefaut', 'defaut', 'moi', 'amoi', 'achosesafaire', 'chosesafaire', 'taches', 'todo']);

export function liveLists(book: TaskBook): TaskList[] {
  return book.lists.filter((list) => !list.deletedAt);
}

/** La liste nommée (ou la liste par défaut sans nom). `null` : elle n'existe pas. */
export function findList(book: TaskBook, name?: string | null): TaskList | null {
  const lists = liveLists(book);
  const fallback = lists.find((list) => list.id === DEFAULT_LIST_ID) ?? lists[0] ?? null;
  if (!name || !name.trim()) return fallback;
  const key = nameKey(name);
  if (!key || DEFAULT_KEYS.has(key)) return fallback;
  return (
    lists.find((list) => nameKey(list.name) === key) ??
    lists.find((list) => list.id === name) ??
    lists.find((list) => key.length >= 3 && (nameKey(list.name).startsWith(key) || key.startsWith(nameKey(list.name)))) ??
    null
  );
}

const SMALL = new Set([
  'le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'a', 'au', 'aux', 'et', 'ou', 'en', 'pour', 'sur', 'dans', 'par', 'avec',
  'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'ce', 'cette', 'ces', 'que', 'qu', 'qui', 'je', 'j', 'tu', 'il', 'on', 'me', 'm', 'te', 'se',
  'tache', 'taches', 'truc', 'chose', 'ai', 'est', 'c', 'ca',
]);

/** Les mots qui comptent d'un texte (forme simple, sans les petits mots). */
export function keywords(text: string): string[] {
  return plainOf(text)
    .split(' ')
    .filter((word) => word && !SMALL.has(word));
}

function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;
  // « insert » et « inserts », « rachète » et « racheter » : même début, au moins 4 lettres.
  return short.length >= 4 && long.startsWith(short.slice(0, Math.max(4, short.length - 2)));
}

/**
 * À quel point `query` désigne `text` : 0 (rien) à 1 (tous les mots de la demande y sont).
 * Les mots de la demande doivent presque tous être dans le texte.
 */
export function matchScore(query: string, text: string): number {
  const wanted = keywords(query);
  const have = keywords(text);
  if (wanted.length === 0 || have.length === 0) return plainOf(query) === plainOf(text) ? 1 : 0;
  const found = wanted.filter((word) => have.some((other) => sameWord(word, other))).length;
  const forward = found / wanted.length;
  // La demande dit plus de mots que la tâche (« j'ai acheté les inserts M3 hier ») : la tâche entière doit y être.
  const back = have.filter((word) => wanted.some((other) => sameWord(word, other))).length / have.length;
  return Math.max(forward >= 0.75 ? forward : 0, back === 1 && have.length >= 1 && found >= 1 ? 0.9 : 0);
}

export type TaskState = 'open' | 'done' | 'gone';

export function stateOf(item: TaskItem): TaskState {
  return item.deletedAt ? 'gone' : item.doneAt ? 'done' : 'open';
}

/** Les tâches d'une liste que `query` désigne, les meilleures d'abord. */
export function findTasks(list: TaskList, query: string, states: readonly TaskState[]): TaskItem[] {
  const byId = list.items.find((item) => item.id === query && states.includes(stateOf(item)));
  if (byId) return [byId];
  // Le texte exact l'emporte (« acheter du pain » quand « acheter du pain complet » existe aussi).
  const wanted = plainOf(query);
  const exact = list.items.filter((item) => states.includes(stateOf(item)) && plainOf(item.text) === wanted);
  if (exact.length > 0) return exact;
  const scored = list.items
    .filter((item) => states.includes(stateOf(item)))
    .map((item) => ({ item, score: matchScore(query, item.text) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.createdAt - a.item.createdAt);
  const best = scored[0]?.score ?? 0;
  return scored.filter((entry) => entry.score === best).map((entry) => entry.item);
}

function replaceList(book: TaskBook, list: TaskList): TaskBook {
  return { version: 1, lists: book.lists.map((other) => (other.id === list.id && !other.deletedAt ? list : other)) };
}

function quote(text: string): string {
  return `« ${text} »`;
}

function listLabel(list: TaskList): string {
  return list.id === DEFAULT_LIST_ID ? 'ta liste' : `la liste ${quote(list.name)}`;
}

/** « a, b et c ». */
export function enumerate(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]!}`;
}

function failure(book: TaskBook, text: string): TaskOutcome {
  return { book, reply: { ok: false, text } };
}

export function createList(book: TaskBook, rawName: string, now: number, makeId: () => string): TaskOutcome & { list?: TaskList } {
  const name = tidyName(rawName);
  if (!name) return failure(book, 'Il me faut un nom pour la liste.');
  const existing = findList(book, name);
  if (existing && nameKey(existing.name) === nameKey(name)) {
    return { book, list: existing, reply: { ok: true, text: `La liste ${quote(existing.name)} existe déjà.` } };
  }
  if (DEFAULT_KEYS.has(nameKey(name))) {
    const fallback = findList(book, null)!;
    return { book, list: fallback, reply: { ok: true, text: `C'est ta liste par défaut : elle existe déjà.` } };
  }
  if (liveLists(book).length >= MAX_LISTS) return failure(book, `Tu as déjà ${MAX_LISTS} listes : supprimes-en une d'abord.`);
  // Une liste supprimée du même nom revient avec ses tâches.
  const gone = book.lists.find((list) => list.deletedAt && nameKey(list.name) === nameKey(name));
  if (gone) {
    const back: TaskList = { id: gone.id, name: gone.name, createdAt: gone.createdAt, items: gone.items };
    return {
      book: { version: 1, lists: book.lists.map((list) => (list === gone ? back : list)) },
      list: back,
      reply: { ok: true, changed: true, text: `J'ai repris la liste ${quote(back.name)} que tu avais supprimée, avec ses tâches.` },
    };
  }
  const list: TaskList = { id: makeId(), name, createdAt: now, items: [] };
  return {
    book: { version: 1, lists: [...book.lists, list] },
    list,
    reply: { ok: true, changed: true, text: `J'ai créé la liste ${quote(name)}.` },
  };
}

/** Une tâche dictée : sans espace en trop, première lettre telle quelle, pas de point final. */
export function tidyTask(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[\s.;,]+$/u, '').slice(0, MAX_TASK_TEXT).trim();
}

export function addTasks(
  book: TaskBook,
  input: { texts: readonly string[]; list?: string | null },
  now: number,
  makeId: () => string,
): TaskOutcome {
  const texts = input.texts.map(tidyTask).filter(Boolean);
  if (texts.length === 0) return failure(book, "Je n'ai pas compris quoi ajouter.");
  let current = book;
  let list = findList(current, input.list);
  let created = false;
  if (!list) {
    const made = createList(current, input.list ?? '', now, makeId);
    if (!made.list) return failure(book, made.reply.text);
    current = made.book;
    list = made.list;
    created = true;
  }
  const open = list.items.filter((item) => stateOf(item) === 'open');
  const added: string[] = [];
  const already: string[] = [];
  const items = [...list.items];
  for (const text of texts) {
    const same = open.find((item) => plainOf(item.text) === plainOf(text));
    if (same) {
      already.push(same.text);
      continue;
    }
    if (open.length + added.length >= MAX_OPEN_TASKS) {
      return failure(book, `${listLabel(list)} a déjà ${MAX_OPEN_TASKS} choses à faire : coche ou supprime avant d'en ajouter.`);
    }
    items.push({ id: makeId(), text, createdAt: now });
    added.push(text);
  }
  if (added.length === 0) {
    return { book: current, reply: { ok: true, changed: created, text: `${quote(already[0]!)} est déjà sur ${listLabel(list)}.` } };
  }
  const next = replaceList(current, { ...list, items });
  const where = created ? `la nouvelle liste ${quote(list.name)}` : listLabel(list);
  const text = `C'est ajouté à ${where} : ${enumerate(added)}.`;
  return { book: next, reply: { ok: true, changed: true, text, spoken: `C'est noté sur ${where} : ${enumerate(added)}.` } };
}

type ItemChange = 'check' | 'uncheck' | 'delete';

/** Cocher, remettre ou supprimer une tâche désignée par quelques mots (ou son identifiant). */
export function changeTask(
  book: TaskBook,
  input: { change: ItemChange; query: string; list?: string | null },
  now: number,
): TaskOutcome {
  const named = input.list && input.list.trim() ? findList(book, input.list) : null;
  if (input.list && input.list.trim() && !named) return failure(book, `Je ne trouve pas la liste ${quote(tidyName(input.list))}.`);
  const from: TaskState[] = input.change === 'uncheck' ? ['done', 'gone'] : input.change === 'delete' ? ['open', 'done'] : ['open'];
  // Sans liste dite : toutes les listes, la liste par défaut d'abord.
  const lists = named ? [named] : liveLists(book);
  let hits: Array<{ list: TaskList; item: TaskItem }> = [];
  for (const list of lists) {
    hits = hits.concat(findTasks(list, input.query, from).map((item) => ({ list, item })));
  }
  if (hits.length > 1) {
    const best = Math.max(...hits.map((hit) => matchScore(input.query, hit.item.text)));
    const top = hits.filter((hit) => hit.item.id === input.query || matchScore(input.query, hit.item.text) === best);
    if (top.length >= 1) hits = top;
  }
  if (hits.length === 0) {
    const where = named ? ` dans ${listLabel(named)}` : '';
    return failure(
      book,
      input.change === 'uncheck'
        ? `Je ne trouve pas ${quote(input.query)} dans ce qui est coché ou supprimé${where}.`
        : `Je ne trouve pas ${quote(input.query)}${where || ' dans tes listes'}.`,
    );
  }
  if (hits.length > 1) {
    const names = hits.slice(0, 4).map((hit) => quote(hit.item.text));
    return failure(book, `J'en trouve plusieurs : ${enumerate(names)}. Laquelle ? Redis-le avec plus de mots.`);
  }
  const { list, item } = hits[0]!;
  let changed: TaskItem;
  let text: string;
  if (input.change === 'check') {
    changed = { ...item, doneAt: now };
    text = `C'est coché : ${item.text}.`;
  } else if (input.change === 'delete') {
    changed = { ...item, deletedAt: now };
    text = `J'ai retiré ${quote(item.text)} de ${listLabel(list)}. Dis « remets ${item.text} sur ma liste » pour la reprendre.`;
  } else {
    changed = { id: item.id, text: item.text, createdAt: item.createdAt };
    text = `J'ai remis ${quote(item.text)} sur ${listLabel(list)}.`;
  }
  const next = replaceList(book, { ...list, items: list.items.map((other) => (other.id === item.id ? changed : other)) });
  const left = next.lists.find((other) => other.id === list.id)!.items.filter((other) => stateOf(other) === 'open').length;
  const spoken =
    input.change === 'check'
      ? `C'est coché : ${item.text}. ${left === 0 ? 'Il ne reste rien sur cette liste.' : `Il en reste ${left}.`}`
      : input.change === 'delete'
        ? `J'ai retiré ${quote(item.text)} de ${listLabel(list)}.`
        : text;
  return { book: next, reply: { ok: true, changed: true, text, spoken } };
}

/** Question posée de vive voix avant de supprimer ou de vider une liste. */
export function listRemovalQuestion(book: TaskBook, name: string | null | undefined, clear: boolean): { question: string; list: TaskList } | { error: string } {
  const list = findList(book, name);
  if (!list) return { error: `Je ne trouve pas la liste ${quote(tidyName(name ?? ''))}.` };
  const open = list.items.filter((item) => stateOf(item) === 'open').length;
  const count = open === 0 ? 'elle est vide' : open === 1 ? 'il y reste une chose à faire' : `il y reste ${open} choses à faire`;
  if (clear || list.id === DEFAULT_LIST_ID) {
    if (open === 0) return { error: `${listLabel(list)[0]!.toUpperCase()}${listLabel(list).slice(1)} est déjà vide.` };
    return { list, question: `Tu veux vraiment vider ${listLabel(list)} ? ${count[0]!.toUpperCase()}${count.slice(1)}. Oui ou non ?` };
  }
  return { list, question: `Tu veux vraiment supprimer la liste ${quote(list.name)} ? ${count[0]!.toUpperCase()}${count.slice(1)}. Oui ou non ?` };
}

/** Supprimer une liste (elle reste reprenable) ou vider ses tâches à faire (elles restent reprenables). */
export function removeList(book: TaskBook, input: { name?: string | null; clear: boolean }, now: number): TaskOutcome {
  const list = findList(book, input.name);
  if (!list) return failure(book, `Je ne trouve pas la liste ${quote(tidyName(input.name ?? ''))}.`);
  if (input.clear || list.id === DEFAULT_LIST_ID) {
    const items = list.items.map((item) => (stateOf(item) === 'open' ? { ...item, deletedAt: now } : item));
    return {
      book: replaceList(book, { ...list, items }),
      reply: { ok: true, changed: true, text: `J'ai vidé ${listLabel(list)}. Rien n'est perdu : les tâches se reprennent dans la fenêtre de Jarvis.` , spoken: `J'ai vidé ${listLabel(list)}.` },
    };
  }
  return {
    book: { version: 1, lists: book.lists.map((other) => (other === list ? { ...list, deletedAt: now } : other)) },
    reply: {
      ok: true,
      changed: true,
      text: `J'ai supprimé la liste ${quote(list.name)}. Dis « restaure la liste ${list.name} » pour la reprendre.`,
      spoken: `J'ai supprimé la liste ${quote(list.name)}.`,
    },
  };
}

export function restoreList(book: TaskBook, name: string): TaskOutcome {
  const key = nameKey(name);
  const gone = [...book.lists].reverse().find((list) => list.deletedAt && nameKey(list.name) === key);
  if (!gone) {
    const live = findList(book, name);
    return live && nameKey(live.name) === key
      ? { book, reply: { ok: true, text: `La liste ${quote(live.name)} est déjà là.` } }
      : failure(book, `Je ne trouve pas de liste supprimée qui s'appelle ${quote(tidyName(name))}.`);
  }
  if (liveLists(book).some((list) => nameKey(list.name) === key)) return failure(book, `Une liste ${quote(gone.name)} existe déjà.`);
  const back: TaskList = { id: gone.id, name: gone.name, createdAt: gone.createdAt, items: gone.items };
  return {
    book: { version: 1, lists: book.lists.map((list) => (list === gone ? back : list)) },
    reply: { ok: true, changed: true, text: `J'ai repris la liste ${quote(back.name)}.` },
  };
}

/** Combien de tâches dites à la voix avant « la suite est à l'écran ». */
export const SPOKEN_TASKS = 6;

export function readTasks(book: TaskBook, name?: string | null): PenseBeteReply {
  const list = findList(book, name);
  if (!list) return { ok: false, text: `Je ne trouve pas la liste ${quote(tidyName(name ?? ''))}. ${readLists(book).text}` };
  const open = list.items.filter((item) => stateOf(item) === 'open');
  const others = liveLists(book)
    .filter((other) => other.id !== list.id)
    .map((other) => ({ name: other.name, open: other.items.filter((item) => stateOf(item) === 'open').length }))
    .filter((other) => other.open > 0);
  const also =
    !name && others.length > 0
      ? ` Tu as aussi ${enumerate(others.map((other) => `${other.open} dans ${quote(other.name)}`))}.`
      : '';
  const label = listLabel(list);
  if (open.length === 0) {
    const empty = `${label[0]!.toUpperCase()}${label.slice(1)} est vide.${also}`;
    return { ok: true, text: empty };
  }
  const head = open.length === 1 ? `Une chose à faire sur ${label}` : `${open.length} choses à faire sur ${label}`;
  const text = `${head} :\n${open.map((item) => `- ${item.text}`).join('\n')}${also ? `\n${also.trim()}` : ''}`;
  const said = open.slice(0, SPOKEN_TASKS).map((item) => item.text);
  const spoken =
    open.length > SPOKEN_TASKS
      ? `Tu as ${open.length} choses à faire sur ${label}. Les premières : ${enumerate(said)}. La suite est à l'écran.${also}`
      : `${open.length === 1 ? 'Tu as une chose à faire' : `Tu as ${open.length} choses à faire`} sur ${label} : ${enumerate(said)}.${also}`;
  return { ok: true, text, spoken };
}

export function readLists(book: TaskBook): PenseBeteReply {
  const lists = liveLists(book).map((list) => {
    const open = list.items.filter((item) => stateOf(item) === 'open').length;
    return `${list.name} (${open === 0 ? 'vide' : `${open} à faire`})`;
  });
  const text = lists.length === 1 ? `Tu as une liste : ${lists[0]!}.` : `Tu as ${lists.length} listes : ${enumerate(lists)}.`;
  return { ok: true, text };
}
