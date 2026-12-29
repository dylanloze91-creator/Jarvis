import type { AnswerNote } from './casseExpres.js';
import type { DebuggerOutput } from './engine/specialistSchemas.js';
import { computeFormula, sameResult, sayValue } from './formule.js';
import { closing, mask, onlyResult, readTests, type ReadTest } from './testAsserts.js';

/**
 * La méthode d'une mission de code (tâche 03o) : la demande découpée en cas, un essai par cas, et une correction qui
 * part de la sortie de l'essai. Ce qui se vérifie l'est ici, sans modèle ; le reste tient en consignes courtes.
 */
/** Un départ (avec ses appels) et le résultat attendu. */
export interface CaseExample {
  from: string;
  expect: string;
}

export interface TaskCase {
  /** Les mots de la demande : l'essai porte ce titre. */
  asked: string;
  /** Appels à la suite et résultat attendu. Vide : ne se vérifie pas par un essai (couleur, texte). */
  check: string;
  /**
   * Deux départs qui doivent donner deux résultats différents. Avec un seul résultat, l'essai reste vert sur un code qui le
   * rend toujours : « reprendre rend l'état d'avant », essayé depuis « neuve » seulement (mission 3, 29 décembre).
   */
  examples?: CaseExample[];
}

export const MAX_TASK_CASES = 10;
/** Place laissée aux cas dans la réponse du plan : sans elle, une demande longue coupait le JSON. */
export const CASES_TOKENS = 1_000;

const SMALL = new Set(
  'les des une aux est sont que qui quoi dans pour par sur avec sans mais donc son ses leur leurs elle ils elles ce cet cette ces mon mes ton tes the and for'.split(' '),
);

function words(text: string): Set<string> {
  const flat = text
    .replace(/\\u([0-9a-f]{4})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return new Set((flat.match(/[a-z0-9]+/g) ?? []).filter((word) => (word.length > 2 || /\d/.test(word)) && !SMALL.has(word)));
}

/** Part des mots de `wanted` présents dans `text`. */
function share(wanted: Set<string>, text: Set<string>): number {
  if (!wanted.size) return 0;
  return [...wanted].filter((word) => text.has(word)).length / wanted.size;
}

/** Les cas du plan, tels que le modèle les rend. Un cas dont les mots ne viennent pas de la demande est écarté. */
export function readCases(raw: unknown, request: string): { cases: TaskCase[]; invented: string[] } {
  const said = words(request);
  const cases: TaskCase[] = [];
  const invented: string[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const field = (name: string): string => {
      const value = item && typeof item === 'object' ? (item as Record<string, unknown>)[name] : undefined;
      return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
    };
    const asked = (typeof item === 'string' ? item : field('demande')).replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!asked || cases.some((known) => known.asked === asked)) continue;
    if (share(words(asked), said) < 0.5) invented.push(asked);
    else if (cases.length < MAX_TASK_CASES) {
      const given = item && typeof item === 'object' ? (item as Record<string, unknown>).exemples : undefined;
      const text = (value: unknown): string => (value === undefined ? '' : ((typeof value === 'string' && value.trim()) || JSON.stringify(value)).replace(/\s+/g, ' ').slice(0, 160));
      const examples = (Array.isArray(given) ? given : [])
        .map((one) => (one && typeof one === 'object' ? (one as Record<string, unknown>) : {}))
        .map((one) => ({ from: text(one.depart ?? one['départ']), expect: text('attendu' in one ? one.attendu : (one.resultat ?? one['résultat'])) }))
        .filter((one) => one.from && one.expect)
        .slice(0, 4);
      const check = field('essai').slice(0, 300) || examples.map((one) => `${one.from} → ${one.expect}`).join(' ; ') || (Array.isArray(given) && given.length ? text(given) : '');
      cases.push({ asked, check, ...(examples.length ? { examples } : {}) });
    }
  }
  return { cases, invented };
}

