/**
 * Règles pures des outils de fichiers (24 décembre 2026, outils manquants, lot 3a) : quel nom est
 * permis, quel fichier Jarvis peut écrire, ouvrir ou envoyer au téléphone. Aucun accès au disque ici.
 *
 * Deux listes différentes, exprès :
 * - **écrire** : une liste fermée de types de texte (`WRITABLE_TEXT_TYPES`) ; tout le reste est refusé ;
 * - **ouvrir** ou **renommer vers** : tout sauf un programme, un script ou un raccourci
 *   (`isProgramName`), parce que les documents ouvrables sont trop nombreux pour être listés.
 */

/** Ce que Jarvis sait écrire : du texte, jamais quelque chose qui s'exécute. */
export const WRITABLE_TEXT_TYPES: readonly string[] = ['txt', 'md', 'csv', 'tsv', 'json', 'log', 'yaml', 'yml', 'ini', 'srt', 'tex'];
export const WRITTEN_TEXT_MAX = 200_000;
export const FILE_NAME_MAX = 120;

/**
 * Programmes, scripts, raccourcis et fichiers qui changent Windows en s'ouvrant. Un raccourci
 * (`.lnk`, `.url`) peut lancer n'importe quoi, un disque (`.iso`) se monte tout seul, une macro
 * Office (`.docm`) reste derrière la question d'Office et n'est donc pas dans la liste.
 */
const PROGRAM_TYPES = new Set(
  (
    'exe com scr pif bat cmd ps1 ps1xml psm1 psd1 psc1 vb vbs vbe js jse mjs cjs ts ws wsf wsh wsc sct hta msi msp mst msu msix msixbundle ' +
    'appx appxbundle appinstaller application appref-ms gadget lnk url website webloc desktop reg inf ins isp job jar jnlp cpl dll ocx sys drv ' +
    'chm hlp scf shb shs library-ms search-ms searchconnector-ms settingcontent-ms diagcab theme themepack deskthemepack ' +
    'iso img vhd vhdx py pyw pyc pyz rb pl php sh bash zsh fish ahk au3 xll xlam wll ppa ppam ade adp mde msc'
  ).split(/\s+/),
);

