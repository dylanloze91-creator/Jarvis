/**
 * « Donne-moi une formule Excel qui… » : la réponse est un texte à écrire, aucun outil n'y sert (tâche 04f).
 *
 * Mesuré par le testeur le 28 décembre 2026 sur la vraie demande : avec les deux outils du filet, le modèle
 * de code répond bien 9 fois sur 23 (sinon du charabia) ; sans outil, 20 fois sur 20. L'équipe Code garde le
 * filet quand la phrase demande aussi un geste (ouvrir, lancer, enregistrer, chercher un fichier). Pur.
 */
const CODE_THING =
  /(?<![\p{L}\d])(?:formules?|codes?|scripts?|fonctions?|regex|regexp|expressions? régulières?|requêtes?|sql|programmes?|macros?|vba|classes?|algorithmes?|boucles?|variables?|snippets?|excel|sheets|python|javascript|typescript|powershell|bash|html|css|json|yaml|java|rust|php|c\+\+|c#)(?![\p{L}\d])/iu;

const GESTURE =
  '(?:ouvre|ouvrir|lance|lancer|exécute|exécuter|démarre|ferme|supprime|efface|cherche|trouve|retrouve|envoie|envoyer|copie|déplace|renomme|enregistre|enregistrer|sauvegarde|installe|télécharge|imprime|range|mets|note|ajoute|rappelle|bloque|joue)';
const LEAD = "(?:(?:jarvis|dis|ok|bon|alors|euh|et|stp|s'il te plaît|tu peux|peux-tu|est-ce que tu peux|tu pourrais|pourrais-tu|me|m'|le|la|les)[ ,]+)*";
/** Un geste sur le PC : en tête de phrase, ou en second (« … et enregistre-le sur le Bureau »). */
const ASKS_GESTURE = new RegExp(`(?:^${LEAD}|(?:[,;.]|(?<!\\p{L})(?:et|puis|ensuite))\\s+(?:me |le |la |l'|les )?)${GESTURE}(?!\\p{L})`, 'iu');
/** Un fichier précis du PC : l'équipe Code ne le lit pas elle-même. */
const NAMED_FILE = /(?<![\p{L}\d])(?:(?:mon|ma|mes|ce|cette|le) (?:fichier|dossier|classeur|tableur|document)|(?:sur|dans) (?:le |mon )?(?:bureau|pc|disque|documents|téléchargements)|[\w-]+\.(?:xlsx?|csv|py|[cm]?[jt]sx?|ps1|html?|txt|docx?|pdf))(?![\p{L}\d])/iu;

const clean = (text: string): string => text.normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const gesture = (text: string): boolean => ASKS_GESTURE.test(text) || NAMED_FILE.test(text);

/** Une formule, une regex, une requête : jamais un projet, donc jamais une mission à proposer non plus. */
export function asksFormula(request: string): boolean {
  const said = clean(request);
  return /(?<![\p{L}\d])(?:formules?|regex|regexp|expressions? régulières?|requêtes? sql)(?![\p{L}\d])/iu.test(said) && !/(?<!\p{L})(?:script|programme|appli|application|logiciel|site|outil|projet)s?(?!\p{L})/iu.test(said) && asksWrittenCode(said);
}

/** Du code, une formule ou une explication à écrire, sans geste sur le PC. `before` : les demandes d'avant (« et si c'est non ? »). */
export function asksWrittenCode(request: string, before: readonly string[] = []): boolean {
  const said = clean(request);
  if (!said || gesture(said)) return false;
  return CODE_THING.test(said) || CODE_THING.test(clean(before.at(-1) ?? ''));
}
