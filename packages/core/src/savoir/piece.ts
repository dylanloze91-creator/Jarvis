/**
 * Reconnaître une valeur technique demandée sur une pièce, même inconnue de Jarvis (« courant de drain maximum pour un
 * ZXFZ44N »). Une liste de pièces en oublie toujours : c'est la forme d'une référence, et une grandeur, qui comptent.
 */
import { valeursDansTexte, memeValeur, type Grandeur } from './valeurs.js';
import { sansAccents } from './verification.js';

const plier = (texte: string): string => sansAccents(texte).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

/** Des lettres et des chiffres collés, comme une référence de composant. Ni une console, ni une carte graphique, ni un format. */
const PIECE =
  /(?<![a-z0-9])(?!(?:rtx|gtx|gt|rx|ddr|iphone|ipad|ps|mp|covid|pm|ww|win|windows|usb|hdmi|vers|art|ch|page|tome)-?\d)(?:[a-z]{2,6}-?\d{2,}[a-z0-9-]*|[a-z]-?\d{3,}[a-z0-9-]*|\d{1,2}[a-z]{1,3}\d{2,}[a-z0-9]*|7[89]\d\d|18650|21700)(?![a-z0-9])/;
const ELECTRIQUE = 'courants?|intensite|amperage|amperes?|milliamperes?|tensions?|voltage|volts?|watts?|puissance|ohms?|impedance|resistance|gain';
const GRANDEURS = `${ELECTRIQUE}|couple|temperatures?|frequences?|portee|precision|resolution|vitesse|debit|consommation|capacite|rendement|pression|seuil|plage|gamme|broches?|pins?|brochage`;
const GRANDEUR = new RegExp(`\\b(?:${GRANDEURS}|consomme|supporte|encaisse|delivre|pese)\\b`);
const DEMANDE = /\b(?:quel(?:le)?s?|combien|jusqu'a|c'est quoi|max(?:i|imum|imale?)?|min(?:i|imum|imale?)?)\b/;
/** Le nom d'abord, comme on parle : « le servo, il fait combien de couple ». */
const DEMANDE_PROCHE = new RegExp(`\\b(?:quel(?:le)?s? (?:\\S+ ){0,4}?|combien (?:de |d')(?:\\S+ )?)(?:${GRANDEURS}|pas|dents)\\b`);
/** Écrire du code pour une pièce n'est pas demander sa valeur. */
const ECRIRE = /\b(?:code[rsz]?|programme[rsz]?|script|fonction|appli(?:cation)?|logiciel|ecri[rst]\w*|fichiers?|sketch|bibliotheque|librairie)\b/;

/**
 * Le filet : plus large que ce qui se cherche, sinon il raterait les mêmes phrases. `connu` : un des sujets visés.
 * Du code pour une pièce porte des nombres à lui : il n'est pas concerné.
 */
export function parleDUnePiece(texte: string, connu: boolean): boolean {
  const t = plier(texte);
  return !ECRIRE.test(t) && (connu || PIECE.test(t));
}

/** « Quel courant de charge pour un ZX4056 ? » : de l'électronique, même si la pièce n'est dans aucune liste. */
export function pieceElectronique(texte: string): boolean {
  const t = plier(texte);
  return PIECE.test(t) && new RegExp(`\\b(?:${ELECTRIQUE}|broches?|pins?|brochage)\\b`).test(t);
}

/** Une valeur technique est-elle demandée ? `connu` : la phrase porte déjà sur un des sujets visés. */
export function demandeValeurTechnique(texte: string, connu: boolean): boolean {
  const t = plier(texte);
  if (ECRIRE.test(t)) return false;
  return (PIECE.test(t) && DEMANDE.test(t) && (GRANDEUR.test(t) || /\bcombien\b/.test(t))) || (connu && DEMANDE_PROCHE.test(t));
}

const TECHNIQUES: ReadonlySet<Grandeur> = new Set<Grandeur>([
  'courant', 'tension', 'puissance', 'resistance', 'section', 'couple', 'charge', 'energie', 'frequence', 'temperature', 'pression', 'vitesse-rotation', 'capacite',
]);

export const DE_MEMOIRE = 'De mémoire, pas vérifié : regarde la fiche technique avant de t’y fier.';

/**
 * La réponse donne-t-elle une valeur que rien n'appuie ? `appuis` : ce que l'utilisateur a dit et ce que les outils ont lu.
 * Un compte (« combien de pas ») n'a pas d'unité : le nombre seul suffit.
 */
export function valeurDeMemoire(question: string, reponse: string, appuis: readonly string[]): boolean {
  if (/\b(?:de memoire|pas verifie)/.test(plier(reponse))) return false;
  const ecrit = [question, ...appuis].join('\n');
  const connues = valeursDansTexte(ecrit);
  if (valeursDansTexte(reponse).some((v) => v.grandeur && TECHNIQUES.has(v.grandeur) && !connues.some((c) => memeValeur(c, v)))) return true;
  const compte = /\bcombien (?:de |d')(\S{3,})/.exec(plier(question))?.[1]?.replace(/s$/, '');
  if (!compte) return false;
  const dits = [...plier(reponse).matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s+(?:\\S+\\s+)?${compte.replace(/[^a-z0-9-]/g, '')}`, 'g'))].map((m) => m[1]!);
  return dits.some((n) => !new RegExp(`(?<![\\d.,])${n.replace('.', '\\.')}(?![\\d]|[.,]\\d)`).test(ecrit));
}
