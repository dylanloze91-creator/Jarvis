import { toPhrase } from '../pensebete/phrase.js';

/**
 * Carte 04m — se reprendre au milieu d'une phrase : « à 18 heures, non, plutôt à 19 heures », « mets du métal, euh
 * non, de la soul ».
 *
 * Les règles rapides (sans modèle) lisaient la phrase telle quelle et agissaient sur la **première** valeur. Première
 * méthode essayée : récrire la phrase par règles (une heure à la place d'une heure, un groupe à la place d'un groupe).
 * Abandonnée après relecture : sur 139 phrases neuves, 16 étaient récrites de travers (intitulé perdu, « demain »
 * perdu, mauvais nombre remplacé). Une phrase mal récrite agit de travers sans que rien ne le montre.
 *
 * Méthode gardée : **repérer** qu'il y a peut-être une reprise, largement, et alors ne laisser aucune règle rapide
 * agir : la phrase entière va au modèle de l'équipe, qui a les mêmes outils et comprend ces phrases (examen 04j).
 * Se tromper en repérant une reprise qui n'en est pas une (« mets la chanson Pardon ») coûte une seconde, pas une
 * action fausse.
 *
 * Une seule récriture reste, parce que l'atelier 3D n'a pas de modèle pour ce cas : un seul nombre écrit en chiffres
 * avant, un seul après (« largeur 50, ou plutôt 55 », « mets le volume à 30, non, 45 »).
 */
export type Reprise = { kind: 'corrigee'; text: string } | { kind: 'reprise' };

/** Dit quand la phrase contient une reprise et que seule une règle sans modèle pouvait la traiter. */
export const REPRISE_A_REDIRE = 'Tu t’es repris en cours de phrase, et je ne veux pas me tromper de valeur. Redis-le-moi d’un trait.';

/** Ce qui peut annoncer une reprise, au milieu d'une phrase. */
const MARQUE =
  / (?:non|nan|plutot|pardon|finalement|enfin|en fait|oups|oula|zut|mince|attends|correction|desole|desolee|excuse moi|excusez moi|je rectifie|je corrige|je me suis trompe|je me suis trompee|je me trompe|ou bien|ou mieux|ou alors|je veux dire|je voulais dire|que je voulais|au temps pour moi|c est a dire|euh|heu|hum) /g;
/** « mets du métal, de la soul plutôt » : la marque en fin de phrase. */
const MARQUE_FIN = / (?:plutot|finalement|en fait|pardon|je veux dire|je voulais dire)$/;
/**
 * Sans aucune marque : la phrase finit, après une virgule, par un nombre que seuls quelques mots séparent de la
 * virgule (« mets le volume à 30, 45 », « un minuteur de 10 minutes, mettons 12 »), alors qu'un nombre a déjà été dit.
 * Sauf si ces mots continuent une liste de cotes (« largeur 50, hauteur 30 », « 80, 60 et 40 »).
 */
const FIN_NOMBRE = /,\s*((?:[^\s,\d]+\s+){0,3})\d+(?:[.,]\d+)?(?:\s*[^\s,\d]+)?\s*[.!]?$/;
const SUITE_DE_LISTE = /^(?:(?:et|par|sur|x|puis|de|d|a|la|le|les|un|une|largeur|longueur|hauteur|profondeur|epaisseur|diametre|rayon|cote|cotes|trou|trous|paroi|parois|fond|jeu|angle|volume|a|pour|dans|vers|avec)\s+)*$/;
/** Un nombre écrit en lettres, ou une fraction d'heure : la récriture ne s'y risque pas. */
const EN_LETTRES = /\b(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|quart|demie?|midi|minuit)\b/;
/** La reprise la plus simple : après la marque, un seul nombre en chiffres, avec ou sans son unité. */
const NOMBRE_SEUL = /^(\d+(?:[.,]\d+)?)(?: ?([a-z%°]{1,12}))?$/;