/** Les phrases de la demande qu'aucun cas ne reprend : à relire, pas forcément des oublis. */
export function uncoveredParts(request: string, cases: readonly TaskCase[]): string[] {
  const covered = words(cases.map((item) => item.asked).join(' '));
  return request
    .split(/\n+|;|[.!?](?=\s|$)/)
    .map((part) => part.replace(/^[\s\-*•]+/, '').trim())
    .filter((part) => !part.endsWith(':') && words(part).size >= 3 && share(words(part), covered) < 0.5)
    .slice(0, 5)
    .map((part) => part.slice(0, 160));
}

/** Le premier texte entre guillemets d'une ligne. */
const FIRST_STRING = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/;

/**
 * Les titres d'essais : it, test, une ligne de table (« ['nom', … »), un titre à la ligne, ou une fonction d'essai (Python, .NET, Go).
 * Une vérification (`expect(x).toBe('ecartee')`), un commentaire ou un essai sauté n'en sont pas.
 */
function titles(source: string): string[] {
  let skipped = false;
  return source.split(/\r?\n/).flatMap((line) => {
    if (/^\s*(?:\/\/|\/?\*|#)/.test(line)) return [];
    // « it.skip( » seul sur sa ligne : le titre d'après ne tourne pas.
    const off = skipped;
    skipped = /^\s*(?:it|test|describe)\.(?:skip|todo|fails)\(\s*$/.test(line);
    if (off) return [];
    const named = /^\s*(?:async\s+)?def (test_\w+)|\b(?:void|Task)\s+(\w+)\s*\(|\bfunc (Test\w+)/.exec(line);
    if (named) return [(named[1] ?? named[2] ?? named[3])!];
    const call = /^\s*(?:it|test|describe)((?:\.\w+)*)\s*[(`]/.exec(line);
    if (call ? /\.(?:skip|todo|fails)\b/.test(call[1]!) : !/^\s*(?:[[{]\s*(?:\w+\s*:\s*)?|\]\)\()?['"`]/.test(line)) return [];
    // « it.each(['a', 'b'])('… %s') », « it.skipIf(windows)('…') » : le titre n'est pas le premier texte.
    if (call && /\.(?:each|skipIf|runIf)\b/.test(call[1]!)) return [line];
    const text = FIRST_STRING.exec(line);
    return text ? [(text[1] ?? text[2] ?? text[3])!] : [];
  });
}

/** Les cas sans essai : un titre ne sert qu'à un cas, le plus proche. `sources` : les fichiers d'essai, en entier. */
export function casesWithoutTest(cases: readonly TaskCase[], sources: readonly string[]): TaskCase[] {
  const lines = sources.flatMap(titles).map(words);
  const wanted = cases.filter((item) => item.check);
  const pairs = wanted
    .flatMap((item, at) => lines.map((line, row) => ({ at, row, score: share(words(item.asked), line), exact: share(line, words(item.asked)) })))
    .filter((pair) => pair.score >= 0.6)
    .sort((a, b) => b.score - a.score || b.exact - a.exact);
  const found = new Set<number>();
  const used = new Set<number>();
  for (const pair of pairs) {
    if (found.has(pair.at) || used.has(pair.row)) continue;
    found.add(pair.at);
    used.add(pair.row);
  }
  return wanted.filter((_, at) => !found.has(at));
}

/** « Jamais modifiée », « donne une erreur » : un seul résultat possible, il n'y a rien à opposer. */
const ONE_RESULT = /\bjamais (?:modifi|chang|touch|perd|effac|supprim)|\binchange|\bintact|\bsans (?:rien )?(?:changer|modifier|toucher)|\bne (?:change|bouge|modifie)\w* (?:pas|rien)|\berreur/;
/** Ce qui suit est le résultat demandé, pas le départ. */
const GIVEN = /\b(?:redevien|devien|donne|rend|renvoie|retourne|vaut|valent|reste|passe a|affiche)/;
const flat = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Les exemples du plan ne distinguent rien : aucun, un seul, ou toujours le même résultat. */
export function sameResultOnly(item: TaskCase): boolean {
  return Boolean(item.check) && !ONE_RESULT.test(flat(item.asked)) && new Set((item.examples ?? []).map((one) => one.expect)).size < 2;
}

/** « redevient neuve » : la demande donne elle-même le résultat, il n'y en a pas d'autre à chercher. */
function resultInDemand(item: TaskCase, only: string): boolean {
  const asked = flat(item.asked);
  const value = /^['"`]?([^'"`]+)['"`]?$/.exec(flat(only))?.[1]?.trim();
  const after = asked.slice(Math.max(0, asked.search(GIVEN)));
  if (value && GIVEN.test(asked) && new RegExp(`(?:^|[^a-z0-9])${value.replace(/[^a-z0-9 ]/g, '.')}(?:$|[^a-z0-9])`).test(after)) return true;
  return /^(?:null|undefined|''|\[\]|\{\})$/.test(only) && /\b(?:enleve|retire|efface|vide|supprime)/.test(asked);
}

const CHECKS_NOTHING = 'il ne vérifie aucun résultat';

/** Les essais d'un cas, avec le numéro de leur fichier. */
export function testsOfCase(item: TaskCase, sources: readonly string[], all: readonly TaskCase[] = [item]): { file: number; test: ReadTest }[] {
  const near = sources.flatMap((source, file) => readTests(source).map((test) => ({ file, test, title: words(test.title) }))).filter(({ title }) => share(words(item.asked), title) >= 0.6);
  // Un essai compte pour le cas dont il est le plus proche : « deux fois de suite » ne prouve pas le cas simple.
  const rank = (one: TaskCase, title: Set<string>): number => share(words(one.asked), title) + share(title, words(one.asked)) / 10;
  const own = near.filter(({ title }) => all.every((other) => !other.check || rank(other, title) <= rank(item, title)));
  return (own.length ? own : near).map(({ file, test }) => ({ file, test }));
}

/** Devant la raison : Jarvis n'a pas pu mettre l'essai à l'épreuve. Ce n'est pas un reproche fait à l'essai. */
export const UNPROVEN = 'pas prouvé';

export const SURVIVED = {
  fige: 'il reste vert quand Jarvis fait répondre au code toujours la même chose',
  un: 'il n’attend qu’un seul résultat : un code qui le rendrait toujours passerait',
  autre: 'il reste vert quand Jarvis change ce que le code répond',
  sansCode: `${UNPROVEN} : son essai ne se sert pas du code que Jarvis sait changer`,
  rien: `${UNPROVEN} : le code agit sans rien rendre, Jarvis n’a rien à changer`,
  pasMesure: `${UNPROVEN} : Jarvis n’a pas pu mettre son essai à l’épreuve`,
} as const;

/** Les valeurs simples d'une réponse notée : « neuve » dans `{"etat":"neuve"}`. */
function leaves(text: string): string[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return [text];
  }
  const out: string[] = [];
  const walk = (one: unknown, depth: number): void => {
    if (out.length > 200 || depth > 6) return;
    if (one === null) out.push('null');
    else if (typeof one === 'string') out.push(one === '' ? "''" : one);
    else if (typeof one !== 'object') out.push(String(one));
    else {
      const inside = Array.isArray(one) ? one : Object.values(one);
      if (!inside.length) out.push(Array.isArray(one) ? '[]' : '{}');
      for (const each of inside) walk(each, depth + 1);
    }
  };
  walk(value, 0);
  return out;
}

/**
 * Ce que l'essai d'un cas a vraiment reçu du code, d'après les réponses notées pendant qu'il tournait (jamais d'après la
 * lecture de l'essai). Ne comptent que les fonctions que le cas nomme ; s'il n'en nomme aucune, toutes.
 * - `plusieurs` : une fonction a donné plusieurs réponses ;
 * - `un-demande` : une seule, et la demande n'en veut pas d'autre (« jamais modifiée », une erreur, « redevient neuve ») ;
 * - `un` : une seule, alors que la demande en permet d'autres ;
 * - `rien` : le code n'a rien rendu ; `aucune` : rien n'a été noté.
 */
export function answersSeen(item: TaskCase, notes: readonly AnswerNote[]): 'plusieurs' | 'un-demande' | 'un' | 'rien' | 'aucune' {
  const named = notes.filter((note) => new RegExp(`(?<![\\w$])${note.name.replace(/\$/g, '\\$')}(?![\\w$])`).test(item.check));
  const own = named.length ? named : notes;
  if (!own.length) return 'aucune';
  if (own.every((note) => note.kind === 'rien')) return 'rien';
  const byName = new Map<string, Set<string>>();
  for (const note of own) byName.set(note.name, (byName.get(note.name) ?? new Set()).add(`${note.kind} ${note.text}`));
  if ([...byName.values()].some((answers) => answers.size > 1)) return 'plusieurs';
  const wanted = ONE_RESULT.test(flat(item.asked)) || own.some((note) => note.kind === 'erreur' || (note.kind === 'valeur' && leaves(note.text).some((leaf) => resultInDemand(item, leaf))));
  return wanted ? 'un-demande' : 'un';
}

/**
 * Le jugement d'un cas (tâche 03o, troisième retour). `run` relance ses essais devant du code qui répond faux et dit s'ils
 * sont restés verts (`null` : pas mesurable), avec les vraies réponses notées. Rend la raison du doute, ou `null` : l'essai
 * a rougi, il prouve quelque chose. Rien ici ne lit l'essai.
 */
export async function judgeCase(
  item: TaskCase,
  run: (how: 'fige' | 'autre' | 'explose') => Promise<{ green: boolean | null; notes: readonly AnswerNote[] }>,
): Promise<string | null> {
  const frozen = await run('fige');
  if (frozen.green === false) return null;
  if (frozen.green === null) return SURVIVED.pasMesure;
  // Resté vert. Les réponses notées disent ce que l'essai a reçu ; aucune : il ne s'est pas servi du code, sauf s'il
  // rougit quand le code explose (alors c'est la note qui a manqué).
  const seen = answersSeen(item, frozen.notes);
  if (seen === 'aucune') return (await run('explose')).green === false ? SURVIVED.pasMesure : SURVIVED.sansCode;
  if (seen === 'rien') return SURVIVED.rien;
  if (seen === 'plusieurs') return SURVIVED.fige;
  if (seen === 'un') {
    // La réponse reçue est montrée telle que le code l'a rendue : c'est elle que l'essai attend à chaque fois.
    const got = frozen.notes.filter((note) => note.kind === 'valeur').at(-1)?.text;
    return got ? SURVIVED.un.replace(' : ', ` (le code a toujours répondu ${got.slice(0, 80)}) : `) : SURVIVED.un;
  }
  // Un seul résultat possible d'après la demande : c'est la réponse changée qui juge.
  const changed = (await run('autre')).green;
  return changed === false ? null : changed === true ? SURVIVED.autre : SURVIVED.pasMesure;
}

/**
 * Pourquoi l'essai d'un cas ne prouve pas grand-chose ; `null` : rien à redire, ou pas lisible (Python, .NET).
 * Un essai qui n'attend qu'un résultat reste vert sur un code qui le rend toujours : ses vérifications doivent en attendre
 * deux différents pour la même chose regardée. Les mots du plan n'entrent pas en compte.
 */
export function weakTest(item: TaskCase, sources: readonly string[], all: readonly TaskCase[] = [item]): string | null {
  if (!item.check) return null;
  const own = testsOfCase(item, sources, all).map(({ test }) => test);
  if (own.length && own.every((test) => test.bare)) return CHECKS_NOTHING;
  if (ONE_RESULT.test(flat(item.asked))) return null;
  const only = onlyResult(own);
  if (only === null) return null;
  if (resultInDemand(item, only)) return null;
  return `il n’attend qu’un seul résultat${only ? ` (${only.slice(0, 80)})` : ''} : un code qui le rendrait toujours passerait`;
}

/** Ajouté à la demande du plan. */
export const CASES_PLAN_RULE = `Découpe aussi la demande en cas. Ajoute à la fin du JSON, après "tests" : "cas": [{"demande": "les mots de la demande", "exemples": [{"depart": "départ, puis appels à la suite", "attendu": "résultat"}, {"depart": "un autre départ, mêmes appels", "attendu": "un résultat différent"}]}].
- Une ligne par chose à obtenir, ${MAX_TASK_CASES} au plus. Une petite demande n'en a qu'un.
- Prends la phrase au mot : « écarté deux fois de suite » donne deux appels à la suite, rien entre les deux.
- Deux exemples par cas, avec deux résultats différents : un code qui rendrait toujours la même valeur doit rater. « Rend l’état d’avant » se vérifie depuis deux états différents ; « ignore les accents » avec un accent d’un seul côté, et un mot qui ne doit pas être trouvé.
- "exemples" reste vide seulement si ça ne se vérifie pas par un essai (couleur, texte affiché).
- S'il y a un essai à écrire, mets son fichier dans "fichiers" et la suite qui le lance dans "tests".`;

const caseLine = (item: TaskCase, index: number): string => `${index + 1}. « ${item.asked} »${item.check ? ` : ${item.check}` : ' (sans essai)'}`;

/** Ajouté à la demande de modification. */
export function casesEditRule(cases: readonly TaskCase[], uncovered: readonly string[]): string {
  if (!cases.length) return '';
  const parts = [`Les cas de la demande :\n${cases.map(caseLine).join('\n')}`];
  if (cases.some((item) => item.check))
    parts.push('Écris d’abord les essais, un par cas : son titre reprend les mots du cas entre « », et ses appels sont ceux de la demande, sans rien ajouter entre eux. Chaque essai vérifie les deux exemples du cas, avec leurs deux résultats. Chacun doit rater avec le code actuel, sauf s’il protège ce qui ne doit pas changer. Écris le code ensuite.');
  const flatCases = cases.map((item, index) => ({ item, index })).filter(({ item }) => sameResultOnly(item));
  if (flatCases.length)
    parts.push(`${flatCases.length === 1 ? `Le cas ${flatCases[0]!.index + 1} n’a` : `Les cas ${flatCases.map(({ index }) => index + 1).join(', ')} n’ont`} qu’un seul résultat attendu : un code qui le rendrait toujours passerait. Relis la demande et trouve un départ qui doit donner un autre résultat ; mets les deux dans l’essai.`);
  if (uncovered.length) parts.push(`Passages de la demande qu’aucun cas ne reprend, à relire :\n${uncovered.map((part) => `- ${part}`).join('\n')}`);
  return parts.join('\n\n');
}

export function missingTestsNudge(missing: readonly TaskCase[], files: readonly string[]): string {
  return `Il manque l’essai de ${missing.length === 1 ? 'ce cas' : 'ces cas'} :\n${missing.map(caseLine).join('\n')}\nAjoute-le${missing.length === 1 ? '' : 's'} dans ${files.join(' ou ')}, avec les mots du cas dans le titre, puis corrige le code si l’essai montre qu’il se trompe.`;
}

/** Des essais qui resteraient verts avec un code faux. */
export function weakTestsNudge(weak: readonly { asked: string; why: string }[], files: readonly string[]): string {
  return `${weak.length === 1 ? 'Cet essai ne prouve' : 'Ces essais ne prouvent'} pas encore ${weak.length === 1 ? 'son' : 'leur'} cas :\n${weak.map((one) => `- « ${one.asked} » : ${one.why}`).join('\n')}\nDans ${files.join(' ou ')}, vérifie le même appel depuis deux départs qui doivent donner deux résultats différents, d’après la demande et pas d’après ton code. Si l’un des deux rate, c’est le code qu’il faut corriger.`;
}

/** Ajouté à la demande de correction. */
export const FIX_METHOD = `Méthode :
1. Pars de la sortie ci-dessus : quelle valeur est attendue, quelle valeur est obtenue ?
2. Suis cette valeur à chaque étape, appel par appel, jusqu’à la première qui est fausse. C’est cette ligne qu’il faut corriger. Pour un calcul, ne devine pas : donne la formule et les valeurs de l’essai à dev_calcul, avant et après ta correction.
3. Une piste est à vérifier, pas à suivre : si elle ne colle pas à la sortie, écarte-la et dis-le.
4. Avant de toucher une ligne, cherche les autres cas qui y passent : ils doivent marcher encore après.`;

/** Les cas à garder en tête pendant une correction, et ce que la correction d'avant a cassé. */
export function fixCasesRule(cases: readonly TaskCase[], broken: readonly string[]): string {
  return [
    cases.length ? `Tous les cas de la demande doivent marcher à la fin :\n${cases.map(caseLine).join('\n')}` : '',
    broken.length ? `Nouveaux ratés depuis ta correction d’avant (ils ne rataient pas, ou ne tournaient pas, avant elle) :\n${broken.slice(0, 5).map((failure) => `- ${failure.slice(0, 300)}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Les échecs qui ont résisté à la correction d'avant, et ce qu'elle avait changé. */
export function sameFailureRule(failures: readonly string[], changed: readonly string[]): string {
  if (!failures.length) return '';
  return `Toujours en échec après ta correction d’avant :\n${failures.slice(0, 5).map((failure) => `- ${failure.slice(0, 300)}`).join('\n')}${changed.length ? `\nElle avait changé :\n${changed.slice(0, 30).map((line) => line.slice(0, 200)).join('\n')}` : ''}\nLa cause est donc ailleurs. Cherches-en une autre au lieu de retoucher les mêmes lignes.`;
}

/** Les lignes de diff présentes après la correction et pas avant. */
export function changedSince(before: string, after: string): string[] {
  const known = new Set(before.split('\n'));
  return after.split('\n').filter((line) => /^[+-](?![+-]{2} )/.test(line) && line.slice(1).trim() && !known.has(line));
}

const squeeze = (text: string): string => text.normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const unquote = (text: string): string => text.trim().replace(/^[«"“'`\s….]+|[»"”'`\s….]+$/g, '');
/** Citée avec un point en trop ou des points de suspension au milieu : la même. */
function quoted(shown: string, proof: string): boolean {
  if (shown.includes(proof)) return true;
  let from = 0;
  return proof.split(/…|\.{3}/).map((part) => part.trim().replace(/[.,;:]+$/, '')).filter(Boolean).every((part) => {
    const at = shown.indexOf(part, from);
    from = at + part.length;
    return at >= 0;
  });
}

/** Ajouté à la consigne du débogueur. */
export const DIAGNOSIS_PROOF_RULE = `Pour chaque hypothèse, ajoute "preuve" (les mots exacts de la sortie qui la montrent, avec la valeur fausse) et "ligne" (la ligne de code en cause, recopiée du fichier). Une hypothèse dont la preuve n'est pas dans la sortie est écartée.
Si ta correction change un calcul, ajoute "calculs" : [{"formule": "la nouvelle formule, comme dans le code", "valeurs": {"nom": nombre}, "attendu": résultat}], avec les nombres d'au moins deux essais. Jarvis refait chaque calcul : une formule qui ne donne pas le résultat annoncé est écartée. Vérifie-la d'abord avec dev_calcul.`;

/** Ce qui ne se vérifie pas de tête. « Math.max(0, i - 1) » se lit : il ne cache rien. */
const FORMULA = /\b(?:acos|asin|atan2?|cos|sin|tan|sqrt|hypot|cbrt|pow|exp|log(?:2|10)?)\s*\(/;
const formulasIn = (text: string): string[] => [...text.matchAll(new RegExp(FORMULA, 'g'))].map((found) => found[0].replace(/\W/g, ''));
/** Les phrases qui portent une formule sont retirées ; le reste dit où regarder. */
const withoutFormula = (cause: string): string => cause.split(/(?<=[.!?])\s+/).filter((part) => !FORMULA.test(part)).join(' ') || 'Un calcul est en cause';

/** Les calculs d'une piste, refaits par Jarvis. */
function checkSums(item: DebuggerOutput['hypotheses'][number]): { wrong?: string; right?: string; unchecked?: boolean } {
  const done = (item.calculs ?? []).slice(0, 6).map((one) => ({ one, result: computeFormula(one.formule, one.valeurs) }));
  const say = ({ one, result }: (typeof done)[number]): string =>
    `${one.formule.slice(0, 120)}${Object.keys(one.valeurs).length ? ` avec ${Object.entries(one.valeurs).map(([name, value]) => `${name} = ${value}`).join(', ')}` : ''} donne ${result.ok ? sayValue(result.value) : '?'}`;
  const wrong = done.find(({ one, result }) => result.ok && !sameResult(result.value, one.attendu));
  if (wrong) return { wrong: `calcul refait par Jarvis, ${say(wrong)}, pas ${sayValue(wrong.one.attendu)}` };
  const right = done.filter(({ result }) => result.ok);
  // Le calcul montré doit être celui de la correction : « 90 donne 90 » ne prouve rien.
  const shown = new Set(right.flatMap(({ one }) => formulasIn(one.formule)));
  if (right.length && formulasIn(item.fix).every((name) => shown.has(name))) return { right: right.map(say).join(' ; ') };
  return { unchecked: FORMULA.test(`${item.fix} ${item.cause}`) };
}

/** Ce qui compte dans la sortie d'un essai rouge : les noms et les valeurs, pas les durées ni les numéros de ligne. */
export function redResults(failures: readonly string[], excerpt: string): string {
  const values = excerpt.split('\n').map((line) => line.trim()).filter((line) => /^(?:[-+] |AssertionError|Error:|Expected|Received|expected|received|\w*Error: )/.test(line));
  return [...failures].sort().concat(values.map((line) => line.replace(/\b\d+(?:[.,]\d+)?\s?ms\b/g, ''))).join('\n');
}

/**
 * Enlève les « console.log('VOIR', …) » ajoutés pour voir une valeur, et rien d'autre : l'appel est suivi jusqu'à sa vraie
 * parenthèse, le reste de la ligne reste. Un appel mal fermé n'est pas touché.
 */
export function withoutProbes(source: string): string {
  let out = source;
  for (let from = 0; ; ) {
    const masked = mask(out);
    const at = masked.indexOf('console.log(', from);
    if (at < 0) return out;
    from = at + 1;
    const end = closing(masked, at + 'console.log'.length);
    if (end < 0 || !/^\s*['"`]VOIR\b/.test(out.slice(at + 'console.log('.length, end))) continue;
    const line = out.lastIndexOf('\n', at - 1) + 1;
    const before = out.slice(line, at);
    const after = /^[ \t]*;?[ \t]*(?:\/\/[^\r\n]*)?/.exec(out.slice(end + 1))![0];
    const next = /^(?:\r?\n|$)/.exec(out.slice(end + 1 + after.length));
    // Seul sur sa ligne : la ligne part. Mais « if (a) » seul au-dessus tiendrait alors l'instruction d'après.
    const held = /(?:\)|\belse|=>)\s*$/.test(masked.slice(0, line).trimEnd()) && !before.trim();
    if (next && !before.trim() && !held) out = out.slice(0, line) + out.slice(end + 1 + after.length + next[0].length);
    else if (held || (before.trim() && !/[{};]\s*$/.test(before))) out = `${out.slice(0, at)}void 0${out.slice(end + 1)}`;
    else out = out.slice(0, at) + out.slice(end + 1).replace(/^[ \t]*;?[ \t]*/, '');
    from = Math.max(0, line);
  }
}
/** Le code d'un diff, sans les lignes pour voir ni les numéros de ligne. */
export const diffCode = (diff: string): string =>
  diff.split('\n').filter((line) => /^[-+]/.test(line) && !/^\+\s*console\.log\(\s*['"`]VOIR\b/.test(line)).join('\n');

/** Dit au codeur juste après sa correction : l'essai a déjà été relancé. */
export function quickResultNudge(file: string, failures: readonly string[], excerpt: string, same: boolean, seen: readonly string[] = []): string {
  const head = same
    ? 'Aucun résultat n’a changé : les mêmes essais ratent, avec les mêmes valeurs. Ou bien ton nouveau calcul revient au même, ou bien ce n’est pas cette ligne qui décide du résultat : une condition avant elle a déjà répondu.'
    : 'Ce n’est pas encore bon.';
  const next = seen.length
    ? `Les valeurs que tu as demandées :\n${seen.join('\n')}\n\nCompare-les une par une à ce que dit la demande. La première qui n’est pas normale montre la ligne à corriger. Si le code suit bien la demande et que c’est l’essai qui part d’une situation où un autre résultat est normal, corrige le départ de l’essai, jamais le résultat demandé.`
    : 'Prends un seul essai raté et regarde ses vraies valeurs : ajoute dans le code, avant chaque réponse possible, une ligne console.log(\'VOIR\', \'nom\', valeur), puis réponds « prêt ». Jarvis relance l’essai, te montre ces valeurs, et enlève ces lignes à la fin. Pour essayer une formule, utilise dev_calcul.';
  return `${head} Jarvis vient de relancer ${file} : ${failures.length} essai(s) en échec.\n${excerpt.slice(0, 4_000)}\n\n${next}`;
}

/**
 * Un diagnostic est une piste : une hypothèse qui cite une sortie ou une ligne introuvable est écartée (une cause fausse
 * suivie sans contrôle a coûté un essai à la mission 3). Sans citation, elle reste, dite « sans preuve ». `seen` vide (une
 * remarque de la revue n'a pas de sortie) : seule la ligne de code est contrôlée.
 */
export function checkDiagnosis(
  output: DebuggerOutput,
  seen: readonly string[],
  readFile: (path: string) => string | null,
  /** Faux : le codeur n'a pas dev_calcul (fichiers rendus en entier), la formule reste montrée. */
  canCompute = true,
): { text: string; rejected: string[] } {
  const shown = squeeze(seen.join('\n'));
  const kept: string[] = [];
  const rejected: string[] = [];
  const ordered = output.hypotheses.map((item, index) => ({ item, chosen: index === output.chosen })).sort((a, b) => Number(b.chosen) - Number(a.chosen));
  for (const { item, chosen } of ordered) {
    const proof = squeeze(unquote(item.preuve ?? ''));
    const line = squeeze(unquote(item.ligne ?? ''));
    const source = item.file && line ? readFile(item.file) : null;
    const why =
      proof && shown && !quoted(shown, proof)
        ? `« ${unquote(item.preuve!).slice(0, 120)} » n’est pas dans la sortie`
        : source !== null && !quoted(squeeze(source), line)
          ? `la ligne « ${unquote(item.ligne!).slice(0, 120)} » n’est pas dans ${item.file}`
          : null;
    const sum = why ? null : checkSums(item);
    if (why ?? sum?.wrong) rejected.push(`${item.cause.slice(0, 160)} : ${why ?? sum!.wrong}`);
    // Une formule que personne n'a calculée n'est pas montrée : elle a été recopiée deux fois, fausse (mission 7).
    else kept.push(`${chosen ? '→ ' : '- '}${canCompute && sum?.unchecked ? withoutFormula(item.cause) : item.cause}${item.file ? ` (${item.file})` : ''} : ${canCompute && sum?.unchecked ? 'une formule était proposée, mais sans calcul pour la vérifier. Trouve la tienne et essaie-la avec dev_calcul sur les nombres des essais' : item.fix}${sum?.right ? ` [calculé par Jarvis : ${sum.right}]` : ''}${proof && shown ? ` [vu dans la sortie : « ${unquote(item.preuve!).slice(0, 160)} »]` : ' [sans preuve]'}`);
  }
  return { text: kept.join('\n'), rejected };
}
