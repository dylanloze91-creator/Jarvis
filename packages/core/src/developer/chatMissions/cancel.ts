const POLITE = String.raw`(?:(?:jarvis|ok|bon|non|stop|allez|h?e+u+h+|h?eu|hum+|hein|ben|bah|oh|ah|mais|alors|donc|et|puis|du coup|finalement|en fait|enfin|au final|attends?|[ée]coute|d['’]accord|pardon|tant pis|c['’]est bon|s['’]il te pla[iî]t|stp|tu peux|peux[- ]tu|je veux|je voudrais)[\s,.…]+)*`;
const STOP = String.raw`(?:annule[rz]?|arr[eê]te[rz]?|stoppe[rz]?|abandonne[rz]?|interromp(?:s|re)|laisse tomber|mets? fin [aà])`;
const WHICH = String.raw`(?:la|cette|ta|ma)\s+mission(?:\s+(?:en cours|de code|qui (?:tourne|est en cours)|actuelle|maintenant|tout de suite|jarvis))*`;
const END = String.raw`(?:[\s,]+(?:s['’]il te pla[iî]t|stp|jarvis|merci|h?e+u+h+|finalement|en fait|du coup|alors|tant pis|pour l['’]instant|pour le moment|tout de suite|maintenant|stop))*\s*[.!?…]*$`;
const CANCEL = new RegExp(`^${POLITE}${STOP}\\s+${WHICH}${END}`, 'iu');
const CANCEL_IT = new RegExp(`^${POLITE}${STOP}[- ]la${END}`, 'iu');

/** « Annule la mission en cours » : la phrase entière, jamais un morceau d'une autre demande (tâche 03i). */
export function asksToCancelMission(text: string): boolean {
  return CANCEL.test(text.trim());
}

const NEAR = new RegExp(`(?:^|[\\s,'’])${STOP}\\s+(?:(?:un peu|tout de suite|donc|maintenant)\\s+)?(?:avec\\s+)?(?:(?:cette|ton|ta|l['’])\\s*(?:histoire|truc|affaire|id[ée]e)\\s+de\\s+|(?:la|cette|ta|ma|notre)\\s+(?:[\\p{L}'’-]+\\s+)?)mission(?=[\\s,.!?…]|$)`, 'iu');
const OTHER_WORK = /(?:^|\s)(?:ajoute|cr[ée]e|[ée]cris|fais|code|corrige|modifie|bouton|fonction|page|fichier|test|jeu|film|liste|comment|pourquoi|si|quand|impossible)(?=[\s,.!?]|$)/iu;

/**
 * Parle d'arrêter la mission, sans être assez claire pour la règle ci-dessus. Aucun modèle ne doit y répondre
 * « je l'annule » : il ne peut pas le faire (essai du 29 décembre 2026).
 */
export function maybeCancelsMission(text: string): boolean {
  const said = text.trim();
  return said.split(/\s+/).length <= 16 && NEAR.test(said) && !OTHER_WORK.test(said);
}

/** « Annule-la » : seulement quand le dernier message de la discussion parle de la mission. */
export function asksToCancelIt(text: string): boolean {
  return CANCEL_IT.test(text.trim());
}
