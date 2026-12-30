import { suiteExpectsTestCounts } from './projectValidation.js';
import type { TestRunSummary } from './testOutput.js';

/**
 * Une correction est prouvée quand un essai est rouge avec l'ancien code et vert avec le nouveau
 * (tâche 03k). Un essai déjà vert avant ne montre pas la panne, même s'il en porte le nom.
 */
export interface FixProof {
  /** `null` : pas mesurable ici (la raison est dans `note`). Dit tel quel, jamais reproché au codeur. */
  proven: boolean | null;
  note: string;
}

/** Un essai déjà rouge avant la mission l'est encore, sans preuve que ce soit le même échec (tâche 03t). */
export const UNSURE_VERDICT = 'Pas « Réussie », un essai rouge à regarder';
/** Phrase du verdict quand les tests sont verts mais qu'aucun ne montre la panne corrigée. */
/** Carte 03w : le relecteur dit que le code contredit la demande. */
export const REVIEW_CONTRADICTS_VERDICT = 'À relire';

/** La phrase de tête quand le relecteur dit que le code contredit la demande (carte 03w). */
export function reviewContradictsVerdict(remark: string): string {
  return `${REVIEW_CONTRADICTS_VERDICT} : d’après le relecteur, le code contredit la demande : « ${remark.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '')} »`;
}

export const FIX_UNPROVEN_VERDICT = 'Tests verts, correction non prouvée : à vérifier toi-même';

const TEST_FILE = /(?:\.(?:test|spec|testkit)\.[cm]?[jt]sx?$)|(?:(?:^|\/)(?:__tests__|__fixtures__|__snapshots__|tests?|fixtures?)\/)|(?:(?:^|\/)test_[^/]+\.py$)|(?:_test\.(?:py|go)$)/i;
/** .NET (« Calc.Tests/CalcTests.cs », majuscule exigée : « Latest.cs » est du code) et « test.js » à la racine. */
const TEST_FILE_CASED = /(?:^|\/)[^/]+\.Tests?\/|[a-z0-9]Tests?\.cs$|^tests?\.[cm]?[jt]s$/;
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|py|cs|go|rs|java|vue|svelte)$/i;
const TEST_FAILURE = /^(?:test|node:test) /;
/** Un fichier d'essai qui ne se charge pas (« a.test.ts [ a.test.ts ] ») : aucun essai n'a tourné, il ne montre rien. */
const NOT_LOADED = /\s\[ [^\]]+ \]$|^node:test \S+\.[cm]?[jt]sx?(?:\s|$)/;

export function isTestFile(path: string): boolean {
  const clean = path.replace(/\\/g, '/');
  return TEST_FILE.test(clean) || TEST_FILE_CASED.test(clean);
}

export function isSourceFile(path: string): boolean {
  return SOURCE_FILE.test(path) && !isTestFile(path);
}

const testFailures = (runs: readonly TestRunSummary[]): string[] =>
  runs.filter((run) => suiteExpectsTestCounts(run.suite)).flatMap((run) => run.failures.map((f) => `${run.suite}: ${f}`));
const named = (failure: string): boolean => {
  const text = failure.slice(failure.indexOf(': ') + 2);
  return TEST_FAILURE.test(text) && !NOT_LOADED.test(text);
};

/** Les essais changés qu'aucune suite prévue ne lance (un essai du bureau avec « test-core » seul). */
export function testsNotRun(tests: readonly string[], suites: readonly string[]): string[] {
  if (suites.includes('test')) return [];
  const split = suites.includes('test-core') || suites.includes('test-desktop');
  return split ? tests.filter((path) => !suites.includes(/^apps[\\/]/.test(path) ? 'test-desktop' : 'test-core')) : [];
}

/** Un essai rouge au départ est vert maintenant : la panne était déjà montrée, inutile de relancer. */
export function provenByBaseline(baseline: readonly TestRunSummary[], current: readonly TestRunSummary[]): boolean {
  // Mis à part ou en attente : toujours rouge, pas réparé.
  const now = new Set(testFailures(current.map((run) => ({ ...run, failures: [...run.failures, ...(run.setAside ?? []), ...(run.waiting ?? [])] }))));
  // Trop lent au départ (PC chargé) : le voir vert ne prouve rien.
  const late = new Set(baseline.flatMap((run) => (run.timeouts ?? []).map((failure) => `${run.suite}: ${failure}`)));
  return testFailures(baseline).some((failure) => named(failure) && !now.has(failure) && !late.has(failure));
}

