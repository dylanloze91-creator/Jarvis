import type { DebuggerOutput } from './engine/specialistSchemas.js';

/**
 * La méthode d'une mission de code (tâche 03o) : la demande découpée en cas, un essai par cas, et une correction qui
 * part de la sortie de l'essai. Ce qui se vérifie l'est ici, sans modèle ; le reste tient en consignes courtes.
 */
export interface TaskCase {
  /** Les mots de la demande : l'essai porte ce titre. */
  asked: string;
  /** Appels à la suite et résultat attendu. Vide : ne se vérifie pas par un essai (couleur, texte). */
  check: string;
}

export const MAX_TASK_CASES = 10;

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
    else if (cases.length < MAX_TASK_CASES) cases.push({ asked, check: field('essai').slice(0, 300) });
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

/** Les lignes qui peuvent porter le titre d'un essai : une chaîne (it, test, une table) ou une fonction d'essai. */
function titles(source: string): string[] {
  return source
    .split(/\r?\n/)
    .filter((line) => !/^\s*(?:\/\/|\/?\*|import\b)/.test(line) && !(/^\s*#/.test(line)))
    .filter((line) => /['"`]|\bdef test_|\bvoid \w|\bTask \w|\bfunc Test/.test(line));
}

/** Les cas sans essai : un titre ne sert qu'à un cas, le plus proche. `sources` : les fichiers d'essai, en entier. */
export function casesWithoutTest(cases: readonly TaskCase[], sources: readonly string[]): TaskCase[] {
  const lines = sources.flatMap(titles).map(words);
  const wanted = cases.filter((item) => item.check);
  const pairs = wanted
    .flatMap((item, at) => lines.map((line, row) => ({ at, row, score: share(words(item.asked), line) })))
    .filter((pair) => pair.score >= 0.6)
    .sort((a, b) => b.score - a.score);
  const found = new Set<number>();
  const used = new Set<number>();
  for (const pair of pairs) {
    if (found.has(pair.at) || used.has(pair.row)) continue;
    found.add(pair.at);
    used.add(pair.row);
  }
  return wanted.filter((_, at) => !found.has(at));
}

/** Ajouté à la demande du plan. */
export const CASES_PLAN_RULE = `Avant le plan, découpe la demande en cas. Ajoute au JSON "cas": [{"demande": "les mots de la demande", "essai": "appels à la suite, puis résultat attendu"}].
- Une ligne par chose à obtenir, ${MAX_TASK_CASES} au plus. Une petite demande n'en a qu'un.
- Prends la phrase au mot : « écarté deux fois de suite » donne deux appels à la suite, rien entre les deux.
- "essai" reste vide seulement si ça ne se vérifie pas par un essai (couleur, texte affiché).
- S'il y a un essai à écrire, mets son fichier dans "fichiers" et la suite qui le lance dans "tests".`;

const caseLine = (item: TaskCase, index: number): string => `${index + 1}. « ${item.asked} »${item.check ? ` : ${item.check}` : ' (sans essai)'}`;

/** Ajouté à la demande de modification. */
export function casesEditRule(cases: readonly TaskCase[], uncovered: readonly string[]): string {
  if (!cases.length) return '';
  const parts = [`Les cas de la demande :\n${cases.map(caseLine).join('\n')}`];
  if (cases.some((item) => item.check))
    parts.push('Écris d’abord les essais, un par cas : son titre reprend les mots du cas entre « », et ses appels sont ceux de la demande, sans rien ajouter entre eux. Chacun doit rater avec le code actuel, sauf s’il protège ce qui ne doit pas changer. Écris le code ensuite.');
  if (uncovered.length) parts.push(`Passages de la demande qu’aucun cas ne reprend, à relire :\n${uncovered.map((part) => `- ${part}`).join('\n')}`);
  return parts.join('\n\n');
}

export function missingTestsNudge(missing: readonly TaskCase[], files: readonly string[]): string {
  return `Il manque l’essai de ${missing.length === 1 ? 'ce cas' : 'ces cas'} :\n${missing.map(caseLine).join('\n')}\nAjoute-le${missing.length === 1 ? '' : 's'} dans ${files.join(' ou ')}, avec les mots du cas dans le titre, puis corrige le code si l’essai montre qu’il se trompe.`;
}

/** Ajouté à la demande de correction. */
export const FIX_METHOD = `Méthode :
1. Pars de la sortie ci-dessus : quelle valeur est attendue, quelle valeur est obtenue ?
2. Suis cette valeur à chaque étape, appel par appel, jusqu’à la première qui est fausse. C’est cette ligne qu’il faut corriger.
3. Une piste est à vérifier, pas à suivre : si elle ne colle pas à la sortie, écarte-la et dis-le.`;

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
const unquote = (text: string): string => text.trim().replace(/^[«"“'`\s]+|[»"”'`\s]+$/g, '');

/** Ajouté à la consigne du débogueur. */
export const DIAGNOSIS_PROOF_RULE = `Pour chaque hypothèse, ajoute "preuve" (les mots exacts de la sortie qui la montrent, avec la valeur fausse) et "ligne" (la ligne de code en cause, recopiée du fichier). Une hypothèse dont la preuve n'est pas dans la sortie est écartée.`;

/**
 * Un diagnostic est une piste : une hypothèse qui cite une sortie ou une ligne introuvable est écartée (une cause fausse
 * suivie sans contrôle a coûté un essai à la mission 3). Sans citation, elle reste, dite « sans preuve ».
 */
export function checkDiagnosis(
  output: DebuggerOutput,
  seen: readonly string[],
  readFile: (path: string) => string | null,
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
      proof && !shown.includes(proof)
        ? `« ${unquote(item.preuve!).slice(0, 120)} » n’est pas dans la sortie`
        : source !== null && !squeeze(source).includes(line)
          ? `la ligne « ${unquote(item.ligne!).slice(0, 120)} » n’est pas dans ${item.file}`
          : null;
    if (why) rejected.push(`${item.cause.slice(0, 160)} : ${why}`);
    else kept.push(`${chosen ? '→ ' : '- '}${item.cause}${item.file ? ` (${item.file})` : ''} : ${item.fix}${proof ? ` [vu dans la sortie : « ${unquote(item.preuve!).slice(0, 160)} »]` : ' [sans preuve]'}`);
  }
  return { text: kept.join('\n'), rejected };
}
