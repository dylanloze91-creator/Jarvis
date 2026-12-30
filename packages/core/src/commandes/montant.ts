/**
 * Les euros dits à la voix ou tapés, en centimes (carte 15b). Aucune addition n'est confiée à un modèle, et aucun
 * nombre à virgule n'est additionné : tout est en centimes entiers. Pur.
 */
import { readNumber } from '../pensebete/phrase.js';

const MOTS = '(?:zero|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|et)';
/** Un nombre : « 1 200 », « 29,90 », « mille deux cents », « quatre vingt dix neuf ». Sur la forme simple de la phrase. */
export const NOMBRE = `(?:\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?|${MOTS}(?: ${MOTS})*)(?![a-z\\d])`;
const EURO = '(?:euros?|balles|e(?![a-z]))';

/** `null` : pas un nombre. « Mille » compte à part, `readNumber` s'arrête à 999. */
export function lireNombre(text: string): number | null {
  const dit = text.trim().replace(/(\d) (?=\d{3}(?:\D|$))/g, '$1');
  if (/^\d/.test(dit)) return readNumber(dit);
  const [avant, apres, ...trop] = ` ${dit} `.split(' mille ');
  if (trop.length || /^et | et$/.test(dit)) return null;
  if (apres === undefined) return readNumber(dit);
  const milliers = avant!.trim() ? readNumber(avant!) : 1;
  const reste = apres.trim() ? readNumber(apres) : 0;
  return milliers === null || reste === null ? null : milliers * 1000 + reste;
}

export interface MontantLu {
  centimes: number;
  /** « Trente euros en tout », « cinq euros pièce » ; `null` : pas dit. */
  sorte: 'tout' | 'chacun' | null;
  debut: number;
  fin: number;
}

const CHACUN = '(?:chacune?s?|la piece|piece|l unite|a l unite|par piece|l un|l une|unitaire|par (?:bandeau|sticker|autocollant|logo|unite|voiture))';
const TOUT = '(?:en tout|au total|total|tout compris|pour le tout|le tout|pour l ensemble|l ensemble|le lot|pour les (?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|\\d+))';
const MONTANT = new RegExp(
  `(?:^| )(?:(?<avant>${TOUT}|${CHACUN}) )?(?:(?:a|pour|de|au prix de|pour un total de|ca fait|soit|vendue?s?(?: a)?|prix) )?(?<n>${NOMBRE}) ?${EURO}(?: (?<c>\\d{2}|${MOTS}(?: ${MOTS})*)(?= |$)(?! ?${EURO}| [a-z]+s ))?(?: (?<apres>${CHACUN}|${TOUT}))?(?= |$)`,
  'gu',
);

/** Les montants d'une phrase (forme simple), dans l'ordre. */
export function lireMontants(plain: string): MontantLu[] {
  const lus: MontantLu[] = [];
  for (const trouve of plain.matchAll(MONTANT)) {
    const { avant, n, c, apres } = trouve.groups!;
    const euros = lireNombre(n!);
    const centimes = c ? lireNombre(c) : 0;
    if (euros === null || centimes === null || centimes > 99) continue;
    const dit = apres ?? avant;
    lus.push({
      centimes: Math.round(euros * 100) + centimes,
      sorte: !dit ? null : new RegExp(`^${CHACUN}$`).test(dit) ? 'chacun' : 'tout',
      debut: trouve.index + (trouve[0].startsWith(' ') ? 1 : 0),
      fin: trouve.index + trouve[0].length,
    });
  }
  return lus;
}

/** « En tout », « chacun », « pour les deux », « l'unité » : la réponse à la question. */
export function lireSortePrix(plain: string): 'tout' | 'chacun' | null {
  const dit = plain.replace(/^(?:(?:euh|oui|non|c est|bah|ben) )*/, '').replace(/(?: (?:bien sur|jarvis|merci))+$/, '');
  if (new RegExp(`^(?:pour )?${CHACUN}$`).test(dit)) return 'chacun';
  return new RegExp(`^(?:${TOUT}|les (?:deux|trois|quatre|cinq|\\d+)|tout)$`).test(dit) ? 'tout' : null;
}

/** « 30 € », « 29,90 € », « 1 200 € ». */
export function direEuros(centimes: number): string {
  const euros = String(Math.floor(centimes / 100)).replace(/\B(?=(\d{3})+$)/g, ' ');
  const reste = centimes % 100;
  return `${euros}${reste ? `,${String(reste).padStart(2, '0')}` : ''} €`;
}
