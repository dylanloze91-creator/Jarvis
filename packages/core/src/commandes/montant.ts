/**
 * Les euros dits à la voix ou tapés, en centimes (carte 15b). Aucune addition n'est confiée à un modèle, et aucun
 * nombre à virgule n'est additionné : tout est en centimes entiers. Pur.
 */
import { readNumber } from '../pensebete/phrase.js';

const MOT = '(?:zero|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille)';
/** Un nombre : « 1 200 », « 29,90 », « mille deux cents », « vingt et un ». « Et » seul n'en est pas un. Sur la forme simple de la phrase. */
export const NOMBRE = `(?:\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?|${MOT}(?: (?:et )?${MOT})*)(?![a-z\\d])`;
export const EURO = '(?:euros?|balles|e(?![a-z]))';
/** Après « trente euros », deux chiffres ou un nombre d'au moins dix, sans « et » : « trente euros et un sticker » commence autre chose. */
export const CENTS = '\\d{2}|(?:dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|quatre vingt)(?: (?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|et un|et onze))*';

/** « Cinquante trente cinq », « trente deux trois » : deux nombres dits à la suite, jamais leur somme. */
const DEUX_NOMBRES = /(?:^| )(?:(?:vingts?|trente|quarante|cinquante|soixante) (?:et )?(?:vingts?|trente|quarante|cinquante|soixante)|(?:trente|quarante|cinquante) (?:et )?(?:dix|onze|douze|treize|quatorze|quinze|seize)|(?:une?|deux|trois|cinq|six|sept|huit|neuf|onze|douze|treize|quatorze|quinze|seize) (?:et )?(?:une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante))(?= |$)/;

/** `null` : pas un nombre. « Mille » compte à part, `readNumber` s'arrête à 999. */
export function lireNombre(text: string): number | null {
  const dit = text.trim().replace(/(\d) (?=\d{3}(?:\D|$))/g, '$1');
  if (/^\d/.test(dit)) return readNumber(dit);
  if (DEUX_NOMBRES.test(dit)) return null;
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

export const CHACUN = '(?:chacune?s?|la piece|piece|l unite|a l unite|par piece|l un|l une|unitaire|chaque|par (?:bandeau|sticker|autocollant|logo|unite|voiture)|(?:le|la|l) (?:bandeau|sticker|autocollant|logo))';
export const TOUT = '(?:en tout|au total|total|tout compris|pour le tout|le tout|pour l ensemble|l ensemble|le lot|(?:pour )?(?:les|tous les) (?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|\\d+))';
const MONTANT = new RegExp(
  `(?:^| )(?:(?<avant>${TOUT}|${CHACUN}) )?(?:(?:a|pour|de|au prix de|pour un total de|ca fait|soit|vendue?s?(?: a)?|prix) )?` +
    `(?:(?<n>${NOMBRE}) ?${EURO}(?: (?<c>${CENTS})(?= (?:${CHACUN}|${TOUT}|vvv|pour|a|et|le|la|au)(?: |$)|$))?|(?<seuls>${NOMBRE}) centimes?|(?<=(?:^| )(?:a|pour|de) )(?<nu>${NOMBRE})(?= (?:${CHACUN}|${TOUT}|vvv)(?: |$)| (?:a livrer|pour|livraison) |$))(?: (?<apres>${CHACUN}|${TOUT}))?(?= |$)`,
  'gu',
);

/** Les montants d'une phrase (forme simple), dans l'ordre. */
export function lireMontants(plain: string): MontantLu[] {
  const lus: MontantLu[] = [];
  for (const trouve of plain.matchAll(MONTANT)) {
    const { avant, n, nu, seuls, c, apres } = trouve.groups!;
    const euros = seuls ? 0 : lireNombre((n ?? nu)!);
    const centimes = seuls ? lireNombre(seuls) : c ? lireNombre(c) : 0;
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
  // « C'est tout » : il a fini, il ne parle pas du prix.
  if (/(?:^| )c est tout$/.test(plain.trim())) return null;
  const dit = plain.replace(/^(?:(?:euh|ah|oui|non|c est|bah|ben) )*/, '').replace(/ (?:et )?pas (?:chacune?|en tout|au total|piece)$/, '').replace(/(?: (?:bien sur|jarvis|merci))+$/, '');
  if (new RegExp(`^(?:pour )?${CHACUN}$`).test(dit)) return 'chacun';
  return new RegExp(`^(?:${TOUT}|tout|le total|ensemble)$`).test(dit) ? 'tout' : null;
}

/** « 30 € », « 29,90 € », « 1 200 € ». */
export function direEuros(centimes: number): string {
  const euros = String(Math.floor(centimes / 100)).replace(/\B(?=(\d{3})+$)/g, ' ');
  const reste = centimes % 100;
  return `${euros}${reste ? `,${String(reste).padStart(2, '0')}` : ''} €`;
}
