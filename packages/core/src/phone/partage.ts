/**
 * Recevoir sur le téléphone ce que Jarvis fabrique (image générée, aperçu ou fichier d'une pièce
 * 3D, capture d'écran). Pur : pas de disque ici. Le PC ne donne jamais un chemin au téléphone :
 * dans tout texte qui part vers lui, un chemin d'un des dossiers de la liste fermée est remplacé
 * par le nom du fichier, et le fichier, s'il existe et que son type est permis, part à côté sous
 * un identifiant opaque (`PhoneSharedFile`). C'est le PC qui décide (`ShareLookup`) : cette
 * lecture de texte ne fait que repérer les chemins.
 */

export type PhoneShareKind = 'image' | 'fichier';

export interface PhoneShareType {
  mime: string;
  kind: PhoneShareKind;
}

/** Liste fermée des types qu'un téléphone peut recevoir. Rien d'exécutable, jamais de HTML. */
export const PHONE_SHARE_TYPES: Readonly<Record<string, PhoneShareType>> = {
  png: { mime: 'image/png', kind: 'image' },
  jpg: { mime: 'image/jpeg', kind: 'image' },
  jpeg: { mime: 'image/jpeg', kind: 'image' },
  webp: { mime: 'image/webp', kind: 'image' },
  stl: { mime: 'model/stl', kind: 'fichier' },
  '3mf': { mime: 'model/3mf', kind: 'fichier' },
  step: { mime: 'model/step', kind: 'fichier' },
  stp: { mime: 'model/step', kind: 'fichier' },
  glb: { mime: 'model/gltf-binary', kind: 'fichier' },
  gcode: { mime: 'text/plain; charset=utf-8', kind: 'fichier' },
  txt: { mime: 'text/plain; charset=utf-8', kind: 'fichier' },
};

/**
 * Types qu'on peut **envoyer** au téléphone sur demande (« envoie devis.pdf sur mon téléphone »,
 * 24 décembre 2026) : les précédents, plus les documents, les sons et les vidéos. Toujours une liste
 * fermée : ni programme, ni page web (HTML, SVG), ni archive (on ne voit pas ce qu'il y a dedans).
 */
export const PHONE_SEND_TYPES: Readonly<Record<string, PhoneShareType>> = {
  ...PHONE_SHARE_TYPES,
  pdf: { mime: 'application/pdf', kind: 'fichier' },
  csv: { mime: 'text/csv; charset=utf-8', kind: 'fichier' },
  md: { mime: 'text/plain; charset=utf-8', kind: 'fichier' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'fichier' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'fichier' },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'fichier' },
  odt: { mime: 'application/vnd.oasis.opendocument.text', kind: 'fichier' },
  ods: { mime: 'application/vnd.oasis.opendocument.spreadsheet', kind: 'fichier' },
  odp: { mime: 'application/vnd.oasis.opendocument.presentation', kind: 'fichier' },
  gif: { mime: 'image/gif', kind: 'image' },
  heic: { mime: 'image/heic', kind: 'fichier' },
  mp3: { mime: 'audio/mpeg', kind: 'fichier' },
  m4a: { mime: 'audio/mp4', kind: 'fichier' },
  wav: { mime: 'audio/wav', kind: 'fichier' },
  mp4: { mime: 'video/mp4', kind: 'fichier' },
};

/** Taille la plus grande envoyée au téléphone. */
export const PHONE_SHARE_MAX_BYTES = 40 * 1024 * 1024;
/** Durée de vie d'un lien (en mémoire du PC : il tombe aussi quand Jarvis redémarre). */
export const PHONE_SHARE_TTL_MS = 24 * 3600_000;
/** Fichiers joints au plus à un tour, et gardés au plus par téléphone. */
export const PHONE_SHARE_MAX_PER_TURN = 12;
export const PHONE_SHARE_MAX_PER_DEVICE = 60;
/** Dit à la place d'un fichier dont le lien n'existe plus. */
export const PHONE_SHARE_EXPIRED = 'à revoir sur le PC';

/** Ce que le téléphone reçoit d'un fichier : jamais son chemin. */
export interface PhoneSharedFile {
  /** Identifiant opaque, propre à ce téléphone. */
  id: string;
  /** Nom du fichier, sans dossier. */
  nom: string;
  genre: PhoneShareKind;
  /** Taille en octets. */
  taille: number;
}

