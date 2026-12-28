/**
 * Ne rien affirmer d'une photo sans preuve (tâche 07, essais du testeur du 28 décembre 2026). Pur.
 *
 * Sur une carte au texte caché par un reflet, le petit modèle de vision inventait une référence ; Jarvis la
 * cherchait de bonne foi et rendait les tensions d'une autre pièce, avec de vraies sources. Une référence ne
 * compte donc que si deux relectures, faites sans la question ni la première réponse, la retrouvent. Et une
 * source, une tension ou une recherche ne se dit que si elle a eu lieu : des règles, pas une consigne.
 */
import { compacte, filtrerPhrases, nombres, questionElectrique, referencesLues, siteDe } from './regarder.js';

/** Relectures demandées avant de croire une référence. */
export const RELECTURES = 2;

/** La relecture ne connaît ni la question ni la première réponse : elle recopie, c'est tout. */
export function consigneRelecture(): string {
  return [
    'Tu recopies le texte écrit sur une image. Tu ne dis pas ce que montre l\'image et tu ne devines rien.',
    'Réponds en JSON seulement : {"texte_lu": ["chaque texte, caractère par caractère"]}',
    'Une lettre cachée par un reflet, floue ou coupée = « ? ». Si tu ne lis aucun texte : {"texte_lu": []}.',
  ].join('\n');
}

export const DEMANDE_RELECTURE = 'Recopie le texte écrit sur cette image.';

/** `long` est `court` suivi de lettres seulement (« MAX98357 » et « MAX98357A »), jamais d'un chiffre de plus. */
const suiviDeLettres = (long: string, court: string): boolean => court.length >= 4 && long.startsWith(court) && /^[a-z]{0,2}$/.test(long.slice(court.length));

const contient = (texte: string, reference: string): boolean => {
  for (let i = texte.indexOf(reference); i >= 0; i = texte.indexOf(reference, i + 1)) if (!/\d/.test(texte[i + reference.length] ?? '')) return true;
  return false;
};

/** Ce que cette relecture retrouve de chaque référence : la partie commune, jamais la fin que rien ne confirme. */
export function referencesRelues(references: readonly string[], relecture: readonly string[]): string[] {
  const nets = relecture.filter((texte) => !texte.includes('?')).map(colle);
  const lues = referencesLues(nets, 40);
  const tout = nets.map(compacte).join('');
  return references.flatMap((reference) => {
    const cle = compacte(reference);
    if (contient(tout, cle)) return [reference];
    const commune = lues.find((lue) => suiviDeLettres(cle, compacte(lue)));
    return commune ? [commune] : [];
  });
}

/** « SHT 35 », « BME 280 » : une référence écrite avec une espace. */
const ESPACEE = /(?<![\p{L}\d])(?!(?:CE|FCC|NF|LOT|REF|SN|GPIO|PIN|USB|DC|AC|IP|IO|VCC|VIN|GND|LED|HDMI|PLA|PETG|ABS|EN|ISO|REV|VER|TYPE|WIFI|NO|N)\s)([A-Z]{2,6})\s(\d{2,6}[A-Z]{0,3})(?![\p{L}\d])/gu;
export const colle = (texte: string): string => texte.replace(ESPACEE, '$1$2');

/** Les références citées dans ces textes et que rien n'appuie. */
export const referencesSansPreuve = (textes: readonly string[], sures: readonly string[]): string[] => {
  const appuis = sures.map((sure) => compacte(sure));
  return referencesLues(textes.map(colle), 20).filter((citee) => !appuis.some((sure) => contient(sure, compacte(citee)) || suiviDeLettres(compacte(citee), sure)));
};

/** Retire les phrases qui citent une référence sans preuve. */
export const sansReferenceInventee = (texte: string, sures: readonly string[]): string => filtrerPhrases(texte, (phrase) => referencesSansPreuve([phrase], sures).length === 0);

const ELECTRONIQUE = /(?<!\p{L})(?:carte (?:électronique|mère|de développement|bleue|verte|rouge|noire|violette)|circuits?|puces?|composants?|modules?|capteurs?|broches?|microcontrôleurs?|ampli\p{L}*|soud\p{L}+|connecteurs?|régulateurs?)(?!\p{L})/iu;
const DEMANDE_IDENTITE = /(?<!\p{L})(?:c['’]est|ce sont|qu['’]est|quel(?:le)?s?|quoi|identifie|reconnais|référence|modèle|nom|sert|utilité|vois)(?!\p{L})/iu;

