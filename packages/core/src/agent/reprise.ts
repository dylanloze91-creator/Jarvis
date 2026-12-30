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

/**
 * Ce qui annonce une reprise à coup sûr, même sans virgule (à la voix) : plusieurs mots, ou « non » suivi d'un petit
 * mot ou d'un nombre (« non des poires », « non à 13 heures », « non 12 »). « Des yaourts non sucrés » n'en est pas une.
 */
const MARQUE_SURE =
  / (?:euh non|ah non|oula non|enfin non|non pardon|non plutot|ou plutot|je veux dire|je voulais dire|que je voulais dire|je me suis trompee?|au temps pour moi|je rectifie|je corrige|(?<!(?:^| )(?:dire|dis|dit|dites|repondre|reponds|repond|repondu|voter|vote) )(?:non|nan)(?= (?:a|au|aux|de|du|des|d|le|la|les|l|un|une|dans|pour|sur|vers|en|plutot|pas|c est|\d)))(?= )/g;
/**
 * Un seul mot, qui sert aussi dans une phrase ordinaire (« mets-moi plutôt du rock », « arrête la musique finalement ») :
 * il ne compte que détaché par une virgule, un tiret ou des points de suspension (« …, en fait 12 »).
 */
const MARQUE_DETACHEE =
  / (?:non|nan|plutot|pardon|finalement|enfin|en fait|oups|oula|zut|mince|attends|correction|rectification|desolee?|excuse moi|excusez moi|ou bien|ou mieux|ou alors|c est a dire|mettons|disons|quoique|tout compte fait|a la reflexion|annule|oublie|laisse tomber|euh|heu|hum)(?= )/g;
/** Une hésitation devant une autre valeur, sans virgule : « à 6 heures euh 7 heures ». */
const HESITE = / (?:euh|heu|hum)(?= \d)/g;
/** Les petits mots qui s'accrochent devant une marque : « …, euh non », « …, ah non ». */
const ACCROCHE = /(?:[\s]+(?:ou|euh|heu|hum|ah|oh|bon|ben|et|mais|enfin|oula|ola|non|nan))+$/i;
/** « mets du métal, de la soul plutôt » : la marque à la fin, quand la phrase a déjà une virgule. */
const MARQUE_FIN = / (?:plutot|finalement|en fait|pardon|je veux dire|je voulais dire)$/;
/** « …, non », « …, annule » : la phrase finit sur la marque. */
const FINIT_SUR = /^(?:non|nan|annule|oublie|laisse tomber|pardon|oups|zut|mince)$/;
/** Un nombre écrit en lettres, ou une fraction d'heure : la récriture ne s'y risque pas. */
const EN_LETTRES = /\b(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|quart|demie?|midi|minuit)\b/;
/** La reprise la plus simple : après la marque, un seul nombre en chiffres, avec ou sans son unité. */
const NOMBRE_SEUL = /^(\d+(?:[.,]\d+)?)(?: ?([a-z%°]{1,12}))?$/;

/**
 * Ce qui peut rester une fois la valeur écartée retirée : des mots de jour, puis un complément (« de sortir le pain »,
 * « à la liste »), une politesse. Trois renvois sur la même erreur (« 8 heures trente » laissait « trente », qui se
 * collait à l'heure gardée) : on ne complète plus une liste de façons d'écrire une heure. Si un seul mot du reste n'est
 * pas compris, ou s'il y a encore un nombre, aucune règle n'agit : la phrase entière va au modèle.
 */
const RESTE_COMPRIS =
  /^(?:(?:apres demain|demain|aujourd hui|ce|cet|cette|matin|midi|soir|apres midi|nuit|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|prochain|tous les jours|toute la semaine|chaque jour)(?: |$))*(?:(?:de|d|pour|a|au|aux|sur|dans|avec|chez) .+)?(?:(?:s il te plait|stp|merci|jarvis)(?: |$))*$/;

