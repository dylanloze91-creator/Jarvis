import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createMessage, mergeTurn, newConversation, parseSettings, withMessages } from '@jarvis/core';

const userDataDir = await mkdtemp(join(tmpdir(), 'jarvis-settings-'));
vi.mock('electron', () => ({ app: { getPath: () => userDataDir } }));

const { createSerialQueue, FileConversationStore, readSettings, writeSettings } = await import('./store.js');

afterAll(async () => {
  await rm(userDataDir, { recursive: true, force: true, maxRetries: 5 });
});

describe('l’historique partagé par plusieurs appareils (lot 5a)', () => {
  const folder = join(userDataDir, 'conversations');
  const phrase = (id: string, text: string) => ({
    add: (store: InstanceType<typeof FileConversationStore>) =>
      store.update(id, (stored) => {
        const base = stored ?? { ...newConversation(), id };
        return withMessages(base, mergeTurn(base.messages, [createMessage('user', text)]));
      }),
  });

  it('quarante écritures en même temps dans la même discussion : rien ne se perd', async () => {
    const store = new FileConversationStore();
    await Promise.all(Array.from({ length: 40 }, (_, index) => phrase('commune', `phrase ${index}`).add(store)));
    const saved = await store.get('commune');
    expect(new Set(saved!.messages.map((message) => message.content)).size).toBe(40);
    expect((await readdir(folder)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  });

  it('un fichier abîmé par une coupure est repris de sa copie, dans la liste aussi', async () => {
    const store = new FileConversationStore();
    await phrase('abimee', 'un').add(store);
    await phrase('abimee', 'deux').add(store);
    await phrase('abimee', 'trois').add(store);
    await writeFile(join(folder, 'abimee.json'), Buffer.alloc(300));
    expect((await store.list()).map((item) => item.id)).toContain('abimee');
    expect((await store.get('abimee'))!.messages.map((message) => message.content)).toEqual(['un', 'deux']);
  });

  it('un fichier qui existe mais ne s’ouvre pas n’est jamais pris pour une discussion vide', async () => {
    // Un dossier à la place du fichier : la lecture échoue autrement que par « absent », comme un fichier verrouillé.
    const store = new FileConversationStore();
    await mkdir(join(folder, 'bloquee.json'), { recursive: true });
    const seen: unknown[] = [];
    await expect(
      store.update('bloquee', (stored) => {
        seen.push(stored);
        return { ...newConversation(), id: 'bloquee' };
      }),
    ).rejects.toThrow();
    expect(seen).toEqual([]);
    // Pour l'écran : pas de discussion à montrer, et le verrou est rendu.
    expect(await store.get('bloquee')).toBeNull();
    await rm(join(folder, 'bloquee.json'), { recursive: true });
    await phrase('bloquee', 'un').add(store);
    expect((await store.get('bloquee'))!.messages).toHaveLength(1);
  });

  it('supprimer une discussion supprime aussi sa copie de secours', async () => {
    const store = new FileConversationStore();
    await phrase('finie', 'un').add(store);
    await phrase('finie', 'deux').add(store);
    await store.remove('finie');
    expect((await readdir(folder)).filter((name) => name.startsWith('finie'))).toEqual([]);
    expect(await store.get('finie')).toBeNull();
  });

  it('un résumé écrit par une autre version est laissé de côté ; la discussion se lit', async () => {
    const store = new FileConversationStore();
    const conversation = { ...newConversation([createMessage('user', 'Bonjour')]), id: 'autre-resume' };
    await store.save({ ...conversation, recap: { upTo: 'x', points: [] } as never });
    const read = (await store.get('autre-resume'))!;
    expect(read.messages.map((message) => message.content)).toEqual(['Bonjour']);
    expect(read.recap).toBeUndefined();
  });
});

describe('écriture des réglages', () => {

  it('exécute les écritures dans l’ordre des demandes', async () => {
    const enqueue = createSerialQueue();
    const order: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = enqueue(async () => {
      await gate;
      order.push('a');
    });
    const second = enqueue(async () => {
      order.push('b');
    });
    expect(order).toEqual([]);
    release();
    await first;
    await second;
    expect(order).toEqual(['a', 'b']);
  });

  it('laisse le dernier enregistrement sur le disque', async () => {
    await Promise.all([
      writeSettings(parseSettings({ hotkey: 'Control+A' })),
      writeSettings(parseSettings({ hotkey: 'Control+B' })),
    ]);
    const saved = JSON.parse(await readFile(join(userDataDir, 'settings.json'), 'utf8')) as {
      hotkey: string;
    };
    expect(saved.hotkey).toBe('Control+B');
    // 5.0.64 : écriture atomique, aucun fichier temporaire ne reste.
    expect((await readdir(userDataDir)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  });

  it('5.0.64 : un settings.json illisible est copié avant de repartir des défauts', async () => {
    // Sans version précédente (5.0.78 : le `.bak` laissé par le test d'avant serait repris).
    await rm(join(userDataDir, 'settings.json.bak'), { force: true });
    await writeFile(join(userDataDir, 'settings.json'), '{"hotkey": "Control+C", "mod', 'utf8');
    const settings = await readSettings();
    expect(settings.hotkey).toBe('Control+Space');
    expect(await readFile(join(userDataDir, 'settings.json.corrompu'), 'utf8')).toContain('Control+C');
  });

  it('5.0.78 : un settings.json rempli de zéros reprend la version précédente (.bak)', async () => {
    await writeSettings(parseSettings({ hotkey: 'Control+D' }));
    await writeSettings(parseSettings({ hotkey: 'Control+E' })); // .bak = Control+D
    await writeFile(join(userDataDir, 'settings.json'), Buffer.alloc(512, 0));
    const settings = await readSettings();
    expect(settings.hotkey).toBe('Control+D');
    expect(JSON.parse(await readFile(join(userDataDir, 'settings.json'), 'utf8')).hotkey).toBe('Control+D');
  });
});