/** Noms que Windows garde pour lui, avec ou sans extension. */
const RESERVED_NAME = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\..*)?$/iu;
// eslint-disable-next-line no-control-regex -- les caractères de contrôle sont justement refusés
const FORBIDDEN_CHARS = /[<>:"/\\|?*\u0000-\u001f\u007f]/u;
/** Caractères invisibles ou de sens d'écriture : un nom retourné peut montrer « .pdf » à la place de « .exe ». */
const INVISIBLE_CHARS = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u;

/** L'extension en minuscules, sans le point ; vide s'il n'y en a pas (« .env » n'en a pas). */
export function extensionOf(name: string): string {
  const base = name.trim().split(/[\\/]/).at(-1) ?? '';
  return /[^.]\.([^.\s]{1,24})$/u.exec(base)?.[1]?.toLowerCase() ?? '';
}

/**
 * Un programme, un script ou un raccourci : Jarvis ne l'écrit pas, ne l'ouvre pas, ne l'envoie pas.
 * Windows ignore les points et les espaces de la fin (« a.exe. » lance « a.exe ») : ils sont retirés.
 */
export function isProgramName(name: string): boolean {
  const base = (name.split(/[\\/]/).at(-1) ?? '').replace(/[.\s]+$/u, '');
  // Un flux NTFS (« notes.txt:virus.exe ») n'est jamais un document.
  return base.includes(':') || PROGRAM_TYPES.has(extensionOf(base));
}

/** Pourquoi ce nom de fichier est refusé, en une phrase ; `null` : il est bon. */
export function fileNameProblem(raw: string): string | null {
  const name = raw.trim();
  if (!name || name === '.' || name === '..') return 'il manque le nom du fichier';
  if (name.length > FILE_NAME_MAX) return `ce nom est trop long (${FILE_NAME_MAX} caractères au plus)`;
  if (/[\\/]/.test(name)) return 'un nom de fichier ne contient pas de barre oblique : donne le dossier à part';
  if (FORBIDDEN_CHARS.test(name)) return 'Windows refuse ces caractères dans un nom : < > : " | ? *';
  if (INVISIBLE_CHARS.test(name)) return 'ce nom contient des caractères invisibles';
  if (/[.\s]$/u.test(name)) return 'un nom de fichier ne finit ni par un point ni par un espace';
  if (RESERVED_NAME.test(name)) return `« ${name} » est un nom réservé par Windows`;
  return null;
}

export type NamedFile = { ok: true; name: string } | { ok: false; reason: string };

/** Le nom d'un fichier texte à écrire : « courses » devient « courses.txt », un script est refusé. */
export function writableFileName(raw: string): NamedFile {
  const problem = fileNameProblem(raw);
  if (problem) return { ok: false, reason: problem };
  const name = raw.trim();
  const extension = extensionOf(name);
  if (isProgramName(name)) return { ok: false, reason: `je n’écris jamais de programme ni de script (.${extension})` };
  if (WRITABLE_TEXT_TYPES.includes(extension)) return { ok: true, name };
  // « budget 24.12 » : ce qui suit le point n'est pas un type de fichier.
  if (!extension || /^\d+$/u.test(extension)) return { ok: true, name: `${name}.txt` };
  return { ok: false, reason: `je sais écrire du texte (${WRITABLE_TEXT_TYPES.slice(0, 4).map((type) => `.${type}`).join(', ')}…), pas un fichier .${extension}` };
}

/**
 * Le nouveau nom d'un fichier : l'extension d'avant est gardée si l'utilisateur ne la dit pas
 * (« renomme rapport.docx en bilan » → « bilan.docx »), et un document ne devient jamais un programme.
 */
export function renamedFileName(currentPath: string, raw: string, folder = false): NamedFile {
  const problem = fileNameProblem(raw);
  if (problem) return { ok: false, reason: problem };
  const name = raw.trim();
  if (folder) return { ok: true, name };
  const before = extensionOf(currentPath);
  const after = extensionOf(name);
  if (isProgramName(name) && after !== before) {
    return { ok: false, reason: `je ne transforme pas un fichier en programme ou en script (.${after})` };
  }
  if (before && after !== before && (!after || !/^[a-z][a-z0-9]{1,7}$/u.test(after) || /\s/u.test(name.slice(name.lastIndexOf('.'))))) {
    return { ok: true, name: `${name}.${before}` };
  }
  return { ok: true, name };
}

/** « 1,2 Mo », « 340 Ko » : la taille telle qu'on la dit. */
export function describeSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} octet${bytes > 1 ? 's' : ''}`;
  const units = ['Ko', 'Mo', 'Go'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = value < 10 ? value.toFixed(1).replace(/\.0$/, '').replace('.', ',') : String(Math.round(value));
  return `${text} ${units[unit]}`;
}

/** Dossiers qui ne contiennent que des clés ou des accès. */
const SECRET_FOLDERS = new Set(['.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker', '.gcloud', '.password-store']);
const SECRET_FILES =
  /^(?:\.env(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?|\.npmrc|\.netrc|_netrc|\.pgpass|\.git-credentials|credentials?(?:\.(?:json|csv|xml|ini|txt))?|secrets?\.(?:json|ya?ml|h|toml|ini|txt)|coffre\.bin|wallet\.dat|(?:google|spotify)-token\.\w+|phone(?:-push)?\.json|speakers\.json)$/iu;
const SECRET_TYPES = new Set(['pem', 'key', 'pfx', 'p12', 'ppk', 'jks', 'keystore', 'kdbx', 'kdb', 'ovpn']);

/** Clés, mots de passe, jetons : jamais envoyés au téléphone ni mis dans un zip par Jarvis. */
export function isSecretPath(path: string): boolean {
  const parts = path.split(/[\\/]/u).filter(Boolean).map((part) => part.toLowerCase());
  const name = parts.at(-1) ?? '';
  return parts.some((part) => SECRET_FOLDERS.has(part)) || SECRET_FILES.test(name) || SECRET_TYPES.has(extensionOf(name));
}
