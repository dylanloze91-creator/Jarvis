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

/** Phrase du verdict quand les tests sont verts mais qu'aucun ne montre la panne corrigée. */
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
  const now = new Set(testFailures(current));
  return testFailures(baseline).some((failure) => named(failure) && !now.has(failure));
}

/** `current` : les essais d'aujourd'hui, avec le nouveau code. `oldCode` : les mêmes, avec le code d'avant. */
export function judgeFixProof(
  current: readonly TestRunSummary[],
  oldCode: readonly TestRunSummary[],
  changedTests: readonly string[],
): FixProof {
  const now = new Set(testFailures(current));
  const red = testFailures(oldCode).filter((failure) => !now.has(failure));
  const shown = red.filter(named);
  if (shown.length)
    return { proven: true, note: `${shown.length} essai(s) rouge(s) avec l’ancien code, vert(s) avec le nouveau.` };
  if (red.length || oldCode.some((run) => run.timedOut))
    return { proven: null, note: 'les tests n’ont pas pu tourner avec l’ancien code' };
  return {
    proven: false,
    note: `les essais ajoutés ou changés (${changedTests.slice(0, 4).join(', ')}) passent aussi avec l’ancien code : ils ne montrent pas la panne`,
  };
}

/** Ce que lit le codeur : le fait, puis ce qu'il doit chercher lui-même. */
export function fixProofFailure(proof: FixProof): string {
  return `Preuve de la correction : ${proof.note}. Relis la demande mot par mot : la panne décrite est-elle bien celle que tu as corrigée ? Trouve une situation où l’ancien code se trompe et le nouveau non, et change ou ajoute l’essai pour qu’il la montre. Si tu n’en trouves pas, c’est que la correction ne change rien : corrige le code. N’affaiblis et ne supprime aucun essai.`;
}
