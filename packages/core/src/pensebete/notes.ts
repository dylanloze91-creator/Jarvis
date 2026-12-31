/**
 * Bases du quotidien — le carnet de notes : de vrais fichiers texte dans le dossier « Notes de
 * Jarvis ». Ici, seulement ce qui se calcule sans disque : le nom d'un fichier (toujours fabriqué
 * par Jarvis, jamais un chemin venu de la phrase), la ligne écrite, la recherche, les phrases.
 * Rien à voir avec la mémoire sur l'utilisateur (`knowledge/`, `personalization/`), qui ne change pas.
 */
import { plainOf } from './phrase.js';
import { enumerate, keywords, matchScore, nameKey, type PenseBeteReply } from './taches.js';

/** Dossier des notes, dans Documents. */
export const NOTES_FOLDER_NAME = 'Notes de Jarvis';
/** Sous-dossier où va une note « supprimée » : rien n'est effacé pour de bon. */
export const NOTES_TRASH_NAME = 'Corbeille';
/** La note où vont les « note que… » dits sans nom de note. */
export const QUICK_NOTE_NAME = 'Notes rapides';
export const NOTE_EXTENSION = '.txt';
export const MAX_NOTE_NAME = 60;
/** Une entrée dictée ou tapée. */
export const MAX_NOTE_TEXT = 2000;
/** Taille d'une note lue ou envoyée à un écran. */
export const MAX_NOTE_BYTES = 200_000;
export const MAX_NOTES = 500;

const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** Titre propre d'une note : sans caractère interdit dans un nom de fichier Windows, sans chemin. */
export function tidyNoteName(raw: string): string {
  let name = raw
    .normalize('NFC')
    // Lettres, chiffres, espace, tiret, apostrophe : le reste (barres, deux-points, points…) devient une espace.
    .replace(/[^\p{L}\p{N} \-_'’]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:de|des|du|pour|sur)\s+|d['’]\s*)/iu, '')
    .replace(/^(?:(?:le|la|les|mon|ma|mes)\s+|l['’]\s*)/iu, '')
    .slice(0, MAX_NOTE_NAME)
    .trim()
    .replace(/^[-_'’ ]+|[-_'’ ]+$/g, '');
  if (RESERVED.test(name)) name = `note ${name}`;
  return name;
}

/** Nom du fichier d'une note. `null` : le titre est vide une fois nettoyé. */
export function noteFileName(title: string): string | null {
  const name = tidyNoteName(title);
  return name ? `${name}${NOTE_EXTENSION}` : null;
}

/** Titre d'une note d'après son fichier. `null` : ce n'est pas une note (autre extension, sous-dossier). */
export function noteTitleOf(fileName: string): string | null {
  if (!fileName.toLowerCase().endsWith(NOTE_EXTENSION)) return null;
  if (/[\\/]/.test(fileName)) return null;
  const title = fileName.slice(0, -NOTE_EXTENSION.length);
  return title && tidyNoteName(title) === title.normalize('NFC') ? title.normalize('NFC') : null;
}

/** La note que `name` désigne parmi les titres existants. */
export function findNote(titles: readonly string[], name: string): string | null {
  const key = nameKey(name.replace(/^(?:(?:la|ma|une|cette) )?note /iu, ''));
  if (!key) return null;
  return (
    titles.find((title) => nameKey(title) === key) ??
    titles.find((title) => key.length >= 3 && (nameKey(title).startsWith(key) || key.startsWith(nameKey(title)))) ??
    titles.find((title) => matchScore(name, title) >= 0.75) ??
    null
  );
}

function two(value: number): string {
  return String(value).padStart(2, '0');
}

/** Une entrée de note : « 23/12/2026 14:05 — texte ». Une ligne, sans retour à la ligne dedans. */
export function noteEntry(text: string, now: Date): string {
  const body = text.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_TEXT);
  return `${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()} ${two(now.getHours())}:${two(now.getMinutes())} — ${body}`;
}

const ENTRY = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}) — (.*)$/;

/** Le texte d'une entrée, sans sa date (pour la voix). */
export function entryText(line: string): string {
  const match = ENTRY.exec(line.trim());
  return (match ? match[6]! : line).trim();
}

/** Quand une entrée a été écrite. `null` : une ligne sans date (tapée à la main, ou d'un autre logiciel). */
export function noteLineAt(line: string): number | null {
  const match = ENTRY.exec(line.trim());
  if (!match) return null;
  const [day, month, year, hour, minute] = match.slice(1, 6).map(Number) as [number, number, number, number, number];
  const at = new Date(year, month - 1, day, hour, minute);
  return at.getDate() === day && at.getMonth() === month - 1 ? at.getTime() : null;
}