/** La phrase contient-elle peut-être une reprise ? `null` : non, elle ne change pas. */
export function lireReprise(said: string): Reprise | null {
  const phrase = toPhrase(said);
  const plain = ` ${phrase.plain} `;
  const marques = [...plain.matchAll(MARQUE)].filter((m) => {
      const avant = plain.slice(0, m.index).trim();
      const apres = plain.slice(m.index + m[0].length).trim();
      // Il faut quelque chose à reprendre, et quelque chose pour le remplacer.
      return avant.split(' ').length >= 2 && apres.length > 0;
    });
  if (marques.length === 0) {
    const mots = phrase.plain.split(' ').length;
    if (mots >= 3 && MARQUE_FIN.test(` ${phrase.plain}`)) return { kind: 'reprise' };
    const fin = FIN_NOMBRE.exec(said.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' '));
    if (fin && /\d/.test(said.slice(0, said.length - fin[0].length)) && !SUITE_DE_LISTE.test(fin[1] ?? '')) return { kind: 'reprise' };
    return null;
  }
  if (marques.length > 1) return { kind: 'reprise' };
  const m = marques[0]!;
  // `plain` a une espace devant : dans `phrase.plain`, ce qui précède finit à `m.index - 1`.
  // « …, ou plutôt », « …, euh non » : le petit mot d'avant la marque en fait partie.
  const avant = phrase.plain.slice(0, m.index - 1).replace(/(?: (?:ou|euh|heu|hum|ah|oh|bon|enfin|et|mais|ben|oula|ola|zut|mince))+$/, '');
  const fin = avant.length;
  const suite = phrase.plain
    .slice(m.index + m[0].length - 1)
    .replace(/^(?:(?:non|plutot|pas|pardon|en fait|finalement|c est|je veux dire|attends|euh|heu|mettons|disons) )+/, '')
    .replace(/ (?:s il te plait|stp|merci|jarvis)$/, '')
    .trim();
  const nombres = [...avant.matchAll(/(?<![a-z0-9.,])\d+(?:[.,]\d+)?(?![0-9])/g)];
  // « un trou de 8, ah non, de 10 » : le même petit mot devant les deux nombres.
  const devant = /^(de|a|pour|dans|sur|vers) /.exec(suite)?.[1];
  const memeDevant = devant !== undefined && nombres.length === 1 && avant.slice(0, nombres[0]!.index).endsWith(` ${devant} `);
  const seul = NOMBRE_SEUL.exec(memeDevant ? suite.slice(devant.length + 1) : suite);
  // Une question (« à 8 heures ou plutôt à 9 heures ? ») ne se récrit pas.
  if (!seul || nombres.length !== 1 || /\?\s*$/.test(said) || EN_LETTRES.test(avant)) return { kind: 'reprise' };
  const ancien = nombres[0]!;
  const apres = avant.slice(ancien.index + ancien[0].length);
  const unite = /^ ?([a-z%°]{1,12})(?![a-z])/.exec(apres)?.[1];
  // « 10 minutes, non, 12 » garde « minutes » ; « 90 secondes, non, 2 minutes » change d'unité : au modèle.
  if (seul[2] && seul[2] !== unite && seul[2].replace(/s$/, '') !== (unite ?? '').replace(/s$/, '')) return { kind: 'reprise' };
  const debut = phrase.original.slice(0, phrase.map[ancien.index]!);
  // « 6 heures et quart, non, 7 heures » : l'heure d'avant a une suite, la remplacer à moitié serait faux.
  if (/^ ?(?:h|heures?)(?: ?\d| et | moins )/.test(`${apres} `)) return { kind: 'reprise' };
  const reste = phrase.original.slice(phrase.map[ancien.index + ancien[0].length - 1]! + 1, phrase.map[fin - 1]! + 1);
  return { kind: 'corrigee', text: `${debut}${seul[1]}${reste}`.replace(/[\s,;:]+$/, '').trim() };
}
