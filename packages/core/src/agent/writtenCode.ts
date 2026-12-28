/**
 * « Donne-moi une formule Excel qui… » : la réponse est un texte à écrire, aucun outil n'y sert (tâche 04f).
 *
 * Mesuré par le testeur le 28 décembre 2026 sur la vraie demande : avec les deux outils du filet, le modèle
 * de code répond bien 9 fois sur 23 (sinon du charabia) ; sans outil, 20 fois sur 20.
 *
 * La règle ne dit oui que si la phrase demande clairement d'écrire ou d'expliquer du code. Dans le doute
 * (« peux-tu me fermer Excel », « quel est le code wifi ? », « corrige mon programme »), l'équipe Code garde
 * le filet, donc le moyen de passer la main. Pur.
 */
const LANGUAGE = '(?:excel|sheets|python|javascript|typescript|node|powershell|bash|batch|html|css|sql|json|java|rust|php|vba|c\\+\\+|c#)';
const END = '(?![\\p{L}\\d])';
/** Une formule, une regex, une requête : un texte court, jamais un fichier du PC ni un projet. */
const FORMULA = `(?:formules?(?! (?:1|un|de politesse|magique|e)${END})|regex|regexp|expressions? r[ée]guli[èe]res?|requ[êe]tes? sql|somme conditionnelle|recherche[vhx])`;
/** Le mot du tableur ou du langage : sans lui, « la formule chimique de l'eau » ou « la formule du PC » ne comptent pas. */
const SHEET = /(?<![\p{L}\d])(?:excel|sheets|calc|tableurs?|classeurs?|colonnes?|cellules?|lignes?|sommes?|moyennes?|additionne\p{L}*|recherche[vhx]|[A-Z]{1,2}\d{1,4}|reg\p{L}+|sql)(?![\p{L}\d])/iu;
/** Du code : « un code qui… », « un script Python » ; jamais « le code du portail » ni « le programme de ma journée ». */
const CODE = `(?:scripts?|fonctions?|macros?|classes?|algorithmes?|boucles?|(?:codes?|programmes?|exemples?)(?= (?:qui|en ${LANGUAGE}|${LANGUAGE}|de code)${END}))`;
const NEW = '(?:une?|des|du|deux|trois|petite?s?|simples?|bonnes?|autres?|quelques|courte?s?)';
const A = `(?:${NEW}|la|le|les|cette?|ces|l')`;
const HELLO = "(?:(?:jarvis|dis|ok|bon|alors|euh+|et|stp|s'il te pla[iî]t|maintenant|(?:sur|dans|en|avec) (?:excel|(?:google )?sheets|python|javascript|sql))[ ,]+)*";
const POLITE = "(?:(?:est-ce que )?tu (?:peux|pourrais) |(?:peux|pourrais)[- ]tu |je (?:voudrais|veux) |j'aimerais |il me (?:faut|faudrait) |j'ai besoin d(?:e |'))?(?:que tu )?(?:m'|me )?";
const WRITE = "(?:(?:donne[rsz]?|corrige[rsz]?|[ée]cri(?:s|re|ves)|fai(?:s|re)|fasses|r[ée]dige[rs]?|g[ée]n[èée]re[rs]?|code[rs]?|propose[rs]?|trouve[rs]?|montre[rs]?|cr[ée]{1,2}(?:es?|r)?|pr[ée]pare[rs]?)(?:[- ]moi)? )?";
const EXPLAIN = "(?:explique[rs]?(?:[- ]moi)?|c'est quoi|qu'est-ce qu(?:e|'est|e c'est)(?: qu)?|(?:[àa] quoi|comment)(?: [çc]a)? (?:sert|servent|marche|fonctionne)|comment (?:on |je )?(?:fai(?:t|s|re)|[ée]cri(?:t|s|re)|utilise[rs]?)|quelle est|quelle)";
/** « Et quand c'est non ? », « et avec une deuxième condition » : la suite de ce qui vient d'être écrit. */
const CONTINUES = new RegExp(`^(?:(?:mais|ok|non|euh)[ ,]+)*(?:(?:et|ou)[ ,]+(?:si|quand|avec|sans|en ${LANGUAGE})|(?:donne|propose|[ée]cris)[- ]moi une autre)${END}`, 'iu');
/** … sauf si elle demande une nouvelle chose à faire (« et quand tu as fini, éteins le PC »). */
const NEW_ORDER = /(?<!\p{L})(?:[ée]tein|ferm|arr[êe]t|ouvr|lanc|ajout|cr[ée]|fai[st]|met|coup|bloqu|jou|envoi|enregistr|supprim|rappel|cherch|ex[ée]cut)\p{L}*/iu;

