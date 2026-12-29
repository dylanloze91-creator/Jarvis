/**
 * Reconnaître une valeur technique demandée sur une pièce, même inconnue de Jarvis (« courant de drain maximum pour un
 * ZXFZ44N »). Une liste de pièces en oublie toujours : c'est la forme d'une référence, et une grandeur, qui comptent.
 */
import { memeValeur, valeursDansTexte, type Grandeur } from './valeurs.js';
import { sansAccents } from './verification.js';

const plier = (texte: string): string => sansAccents(texte).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

/** Des lettres et des chiffres collés, comme une référence de composant. Ni une console, ni une carte graphique, ni un format. */
const PIECE =
  /(?<![a-z0-9])(?!(?:rtx|gtx|gt|rx|ddr|iphone|ipad|ps|mp|covid|pm|ww|win|windows|usb|hdmi|vers|art|ch|page|tome)-?\d|a3\d0(?![a-z0-9])|b7\d7(?![a-z0-9])|[nd]\d{3,4}(?![a-z0-9]))(?:[a-z]{2,6}-?\d{2,}[a-z0-9-]*|[a-z]-?\d{3,}[a-z0-9-]*|\d{1,2}[a-z]{1,3}\d{2,}[a-z0-9]*|7[89]\d\d|18650|21700)(?![a-z0-9])/;
const ELECTRIQUE = 'courants?|intensite|amperage|amperes?|milliamperes?|tensions?|voltage|volts?|watts?|puissance|ohms?|impedance|resistance|gain';
const GRANDEURS = `${ELECTRIQUE}|couple|temperatures?|frequences?|portee|precision|resolution|vitesse|debit|consommation|capacite|rendement|pression|seuil|plage|gamme|broches?|pins?|brochage|adresse`;
const GRANDEUR = new RegExp(`\\b(?:${GRANDEURS}|consomme|supporte|encaisse|delivre|pese)\\b`);
const DEMANDE = /\b(?:quel(?:le)?s?|combien|jusqu'a|c'est quoi|quoi comme|dis-moi|donne-moi|max(?:i|imum|imale?)?|min(?:i|imum|imale?)?)\b/;
/** Le nom d'abord, comme on parle : « le servo, il fait combien de couple ». */
const DEMANDE_PROCHE = new RegExp(`\\b(?:quel(?:le)?s? (?:\\S+ ){0,4}?|combien (?:de |d')(?:\\S+ )?)(?:${GRANDEURS}|pas|dents)\\b`);
/** « La température du plateau pour de l'ABS, c'est combien ? » */
const DEMANDE_APRES = new RegExp(`\\b(?:${GRANDEURS})\\b.*\\bc'est (?:combien|quoi)\\b`);
/** « Précision du DHT22 », « tension de seuil du 2N7000 » : une fiche demandée en trois mots. */
const FICHE = new RegExp(`^(?:euh |jarvis,? )*(?:la |le |l')?(?:${GRANDEURS})\\b(?!.*\\b(?:est|etait|fait|sera)\\b)`);
/** Écrire du code pour une pièce n'est pas demander sa valeur. */
const ECRIRE = /\b(?:code[rsz]?|programme[rsz]?|script|fonction|appli(?:cation)?|logiciel|ecri[rst]\w*|fichiers?|sketch|bibliotheque|librairie)\b/;

/**
 * Le filet : plus large que ce qui se cherche, sinon il raterait les mêmes phrases. `connu` : un des sujets visés.
 * Du code pour une pièce porte des nombres à lui : il n'est pas concerné.
 */
export function parleDUnePiece(texte: string, connu: boolean): boolean {
  const t = plier(texte);
  return !ECRIRE.test(t) && (connu || PIECE.test(t) || (DEMANDE.test(t) && new RegExp(`\\b(?:${ELECTRIQUE})\\b`).test(t)));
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
  return (PIECE.test(t) && ((DEMANDE.test(t) && (GRANDEUR.test(t) || /\bcombien\b/.test(t))) || (FICHE.test(t) && t.split(' ').length <= 10))) || (connu && (DEMANDE_PROCHE.test(t) || DEMANDE_APRES.test(t)));
}

