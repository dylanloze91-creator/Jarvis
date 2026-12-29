import { describe, expect, it } from 'vitest';
import { fixProofFailure, isSourceFile, isTestFile, judgeFixProof, provenByBaseline, testsNotRun } from './fixProof.js';
import type { TestRunSummary } from './testOutput.js';

const run = (failures: string[], suite = 'test-core', timedOut = false): TestRunSummary => ({
  suite, command: 'npm test', exitCode: failures.length ? 1 : 0, failures, summary: '', excerpt: '', durationMs: 1, timedOut,
});

const judge = (current: TestRunSummary[], oldCode: TestRunSummary[], changedTests: string[], addedLines = '', baseline: TestRunSummary[] = []) =>
  judgeFixProof({ current, oldCode, baseline, changedTests, addedLines });

describe('une correction prouvée par un essai rouge avant (tâche 03k)', () => {
  it('rouge avec l’ancien code, vert avec le nouveau : prouvée', () => {
    expect(judge([run([])], [run(['test src/a.test.ts > accents'])], ['src/a.test.ts']).proven).toBe(true);
    expect(judge([run([])], [run(['node:test accents'], 'test')], ['a.test.js'], "test('accents', () => {").proven).toBe(true);
  });

  it('vert aussi avec l’ancien code : pas prouvée, même si un autre essai était déjà rouge', () => {
    const vieux = 'test src/old.test.ts > ancien';
    const proof = judge([run([vieux])], [run([vieux])], ['src/a.test.ts']);
    expect(proof.proven).toBe(false);
    expect(proof.note).toContain('src/a.test.ts');
    expect(fixProofFailure(proof)).toContain('l’ancien code se trompe et le nouveau non');
  });

  it('l’essai qui plantait est effacé : ce n’est pas une preuve', () => {
    expect(judge([run([])], [run([])], ['src/a.test.ts']).proven).toBe(false);
  });

  it('les tests ne tournent pas avec l’ancien code : pas mesurable, jamais un reproche', () => {
    expect(judge([run([])], [run(['sortie 1'])], ['a.test.ts']).proven).toBeNull();
    expect(judge([run([])], [run([], 'test-core', true)], ['a.test.ts']).proven).toBeNull();
  });

  it('une erreur de types avec l’ancien code ne prouve rien', () => {
    expect(judge([run([])], [run(['tsc src/a.ts TS2322 x'], 'typecheck'), run([])], ['a.test.ts']).proven).toBe(false);
    expect(provenByBaseline([run(['tsc src/a.ts TS2322 x'], 'typecheck')], [run([], 'typecheck')])).toBe(false);
    expect(provenByBaseline([run(['test a.test.ts > x'])], [run([])])).toBe(true);
  });

  it('un fichier d’essai qui ne se charge pas avec l’ancien code ne montre rien', () => {
    for (const red of ['test src/a.test.ts [ src/a.test.ts ]', 'node:test src/a.test.mjs Error: x'])
      expect(judge([run([])], [run([red])], ['src/a.test.ts']).proven).toBeNull();
    expect(judge([run([])], [run(['test src/a.test.ts [ src/a.test.ts ]', 'test src/b.test.ts > panne'])], ['src/a.test.ts', 'src/b.test.ts']).proven).toBe(true);
  });

  it('un autre essai rouge ce coup-là (délai dépassé) ne prouve rien', () => {
    const autre = [run(['test src/lent.test.ts > long'])];
    expect(judge([run([])], autre, ['packages/core/src/a.test.ts']).proven).toBe(false);
    expect(judge([run([])], [run(['node:test lent Error: timeout'], 'test')], ['a.test.js'], "test('accents'").proven).toBe(false);
    // Une aide commune changée : impossible de trancher.
    expect(judge([run([])], autre, ['src/faux.testkit.ts']).proven).toBeNull();
    // Déjà rouge à la référence et vert maintenant : c'est la panne, dans n'importe quel fichier.
    expect(judge([run([])], autre, ['src/a.test.ts'], '', autre).proven).toBe(true);
  });

  it('retrouve l’essai changé d’après son fichier ou son nom', () => {
    expect(judge([run([])], [run(['test src/a.test.ts > x'])], ['packages/core/src/a.test.ts']).proven).toBe(true);
    expect(judge([run([])], [run(['test Calc.Tests.CalcTests.Arrondit'], 'test')], ['tests/CalcTests.cs'], 'public void Arrondit()').proven).toBe(true);
    expect(judge([run([])], [run(['test Calc.Tests.AutreTests.Lent'], 'test')], ['tests/CalcTests.cs'], 'public void Arrondit()').proven).toBeNull();
  });

  it('un essai qu’aucune suite prévue ne lance est repéré', () => {
    const bureau = 'apps/desktop/src/a.test.ts';
    expect(testsNotRun([bureau, 'packages/core/src/a.test.ts'], ['typecheck', 'test-core'])).toEqual([bureau]);
    expect(testsNotRun([bureau], ['test-desktop'])).toEqual([]);
    expect(testsNotRun([bureau, 'src/a.test.js'], ['test'])).toEqual([]);
  });

  it('reconnaît un essai et du code', () => {
    for (const path of ['src/a.test.ts', 'src/a.spec.jsx', 'src\\fake.testkit.ts', 'tests/a.py', 'src/__tests__/a.ts', 'test_a.py', 'Calc.Tests/Outils.cs', 'src/CalcTests.cs', 'test.js']) expect([path, isTestFile(path), isSourceFile(path)]).toEqual([path, true, false]);
    for (const path of ['src/a.ts', 'src/latest.ts', 'src/contest/a.ts', 'src/Latest.cs', 'src/test.ts']) expect([path, isTestFile(path), isSourceFile(path)]).toEqual([path, false, true]);
    expect(isSourceFile('README.md')).toBe(false);
  });
});