/** Les lignes utiles d'une note. */
export function noteLines(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export interface NoteHit {
  note: string;
  line: string;
  score: number;
}

/** Cherche dans les notes : les lignes qui contiennent les mots demandés, les meilleures d'abord. */
export function searchNotes(notes: ReadonlyArray<{ name: string; content: string }>, query: string, limit = 8): NoteHit[] {
  const wanted = keywords(query);
  const plainQuery = plainOf(query);
  if (wanted.length === 0 && !plainQuery) return [];
  const hits: NoteHit[] = [];
  for (const note of notes) {
    const titleScore = matchScore(query, note.name);
    for (const line of noteLines(note.content)) {
      const text = entryText(line);
      let score = matchScore(query, text);
      if (score === 0 && plainQuery.length >= 3 && plainOf(text).includes(plainQuery)) score = 0.8;
      // Une note dont le titre correspond : toutes ses lignes comptent un peu.
      if (score === 0 && titleScore >= 0.75) score = 0.5;
      if (score > 0) hits.push({ note: note.name, line: text, score: score + (titleScore >= 0.75 ? 0.2 : 0) });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

function quote(text: string): string {
  return `« ${text} »`;
}

/** Combien de lignes dites à la voix avant « la suite est à l'écran ». */
export const SPOKEN_NOTE_LINES = 4;

export function noteWrittenReply(note: string, text: string, created: boolean): PenseBeteReply {
  if (!text) return { ok: true, changed: true, text: `J'ai créé la note ${quote(note)}. Dis « ajoute à ma note ${note} … » pour la remplir.` };
  const where = note === QUICK_NOTE_NAME ? 'dans tes notes' : created ? `dans une nouvelle note ${quote(note)}` : `dans ta note ${quote(note)}`;
  return { ok: true, changed: true, text: `C'est noté ${where} : ${text}`, spoken: `C'est noté ${where}.` };
}

export function noteReadReply(note: string, content: string, last = false): PenseBeteReply {
  const lines = noteLines(content);
  if (lines.length === 0) return { ok: true, text: `La note ${quote(note)} est vide.` };
  const shown = last ? lines.slice(-SPOKEN_NOTE_LINES) : lines;
  const text = `Note ${quote(note)}${last && lines.length > shown.length ? ' (les dernières lignes)' : ''} :\n${shown.join('\n')}`;
  const said = shown.slice(-SPOKEN_NOTE_LINES).map(entryText);
  const more = lines.length > said.length ? ` Il y a ${lines.length} lignes en tout : la suite est à l'écran.` : '';
  const spoken = `Dans ta note ${quote(note)} : ${said.join(' ; ')}.${more}`;
  return { ok: true, text, spoken };
}

export function notesListReply(titles: readonly string[], quickLines: readonly string[]): PenseBeteReply {
  const named = titles.filter((title) => title !== QUICK_NOTE_NAME);
  if (named.length === 0 && quickLines.length === 0) {
    return { ok: true, text: "Tu n'as encore aucune note. Dis « note que… » et je l'écris." };
  }
  const parts: string[] = [];
  const spokenParts: string[] = [];
  if (quickLines.length > 0) {
    const last = quickLines.slice(-SPOKEN_NOTE_LINES);
    parts.push(`Tes dernières notes :\n${last.join('\n')}`);
    spokenParts.push(`Tes dernières notes : ${last.map(entryText).join(' ; ')}.`);
  }
  if (named.length > 0) {
    const names = named.slice(0, 12).map(quote);
    const line = named.length === 1 ? `Tu as aussi une note à part : ${names[0]!}.` : `Tu as ${named.length} notes à part : ${enumerate(names)}${named.length > 12 ? '…' : ''}.`;
    parts.push(quickLines.length > 0 ? line : line.replace('aussi ', ''));
    spokenParts.push(quickLines.length > 0 ? line : line.replace('aussi ', ''));
  }
  return { ok: true, text: parts.join('\n'), spoken: spokenParts.join(' ') };
}

export function notesSearchReply(query: string, hits: readonly NoteHit[]): PenseBeteReply {
  if (hits.length === 0) return { ok: true, text: `Je n'ai rien trouvé dans tes notes sur ${quote(query)}.` };
  const text = `Dans tes notes, sur ${quote(query)} :\n${hits.map((hit) => `- ${hit.line} (${hit.note})`).join('\n')}`;
  const said = hits.slice(0, 3).map((hit) => hit.line);
  const more = hits.length > said.length ? ` Il y a ${hits.length} passages : la suite est à l'écran.` : '';
  return { ok: true, text, spoken: `J'ai trouvé dans tes notes : ${said.join(' ; ')}.${more}` };
}
