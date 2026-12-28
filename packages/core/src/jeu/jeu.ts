/**
 * Un jeu tourne-t-il ? (carte 09f, 28 décembre 2026)
 *
 * Windows prévient à chaque changement de fenêtre au premier plan (`main/jeu/`), et rien d'autre ne tourne : pas
 * de liste des programmes relue en boucle. Un programme est un jeu s'il est dans la liste tenue par Windows (barre
 * de jeux), ou rangé dans un dossier de jeux connu. Dans le doute, ce n'en est pas un : Jarvis garde ses modèles.
 *
 * Tout ici est pur. Aucun nom de programme n'est gardé, ni écrit dans un journal.
 */
import type { ModelServerRole } from '../agent/gpuSplit.js';

/** Dossiers où ces boutiques rangent leurs jeux, et rien que leurs jeux. */
const GAME_FOLDERS = [/\\steamapps\\common\\/i, /\\xboxgames\\/i, /\\epic games\\(?!launcher\\|epic ?online ?services\\|ue_\d|directxredist)/i, /\\riot games\\(?!riot client\\)/i, /\\ubisoft game launcher\\games\\/i, /\\gog galaxy\\games\\/i];
/** Vendus avec les jeux, ce ne sont pas des jeux : rien à libérer pour eux. */
const NOT_GAMES = /\\(?:wallpaper_engine|steamvr|blender|obs studio|soundpad|krita|aseprite|godot[^\\]*|rpg maker[^\\]*|sharex|vtube studio|voicemod|fps monitor|lossless scaling|borderless[^\\]*|displayfusion|3dmark[^\\]*|directxtex[^\\]*)\\/i;
/** Lanceurs et outils posés à côté d'un jeu : une boutique ouverte n'est pas une partie. */
const LAUNCHERS = /\\(?:steam|steamwebhelper|epicgameslauncher|epicwebhelper|riotclient[^\\]*|leagueclient[^\\]*|battle\.net|ubisoftconnect|upc|eadesktop|ealauncher|galaxyclient|unins[^\\]*|crashreport[^\\]*|unitycrashhandler[^\\]*)\.exe$/i;

const clean = (path: string): string => path.trim().replace(/\//g, '\\').toLowerCase();

/** `known` : les chemins que Windows a reconnus comme des jeux. */
export function isGame(path: string, known: ReadonlySet<string>): boolean {
  const file = clean(path);
  if (!file.endsWith('.exe') || LAUNCHERS.test(file) || NOT_GAMES.test(file)) return false;
  return known.has(file) || GAME_FOLDERS.some((folder) => folder.test(file));
}

export type ForegroundLine = { kind: 'known'; path: string } | { kind: 'front'; pid: number; path: string } | { kind: 'gone'; pid: number };

/** Windows lui-même dit que c'est un jeu : même réduit pendant des heures, c'en est un. */
export function knownGame(path: string, known: ReadonlySet<string>): boolean {
  return known.has(clean(path)) && isGame(path, known);
}

/** Une ligne écrite par l'écoute : `J<tab>chemin` (un jeu connu de Windows) `F<tab>numéro<tab>chemin` (au premier plan) ou `X<tab>numéro` (fermé). */
export function readForegroundLine(line: string): ForegroundLine | null {
  const [kind, first = '', path = ''] = line.replace(/\r$/, '').split('\t');
  if (kind === 'J' && first) return { kind: 'known', path: clean(first) };
  const pid = Number(first);
  if (kind === 'X' && Number.isInteger(pid) && pid > 0) return { kind: 'gone', pid };
  return kind === 'F' && Number.isInteger(pid) && pid > 0 && path ? { kind: 'front', pid, path: clean(path) } : null;
}

/**
 * Ce modèle gênerait-il le jeu ? Le jeu prend la grande carte. Seul le modèle qui parle, quand il tient en entier
 * sur la petite, peut répondre pendant une partie.
 */
export function gameHolds(role: ModelServerRole, talkOnSmallCard: boolean): boolean {
  return !(role === 'parole' && talkOnSmallCard);
}

const flat = (text: string): string =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").replace(/[^\p{L}\d' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** « Réponds quand même » : l'utilisateur préfère sa réponse, jusqu'à la fin de cette partie. */
export function answersAnyway(text: string): boolean {
  return /^(?:jarvis )?(?:(?:non|si|oui|bah|allez) )?(?:(?:tu peux |peux tu )?(?:reponds?|repondre)(?: moi)?|fais le|vas y|utilise (?:tes|la|ta) (?:modeles?|carte(?: graphique)?)) quand meme(?: (?:stp|s'il te plait|merci))?$/u.test(flat(text));
}

export const GAME_HOLD_REPLY =
  'Un jeu tourne : je lui laisse la carte graphique, donc je ne me sers pas du modèle qu’il faut pour ça. Redemande-le-moi après ta partie, ou dis « réponds quand même ».';
export const GAME_WORK_REPLY = 'Un jeu tourne : je lui laisse la carte graphique. Relance ça après ta partie.';
