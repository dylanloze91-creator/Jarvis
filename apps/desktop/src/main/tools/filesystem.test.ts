import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import type * as FsModule from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultCategoryPolicies, requiresConfirmation, type ToolContext } from '@jarvis/core';
import type * as ExecModule from './platform/exec.js';

/**
 * § 8 des outils manquants (24 décembre 2026) : les outils de fichiers relisent le disque avant de
 * dire « fait ». Vrais fichiers dans un dossier temporaire ; les pannes (fichier tenu par un autre
 * programme, corbeille qui ne fait rien) sont provoquées exprès, sans PowerShell.
 */
const root = await mkdtemp(join(tmpdir(), 'jarvis-files-'));
const fails: { rename?: string; cp?: string; open?: string; mkdirSilent?: boolean } = {};

const errno = (code: string) => Object.assign(new Error(`${code}: resource busy or locked, rename 'C:\\x'`), { code });

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsModule>();
  return {
    ...actual,
    rename: async (...args: Parameters<typeof actual.rename>) => {
      if (fails.rename) throw errno(fails.rename);
      return actual.rename(...args);
    },
    cp: async (...args: Parameters<typeof actual.cp>) => {
      if (fails.cp === 'tronqué') return actual.writeFile(args[1] as string, 'x');
      if (fails.cp) throw errno(fails.cp);
      return actual.cp(...args);
    },
    open: async (...args: Parameters<typeof actual.open>) => {
      if (fails.open) throw errno(fails.open);
      return actual.open(...args);
    },
    mkdir: async (path: string, options?: { recursive?: boolean }) =>
      fails.mkdirSilent ? undefined : actual.mkdir(path, options),
  };
});
vi.mock('electron', () => ({ app: { getPath: () => root } }));
vi.mock('./platform/exec.js', async (importOriginal) => ({
  ...(await importOriginal<typeof ExecModule>()),
  runPowerShell: vi.fn(),
}));

const { runPowerShell } = await import('./platform/exec.js');
const { copyFileTool, deleteFileTool, moveFileTool } = await import('./filesystem.js');
const { createFolderTool } = await import('./files.js');

const context: ToolContext = { requestConfirmation: async () => true };
const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );
const originalPlatform = process.platform;

let count = 0;
async function file(text = 'bonjour'): Promise<string> {
  const path = join(root, `essai-${(count += 1)}.txt`);
  await writeFile(path, text);
  return path;
}

beforeEach(() => {
  delete fails.rename;
  delete fails.cp;
  delete fails.open;
  delete fails.mkdirSilent;
  vi.mocked(runPowerShell).mockReset();
  Object.defineProperty(process, 'platform', { value: originalPlatform });
});
afterAll(async () => {
  Object.defineProperty(process, 'platform', { value: originalPlatform });
  await rm(root, { recursive: true, force: true });
});

