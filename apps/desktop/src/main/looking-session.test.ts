import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk, type TalkOptions } from './conversation.testkit.js';

/**
 * « Je regarde. » dans la vraie session (outils manquants, lot 5a) : quand un tour va durer, et jamais
 * quand la réponse est déjà là. Aucun vrai modèle, aucun son.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-regarde-'));
afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 5 }));
vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));
const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const setup = (options: TalkOptions = {}, lookingMs = 40) => talk(core, ChatSession, { ...options, deps: { waitingClock: { lookingMs }, ...options.deps } });
const VOICE = { source: 'voice' as const };

describe('un tour qui dure', () => {
  it('à la voix : une phrase, une seule, avant la réponse ; elle n’entre pas dans la discussion', async () => {
    const jarvis = await setup({ brain: ['web'], scripts: { INTERNET: [{ wait: later(150), say: 'Il y a un marché samedi.' }] } });
    const turn = await jarvis.say('Il se passe quoi au village ce week-end ?', VOICE);
    expect(turn.of('waiting').map((event) => event.say).filter(Boolean)).toEqual(['Je cherche.']);
    const types = turn.events.map((event) => event.type);
    expect(types.lastIndexOf('waiting')).toBeLessThan(types.indexOf('delta'));
    expect(turn.reply).toMatch(/^Il y a un marché samedi\./u);
    expect(JSON.stringify(await jarvis.saved())).not.toContain('Je cherche');
  });

  it('tapé : la même chose à l’écran, rien à dire', async () => {
    const jarvis = await setup({ brain: ['web'], scripts: { INTERNET: [{ wait: later(150), say: 'Il y a un marché samedi.' }] } });
    const turn = await jarvis.say('Il se passe quoi au village ce week-end ?');
    expect(turn.of('waiting').map((event) => event.message)).toContain('Je cherche…');
    expect(turn.of('waiting').some((event) => event.say)).toBe(false);
  });

  it('le cerveau est lent à choisir : « Je regarde. », sans rien promettre', async () => {
    const jarvis = await setup({ brain: ['musique'], brainMs: 120 });
    const turn = await jarvis.say('Il me faudrait une ambiance de bistrot', VOICE);
    expect(turn.of('waiting').find((event) => event.say)?.say).toBe('Je regarde.');
  });
});

describe('jamais de trop', () => {
  it('réponse rapide : rien n’est dit avant elle', async () => {
    const jarvis = await setup({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Très bien, et toi ?' }] } }, 1_200);
    const turn = await jarvis.say('Comment ça va ce matin ?', VOICE);
    expect(turn.of('waiting')).toEqual([]);
  });

  it('ordre direct : jamais, même si l’outil est lent', async () => {
    const jarvis = await setup({}, 0);
    const turn = await jarvis.say('ouvre Paint', VOICE);
    expect(turn.routes[0]![1]).toBe('ordre');
    expect(turn.of('waiting').some((event) => event.say)).toBe(false);
  });

  it('demande en étapes : l’annonce du plan suffit', async () => {
    const jarvis = await setup({ scripts: { INTERNET: [{ wait: later(120), say: 'Il pleut.' }] } });
    const turn = await jarvis.say('ouvre Word et cherche sur internet les horaires du musée', VOICE);
    expect(turn.of('waiting').map((event) => event.say).filter(Boolean)).toEqual(['D’accord, je fais ça en deux étapes.']);
  });

  it('une carte attend l’utilisateur : Jarvis se tait', async () => {
    const jarvis = await setup({ brain: ['pc'], confirm: ['run_command'], scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'run_command', arguments: { command: 'node --version' } } }, { wait: later(120), say: 'Version 22.' }] } }, 60);
    const turn = await jarvis.say('Il me faudrait la version de node installée ici', VOICE);
    expect(turn.cards).toHaveLength(1);
    expect(turn.of('waiting').some((event) => event.say)).toBe(false);
  });

  it('sans chef d’orchestre : comme avant', async () => {
    const jarvis = await setup({ orchestra: false, scripts: { chat: [{ wait: later(120), say: 'Oui.' }] } });
    const turn = await jarvis.say('Il se passe quoi au village ce week-end ?', VOICE);
    expect(turn.of('waiting')).toEqual([]);
  });

  it('tour arrêté : la phrase ne part pas après coup', async () => {
    const jarvis = await setup({ brain: ['conversation'], scripts: { CONVERSATION: [{ wait: later(200), say: 'Trop tard.' }] } }, 80);
    const running = jarvis.say('Raconte-moi une histoire', VOICE);
    await later(30);
    jarvis.session.cancel();
    const turn = await running;
    await later(100);
    expect(turn.of('waiting').some((event) => event.say)).toBe(false);
  });
});

describe('Qwen 4', () => {
  const options: TalkOptions = {
    settings: { orchestra: { enabled: true, brain: 'qwen2.5:7b', tete: true } },
    deps: { hasModel: async () => true, isModelLoaded: async () => true, waitingClock: { lookingMs: 20, everyMs: 5_000 } },
  };
  const ASK = 'Réfléchis bien, écris-moi un plan détaillé pour refaire la terrasse';

  it('fenêtre : l’annonce de Qwen 4 est dite, et rien d’autre', async () => {
    const jarvis = await talk(core, ChatSession, options);
    const turn = await jarvis.say(ASK, VOICE);
    expect(turn.routes[0]![0]).toBe('tete');
    expect(turn.of('waiting').map((event) => event.say).filter(Boolean)).toEqual([core.TETE_HANDOFF_NOTICE]);
  });

  it('enceinte : elle la dit déjà en lisant la réponse, donc pas deux fois', async () => {
    const jarvis = await talk(core, ChatSession, options);
    const turn = await jarvis.say(ASK, { ...VOICE, place: { kind: 'enceinte', name: 'Salon' } });
    expect(turn.reply).toContain(core.TETE_HANDOFF_NOTICE);
    expect(turn.of('waiting').some((event) => event.say)).toBe(false);
  });
});
