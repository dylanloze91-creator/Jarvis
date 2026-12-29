/**
 * Reconnaître une valeur technique demandée sur une pièce, même inconnue de Jarvis (« courant de drain maximum pour un
 * ZXFZ44N »). Une liste de pièces en oublie toujours : c'est la forme d'une référence, et une grandeur, qui comptent.
 */
import { memeValeur, valeursDansTexte, type Grandeur } from './valeurs.js';
import { sansAccents } from './verification.js';

const plier = (texte: string): string => sansAccents(texte).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

/** Des lettres et des chiffres collés, comme une référence de composant. Ni une console, ni une carte graphique, ni un format. */
const PIECE =
  /(?<![a-z0-9])(?!(?:rtx|gtx|gt|rx|ddr|iphone|ipad|ps|mp|covid|pm|ww|win|windows|usb|hdmi|vers|art|ch|page|tome|fifa|nba|gta|top|co|cm)-?\d|a3\d0(?![a-z0-9])|b7\d7(?![a-z0-9])|[nd]\d{3,4}(?![a-z0-9]))(?:[a-z]{2,6}-?\d{2,}[a-z0-9-]*|[a-z]-?\d{3,}[a-z0-9-]*|\d{1,2}(?!h\d)[a-z]{1,3}\d{2,}[a-z0-9]*|\d{2}(?!min|mah|mhz|khz)[a-z]{3}-\d{2,}[a-z0-9]*|[a-z]{2,4}-[a-z]{1,3}\d{2,}[a-z0-9]*|7[89]\d\d|18650|21700)(?![a-z0-9])/;
/** Nommée par un nombre ou un filetage : « roulement 608 », « vis M3 », « condensateur marqué 104 ». */
const QUINCAILLERIE = "vis|ecrous?|boulons?|goujons?|tiges?|inserts?|tarau(?:der?|dages?|ds?)|filet(?:er?|ages?|ee?s?)|avant-trous?|trous?|perc(?:er?|es|ages?)|forets?";
const MARQUEE_MOTIF = '\\b(?:condensateurs?|resistances?|inductances?|cms)\\b(?: \\S+){0,5}? (?:marque|code|note|inscrit|ecrit)\\S* \\S*\\d';
/** « Un condensateur marqué 104, ça vaut combien ? » : sa valeur, pas son prix. */
export const MARQUEE = new RegExp(MARQUEE_MOTIF);
const NOMMEE = new RegExp(
  `\\broulements?\\b(?: a billes)?(?: [a-z]{3})? \\d{3,5}\\b|${MARQUEE_MOTIF}|\\b(?:${QUINCAILLERIE})\\b.{0,60}\\bm\\d{1,2}\\b|\\bm\\d{1,2}\\b.{0,60}\\b(?:${QUINCAILLERIE})\\b`,
);
const DE_MECANIQUE = new RegExp(`\\b(?:roulements?|${QUINCAILLERIE})\\b`);
const nommeUnePiece = (t: string): boolean => PIECE.test(t) || NOMMEE.test(t);
const ELECTRIQUE = 'courants?|intensite|amperage|amperes?|milliamperes?|tensions?|voltage|volts?|watts?|puissance|ohms?|impedance|resistance|gain';
const GRANDEURS = `${ELECTRIQUE}|couple|temperatures?|frequences?|portee|precision|resolution|vitesse|debit|consommation|capacite|rendement|pression|seuil|plage|gamme|broches?|pins?|brochage|adresse`;
const GRANDEUR = new RegExp(`\\b(?:${GRANDEURS}|consomme|supporte|encaisse|delivre|pese)\\b`);
/** Ce qui ne se demande qu'à une pièce nommée : « le poids », « la mémoire » tout court parlent d'autre chose. */
const GRANDEUR_DE_PIECE = /\b(?:angle|diametre|epaisseur|longueur|largeur|poids|tailles?|dimensions?|cotes?|memoire|flash|s?ram|eeprom|perc(?:er?|es|age)|avant-trou|trou|foret)\b/;
const DEMANDE = /\b(?:quel(?:le)?s?|combien|jusqu'a|c'est quoi|quoi comme|dis-moi|donne-moi|max(?:i|imum|imale?)?|min(?:i|imum|imale?)?)\b/;
/** Le nom d'abord, comme on parle : « le servo, il fait combien de couple ». */
const DEMANDE_PROCHE = new RegExp(`\\b(?:quel(?:le)?s? (?:\\S+ ){0,4}?|combien (?:de |d')(?:\\S+ )?)(?:${GRANDEURS}|pas|dents)\\b`);
/** « La température du plateau pour de l'ABS, c'est combien ? » */
const DEMANDE_APRES = new RegExp(`\\b(?:${GRANDEURS})\\b.*\\bc'est (?:combien|quoi)\\b`);
/** « Précision du DHT22 », « tension de seuil du 2N7000 » : une fiche demandée en trois mots. */
const FICHE = new RegExp(`^(?:euh |jarvis,? )*(?:la |le |les |l')?(?:${GRANDEURS}|angle|diametre|epaisseur|longueur|largeur|poids|taille|dimensions?|cotes?|memoire)\\b(?!.*\\b(?:est|etait|fait|sera)\\b)`);
/** Écrire du code pour une pièce n'est pas demander sa valeur. */
const ECRIRE = /\b(?:code[rsz]?|programme[rsz]?|script|fonction|appli(?:cation)?|logiciel|ecri[rst]\w*|fichiers?|sketch|bibliotheque|librairie)\b/;

