import { testsCounted } from './evidence.js';
import { describe, expect, it } from 'vitest';
import { compareRuns, parseTestOutput, sameFailure, testExcerpt, withoutFailures, type TestRunSummary } from './testOutput.js';
import { parseUnifiedDiff, trimDiffFiles } from './unifiedDiff.js';

const run = (suite: string, failures: string[], timedOut = false): TestRunSummary => ({
  suite,
  command: suite,
  exitCode: failures.length ? 1 : 0,
  failures,
  summary: '',
  excerpt: '',
  durationMs: 1,
  timedOut,
});

describe('lecture des sorties de tests', () => {
  it('tsc : erreurs avec fichier relatif au dossier de la tâche', () => {
    const out = [
      "C:\\dev\\Jarvis-taches\\t1\\packages\\core\\src\\x.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.",
      "src/y.ts(10,1): error TS2304: Cannot find name 'foo'.",
    ].join('\n');
    const parsed = parseTestOutput(out, { exitCode: 2, root: 'C:\\dev\\Jarvis-taches\\t1' });
    expect(parsed.failures).toEqual([
      "tsc packages/core/src/x.ts TS2322 Type 'string' is not assignable to type 'number'.",
      "tsc src/y.ts TS2304 Cannot find name 'foo'.",
    ]);
    expect(parsed.summary).toBe('2 erreur(s) TypeScript');
  });

  it('Vitest : tests échoués et total, couleurs retirées', () => {
    const out = [
      '\u001b[31m FAIL \u001b[39m src/a.test.ts > outils > donne la version',
      ' FAIL  src/b.test.ts > b > marche',
      '      Tests  2 failed | 89 passed (91)',
    ].join('\n');
    const parsed = parseTestOutput(out, { exitCode: 1 });
    expect(parsed.failures).toEqual([
      'test src/a.test.ts > outils > donne la version',
      'test src/b.test.ts > b > marche',
    ]);
    expect(parsed.summary).toBe('2 test(s) échoué(s) sur 91');
  });

  it('Vitest réussi', () => {
    expect(parseTestOutput('      Tests  1463 passed (1463)', { exitCode: 0 })).toEqual({
      failures: [],
      summary: '1463 tests réussis',
    });
  });

  it('sans suite de tests, une sortie Vitest ne dit pas que des tests sont passés', () => {
    expect(
      parseTestOutput('      Tests  3 passed (3)', { exitCode: 0, suite: 'typecheck' }),
    ).toEqual({
      failures: [],
      summary: 'réussi',
    });
  });

  it('ESLint : erreurs par fichier', () => {
    const out = [
      '/tmp/t/src/a.ts',
      "  3:7  error  'x' is assigned a value but never used  @typescript-eslint/no-unused-vars",
      '',
      '✖ 1 problem (1 error, 0 warnings)',
    ].join('\n');
    const parsed = parseTestOutput(out, { exitCode: 1, root: '/tmp/t' });
    expect(parsed.failures).toEqual([
      "lint src/a.ts @typescript-eslint/no-unused-vars 'x' is assigned a value but never used",
    ]);
  });

  it('node:test : une assertion et un module manquant restent deux échecs distincts', () => {
    const assertion = [
      '# AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:',
      'not ok 1 - add.test.ts',
      '# tests 1',
      '# fail 1',
    ].join('\n');
    const missing = [
      '# ReferenceError: expect is not defined',
      'not ok 1 - add.test.ts',
      '# tests 1',
      '# fail 1',
    ].join('\n');
    const before = parseTestOutput(assertion, { exitCode: 1 });
    const after = parseTestOutput(missing, { exitCode: 1 });
    expect(before.failures[0]).toContain('AssertionError');
    expect(after.failures[0]).toContain('ReferenceError');
    expect(before.failures).not.toEqual(after.failures);
    const comparison = compareRuns(
      [run('test', before.failures)],
      [run('test', after.failures)],
    );
    expect(comparison.ok).toBe(false);
    expect(comparison.newFailures.length).toBeGreaterThan(0);
  });

  it('node --test : le nombre d’essais est dit, dans ses deux formats, et sert de preuve', () => {
    const spec = ['✔ un (0.8ms)', '✔ deux (0.3ms)', 'ℹ tests 2', 'ℹ suites 0', 'ℹ pass 2', 'ℹ fail 0', 'ℹ skipped 0', 'ℹ todo 0', 'ℹ duration_ms 119.7'].join('\n');
    const tap = ['ok 1 - un', '# tests 6', '# pass 6', '# fail 0', '# skipped 0'].join('\r\n');
    for (const [out, count] of [[spec, 2], [tap, 6], [`${spec}\n${tap}`, 8]] as const) {
      const { summary, failures } = parseTestOutput(out, { exitCode: 0, suite: 'test' });
      expect([summary, failures, testsCounted(summary)]).toEqual([`${count} tests réussis`, [], count]);
    }
    // Un essai sauté n'a pas tourné ; rien compté reste rien compté ; un bilan vert ne rattrape pas un code d'erreur.
    expect(testsCounted(parseTestOutput('# tests 3\n# pass 0\n# fail 0\n# skipped 3', { exitCode: 0, suite: 'test' }).summary)).toBe(0);
    // Un fichier sans essai : node dit « tests 1 », et Jarvis n'en compte aucun.
    for (const vide of ['✔ a.test.mjs (41.2ms)\nℹ tests 1\nℹ pass 1\nℹ fail 0', 'ok 1 - test\\a.test.js\n# tests 1\n# pass 1\n# fail 0'])
      expect(testsCounted(parseTestOutput(vide, { exitCode: 0, suite: 'test' }).summary)).toBe(0);
    expect(parseTestOutput('✖ rien (3ms)\n# tests 2\n# fail 0', { exitCode: 0, suite: 'test' })).toMatchObject({ failures: [], summary: '2 tests réussis' });
    expect(testsCounted(parseTestOutput('coucou', { exitCode: 0, suite: 'test' }).summary)).toBeNull();
    expect(parseTestOutput(spec, { exitCode: 1, suite: 'test' }).failures).toEqual(['sortie 1']);
    // Des essais Vitest qui affichent un bilan de node : seul celui de Vitest compte.
    expect(parseTestOutput(`# tests 40\n      Tests  3 passed (3)`, { exitCode: 0, suite: 'test' }).summary).toBe('3 tests réussis');
  });

  it('node --test, format spec : l’essai raté est nommé', () => {
    const red = ['✔ un (0.8ms)', '✖ additionne (0.7ms)', 'ℹ tests 2', 'ℹ fail 1', '', '✖ failing tests:', '', 'test at a.test.mjs:2:19', '✖ additionne (0.7ms)', '  AssertionError [ERR_ASSERTION]: 1 == 2'].join('\n');
    expect(parseTestOutput(red, { exitCode: 1, suite: 'test' })).toMatchObject({ failures: ['node:test additionne'], summary: '1 test(s) node:test échoué(s) sur 2' });
  });

  it('un échec sans détail lisible reste un échec', () => {
    expect(parseTestOutput('npm ERR! missing script', { exitCode: 1 })).toEqual({
      failures: ['sortie 1'],
      summary: 'échec (code 1)',
    });
  });

  it('extrait : erreurs d’abord, puis la fin', () => {
    const out = [
      'a',
      'src/x.ts(1,1): error TS1: e',
      ...Array.from({ length: 80 }, (_, i) => `l${i}`),
    ].join('\n');
    const excerpt = testExcerpt(out, 10);
    expect(excerpt.split('\n')[0]).toContain('TS1');
    expect(excerpt).toContain('l79');
  });
});