/** Une pièce électronique dont on demande ce que c'est ou comment la brancher : là, une erreur peut griller quelque chose. */
export const AUCUNE_REFERENCE = 'Je n’ai lu aucune référence sur cette pièce : ce que c’est reste une supposition.';

const APPAREIL = /(?<!\p{L})(?:imprimantes?|box|routeurs?|télés?|téléviseurs?|ordinateurs?|téléphones?|étiquettes?|écrans?|plateau)(?!\p{L})/iu;

export const pieceABrancher = (question: string, vu: readonly string[]): boolean =>
  (ELECTRONIQUE.test(question) || (ELECTRONIQUE.test(vu.join(' ')) && !APPAREIL.test([question, ...vu].join(' ')))) && (DEMANDE_IDENTITE.test(question) || questionElectrique(question));

/** La réponse quand la référence n'est pas lue de façon sûre. `surs` : les textes retrouvés à chaque lecture. `relue` : faux si aucune relecture n'a pu se faire. */
export function reponseReferenceIllisible(surs: readonly string[], relue = true): string {
  const lu = surs.slice(0, 8);
  return [
    `Je vois une pièce électronique, mais je n’arrive pas à lire sa référence de façon sûre : ${relue ? 'mes lectures ne disent pas la même chose' : 'je n’ai pas pu relire la photo pour vérifier'}.`,
    lu.length ? `Ce que je lis à chaque fois : ${lu.join(', ')}.` : '',
    'Je préfère ne pas te dire ce que c’est, ni comment l’alimenter. Reprends la photo de plus près et sans reflet, ou écris-moi la référence, et je chercherai.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Les textes de la première lecture retrouvés dans chaque relecture. */
export const textesSurs = (lus: readonly string[], relectures: readonly (readonly string[])[]): string[] =>
  relectures.length ? lus.filter((texte) => compacte(texte).length >= 2 && relectures.every((relecture) => relecture.some((relu) => compacte(relu) === compacte(texte)))) : [];

const ARTICLE = "(?:(?:les?|la|des|du|mes|ma|une?|plusieurs|ces|cette|différente?s)\\s+|l['’])?";
const SOURCE = "(?:sites?|sources?|recherches?|internet|web|google|wikip[ée]dia|bases? de données|fiches?|documentations?|datasheets?|fabricants?|constructeurs?)";
const FIN = '(?![\\p{L}])';
const ORIGINE = `(?:d['’]après|selon)\\s+(?:<[^>\\n]{1,30}>|${ARTICLE}(?:${SOURCE}|informations|connaissances)${FIN}|(?:le site (?:de |d['’])?)?(?:[a-z0-9-]+\\.)+[a-z]{2,6}(?![\\p{L}\\d]))`;
const SELON = new RegExp(ORIGINE, 'iu');
/** Les deux seules coupes permises : « D'après X, … » au début, « …, d'après X. » à la fin. Jamais au milieu, jamais avec un chiffre. */
const SELON_DEBUT = new RegExp(`^((?:[-*•]\\s*)?)${ORIGINE}[^,;:!?\\d\\n]{0,40},\\s+(?=[\\p{L}\\d])`, 'iu');
const SELON_FIN = new RegExp(`,?\\s+${ORIGINE}[^.,;:!?\\d\\n]{0,40}([.!]*)$`, 'iu');
const CONFIRME = new RegExp(`,\\s*(?:ce qui est |et )?(?:confirmée?s?|vérifiée?s?|validée?s?|trouvée?s?)\\s+(?:par|sur|avec|dans|en)\\s+(?:${ARTICLE}${SOURCE}|ligne)${FIN}[^,.;:!?\\n]*`, 'giu');
const PRETEND = new RegExp(
  `(?:(?:confirmée?s?|vérifiée?s?|validée?s?|trouvée?s?)\\s+(?:par|sur|avec|dans)\\s+${ARTICLE}${SOURCE}|après\\s+(?:une\\s+)?(?:vérification|recherche)s?\\s+(?:sur|en|dans)\\s+(?:internet|ligne|le web)|(?:la|ma|une|sa|cette|les|mes)\\s+(?:recherche|fiche|documentation|datasheet)s?\\s+(?:[\\p{L}'’]+\\s+){0,4}?(?:confirme|indique|montre|dit|disent|précise|donne|annonce)(?:nt)?|j['’]ai (?:cherché|vérifié|consulté))${FIN}`,
  'iu',
);
/** Juste avant : « je n'ai rien… », « je n'ai pas… », « vérifie dans… ». */
const NIE = /(?:(?<!\p{L})(?:pas|rien|aucune?|jamais|sans|sinon|vérifie|regarde|consulte|faut|faudrait|faudra)(?!\p{L})[^.;:!?]{0,30}|(?<!\p{L})(?:que|seulement) )$/iu;
const nieAvant = (phrase: string, debut: number): boolean => NIE.test(phrase.slice(0, debut));

const majuscule = (texte: string): string => texte.replace(/^(\s*(?:[-*•]\s*)?)(\p{Ll})/u, (_tout, avant: string, lettre: string) => avant + lettre.toUpperCase());

/** Retire ce qui prétend venir d'une recherche qui n'a pas eu lieu. `sources` : les adresses vraiment gardées. */
export function sansSourceInventee(texte: string, sources: readonly string[]): string {
  const sites = sources.map((source) => siteDe(source).toLowerCase());
  const fausse = (dit: string): boolean => {
    if (dit.includes('<')) return true;
    if (!sites.length) return true;
    const site = /((?:[a-z0-9-]+\.)+[a-z]{2,6})(?![\p{L}\d])/iu.exec(dit)?.[1]?.toLowerCase().replace(/^www\./, '');
    return site ? !sites.some((vrai) => vrai === site || vrai.endsWith(`.${site}`)) : /google|wikip/iu.test(dit);
  };
  return filtrerPhrases(texte, (phrase) => {
    let reste = sites.length ? phrase : phrase.replace(CONFIRME, '');
    const selon = SELON.exec(reste);
    if (selon && fausse(selon[0]) && !nieAvant(reste, selon.index)) {
      if (SELON_DEBUT.test(reste)) reste = majuscule(reste.replace(SELON_DEBUT, '$1'));
      else if (SELON_FIN.test(reste)) reste = reste.replace(SELON_FIN, '$1');
      else return false;
    }
    if (!sites.length) {
      const pretend = PRETEND.exec(reste);
      if (pretend && !nieAvant(reste, pretend.index)) return false;
    }
    return reste === phrase ? true : reste;
  });
}

const UNITE = '(?:[vV](?:\\s?(?:dc|DC|ac|AC))?|[vV]olts?|mA|A|[aA]mpères?|milliampères?|W|[wW]atts?)(?![\\p{L}\\d])';
const NOMBRE = '\\d+(?:[.,]\\d+)?';
const MESURE = new RegExp(`(?<![\\p{L}\\d.,])(${NOMBRE})\\s*(${UNITE})`, 'gu');
/** « 2,5 à 5,5 V », « 100-240V », « entre 3 et 5 V » : une plage. « 5 V et 12 V », « 5V-3A » : deux valeurs. */
const PLAGE = new RegExp(`(?<![\\p{L}\\d.,])(?:(${NOMBRE})\\s*(${UNITE})?\\s*(?:à|-|–|to|jusqu['’]à)\\s*|[Ee]ntre\\s+(${NOMBRE})\\s*(${UNITE})?\\s*et\\s*)(${NOMBRE})\\s*(${UNITE})`, 'gu');
/** « 5 ou 12 V » : la première valeur a la même unité, sans plage. */
const LISTE = new RegExp(`(?<![\\p{L}\\d.,])(${NOMBRE})\\s*(?:et|ou|\\/)\\s*${NOMBRE}\\s*(${UNITE})`, 'gu');

const genre = (unite: string): string => (/^m/.test(unite) ? 'ma' : unite[0]!.toLowerCase());
/** « 3V3 » → « 3.3 V ». */
const etaler = (texte: string): string => texte.replace(/(?<![\p{L}\d])(\d+)[vV](\d+)(?![\p{L}\d])/gu, '$1.$2 V');
const valeur = (nombre: string): number => Number(nombre.replace(',', '.'));

interface Plage {
  bas: number;
  haut: number;
  unite: string;
}

function intervalles(texte: string): Plage[] {
  return [...etaler(texte).matchAll(PLAGE)].flatMap((plage) => {
    const unite = genre(plage[6]!);
    const premiere = plage[2] ?? plage[4];
    const [bas, haut] = [valeur((plage[1] ?? plage[3])!), valeur(plage[5]!)];
    return (premiere === undefined || genre(premiere) === unite) && bas < haut ? [{ bas, haut, unite }] : [];
  });
}

/** « 3V3 », « 2,5 à 5,5 V », « 12 Vdc » → « 3.3v », « 2.5v », « 5.5v », « 12v ». */
function mesures(texte: string): string[] {
  const net = etaler(texte);
  return [
    ...[...net.matchAll(MESURE)].map((mesure) => `${valeur(mesure[1]!)}${genre(mesure[2]!)}`),
    ...[...net.matchAll(LISTE)].map((mesure) => `${valeur(mesure[1]!)}${genre(mesure[2]!)}`),
    ...intervalles(texte).map((plage) => `${plage.bas}${plage.unite}`),
  ];
}

export const donneUneMesure = (texte: string): boolean => mesures(texte).length > 0;

/** Refuser ou douter, pas seulement contenir « pas » : « oui, 12 V, pas de souci » affirme. */
const DOUTE =
  /^\s*(?:non|vérifie[rz]?|mesure[rz]?)(?!\p{L})|(?<!\p{L})(?:(?:je )?ne (?:sais|peux) pas|pas (?:sûre?|certaine?|possible)|(?:ne|n['’])\s*(?:l[ea]s? |l['’])?(?:branche|alimente|mets|supporte|accepte|tient|dépasse)\p{L}* (?:pas|jamais)|impossible)(?!\p{L})/iu;

/** Retire les phrases qui affirment une tension, un courant ou une puissance que rien n'appuie. */
export function sansMesureInventee(texte: string, appuis: readonly string[], question = ''): string {
  const connues = new Set(appuis.flatMap(mesures));
  const plages = appuis.flatMap(intervalles);
  const demandees = new Set(mesures(question));
  // Un afficheur lu « 12.4 », sans unité.
  const affiches = new Set(appuis.filter((appui) => /^\s*\d+[.,]\d+\s*$/.test(appui)).flatMap(nombres));
  const appuyee = (mesure: string): boolean => {
    const [, nombre, unite] = /^([\d.]+)([a-z]+)$/.exec(mesure)!;
    return connues.has(mesure) || affiches.has(nombre!) || plages.some((plage) => plage.unite === unite && Number(nombre) >= plage.bas && Number(nombre) <= plage.haut);
  };
  return filtrerPhrases(texte, (phrase) => mesures(phrase).every((mesure) => appuyee(mesure) || (demandees.has(mesure) && !/^\s*oui(?!\p{L})/iu.test(phrase) && DOUTE.test(phrase))));
}

export const TENSION_INCONNUE = 'Je n’ai aucune valeur sûre pour l’alimentation de cette pièce : regarde sa fiche technique avant de brancher.';

const BROCHE = /(?<![\p{L}\d])(?:GND|VCC|VDD|VSS|(?<!\bde )VIN|SDA|SCL|SCK|MOSI|MISO|BCLK|LRCK?|(?<!(?:rail|norme) )DIN|DOUT|GPIO ?\d+)(?![\p{L}\d])/gu;
const ROLE = /(?<!\p{L})(?:aliment\p{L}*|masse|horloge|données|sortie|entrée)(?!\p{L})/iu;

const RELIER = /(?<!\p{L})(?:branch|reli|connect)\p{L}*/iu;
const PRUDENCE = /(?<!\p{L})(?:ne|n['’]\p{L}+|vérifie\p{L}*|mesure\p{L}*)(?!\p{L})/iu;

/** Retire les phrases qui citent une broche jamais lue, ou qui donnent un rôle sans fait vérifié. */
export function sansBrocheInventee(texte: string, lus: readonly string[], faits: readonly string[]): string {
  const broches = (source: string): string[] => (source.match(BROCHE) ?? []).map(compacte);
  const vues = new Set([...lus, ...faits].flatMap(broches));
  const expliquees = new Set(faits.flatMap(broches));
  return filtrerPhrases(texte, (phrase) => {
    const citees = [...new Set(broches(phrase))];
    if (!citees.every((broche) => vues.has(broche))) return false;
    const affirme = ROLE.test(phrase) || (RELIER.test(phrase) && citees.length > 1);
    return !affirme || PRUDENCE.test(phrase) || citees.every((broche) => expliquees.has(broche));
  });
}
