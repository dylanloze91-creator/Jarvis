import {
  DOTNET_ENV,
  parseDotnetOutput,
  parseTestOutput,
  profileSuiteCommand,
  suiteCommand,
  testExcerpt,
  seenValues,
  TEST_SUITES,
  type ProjectProfile,
  type TestRunSummary,
  type TestSuiteId,
} from '@jarvis/core';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { devPlatform } from '../platform/index.js';
import type { Runner } from '../runner.js';
import type { Sandbox } from './sandbox.js';

export interface NodeTools {
  nodePath: string;
  npmCli: string;
}

/**
 * L'environnement des séries de tests. Un Jarvis d'essai porte son étiquette (`JARVIS_ESSAI`, son dossier…) : transmise,
 * les tests se croiraient dans un Jarvis d'essai et l'un d'eux serait rouge à chaque mission, sans rapport avec elle.
 */
export function suiteEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const kept = Object.entries(env).filter(([name]) => !name.toUpperCase().startsWith('JARVIS_ESSAI'));
  return { ...Object.fromEntries(kept), CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' };
}

/** Une série de la liste fixe, dans la copie isolée : `node npm-cli.js …`, sans shell, classée. */
export async function runSuite(
  run: Runner,
  sandbox: Sandbox,
  node: NodeTools,
  suite: TestSuiteId,
  options: { signal?: AbortSignal; onLine?: (line: string) => void; timeoutMs?: number; file?: string } = {},
): Promise<TestRunSummary> {
  const started = Date.now();
  const { file } = options;
  // Un seul fichier d'essai : « test » de Jarvis couvre deux espaces, on lance celui où il se trouve.
  const target = file && suite === 'test' ? (existsSync(join(sandbox.path, 'packages/core', file)) ? 'test-core' : existsSync(join(sandbox.path, 'apps/desktop', file)) ? 'test-desktop' : suite) : suite;
  const only = file ? ['--', file] : [];
  const command = [suiteCommand(target), ...only].join(' ');
  const outcome = await run({
    program: node.nodePath,
    args: [node.npmCli, ...TEST_SUITES[target].npmArgs, ...only],
    cwd: sandbox.path,
    display: command,
    env: suiteEnv(process.env),
    timeoutMs: options.timeoutMs ?? 15 * 60_000,
    maxBytes: 600_000,
    context: await sandbox.context(),
    signal: options.signal,
    onLine: options.onLine,
  });
  const output = `${outcome.stdout}\n${outcome.stderr}`;
  const parsed = outcome.error
    ? { failures: [`impossible de lancer npm : ${outcome.error}`], summary: 'npm introuvable' }
    : parseTestOutput(output, { exitCode: outcome.code, root: sandbox.path, suite });
  return {
    suite,
    command,
    exitCode: outcome.code,
    failures: outcome.timedOut ? [...parsed.failures, 'délai dépassé'] : parsed.failures,
    summary: outcome.timedOut ? `${parsed.summary}, délai dépassé` : parsed.summary,
    excerpt: testExcerpt(output),
    durationMs: Date.now() - started,
    timedOut: outcome.timedOut,
    ...(file && seenValues(output).length ? { seen: seenValues(output) } : {}),
    ...('timeouts' in parsed && parsed.timeouts ? { timeouts: parsed.timeouts } : {}),
    ...('reasons' in parsed && parsed.reasons ? { reasons: parsed.reasons } : {}),
  };
}

export const SANDBOX_NPM_CI_ARGS = ['ci', '--ignore-scripts', '--no-audit', '--no-fund'];

/** Dépendances de la copie isolée, sans aucun script d'installation (décision 3). */
export async function installSandbox(
  run: Runner,
  sandbox: Sandbox,
  node: NodeTools,
  options: { signal?: AbortSignal; onLine?: (line: string) => void } = {},
) {
  return run({
    program: node.nodePath,
    args: [node.npmCli, ...SANDBOX_NPM_CI_ARGS],
    cwd: sandbox.path,
    display: `npm ${SANDBOX_NPM_CI_ARGS.join(' ')}`,
    env: { ...process.env, ONNXRUNTIME_NODE_INSTALL: 'skip', ELECTRON_SKIP_BINARY_DOWNLOAD: '1' },
    timeoutMs: 30 * 60_000,
    context: await sandbox.context(),
    signal: options.signal,
    onLine: options.onLine,
  });
}

/** Test d'un profil qui ne passe pas par npm (0.5.4) : `dotnet` et ses arguments fixes, ou null. */
export function dotnetSuite(
  profile: ProjectProfile,
  suite: TestSuiteId,
): { command: string; args: readonly string[] } | null {
  const own = profile.testSuites[suite];
  return own?.program === 'dotnet'
    ? { command: profileSuiteCommand(own), args: own.args ?? [] }
    : null;
}

/** `dotnet build|test <solution> --no-restore` dans la copie isolée, sans shell, classé. */
export async function runDotnetSuite(
  run: Runner,
  sandbox: Sandbox,
  suite: TestSuiteId,
  spec: { command: string; args: readonly string[] },
  options: { signal?: AbortSignal; onLine?: (line: string) => void; timeoutMs?: number } = {},
): Promise<TestRunSummary> {
  const started = Date.now();
  const outcome = await run({
    program: devPlatform().dotnetProgram,
    args: [...spec.args],
    cwd: sandbox.path,
    display: spec.command,
    env: { ...process.env, ...DOTNET_ENV, CI: '1', NO_COLOR: '1' },
    timeoutMs: options.timeoutMs ?? 15 * 60_000,
    maxBytes: 600_000,
    context: await sandbox.context(),
    signal: options.signal,
    onLine: options.onLine,
  });
  const output = `${outcome.stdout}\n${outcome.stderr}`;
  const parsed = outcome.error
    ? {
        failures: [`impossible de lancer dotnet : ${outcome.error}`],
        summary: 'dotnet introuvable',
      }
    : parseDotnetOutput(output, { exitCode: outcome.code, root: sandbox.path, suite });
  return {
    suite,
    command: spec.command,
    exitCode: outcome.code,
    failures: outcome.timedOut ? [...parsed.failures, 'délai dépassé'] : parsed.failures,
    summary: outcome.timedOut ? `${parsed.summary}, délai dépassé` : parsed.summary,
    excerpt: testExcerpt(output),
    durationMs: Date.now() - started,
    timedOut: outcome.timedOut,
  };
}

/** Dépendances NuGet de la copie isolée : `dotnet restore` (réseau, toujours confirmé avant). */
export async function installDotnetSandbox(
  run: Runner,
  sandbox: Sandbox,
  args: readonly string[],
  options: { signal?: AbortSignal; onLine?: (line: string) => void } = {},
) {
  return run({
    program: devPlatform().dotnetProgram,
    args: [...args],
    cwd: sandbox.path,
    display: `dotnet ${args.join(' ')}`,
    env: { ...process.env, ...DOTNET_ENV },
    timeoutMs: 30 * 60_000,
    context: await sandbox.context(),
    signal: options.signal,
    onLine: options.onLine,
  });
}
