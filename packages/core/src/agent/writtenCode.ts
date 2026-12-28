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
/** Une formule, une regex, une requête, une commande : un texte court, jamais un fichier du PC ni un projet. */
const FORMULA = `(?:formules?(?! (?:1|un|de politesse|magique|e)${END})|regex|regexp|expressions? r[ée]guli[èe]res?|requ[êe]tes? sql|somme conditionnelle|commandes? (?:${LANGUAGE}|git))`;
/** Du code : « un code qui… », « un script Python » ; jamais « le code du portail » ni « le programme de ma journée ». */
const CODE = `(?:scripts?|fonctions?|macros?|classes?|algorithmes?|boucles?|(?:codes?|programmes?|exemples?)(?= (?:qui|en ${LANGUAGE}|${LANGUAGE}|de code)${END}))`;
const A = "(?:une?|des|du|la|le|les|cette?|ces|deux|trois|petite?s?|simples?|bonnes?|l'|quelques|courte?s?)";
const HELLO = "(?:(?:jarvis|dis|ok|bon|alors|euh+|et|stp|s'il te pla[iî]t|maintenant)[ ,]+)*";
const POLITE = "(?:(?:est-ce que )?tu (?:peux|pourrais) |(?:peux|pourrais)[- ]tu |je (?:voudrais|veux) |j'aimerais |il me (?:faut|faudrait) |j'ai besoin d(?:e |'))?(?:que tu )?(?:m'|me )?";
const WRITE = "(?:(?:donne[rsz]?|[ée]cri(?:s|re|ves)|fai(?:s|re)|fasses|r[ée]dige[rs]?|g[ée]n[èée]re[rs]?|code[rs]?|propose[rs]?|trouve[rs]?|montre[rs]?|cr[ée]{1,2}(?:es?|r)?|pr[ée]pare[rs]?)(?:[- ]moi)? )?";
const EXPLAIN = "(?:explique[rs]?(?:[- ]moi)?|c'est quoi|qu'est-ce qu(?:e|'est|e c'est)(?: qu)?|(?:[àa] quoi|comment)(?: [çc]a)? (?:sert|servent|marche|fonctionne)|comment (?:on |je )?(?:fai(?:t|s|re)|[ée]cri(?:t|s|re)|utilise[rs]?)|quelle est|quelle)";
/** « Et quand c'est non ? », « avec une deuxième condition » : la suite de ce qui vient d'être écrit. */
const CONTINUES = /^(?:(?:et|mais|ok|non)[ ,]+)*(?:si|quand|avec|sans|pour|en|plut[ôo]t|la m[êe]me|le m[êe]me|pareil)(?![\p{L}\d])/iu;

const u = (source: string): RegExp => new RegExp(source, 'iu');
const ASKS_FORMULA = u(`^${HELLO}(?:${POLITE}${WRITE}|${EXPLAIN} )(?:${A} ?)*${FORMULA}${END}`);
const ASKS_CODE = u(`^${HELLO}${POLITE}${WRITE}(?:${A} ?)+${CODE}${END}`);
const ASKS_EXPLANATION = u(`^${HELLO}(?:${POLITE})?${EXPLAIN} (?:${A} ?)+${CODE}${END}`);

const THEN = "(?:[,;.]|(?<!\\p{L})(?:et|puis|ensuite))\\s+(?:(?:et|puis|ensuite)\\s+)?";
/** « … et enregistre-le sur le Bureau », « … puis fais-la tourner » : un geste sur ce qui vient d'être écrit. */
const THEN_ON_IT = u(`${THEN}(?:\\p{L}+-(?:le|la|les)${END}|(?:l'|le |la |les )?(?:enregistre|sauvegarde|sauve|envoie|ouvre|ex[ée]cute|lance|teste|copie|colle|range|installe)[rsz]? (?:le|la|les) (?:sur|dans|[àa]|au|puis|et|tout de suite)${END}|(?:mets|ajoute|ins[èe]re)[- ](?:le|la|les) (?:sur|dans)${END})`);
/** Pour un script, tout geste en second compte ; dans une formule, « et mets le résultat en C1 » en fait partie. */
const THEN_GESTURE = u(`${THEN}(?:enregistre|sauvegarde|envoie|ouvre|ferme|ex[ée]cute|lance|teste|installe|supprime|t[ée]l[ée]charge)[rsz]?${END}`);
/** Un fichier ou un endroit précis du PC. */
const NAMED_PLACE = /(?<![\p{L}\d])(?:(?:mon|ma|mes) (?:fichiers?|dossiers?|projets?|scripts?|codes?|programmes?)|(?:sur|dans) (?:le |mon |mes )(?:bureau|pc|disque|documents|t[ée]l[ée]chargements|dossier|projet)|[\w-]+\.(?:xlsx?|csv|py|[cm]?[jt]sx?|ps1|html?|txt|docx?|pdf))(?![\p{L}\d])/iu;

const clean = (text: string): string => text.normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const formula = (said: string): boolean => ASKS_FORMULA.test(said) && !THEN_ON_IT.test(said);
const explanation = (said: string): boolean => ASKS_EXPLANATION.test(said) && !THEN_ON_IT.test(said) && !THEN_GESTURE.test(said) && !NAMED_PLACE.test(said);
const script = (said: string): boolean => ASKS_CODE.test(said) && !THEN_ON_IT.test(said) && !THEN_GESTURE.test(said) && !NAMED_PLACE.test(said);

/** La règle sur la phrase, ou sur la demande qu'elle prolonge (« et quand c'est non ? », « et en Python ? »). */
function holds(rule: (said: string) => boolean, request: string, before: readonly string[]): boolean {
  const said = clean(request);
  if (rule(said)) return true;
  const continues = CONTINUES.test(said) && said.length <= 80 && !THEN_ON_IT.test(said) && !THEN_GESTURE.test(said) && !NAMED_PLACE.test(said);
  return continues && before.length > 0 && holds(rule, before.at(-1)!, before.slice(0, -1));
}

/** Une formule ou une explication : jamais un projet, donc jamais une mission à proposer. */
export const asksFormula = (request: string, before: readonly string[] = []): boolean => holds((said) => formula(said) || explanation(said), request, before);

/** Du code, une formule ou une explication à écrire, sans geste sur le PC. `before` : les demandes d'avant. */
export const asksWrittenCode = (request: string, before: readonly string[] = []): boolean => holds((said) => formula(said) || explanation(said) || script(said), request, before);
