import { NUMBER_SOURCE, readNumber, toPhrase, type Phrase } from '../pensebete/phrase.js';

/**
 * Carte 04m — se reprendre au milieu d'une phrase : « à 18 heures, non, plutôt à 19 heures », « largeur 50, ou plutôt
 * 55 », « mets du métal, euh non, de la soul ».
 *
 * Les règles rapides lisaient la phrase telle quelle et agissaient sur la **première** valeur. Ici, avant elles, la
 * phrase est récrite comme si elle avait été dite d'un trait : ce qui suit « non » remplace, dans ce qui précède, la
 * seule chose **de la même sorte** (une heure par une heure, un nombre par un nombre, « de la soul » à la place de « du
 * métal », « à la liste B » à la place de « à la liste A »).
 *
 * Rien n'est deviné : s'il n'y a pas exactement une chose de la même sorte à remplacer, la phrase est dite `douteuse`,
 * et l'appelant ne laisse pas les règles rapides agir dessus. Une phrase sans reprise rend `null` et ne change pas.
 */
/** Dit quand la reprise n'est pas sûre et qu'une règle rapide allait agir. */
export const REPRISE_A_REDIRE = 'Tu t’es repris en cours de phrase, et je ne suis pas sûr de ce que tu veux garder. Redis-le-moi d’un trait.';

export type Reprise = { kind: 'corrigee'; text: string } | { kind: 'douteuse' };

