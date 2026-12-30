import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { talk, type TalkOptions } from './conversation.testkit.js';

/** La boîte à idées (carte 09e) dans la vraie session. Faux modèles ; idées inventées. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-idees-session-'));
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

let n = 0;
async function start(options: TalkOptions = {}) {
  const idees = new IdeesService({ file: () => join(root, `idees-${n}.json`), log: (line) => console.log('JOURNAL', line) });
  n += 1;
  const jarvis = await talk(core, ChatSession, { ...options, deps: { idees: { answer: (said, key) => idees.answer(said, key) }, ...options.deps } });
  return { ...jarvis, idees };
}

describe('« Jarvis, idée… » dans la discussion', () => {
  it('l’idée est gardée, sans modèle et sans outil : « éteindre les lumières » n’éteint rien', async () => {
    const jarvis = await start();
    const out = await jarvis.say('Jarvis, idée : éteindre les lumières quand je pars');
    expect(out.reply).toBe('C’est gardé dans tes idées.');
    expect(out.who).toEqual([]);
    expect(out.calls).toEqual([]);
    expect(out.cards).toEqual([]);
    expect(out.of('route').at(-1)).toMatchObject({ label: 'Boîte à idées' });
    expect((await jarvis.idees.toutes()).map((one) => one.texte)).toEqual(['éteindre les lumières quand je pars']);
  });

  it('à la voix et depuis une enceinte aussi, avec son projet', async () => {
    const jarvis = await start();
    const out = await jarvis.say('j’ai une idée pour Zéphyr : lancer la musique au réveil', { source: 'voice' });
    expect(out.reply).toBe('C’est gardé dans tes idées, pour Zéphyr.');
    expect(out.who).toEqual([]);
    expect(out.calls).toEqual([]);
  });

  it('« j’ai une idée », puis l’idée : la seconde phrase est gardée entière, même si elle ressemble à un ordre', async () => {
    const jarvis = await start();
    expect((await jarvis.say('Jarvis, j’ai une idée')).reply).toBe('Je t’écoute, dis-la-moi.');
    const out = await jarvis.say('mets du jazz quand j’ouvre la porte du garage');
    expect(out.reply).toBe('C’est gardé dans tes idées.');
    expect(out.who).toEqual([]);
    expect(out.calls).toEqual([]);
    expect((await jarvis.idees.toutes()).map((one) => one.texte)).toEqual(['mets du jazz quand j’ouvre la porte du garage']);
  });

  it('une phrase piège suit son chemin d’avant, et ne garde rien', async () => {
    const jarvis = await start({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Un livre, peut-être.' }] } });
    const out = await jarvis.say('t’as une idée de cadeau ?');
    expect(out.reply).toContain('Un livre');
    expect(await jarvis.idees.toutes()).toEqual([]);
  });

  it('sans chef d’orchestre, le chat est celui d’avant : rien n’est capté', async () => {
    const jarvis = await start({ orchestra: false, scripts: { chat: [{ say: 'Bonjour.' }] } });
    const out = await jarvis.say('Jarvis, idée : un bouton rouge');
    expect(out.who.length).toBeGreaterThan(0);
    expect(await jarvis.idees.toutes()).toEqual([]);
  });
});
