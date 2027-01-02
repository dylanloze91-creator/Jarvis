import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ToolManager } from '@jarvis/core';
import { applyExactEdit, createFileTools } from '../tools/fileTools.js';
import { TASK_MODEL_TOOLS, TASK_TOOLS, createTaskToolManager } from '../tools/taskTools.js';
import { ChatActivity } from './chatActivity.js';
import { previewCard } from './preview.js';
import type { Sandbox } from './sandbox.js';
import { resolveForWrite } from './writeJail.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-write-'));
const root = join(base, 'tache');
const outside = join(base, 'dehors');
mkdirSync(join(root, 'src'), { recursive: true });
mkdirSync(outside);
writeFileSync(join(root, 'src', 'a.ts'), 'const a = 1;\nconst b = 2;\nconst a2 = 1;\n');
writeFileSync(join(root, 'src', 'crlf.ts'), 'ligne 1\r\nligne 2\r\n');
symlinkSync(outside, join(root, 'lien'));
afterAll(() => rmSync(base, { recursive: true, force: true }));

const fake = { path: root, git: async () => ({ code: 0 }) } as unknown as Sandbox;
const manager = new ToolManager().registerAll(createFileTools({ sandbox: () => fake }));
const call = (name: string, args: Record<string, unknown>) =>
  manager.execute({ id: name, name, arguments: args }, { requestConfirmation: async () => true });