const NOMBRE = NUMBER_SOURCE;
const HEURE = `(?:${NOMBRE} ?(?:h|heures?)(?: ?(?:et quart|et demie?|moins le quart|${NOMBRE}))?|midi(?: et (?:quart|demie?))?|minuit(?: et (?:quart|demie?))?)`;
const UNITES = 'mm|millimetres?|cm|centimetres?|m|metres?|minutes?|min|secondes?|heures?|jours?|degres?|pour cent|watts?|euros?|grammes?|g|kg|kilos?|litres?|fois|pourcent';
const ARTICLES: readonly string[][] = [
  ['du', 'de la', 'de l', 'des', 'un', 'une'],
  ['le', 'la', 'les', 'l'],
  ['mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'nos'],
  ['ce', 'cet', 'cette', 'ces'],
];
const PREPOSITIONS = ['a la', 'a l', 'au', 'aux', 'a', 'dans', 'sur', 'sous', 'pour', 'chez', 'avec', 'en', 'vers'];
/** Là où un groupe de mots s'arrête. */
const BORNE = / (?:a|au|aux|dans|sur|sous|pour|avec|chez|en|vers|par|quand|et|puis) /;
/** « Non, rien », « non, laisse tomber » : il annule, il ne remplace pas. */
const ANNULE = /^(?:rien|laisse|laisse tomber|annule|oublie|c est bon|tant pis|rien du tout|ne fais rien)$/;
/** « … non, des poires aussi » : il ajoute. */
const AJOUTE = / (?:aussi|en plus|egalement|avec)$/;
const HESITE = '(?:euh|heu|hum|ah|oh|enfin|bon|zut|mince|pardon|attends)';
/** Ce qui annonce une reprise. « Non » seul n'en est une qu'entre deux virgules, ou si une heure ou un nombre suit. */
const MARQUE = new RegExp(
  ` (?:((?:${HESITE} )+non(?: non)?|non (?:plutot|pas|pardon|en fait|finalement|je veux dire|attends)|ou plutot|je veux dire|je voulais dire|pardon|au temps pour moi)|(non))((?: (?:non|plutot|pas|pardon|en fait|finalement|c est|je veux dire|attends|euh|heu))*) `,
  'g',
);

interface Morceau {
  start: number;
  end: number;
}

function tous(source: string, text: string): Morceau[] {
  return [...text.matchAll(new RegExp(`(?<![a-z0-9])(?:${source})(?![a-z0-9])`, 'g'))].map((m) => ({ start: m.index, end: m.index + m[0].trimEnd().length }));
}

/** Le texte d'origine de `plain[start, end)`, ponctuation intérieure comprise. */
function origine(phrase: Phrase, start: number, end: number): string {
  if (end <= start) return '';
  return phrase.original.slice(phrase.map[start]!, phrase.map[end - 1]! + 1);
}

/** Remplace `plain[seg)` de ce qui précède par `neuf`, et rend la phrase d'origine ainsi corrigée. */
function remplacer(phrase: Phrase, fin: number, seg: Morceau, neuf: string): Reprise {
  const avant = seg.start > 0 ? phrase.original.slice(0, phrase.map[seg.start]!) : '';
  const apres = seg.end < fin ? phrase.original.slice(phrase.map[seg.end - 1]! + 1, phrase.map[fin - 1]! + 1) : '';
  return { kind: 'corrigee', text: `${avant}${neuf}${apres}`.replace(/\s+/g, ' ').replace(/[\s,;:]+$/, '').trim() };
}

/** La phrase contient-elle une reprise ? `null` : non, elle ne change pas. */
export function lireReprise(said: string): Reprise | null {
  const phrase = toPhrase(said);
  const plain = ` ${phrase.plain} `;
  const marques = [...plain.matchAll(MARQUE)].filter((m) => {
    const avant = plain.slice(0, m.index).trim();
    const apres = plain.slice(m.index + m[0].length).trim();
    // Il faut quelque chose à reprendre, et quelque chose pour le remplacer.
    if (avant.split(' ').length < 2 || !apres) return false;
    // « Oui ou non », « je crois que non », « non plus », « non merci » : pas une reprise.
    if (/(?: ou| que| si| pourquoi| sinon| dit| dis| repondu| reponds)$/.test(` ${avant}`) && m[2]) return false;
    if (m[2] && /^(?:plus|merci|seulement|loin|stop)\b/.test(apres)) return false;
    return true;
  });
  if (marques.length === 0) return null;
  const m = marques[0]!;
  // `plain` a une espace devant : les places sont celles de `phrase.plain`, décalées d'un.
  const fin = m.index - 1; // fin de ce qui précède, dans phrase.plain
  const debutSuite = m.index + m[0].length - 1;
  const avant = phrase.plain.slice(0, fin);
  let suite = phrase.plain.slice(debutSuite).replace(/ (?:s il te plait|stp|merci|jarvis)$/, '');
  const finSuite = debutSuite + suite.length;
  suite = suite.trim();
  const nu = m[2] !== undefined && !m[3];
  // « Non » seul : entre deux virgules dans ce qui a été écrit, sinon seulement devant une heure ou un nombre.
  const virgule = /[,;.…–—-]\s*$/.test(phrase.original.slice(0, phrase.map[fin + 1]!));
  const heureSeule = new RegExp(`^(?:(a|pour|vers|des) )?(${HEURE})$`).exec(suite);
  const nombreSeul = new RegExp(`^(${NOMBRE})(?: ?(${UNITES}))?$`).exec(suite);
  if (nu && !virgule && !heureSeule && !(nombreSeul && readNumber(nombreSeul[1]!.trim()) !== null)) return null;
  if (marques.length > 1) return { kind: 'douteuse' };
  if (ANNULE.test(suite) || AJOUTE.test(` ${suite}`)) return { kind: 'douteuse' };
  const dit = origine(phrase, debutSuite, finSuite).trim();

  // 1. Une heure à la place d'une heure.
  if (heureSeule) {
    const heures = tous(`(?:(?:a|pour|vers|des) )?${HEURE}`, avant);
    if (heures.length !== 1) return { kind: 'douteuse' };
    const seg = heures[0]!;
    const preposition = /^(?:a|pour|vers|des) /.exec(avant.slice(seg.start, seg.end));
    // « à 18 heures, non, 19 heures » : la préposition d'avant reste.
    return remplacer(phrase, fin, heureSeule[1] || !preposition ? seg : { start: seg.start + preposition[0].length, end: seg.end }, dit);
  }

  // 2. Un nombre à la place d'un nombre.
  if (nombreSeul && readNumber(nombreSeul[1]!.trim()) !== null) {
    const unite = nombreSeul[2];
    const nombres = [...avant.matchAll(new RegExp(`(?<![a-z0-9])(${NOMBRE})(?: ?(${UNITES})(?![a-z0-9]))?`, 'g'))]
      .map((one) => ({ start: one.index, nombre: one[1]!.trimEnd(), unite: one[2] }))
      .filter((one) => !['un', 'une', 'et'].includes(one.nombre) && readNumber(one.nombre) !== null);
    const radical = (u: string | undefined): string => (u ?? '').replace(/s$/, '');
    const memes = unite ? nombres.filter((one) => radical(one.unite) === radical(unite)) : nombres;
    const choix = memes.length === 1 ? memes[0]! : unite && nombres.length === 1 && !nombres[0]!.unite ? nombres[0]! : null;
    if (!choix) return { kind: 'douteuse' };
    const garde = unite && choix.unite ? `${choix.nombre} ${choix.unite}`.length : choix.nombre.length;
    const tout = unite && choix.unite ? avant.slice(choix.start).search(new RegExp(`${choix.unite}(?![a-z0-9])`)) + choix.unite.length : garde;
    return remplacer(phrase, fin, { start: choix.start, end: choix.start + tout }, dit);
  }

  // 3. Le même ordre redit en entier : « mets du jazz, non, mets du rock ».
  const premier = avant.replace(new RegExp(`^(?:(?:${HESITE}|jarvis|dis|ok|he|hey|s il te plait) )*`), '').split(' ')[0];
  if (premier && suite.split(' ').length >= 2 && suite.split(' ')[0] === premier) return { kind: 'corrigee', text: dit };

  // 4. « de la soul » à la place de « du métal » : le seul groupe de la même sorte.
  const sorte = ARTICLES.find((groupe) => groupe.some((article) => suite.startsWith(`${article} `)));
  if (sorte) {
    const groupes = tous(sorte.join('|'), avant)
      .filter((one) => avant[one.end] === ' ')
      .map((one) => {
        const reste = avant.slice(one.end);
        const borne = BORNE.exec(reste);
        return { start: one.start, end: one.end + (borne ? borne.index : reste.length) };
      })
      // « de la » contient « la » : un seul groupe par place.
      .filter((one, _, all) => !all.some((other) => other !== one && other.start < one.start && other.end >= one.end));
    return groupes.length === 1 ? remplacer(phrase, fin, groupes[0]!, dit) : { kind: 'douteuse' };
  }

  // 5. « à la liste du bricolage » à la place de « à la liste de courses » : la même préposition, une seule fois.
  const preposition = PREPOSITIONS.find((one) => suite.startsWith(`${one} `));
  if (preposition) {
    const places = tous(preposition, avant).filter((one) => avant[one.end] === ' ');
    return places.length === 1 ? remplacer(phrase, fin, { start: places[0]!.start, end: avant.length }, dit) : { kind: 'douteuse' };
  }
  return { kind: 'douteuse' };
}
