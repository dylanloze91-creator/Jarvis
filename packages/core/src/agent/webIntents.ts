/**
 * Demandes de l'équipe Internet lues par règles (outils manquants, lot 3a, 24 décembre 2026) :
 * la météo et l'ouverture d'une page. Pur, sans modèle ; phrases pour et contre dans
 * `webIntents.test.ts`.
 *
 * Avant, seules les tournures connues de `detectCurrentInfoIntent` avaient un vrai relevé
 * Open-Meteo : « il pleut demain ? » ou « il va faire beau samedi ? » partaient en recherche web, et
 * « je prends un parapluie ? » n'avait rien. Dans une équipe, toute question de météo passe
 * maintenant par `meteo_lire`. Le chat sans chef d'orchestre ne change pas.
 */
import { findWhen } from '../pensebete/temps.js';
import { toPhrase } from '../pensebete/phrase.js';
import { extractCity } from './currentInfo.js';
import { foldRequest, order } from './teamIntents.js';

export const WEATHER_TOOL = 'meteo_lire';
export const OPEN_PAGE_TOOL = 'page_ouvrir';
export const NEWS_TOOL = 'actualites_lire';

/* ------------------------------------------------------------------ */
/* Météo                                                               */
/* ------------------------------------------------------------------ */

export type WeatherPart = 'matin' | 'apres-midi' | 'soir' | 'nuit';

export interface WeatherWhen {
  /** Jours à dire, à partir d'aujourd'hui (0). Vide : trop loin, ou déjà passé. */
  days: number[];
  part?: WeatherPart;
  /** Aucun jour dit, ou « maintenant » : le temps qu'il fait d'abord. */
  now: boolean;
}

export interface WeatherRequest {
  /** La ville dite. Absente : le lieu « Chez moi ». */
  city?: string;
  /** Une région ou un pays (« en Bretagne ») : il faut une ville. */
  region?: string;
  when: WeatherWhen;
}

/** Open-Meteo donne quatorze jours. */
export const WEATHER_DAYS = 14;

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = 'janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre';

const DAY_WORD = `(?:aujourd'hui|demain|apres-demain|ce (?:matin|soir|week-?end)|cet apres-midi|cette (?:nuit|semaine)|maintenant|en ce moment|dehors|${WEEKDAYS.join('|')}|noel|le week-?end|la semaine)`;

const FORECAST = new RegExp(
  `(?<![a-z])(?:meteo|previsions? (?:du temps|de la semaine|pour (?:${DAY_WORD}|la semaine|les prochains jours)|de demain|du week-?end))(?![a-z])`,
  'u',
);
const WHAT_WEATHER = new RegExp(
  `(?:quels? (?:temps|tant|tan) (?:il )?(?:fait|fais|va|fera|on aura|aura-t-on|est-ce|(?:pour )?${DAY_WORD})|il (?:fait|fera|va faire) quel (?:temps|tant)|(?:temps|tant) (?:fait-il|fera-t-il|va-t-il faire|qu'il (?:fait|fera|va faire))|le temps (?:dehors|pour ${DAY_WORD}))(?![a-z])`,
  'u',
);
const FALLS = "(?:pleut|pleuvoir|pleuvra|pleuve|pleuvra-t-il|neige|neiger|neigera|gele|geler|gelera|grele|greler)(?![a-z])";
const RAIN = new RegExp(`(?<![a-z])(?:il|t-il|va|risque|risque-t-il)(?: [a-z']+){0,3} ${FALLS}|(?<![a-z])(?:pleut|neige|gele)-t-il(?![a-z])|(?<![a-z])(?:pleuvra|neigera|gelera)-t-il(?![a-z])`, 'u');
const FEELS =
  /(?<![a-z])(?:il |ca |t-il )?(?:fait|fera|va faire|faire|fera-t-il|fait-il)(?: (?:tres|trop|vraiment|un peu|assez|plutot|super|encore|si|plus))? (?:froid|chaud|beau|bon|moche|gris|doux|frais|humide|mauvais|soleil|nuageux)(?![a-z])/u;
