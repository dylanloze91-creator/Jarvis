import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { classifyCommand } from '@jarvis/core';
import type { Runner } from '../runner.js';
import { checkStyle, readEslintOutput, styleTargets } from './style.js';

// Carte 03y. Projet inventé, faux eslint : aucun vrai programme n'est lancé.
const root = mkdtempSync(join(tmpdir(), 'jarvis-style-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function project(name: string, options: { eslint?: boolean; config?: boolean } = {}): string {
  const dir = join(root, name);
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src', 'a.ts'), 'export const a = 1;\n');
  writeFileSync(join(dir, 'src', 'a.test.ts'), 'export {};\n');
  writeFileSync(join(dir, 'lisezmoi.md'), '# x\n');
  if (options.eslint !== false) {
    mkdirSync(join(dir, 'node_modules', 'eslint', 'bin'), { recursive: true });
    writeFileSync(join(dir, 'node_modules', 'eslint', 'bin', 'eslint.js'), '');
  }
  if (options.config !== false) writeFileSync(join(dir, 'eslint.config.js'), 'export default [];\n');
  return dir;
}
const runner = (reply: { code: number; stdout?: string; error?: string; timedOut?: boolean }) => {
  const calls: Array<{ program: string; args: string[]; display?: string; cwd?: string }> = [];
  const run = (async (spec: { program: string; args: string[]; display?: string; cwd?: string }) => {
    calls.push(spec);
    return { code: reply.code, stdout: reply.stdout ?? '', stderr: '', timedOut: reply.timedOut ?? false, ...(reply.error ? { error: reply.error } : {}) };
  }) as unknown as Runner;
  return { run, calls };
};
const sortie = (dir: string) =>
  `\n${join(dir, 'src', 'a.test.ts')}\n  3:7   error    'inutile' is assigned a value but never used  @typescript-eslint/no-unused-vars\n  9:1   warning  Unexpected console statement  no-console\n  12:20  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any\n\n✖ 3 problems (2 errors, 1 warning)\n`;

describe('le style des fichiers modifiés par une mission (carte 03y)', () => {
  it('seuls les fichiers de code modifiés qui existent partent à eslint, sans aucune option', async () => {
    const dir = project('un');
    const { run, calls } = runner({ code: 0 });
    const out = await checkStyle(run, 'node', dir, ['src/a.ts', 'src\\a.test.ts', 'lisezmoi.md', 'src/supprime.ts', '../ailleurs.ts'], {});
    expect(out).toEqual({ checked: true, failures: [] });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.args.slice(1)).toEqual(['src/a.ts', 'src/a.test.ts']);
    expect(calls[0]!.display).toBe('eslint src/a.ts src/a.test.ts');
    expect(calls[0]!.cwd).toBe(dir);
    // La commande affichée est de celles que le tri de sécurité range avec les essais : jamais refusée, jamais « --fix ».
    expect(classifyCommand(calls[0]!.display!, {}).level).not.toBe('denied');
  });

  it('deux fautes : rendues avec le fichier, la ligne et la règle ; l’avertissement ne compte pas', async () => {
    const dir = project('deux');
    const out = await checkStyle(runner({ code: 1, stdout: sortie(dir) }).run, 'node', dir, ['src/a.test.ts'], {});
    expect(out.checked).toBe(true);
    expect(out.failures).toEqual([
      'style : src/a.test.ts, ligne 3, règle @typescript-eslint/no-unused-vars — \'inutile\' is assigned a value but never used',
      'style : src/a.test.ts, ligne 12, règle @typescript-eslint/no-explicit-any — Unexpected any. Specify a different type',
    ]);
  });

  it('un projet sans eslint ou sans réglage : pas contrôlé, rien n’est lancé', async () => {
    for (const [name, options] of [['sans-eslint', { eslint: false }], ['sans-reglage', { config: false }]] as const) {
      const { run, calls } = runner({ code: 0 });
      const out = await checkStyle(run, 'node', project(name, options), ['src/a.ts'], {});
      expect(out.checked).toBe(false);
      expect(calls).toEqual([]);
    }
  });

  it('eslint plante, dépasse son délai ou ne se lance pas : « pas contrôlé », jamais « propre »', async () => {
    const dir = project('panne');
    for (const reply of [{ code: 2, stdout: 'Oops! Something went wrong!' }, { code: 1, stdout: '' }, { code: -1, timedOut: true }, { code: -1, error: 'ENOENT' }]) {
      const out = await checkStyle(runner(reply).run, 'node', dir, ['src/a.ts'], {});
      expect(out.checked, JSON.stringify(reply)).toBe(false);
      expect(out.failures).toEqual([]);
      expect(out.note).toBeTruthy();
    }
  });

  it('un nom de fichier n’est jamais lu comme une option d’eslint, et un fichier écarté n’est jamais compté propre', async () => {
    const dir = project('tirets');
    for (const name of ['--fix.js', '-o.js', 'avec espace.ts', '[id].tsx']) writeFileSync(join(dir, name), 'export {};\n');
    mkdirSync(join(dir, 'src', '-x'), { recursive: true });
    writeFileSync(join(dir, 'src', '-x', 'b.ts'), 'export {};\n');
    const { run, calls } = runner({ code: 0 });
    const out = await checkStyle(run, 'node', dir, ['--fix.js', '-o.js', 'avec espace.ts', '[id].tsx', 'src/-x/b.ts', 'src/a.ts'], {});
    expect(calls[0]!.args.slice(1)).toEqual(['src/a.ts']);
    expect(calls[0]!.args.slice(1).some((arg) => arg.startsWith('-'))).toBe(false);
    expect(out.note).toContain('5 fichier(s) non contrôlé(s)');
    // Avec une faute dans un autre fichier, le fichier sauté est dit quand même.
    const fautif = await checkStyle(runner({ code: 1, stdout: `\n${join(dir, 'src', 'a.ts')}\n  1:1  error  Unexpected var  no-var\n` }).run, 'node', dir, ['avec espace.ts', 'src/a.ts'], {});
    expect(fautif.failures).toHaveLength(1);
    expect(fautif.note).toContain('avec espace.ts');
    const seul = await checkStyle(runner({ code: 0 }).run, 'node', dir, ['--fix.js'], {});
    expect(seul.checked).toBe(false);
  });

  it('une erreur de lecture d’eslint n’est pas une faute de style ; un chemin raccourci par Windows ne part pas au codeur', async () => {
    const dir = project('lecture');
    const parsing = `\n${join(dir, 'src', 'a.ts')}\n  0:0  error  Parsing error: ESLint was configured to run on this file\n\n✖ 1 problem (1 error, 0 warnings)\n`;
    expect((await checkStyle(runner({ code: 1, stdout: parsing }).run, 'node', dir, ['src/a.ts'], {})).checked).toBe(false);
    expect(readEslintOutput("\nC:\\Users\\QUELQU~1\\copie\\src\\a.ts\n  2:1  error  Unexpected var  no-var\n", 'C:/Users/Quelquun/copie', ['src/a.ts'])).toEqual(['style : src/a.ts, ligne 2, règle no-var — Unexpected var']);
  });

  it('tour annulé : le contrôle lève, il ne dit pas « non contrôlé »', async () => {
    const dir = project('annule');
    const run = (async () => ({ code: null, stdout: '', stderr: '', timedOut: false, cancelled: true })) as unknown as Runner;
    await expect(checkStyle(run, 'node', dir, ['src/a.ts'], {})).rejects.toThrow('Annulé');
  });

  it('aucun fichier de code modifié : propre, sans rien lancer', async () => {
    const { run, calls } = runner({ code: 0 });
    expect(await checkStyle(run, 'node', project('doc'), ['lisezmoi.md'], {})).toEqual({ checked: true, failures: [] });
    expect(calls).toEqual([]);
    expect(styleTargets(project('doc2'), ['src/a.ts', 'src/a.ts']).targets).toEqual(['src/a.ts']);
    expect(readEslintOutput('', 'C:/x')).toEqual([]);
  });
});