describe('comparaison avec la référence', () => {
  it('un échec déjà présent n’est pas imputé à la tâche', () => {
    const baseline = [run('test-core', ['test a > x'])];
    const current = [run('test-core', ['test a > x', 'test b > y'])];
    expect(compareRuns(baseline, current)).toEqual({
      newFailures: ['test-core: test b > y'],
      fixed: [],
      preexisting: ['test-core: test a > x'],
      ok: false,
    });
  });

  it('réussi si seuls les échecs d’avant restent ; signale ceux qui ont disparu', () => {
    const result = compareRuns([run('typecheck', ['tsc a TS1 e'])], [run('typecheck', [])]);
    expect(result).toMatchObject({ ok: true, fixed: ['typecheck: tsc a TS1 e'] });
  });

  it('un délai dépassé est un échec', () => {
    expect(compareRuns([], [run('test', [], true)]).ok).toBe(false);
  });
});

describe('diff unifié', () => {
  const diff = [
    'diff --git a/src/new.ts b/src/new.ts',
    'new file mode 100644',
    'index 0000000..1111111',
    '--- /dev/null',
    '+++ b/src/new.ts',
    '@@ -0,0 +1,2 @@',
    '+export const a = 1;',
    '+export const b = 2;',
    'diff --git a/src/old.ts b/src/old.ts',
    'index 2222222..3333333 100644',
    '--- a/src/old.ts',
    '+++ b/src/old.ts',
    '@@ -4,3 +4,3 @@ export function f() {',
    ' const x = 1;',
    '-return x;',
    '+return x + 1;',
    '\\ No newline at end of file',
    'diff --git a/src/gone.ts b/src/gone.ts',
    'deleted file mode 100644',
    '--- a/src/gone.ts',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    '-export {};',
  ].join('\n');

  it('fichiers, statuts, compteurs et numéros de ligne', () => {
    const files = parseUnifiedDiff(diff);
    expect(files.map((f) => [f.path, f.status, f.additions, f.deletions])).toEqual([
      ['src/new.ts', 'added', 2, 0],
      ['src/old.ts', 'modified', 1, 1],
      ['src/gone.ts', 'deleted', 0, 1],
    ]);
    expect(files[1]!.hunks[0]!.lines).toEqual([
      { kind: 'context', text: 'const x = 1;', oldLine: 4, newLine: 4 },
      { kind: 'del', text: 'return x;', oldLine: 5, newLine: null },
      { kind: 'add', text: 'return x + 1;', oldLine: null, newLine: 5 },
    ]);
  });

  it('allégé pour l’affichage', () => {
    const trimmed = trimDiffFiles(parseUnifiedDiff(diff), 1);
    expect(trimmed[0]!.hunks[0]!.lines).toHaveLength(1);
    expect(trimmed[0]!.additions).toBe(2);
  });
});

