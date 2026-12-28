/**
 * « Regarde le bureau » (tâche 07b) : quelle webcam, et quelle question. Pur, sans modèle.
 *
 * Seules les webcams cochées dans les réglages existent ici : liste vide, la phrase suit son chemin.
 * « Le bureau » est aussi l'écran de Windows : dès qu'il est question de fichiers, d'icônes ou du PC, ce
 * n'est pas pour la webcam.
 */
import { startsWithOrder } from '../agent/plan.js';
import { foldRequest } from '../agent/teamIntents.js';

/** Une webcam que l'utilisateur a permise : son nom dans Windows, et la pièce qu'elle montre. */
export interface WebcamYeux {
  nom: string;
  piece: string;
}

export const WEBCAMS_MAX = 6;

/** Jamais de caméra dans une chambre, une salle de bain ou des toilettes. */
export const pieceInterdite = (piece: string): boolean =>
  /(?<![a-z])(?:chambres?|ch|dortoirs?|salles? de bains?|salles? d'eau|sdb|sde|douches?|toilettes?|wc|suites?|parentale?|bedrooms?|bathrooms?|lits?|nursery|vestiaires?)(?![a-z])/u.test(foldRequest(piece));

/** « Mon bureau » écrit dans les réglages se dit « le bureau ». */
const pieceDite = (piece: string): string => foldRequest(piece).trim().replace(/^(?:(?:le|la|les|mon|ma|mes|notre) +|l')(?=[a-z])/u, '');

/** Ce qui peut servir : une pièce nommée et permise. */
export const webcamsPermises = (webcams: readonly WebcamYeux[] | undefined): WebcamYeux[] =>
  (webcams ?? []).filter(({ nom, piece }) => nom.trim() && piece.trim() && !pieceInterdite(piece)).slice(0, WEBCAMS_MAX);

export type DemandeWebcam = { webcam: WebcamYeux; question: string } | { dit: string };

const LEAD = /^(?:(?:ok|bon|dis|alors|et|hey|eh|jarvis|tiens|vas-y)[ ,!]+)*(?:(?:est-ce que )?tu (?:peux|pourrais) |peux-tu |pourrais-tu )?/u;
const TAIL = /(?:[ ,]*(?:s'il te plait|s'il vous plait|stp|svp|merci|jarvis)|[ ,]+(?:maintenant|la|tout de suite|vite fait))[ .!?]*$/u;
const LOOK = "(?:regarde[rs]?|(?:jette|jete[rz]) un (?:coup d')?(?:oe|œ)il)(?: voir| un peu| donc| vite fait)?";
const CAM = '(?:webcam|camera)';
const THE = "(?:le |la |l'|mon |ma |au |a la |a l'|du |de la |de l'|de mon |de ma |dans (?:le |la |l'|mon |ma ))";
/** « … », « et dis-moi si… », « : la lampe est allumée ? » */
const REST = "(?:$|\\s*[?.!]*$|\\s*[,:;?]\\s*(.+)$|\\s+(?:et|pour|est-ce|si|s'il|s'ils|il y a|y a|qu'est-ce)(?![a-z])(.*)$)";
const WINDOWS_DESKTOP = /(?<![a-z])(?:fichiers?|dossiers?|icones?|raccourcis?|pc|windows|ecrans?|ordi\w*|telechargements?|documents?|corbeille|fenetres?)(?![a-z])/u;
const TELLS = /^(?:et |puis )?(?:dis|decris|explique|compte|lis|montre|regarde|trouve)(?![a-z])/u;

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const liste = (webcams: readonly WebcamYeux[]): string => webcams.map(({ piece }) => `« ${piece} »`).join(' ou ');

/**
 * `null` : la phrase n'est pas pour une webcam. `dit` : une question, ou un refus en une phrase.
 * `question` vide : « qu'est-ce que tu vois ? ».
 */
export function demandeWebcam(text: string, webcams: readonly WebcamYeux[]): DemandeWebcam | null {
  if (!webcams.length || text.length > 300) return null;
  const plain = foldRequest(text).replace(/\s+/gu, ' ').trim().replace(LEAD, '').replace(TAIL, '');
  const take = (webcam: WebcamYeux, rest: string | undefined): DemandeWebcam | null => {
    const more = (rest ?? '').replace(/^[\s?.!,]+$/u, '').trim();
    // « Regarde le bureau et ferme Chrome » : une autre action, que les yeux ne feraient pas.
    if (more && startsWithOrder(more) && !TELLS.test(more)) return null;
    return { webcam, question: more ? text.trim() : '' };
  };
  const named = webcams.map((webcam) => ({ webcam, said: escape(pieceDite(webcam.piece)) }));

  for (const { webcam, said } of named) {
    // Jamais « sur le bureau » : c'est l'écran de Windows.
    const place = new RegExp(`^${LOOK} ${THE}${said}(?![a-z0-9])${REST}`, 'u').exec(plain);
    if (place) {
      const rest = place[1] ?? place[2] ?? '';
      return WINDOWS_DESKTOP.test(rest) ? null : take(webcam, rest);
    }
  }

  const seen = `^(?:${LOOK}|montre(?:-moi)?|fais(?:-moi)? voir|prends (?:une|moi une|la) photo|qu'est-ce que tu vois|tu vois quoi|il y a quoi|y a quoi)(?: (?:avec|par|sur|dans|a|de|a travers))? (?:la |ma |une )?${CAM}`;
  const OF = "(?: (?:du |de la |de l'|de mon |de ma |dans (?:le |la |l')|au ))";
  for (const { webcam, said } of named) {
    const known = new RegExp(`${seen}${OF}${said}(?![a-z0-9])(.*)$`, 'u').exec(plain);
    if (known) return take(webcam, known[1]);
  }
  const other = new RegExp(`${seen}${OF}([a-z-]{2,20})$`, 'u').exec(plain);
  // « La caméra de l'imprimante » : un autre outil la connaît peut-être.
  if (other) return /\bwebcam\b/u.test(plain) ? { dit: `Aucune webcam permise ne s’appelle « ${other[1]!} ». J’ai ${liste(webcams)}.` } : null;

  const asked = new RegExp(`${seen}${REST}`, 'u').exec(plain);
  if (!asked) return null;
  const rest = asked[1] ?? asked[2];
  if (!/\bwebcam\b/u.test(plain)) return null;
  return webcams.length === 1 ? take(webcams[0]!, rest) : { dit: `Quelle webcam : ${liste(webcams)} ?` };
}

export const WEBCAM_SEULEMENT_ICI = 'Je ne regarde par une webcam que si tu me le demandes depuis le PC.';