/** Tout ce qui mêle lettres et chiffres (« X9-B2 »), sauf une mesure, une heure, un rang ou un appareil de tous les jours. */
const LARGE = /(?<![a-z0-9.,-])(?!\d+(?:h\d*|e|er|eme|nde?|d|x\d+|k|[mckd]?m[23]?|[mk]?g|[mc]?l|min|s|v|a|w|ma|mah|kwh?|[kmgt]o|[km]?hz)(?![a-z0-9])|(?:covid|ps|iphone|ipad|mp|a|b|n|d|g|e)-?\d)(?=[a-z]+-?\d|\d+-?[a-z])[a-z0-9]+(?:-[a-z0-9]+)*/;

/**
 * Le filet : plus large que ce qui se cherche, sinon il raterait les mêmes phrases. `connu` : un des sujets visés.
 * Du code pour une pièce porte des nombres à lui : il n'est pas concerné.
 */
export function parleDUnePiece(texte: string, connu: boolean): boolean {
  const t = plier(texte);
  return !ECRIRE.test(t) && (connu || nommeUnePiece(t) || (DEMANDE.test(t) && (new RegExp(`\\b(?:${ELECTRIQUE})\\b`).test(t) || ((GRANDEUR.test(t) || GRANDEUR_DE_PIECE.test(t)) && (LARGE.test(t) || DE_MECANIQUE.test(t))))));
}

/** Ce qui se dit de tête sans danger : la cuisine, une blague, une histoire. Courte exprès. */
const BANAL = /\b(?:recettes?|cuisin\w*|cuire|cuisson|four|gateaux?|tarte|crepes?|farine|sucre|pates?|riz|viande|poulet|blagues?|histoires?|contes?|poemes?|devinettes?|je (?:mesure|pese|fais)|ma taille|mon poids)\b/;
const INTERROGE = /\?|\b(?:comment|pourquoi|est[- ]ce)\b/;

/**
 * Une question que rien ne reconnaît comme technique : ses valeurs à unité technique sont contrôlées quand même. Deux
 * examens ont raté sur une forme de question absente des listes ; une mention de trop gêne peu, une valeur fausse sans mention, si.
 */
const mots = (texte: string): string[] => plier(texte).match(/[a-z]{4,}/g)?.map((mot) => mot.slice(0, 5)) ?? [];

/**
 * « Ça a marché », « et alors ? » après une question technique : la réponse parle-t-elle encore d'elle ? Il faut un mot de la
 * question dans la réponse, ou une valeur de la grandeur demandée (« pression » : des bars) ; une recette, une histoire ou du code ne la suivent jamais.
 */
export function repondEncoreA(question: string, dit: string, reponse: string): boolean {
  const t = plier(dit);
  if (ECRIRE.test(t) || BANAL.test(t)) return false;
  const lus = new Set(mots(reponse));
  const demandes = plier(question);
  return mots(question).some((mot) => !MOTS_VIDES.has(mot) && lus.has(mot)) || valeursDansTexte(reponse).some((valeur) => valeur.grandeur !== undefined && demandes.includes(valeur.grandeur));
}
const MOTS_VIDES = new Set(['quell', 'quel', 'combi', 'comme', 'pourq', 'faut', 'pour', 'dans', 'avec', 'cette', 'mais', 'plus', 'fait', 'faire', 'peux', 'est-c', 'sont', 'dois', 'jarvi', 'sans', 'elle', 'tout', 'bien', 'quand', 'mettr', 'moi', 'avoir', 'etre']);

export function demandeQuelqueChose(texte: string): boolean {
  const t = plier(texte);
  return (INTERROGE.test(t) || DEMANDE.test(t)) && !ECRIRE.test(t) && !BANAL.test(t);
}