describe('écriture enfermée dans la copie isolée', () => {
  it.each([
    ['../dehors/x.ts', /relatif/],
    ['C:\\Windows\\x.ts', /relatif/],
    ['/etc/passwd', /relatif/],
    ['.git/config', /git/],
    ['node_modules/x/index.js', /dépendances/],
    ['.env', /protégé/],
    ['src/con.ts', /refusé/],
    ['src/a.ts:flux', /refusé/],
    ['src/a.ts.', /refusé/],
    ['src /a.ts', /refusé/],
    ['lien/x.ts', /sort de la copie/],
  ])('refuse %s', async (path, message) => {
    await expect(resolveForWrite(root, path)).rejects.toThrow(message);
  });

  it('accepte un nouveau fichier dans un nouveau dossier', async () => {
    expect((await resolveForWrite(root, 'src/neuf/b.ts')).relative).toBe('src/neuf/b.ts');
  });

  it('créer : nouveau fichier seulement, relu', async () => {
    const created = await call('dev_create_file', {
      path: 'src/neuf/b.ts',
      content: 'export const b = 1;\n',
    });
    expect(created.status).toBe('ok');
    expect(readFileSync(join(root, 'src', 'neuf', 'b.ts'), 'utf8')).toBe('export const b = 1;\n');
    expect((await call('dev_create_file', { path: 'src/a.ts', content: 'x' })).content).toMatch(
      /existe déjà/,
    );
    expect((await call('dev_create_file', { path: 'lien/x.ts', content: 'x' })).status).toBe(
      'error',
    );
  });

  it('modifier : extrait exact et unique ; sinon un message qui aide le modèle', async () => {
    expect(
      (await call('dev_edit_file', { path: 'src/a.ts', search: 'const z', replace: 'x' })).content,
    ).toMatch(/introuvable/);
    expect(
      (await call('dev_edit_file', { path: 'src/a.ts', search: '= 1;', replace: '= 3;' })).content,
    ).toMatch(/présent 2 fois/);
    const ok = await call('dev_edit_file', {
      path: 'src/a.ts',
      search: 'const b = 2;',
      replace: 'const b = 3;',
    });
    expect(ok.status).toBe('ok');
    expect(readFileSync(join(root, 'src', 'a.ts'), 'utf8')).toBe(
      'const a = 1;\nconst b = 3;\nconst a2 = 1;\n',
    );
  });

  it('respecte les fins de ligne CRLF', async () => {
    await call('dev_edit_file', {
      path: 'src/crlf.ts',
      search: 'ligne 1\nligne 2',
      replace: 'un\ndeux',
    });
    expect(readFileSync(join(root, 'src', 'crlf.ts'), 'utf8')).toBe('un\r\ndeux\r\n');
    expect(applyExactEdit('a\nb', '', 'x')).toEqual({ ok: false, reason: 'extrait vide' });
  });

  it('supprimer : un fichier à la fois, toujours confirmé', async () => {
    const tool = manager.list().find((t) => t.name === 'dev_delete_file')!;
    expect(tool.forceConfirm).toBe(true);
    expect((await call('dev_delete_file', { path: 'src' })).content).toMatch(/dossier/);
    const refused = await manager.execute(
      { id: 'd', name: 'dev_delete_file', arguments: { path: 'src/neuf/b.ts' } },
      { requestConfirmation: async () => false },
    );
    expect(refused.status).toBe('denied');
    expect((await call('dev_delete_file', { path: 'src/neuf/b.ts' })).status).toBe('ok');
  });

  it('aperçu exact pour la carte de confirmation', async () => {
    const { diff: [edit] } = await previewCard(root, 'dev_edit_file', {
      path: 'src/a.ts',
      search: 'const b = 3;',
      replace: 'const b = 4;\nconst c = 5;',
    });
    expect(edit!.hunks[0]!.lines.map((l) => `${l.kind}:${l.text}`)).toEqual([
      'context:const a = 1;',
      'del:const b = 3;',
      'add:const b = 4;',
      'add:const c = 5;',
      'context:const a2 = 1;',
    ]);
    const { diff: [created] } = await previewCard(root, 'dev_create_file', {
      path: 'src/z.ts',
      content: 'a\nb\n',
    });
    expect(created).toMatchObject({ status: 'added', additions: 2 });
  });

  it('carte 12b : un fichier réécrit en entier ne montre que ce qui change, en morceaux', async () => {
    const before = Array.from({ length: 300 }, (_, i) => `ligne ${i + 1}`);
    writeFileSync(join(root, 'src/long.txt'), `${before.join('\r\n')}\r\n`);
    const after = before.filter((_, i) => i !== 9);
    after[199] = 'changée';
    const { diff } = await previewCard(root, 'dev_write_file', { path: 'src/long.txt', content: `${after.join('\n')}\n` });
    expect(diff[0]).toMatchObject({ additions: 1, deletions: 2 });
    expect(diff[0]!.hunks.map((hunk) => hunk.lines.filter((line) => line.kind !== 'context').map((line) => `${line.oldLine ?? ''}|${line.newLine ?? ''}|${line.text}`))).toEqual([['10||ligne 10'], ['201||ligne 201', '|200|changée']]);
    expect(diff[0]!.hunks.map((hunk) => hunk.header)).toEqual(['@@ -7,7 +7,6 @@', '@@ -198,7 +197,7 @@']);
  });

  it('carte 12b : un long verrou npm ne montre que ce qui change, vite', async () => {
    const lock = (names: string[]) => `${JSON.stringify({ packages: Object.fromEntries(names.map((name) => [`node_modules/${name}`, { version: '1.0.0', dev: true, license: 'MIT', engines: { node: '>=18' } }])) }, null, 2)}\n`;
    const names = Array.from({ length: 1_500 }, (_, i) => `p${i}`);
    writeFileSync(join(root, 'src/verrou.json'), lock(names));
    const at = performance.now();
    const { diff: [file] } = await previewCard(root, 'dev_write_file', { path: 'src/verrou.json', content: lock(['debut', ...names.slice(0, 1_400), 'marked', ...names.slice(1_401)]) });
    expect(performance.now() - at).toBeLessThan(3_000);
    expect(file!.additions + file!.deletions).toBeLessThan(40);
    const added = file!.hunks.flatMap((hunk) => hunk.lines).filter((line) => line.kind === 'add').map((line) => line.text).join();
    expect(added).toContain('node_modules/debut');
    expect(added).toContain('node_modules/marked');
  });

  it('carte 12b : appliquer les lignes montrées redonne exactement le fichier écrit', async () => {
    let seed = 7;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let turn = 0; turn < 60; turn += 1) {
      const old = Array.from({ length: pick(30) + 1 }, () => `x${pick(6)}`);
      const fresh = old.flatMap((line) => (pick(4) === 0 ? [] : pick(4) === 0 ? [line, `y${pick(3)}`] : [line]));
      if (!fresh.length) fresh.push('z');
      writeFileSync(join(root, 'src/alea.txt'), `${old.join('\n')}\n`);
      const { diff: [file] } = await previewCard(root, 'dev_write_file', { path: 'src/alea.txt', content: `${fresh.join('\n')}\n` });
      const shown = file!.hunks.flatMap((hunk) => hunk.lines);
      const rebuilt = old.map((line): string | null => line);
      const out: string[] = [];
      for (const line of shown) if (line.kind === 'del') { expect(rebuilt[line.oldLine! - 1]).toBe(line.text); rebuilt[line.oldLine! - 1] = null; }
      const added = new Map(shown.filter((line) => line.kind === 'add').map((line) => [line.newLine!, line.text]));
      const kept = rebuilt.filter((line): line is string => line !== null);
      while (out.length < fresh.length) out.push(added.get(out.length + 1) ?? kept.shift()!);
      expect(out).toEqual(fresh);
    }
  });

  it('carte 12b : suppression entière, lignes en trop comptées, secret caché, refus dit', async () => {
    writeFileSync(join(root, 'src/part.txt'), `${Array.from({ length: 500 }, (_, i) => `l${i}`).join('\n')}\n`);
    const gone = await previewCard(root, 'dev_delete_file', { path: 'src/part.txt' });
    expect(gone.diff[0]).toMatchObject({ status: 'deleted', deletions: 500, additions: 0 });
    expect(gone.diff[0]!.hunks[0]!.lines).toHaveLength(200);
    expect(gone.explication.attention).toEqual(['Ce fichier sera supprimé.']);
    const secret = await previewCard(root, 'dev_create_file', { path: 'src/jeton.txt', content: 'x:_authToken=npm_abcdefghijklmnop\n' });
    expect(JSON.stringify(secret)).not.toContain('abcdefghijklmnop');
    for (const [tool, args] of [['dev_create_file', { path: '.env', content: 'CLE=azertyuiop' }], ['dev_create_file', { path: 'src/part.txt', content: 'x' }], ['dev_edit_file', { path: 'src/part.txt', search: 'absent', replace: 'x' }], ['dev_delete_file', { path: 'src/absent.txt' }], ['dev_delete_file', { path: 'src' }], ['dev_write_file', { path: '../dehors.txt', content: 'x' }]] as const) {
      const card = await previewCard(root, tool, args);
      expect(card.diff, `${tool} ${args.path}`).toEqual([]);
      expect(card.explication.phrases).toEqual(['Je n’arrive pas à montrer ce changement : dans le doute, refuse.']);
      expect(JSON.stringify(card)).not.toContain('azertyuiop');
    }
  });
});