/** Un échec vient-il d'un essai ajouté ou changé ? Vitest dit le fichier ; node:test et .NET, seulement un nom. */
function fromChanged(failure: string, changedTests: readonly string[], addedLines: string): boolean {
  const text = failure.slice(failure.indexOf(': ') + 2).replace(TEST_FAILURE, '');
  const changed = changedTests.map((path) => path.replace(/\\/g, '/'));
  const file = text.split(' > ')[0]!.split(/\s+/).find((word) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(word));
  if (file) return changed.some((path) => path === file || path.endsWith(`/${file}`));
  const dotted = /^[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)+(?=$|\()/u.exec(text)?.[0].split('.');
  if (dotted) return addedLines.includes(dotted.at(-1)!) && changed.some((path) => dotted.includes(path.split('/').at(-1)!.replace(/\.\w+$/, '')));
  // « node:test nom de l'essai TypeError: … » : l'erreur suit le nom.
  const name = text.replace(/\s(?:AssertionError|ReferenceError|TypeError|SyntaxError|Error)(?: \[[A-Z0-9_]+\])?(?::.*)?$/, '').trim();
  return name.length > 2 && addedLines.includes(name);
}

export interface FixProofInput {
  /** Les essais d'aujourd'hui, avec le nouveau code. */
  current: readonly TestRunSummary[];
  /** Les mêmes, avec le code d'avant. */
  oldCode: readonly TestRunSummary[];
  /** La référence : l'ancien code et les anciens essais. */
  baseline: readonly TestRunSummary[];
  /** Les fichiers d'essai ajoutés ou changés, et les lignes qui y ont été ajoutées. */
  changedTests: readonly string[];
  addedLines: string;
}

/**
 * Seuls comptent un essai ajouté ou changé, ou un essai déjà rouge à la référence : un autre essai qui
 * dépasse son délai ce coup-là n'a rien à voir avec la correction.
 */
export function judgeFixProof({ current, oldCode, baseline, changedTests, addedLines }: FixProofInput): FixProof {
  const now = new Set(testFailures(current));
  const before = new Set(testFailures(baseline));
  const red = testFailures(oldCode).filter((failure) => !now.has(failure));
  const shown = red.filter((failure) => named(failure) && (before.has(failure) || fromChanged(failure, changedTests, addedLines)));
  if (shown.length)
    return { proven: true, note: `${shown.length} essai(s) rouge(s) avec l’ancien code, vert(s) avec le nouveau` };
  if (red.some((failure) => !named(failure)) || oldCode.some((run) => run.timedOut))
    return { proven: null, note: 'les tests n’ont pas pu tourner avec l’ancien code' };
  // Une aide commune changée (testkit, fixture) peut rougir un essai d'un autre fichier : impossible de trancher.
  if (red.length && changedTests.some((path) => !/\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(path)))
    return { proven: null, note: `seul un essai qui n’a pas été changé est rouge avec l’ancien code (${red[0]!.slice(0, 120)}) : rien ne dit qu’il montre la panne` };
  // Nom construit (`cas ${n}`), ou ligne ajoutée à la table d'un essai existant : rouge, mais pas reconnu.
  // Un délai dépassé, lui, ne montre rien.
  const near = red.find((failure) => {
    if (/time(?:d )?[ -]?out|délai/i.test(failure)) return false;
    const path = /[\w@./-]+\.(?:test|spec)\.[cm]?[jt]sx?/.exec(failure)?.[0];
    return !path || changedTests.some((changed) => changed === path || changed.endsWith(`/${path}`));
  });
  if (near) return { proven: null, note: `un essai est rouge avec l’ancien code (${near.slice(0, 120)}), sans que je puisse dire s’il vient de la correction` };
  return {
    proven: false,
    note: `les essais ajoutés ou changés (${changedTests.slice(0, 4).join(', ')}) passent aussi avec l’ancien code : ils ne montrent pas la panne`,
  };
}

/** Ce que lit le codeur : le fait, puis ce qu'il doit chercher lui-même. */
export function fixProofFailure(proof: FixProof): string {
  return `Preuve de la correction : ${proof.note}. Relis la demande mot par mot : la panne décrite est-elle bien celle que tu as corrigée ? Trouve une situation où l’ancien code se trompe et le nouveau non, et change ou ajoute l’essai pour qu’il la montre. Si tu n’en trouves pas, c’est que la correction ne change rien : corrige le code. N’affaiblis et ne supprime aucun essai.`;
}