describe('essais arrêtés par leur délai (tâche 03l)', () => {
  it('dit lesquels, sans confondre avec les autres échecs', () => {
    const output = [
      ' FAIL  src/lent.test.ts > un',
      ' FAIL  src/lent.test.ts > deux',
      'Error: Test timed out in 5000ms.',
      'If this is a long-running test, pass a timeout value.',
      '',
      ' FAIL  src/faux.test.ts > trois',
      'AssertionError: expected 1 to be 2',
      '      Tests  3 failed | 5 passed (8)',
    ].join('\n');
    const parsed = parseTestOutput(output, { exitCode: 1 });
    expect(parsed.failures).toHaveLength(3);
    // Autre chose a rougi sans ligne FAIL : le délai n'explique pas tout, rien ne sera rejoué.
    for (const autre of ['Unhandled Rejection', '     Errors  1 error', 'npm error Lifecycle script `test` failed with error:\nnpm error Lifecycle script `test` failed with error:'])
      expect(parseTestOutput(`${output}\n${autre}`, { exitCode: 1 })).not.toHaveProperty('timeouts');
    expect(parsed.timeouts).toEqual(['test src/lent.test.ts > deux', 'test src/lent.test.ts > un']);
    expect(parseTestOutput(' FAIL  src/faux.test.ts > trois\nAssertionError: x', { exitCode: 1 })).not.toHaveProperty('timeouts');
  });
});

describe('un essai trop lent ne cache pas les vrais échecs (tâche 03t)', () => {
  const lents = [1, 2, 3, 4, 5].map((n) => ` FAIL  src/a${n}.test.ts > lent ${n}\nError: Test timed out in 5000ms.\n ❯ src/a${n}.test.ts:3:1\n`).join('\n');
  const sortie = `${lents}\n FAIL  src/z.test.ts > couleurs\nAssertionError: expected 'rouge' to be 'bleu'\n\n      Tests  6 failed | 1 passed (7)\n`;

  it('le détail montre le vrai échec, même écrit après cinq essais trop lents', () => {
    const extrait = testExcerpt(sortie);
    expect(extrait).toContain("expected 'rouge' to be 'bleu'");
    expect(extrait.indexOf('src/z.test.ts')).toBeLessThan(extrait.includes('src/a1.test.ts') ? extrait.indexOf('src/a1.test.ts') : Infinity);
  });

  it('withoutFailures retire l’échec et son détail, rien d’autre', () => {
    const reste = withoutFailures(sortie, [1, 2, 3, 4, 5].map((n) => `test src/a${n}.test.ts > lent ${n}`));
    expect(reste).not.toMatch(/src\/a\d|timed out/);
    expect(reste).toContain("expected 'rouge' to be 'bleu'");
    expect(reste).toContain('6 failed | 1 passed (7)');
  });

  it('les lignes pareilles d’un résultat restent toutes, avec ou sans essai trop lent', () => {
    const faux = " FAIL  src/z.test.ts > trois\nAssertionError: expected [ 1, 1, 1 ] to deeply equal [ 1, 1 ]\n  [\n    1,\n    1,\n+   1,\n  ]\n ❯ src/z.test.ts:3:1\n FAIL  src/z.test.ts > encore\nAssertionError: même message\n FAIL  src/z.test.ts > toujours\nAssertionError: même message\n\n      Tests  3 failed (3)\n";
    for (const extrait of [testExcerpt(faux), testExcerpt(`${lents}\n${faux.replace('3 failed (3)', '8 failed (8)')}`)]) {
      expect(extrait).toContain('    1,\n    1,\n+   1,');
      expect(extrait.split('\n').filter((line) => line.includes('même message'))).toHaveLength(2);
    }
  });
});