const u = (source: string): RegExp => new RegExp(source, 'iu');
const ASKS_FORMULA = u(`^${HELLO}(?:${POLITE}${WRITE}|${EXPLAIN} )(?:${A} ?)*${FORMULA}${END}`);
/** « Écris un script » ; « le script de la réunion » est peut-être déjà sur le PC. */
const ASKS_CODE = u(`^${HELLO}${POLITE}${WRITE}(?:${NEW} ?)+${CODE}${END}`);
const ASKS_EXPLANATION = u(`^${HELLO}(?:${POLITE})?${EXPLAIN} (?:(?:${NEW} |cette? |ces )+${CODE}${END}|(?:${A} ?)+${CODE}${END}.*(?<![\\p{L}])${LANGUAGE}${END}|la boucle (?:for|while)${END})`);
/** « Comment je fais une somme en Excel ? » : le mode d'emploi, en phrases. */
const ASKS_HOW = u(`^(?:sur|dans|en|avec) ${LANGUAGE}[ ,]+comment .{3,}|^${HELLO}comment .{3,120}(?<!\\p{L})(?:${LANGUAGE}|${FORMULA})${END}`);

const THEN = "(?:[,;.]|(?<!\\p{L})(?:et|puis|ensuite))\\s+(?:(?:et|puis|ensuite)\\s+)?";
/** « … et enregistre-le sur le Bureau », « … puis fais-la tourner » : un geste sur ce qui vient d'être écrit. */
const THEN_ON_IT = u(`${THEN}(?:\\p{L}+-(?:le|la|les)${END}|(?:l'|le |la |les )?(?:enregistre|sauvegarde|sauve|envoie|ouvre|ex[ée]cute|lance|teste|copie|colle|range|installe)[rsz]? (?:le|la|les) (?:sur|dans|[àa]|au|puis|et|tout de suite)${END}|(?:mets|ajoute|ins[èe]re)[- ](?:le|la|les) (?:sur|dans)${END})`);
/** Pour un script, tout geste en second compte ; dans une formule, « et mets le résultat en C1 » en fait partie. */
const gestureThen = (verbs: string): RegExp => u(`${THEN}(?:tu )?(?:me )?(?:le |la |les |l')?(?:${verbs}|enregistre|sauvegarde|envoie|ouvre|ferme|quitte|arr[êe]te|[ée]tein|ex[ée]cute|lance|teste|installe|t[ée]l[ée]charge)[rsz]?${END}`);
const THEN_GESTURE = gestureThen('supprime');
const FORMULA_THEN_GESTURE = gestureThen('coupe');
/** Un fichier ou un endroit précis du PC. */
const NAMED_PLACE = /(?<![\p{L}\d])(?:(?:mon|ma|mes) (?:fichiers?|dossiers?|projets?|scripts?|codes?|programmes?)|(?:sur|dans) (?:le |mon |mes )(?:bureau|pc|disque|documents|t[ée]l[ée]chargements|dossier|projet)|[\w-]+\.(?:xlsx?|csv|py|[cm]?[jt]sx?|ps1|html?|sh|bat|cmd|ipynb|txt|docx?|pdf))(?![\p{L}\d])/iu;

/** « Dans un nouveau fichier », « et crée le classeur », « et copie ça » : le texte seul ne suffit pas. */
const WANTS_FILE = u(`(?<!\\p{L})(?:(?:dans|sur) (?:documents|t[ée]l[ée]chargements|images|(?:une? |le )?(?:nouveau |nouvelle )?(?:fichier|dossier|cl[ée] usb))|cr[ée]e[rsz]? (?:une? |le |la )(?:nouveau )?(?:fichier|dossier|classeur|document)|copie[rsz]? (?:[çc]a|cela|tout))${END}`);

const clean = (text: string): string => text.normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const onlyText = (said: string): boolean => !THEN_ON_IT.test(said) && !THEN_GESTURE.test(said) && !NAMED_PLACE.test(said) && !WANTS_FILE.test(said);
const formula = (said: string): boolean => ASKS_FORMULA.test(said) && SHEET.test(said) && !THEN_ON_IT.test(said) && !FORMULA_THEN_GESTURE.test(said) && !WANTS_FILE.test(said);
const explanation = (said: string): boolean => (ASKS_EXPLANATION.test(said) || ASKS_HOW.test(said)) && onlyText(said);
const script = (said: string): boolean => ASKS_CODE.test(said) && onlyText(said);

/** La règle sur la phrase, ou sur la demande qu'elle prolonge (« et quand c'est non ? », « et en Python ? »). */
function holds(rule: (said: string) => boolean, request: string, before: readonly string[]): boolean {
  // Un long texte collé n'est pas une phrase à lire par règles.
  if (request.length > 2_000) return false;
  const said = clean(request);
  if (rule(said)) return true;
  const continues = CONTINUES.test(said) && said.length <= 80 && !NEW_ORDER.test(said) && onlyText(said);
  return continues && before.length > 0 && holds(rule, before.at(-1)!, before.slice(0, -1));
}

/** Une formule ou une explication : jamais un projet, donc jamais une mission à proposer. */
export const asksFormula = (request: string, before: readonly string[] = []): boolean => holds((said) => formula(said) || explanation(said), request, before);

/** Du code, une formule ou une explication à écrire, sans geste sur le PC. `before` : les demandes d'avant. */
export const asksWrittenCode = (request: string, before: readonly string[] = []): boolean => holds((said) => formula(said) || explanation(said) || script(said), request, before);
