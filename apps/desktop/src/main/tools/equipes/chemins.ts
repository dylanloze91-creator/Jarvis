/**
 * Retrouver le fichier ou le dossier dont parle une équipe (24 décembre 2026, outils manquants,
 * lot 3a). Un petit modèle donne souvent un nom seul (« devis.pdf »), « Bureau/devis.pdf », ou un
 * chemin qu'il invente (« C:\Users\utilisateur\Documents\… »). Tout est relu sur le disque, tout de
 * suite et sans attendre (`…Sync`) : la carte de confirmation doit montrer le **vrai** chemin.
 */
import { existsSync, lstatSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { isBlockedFolder } from '../../knowledge.js';

export interface PersonalFolders {
  documents: string;
  desktop: string;
  downloads: string;
  pictures: string;
}

export interface PathsPort {
  /** Documents, Bureau, Téléchargements, Images. */
  folders(): PersonalFolders;
  /** Dossiers jamais touchés : les données de Jarvis (réglages, clés, discussions). */
  privateFolders(): readonly string[];
}

const LABELS: Record<keyof PersonalFolders, string> = {
  documents: 'Documents',
  desktop: 'Bureau',
  downloads: 'Téléchargements',
  pictures: 'Images',
};

const ALIASES: Record<string, keyof PersonalFolders> = {
  documents: 'documents',
  document: 'documents',
  'mes documents': 'documents',
  bureau: 'desktop',
  desktop: 'desktop',
  telechargements: 'downloads',
  telechargement: 'downloads',
  downloads: 'downloads',
  images: 'pictures',
  'mes images': 'pictures',
  photos: 'pictures',
  'mes photos': 'pictures',
  pictures: 'pictures',
};

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** « le Bureau », « mon dossier Documents » → la clé du dossier personnel. */
function aliasOf(text: string): keyof PersonalFolders | undefined {
  const plain = fold(text).replace(/^(?:(?:dans|sur|sous) )?(?:le |la |les |mon |ma |mes )?(?:dossier |repertoire )?(?:des |de |du )?/, '');
  return ALIASES[plain] ?? ALIASES[fold(text)];
}

function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b);
}