/** « Quel courant de charge pour un ZX4056 ? » : de l'électronique, même si la pièce n'est dans aucune liste. */
export function pieceElectronique(texte: string): boolean {
  const t = plier(texte);
  return PIECE.test(t) && new RegExp(`\\b(?:${ELECTRIQUE}|memoire flash|broches?|pins?|brochage)\\b`).test(t);
}

const PRODUIT = /\b(?:arduino|raspberry pi|raspberry pico|pi pico|stm32\w*|esp-?(?:32|8266)[a-z0-9-]*|nema ?\d+)\b/;
const COMBIEN_DE = /\bcombien d(?:e |')(?!(?:temps|fois|gens|personnes|projets?|jours?|heures?|argent|euros?|chances?|monde|calories|arduinos?|raspberry|pico|esp)\b)/;
const QUELLE_MEMOIRE = /\bquel(?:le)?s? (?:est la |sont les |quantite de |taille de )?(?:memoires?|s?ram|flash|eeprom)\b/;
/** Ses affaires à lui : ce qu'il a, ce qu'il lui reste, ce qu'il a commandé. */
const A_SOI = /\b(?:j'ai|j'avais|je|mon|ma|mes|on a|as-tu|tu as|reste(?:nt)?|commandee?s?|achete\w*|stock|liste)\b/;

/** Une valeur technique est-elle demandée ? `connu` : la phrase porte déjà sur un des sujets visés. */
export function demandeValeurTechnique(texte: string, connu: boolean): boolean {
  const t = plier(texte);
  if (ECRIRE.test(t)) return false;
  // Une carte ou un filetage nommé, et « combien de », « quel » : la question porte sur lui, quel que soit le mot qui suit.
  if (!A_SOI.test(t) && ((PRODUIT.test(t) && (COMBIEN_DE.test(t) || QUELLE_MEMOIRE.test(t))) || (NOMMEE.test(t) && /\bquel(?:le)?s?\b/.test(t)))) return true;
  return (nommeUnePiece(t) && ((DEMANDE.test(t) && (GRANDEUR.test(t) || GRANDEUR_DE_PIECE.test(t) || /\bcombien\b/.test(t))) || (FICHE.test(t) && t.split(' ').length <= 10))) || (connu && (DEMANDE_PROCHE.test(t) || DEMANDE_APRES.test(t)));
}

/** Le mot qui suit un nombre : « 4 MB » et « 4 Mo », « 1.8° » et « 1,8 degré » se valent. */
const uniteDite = (lu: string): string => {
  const mot = /^[\d.,]+ ?([°a-zµω%].*)?$/.exec(lu)?.[1] ?? '';
  if (/^(?:°|deg)/.test(mot)) return 'deg';
  const memoire = /^([kmg])(?:o|b|octets?|bytes?)$/.exec(mot);
  return memoire ? `${memoire[1]}o` : mot.replace(/s$/, '');
};
/** Les unités techniques que `valeurs.ts` ne lit pas. */
const TECHNIQUE_AUSSI = /^(?:deg|[kmg]o|octet|bit|[kmg]bit)$/;
const UNITE = /^(?:deg|[kmg]o|octet|bit|[kmg]bit|%|mm|cm|m|pas|dent|tour|broche|g|kg)$/;
const sansMilliers = (texte: string): string => texte.replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1');

const TECHNIQUES: ReadonlySet<Grandeur> = new Set<Grandeur>([
  'courant', 'tension', 'puissance', 'resistance', 'section', 'couple', 'charge', 'energie', 'frequence', 'temperature', 'pression', 'vitesse-rotation', 'capacite', 'longueur', 'masse', 'densite',
]);

export const DE_MEMOIRE = 'De mémoire, pas vérifié : contrôle avant de t’y fier.';

/** « Est-ce que ça supporte 5 V ? » : la valeur est à vérifier, elle n'appuie rien. */
const OUI_OU_NON = /\?|\best[- ]ce que\b|\b(?:peut|peux|puis-je|supporte|tient|encaisse|accepte|suffit|marche)\b/;
const AVOUE = /(?:^|[.!?;(]\s*)de (?:memoire|tete)\b|,\s*de (?:memoire|tete)\s*(?:[.,;)]|$)|\bje n'ai (?:pas|rien) (?:pu )?verifie|\bnon verifiee?s?\b/;
const ANGLE = /pivot|tourn|angle|rotation|inclin|orient|rotat|\bpas de \d|\b(?:un|par|chaque) pas\b|\bnema\b/i;
/** Une broche ou une adresse : une valeur sans unité. */
const REPERES = /\b(?:gpio|broches?|pins?)\s*(?:n°\s*|numero\s+)?\d+\b|\b0x[0-9a-f]{2}\b/g;

/**
 * La réponse donne-t-elle une valeur que rien n'appuie ? `appuis` : ce que l'utilisateur a affirmé et ce que les outils ont lu.
 * Une valeur demandée : tout nombre sans appui compte, quelle que soit son unité. Une liste d'unités en oublie toujours
 * (examen du 29 décembre : des Mo, des degrés d'angle). `piece` faux : la question n'est pas reconnue, seules les valeurs à
 * unité technique comptent, pas « 11 joueurs ».
 */
export function valeurDeMemoire(question: string, reponse: string, appuis: readonly string[], piece = true): boolean {
  const dit = plier(reponse);
  if (AVOUE.test(dit)) return false;
  const q = plier(question);
  // « Le GPIO est tolérant 5 V, non » puis « Oui, il tient 5 V » : confirmé, pas vérifié.
  const posee = (OUI_OU_NON.test(q) || /^(?:oui|exact|effectivement|tout a fait|absolument|correct|en effet|c'est (?:ca|bien|vrai))\b/.test(dit)) && !/\b(?:quel(?:le)?s?|combien|comment|pourquoi)\b/.test(q) && !FICHE.test(q);
  const ecrit = [...(posee ? [] : [question]), ...appuis].join('\n');
  // « Entre 230 et 250 degrés », comme on le dit.
  const chaud = (texte: string): string => (ANGLE.test(texte) || ANGLE.test(question) ? texte : texte.replace(/(\d)\s?(?:°|degr[ée]s?)(?!\s?(?:[CF](?![\p{L}])|celsius|fahrenheit))/giu, '$1 °C'));
  const connues = valeursDansTexte(chaud(ecrit));
  if (valeursDansTexte(chaud(reponse)).some((v) => v.grandeur && TECHNIQUES.has(v.grandeur) && !connues.some((c) => memeValeur(c, v)))) return true;
  const su = plier(ecrit);
  if ([...dit.matchAll(REPERES)].some(([repere]) => !new RegExp(`(?<![a-z0-9.,])${/0x\w+|\d+$/.exec(repere)![0]}(?![a-z0-9]|[.,]\\d)`).test(su))) return true;
  if (posee || !(DEMANDE.test(q) || FICHE.test(q))) return false;
  // Ni la numérotation d'une liste, ni un nombre pris dans une référence (« ZX4056 », « ESP-12F »).
  const seuls = (texte: string): string[] => [...sansMilliers(texte).replace(/(?<=\d)(?<!(?<!\d)0)x(?=\d)/g, ' x ').matchAll(/(?<![a-z0-9.,]|[a-z0-9]-)\d+(?:[.,]\d+)?(?![.,]?\d|-?[a-z]+-?\d)(?: ?[^\s\d),;.]+)?/g)].map((m) => m[0]);
  const nombre = (lu: string): number => Number(/^[\d.,]+/.exec(lu)![0].replace(',', '.'));
  // « 1 500 mA » quand la fiche écrit « 1,5 A » : la même valeur.
  const redite = (lu: string): boolean => valeursDansTexte(lu).some((v) => connues.some((c) => memeValeur(c, v)));
  const ecrits = seuls(su).map((lu) => ({ n: nombre(lu), unite: uniteDite(lu) }));
  // « 4 minutes » dit plus tôt n'appuie pas « 4 Mo » ; un nombre sans mot derrière (une case de tableau), oui.
  const appuye = (lu: string): boolean => {
    const unite = uniteDite(lu);
    return ecrits.some((one) => one.n === nombre(lu) && (!UNITE.test(unite) || !one.unite || one.unite === unite));
  };
  return seuls(reponse.split('\n').map((ligne) => plier(ligne).replace(/^(?:[*#-]+ ?)*\d{1,2}[.)] /, '')).join('\n')).some((lu) => (piece || TECHNIQUE_AUSSI.test(uniteDite(lu))) && !appuye(lu) && !redite(lu));
}

/** Ce que l'utilisateur affirme appuie une réponse ; ce qu'il demande, non. */
export const affirme = (texte: string): boolean => !OUI_OU_NON.test(plier(texte)) && !DEMANDE.test(plier(texte));

/** « Et son courant maximum ? » : la pièce est dans la phrase d'avant. « Et pour les crêpes ? » : non. */
export const suiteTechnique = (texte: string): boolean => texte.trim().split(/\s+/).length <= 8 && GRANDEUR.test(plier(texte));
