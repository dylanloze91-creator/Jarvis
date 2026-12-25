/**
 * Écraser un fichier sans qu'on l'ait demandé (24 décembre 2026, mission « outils manquants », lot
 * 2 bis). Pur, par règles, sans modèle.
 *
 * Mesuré avec `qwen3.5:4b`, 3 fois sur 3 : `move_file` refuse parce que le fichier existe déjà, et le
 * modèle rappelle aussitôt l'outil avec `overwrite: true`, sans le dire. La règle est donc dans le
 * code, pas dans la consigne du modèle : `overwrite: true` n'est suivi que si la phrase de
 * l'utilisateur le demande (« écrase », « remplace »), ou s'il a répondu « oui » à la question
 * « Un fichier notes.txt existe déjà dans Archives. Je le remplace ? ». Vaut quelle que soit la
 * politique de confirmation, même « jamais ».
 *
 * Appliquée par la vue d'équipe (`tools/teamView.ts`). Le chat sans chef d'orchestre ne connaît pas
 * la phrase : pour lui, écraser demande toujours une carte (`ToolDefinition.confirmAlways`).
 */
import { writableFileName } from '../files/fileRules.js';
import type { ToolQuestion } from '../tools/types.js';

/** Les outils qui savent écraser un fichier, tous avec le même paramètre `overwrite`. */
const OVERWRITES = /^(?:move_file|copy_file|fichier_ecrire)$/;

export function canOverwrite(tool: string): boolean {
  return OVERWRITES.test(tool);
}

/** Le fichier qu'un appel remplacerait : la destination, ou le nom que `fichier_ecrire` donnera (« courses » → « courses.txt »). */
export function overwriteTarget(tool: string, args: Record<string, unknown>): string {
  if (tool !== 'fichier_ecrire') return String(args.destination ?? '');
  const named = writableFileName(fileNameOf(String(args.nom ?? '')));
  return named.ok ? named.name : '';
}

/** Dernier morceau d'un chemin Windows ou POSIX. */
export function fileNameOf(path: string): string {
  return path.replace(/[\\/]+$/u, '').split(/[\\/]/u).at(-1) ?? path;
}

/** Dossier d'un chemin, dit par son nom (« Archives ») ; vide à la racine d'un disque. */
function folderNameOf(path: string): string {
  const parts = path.replace(/[\\/]+$/u, '').split(/[\\/]/u).filter(Boolean);
  const folder = parts.at(-2) ?? '';
  return /^[a-z]:$/iu.test(folder) ? '' : folder;
}

/** La question posée quand la destination est déjà prise. `folder` : l'élément déjà là est un dossier. */
export function overwriteQuestion(destination: string, folder = false): ToolQuestion {
  const name = fileNameOf(destination);
  const where = folderNameOf(destination);
  return {
    question: `Un ${folder ? 'dossier' : 'fichier'} ${name} existe déjà${where ? ` dans ${where}` : ' à cet endroit'}. Je le remplace ?`,
    yes: `oui, remplace « ${name} »`,
  };
}

const ASKS = /(?<!\p{L})(?:[ée]crase[rsz]?|[ée]crasant|remplace[rsz]?|rempla[çc]ant|par[- ]dessus|overwrite)(?!\p{L})/u;
/** « Sans écraser », « ne remplace pas », « n'écrase rien ». */
const FORBIDS =
  /(?<!\p{L})(?:sans (?:rien |l'|le |la |les )?(?:[ée]craser|remplacer)|ne (?:l'|le |la |les )?(?:[ée]crase|remplace)\p{L}*|n'[ée]crase\p{L}*|(?:[ée]crase|remplace)\p{L}*(?:-(?:le|la|les))? (?:pas|rien|surtout pas)|(?:pas|rien) (?:[ée]craser|remplacer))/u;
/** « (précision : oui, remplace « notes.txt ») » : l'accord ne vaut que pour ce fichier-là. */
const AGREED = /\(précision : oui, remplace « ([^»]+) »\)/gu;

function plain(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
}

/** La phrase de l'utilisateur permet-elle d'écraser `destination` ? */
export function allowsOverwrite(request: string | undefined, destination: string): boolean {
  if (!request) return false;
  const text = plain(request);
  const name = plain(fileNameOf(destination));
  for (const [, agreed] of text.matchAll(AGREED)) if (agreed!.trim() === name) return true;
  // Un dossier « remplacer » ou un fichier « écrase.txt » ne donne aucun accord : les noms sont retirés.
  const own = text
    .replace(AGREED, ' ')
    .replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' ')
    .replace(/\S*[\\/]\S*|\S+\.[a-z0-9]{1,5}(?![\p{L}\p{N}])/gu, ' ');
  return ASKS.test(own) && !FORBIDS.test(own);
}
