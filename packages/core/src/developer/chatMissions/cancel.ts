const POLITE = String.raw`(?:(?:jarvis|ok|bon|non|stop|allez|s['’]il te pla[iî]t|stp|tu peux|peux[- ]tu|je veux|je voudrais)[\s,]+)*`;
const STOP = String.raw`(?:annule[rz]?|arr[eê]te[rz]?|stoppe[rz]?|abandonne[rz]?|interromp(?:s|re)|laisse tomber|mets? fin [aà])`;
const WHICH = String.raw`(?:la|cette|ta|ma)\s+mission(?:\s+(?:en cours|de code|qui (?:tourne|est en cours)|actuelle|maintenant|tout de suite|jarvis))*`;
const END = String.raw`(?:[\s,]+(?:s['’]il te pla[iî]t|stp|jarvis|merci))*\s*[.!?]*$`;
const CANCEL = new RegExp(`^${POLITE}${STOP}\\s+${WHICH}${END}`, 'iu');
const CANCEL_IT = new RegExp(`^${POLITE}${STOP}(?:[- ](?:la|tout|[cç]a))?${END}`, 'iu');

/** « Annule la mission en cours » : la phrase entière, jamais un morceau d'une autre demande (tâche 03i). */
export function asksToCancelMission(text: string): boolean {
  return CANCEL.test(text.trim());
}

/** « Annule-la » : seulement quand le dernier message de la discussion parle de la mission. */
export function asksToCancelIt(text: string): boolean {
  return CANCEL_IT.test(text.trim());
}