describe('le même échec avant et après la mission (tâche 03t)', () => {
  const nom = 'test src/a.test.ts > prix';
  const serie = (erreur: string, ligne = 4): TestRunSummary => {
    const sortie = ` FAIL  src/a.test.ts > prix\n${erreur}\n ❯ src/a.test.ts:${ligne}:9\n      ${ligne}|  code\n⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯\n\n Test Files  1 failed (1)\n      Tests  1 failed | 2 passed (3)\n   Duration  1.24s\n`;
    return { suite: 'test', command: '', exitCode: 1, excerpt: '', durationMs: 0, timedOut: false, ...parseTestOutput(sortie, { exitCode: 1 }) };
  };
  const valeurs = (recu: number, ms = 12): string => `AssertionError: expected ${recu} to be 5 (${ms}ms)\n\n- Expected\n+ Received\n\n- 5\n+ ${recu}\n`;

  it('la durée et le dossier provisoire ne comptent pas', () => {
    expect(sameFailure(serie(valeurs(4, 12)), serie(valeurs(4, 340)), nom)).toBe(true);
    expect(sameFailure(serie('Error: ENOENT C:\\tmp\\a1\\x.json'), serie('Error: ENOENT C:\\tmp\\b2\\x.json'), nom)).toBe(true);
  });
  it('une autre valeur ou une autre erreur : l’échec a changé, il compte comme nouveau', () => {
    expect(sameFailure(serie(valeurs(4)), serie(valeurs(9)), nom)).toBe(false);
    expect(sameFailure(serie(valeurs(4)), serie('TypeError: prix is not a function'), nom)).toBe(false);
    // Le codeur n'est pas renvoyé dessus pour autant : il n'est pas « nouveau ». La mission, elle, n'est pas « Réussie ».
    expect(compareRuns([serie(valeurs(4))], [serie('TypeError: prix is not a function')])).toMatchObject({ ok: true, newFailures: [], preexisting: [`test: ${nom}`] });
  });
  it.each([
    ['une autre vérification du même essai', serie('AssertionError: expected false to be true', 40), serie('AssertionError: expected false to be true', 12)],
    ['la deuxième ligne du message', serie('Error: refusé\nchamp: nom'), serie('Error: refusé\nchamp: prix')],
    ['une adresse', serie("Error: expected 'http://localhost/a/x'"), serie("Error: expected 'http://localhost/b/x'")],
    ['un dossier qui n’est pas provisoire', serie("Error: open 'C:\\p\\a.json'"), serie("Error: open 'C:\\p\\b.json'")],
    ['la fin de longues valeurs', serie(`Error: x\n${'- a\n'.repeat(900)}+ 1`), serie(`Error: x\n${'- a\n'.repeat(900)}+ 2`)],
  ])('%s a changé : ce n’est pas le même échec', (_nom, avant, apres) => {
    expect(sameFailure(avant, apres, nom)).toBe(false);
  });
  it('sans message d’erreur, on ne sait pas : le bilan de la série n’est pas pris pour une raison', () => {
    expect(serie('').reasons).toBeUndefined();
    expect(sameFailure(serie(''), serie(''), nom)).toBeNull();
    expect(compareRuns([serie('')], [serie('')])).toMatchObject({ ok: true, preexisting: [`test: ${nom}`] });
  });
  it('trop lent au départ et vert ensuite : pas « corrigé »', () => {
    const lent = serie('Error: Test timed out in 5000ms.');
    expect(lent.timeouts).toEqual([nom]);
    // Deux délais dépassés se ressemblent toujours : on ne sait pas.
    expect(sameFailure(lent, lent, nom)).toBeNull();
    expect(compareRuns([lent], [{ ...lent, exitCode: 0, failures: [], timeouts: undefined, reasons: undefined }]).fixed).toEqual([]);
  });
});