/** `path` est `folder` ou se trouve dedans. */
export function isUnder(path: string, folder: string): boolean {
  if (samePath(path, folder)) return true;
  const lower = (value: string): string => (process.platform === 'win32' ? resolve(value).toLowerCase() : resolve(value));
  const way = relative(lower(folder), lower(path));
  return way !== '' && !way.startsWith('..') && !isAbsolute(way);
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Le chemin réel, sans raccourci ni lien : un lien posé dans Documents ne mène pas dans Windows. */
function realOf(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** « Documents/Factures » plutôt qu'un long chemin : se dit à voix haute, et l'équipe peut le redonner tel quel à un outil. */
export function placeLabel(folder: string, port: PathsPort): string {
  const folders = port.folders();
  for (const key of Object.keys(LABELS) as (keyof PersonalFolders)[]) {
    if (!folders[key]) continue;
    if (samePath(folder, folders[key])) return LABELS[key];
    if (isUnder(folder, folders[key])) return `${LABELS[key]}/${relative(folders[key], folder).replace(/[\\/]+/g, '/')}`;
  }
  return folder;
}

/**
 * Pourquoi Jarvis ne touche pas à cet endroit ; `null` : permis. Windows et ses programmes, les
 * réglages des applications (`AppData`), les données de Jarvis, une racine de disque.
 */
export function forbiddenPlace(path: string, port: PathsPort): string | null {
  for (const candidate of new Set([resolve(path), realOf(resolve(path))])) {
    if (isBlockedFolder(candidate)) return 'c’est un dossier de Windows ou la racine d’un disque';
    if (port.privateFolders().some((folder) => folder && isUnder(candidate, folder))) return 'c’est le dossier des données de Jarvis';
    if (candidate.split(/[\\/]+/).some((part) => /^(?:appdata|\$recycle\.bin|system volume information)$/i.test(part)) && !isTemporary(candidate)) {
      return 'c’est un dossier de réglages des applications';
    }
  }
  return null;
}

/** `AppData\Local\Temp` : des fichiers de passage, pas des réglages. */
function isTemporary(path: string): boolean {
  return /[\\/]appdata[\\/]local[\\/]temp[\\/]/i.test(path);
}

/** Un dossier personnel lui-même (Documents, Bureau…) : on y range des choses, on ne le renomme pas. */
export function isPersonalFolder(path: string, port: PathsPort): boolean {
  return Object.values(port.folders()).some((folder) => folder && samePath(path, folder));
}

export type FolderFound = { ok: true; path: string } | { ok: false; reason: string };

/** Le dossier dit par l'utilisateur : « Bureau », « Documents/Factures », « Factures », un chemin complet, ou rien (Documents). */
export function findFolder(raw: string | undefined, port: PathsPort): FolderFound {
  const text = (raw ?? '').trim();
  const folders = port.folders();
  if (!text) return { ok: true, path: folders.documents };
  const alias = aliasOf(text);
  if (alias) return { ok: true, path: folders[alias] };
  if (isAbsolute(text) && !text.startsWith('/')) {
    const full = resolve(text);
    if (isDirectory(full)) return { ok: true, path: full };
    return byPersonalTail(full, port) ?? { ok: false, reason: `le dossier « ${text} » n’existe pas` };
  }
  if (process.platform !== 'win32' && isAbsolute(text)) {
    return isDirectory(text) ? { ok: true, path: resolve(text) } : { ok: false, reason: `le dossier « ${text} » n’existe pas` };
  }
  const parts = text.split(/[\\/]+/).filter(Boolean);
  if (parts.includes('..')) return { ok: false, reason: 'ce chemin remonte en dehors de son dossier' };
  const first = aliasOf(parts[0] ?? '');
  if (first) {
    const inside = join(folders[first], ...parts.slice(1));
    return isDirectory(inside) ? { ok: true, path: inside } : { ok: false, reason: `le dossier « ${parts.slice(1).join(' / ')} » n’existe pas dans ${LABELS[first]}` };
  }
  const wanted = parts.map(fold);
  const found = [folders.documents, folders.desktop, folders.downloads, folders.pictures]
    .filter(Boolean)
    .flatMap((root) => entriesOf(root).filter((entry) => entry.directory && fold(entry.name) === wanted[0]).map((entry) => join(root, entry.name, ...parts.slice(1))))
    .filter(isDirectory);
  if (found.length === 1) return { ok: true, path: found[0]! };
  if (found.length > 1) return { ok: false, reason: `il y a plusieurs dossiers « ${text} » : ${found.join(' ; ')}. Donne le chemin complet` };
  return { ok: false, reason: `je ne trouve pas le dossier « ${text} »` };
}

/** « C:\Users\utilisateur\Documents\Factures », inventé : seule la fin, à partir du dossier personnel, est à garder. */
function byPersonalTail(path: string, port: PathsPort): FolderFound | null {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  const folders = port.folders();
  for (let index = parts.length - 1; index >= 1; index -= 1) {
    const alias = aliasOf(parts[index]!);
    if (!alias) continue;
    const real = join(folders[alias], ...parts.slice(index + 1));
    return isDirectory(real) ? { ok: true, path: real } : null;
  }
  return null;
}

const MAX_ENTRIES = 3_000;

function entriesOf(folder: string): { name: string; directory: boolean }[] {
  try {
    return readdirSync(folder, { withFileTypes: true })
      .slice(0, MAX_ENTRIES)
      .filter((entry) => !entry.isSymbolicLink())
      .map((entry) => ({ name: entry.name, directory: entry.isDirectory() }));
  } catch {
    return [];
  }
}

export type PathFound =
  | { ok: true; path: string; directory: boolean; size: number }
  | { ok: false; reason: string; choices?: string[] };

/**
 * L'élément dont parle l'équipe. Un chemin complet qui existe est pris tel quel ; sinon le **nom
 * exact** est cherché dans Documents, le Bureau, Téléchargements et Images, et leurs sous-dossiers
 * directs. Un seul résultat, ou rien : dans le doute, la question est posée à l'utilisateur.
 */
export function findPath(raw: string, port: PathsPort): PathFound {
  const said = raw.trim().replace(/^["«\s]+|["»\s]+$/gu, '');
  // « devis.pdf dans Documents/Factures » : la forme des choix proposés quand il y en a plusieurs.
  const placed = /^([^\\/]+?) dans (?:le |la |les |mes |mon )?([^\\/].*)$/u.exec(said);
  const text = placed && !existsSync(said) ? `${placed[2]!.trim()}/${placed[1]!.trim()}` : said;
  if (!text) return { ok: false, reason: 'il manque le fichier' };
  if (text.includes('\0')) return { ok: false, reason: 'ce chemin est illisible' };
  if (isAbsolute(text) && existsSync(text)) return describe(resolve(text));
  const personal = aliasOf(text);
  if (personal) return describe(port.folders()[personal]);
  const parts = text.split(/[\\/]+/).filter(Boolean);
  const name = parts.at(-1) ?? '';
  // « Bureau/devis.pdf », « Documents\Factures\mai.pdf ».
  if (!isAbsolute(text) && parts.length > 1 && !parts.includes('..')) {
    const folder = findFolder(parts.slice(0, -1).join('/'), port);
    if (folder.ok && existsSync(join(folder.path, name))) return describe(join(folder.path, name));
  }
  const matches = searchByName(name, port);
  if (matches.length === 1) return describe(matches[0]!);
  if (matches.length > 1) {
    const choices = matches.slice(0, 3).map((path) => `${basename(path)} dans ${placeLabel(dirname(path), port)}`);
    return { ok: false, reason: `il y a plusieurs « ${name} » : ${choices.join(' ; ')}`, choices };
  }
  return { ok: false, reason: `je ne trouve pas « ${name || text} »` };
}

function describe(path: string): PathFound {
  try {
    const info = statSync(path);
    return { ok: true, path, directory: info.isDirectory(), size: info.isDirectory() ? 0 : info.size };
  } catch {
    return { ok: false, reason: `je n’arrive pas à lire « ${path} »` };
  }
}

/** Nom exact (sans tenir compte des accents ni des majuscules), avec ou sans son extension. */
function searchByName(name: string, port: PathsPort): string[] {
  const wanted = fold(name);
  if (!wanted) return [];
  const exact: string[] = [];
  const stem: string[] = [];
  const look = (folder: string, entry: { name: string; directory: boolean }): void => {
    const plain = fold(entry.name);
    if (plain === wanted) exact.push(join(folder, entry.name));
    else if (!entry.directory && plain.replace(/\.[a-z0-9]{1,8}$/u, '') === wanted) stem.push(join(folder, entry.name));
  };
  const roots = [...new Set(Object.values(port.folders()).filter(Boolean).map((folder) => resolve(folder)))];
  for (const root of roots) {
    const top = entriesOf(root);
    for (const entry of top) look(root, entry);
    for (const entry of top.filter((item) => item.directory).slice(0, 200)) {
      const folder = join(root, entry.name);
      for (const child of entriesOf(folder)) look(folder, child);
    }
  }
  return exact.length ? exact : stem;
}

/** Un lien ou une jonction : jamais suivi pour écrire, renommer ou envoyer. */
export function isLink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}
