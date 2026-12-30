/** Les phrases des dépenses (carte 15f), lues en entier, par règles. Pur. */
import { originalSlice, plainOf, toPhrase, trimRequest } from '../pensebete/phrase.js';
import type { PeriodeDite } from './depenses.js';

const PAPIER = '(?:tickets?(?: de caisse)?|billets?|factures?|recus?|facturettes?|notes? de frais|justificatifs?|depenses?|achats?)';
const DET = '(?:(?:ce|cet|cette|ces|le|la|les|l|un|une|mon|ma|mes|nouveau|nouvelle|petit|petite|derniere?|autre) )*';
const RANGER = '(?:range|ranger|note|noter|ajoute|ajouter|rajoute|enregistre|enregistrer|garde|garder|mets|mettre|scanne|scanner|compte|compter|classe|classer|prends|prendre|lis|lire|voila|voici|tiens|j ai|c est|encore)';
/** Une photo jointe avec ce texte : à ranger. Une question (« c'est combien, sur ce ticket ? ») reste aux yeux. */
const A_RANGER = new RegExp(`^(?:(?:et|bon|alors|tiens|jarvis) )*(?:${RANGER}(?: moi)?(?: (?:ca|encore|aussi|la))* )?(?:(?:dans|avec|comme|en|a|aux) )?${DET}${PAPIER}(?: .{1,60}?)?(?: (?:stp|s il te plait|merci|jarvis))*$`, 'u');

/** Autre chose à faire de la photo : lui répondre, ou la retoucher. */
const AUTRE_CHOSE = /(?:^| )(?:combien|quel|quelle|pourquoi|comment|qui|dis|explique|traduis|resume|verifie|dessine|(?:en|sur) (?:noir|couleur|couleurs|anglais|francais|dessin|sticker|logo|(?:un |le )?fond))(?= |$)/;
const CLAIR = /^(?:(?:et|bon|alors|tiens|jarvis) )*(?:range|ranger|note|noter|ajoute|ajouter|rajoute|enregistre|enregistrer|scanne|scanner|classe|classer|compte|garde|mets) /;

export function demandeTicket(text: string): boolean {
  if (/\?\s*$/.test(text) || text.trimStart().startsWith('/')) return false;
  const dit = trimRequest(toPhrase(text)).text;
  if (dit.length > 160 || AUTRE_CHOSE.test(dit) || !A_RANGER.test(dit)) return false;
  // Sans verbe : « ticket de caisse », « dépense Leclerc » ; pas « un ticket de cinéma », ni une phrase.
  return CLAIR.test(dit) || (dit.split(' ').length <= 8 && !/(?:^| )(?:billets?|cinema|concert|train|avion|metro|bus|loterie|loto|est|sont|a ete|logo|sticker|image)(?= |$)/.test(dit));
}

export type OrdreDepense =
  | { sorte: 'bilan' | 'solde'; periode: PeriodeDite }
  | { sorte: 'liste' }
  | { sorte: 'exporter' }
  /** `cible` : le fournisseur ; vide : la dernière. */
  | { sorte: 'annuler' | 'reprendre'; cible: string };

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const QUAND = `(?: (?<quand>ce mois(?: ci)?|le mois dernier|du mois(?: dernier)?|cette semaine|de la semaine|aujourd hui|cette annee|de l annee|(?:en|de|d) (?:mois (?:de|d) )?(?:${MOIS.join('|')})))?`;
const BILAN = new RegExp(`^(?:(?:dis moi )?(?:combien (?:est ce que )?(?:j ai|on a|ai je) (?:depense|de depenses)|combien de depenses(?: j ai)?|(?:le )?(?:total|bilan|point) (?:de |des |sur )(?:mes |les )?depenses|(?:quel est le )?total de mes (?:depenses|tickets|factures)|mes depenses(?= (?:du|de|ce|cette|en|d)))${QUAND})(?: en tout)?$`);
const SOLDE = new RegExp(`^(?:(?:dis moi )?(?:ce qui rentre et ce qui sort|(?:mes |les )?ventes (?:et|moins) (?:mes |les )?depenses|(?:combien|qu est ce qu) il (?:me )?reste (?:apres|une fois) (?:les |mes )?depenses(?: (?:enlevees|payees))?|(?:le bilan|fais le bilan) (?:des |de mes )?ventes et (?:des |de mes )?depenses)${QUAND})$`);
const LISTE = /^(?:(?:montre|donne|lis|liste|dis)(?: moi)? )?(?:(?:quelles sont )?mes (?:dernieres? )?(?:depenses|factures rangees|tickets ranges))$/;
const EXPORTER = /^(?:exporte|exporter|fais(?: moi)? un tableau (?:de|avec)|sors(?: moi)?|mets(?: moi)?)(?: moi)? (?:(?:toutes )?mes depenses|le tableau (?:de mes|des) depenses)(?: (?:dans|en) (?:un tableau|excel|tableau))?$/;
const ANNULER = /^(?:annule|supprime|enleve|retire|efface|oublie) (?:la |ma |cette )?(?:derniere )?(?:depense|(?:facture|note de frais) rangee)(?: (?:de la |de l |du |des |de |d |chez )(?:la |le |les |l )?(?<cible>.+))?$/;
const REPRENDRE = /^(?:remets|reprends|retablis|restaure) (?:la |ma |cette )?(?:derniere )?depense(?: (?:de la |de l |du |des |de |d |chez )(?:la |le |les |l )?(?<cible>.+))?$/;

function periodeDite(quand: string | undefined): PeriodeDite {
  if (!quand) return { ecart: 0 };
  if (/annee/.test(quand)) return 'annee';
  if (/semaine/.test(quand)) return 'semaine';
  if (/aujourd/.test(quand)) return 'jour';
  if (/dernier/.test(quand)) return { ecart: -1 };
  const mois = MOIS.findIndex((nom) => quand.endsWith(` ${nom}`));
  return mois >= 0 ? { mois } : { ecart: 0 };
}

export function lireOrdreDepense(text: string): OrdreDepense | null {
  if (text.length > 200 || text.trimStart().startsWith('/')) return null;
  const phrase = toPhrase(text);
  const { text: dit, offset } = trimRequest(phrase);
  const bilan = BILAN.exec(dit);
  if (bilan) return { sorte: 'bilan', periode: periodeDite(bilan.groups?.quand) };
  const solde = SOLDE.exec(dit);
  if (solde) return { sorte: 'solde', periode: periodeDite(solde.groups?.quand) };
  if (LISTE.test(dit)) return { sorte: 'liste' };
  if (EXPORTER.test(dit)) return { sorte: 'exporter' };
  for (const [forme, sorte] of [[ANNULER, 'annuler'], [REPRENDRE, 'reprendre']] as const) {
    const lu = forme.exec(dit);
    if (!lu) continue;
    const cible = lu.groups?.cible ?? '';
    return { sorte, cible: cible ? originalSlice(phrase, offset + dit.length - cible.length, offset + dit.length) || plainOf(cible) : '' };
  }
  return null;
}
