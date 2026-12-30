import type { CommandSafetyContext } from '@jarvis/core';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Runner } from '../runner.js';

/**
 * Carte 03y — le style des fichiers qu'une mission a modifiés, et d'eux seuls. Deux missions justes sortaient
 * « Réussie » avec deux fautes de style chacune : personne ne lançait le contrôle. Ici, `eslint <fichiers>` dans la
 * copie isolée, sans option (la forme que le tri de sécurité range avec les essais : lecture seule, pas de `--fix`),
 * par le Node de la machine, sans shell. Un projet sans eslint installé ou sans réglage de style n'est pas contrôlé,
 * et rien ne change pour lui.
 */
export interface StyleCheck {
  /** Faux : le contrôle n'a pas pu se faire (pas d'eslint, pas de réglage, panne). Jamais pris pour « propre ». */
  checked: boolean;
  /** Une ligne par faute : fichier, ligne, règle, message. */
  failures: string[];
  /** Pourquoi il n'a pas été fait, pour le journal. */
  note?: string;
}

const CONFIGS = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', '.eslintrc.json', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.yml', '.eslintrc'];
const CODE = /\.(?:[cm]?[jt]sx?)$/u;
/** Un chemin relatif simple : c'est aussi ce que le tri de sécurité exige pour ranger la commande avec les essais. */
const SAFE = /^(?!.*\.\.)[\w@.-]+(?:\/[\w@.-]+)*$/u;
const MAX_FILES = 40;
const MAX_FAILURES = 12;

/** Les fichiers de code modifiés qui existent encore dans la copie. */
export function styleTargets(root: string, files: readonly string[]): string[] {
  return [...new Set(files.map((file) => file.replace(/\\/g, '/')))].filter((file) => CODE.test(file) && SAFE.test(file) && existsSync(join(root, file))).slice(0, MAX_FILES);
}

/** La sortie ordinaire d'eslint : le chemin du fichier, puis « ligne:colonne  error  message  règle ». Les avertissements ne comptent pas. */
export function readEslintOutput(output: string, root: string): string[] {
  const failures: string[] = [];
  const base = root.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();
  let file = '';
  for (const line of output.split(/\r?\n/)) {
    const entry = /^\s+(\d+):\d+\s+error\s+(.*?)(?:\s{2,}(\S+))?\s*$/u.exec(line);
    if (entry && file) {
      failures.push(`style : ${file}, ligne ${entry[1]}${entry[3] ? `, règle ${entry[3]}` : ''} — ${entry[2]!.trim()}`);
    } else if (line.trim() && !/^\s/u.test(line) && !/^✖/u.test(line)) {
      const path = line.trim().replace(/\\/g, '/');
      file = path.toLowerCase().startsWith(`${base}/`) ? path.slice(base.length + 1) : path;
    }
  }
  return failures;
}

export async function checkStyle(
  run: Runner,
  nodePath: string,
  root: string,
  files: readonly string[],
  context: CommandSafetyContext,
  signal?: AbortSignal,
): Promise<StyleCheck> {
  const bin = join(root, 'node_modules', 'eslint', 'bin', 'eslint.js');
  if (!existsSync(bin) || !CONFIGS.some((name) => existsSync(join(root, name)))) return { checked: false, failures: [], note: 'ce projet n’a pas de contrôle de style' };
  const targets = styleTargets(root, files);
  if (targets.length === 0) return { checked: true, failures: [] };
  const outcome = await run({
    program: nodePath,
    args: [bin, ...targets],
    cwd: root,
    display: `eslint ${targets.join(' ')}`,
    env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' },
    timeoutMs: 3 * 60_000,
    maxBytes: 300_000,
    context,
    signal,
  });
  if (outcome.error || outcome.timedOut) return { checked: false, failures: [], note: outcome.timedOut ? 'le contrôle du style a dépassé son délai' : `eslint n’a pas pu être lancé : ${outcome.error}` };
  if (outcome.code === 0) return { checked: true, failures: [] };
  const failures = readEslintOutput(`${outcome.stdout}\n${outcome.stderr}`, root);
  // Code 1 = des fautes ; autre chose, ou aucune faute lisible = eslint lui-même a échoué (réglage, extension).
  if (outcome.code !== 1 || failures.length === 0) return { checked: false, failures: [], note: 'eslint a échoué sans donner de faute lisible' };
  const more = failures.length - MAX_FAILURES;
  return { checked: true, failures: more > 0 ? [...failures.slice(0, MAX_FAILURES), `style : et ${more} autre(s) faute(s)`] : failures };
}
