import { suiteExpectsTestCounts } from './projectValidation.js';

/**
 * Lecture des sorties de tests (tsc, Vitest, node:test, ESLint, dotnet) pour comparer à la
 * référence prise avant toute modification : un échec qui existait déjà
 * n'est jamais attribué à la tâche.
 */
export interface TestRunSummary {
  suite: string;
  command: string;
  exitCode: number | null;
  /** Identifiants stables des échecs (fichier + code ou nom du test). */
  failures: string[];
  /** Une ligne lisible : « 2 erreurs TypeScript », « 3 tests échoués sur 91 »… */
  summary: string;
  /** Fin utile de la sortie, pour le modèle et l'interface. */
  excerpt: string;
  durationMs: number;
  timedOut: boolean;
  /** Parmi `failures`, les essais arrêtés par leur délai (« Test timed out in 5000ms »). */
  timeouts?: string[];
  /** Par essai Vitest raté : l'empreinte de son erreur (message, valeurs, ligne de l'essai). Sert à dire si c'est le même échec (tâche 03t). */
  reasons?: Record<string, string>;
  /** Essais retirés de `failures` : trop lents aussi avec l'ancien code, ou déjà rouges, du même échec, avant la mission (tâche 03t). */
  setAside?: string[];
  /** Essais trop lents retirés de `failures` sans avoir été rejoués : rien ne dit d'où ils viennent. */
  waiting?: string[];
  /** Les valeurs que le codeur a demandé à voir (tâche 03s), avec l'essai d'où elles viennent. */
  seen?: string[];
}

// eslint-disable-next-line no-control-regex -- codes de couleur ANSI des sorties de terminal.
const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI, '');
}

/** Les lignes « VOIR … » écrites par le code pendant les essais. */
export function seenValues(output: string): string[] {
  const seen: string[] = [];
  let from = '';
  for (const line of stripAnsi(output).split(/\r?\n/)) {
    const test = /^\s*stdout \| (.+)$/.exec(line)?.[1];
    if (test) from = test.split(' > ').at(-1)!.slice(0, 120);
    else if (/^\s*VOIR\b/.test(line)) {
      if (from) seen.push(`[${from}]`);
      from = '';
      seen.push(line.trim().slice(0, 200));
    }
  }
  return seen.slice(0, 60);
}

const TSC_ERROR = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.+)$/;
const VITEST_FAIL = /^\s*(?:FAIL|×|✗)\s+(.+?)(?:\s+\d+ms)?$/;
/** Une panne que les lignes FAIL ne racontent pas : l'échec ne vient pas que des délais. */
const OTHER_TROUBLE = /Unhandled (?:Rejection|Error)|^\s*Errors\s+\d+ error|Startup Error|heap out of memory|Failed Suites|Worker (?:exited|terminated)|Coverage .*threshold/im;
const VITEST_TIMEOUT = /^\s*(?:→ )?(?:Error: )?(?:Test|Hook) timed out in \d+ms/;
const VITEST_SUMMARY = /^\s*Tests\s+(?:(\d+) failed)?(?:\s*\|\s*)?(?:(\d+) passed)?.*\((\d+)\)/;
const ESLINT_FILE = /^(\/|[A-Za-z]:\\|\.{0,2}[\\/]?[\w@.-]+[\\/]).+\.[cm]?[jt]sx?$/;
const ESLINT_PROBLEM = /^\s+(\d+):(\d+)\s+error\s+(.+?)\s{2,}(\S+)$/;
const NODE_NOT_OK = /^not ok \d+ - (.+)$/;
const NODE_ERR =
  /^#\s*((?:AssertionError|ReferenceError|TypeError|SyntaxError|Error)(?: \[[A-Z0-9_]+\])?(?::.*)?)/;
