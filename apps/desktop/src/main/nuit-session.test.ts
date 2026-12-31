import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk, type TalkOptions } from './conversation.testkit.js';

/** « Creuse cette idée cette nuit » (carte 15c) dans la vraie session, avec le vrai carnet d'idées. Idées inventées. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-nuit-session-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

vi.mock('electron', () => ({
  app: { getPath: () => root, getVersion: () => '5.0.86', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { IdeesService } = await import('./idees/service.js');
const { NuitService } = await import('./idees/nuit.js');

let n = 0;
async function start(options: TalkOptions = {}) {
  const dir = join(root, `monde-${(n += 1)}`);
  const idees = new IdeesService({ dir: () => dir });
  const nuit = new NuitService({ dir: () => dir, idees, internet: () => ({ chercher: async () => [], lire: async () => null }), modele: async () => ({ provider: {} as never }), libre: async () => false, pris: () => false });
  return talk(core, ChatSession, { brain: Array(6).fill('conversation') as string[], scripts: { CONVERSATION: Array(6).fill({ say: 'Oui ?' }) }, ...options, deps: { idees, nuit, ...options.deps } });
}

describe('dans la discussion', () => {
  it('l’idée gardée, puis creusée : sans modèle, sans outil, sans carte', async () => {
    const jarvis = await start();
    await jarvis.say('Idée : un porte-clés qui clignote');
    const out = await jarvis.say('Creuse cette idée cette nuit');
    expect(out.reply).toMatch(/^Cette nuit, je creuse « un porte-clés qui clignote »/i);
    expect([out.who, out.calls, out.cards]).toEqual([[], [], []]);
    expect((await jarvis.say('tu creuses quoi cette nuit ?')).reply).toContain('porte-clés');
    expect((await jarvis.say('montre-moi l’idée de cette nuit')).reply).toContain('pas encore faite');
  });
  it('une autre phrase suit son chemin', async () => {
    const jarvis = await start();
    expect((await jarvis.say('tu penses quoi de cette idée')).reply).toBe('Oui ?');
    expect((await jarvis.say('creuse cette idée')).reply).toBe('Oui ?');
  });
  it('sans chef d’orchestre, rien ne la prend', async () => {
    const jarvis = await start({ orchestra: false });
    expect((await jarvis.say('creuse cette idée cette nuit')).reply).not.toContain('Cette nuit, je creuse');
  });
});