const TECHNIQUES: ReadonlySet<Grandeur> = new Set<Grandeur>([
  'courant', 'tension', 'puissance', 'resistance', 'section', 'couple', 'charge', 'energie', 'frequence', 'temperature', 'pression', 'vitesse-rotation', 'capacite', 'longueur', 'masse',
]);

export const DE_MEMOIRE = 'De mémoire, pas vérifié : regarde la fiche technique avant de t’y fier.';

/** « Est-ce que ça supporte 5 V ? » : la valeur est à vérifier, elle n'appuie rien. */
const OUI_OU_NON = /\?|\best[- ]ce que\b|\b(?:peut|peux|puis-je|supporte|tient|encaisse|accepte|suffit|marche)\b/;
const AVOUE = /(?:^|[.!?;(]\s*)de (?:memoire|tete)\b|,\s*de (?:memoire|tete)\s*(?:[.,;)]|$)|\bje n'ai (?:pas|rien) (?:pu )?verifie|\bnon verifiee?s?\b/;
const ANGLE = /pivot|tourn|angle|rotation|inclin|orient|rotat|\bpas de \d|\b(?:un|par|chaque) pas\b|\bnema\b/i;
/** Une broche ou une adresse : une valeur sans unité. */
const REPERES = /\b(?:gpio|broches?|pins?)\s*(?:n°\s*|numero\s+)?\d+\b|\b0x[0-9a-f]{2}\b/g;

/**
 * La réponse donne-t-elle une valeur que rien n'appuie ? `appuis` : ce que l'utilisateur a affirmé et ce que les outils ont lu.
 * Un compte (« combien de pas ») n'a pas d'unité : le nombre seul suffit.
 */
export function valeurDeMemoire(question: string, reponse: string, appuis: readonly string[]): boolean {
  const dit = plier(reponse);
  if (AVOUE.test(dit)) return false;
  const q = plier(question);
  // « Le GPIO est tolérant 5 V, non » puis « Oui, il tient 5 V » : confirmé, pas vérifié.
  const posee = (OUI_OU_NON.test(q) || /^(?:oui|exact|effectivement|tout a fait|absolument|correct|en effet|c'est (?:ca|bien|vrai))\b/.test(dit)) && !/\b(?:quel(?:le)?s?|combien|comment|pourquoi)\b/.test(q);
  const ecrit = [...(posee ? [] : [question]), ...appuis].join('\n');
  // « Entre 230 et 250 degrés », comme on le dit.
  const chaud = (texte: string): string => (ANGLE.test(texte) || ANGLE.test(question) ? texte : texte.replace(/(\d)\s?(?:°|degr[ée]s?)(?!\s?(?:[CF](?![\p{L}])|celsius|fahrenheit))/giu, '$1 °C'));
  const connues = valeursDansTexte(chaud(ecrit));
  if (valeursDansTexte(chaud(reponse)).some((v) => v.grandeur && TECHNIQUES.has(v.grandeur) && !connues.some((c) => memeValeur(c, v)))) return true;
  const su = plier(ecrit);
  if ([...dit.matchAll(REPERES)].some(([repere]) => !new RegExp(`(?<![a-z0-9.,])${/0x\w+|\d+$/.exec(repere)![0]}(?![a-z0-9]|[.,]\\d)`).test(su))) return true;
  const compte = /\bcombien (?:de |d')(\S{3,})/.exec(q)?.[1]?.replace(/s$/, '');
  if (!compte) return false;
  const dits = [...dit.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s+(?:\\S+\\s+)?${compte.replace(/[^a-z0-9-]/g, '')}`, 'g'))].map((m) => m[1]!);
  return dits.some((n) => !new RegExp(`(?<![\\d.,])${n.replace('.', '\\.')}(?![\\d]|[.,]\\d)`).test(ecrit));
}

/** Ce que l'utilisateur affirme appuie une réponse ; ce qu'il demande, non. */
export const affirme = (texte: string): boolean => !OUI_OU_NON.test(plier(texte)) && !DEMANDE.test(plier(texte));

/** « Et son courant maximum ? » : la pièce est dans la phrase d'avant. « Et pour les crêpes ? » : non. */
export const suiteTechnique = (texte: string): boolean => texte.trim().split(/\s+/).length <= 8 && GRANDEUR.test(plier(texte));
