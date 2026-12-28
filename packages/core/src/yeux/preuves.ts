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

/** La même référence, à une lettre de fin près (« MAX98357 » et « MAX98357A »). */
function memeReference(a: string, b: string): boolean {
  const [court, long] = [compacte(a), compacte(b)].sort((x, y) => x.length - y.length) as [string, string];
  return court.length >= 4 && long.includes(court) && (long.length - court.length <= 2 || court.length >= 6);
}

/** Les références que cette relecture retrouve aussi. */
export function referencesRelues(references: readonly string[], relecture: readonly string[]): string[] {
  const lues = referencesLues(relecture, 40);
  // « ESP32 - S3 » relu en morceaux compte aussi.
  const tout = relecture.filter((texte) => !texte.includes('?')).map(compacte);
  return references.filter((reference) => lues.some((lue) => memeReference(lue, reference)) || tout.some((texte) => texte.includes(compacte(reference))));
}

/** Les références citées dans ces textes et que rien n'appuie. */
export const referencesSansPreuve = (textes: readonly string[], sures: readonly string[]): string[] =>
  referencesLues(textes, 20).filter((citee) => !sures.some((sure) => compacte(sure).includes(compacte(citee)) || memeReference(sure, citee)));

/** Retire les phrases qui citent une référence sans preuve. */
export const sansReferenceInventee = (texte: string, sures: readonly string[]): string => filtrerPhrases(texte, (phrase) => referencesSansPreuve([phrase], sures).length === 0);

const ELECTRONIQUE = /(?<!\p{L})(?:carte (?:électronique|mère|de développement|bleue|verte|rouge|noire|violette)|circuits?|puces?|composants?|modules?|capteurs?|broches?|microcontrôleurs?|ampli\p{L}*|soud\p{L}+|connecteurs?|régulateurs?)(?!\p{L})/iu;
const DEMANDE_IDENTITE = /(?<!\p{L})(?:c['’]est|ce sont|qu['’]est|quel(?:le)?s?|quoi|identifie|reconnais|référence|modèle|nom|sert|utilité|vois)(?!\p{L})/iu;

/** Une pièce électronique dont on demande ce que c'est ou comment la brancher : là, une erreur peut griller quelque chose. */
export const pieceABrancher = (question: string, vu: readonly string[]): boolean =>
  ELECTRONIQUE.test([question, ...vu].join(' ')) && (DEMANDE_IDENTITE.test(question) || questionElectrique(question));

/** La réponse quand la référence n'est pas lue de façon sûre. `surs` : les textes retrouvés à chaque lecture. */
export function reponseReferenceIllisible(surs: readonly string[]): string {
  const lu = surs.slice(0, 8);
  return [
    'Je vois une pièce électronique, mais je n’arrive pas à lire sa référence de façon sûre : mes lectures ne disent pas la même chose.',
    lu.length ? `Ce que je lis à chaque fois : ${lu.join(', ')}.` : '',
    'Je préfère ne pas te dire ce que c’est, ni comment l’alimenter. Reprends la photo de plus près et sans reflet, ou écris-moi la référence, et je chercherai.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Les textes de la première lecture retrouvés dans chaque relecture. */
export const textesSurs = (lus: readonly string[], relectures: readonly (readonly string[])[]): string[] =>
  relectures.length ? lus.filter((texte) => compacte(texte).length >= 2 && relectures.every((relecture) => relecture.some((relu) => compacte(relu) === compacte(texte)))) : [];

const SOURCE = "(?:sites?|sources?|recherches?|internet|web|bases?|fiches?|documentations?|datasheets?|fabricants?|constructeurs?|données)";
const ARTICLE = "(?:(?:les?|la|des|du|mes|ma|une?|plusieurs|ces|cette|différente?s)\\s+|l['’])?";
const SITE_VIDE = /(?:d['’]après|selon)\s+<[^>\n]{1,30}>[^,.;:!?\n]*[,:]?\s*/giu;
const SELON = new RegExp(`(?:d['’]après|selon)\\s+${ARTICLE}${SOURCE}(?!\\p{L})[^,.;:!?\\n]*[,:]?\\s*`, 'giu');
const SELON_SITE = /(?:d['’]après|selon)\s+(?:le site (?:de |d['’])?)?((?:[a-z0-9-]+\.)+[a-z]{2,6})(?![\p{L}\d])[^,.;:!?\n]*[,:]?\s*/giu;
const CONFIRME = new RegExp(`,\\s*(?:ce qui est |et )?(?:confirmée?s?|vérifiée?s?|validée?s?|trouvée?s?)\\s+(?:par|sur|avec|dans)\\s+${ARTICLE}${SOURCE}(?!\\p{L})[^,.;:!?\\n]*`, 'giu');
const PRETEND = new RegExp(
  `(?:(?:confirm|vérifi|valid)\\p{L}+\\s+(?:par|sur|avec|dans)\\s+${ARTICLE}${SOURCE}|(?<!\\p{L})(?:sur|dans) (?:internet|le web)|recherche (?:web|internet|en ligne)|(?:la|ma|une) recherche (?:confirme|indique|montre|dit)|j['’]ai (?:cherché|vérifié|consulté)|bases? de données|sites? (?:fiables?|web|officiels?))(?!\\p{L})`,
  'iu',
);
const NIE = /(?<!\p{L})(?:n['’]|ne |pas|rien|aucune?|sans)/iu;

const majuscule = (texte: string): string => texte.replace(/(^\s*(?:[-*•]\s*)?|[.!?]\s+)(\p{Ll})/gu, (_tout, avant: string, lettre: string) => avant + lettre.toUpperCase());

/** Retire ce qui prétend venir d'une recherche qui n'a pas eu lieu. `sources` : les adresses vraiment gardées. */
export function sansSourceInventee(texte: string, sources: readonly string[]): string {
  const sites = sources.map((source) => siteDe(source).toLowerCase());
  const connu = (site: string): boolean => sites.some((vrai) => vrai === site.toLowerCase().replace(/^www\./, '') || vrai.endsWith(`.${site.toLowerCase()}`));
  const propre = texte
    .split('\n')
    .map((ligne) => {
      let suite = ligne.replace(SITE_VIDE, '').replace(SELON_SITE, (tout, site: string) => (connu(site) ? tout : ''));
      if (!sites.length) suite = suite.replace(SELON, '').replace(CONFIRME, '');
      return suite === ligne ? ligne : majuscule(suite.replace(/\s+([.,])/gu, '$1'));
    })
    .join('\n');
  return sites.length ? propre : filtrerPhrases(propre, (phrase) => !PRETEND.test(phrase) || NIE.test(phrase));
}

const MESURE = /(\d+(?:[.,]\d+)?)(?:\s*(?:à|-|–|et|ou)\s*(\d+(?:[.,]\d+)?))?\s*(?:v|volts?|ma|a|ampères?|milliampères?|w|watts?)(?![\p{L}\d])/giu;

/** Retire les phrases qui donnent une tension, un courant ou une puissance que rien n'appuie. */
export function sansMesureInventee(texte: string, appuis: readonly string[]): string {
  const connus = new Set(nombres(appuis.join(' ; ').replace(/(\d)v(\d)/giu, '$1.$2')));
  return filtrerPhrases(texte, (phrase) => [...phrase.matchAll(MESURE)].every((mesure) => nombres([mesure[1], mesure[2]].filter(Boolean).join(' ')).every((nombre) => connus.has(nombre))));
}