/** « ✖ additionne (1.2ms) » : un essai raté, écrit deux fois par le format spec. */
const NODE_SPEC_FAIL = /^✖ (.+?) \(\d+(?:\.\d+)?ms\)$/u;
/** Un fichier sans aucun essai est compté par node comme un essai réussi, sous son propre nom : il ne prouve rien. */
const NODE_EMPTY_FILE = /^(?:✔|ok \d+ -) (?:\S+|.*[\\/].*)\.[cm]?[jt]sx?(?: \(\d+(?:\.\d+)?ms\))?$/u;
/** Le bilan de `node --test` : « # tests 6 » (tap, hors d'un terminal jusqu'à Node 22) ou « ℹ tests 6 » (spec). */
const NODE_COUNT = /^(?:#|ℹ)\s+(tests|fail|skipped|todo)\s+(\d+)$/u;

function relativeTo(path: string, root?: string): string {
  let value = path.replace(/\\/g, '/');
  if (root) {
    const base = root.replace(/\\/g, '/').replace(/\/$/, '');
    if (value.toLowerCase().startsWith(`${base.toLowerCase()}/`))
      value = value.slice(base.length + 1);
  }
  return value.replace(/^\.\//, '');
}

/** Une ligne d'erreur sans ce qui change d'une fois à l'autre : durées, dossiers provisoires, identifiants tirés au hasard. */
function steady(line: string): string {
  return line
    .trim()
    .replace(/\b\d+(?:[.,]\d+)?\s?ms\b/g, '… ms')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '…')
    .replace(/([\\/](?:te?mp)[\\/]+)[^\\/\s'"`]+/gi, '$1…')
    .replace(/\s+/g, ' ');
}

/** Empreinte courte d'un texte (FNV-1a, deux fois 32 bits) : seule l'égalité compte. */
function digest(text: string): string {
  let [a, b] = [0x811c9dc5, 0x01000193];
  for (let i = 0; i < text.length; i += 1) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ text.charCodeAt(i), 0x5bd1e995) ^ (b >>> 13);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** Raté avant et après, de la même façon ? `null` : on ne sait pas (pas d'erreur lue, ou un délai dépassé, qui ne dit rien de sa cause). */
export function sameFailure(before: TestRunSummary | undefined, now: TestRunSummary, failure: string): boolean | null {
  const [old, current] = [before?.reasons?.[failure], now.reasons?.[failure]];
  return old === undefined || current === undefined ? null : old === current;
}

export function parseTestOutput(
  output: string,
  options: { exitCode: number | null; root?: string; suite?: string } = { exitCode: null },
): { failures: string[]; summary: string; timeouts?: string[]; reasons?: Record<string, string> } {
  const lines = stripAnsi(output).split(/\r?\n/);
  const failures = new Set<string>();
  let tsc = 0;
  let eslintFile = '';
  let eslint = 0;
  let vitestFailed: number | null = null;
  let vitestTotal: number | null = null;
  let nodeFailed = 0;
  let nodeTotal: number | null = null;
  let nodeEmpty = 0;
  let pendingNodeError = '';
  // Vitest écrit un ou plusieurs « FAIL … », puis l'erreur qui leur est commune.
  let group: string[] = [];
  let grouping = false;
  const timeouts = new Set<string>();
  let redSummaries = 0;
  const reasons = new Map<string, string>();
  const unknown = new Set<string>();
  let telling = false;
  for (const line of lines) {
    if (VITEST_TIMEOUT.test(line)) for (const failure of group) timeouts.add(failure);
    if (line.trim() && !VITEST_FAIL.test(line)) {
      // Tout le message et ses valeurs, puis la ligne de l'essai. Pas les lignes de code recopiées : la mission a pu les changer.
      if (/⎯{4,}/.test(line) || /^\s*(?:Test Files|Tests|Start at|Duration)\s/.test(line)) telling = false;
      else if (telling && VITEST_TIMEOUT.test(line)) for (const failure of group) unknown.add(failure);
      else if (telling && !/^\s*\d*\s*\|/.test(line) && (!/^\s*❯ /.test(line) || /\.(?:test|spec)\.[cm]?[jt]sx?:\d+/.test(line)))
        for (const failure of group) if (reasons.has(failure) || !/^\s*❯ /.test(line)) reasons.set(failure, `${reasons.get(failure) ?? ''}${steady(line)}\n`);
      grouping = false;
    }
    const ts = TSC_ERROR.exec(line.trim());
    if (ts) {
      tsc += 1;
      failures.add(`tsc ${relativeTo(ts[1]!, options.root)} ${ts[4]} ${ts[5]!.slice(0, 120)}`);
      continue;
    }
    const fail = VITEST_FAIL.exec(line);
    if (fail && /\.(test|spec)\.[cm]?[jt]sx?/.test(fail[1]!)) {
      const id = `test ${relativeTo(fail[1]!.trim(), options.root)}`;
      failures.add(id);
      if (!grouping) group = [];
      grouping = true;
      telling = true;
      group.push(id);
      continue;
    }
    const summary = VITEST_SUMMARY.exec(line);
    if (summary) {
      if (Number(summary[1] ?? 0)) redSummaries += 1;
      vitestFailed = (vitestFailed ?? 0) + Number(summary[1] ?? 0);
      vitestTotal = (vitestTotal ?? 0) + Number(summary[3] ?? 0);
      continue;
    }
    if (ESLINT_FILE.test(line.trim()) && !line.startsWith(' ')) {
      eslintFile = relativeTo(line.trim(), options.root);
      continue;
    }
    const problem = ESLINT_PROBLEM.exec(line);
    if (problem && eslintFile) {
      eslint += 1;
      failures.add(`lint ${eslintFile} ${problem[4]} ${problem[3]!.slice(0, 80)}`);
      continue;
    }
    const nodeErr = NODE_ERR.exec(line.trim());
    if (nodeErr) {
      if (!pendingNodeError) pendingNodeError = nodeErr[1]!.replace(/\s+/g, ' ').slice(0, 160);
      continue;
    }
    const nodeFail = NODE_NOT_OK.exec(line.trim());
    if (nodeFail) {
      const name = nodeFail[1]!.trim().slice(0, 120);
      failures.add(pendingNodeError ? `node:test ${name} ${pendingNodeError}` : `node:test ${name}`);
      pendingNodeError = '';
      continue;
    }
    if (NODE_EMPTY_FILE.test(line.trim())) nodeEmpty += 1;
    // Avec un code 0, « ✖ … (3ms) » est une ligne que le programme affiche.
    const specFail = options.exitCode === 0 ? null : NODE_SPEC_FAIL.exec(line.trim());
    if (specFail) {
      failures.add(`node:test ${relativeTo(specFail[1]!, options.root).slice(0, 120)}`);
      continue;
    }
    // Plusieurs paquets, plusieurs bilans : ils s'ajoutent.
    const nodeCount = NODE_COUNT.exec(line.trim());
    if (nodeCount?.[1] === 'fail') nodeFailed += Number(nodeCount[2]);
    // Un essai sauté n'a pas tourné : il ne prouve rien.
    else if (nodeCount) nodeTotal = (nodeTotal ?? 0) + Number(nodeCount[2]) * (nodeCount[1] === 'tests' ? 1 : -1);
  }
  const parts: string[] = [];
  if (tsc) parts.push(`${tsc} erreur(s) TypeScript`);
  if (vitestTotal !== null) {
    const expectTests =
      options.suite === undefined || suiteExpectsTestCounts(options.suite);
    parts.push(
      vitestFailed
        ? `${vitestFailed} test(s) échoué(s) sur ${vitestTotal}`
        : expectTests
          ? `${vitestTotal} tests réussis`
          : 'réussi',
    );
  }
  if (eslint) parts.push(`${eslint} erreur(s) de lint`);
  if (nodeFailed) parts.push(`${nodeFailed} test(s) node:test échoué(s)${nodeTotal === null ? '' : ` sur ${nodeTotal}`}`);
  // Le nombre d'essais est la preuve qu'ils ont tourné. Un bilan de node écrit pendant des essais Vitest n'est pas le leur.
  else if (nodeTotal !== null && vitestTotal === null && options.exitCode === 0 && (options.suite === undefined || suiteExpectsTestCounts(options.suite)))
    parts.push(`${Math.max(0, nodeTotal - nodeEmpty)} tests réussis`);
  if (options.exitCode !== 0 && failures.size === 0) {
    failures.add(`sortie ${options.exitCode ?? 'interrompue'}`);
    parts.push(`échec (code ${options.exitCode ?? 'aucun'})`);
  }
  if (parts.length === 0) parts.push(options.exitCode === 0 ? 'réussi' : 'échec');
  // Rejouer un essai seul n'a de sens que si les lignes FAIL disent tout ce qui a rougi.
  const crashed = lines.filter((line) => /Lifecycle script .* failed/i.test(line)).length;
  const explained = vitestFailed !== null && vitestFailed === failures.size && crashed <= redSummaries && !OTHER_TROUBLE.test(stripAnsi(output));
  const known = [...reasons].filter(([failure]) => !unknown.has(failure));
  return { failures: [...failures].sort(), summary: parts.join(', '), ...(timeouts.size && explained ? { timeouts: [...timeouts].sort() } : {}), ...(known.length ? { reasons: Object.fromEntries(known.map(([failure, text]) => [failure, digest(text)])) } : {}) };
}

const DOTNET_ERROR = /^(.+?)\((\d+),(\d+)\): error ([A-Z]{2,}\d+): (.+?)(?:\s+\[[^\]]+\])?$/;
const DOTNET_TOOL_ERROR = /^(?:.+? : )?error ((?:MSB|NU|NETSDK)\d+): (.+?)(?:\s+\[[^\]]+\])?$/;
const DOTNET_FAILED_TEST = /^\s+Failed (\S+) \[[^\]]*\]$/;
const DOTNET_SUMMARY =
  /^(?:Failed|Passed)!\s+-\s+Failed:\s+(\d+),\s+Passed:\s+(\d+),\s+Skipped:\s+(\d+),\s+Total:\s+(\d+)/;

/**
 * Sorties de `dotnet build` et `dotnet test` (0.5.4, sortie en anglais) :
 * erreurs de compilation (fichier + code, sans la ligne) et noms des tests
 * échoués, stables d'une série à l'autre.
 */
export function parseDotnetOutput(
  output: string,
  options: { exitCode: number | null; root?: string; suite?: string } = { exitCode: null },
): { failures: string[]; summary: string } {
  const failures = new Set<string>();
  const errors = new Set<string>();
  let failed: number | null = null;
  let total: number | null = null;
  for (const raw of stripAnsi(output).split(/\r?\n/)) {
    const line = raw.trimEnd();
    const compile = DOTNET_ERROR.exec(line.trim());
    if (compile) {
      const id = `build ${relativeTo(compile[1]!, options.root)} ${compile[4]} ${compile[5]!.slice(0, 120)}`;
      errors.add(id);
      failures.add(id);
      continue;
    }
    const tool = DOTNET_TOOL_ERROR.exec(line.trim());
    if (tool) {
      const id = `build ${tool[1]} ${tool[2]!.slice(0, 120)}`;
      errors.add(id);
      failures.add(id);
      continue;
    }
    const test = DOTNET_FAILED_TEST.exec(line);
    if (test) {
      failures.add(`test ${test[1]}`);
      continue;
    }
    const summary = DOTNET_SUMMARY.exec(line.trim());
    if (summary) {
      failed = (failed ?? 0) + Number(summary[1]);
      total = (total ?? 0) + Number(summary[4]);
    }
  }
  const parts: string[] = [];
  if (errors.size) parts.push(`${errors.size} erreur(s) de compilation`);
  if (total !== null) {
    const expectTests =
      options.suite === undefined || suiteExpectsTestCounts(options.suite);
    parts.push(
      failed
        ? `${failed} test(s) échoué(s) sur ${total}`
        : expectTests
          ? `${total} tests réussis`
          : 'réussi',
    );
  }
  if (options.exitCode !== 0 && failures.size === 0) {
    failures.add(`sortie ${options.exitCode ?? 'interrompue'}`);
    parts.push(`échec (code ${options.exitCode ?? 'aucun'})`);
  }
  if (parts.length === 0) parts.push(options.exitCode === 0 ? 'réussi' : 'échec');
  return { failures: [...failures].sort(), summary: parts.join(', ') };
}

/** Fin de sortie utile : lignes d'erreur d'abord, puis la fin, sans couleurs. */
export interface TscError {
  path: string;
  line: number;
  code: string;
  message: string;
}

/** Erreurs `tsc` d'une sortie : fichier, ligne, code et message. */
export function tscErrors(output: string, root?: string): TscError[] {
  const errors: TscError[] = [];
  for (const line of stripAnsi(output).split(/\r?\n/)) {
    const ts = TSC_ERROR.exec(line.trim());
    if (ts)
      errors.push({
        path: relativeTo(ts[1]!, root),
        line: Number(ts[2]),
        code: ts[4]!,
        message: ts[5]!.trim(),
      });
  }
  return errors;
}

/**
 * Le détail des premiers essais ratés de Vitest : valeurs attendue et obtenue, ligne de l'essai. Sans lui, une longue
 * suite ne laissait au codeur que « expected {…} to equal {…} » (tâche 03o).
 */
function failureBlocks(output: string, maxBlocks = 4, maxLines = 24, maxTotal = 40): string[] {
  const out: string[] = [];
  let left = 0;
  let count = 0;
  let grouped = false;
  for (const line of stripAnsi(output).split(/\r?\n/)) {
    if (out.length >= maxTotal) break;
    const fail = /^\s*FAIL\s+\S/.test(line);
    // Plusieurs FAIL à la suite (`it.each`) : la même erreur pour tous, dite après le dernier.
    if (fail && grouped) {
      if (left > maxLines - 3) left -= 1;
      else continue;
    } else if (fail) {
      if (count >= maxBlocks) break;
      count += 1;
      left = maxLines;
    }
    if (line.trim()) grouped = fail;
    if (fail) {
      out.push(line.trimEnd().slice(0, 300));
      continue;
    }
    if (/⎯{4,}/.test(line)) left = 0;
    if (left <= 0 || !line.trim()) continue;
    left -= 1;
    out.push(line.trimEnd().slice(0, 300));
  }
  return out;
}

/**
 * La sortie sans le détail de ces échecs : chaque « FAIL » de la liste et ce qui le suit, jusqu'au suivant. Un essai sans
 * rapport n'est pas mis sous les yeux du codeur, sinon il l'étudie (tâche 03t).
 */
export function withoutFailures(output: string, failures: readonly string[]): string {
  const names = failures.map((failure) => failure.replace(/^test /, ''));
  let hidden = false;
  return output
    .split('\n')
    .filter((line) => {
      const fail = VITEST_FAIL.exec(stripAnsi(line).trimEnd());
      if (fail && /\.(test|spec)\.[cm]?[jt]sx?/.test(fail[1]!)) hidden = names.some((name) => fail[1]!.trim().replace(/\\/g, '/').endsWith(name));
      else if (/⎯{4,}/.test(line) || VITEST_SUMMARY.test(stripAnsi(line))) hidden = false;
      return !hidden;
    })
    .join('\n');
}

export function testExcerpt(output: string, maxLines = 60): string {
  const lines = stripAnsi(output)
    .split(/\r?\n/)
    .filter((line) => line.trim());
  // Les essais trop lents ne prennent pas la place des vrais échecs : le détail ne garde que les quatre premiers.
  const { failures, timeouts: late = [] } = parseTestOutput(output);
  const useful = late.length ? withoutFailures(output, late) : output;
  const real = late.length && /^\s*FAIL\s/m.test(stripAnsi(useful)) ? failureBlocks(useful) : [];
  // Bloc par bloc, jamais ligne par ligne : deux lignes pareilles d'un résultat (« 1, 1 ») comptent toutes les deux.
  const blocks = real.length ? [...real, ...failureBlocks(withoutFailures(output, failures.filter((failure) => !late.includes(failure))))].slice(0, 40) : failureBlocks(output);
  const errors = lines.filter(
    (line) =>
      TSC_ERROR.test(line.trim()) ||
      /\b(FAIL|Error|error|×|✗|AssertionError|expected)\b/.test(line),
  );
  const picked = [...new Set([...errors.slice(0, maxLines / 2), ...lines.slice(-maxLines / 2)])];
  if (!blocks.length) return picked.slice(0, maxLines).join('\n');
  const kept = new Set(blocks);
  const rest = picked.filter((line) => !kept.has(line));
  const room = Math.max(12, maxLines - blocks.length);
  // La fin porte le résumé (« 2 failed | 7 passed ») : elle reste.
  return [...blocks, ...(rest.length > room ? [...rest.slice(0, room - 8), ...rest.slice(-8)] : rest)].join('\n');
}

export interface TestComparison {
  /** Échecs absents de la référence : imputables à la tâche. */
  newFailures: string[];
  /** Échecs de la référence qui ont disparu. */
  fixed: string[];
  /** Échecs déjà présents avant la tâche. */
  preexisting: string[];
  ok: boolean;
}

export function compareRuns(baseline: TestRunSummary[], current: TestRunSummary[]): TestComparison {
  const before = new Set(baseline.flatMap((run) => run.failures.map((f) => `${run.suite}: ${f}`)));
  const now = current.flatMap((run) => run.failures.map((f) => `${run.suite}: ${f}`));
  const nowSet = new Set(now);
  const newFailures = now.filter((f) => !before.has(f));
  // Trop lent au départ, vert maintenant : le PC était chargé, rien n'a été réparé.
  const late = new Set(baseline.flatMap((run) => (run.timeouts ?? []).map((f) => `${run.suite}: ${f}`)));
  const timedOut = current
    .filter((run) => run.timedOut)
    .map((run) => `${run.suite}: délai dépassé`);
  return {
    newFailures: [...newFailures, ...timedOut],
    fixed: [...before].filter((f) => !nowSet.has(f) && !late.has(f)),
    preexisting: now.filter((f) => before.has(f)),
    ok: newFailures.length === 0 && timedOut.length === 0,
  };
}