/** Type permis d'après l'extension du nom, sinon `null`. */
export function phoneShareType(name: string): PhoneShareType | null {
  return typeOf(name, PHONE_SHARE_TYPES);
}

/** Le même, pour un fichier choisi par l'utilisateur et envoyé sur son téléphone. */
export function phoneSendType(name: string): PhoneShareType | null {
  return typeOf(name, PHONE_SEND_TYPES);
}

function typeOf(name: string, types: Readonly<Record<string, PhoneShareType>>): PhoneShareType | null {
  const extension = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim())?.[1]?.toLowerCase();
  return extension ? (types[extension] ?? null) : null;
}

/** Le PC répond pour un chemin repéré : le fichier à joindre, ou `null` (absent, refusé, hors liste). */
export type ShareLookup = (path: string) => PhoneSharedFile | null;

/** Un fichier que l'utilisateur a envoyé lui-même depuis le PC (`telephone_envoyer`). */
export interface PhoneSentFile extends PhoneSharedFile {
  /** Heure de l'envoi. */
  quand: number;
}

export interface ScrubOptions {
  /** Dossiers de la liste fermée, tels que le PC les connaît. */
  roots: readonly string[];
  lookup: ShareLookup;
  /** Relecture d'une discussion : un fichier qui n'est plus offert est dit « à revoir sur le PC ». */
  expiredNote?: boolean;
}

export interface ScrubResult {
  text: string;
  files: PhoneSharedFile[];
}

/** Un chemin Windows ne dépasse pas cette longueur dans nos dossiers. */
const MAX_PATH_LENGTH = 300;
/** Au-delà, ce qui est retenu en attendant la suite du texte part quand même. */
const MAX_HELD = 600;
const NAME_CHAR = /[\wÀ-ÿ-]/;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanRoots(roots: readonly string[]): string[] {
  return [...new Set(roots.map((root) => root.trim().replace(/[\\/]+$/, '')).filter((root) => root.length >= 4))].sort((a, b) => b.length - a.length);
}

/** Les dossiers de la liste, écrits avec `\` ou `/`, en majuscules ou non. */
function rootPattern(roots: readonly string[]): RegExp | null {
  const parts = roots.map((root) => root.split(/[\\/]+/).map(escapeRegExp).join('[\\\\/]+'));
  return parts.length ? new RegExp(`(?:${parts.join('|')})(?![\\wÀ-ÿ-])`, 'gi') : null;
}

function extensionPattern(): RegExp {
  return new RegExp(`\\.(?:${Object.keys(PHONE_SHARE_TYPES).join('|')})(?![A-Za-z0-9])`, 'gi');
}

function normalizePath(path: string): string {
  return path.replace(/[\\/]+/g, '\\');
}

function lastSegment(path: string): string {
  return path.replace(/[\\/]+$/, '').split(/[\\/]+/).pop() ?? '';
}

/** Ce qui remplace un chemin dont le fichier n'est pas joint : son nom, jamais ses dossiers. */
function describeUnshared(token: string, expiredNote: boolean): string {
  const name = lastSegment(token);
  if (!name) return 'un dossier du PC';
  if (/\.[A-Za-z0-9]{1,8}$/.test(name)) return expiredNote && phoneShareType(name) ? `${name} (${PHONE_SHARE_EXPIRED})` : name;
  return `le dossier « ${name} » du PC`;
}

/** Longueur du bout de texte final qui pourrait être le début d'un dossier de la liste. */
function partialRootLength(tail: string, roots: readonly string[]): number {
  const lowered = roots.map((root) => normalizePath(root).toLowerCase());
  const longest = Math.min(tail.length, Math.max(0, ...lowered.map((root) => root.length)));
  for (let size = longest; size >= 1; size -= 1) {
    const before = tail.charAt(tail.length - size - 1);
    if (before && NAME_CHAR.test(before)) continue;
    const suffix = normalizePath(tail.slice(-size)).toLowerCase();
    if (lowered.some((root) => root.startsWith(suffix))) return size;
  }
  return 0;
}