describe('déplacer et copier : le disque est relu', () => {
  it('déplacé, et l’original n’est plus là', async () => {
    const source = await file();
    const destination = join(root, 'range.txt');
    const result = await moveFileTool.run({ source, destination }, context);
    expect(result).toMatchObject({ ok: true, content: `Déplacé : ${source} → ${destination}` });
    expect(await exists(source)).toBe(false);
  });

  it('fichier ouvert dans un autre programme : la raison en français, un échec réparable', async () => {
    const source = await file();
    fails.rename = 'EBUSY';
    const result = await moveFileTool.run({ source, destination: join(root, 'b.txt') }, context);
    expect(result).toMatchObject({ ok: false, outcome: 'recoverable' });
    expect(result.content).toBe(
      `Échec : « ${source} » n'a pas été déplacé, car il est ouvert dans un autre programme. Ferme ce programme, puis redemande-le-moi.`,
    );
    expect(result.technicalDetail).toMatch(/EBUSY/);
  });

  it('source introuvable et dossier d’arrivée absent ne sont pas confondus', async () => {
    const missing = await moveFileTool.run(
      { source: join(root, 'rien.txt'), destination: join(root, 'c.txt') },
      context,
    );
    expect(missing.content).toMatch(/rien\.txt » est introuvable/);
    const source = await file();
    const nowhere = await moveFileTool.run({ source, destination: join(root, 'pas-la', 'c.txt') }, context);
    expect(nowhere.ok).toBe(false);
    expect(nowhere.content).toMatch(/le dossier « .*pas-la » n'existe pas/);
    expect(await exists(source)).toBe(true);
  });

  it('d’un disque à l’autre : une copie incomplète ne fait jamais perdre l’original', async () => {
    const source = await file('un texte entier');
    fails.rename = 'EXDEV';
    fails.cp = 'tronqué';
    const result = await moveFileTool.run({ source, destination: join(root, 'autre-disque.txt') }, context);
    expect(result.ok).toBe(false);
    expect(result.content).toMatch(/incomplète/);
    expect(await readFile(source, 'utf8')).toBe('un texte entier');
  });

  it('copié : la taille est comparée', async () => {
    const source = await file('un texte entier');
    const destination = join(root, 'copie.txt');
    expect((await copyFileTool.run({ source, destination }, context)).content).toBe(
      `Copié : ${source} → ${destination}`,
    );
    fails.cp = 'tronqué';
    const short = await copyFileTool.run({ source, destination: join(root, 'copie-2.txt') }, context);
    expect(short.ok).toBe(false);
    expect(short.content).not.toMatch(/^Copié/);
  });

  it('un fichier du même nom : rien n’est écrasé, et c’est dit', async () => {
    const source = await file('neuf');
    const destination = await file('ancien');
    const result = await copyFileTool.run({ source, destination }, context);
    expect(result.ok).toBe(false);
    expect(result.content).toMatch(/existe déjà/);
    expect(await readFile(destination, 'utf8')).toBe('ancien');
  });

  it('écraser : dit avant la carte s’il n’y est pas autorisé, et une carte toujours, même sur « jamais » (lot 2 bis)', async () => {
    for (const tool of [moveFileTool, copyFileTool]) {
      const source = await file('neuf');
      const destination = await file('ancien');
      const blocked = await tool.precheck!({ source, destination }, context);
      expect(blocked).toMatchObject({ ok: false, ask: { question: expect.stringContaining('existe déjà') } });
      expect(await tool.precheck!({ source, destination, overwrite: true }, context)).toBeNull();
      expect(await tool.precheck!({ source, destination: `${destination}.neuf` }, context)).toBeNull();
      // Source absente : c'est ça qu'il faut dire, pas que la place est prise.
      expect(await tool.precheck!({ source: `${source}.absent`, destination }, context)).toBeNull();
      const never = { ...defaultCategoryPolicies, files: 'never' } as const;
      expect(requiresConfirmation(tool, { source, destination, overwrite: true }, never)).toBe(true);
      expect(requiresConfirmation(tool, { source, destination }, never)).toBe(false);
    }
  });
});

describe('supprimer : « à la corbeille » seulement si le fichier n’est plus là', () => {
  const ps = (over: object) => ({
    code: 0,
    signal: null,
    stdout: '',
    stderr: '',
    timedOut: false,
    truncated: false,
    ...over,
  });
  beforeEach(() => Object.defineProperty(process, 'platform', { value: 'win32' }));

  it('parti : confirmé', async () => {
    const path = await file();
    vi.mocked(runPowerShell).mockImplementation(async () => {
      await rm(path);
      return ps({});
    });
    expect((await deleteFileTool.run({ path }, context)).content).toBe(`Envoyé à la corbeille : ${path}`);
  });

  it('Windows dit oui, mais le fichier est toujours là : échec', async () => {
    const path = await file();
    vi.mocked(runPowerShell).mockResolvedValue(ps({}));
    const result = await deleteFileTool.run({ path }, context);
    expect(result.ok).toBe(false);
    expect(result.content).toMatch(/toujours à sa place/);
  });

  it('fichier ouvert ailleurs : dit tout de suite, sans boîte de dialogue ni PowerShell', async () => {
    const path = await file();
    fails.open = 'EBUSY';
    const result = await deleteFileTool.run({ path }, context);
    expect(result).toMatchObject({ ok: false, outcome: 'recoverable' });
    expect(result.content).toMatch(/ouvert dans un autre programme/);
    expect(runPowerShell).not.toHaveBeenCalled();
  });

  it('un fichier en lecture seule n’est pas pris pour un fichier ouvert', async () => {
    const path = await file();
    fails.open = 'EPERM';
    vi.mocked(runPowerShell).mockImplementation(async () => {
      await rm(path);
      return ps({});
    });
    expect((await deleteFileTool.run({ path }, context)).ok).toBe(true);
  });

  it('délai dépassé : dit comme tel', async () => {
    const path = await file();
    vi.mocked(runPowerShell).mockResolvedValue(ps({ code: null, timedOut: true }));
    expect(await deleteFileTool.run({ path }, context)).toMatchObject({ ok: false, outcome: 'timeout' });
  });
});

describe('créer un dossier', () => {
  it('créé et vu sur le disque', async () => {
    const result = await createFolderTool.run({ name: 'Photos' }, context);
    expect(result).toMatchObject({ ok: true, content: `Dossier créé : ${join(root, 'Photos')}` });
    expect((await createFolderTool.run({ name: 'Photos' }, context)).content).toMatch(/existe déjà/);
  });

  it('Windows ne dit rien mais le dossier manque : échec', async () => {
    fails.mkdirSilent = true;
    const result = await createFolderTool.run({ name: 'Fantôme' }, context);
    expect(result.ok).toBe(false);
    expect(result.content).not.toMatch(/^Dossier créé/);
  });

  it('un fichier tient déjà cette place : la raison en français', async () => {
    await writeFile(join(root, 'plein'), 'x');
    await mkdir(join(root, 'vide'));
    const result = await createFolderTool.run({ name: 'dedans', subPath: 'plein' }, context);
    expect(result.ok).toBe(false);
    expect(result.content).toMatch(/^Échec : le dossier/);
    expect(result.content).not.toMatch(/ENOTDIR|EEXIST/);
  });
});
