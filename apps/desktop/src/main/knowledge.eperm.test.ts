import type * as FsPromises from 'node:fs/promises';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

let lockAttempts = 0;
let alwaysEperm = false;
let lockStatFails = false;
/** Refus de remplacer le fichier de la mémoire, encore à donner. */
let renameFails = 0;
let renameCode = 'EPERM';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  return {
    ...actual,
    stat: async (...args: unknown[]) => {
      if (lockStatFails && String(args[0]).endsWith('knowledge-index.json.lock')) {
        const err = new Error('EPERM') as NodeJS.ErrnoException;
        err.code = 'EPERM';
        throw err;
      }
      return (actual.stat as unknown as (...a: unknown[]) => Promise<unknown>)(...args);
    },
    rename: async (...args: unknown[]) => {
      if (renameFails > 0 && String(args[1]).endsWith('knowledge-index.json')) {
        renameFails -= 1;
        throw Object.assign(new Error(renameCode), { code: renameCode });
      }
      return (actual.rename as unknown as (...a: unknown[]) => Promise<unknown>)(...args);
    },
    open: async (...args: unknown[]) => {
      const [path, flags] = args;
      if (String(path).endsWith('knowledge-index.json.lock') && flags === 'wx') {
        lockAttempts += 1;
        if (alwaysEperm || lockAttempts === 1) {
          const err = new Error('EPERM') as NodeJS.ErrnoException;
          err.code = 'EPERM';
          throw err;
        }
      }
      return (actual.open as unknown as (...a: unknown[]) => Promise<unknown>)(...args);
    },
  };
});

import { KnowledgeStore, LOCK_WAIT_MS, setLockWaitMsForTests } from './knowledge.js';

describe('KnowledgeStore (verrou EPERM Windows)', () => {
  it('réessaie l’acquisition du verrou quand open renvoie EPERM', async () => {
    lockAttempts = 0;
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-eperm-'));
    const store = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });
    const { noteToRecord } = await import('@jarvis/core');
    await store.applyLearning(noteToRecord({ id: 'x', text: 'Retiens alpha', now: 1 }));
    expect(lockAttempts).toBeGreaterThanOrEqual(2);
    expect((await store.listLearning()).map((item) => item.id)).toEqual(['x']);
  });

  it('abandonne avec l’erreur EPERM quand elle dure, sans boucler sans fin', async () => {
    lockAttempts = 0;
    alwaysEperm = true;
    const before = LOCK_WAIT_MS;
    setLockWaitMsForTests(300);
    try {
      const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-eperm-'));
      const store = new KnowledgeStore({
        getUserDataPath: () => dir,
        fetchImpl: async () => new Response('nope', { status: 404 }),
      });
      const { noteToRecord } = await import('@jarvis/core');
      const startedAt = Date.now();
      await expect(
        store.applyLearning(noteToRecord({ id: 'y', text: 'Retiens beta', now: 1 })),
      ).rejects.toMatchObject({ code: 'EPERM' });
      expect(Date.now() - startedAt).toBeLessThan(5_000);
      // Des essais espacés (25 ms), pas une boucle serrée : quelques dizaines au plus.
      expect(lockAttempts).toBeGreaterThanOrEqual(2);
      expect(lockAttempts).toBeLessThan(100);
    } finally {
      alwaysEperm = false;
      setLockWaitMsForTests(before);
    }
  });

  it('ne retire jamais un verrou qu’il n’a pas vu vieux (pas de vol de verrou)', async () => {
    lockAttempts = 0;
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-steal-'));
    const lock = join(dir, 'knowledge-index.json.lock');
    // Un autre magasin tient le verrou ; sa date ne peut pas être lue (EPERM sous Windows).
    await writeFile(lock, 'autre');
    lockStatFails = true;
    try {
      const store = new KnowledgeStore({
        getUserDataPath: () => dir,
        fetchImpl: async () => new Response('nope', { status: 404 }),
      });
      const { noteToRecord } = await import('@jarvis/core');
      const pending = store.applyLearning(noteToRecord({ id: 'z', text: 'Retiens gamma', now: 1 }));
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(await readFile(lock, 'utf8')).toBe('autre');
      // L'autre magasin libère son verrou : celui-ci passe.
      lockStatFails = false;
      await rm(lock);
      await pending;
      expect((await store.listLearning()).map((item) => item.id)).toEqual(['z']);
    } finally {
      lockStatFails = false;
    }
  });

  const fresh = async (): Promise<{ dir: string; store: KnowledgeStore }> => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-rename-'));
    return { dir, store: new KnowledgeStore({ getUserDataPath: () => dir, fetchImpl: async () => new Response('', { status: 503 }) }) };
  };

  // Windows refuse de remplacer un fichier que quelqu'un lit : la phrase n'était jamais rangée, sans un mot.
  it.each(['EPERM', 'EACCES', 'EBUSY'])('fichier lu au moment de l’écriture (%s) : la phrase dite est rangée quand même', async (code) => {
    const { dir, store } = await fresh();
    const { parseSettings } = await import('@jarvis/core');
    renameCode = code;
    renameFails = 3;
    await store.indexConversation('conversation:a', 'user: je vais refaire la terrasse en mélèze', parseSettings({}));
    expect(renameFails).toBe(0);
    expect((await store.listChunks()).map((chunk) => chunk.text)).toEqual(['user: je vais refaire la terrasse en mélèze']);
    expect((await readdir(dir)).filter((name) => /\.(tmp|lock)$/.test(name))).toEqual([]);
  });

  it('refus qui dure, ou autre panne : l’erreur sort, la mémoire d’avant reste entière', async () => {
    const { dir, store } = await fresh();
    const { parseSettings } = await import('@jarvis/core');
    await store.remember('la clôture est grise', parseSettings({}));
    try {
      for (const code of ['EPERM', 'ENOSPC']) {
        renameCode = code;
        renameFails = 1_000;
        const startedAt = Date.now();
        await expect(store.remember('la grange est rouge', parseSettings({}))).rejects.toMatchObject({ code });
        // Un refus passager est réessayé, sans boucle serrée ni attente sans fin ; un disque plein sort tout de suite.
        const tries = 1_000 - renameFails;
        if (code === 'ENOSPC') expect(tries).toBe(1);
        else expect(tries > 5 && tries < 100).toBe(true);
        expect(Date.now() - startedAt).toBeLessThan(5_000);
      }
    } finally {
      renameFails = 0;
    }
    expect((await store.listChunks()).map((chunk) => chunk.text)).toEqual(['la clôture est grise']);
    expect((await readdir(dir)).filter((name) => /\.(tmp|lock)$/.test(name))).toEqual([]);
  });
});