interface Scan extends ScrubResult {
  /** Fin du texte gardée en attendant la suite (un chemin peut-être coupé en deux). */
  rest: string;
}

function scan(text: string, options: ScrubOptions, roots: readonly string[], final: boolean): Scan {
  const pattern = rootPattern(roots);
  if (!pattern) return { text, files: [], rest: '' };
  const files = new Map<string, PhoneSharedFile>();
  let out = '';
  let position = 0;
  for (;;) {
    pattern.lastIndex = position;
    const match = pattern.exec(text);
    if (!match) break;
    const start = match.index;
    out += text.slice(position, start);
    const lineEnd = text.indexOf('\n', start);
    const limit = Math.min(lineEnd >= 0 ? lineEnd : text.length, start + MAX_PATH_LENGTH);
    const segment = text.slice(start, limit);
    const definitive = final || lineEnd >= 0 || text.length - start >= MAX_PATH_LENGTH;
    // Fichier : le plus court chemin finissant par une extension permise et que le PC accepte.
    const extensions = extensionPattern();
    extensions.lastIndex = match[0].length;
    let found: { end: number; file: PhoneSharedFile } | null = null;
    let wait = false;
    for (let hit = extensions.exec(segment); hit; hit = extensions.exec(segment)) {
      const end = hit.index + hit[0].length;
      const candidate = segment.slice(0, end);
      if (/["<>|*?\r]/.test(candidate)) break;
      if (!definitive && end === segment.length) {
        // Le nom continue peut-être dans le morceau suivant.
        wait = true;
        break;
      }
      const file = options.lookup(normalizePath(candidate));
      if (file) {
        found = { end, file };
        break;
      }
    }
    if (found) {
      out += found.file.nom;
      files.set(found.file.id, found.file);
      position = start + found.end;
      continue;
    }
    if (wait || !definitive) return { text: out, files: [...files.values()], rest: text.slice(start) };
    // Pas de fichier à joindre : le chemin s'arrête au premier blanc, et seul son nom reste.
    const stop = segment.slice(match[0].length).search(/[\s"'«»<>|*?]/);
    const raw = stop >= 0 ? segment.slice(0, match[0].length + stop) : segment;
    const token = raw.length > match[0].length ? raw.replace(/[.,;:!)\]]+$/, '') : raw;
    out += describeUnshared(token, options.expiredNote === true);
    position = start + Math.max(token.length, match[0].length);
  }
  const tail = text.slice(position);
  if (final) return { text: out + tail, files: [...files.values()], rest: '' };
  const held = partialRootLength(tail, roots);
  return { text: out + tail.slice(0, tail.length - held), files: [...files.values()], rest: tail.slice(tail.length - held) };
}

/** Retire d'un texte entier les chemins des dossiers de la liste, et rend les fichiers à joindre. */
export function scrubSharedPaths(text: string, options: ScrubOptions): ScrubResult {
  const { text: cleaned, files } = scan(text, options, cleanRoots(options.roots), true);
  return { text: cleaned, files };
}

/**
 * Le même travail sur une réponse qui arrive par morceaux : un chemin coupé entre deux morceaux
 * est retenu jusqu'à ce qu'il soit entier (ou que la ligne finisse), jamais envoyé à moitié.
 */
export class SharedPathStream {
  private pending = '';
  private readonly roots: string[];

  constructor(private readonly options: ScrubOptions) {
    this.roots = cleanRoots(options.roots);
  }

  push(chunk: string): ScrubResult {
    const first = scan(this.pending + chunk, this.options, this.roots, false);
    this.pending = first.rest;
    if (this.pending.length <= MAX_HELD) return { text: first.text, files: first.files };
    const forced = this.flush();
    return { text: first.text + forced.text, files: [...first.files, ...forced.files] };
  }

  /** Fin de la réponse (ou autre chose à montrer avant la suite) : ce qui était retenu part. */
  flush(): ScrubResult {
    const last = scan(this.pending, this.options, this.roots, true);
    this.pending = '';
    return { text: last.text, files: last.files };
  }
}

/** Taille lisible : « 340 Ko », « 2,4 Mo ». */
export function describeShareSize(bytes: number): string {
  if (bytes < 1024) return `${Math.max(0, Math.round(bytes))} octets`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}