describe('gestionnaire d’outils d’une tâche (jamais passé au chat)', () => {
  it('catalogue et niveaux : supprimer, revenir en arrière, jeter et télécharger toujours confirmés', () => {
    const tasks = createTaskToolManager({
      run: async () => {
        throw new Error('pas de commande ici');
      },
      logsDir: () => base,
      sandbox: () => null,
      setSandbox: () => undefined,
      repoRoot: () => null,
      worktreeRoot: () => null,
      node: async () => null,
      freeBytes: async () => null,
      listSandboxes: async () => [],
    });
    expect(tasks.list().map((t) => [t.name, t.risk, t.forceConfirm])).toEqual(
      TASK_TOOLS.map((name) => [
        name,
        name.startsWith('dev_read') || name.startsWith('dev_search') || name === 'dev_package_docs' || name === 'dev_calcul' || name === 'dev_question'
          ? 'safe'
          : 'confirm',
        ['dev_delete_file', 'dev_rollback', 'dev_discard_sandbox', 'dev_install_sandbox'].includes(
          name,
        ),
      ]),
    );
    expect(TASK_MODEL_TOOLS).not.toContain('dev_rollback');
    expect(TASK_MODEL_TOOLS).not.toContain('dev_run_tests');
  });
});

describe('décision 5 : signal des tours de chat', () => {
  it('attend la fin du tour puis la fenêtre de suite', async () => {
    let now = 1_000;
    const chat = new ChatActivity(() => now);
    expect(chat.busy).toBe(false);
    chat.begin();
    expect(chat.busy).toBe(true);
    let resumed = false;
    const waiting = chat.whenIdle(0).then(() => {
      resumed = true;
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(resumed).toBe(false);
    now = 2_000;
    chat.end();
    await waiting;
    expect(resumed).toBe(true);
    expect(chat.wantsPriority(500)).toBe(true);
    now = 3_000;
    expect(chat.wantsPriority(500)).toBe(false);
  });

  it('l’annulation interrompt l’attente', async () => {
    const chat = new ChatActivity();
    chat.begin();
    const controller = new AbortController();
    const waiting = chat.whenIdle(0, controller.signal);
    controller.abort();
    await expect(waiting).rejects.toThrow('Annulé.');
  });
});