/**
 * Relecture, 30/12 : « à 10 heures et non 2 heures de l'après-midi » rendait « 10 heures de l'après-midi », posé à 22 h.
 * Un moment de la journée change l'heure de douze heures, et rien ne dit à laquelle des deux il va : au modèle.
 */
const MOMENT = /(?:^| )(?:apres midi|aprem|soir|soiree|nuit|matinee)(?= |$)/;

/** La phrase contient-elle peut-être une reprise ? `null` : non, elle ne change pas. */
const ET_NON_COLLES = /(?<![\p{L}\p{N}])et non(?: pas)?(?: (?:à|a|de|pour|dans|vers))? \d/iu;
const DICTE = /^(?:[ée]cris|note[rz]?|retiens|r[ée]ponds|dis|envoie|ajoute (?:une note|dans)|souviens|rappelle[- ]toi|combien|cherche|traduis|calcule)(?![\p{L}])/iu;
export function lireReprise(said: string): Reprise | null {
  const phrase = toPhrase(said);
  const plain = ` ${phrase.plain} `;
  /** La marque est-elle détachée de ce qui précède par une virgule, un tiret, des points de suspension ? */
  const detachee = (index: number): boolean => {
    const avant = phrase.original.slice(0, phrase.map[index] ?? 0).trimEnd().replace(ACCROCHE, '').trimEnd();
    return /[,;:…–—]$|\.\.\.$| -$/.test(avant);
  };
  // Chaque marque : où elle commence et finit dans ` plain ` (l'espace de devant compris).
  const trouvees: Array<{ index: number; fin: number; mot: string }> = [];
  const dans = (index: number): boolean => trouvees.some((one) => index >= one.index && index < one.fin);
  const noter = (m: RegExpMatchArray): void => void trouvees.push({ index: m.index!, fin: m.index! + m[0].length, mot: m[0].trim() });
  for (const m of plain.matchAll(MARQUE_SURE)) noter(m);
  for (const m of plain.matchAll(HESITE)) if (!dans(m.index) && /\d/.test(plain.slice(0, m.index))) noter(m);
  for (const m of plain.matchAll(MARQUE_DETACHEE)) {
    // « annule », « oublie », « laisse tomber » ne valent qu'à la fin : « ma mère, elle, annule ses rappels » est une phrase.
    const fin = plain.slice(m.index + m[0].length).trim() === '';
    if (!dans(m.index) && detachee(m.index) && (fin || !/^(?:annule|oublie|laisse tomber)$/.test(m[0].trim()))) noter(m);
  }
  // « …, non, plutôt à 19 heures » : deux marques qui se suivent n'en font qu'une.
  const marques: typeof trouvees = [];
  for (const one of trouvees.sort((x, y) => x.index - y.index)) {
    if (plain.slice(0, one.index).trim().length === 0) continue;
    const avant = marques.at(-1);
    if (avant && one.index <= avant.fin) avant.fin = Math.max(avant.fin, one.fin);
    else marques.push({ ...one });
  }
  // « …, non » : la phrase finit sur la marque. Rien ne la remplace, mais la première valeur n'est plus sûre.
  const derniere = marques.at(-1);
  if (derniere && plain.slice(derniere.fin).trim() === '') {
    // « bon, laisse tomber », « ah non » : il n'y a rien à reprendre, c'est toute la phrase.
    if (plain.slice(0, marques[0]!.index).trim().split(' ').length < 3) return null;
    return (FINIT_SUR.test(derniere.mot) && detachee(derniere.index)) || marques.length > 1 ? { kind: 'reprise' } : null;
  }
  if (marques.length === 0) {
    // « à 6 heures et non midi », « et non sept heures » : l'heure écartée est en lettres. Au modèle, jamais aux règles.
    const lettres = /^(.*) et non (?:pas )?(?:(?:a|de|pour|dans|vers) )?(\S+)/.exec(phrase.plain);
    if (lettres && (/\d/.test(lettres[1]!) || EN_LETTRES.test(lettres[1]!)) && (/^(?:midi|minuit)$/.test(lettres[2]!) || EN_LETTRES.test(lettres[2]!)) && !DICTE.test(said.trim())) return { kind: 'reprise' };
    const mots = phrase.plain.split(' ').length;
    return mots >= 3 && MARQUE_FIN.test(` ${phrase.plain}`) && /[,;…–—]/.test(said.replace(/^\s*jarvis\s*,/i, '')) ? { kind: 'reprise' } : null;
  }
  if (marques.length > 1) return { kind: 'reprise' };
  const m = marques[0]!;
  // `plain` a une espace devant : dans `phrase.plain`, ce qui précède finit à `m.index - 1`.
  // « …, ou plutôt », « …, euh non » : le petit mot d'avant la marque en fait partie.
  const brut = phrase.plain.slice(0, Math.max(0, m.index - 1));
  const avant = brut.replace(/(?: (?:ou|euh|heu|hum|ah|oh|bon|enfin|et|mais|ben|oula|ola|zut|mince))+$/, '');
  const fin = avant.length;
  const apresMarque = phrase.plain.slice(Math.max(0, m.fin - 1)).trim();
  const suite = apresMarque
    .replace(/^(?:(?:non|plutot|pas|pardon|en fait|finalement|c est|je veux dire|attends|euh|heu|mettons|disons) )+/, '')
    .replace(/ (?:s il te plait|stp|merci|jarvis)$/, '')
    .trim();
  const nombres = [...avant.matchAll(/(?<![a-z0-9.,])\d+(?:[.,]\d+)?(?![0-9])/g)];
  // « un trou de 8, ah non, de 10 » : le même petit mot devant les deux nombres.
  const devant = /^(de|a|pour|dans|sur|vers) /.exec(suite)?.[1];
  const memeDevant = devant !== undefined && nombres.length === 1 && avant.slice(0, nombres[0]!.index).endsWith(` ${devant} `);
  const seul = NOMBRE_SEUL.exec(memeDevant ? suite.slice(devant.length + 1) : suite);
  // Une question (« à 8 heures ou plutôt à 9 heures ? ») ne se récrit pas.
  // « 10 minutes et non 12 », « non pas 12 » : la valeur d'après est celle qu'il écarte. Au modèle.
  // Carte 04q (testeur) : « à 9 heures 5 et non 9 heures 50 » — avec « et non », c'est la première valeur qui est
  // voulue, à l'inverse d'une reprise. Ce qui suit « et non » n'est que la valeur écartée (un nombre, son unité) :
  // la phrase est rendue sans elle, et les règles agissent comme si elle n'avait pas été dite.
  // Testeur et relecture, 30/12 : seulement « et non » dits d'un trait. « et non, attends, 8 heures », « mais non,
  // 12 », « et… non, 10 heures » sont des reprises : la valeur d'après est la bonne. Et jamais dans un texte dicté
  // (« écris que le rendez-vous est à 14 heures et non 15 heures ») : rien n'y est à retirer.
  if (ET_NON_COLLES.test(said) && !DICTE.test(said.trim()) && / et$/.test(brut) && /^(?:non|nan)$/.test(m.mot) && nombres.length > 0 && !/\?\s*$/.test(said)) {
    // Vérificateur, 30/12 : « …à 15 heures et non 16 demain » perdait « demain ». La valeur écartée n'est qu'un
    // nombre et son unité de temps (ou le mot qui suivait déjà le premier nombre : « 2 baguettes et non 3 baguettes ») ;
    // ce qui vient après (« demain », « samedi », « pour le train ») appartient à la demande et reste.
    const apres = apresMarque.replace(/^(?:non |nan )?(?:pas )?(?:(?:a|de|pour|dans|vers) )?/, '');
    const meme = /\d ?([a-z]{3,})(?![a-z])/.exec(avant)?.[1];
    // « 19h30 », « 7 heures 55 », « 2 heures 30 minutes » : les minutes font partie de la valeur écartée. Laissées, elles
    // se collaient à l'heure gardée : « à 18h et non 19h30 » posait le réveil à 18 h 30.
    const duree = '\\d+ ?(?:h|heures?|minutes?|min)(?![a-z])(?: ?\\d{1,2}(?!\\d)(?: ?(?:minutes?|min|secondes?|sec|s)(?![a-z]))?){1,2}';
    const fraction = '(?:\\d+ ?(?:h|heures?)|midi|minuit) (?:et (?:demie?|quart|trois quarts)|moins (?:(?:le |un )?quart|\\d{1,2}|cinq|dix|vingt(?: cinq)?))(?![a-z\\d])';
    const valeur = new RegExp(`^(?:${fraction}|${duree}|\\d+(?:[.,]\\d+)?(?!\\d)(?: ?(?:h|heures?|minutes?|min|secondes?|%|pour cent${meme ? `|${meme}` : ''})(?![a-z]))?)`).exec(apres);
    if (valeur) {
      const reste = apres.slice(valeur[0].length).trim();
      if (/\d/.test(reste) || EN_LETTRES.test(reste.replace(/(^| )midi(?= |$)/g, ' ')) || MOMENT.test(reste) || !RESTE_COMPRIS.test(reste)) return { kind: 'reprise' };
      const gardee = phrase.original.slice(0, (phrase.map[fin - 1] ?? 0) + 1).replace(/[\s,;:]+$/, '').trim();
      // La fin de la phrase dite, telle quelle (la forme pliée n'a ni accents ni traits d'union) : `reste` en est la fin.
      const debut = phrase.plain.trimEnd().endsWith(reste) ? phrase.map[phrase.plain.trimEnd().length - reste.length] : undefined;
      const fin2 = reste && debut !== undefined ? phrase.original.slice(debut).replace(/[.!\s]+$/, '').trim() : '';
      // La fin n'a pas pu être retrouvée telle quelle : au modèle, plutôt que de la perdre.
      if (reste && !fin2) return { kind: 'reprise' };
      const suite2 = fin2.replace(/^(?:s['’ ]il te pla[iî]t|stp|merci|jarvis)(?: |$)/i, '').trim();
      return { kind: 'corrigee', text: suite2 && !/^(?:s['’ ]il|te|pla[iî]t|stp|merci|jarvis)(?: |$)/i.test(suite2) ? `${gardee} ${suite2}` : gardee };
    }
  }
  if (/ (?:et|mais)$/.test(brut) || /^(?:non )?pas /.test(apresMarque)) return { kind: 'reprise' };
  // « le volume à 30 et la luminosité à, euh, 50 » : le nombre d'après n'est pas pour le premier emplacement.
  if (/ (?:a|au|de|du|le|la|les|un|une|sur|pour|dans|vers|en|et|par)$/.test(avant)) return { kind: 'reprise' };
  if (!seul || nombres.length !== 1 || /\?\s*$/.test(said) || EN_LETTRES.test(avant)) return { kind: 'reprise' };
  const ancien = nombres[0]!;
  const apres = avant.slice(ancien.index + ancien[0].length);
  const unite = /^ ?([a-z%°]{1,12})(?![a-z])/.exec(apres)?.[1];
  // Entre l'ancien nombre et la marque, une autre chose à régler (« … minutes et le volume ») : au modèle.
  if (/ et /.test(`${apres} `)) return { kind: 'reprise' };
  // « 10 minutes, non, 12 » garde « minutes » ; « 90 secondes, non, 2 minutes » change d'unité : au modèle.
  if (seul[2] && seul[2] !== unite && seul[2].replace(/s$/, '') !== (unite ?? '').replace(/s$/, '')) return { kind: 'reprise' };
  const debut = phrase.original.slice(0, phrase.map[ancien.index]!);
  // « 6 heures et quart, non, 7 heures » : l'heure d'avant a une suite, la remplacer à moitié serait faux.
  if (/^ ?(?:h|heures?)(?: ?\d| et | moins )/.test(`${apres} `)) return { kind: 'reprise' };
  const reste = phrase.original.slice(phrase.map[ancien.index + ancien[0].length - 1]! + 1, phrase.map[fin - 1]! + 1);
  return { kind: 'corrigee', text: `${debut}${seul[1]}${reste}`.replace(/[\s,;:]+$/, '').trim() };
}

/** Dit quand la phrase finit par une annulation nette : rien n'a été fait. */
export const REPRISE_ANNULEE = 'D’accord, je ne fais rien.';
const COMMENCE_PAR_UN_ORDRE = /^(?:(?:tu peux|peux tu|s il te plait|jarvis|et|alors|bon|ok) )*(?:mets?|ajoute|pose|lance|envoie|cree|programme|fais|ouvre|joue|rappelle|note|ecris|cherche|monte|baisse|allume|eteins|regle|demarre|imprime|supprime|enleve|retire)(?![a-z])/;
const ANNULEE = /(?:^| )(?:non|nan|enfin|en fait|finalement|bref)(?: non)? (?:rien|laisse(?: tomber| ca)?|oublie(?: ca)?|tant pis|annule)(?: (?:rien|laisse(?: tomber)?|oublie|tant pis|merci))* ?$/;
/**
 * Mesuré par le testeur : « ajoute du miel à la liste, non rien, laisse » ajoutait le miel deux fois sur deux. Une
 * phrase où l'on se reprend et qui finit par « non, rien », « non, laisse tomber », « en fait oublie » ne demande
 * plus rien : c'est une règle, aucun modèle ne la lit. « Non, laisse le volume comme ça » continue : pas une annulation.
 */
export function repriseAnnulee(said: string): boolean {
  const plain = toPhrase(said).plain.trim();
  if (!ANNULEE.test(plain)) return false;
  // Relecture, 30/12 : « le rappel du dentiste, finalement annule » — la phrase ne demandait rien de neuf, c'est ce
  // rappel-là qu'on annule. « annule » et « oublie » ne valent « rien » qu'après un ordre.
  return !/ (?:annule|oublie(?: ca)?)(?: merci)? ?$/.test(plain) || COMMENCE_PAR_UN_ORDRE.test(plain);
}

/**
 * La réponse à une question de Jarvis, où l'on se reprend : « 10 minutes, non, 12 », « à 7 heures, euh non, 8 heures ».
 * Une réponse n'est qu'une valeur : celle dite en dernier est la bonne. Rend cette valeur, ou `null` si la phrase
 * n'est pas une courte réponse reprise (plus de dix mots, pas de marque, ou rien après la marque).
 * « 10 minutes, non, 12 » garde l'unité dite avant : « 12 minutes ».
 */
export function derniereValeur(said: string): string | null {
  const phrase = toPhrase(said);
  if (phrase.plain.split(' ').length > 10 || lireReprise(said) === null) return null;
  const plain = ` ${phrase.plain} `;
  const fins = [...plain.matchAll(MARQUE_SURE), ...plain.matchAll(MARQUE_DETACHEE), ...plain.matchAll(HESITE)].map((m) => m.index + m[0].length);
  if (fins.length === 0) return null;
  const fin = Math.max(...fins);
  const reste = phrase.plain
    .slice(Math.max(0, fin - 1))
    .replace(/^(?: ?(?:non|nan|plutot|pas|pardon|en fait|finalement|c est|je veux dire|attends|euh|heu|mettons|disons)(?= |$))+/, '')
    .trimStart();
  if (!reste.trim()) return null;
  // Rendue telle qu'elle a été dite, avec ses accents.
  const apres = phrase.original.slice(phrase.map[phrase.plain.length - reste.length] ?? 0).replace(/[\s.!,;]+$/, '').trim();
  if (!apres) return null;
  const seul = /^(\d+(?:[.,]\d+)?)$/.exec(apres);
  const unite = seul ? /\d ?([a-z%°]{1,12})(?![a-z])/.exec(phrase.plain.slice(0, fin))?.[1] : undefined;
  return unite && !/^(?:non|nan|euh|heu|hum|ou|et|ah)$/.test(unite) ? `${apres} ${unite}` : apres;
}