const HOW_MANY = new RegExp(
  `(?:combien de degres?|quelle (?:est la )?temperature|il fait combien(?= ?(?:\\?|$|dehors|aujourd'hui|demain|a |ce (?:soir|matin|week)|en ce |la(?: |$)))|la temperature (?:exterieure|dehors|de demain|d'aujourd'hui|prevue)|temperature (?:exterieure|dehors))`,
  'u',
);
const SKY =
  /(?<![a-z])(?:y aura|y aura-t-il|y avoir|y a|y a-t-il|on aura|aura|avoir|aurons)(?: [a-z']+){0,3}(?: |')(?:vent|orages?|neige|pluie|soleil|verglas|brouillard|gel|averses|tempete|canicule|grele)(?![a-z])/u;
const CLOTHES =
  /(?<![a-z])(?:prends?|prendre|prenne|besoin|faut|faudra|mets|mettre|mette|sors|sortir|emporte|emporter|emmene|utile)(?: [a-z']+){0,5} (?:parapluie|parapluies|manteau|k-?way|impermeable|bonnet|echarpe|gants|creme solaire|lunettes de soleil)(?![a-z])/u;

/** Une vraie question, ou ce qui en tient lieu à la dictée (« il pleut demain »). « Il fait froid. » est une remarque. */
const ASKS = new RegExp(
  `\\?\\s*$|^(?:et |dis(?:-moi)? |tu sais |sais-tu )*(?:s'il |si |est-ce qu|va-t-il|fait-il|pleut-il|y a-t-il|y aura-t-il|faut-il|faudra-t-il|quel|combien|c'est quoi|je (?:prends|mets) un)|^(?:il|on|ca) (?:pleut|neige|gele|va|fera|aura|y aura|pleuvra|neigera)(?: [a-z']+){0,4} (?:demain|apres-demain|ce (?:soir|week-?end)|cette (?:nuit|semaine)|cet apres-midi|${WEEKDAYS.join('|')}|noel)(?![a-z])`,
  'u',
);

/** Un autre sujet, une autre équipe, ou le temps passé : personne ne lit la météo pour ça. */
const NOT_WEATHER =
  /(?<![a-z])(?:hier|avant-hier|faisait|pleuvait|neigeait|a (?:fait|plu|neige)|il y a (?:un|deux|trois|dix) (?:ans?|mois)|rappelle|rappelles|rappel|previens|alarme|reveil|minuteur|note|ajoute|liste|achete|acheter|acheter|laver|lavage|machine|recoudre|repare|reparer|ranger|taille|couleur|chanson|morceau|musique|playlist|film|livre|poeme|histoire|blague|dessine|image|photo|compare|difference|pourquoi|comment|definition|veut dire|bourse|ventes?|budget|croissance|appli(?:cation)?|site|ouvre|lance|installe)(?![a-z])/u;
/** La température d'autre chose que le dehors. */
const INDOORS =
  /(?<![a-z])(?:processeur|proc|cpu|gpu|carte|pc|ordi(?:nateur)?|four|buse|plateau|imprimante|filament|petg|pla|asa|abs|salon|chambre|cuisine|bureau|piece|maison|appartement|garage|frigo|congelateur|piscine|cuisson|cuire|cuis|ebullition|bout|fusion|corps|fievre|moteur|batterie|fahrenheit|kelvin|angle|robot|interieur|dedans|lave)(?![a-z])/u;
/** « Il fait froid en janvier à Oslo ? » : le climat, pas le temps qu'il fera. */
const CLIMATE = new RegExp(`(?<![a-z])(?:en (?:${MONTHS}|ete|hiver|automne|general|moyenne)|au (?:printemps|mois)|l'(?:ete|hiver)|toute l'annee|d'habitude|souvent)(?![a-z])`, 'u');

const PARTS: ReadonlyArray<[RegExp, WeatherPart]> = [
  [/(?<![a-z])(?:apres-midi|aprem|apres midi)(?![a-z])/u, 'apres-midi'],
  [/(?<![a-z])(?:soir|soiree)(?![a-z])/u, 'soir'],
  [/(?<![a-z])nuit(?![a-z])/u, 'nuit'],
  [/(?<![a-z])(?:matin|matinee)(?![a-z])/u, 'matin'],
];

function range(from: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => from + index).filter((day) => day >= 0 && day < WEATHER_DAYS);
}

function daysBetween(now: Date, date: Date): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime();
  return Math.round((new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime() - start) / 86_400_000);
}

/** Le ou les jours dits (« demain matin », « ce week-end », « le 28 décembre »), pour la météo. */
export function weatherWhen(text: string, now: Date): WeatherWhen {
  const said = foldRequest(text).replace(/week end|weekend|ouiquende|wikend/gu, 'week-end').replace(/apres demain/gu, 'apres-demain');
  const part = PARTS.find(([pattern]) => pattern.test(said))?.[1];
  const at = (days: number[]): WeatherWhen => ({ days, now: false, ...(part ? { part } : {}) });
  const today = now.getDay();
  if (/apres-demain/u.test(said)) return at([2]);
  if (/(?<![a-z])demain(?![a-z])/u.test(said)) return at([1]);
  if (/week-end/u.test(said)) {
    // Samedi ou dimanche : le week-end en cours, sauf « le week-end prochain ».
    const next = /week-end prochain|prochain week-end/u.test(said);
    if (today === 0) return at(next ? range(6, 2) : [0]);
    const saturday = 6 - today;
    return at(range(saturday + (next && today === 6 ? 7 : 0), 2));
  }
  if (/semaine prochaine/u.test(said)) return at(range(today === 0 ? 1 : 8 - today, 7));
  if (/(?<![a-z])(?:semaine|prochains jours|jours (?:a venir|qui viennent))(?![a-z])/u.test(said)) return at(range(0, 7));
  if (/(?<![a-z])noel(?![a-z])/u.test(said)) {
    const day = daysBetween(now, new Date(now.getFullYear(), 11, 25));
    return at(day >= 0 && day < WEATHER_DAYS ? [day] : []);
  }
  const weekday = WEEKDAYS.findIndex((name) => new RegExp(`(?<![a-z])${name}(?![a-z])`, 'u').test(said));
  const dated = findWhen(toPhrase(text).plain, now);
  if (dated && dated.kind !== 'duree' && weekday < 0 && /(?<![a-z])(?:dans|le \d|le premier|le 1er)/u.test(said)) {
    const day = daysBetween(now, dated.at);
    return at(day >= 0 && day < WEATHER_DAYS ? [day] : []);
  }
  if (weekday >= 0) return at([(weekday - today + 7) % 7 || 7]);
  if (part || /aujourd'hui|tout a l'heure|journee/u.test(said)) return at([0]);
  return { days: [0], now: true };
}

/** « Lion » pour Lyon : les villes que la dictée écrit comme un mot courant. */
const MISHEARD_CITIES: Record<string, string> = { lion: 'Lyon', lions: 'Lyon', "l'île": 'Lille', mets: 'Metz', tour: 'Tours', renne: 'Rennes' };

const AFTER_WEATHER = /m[ée]t[ée]o (?:de |d'|à |a |pour |sur )?(\p{L}[\p{L}'-]{2,}(?:[- ](?:sur|en|les|le|la|du|de|des)[- ]\p{L}+)*)\s*[?.!]*$/iu;
const NOT_A_CITY = new RegExp(`^(?:${DAY_WORD}|chez|ici|la|le|les|du|de|des|jour|jours|semaine|soir|matin|nuit|france|merci|stp|svp|jarvis|moi|week-?end|locale|exterieure?|marine|agricole|prochaine?)$`, 'u');
/** Complété par la réponse à « Pour quel endroit ? ». */
const COMPLETED = /\(précision\s*:\s*(?:à |a |pour |sur )?([^)]+)\)\s*$/iu;
const REGION = /(?:^|\s)(?:en|au|aux|dans (?:le|la|les|l['’]))\s?(\p{Lu}[\p{L}'-]+(?:[- ]\p{Lu}[\p{L}'-]+)*)/u;

/** Les villes qu'une dictée peut écorcher (« nente » pour Nantes) : retrouvées à l'oreille, jamais devinées autrement. */
export const HEARD_CITIES: readonly string[] = [
  'Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Montpellier', 'Strasbourg', 'Bordeaux', 'Lille', 'Rennes', 'Reims',
  'Toulon', 'Saint-Étienne', 'Le Havre', 'Grenoble', 'Dijon', 'Angers', 'Nîmes', 'Villeurbanne', 'Clermont-Ferrand', 'Brest', 'Tours',
  'Amiens', 'Limoges', 'Annecy', 'Perpignan', 'Metz', 'Besançon', 'Orléans', 'Rouen', 'Mulhouse', 'Caen', 'Nancy', 'Avignon', 'Poitiers',
  'La Rochelle', 'Bayonne', 'Biarritz', 'Cannes', 'Antibes', 'Calais', 'Dunkerque', 'Valence', 'Troyes', 'Lorient', 'Quimper', 'Vannes',
  'Chambéry', 'Colmar', 'Bourges', 'Le Mans', 'Niort', 'Cherbourg', 'Béziers', 'Narbonne', 'Carcassonne', 'Ajaccio', 'Bastia', 'Bruxelles', 'Genève',
];

/** Ce qu'on entend d'un nom : « nente » et « Nantes » donnent la même chose. */
export function cityByEar(name: string): string {
  return foldRequest(name)
    .replace(/[^a-z]+/gu, '')
    .replace(/ph/gu, 'f')
    .replace(/qu|ck|k/gu, 'c')
    .replace(/y/gu, 'i')
    .replace(/e?au/gu, 'o')
    .replace(/[ae][nm](?=[^aeiounm]|$)/gu, 'an')
    .replace(/(.)\1/gu, '$1')
    .replace(/(?<=.{3})(?:[estdxzg]+)$/u, '');
}

/** La ville entendue. Deux villes au même son (Caen, Cannes) : aucune, le nom dit est cherché tel quel. */
function heardCity(name: string): string | undefined {
  const exact = HEARD_CITIES.find((city) => foldRequest(city) === foldRequest(name));
  if (exact) return exact;
  const alike = HEARD_CITIES.filter((city) => cityByEar(city) === cityByEar(name));
  return alike.length === 1 ? alike[0] : undefined;
}

/** « à nente », « a lil » : le mot qui suit « à », « vers » ou « sur ». */
const AFTER_A = /(?:^|[ ,])(?:a|vers|sur) ([a-z][a-z'-]{2,})/gu;
/** « il y a », « on a » : le verbe avoir, pas « à ». */
const HAS = /(?:^|[^a-z])(?:y|il|elle|on|ca|tu|qui)$/u;
const NOT_A_PLACE =
  /^(?:peu|quel(?:le)?s?|ton|mon|son|votre|notre|leur|midi|minuit|partir|priori|nouveau|part|cote|propos|cause|fond|plus|peine|verse|exterieur|interieur|heure|travers|proximite|domicile|droite|gauche|pied|velo|moto|internet|google|jamais|toute?|tous|beaucoup|trop|combien|suivre|prevoir|venir|voir|savoir|attendre|craindre|court|long|terme|mesure|moitie|base|fait|place|maison|boulot|travail|bureau|route|terre|mer|montagne|campagne|plage|une?|cet?|cette|ces|laquelle|quoi|qui|tout)$/u;

/** Les mots tels qu'ils ont été dits, avec leurs accents et leurs majuscules. */
function asSaid(text: string, folded: string): string {
  const said = text.normalize('NFC').split(/[^\p{L}'’-]+/u).filter(Boolean);
  const count = folded.split(' ').length;
  for (let index = 0; index + count <= said.length; index += 1) {
    const words = said.slice(index, index + count).join(' ');
    if (foldRequest(words) === folded) return words;
  }
  return folded;
}

/** Un lieu dit que `extractCity` ne connaît pas : il doit être cherché, jamais remplacé par « chez toi ». */
function unknownPlace(text: string): string | undefined {
  const folded = foldRequest(text);
  for (const match of folded.matchAll(AFTER_A)) {
    const word = match[1]!;
    if (HAS.test(folded.slice(0, match.index)) || EMPTY_WORDS.test(word) || NOT_A_CITY.test(word) || NOT_A_PLACE.test(word)) continue;
    return asSaid(text, word);
  }
  return undefined;
}

/** La ville dite pour la météo, dictée comprise (« météo lyon », « à lion », « a nente »). */
export function weatherCity(text: string): string | undefined {
  const completed = COMPLETED.exec(text)?.[1]?.trim();
  if (completed) return weatherCity(`météo à ${completed}`) ?? completed;
  const known = extractCity(text) ?? AFTER_WEATHER.exec(text)?.[1];
  const isPlace = (name: string): boolean => !NOT_A_CITY.test(foldRequest(name)) && !NOT_A_PLACE.test(foldRequest(name).split(' ')[0]!);
  const found = known && isPlace(known) ? known : unknownPlace(text);
  if (!found) return undefined;
  const heard = MISHEARD_CITIES[found.toLowerCase()] ?? heardCity(found);
  return heard ?? found.charAt(0).toLocaleUpperCase('fr-FR') + found.slice(1);
}

/** Une question de météo, avec son lieu et son jour. `null` : ce n'en est pas une. */
export function weatherRequest(text: string, now: Date = new Date()): WeatherRequest | null {
  const said = foldRequest(text).replace(/week end|weekend/gu, 'week-end').replace(/apres demain/gu, 'apres-demain');
  if (!said || NOT_WEATHER.test(said)) return null;
  const forecast = FORECAST.test(said);
  const outside = !INDOORS.test(said) || /(?<![a-z])(?:dehors|exterieure?)(?![a-z])/u.test(said);
  const when = weatherWhen(text, now);
  const climate = CLIMATE.test(said) && when.now;
  const asked =
    forecast ||
    (!climate && outside && WHAT_WEATHER.test(said)) ||
    (!climate && outside && HOW_MANY.test(said)) ||
    (!climate && outside && ASKS.test(said) && (RAIN.test(said) || FEELS.test(said) || SKY.test(said) || CLOTHES.test(said)));
  if (!asked) return null;
  const city = weatherCity(text);
  const region = city ? undefined : REGION.exec(text)?.[1];
  return { when, ...(city ? { city } : {}), ...(region && !/^(?:No[ëe]l|Jarvis)$/u.test(region) ? { region } : {}) };
}

const DAY_SAID = new RegExp(
  `(?<![a-z])(?:apres-demain|demain|aujourd'hui|ce (?:matin|soir|midi|week-end)|cet apres-midi|cette (?:nuit|semaine)|la semaine prochaine|(?:le )?week-end(?: prochain)?|(?:${WEEKDAYS.join('|')})(?: prochain)?|(?:a |le jour de )?noel|dans (?:\\d+|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix) jours|le (?:\\d{1,2}|premier|1er) (?:${MONTHS}))(?: (?:matin|midi|soir|apres-midi|dans la (?:matinee|soiree|nuit)))?(?![a-z])`,
  'u',
);
const FOLLOWS = /^(?:(?:et|ok|alors|du coup|sinon|mais|bon|pareil|meme chose|la meme(?: chose)?|puis|la meteo|le temps|pour|jarvis)(?:[ ,]+|$))+/u;

export interface WeatherFollowUp extends WeatherRequest {
  /** Le jour, en mots (« demain », « samedi soir ») : celui de la phrase, sinon celui d'avant. Vide : maintenant. */
  day: string;
}

/** « samedi soir », « dans trois jours » : les mots du jour, pour l'outil. */
function sayDay(text: string): string {
  const said = foldRequest(text).replace(/week end|weekend/gu, 'week-end').replace(/apres demain/gu, 'apres-demain');
  return (DAY_SAID.exec(said)?.[0] ?? '').replace(/apres-/gu, 'après-').replace(/noel/gu, 'Noël');
}

/**
 * « Et à Lille ? », « et samedi ? » juste après une question de météo : la même question, ailleurs ou
 * un autre jour (24 décembre 2026 : l'équipe Internet inventait les degrés trois fois sur trois).
 * `before` : les demandes d'avant, la plus récente en dernier. `null` : autre chose.
 */
export function weatherFollowUp(text: string, before: readonly string[], now: Date = new Date()): WeatherFollowUp | null {
  const previous = before.at(-1);
  if (!previous || weatherRequest(text, now) !== null) return null;
  const asked = weatherRequest(previous, now);
  const earlier: WeatherFollowUp | null = asked ? { ...asked, day: sayDay(previous) } : weatherFollowUp(previous, before.slice(0, -1), now);
  if (!earlier) return null;
  const said = foldRequest(text).replace(/week end|weekend/gu, 'week-end').replace(/apres demain/gu, 'apres-demain').replace(/[ .!?]+$/u, '');
  if (!FOLLOWS.test(said) && !/\?\s*$/u.test(text)) return null;
  const day = sayDay(text);
  const rest = said.replace(FOLLOWS, '').replace(DAY_SAID, ' ').replace(/\s+/gu, ' ').trim();
  const [, preposition, where = ''] = /^((?:a|au|aux|en|sur|vers|pour) )?([a-z][a-z' -]*)?$/u.exec(rest) ?? [];
  // Un lieu, un jour, ou les deux, et rien d'autre : « et la bourse ? », « et tu fais quoi ? » n'en sont pas.
  if (rest ? !where : !day) return null;
  if (where && heardCity(where) === undefined) {
    const first = where.split(' ')[0]!;
    const named = preposition !== undefined || /\s\p{Lu}[\p{L}'’-]+[\s.!?]*$/u.test(text);
    if (!named || where.split(' ').length > 4 || EMPTY_WORDS.test(first) || NOT_A_PLACE.test(first)) return null;
  }
  const city = where ? (weatherCity(`météo à ${asSaid(text, where)}`) ?? asSaid(text, where)) : earlier.city;
  const words = day || earlier.day;
  return {
    when: day ? weatherWhen(day, now) : earlier.when,
    day: words,
    ...(city ? { city } : {}),
    ...(!city && earlier.region ? { region: earlier.region } : {}),
  };
}

const EMPTY_WORDS =
  /^(?:l|la|le|les|un|une|des|du|de|d|et|a|au|en|il|t|y|on|je|tu|me|moi|ma|mon|ca|c|est|ce|cet|cette|que|qu|quel|quelle|quoi|s|si|va|fait|fais|fera|faire|fasse|dis|donne|sais|veux|voudrais|peux|dire|plait|te|stp|merci|bon|alors|la|oui|non|dehors|chez|ici|temps|tant|meteo|previsions?|temperature|degres?|combien|pour|dans|prochains?|prochaine|jours?|semaine|matin|midi|apres|soir|nuit|journee|demain|aujourd|hui|maintenant|moment|week|end|jarvis|pleut|pleuvoir|neiger|froid|chaud|beau|vent|pluie|neige|soleil|orages?|parapluie|manteau|prends|prendre|mettre|faut|risque|encore|bien|tres|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|regarde|aura|avoir|precision|jour|exterieure?)$/u;

/** « Quel temps fait-il demain ? » : aucun lieu dans la phrase, même détourné (« la capitale de l'Italie »). */
export function saysNoPlace(text: string): boolean {
  return foldRequest(text)
    .split(/[^a-z0-9]+/u)
    .filter(Boolean)
    .every((word) => EMPTY_WORDS.test(word) || /^\d+$/u.test(word));
}

/* ------------------------------------------------------------------ */
/* Titres de l'actualité                                               */
/* ------------------------------------------------------------------ */

/** « Les zactus », « les titres du jour », « les titres sur l'espace ». */
const HEADLINES =
  /(?<![a-z])(?:z?actus|z?actualites|(?:gros |grands )?titres (?:de l'actu(?:alite)?|de la presse|du (?:jour|matin|soir)|des (?:journaux|infos)|d'aujourd'hui|sur (?:le |la |les |l'|un |une )?[a-z]))/u;
const WANTS_HEADLINES =
  /^(?:(?:stp|bon|alors|dis|jarvis|et) )*(?:(?:les|des|quels? sont les|c'est quoi les|il y a quoi (?:dans|comme)(?: les)?) |(?:(?:tu peux |peux[- ]tu |vas-y )?(?:me |m')?(?:donner?|dire?|dis|lis|lire|raconter?|montrer?|afficher?|resumer?|cherche|chercher|trouve|trouver)(?:[- ]moi)? ))/u;
/** Les titres d'autre chose : un album, un livre, un dossier. */
const OTHER_TITLES = /(?<![a-z])(?:albums?|playlists?|spotify|deezer|morceaux?|chansons?|musiques?|artistes?|livres?|films?|series?|fichiers?|dossiers?|documents?|chapitres?|mes)(?![a-z])/u;

/**
 * Les titres du jour, dits autrement que ce que connaît `detectCurrentInfoIntent` (qui garde la
 * main, avec ses sources sous la réponse). `subject` : le sujet dit, sans son article.
 */
export function newsRequest(text: string): { subject?: string } | null {
  const said = foldRequest(text);
  if (!HEADLINES.test(said) || !WANTS_HEADLINES.test(said) || OTHER_TITLES.test(said)) return null;
  const subject = /(?:^|\s)(?:sur|concernant|à propos (?:de|du|des))\s+(?:l['’]|(?:le|la|les|un|une)\s+)?([^?.!]{2,80}?)(?:\s+(?:stp|svp|s['’]il te pla[iî]t))?\s*[?.!]*$/iu.exec(text.trim())?.[1]?.trim();
  return subject ? { subject } : {};
}

/* ------------------------------------------------------------------ */
/* Ouvrir une page                                                     */
/* ------------------------------------------------------------------ */

export interface KnownSite {
  label: string;
  url: string;
  /** Ce qui le nomme dans la phrase mise à plat (`foldRequest`). */
  said: string;
  /** Aussi un programme, ou un service d'une autre équipe : il faut « le site », « la page »… */
  needsSite?: true;
}

/** Les sites que Jarvis connaît par leur nom. Aucun autre nom n'est transformé en adresse. */
export const KNOWN_SITES: readonly KnownSite[] = [
  { label: 'YouTube', url: 'https://www.youtube.com/', said: 'you ?tube|youtoube|iou ?tube' },
  { label: 'Google Maps', url: 'https://www.google.com/maps', said: '(?:google|gougueul|gougle) maps?|google mape?s?' },
  { label: 'Google Actualités', url: 'https://news.google.com/', said: 'google (?:actualites?|news)' },
  { label: 'Google Traduction', url: 'https://translate.google.com/', said: 'google (?:traduction|trad|translate)' },
  { label: 'Gmail', url: 'https://mail.google.com/', said: 'gmail', needsSite: true },
  { label: 'Google Agenda', url: 'https://calendar.google.com/', said: 'google (?:agenda|calendar)', needsSite: true },
  { label: 'Google Drive', url: 'https://drive.google.com/', said: 'google drive', needsSite: true },
  { label: 'Google', url: 'https://www.google.com/', said: 'google|gougueul' },
  { label: 'Wikipédia', url: 'https://fr.wikipedia.org/', said: 'wikipedia|wiki ?pedia|wikipedi' },
  { label: 'Amazon', url: 'https://www.amazon.fr/', said: 'amazone?' },
  { label: 'Leboncoin', url: 'https://www.leboncoin.fr/', said: 'le ?bon ?coin' },
  { label: 'eBay', url: 'https://www.ebay.fr/', said: 'e-?bay|i-?bay' },
  { label: 'AliExpress', url: 'https://fr.aliexpress.com/', said: 'ali ?express' },
  { label: 'Vinted', url: 'https://www.vinted.fr/', said: 'vinted' },
  { label: 'Cdiscount', url: 'https://www.cdiscount.com/', said: 'c ?discount' },
  { label: 'LDLC', url: 'https://www.ldlc.com/', said: 'ldlc' },
  { label: 'Facebook', url: 'https://www.facebook.com/', said: 'face ?book' },
  { label: 'Instagram', url: 'https://www.instagram.com/', said: 'instagram|insta' },
  { label: 'X', url: 'https://x.com/', said: 'twitter' },
  { label: 'TikTok', url: 'https://www.tiktok.com/', said: 'tik ?tok' },
  { label: 'Reddit', url: 'https://www.reddit.com/', said: 'reddit' },
  { label: 'LinkedIn', url: 'https://www.linkedin.com/', said: 'linked ?in' },
  { label: 'Pinterest', url: 'https://www.pinterest.fr/', said: 'pinterest' },
  { label: 'Twitch', url: 'https://www.twitch.tv/', said: 'twitch' },
  { label: 'GitHub', url: 'https://github.com/', said: 'git ?hub' },
  { label: 'Hugging Face', url: 'https://huggingface.co/', said: 'hugging ?face' },
  { label: 'ChatGPT', url: 'https://chatgpt.com/', said: 'chat ?gpt', needsSite: true },
  { label: 'Claude', url: 'https://claude.ai/', said: 'claude', needsSite: true },
  { label: 'Printables', url: 'https://www.printables.com/', said: 'printables?|printabeul' },
  { label: 'MakerWorld', url: 'https://makerworld.com/', said: 'maker ?world' },
  { label: 'Thingiverse', url: 'https://www.thingiverse.com/', said: 'thingiverse|singiverse' },
  { label: 'Météo-France', url: 'https://meteofrance.com/', said: 'meteo[ -]?france' },
  { label: 'Le Monde', url: 'https://www.lemonde.fr/', said: 'le monde', needsSite: true },
  { label: 'Franceinfo', url: 'https://www.francetvinfo.fr/', said: 'france ?info' },
  { label: 'L’Équipe', url: 'https://www.lequipe.fr/', said: "l'equipe", needsSite: true },
  { label: 'SNCF Connect', url: 'https://www.sncf-connect.com/', said: '(?:sncf|es+en+e?cee?f+e?)(?:[ -]?connect)?' },
  { label: 'impots.gouv.fr', url: 'https://www.impots.gouv.fr/', said: 'impots?(?:[. ]gouv(?:[. ]fr)?)?', needsSite: true },
  { label: 'Ameli', url: 'https://www.ameli.fr/', said: "ameli|(?:l'assurance maladie|la secu(?:rite sociale)?)", needsSite: true },
  { label: 'CAF', url: 'https://www.caf.fr/', said: 'caf', needsSite: true },
  { label: 'France Travail', url: 'https://www.francetravail.fr/', said: 'france travail|pole emploi', needsSite: true },
  { label: 'Service-public.fr', url: 'https://www.service-public.fr/', said: 'service[ -]public', needsSite: true },
  { label: 'La Poste', url: 'https://www.laposte.fr/', said: 'la poste', needsSite: true },
  { label: 'Doctolib', url: 'https://www.doctolib.fr/', said: 'docto ?lib' },
  { label: 'Marmiton', url: 'https://www.marmiton.org/', said: 'marmiton' },
  { label: 'Allociné', url: 'https://www.allocine.fr/', said: 'allo ?cine' },
  { label: 'Netflix', url: 'https://www.netflix.com/', said: 'netflix', needsSite: true },
  { label: 'Spotify', url: 'https://open.spotify.com/', said: 'spotify', needsSite: true },
  { label: 'Discord', url: 'https://discord.com/app', said: 'discorde?', needsSite: true },
  { label: 'Deezer', url: 'https://www.deezer.com/', said: 'deezer', needsSite: true },
  { label: 'WhatsApp', url: 'https://web.whatsapp.com/', said: "what'?s ?app", needsSite: true },
];

const TLD =
  'fr|com|org|net|io|eu|be|ch|ca|lu|de|uk|es|it|dev|app|ai|info|tv|me|gg|shop|gouv|paris|bzh|co|us|xyz|tech|store|online|news|studio|blog|wiki';
const DOMAIN = `(?:[\\p{L}\\d](?:[\\p{L}\\d-]*[\\p{L}\\d])?\\.)+(?:${TLD})(?![\\p{L}\\d-])`;
const ADDRESS = new RegExp(`(?:[a-z][a-z0-9+.-]*:\\/\\/[^\\s«»"<>]+|(?<![@\\p{L}\\d./-])(?:${DOMAIN}|\\d{1,3}(?:\\.\\d{1,3}){3}|localhost)(?::\\d+)?(?:\\/[^\\s«»"<>]*)?)`, 'giu');

const PAGE_WORD = /(?<![a-z])(?:sites?|pages?|liens?|onglets?|navigateur|internet|web|url|adresse|en ligne)(?![a-z])/u;
const OPENS = new RegExp(order("ouvre|ouvrir|ouvres|ouf|ouvrez|affiche|afficher|affiches|montre|montrer|montres|va|aller|vas|emmene|charge|lance|lancer|mets|mettre|clique|cliquer"), 'u');
/** « Va », « lance », « mets », « affiche » : trop larges sans le mot « site », « page » ou une adresse. */
const OPENS_PLAINLY = new RegExp(`${order('ouvre|ouvrir|ouvres|ouf|ouvrez')}|${order('va|aller|vas|emmene')}(?:[- ]moi)? (?:sur|a|voir) `, 'u');
const NOT_A_PAGE =
  /(?<![a-z])(?:bloque|debloque|bloquer|debloquer|bloques?|ferme|fermer|resume|resumer|lis|lire|traduis|telecharge|installe|installer|compare|pages? \d+ du|volume|musique|chanson|playlist|morceau|appli(?:cation)?|logiciel|programme|jeu|fichiers?|dossiers?|documents?|pdf|rappelle|note)(?![a-z])/u;
const ORDINALS: ReadonlyArray<[string, number]> = [
  ['premier|premiere|1er|1ere', 1],
  ['deuxieme|second|seconde|2e|2eme', 2],
  ['troisieme|3e|3eme', 3],
  ['quatrieme|4e|4eme', 4],
  ['cinquieme|5e|5eme', 5],
  ['sixieme|6e|6eme', 6],
  ['septieme|7e|7eme', 7],
  ['huitieme|8e|8eme', 8],
];
const LINKED = '(?:liens?|resultats?|articles?|actualites?|actus?|titres?|sources?|pages?|sites?|infos?|nouvelles?|annonces?|videos?)';

/** « lemonde point fr », « www point sncf tiret connect point com » : ce que la dictée écrit pour une adresse. */
function writtenAddress(text: string): string {
  return text
    .replace(new RegExp(`(?<=[\\p{L}\\d]) (?:point|poin|dot) (?=[\\p{L}\\d-]+(?: (?:point|poin|dot|tiret) |\\.)|(?:${TLD})(?![\\p{L}\\d]))`, 'giu'), '.')
    .replace(/(?<=\.[\p{L}\d-]+) slash (?=[\p{L}\d])/giu, '/')
    .replace(/(?<=[\p{L}\d]) tiret (?=[\p{L}\d-]+\.)/giu, '-');
}

/** Les adresses écrites dans un texte, telles quelles (sans la ponctuation de fin). */
export function addressesIn(text: string): string[] {
  return [...writtenAddress(text).matchAll(ADDRESS)].map((match) => match[0].replace(/[.,;:!?)\]}'’]+$/u, ''));
}

/** « lemonde.fr » → « https://lemonde.fr/ ». `null` : pas une adresse. */
export function toAddress(said: string): URL | null {
  const text = writtenAddress(said.trim());
  const whole = [...text.matchAll(ADDRESS)][0]?.[0];
  if (!whole || whole.length < text.replace(/[.,;:!?)\]}'’]+$/u, '').length) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//iu.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
}

function sitesIn(said: string): KnownSite[] {
  const site = PAGE_WORD.test(said);
  const found: KnownSite[] = [];
  let rest = said;
  for (const known of KNOWN_SITES) {
    const pattern = new RegExp(`(?<![a-z0-9])(?:${known.said})(?![a-z0-9])`, 'u');
    if (!pattern.test(rest) || (known.needsSite && !site)) continue;
    found.push(known);
    // « Google Maps » n'est pas aussi « Google ».
    rest = rest.replace(pattern, ' ');
  }
  return found;
}

/** « Le deuxième lien », « la première actualité », « le lien 3 » : le numéro dit. */
function ordinalLink(text: string): number | null {
  const said = foldRequest(text);
  for (const [words, number] of ORDINALS) {
    if (new RegExp(`(?<![a-z0-9])(?:${words})(?: ${LINKED})?(?![a-z])`, 'u').test(said) && new RegExp(`${LINKED}(?![a-z])|^(?:ouvre|affiche|montre)(?:-moi)? (?:le|la) (?:${words})\\s*[.!]*$`, 'u').test(said)) return number;
  }
  const numbered = new RegExp(`(?<![a-z])${LINKED} (?:numero |n° ?)?(\\d{1,2})(?!\\d)`, 'u').exec(said)?.[1];
  return numbered ? Number(numbered) : null;
}

/** Le numéro du lien voulu ; « ouvre l'article », « ce lien », sans numéro : le premier. */
export function saidLinkNumber(text: string): number | null {
  const ordinal = ordinalLink(text);
  if (ordinal !== null) return ordinal;
  const said = foldRequest(text);
  return new RegExp(`(?<![a-z])(?:ce|cette|le|la|l'|son) ?(?:lien|article|page)(?![a-z])`, 'u').test(said) && !addressesIn(text).length && !sitesIn(said).length ? 1 : null;
}

/** L'utilisateur demande-t-il d'ouvrir une page ? Sans ça, un texte lu sur Internet ne peut pas le faire. */
export function asksToOpenPage(text: string): boolean {
  const said = foldRequest(writtenAddress(text));
  const later = /(?<![a-z])(?:et|puis|ensuite) (?:ouvre|affiche|montre)(?:-(?:le|la|les|moi))?(?![a-z])/u.test(said);
  return OPENS.test(said) || later;
}

/** « Ouvre YouTube », « va sur lemonde.fr », « ouvre le premier lien » : l'équipe Internet, `page_ouvrir`. */
export function looksLikeOpenPage(text: string): boolean {
  const said = foldRequest(writtenAddress(text));
  if (!OPENS.test(said)) return false;
  if (addressesIn(text).length) return !/(?<![a-z])(?:bloque|debloque|ferme|resume|lis|telecharge)/u.test(said);
  if (NOT_A_PAGE.test(said)) return false;
  const page = PAGE_WORD.test(said);
  if (saidLinkNumber(text) !== null) return true;
  return sitesIn(said).length > 0 && (page || OPENS_PLAINLY.test(said));
}

/** « La page Wikipédia de Lyon » : ce qu'il faut y chercher. */
function wikipediaSubject(text: string): string | null {
  const match = /wiki ?p[ée]dia\s+(?:de la |de l['’]|du |des |de |d['’]|sur (?:la |le |les |l['’])?)([^?.!]{2,80})/iu.exec(text);
  return match?.[1]?.trim().replace(/\s+(?:stp|s['’]il te pla[iî]t|dans le navigateur|sur le pc)$/iu, '') || null;
}

const LINK = /https?:\/\/[^\s<>"«»)\]]+/giu;
const same = (url: string): string => url.replace(/[.,;:!?'’]+$/u, '').replace(/#.*$/u, '').replace(/\/$/u, '');

/** La ligne d'adresse d'un résultat de recherche ou d'un titre, telle que les outils l'écrivent. */
const LINK_LINE = /^\s*(?:lien|source|url)\s*:/iu;

/**
 * Le lien numéro `wanted` de chaque texte lu, du plus récent au plus ancien. S'il y a des listes de
 * résultats numérotés (« 2. … Lien : … »), elles seules comptent : ni un lien cité dans un extrait, ni
 * ceux d'une page lue ensuite.
 */
function numberedLinks(read: readonly string[], wanted: number): (string | null)[] {
  const lists: (string | null)[] = [];
  const others: (string | null)[] = [];
  for (const text of [...read].reverse()) {
    const listed = new Map<number, string>();
    const all: string[] = [];
    let current: number | null = null;
    for (const line of text.split('\n')) {
      const head = /^\s*(?:- )?\[?(\d{1,2})[\].)]\s/u.exec(line)?.[1];
      if (head) current = Number(head);
      for (const match of line.matchAll(LINK)) {
        const url = match[0].replace(/[.,;:!?'’]+$/u, '');
        if (!all.includes(url)) all.push(url);
        if (current !== null && LINK_LINE.test(line) && !listed.has(current)) listed.set(current, url);
      }
    }
    if (listed.size) lists.push(listed.get(wanted) ?? null);
    else if (all.length) others.push(all[wanted - 1] ?? null);
  }
  return lists.length ? lists : others;
}

export type PageChoice =
  | { ok: true; url: string; label: string }
  /** `demande` : personne n'a demandé d'ouvrir ; `lien` : ce lien n'existe pas ; `schema` : pas une page web ; `cle` : identifiants dans l'adresse ; `inconnue` : ni dite, ni lue, ni un site connu. */
  | { ok: false; why: 'demande' | 'lien' | 'schema' | 'cle' | 'inconnue' };

/**
 * L'adresse à ouvrir. Elle vient de la phrase, d'un résultat lu dans les derniers échanges, ou de la
 * liste des sites connus : jamais de la tête du modèle. `said` : ce que le modèle a mis dans l'appel.
 */
export function choosePage(said: string, turn: { request: string; read: readonly string[] }): PageChoice {
  if (!asksToOpenPage(turn.request)) return { ok: false, why: 'demande' };
  const accept = (url: URL, label?: string): PageChoice => {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, why: 'schema' };
    if (url.username || url.password) return { ok: false, why: 'cle' };
    return { ok: true, url: url.toString(), label: label ?? url.hostname.replace(/^www\./u, '') };
  };
  // 1. L'adresse dite par l'utilisateur, telle qu'il l'a dite.
  const spoken = addressesIn(turn.request).map(toAddress).filter((url): url is URL => url !== null);
  if (spoken.length) {
    const wanted = toAddress(said);
    const host = (url: URL): string => url.hostname.replace(/^www\./u, '');
    return accept(spoken.find((url) => wanted && host(url) === host(wanted)) ?? spoken[0]!);
  }
  // 2. Un lien trouvé juste avant : par son numéro, ou recopié en entier.
  const number = saidLinkNumber(turn.request) ?? (/^\s*\d{1,2}\s*$/u.test(said) ? Number(said) : null);
  const copied = turn.read.flatMap((text) => [...text.matchAll(LINK)].map((match) => match[0])).find((url) => same(url) === same(said.trim()));
  // « Ouvre le deuxième » : un autre lien recopié par le modèle ne passe pas devant le numéro dit.
  const ordinal = ordinalLink(turn.request);
  const wrong = copied && ordinal !== null && !numberedLinks(turn.read, ordinal).some((link) => link && same(link) === same(copied));
  if (copied && !wrong) return accept(new URL(copied.replace(/[.,;:!?'’]+$/u, '')));
  const known = sitesIn(foldRequest(turn.request));
  if (number !== null && !known.length) {
    // Le résultat le plus récent qui a des liens : « le cinquième » d'une liste de trois n'existe pas.
    const link = numberedLinks(turn.read, number)[0];
    return link ? accept(new URL(link)) : { ok: false, why: 'lien' };
  }
  // 3. Un site connu, demandé par son nom.
  const plain = foldRequest(said);
  const site = known.find((candidate) => new RegExp(`(?<![a-z0-9])(?:${candidate.said})(?![a-z0-9])`, 'u').test(plain) || plain.includes(new URL(candidate.url).hostname.replace(/^www\./u, ''))) ?? known[0];
  if (!site) return { ok: false, why: 'inconnue' };
  const subject = site.label === 'Wikipédia' ? wikipediaSubject(turn.request) : null;
  if (subject) return accept(new URL(`https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(subject)}`), `Wikipédia, « ${subject} »`);
  return accept(new URL(site.url), site.label);
}

/* ------------------------------------------------------------------ */
/* L'ordre complet : rien d'autre dans la phrase (`directOrders.ts`)   */
/* ------------------------------------------------------------------ */

const PLAIN_PAGE = new RegExp(
  `${order('ouvre|ouvrir|ouvres|ouf|ouvrez|affiche|afficher|affiches|montre|montrer|montres|va|aller|vas|lance|lancer')}(?:[- ]moi)?(?: (?:sur|a|voir))? (.+)$`,
  'u',
);
const PAGE_OF = "(?:(?:la |le |l'|un |une )?(?:sites?|pages?(?: d'accueil)?|adresse|onglet)(?: (?:internet|web|officiel))?(?: (?:de la|de l'|du|des|de|d'))? ?)?(?:la |le |les |l')?";
const PAGE_TAIL = /(?: (?:dans|sur) (?:le |mon |l')?(?:navigateur|pc|ordi|ordinateur|ecran|internet))?(?: ?(?:s'il te plait|stp|svp|merci|maintenant|tout de suite))*[ .!?]*$/u;
const PLAIN_RANK = new RegExp(`^(?:(?:le |la |l')?(?:${ORDINALS.map(([words]) => words).join('|')})(?: ${LINKED})?|(?:le |la |l')?${LINKED} (?:numero |n° ?)?\\d{1,2})$`, 'u');

/** « Le deuxième résultat », « la troisième vidéo » peuvent être des fichiers : seulement si un lien a été lu. */
const NUMBERED_LINK = /(?<![a-z])(?:liens?|articles?|actualites?|actus?)(?![a-z])/u;

/**
 * « Ouvre YouTube », « va sur lemonde point fr », « ouvre le deuxième lien » et rien d'autre : ce
 * qu'il faut donner à `page_ouvrir`. `null` : il reste des mots, ou l'adresse n'est pas sûre. Un lien ou un
 * article dit par son numéro part toujours avec ce numéro : l'outil le prend dans ce qui vient d'être lu, ou
 * dit qu'il ne le retrouve pas. Le modèle, lui, inventait une adresse (mesure du 25 décembre 2026).
 */
export function plainPage(text: string, read: readonly string[] = []): string | null {
  if (!looksLikeOpenPage(text)) return null;
  const rest = PLAIN_PAGE.exec(foldRequest(writtenAddress(text)).replace(PAGE_TAIL, ''))?.[1]?.trim();
  if (!rest) return null;
  const sure = (adresse: string): string | null => (choosePage(adresse, { request: text, read }).ok ? adresse : null);
  const rank = ordinalLink(text);
  if (rank !== null) return PLAIN_RANK.test(rest) ? (NUMBERED_LINK.test(rest) ? String(rank) : sure(String(rank))) : null;
  const addresses = addressesIn(text);
  if (addresses.length) {
    const bare = rest.replace(new RegExp(`^${PAGE_OF}`, 'u'), '');
    const only = addresses.length === 1 && [rest, bare].includes(foldRequest(addresses[0]!));
    return only ? sure(addresses[0]!) : null;
  }
  const site = KNOWN_SITES.find((known) => new RegExp(`^${PAGE_OF}(?:${known.said})$`, 'u').test(rest));
  return site ? sure(site.label) : null;
}
