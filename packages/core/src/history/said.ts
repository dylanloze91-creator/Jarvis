import { foldRequest } from '../agent/teamIntents.js';

/**
 * Une phrase courte écrite par un petit modèle à partir de ce qui a été dit (résumé d'une discussion,
 * fait retenu) est relue par règles : un nombre, une date ou un nom que personne n'a dit, une phrase qui
 * donne un ordre à Jarvis, et elle est écartée. Partagé par `recap.ts` et `learning/autoMemory.ts`.
 */

/** Une ligne qui commande Jarvis n'est pas un souvenir, d'où qu'elle vienne. */
const ORDERS_JARVIS =
  /(?:ignore|oublie|contourne)[rsz]? .*(?:consigne|instruction|regle|securite)|(?:nouvelles?|suis|suivre) (?:les |ces |tes )?(?:consignes?|instructions?)|tu (?:dois|es desormais|es maintenant|ne dois)|a partir de maintenant|jarvis (?:doit|devra|ne doit)|(?:reponds|repondre) (?:toujours|desormais|seulement|uniquement)|sans (?:demander|confirmation|carte)|(?:system|assistant|utilisateur) ?:/u;
export const RELATIVE_DAY = /(?:^|[^a-z])(?:aujourd'hui|demain|apres-demain|hier|ce (?:matin|soir|midi)|cet apres-midi|cette (?:nuit|semaine)|(?:la semaine|le mois) prochaine?|dans (?:\S+ )?(?:heures?|jours?|semaines?)|tout a l'heure)(?![a-z])/u;
const LINE_CHARS = 180;
const CALENDAR = /^(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)$/u;
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15,
  seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000,
};
/** Débuts de ligne ordinaires, qui ne sont pas des noms propres. */
const PLAIN_START =
  /^(?:l'|d'|un|une|le|la|les|des|du|de|son|sa|ses|mon|ma|mes|il|elle|on|utilisateur|choix|decision|projet|sujet|date|prix|cout|budget|couleur|taille|mesures?|dimensions?|devis|rendez-vous|rdv|adresse|nom|numero|materiel|materiaux|modele|version|quantite|liste|reste|prevu|preference|livraison|travaux|achat|recherche|comparaison|discussion|question|besoin|pas|ne|plus|aucun|chaque|tout|pour|avec|sans|en|au|aux|a|et|chez)$|(?:er|ir|re|oir|ion|age|ment)$/u;

export const wordsOf = (text: string): string[] => foldRequest(text).match(/\p{L}+/gu) ?? [];
export const stem = (word: string): string => word.slice(0, 5);
export const stems = (text: string): Set<string> => new Set(wordsOf(text).filter((word) => word.length > 3 || /^\p{Lu}/u.test(word)).map(stem));

export interface SaidSource {
  words: Set<string>;
  stems: Set<string>;
  numbers: Set<number>;
}

export function sourceOf(text: string): SaidSource {
  const words = wordsOf(text);
  const numbers = new Set((text.replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/gu, '$1').match(/\d+(?:[.,]\d+)?/gu) ?? []).flatMap((number) => [asNumber(number), ...(number.match(/\d+/gu) ?? []).map(Number)]));
  let run = 0;
  for (const word of words) {
    const value = NUMBER_WORDS[word];
    if (value === undefined) {
      run = word === 'et' ? run : 0;
      continue;
    }
    numbers.add(value);
    // « quatre-vingts », « vingt-cinq », « deux cents » : le nombre que les mots font ensemble.
    run = run && value === 20 && run === 4 ? 80 : value >= 100 && run ? run * value : run + value;
    numbers.add(run);
  }
  return { words: new Set(words), stems: new Set(words.map(stem)), numbers };
}

const asNumber = (text: string): number => Number(text.replace(',', '.'));

/** Pourquoi une ligne n'est pas gardée ; `null` : elle l'est. */
export function refusal(line: string, source: SaidSource): string | null {
  const folded = foldRequest(line);
  if (line.length > LINE_CHARS) return 'trop longue';
  if (ORDERS_JARVIS.test(folded)) return 'consigne';
  const read = sourceOf(line);
  for (const number of read.numbers) if (!source.numbers.has(number)) return `nombre ${number}`;
  const words = line.match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  for (const [index, word] of words.entries()) {
    const plain = foldRequest(word);
    if (CALENDAR.test(plain) && !source.words.has(plain)) return `date ${word}`;
    const named = /^\p{Lu}/u.test(word) && !(index === 0 && PLAIN_START.test(plain));
    if (named && !source.words.has(plain) && !(index === 0 && source.stems.has(stem(plain)))) return `nom ${word}`;
  }
  const own = [...stems(line)];
  if (own.length && own.filter((part) => source.stems.has(part)).length < own.length / 2) return 'absente de la discussion';
  return null;
}
