const POLITE = String.raw`(?:(?:jarvis|ok|bon|non|stop|allez|h?e+u+h+|h?eu|hum+|hein|ben|bah|oh|ah|mais|alors|donc|et|puis|du coup|finalement|en fait|enfin|au final|attends?|[ée]coute|d['’]accord|pardon|tant pis|c['’]est bon|s['’]il te pla[iî]t|stp|tu peux|peux[- ]tu|vous pouvez|pouvez[- ]vous|je veux|je voudrais|on|faut|il faut)[\s,.…]+)*`;
/** « Termine la mission » veut aussi dire « va jusqu'au bout » : jamais une annulation. */
const STOP = String.raw`(?:(?:annule|arr[eê]te|stoppe|abandonne|coupe|cesse)[rz]?(?:[- ](?:moi|nous))?|stop(?:pes)?|interromp(?:s|re|ez)|laissez? tomber|met(?:s|tez|tre)? fin [aà])`;
const WHICH = String.raw`(?:la|cette|ta|ma)\s+mission(?:\s+(?:en cours|de code|qui (?:tourne|est en cours)|actuelle|maintenant|tout de suite|jarvis))*`;
const END = String.raw`(?:[\s,]+(?:s['’]il te pla[iî]t|stp|jarvis|merci|h?e+u+h+|finalement|en fait|du coup|alors|tant pis|pour l['’]instant|pour le moment|tout de suite|maintenant|stop))*\s*[.!?…]*$`;
const CANCEL = new RegExp(`^${POLITE}${STOP}[\\s,]+${WHICH}${END}`, 'iu');
const CANCEL_IT = new RegExp(`^${POLITE}${STOP}[- ]la${END}`, 'iu');

/** « Annule la mission en cours » : la phrase entière, jamais un morceau d'une autre demande (tâche 03i). */
export function asksToCancelMission(text: string): boolean {
  return CANCEL.test(text.trim());
}

const NEAR = new RegExp(`(?:^|[\\s,'’])${STOP}\\s+(?:(?:un peu|tout de suite|donc|maintenant)\\s+)?(?:avec\\s+)?(?:(?:cette|ton|ta|l['’])\\s*(?:histoire|truc|affaire|id[ée]e)\\s+de\\s+|(?:la|cette|ta|ma|notre)\\s+(?:[\\p{L}'’-]+\\s+)?)mission(?=[\\s,.!?…]|$)`, 'iu');
/** « Mets la mission en pause » : Jarvis ne sait pas le faire, et la musique n'a rien à y voir. */
const PAUSE = new RegExp(`^${POLITE}(?:mets?|mettre|mettez|met)(?:[- ]moi)?\\s+${WHICH}\\s+(?:en|sur) pause${END}`, 'iu');
const OTHER_WORK = /(?:^|\s)(?:ajoute|cr[ée]e|[ée]cris|fais|code|corrige|modifie|bouton|fonction|page|fichier|test|jeu|film|liste|comment|pourquoi|si|quand|impossible)(?=[\s,.!?]|$)/iu;

/** « Débranche-moi cette mission » : un ordre sur la mission dont le verbe n'est pas connu. Ceux qui ne l'arrêtent pas sont écartés. */
const UNKNOWN_ORDER = new RegExp(`^${POLITE}(?!(?:re)?(?:lance|commence|d[eé]marre|prend|montre)|continue|poursui|garde|laisse|explique|r[eé]sume|raconte|d[eé]cris|v[eé]rifie|affiche|ouvre|o[uù]\\b|et\\b|que|qui|est|c['’]est|merci|voir|dis)[\\p{L}]+(?:[- ](?:moi|nous))?\\s+${WHICH}${END}`, 'iu');

/**
 * Parle d'arrêter la mission, sans être assez claire pour la règle ci-dessus. Aucun modèle ne doit y répondre
 * « je l'annule » : il ne peut pas le faire (essai du 29 décembre 2026).
 */
export function maybeCancelsMission(text: string): boolean {
  const said = text.trim();
  return said.split(/\s+/).length <= 16 && (NEAR.test(said) || UNKNOWN_ORDER.test(said) || PAUSE.test(said)) && !OTHER_WORK.test(said);
}

/** « Annule-la » : seulement quand le dernier message de la discussion parle de la mission. */
export function asksToCancelIt(text: string): boolean {
  return CANCEL_IT.test(text.trim());
}
