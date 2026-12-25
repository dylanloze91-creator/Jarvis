import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk, type TalkOptions } from './conversation.testkit.js';

/**
 * Réponses courtes à l'oral (outils manquants, lot 5b) dans la vraie session : l'enceinte et Siri ne disent
 * que le début, l'écran garde tout, et « dis-m'en plus » lit la suite sans outil ni modèle.
 */
const root = mkdtempSync(join(tmpdir(), 'jarvis-oral-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

vi.mock('electron', () => ({
  app: { getPath: () => root, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');

const SPEAKER = { place: { kind: 'enceinte' as const, name: 'Salon' }, source: 'voice' as const };
const SIRI = { place: { kind: 'telephone' as const, siri: true as const }, source: 'voice' as const };
const PHONE = { place: { kind: 'telephone' as const } };
const LONG = 'Un volcan est une ouverture dans la croûte terrestre. Le magma y remonte. Il se forme là où les plaques se rencontrent. Les gaz poussent la lave vers le haut. Elle refroidit ensuite. Le cône grandit à chaque éruption. Certains dorment des siècles. D’autres ne s’arrêtent jamais.';
const start = (options: TalkOptions = {}) => talk(core, ChatSession, { ...options, scripts: { CONVERSATION: [{ say: LONG }, { say: 'Je ne sais rien de plus.' }], ...options.scripts } });

describe('réponses courtes à l’oral', () => {
  it.each([['l’enceinte', SPEAKER], ['Siri', SIRI]])('%s : la consigne « deux phrases, puis le détail » ; la discussion garde toute la réponse', async (_who, how) => {
    const jarvis = await start();
    const turn = await jarvis.say('explique-moi comment naît un volcan', how);
    expect(turn.requests.at(-1)!.system).toContain(core.SHORT_SPEECH_PROMPT);
    expect(turn.reply).toBe(LONG);
    expect(turn.of('done').at(-1)!.messages.at(-1)!.content).toBe(LONG);
  });

  it('la fenêtre et la page du téléphone gardent leurs consignes', async () => {
    for (const how of [{}, PHONE, { source: 'voice' as const }]) {
      const jarvis = await start();
      const turn = await jarvis.say('explique-moi comment naît un volcan', how);
      expect(turn.requests.at(-1)!.system).not.toContain(core.SHORT_SPEECH_PROMPT);
    }
  });

  it('« dis-m’en plus » : la suite, morceau par morceau, sans modèle ni outil', async () => {
    const jarvis = await start();
    await jarvis.say('explique-moi comment naît un volcan', SPEAKER);
    const more = await jarvis.say('dis-m’en plus', SPEAKER);
    expect(more.requests).toEqual([]);
    expect(more.calls).toEqual([]);
    expect(more.of('delta')).toEqual([{ type: 'delta', text: expect.stringMatching(/^Il se forme là[\s\S]+Certains dorment des siècles\.\nIl en reste : dis « la suite »\.$/u), whole: true }]);
    const end = await jarvis.say('la suite', SPEAKER);
    expect(end.requests).toEqual([]);
    expect(end.reply).toBe('D’autres ne s’arrêtent jamais.');
    // Tout est lu : la phrase suivante est une demande comme une autre.
    const after = await jarvis.say('dis-m’en plus', SPEAKER);
    expect(after.who.at(-1)).toBe('CONVERSATION');
  });

  it('ailleurs que sur l’appareil qui a dit le début, ou après un autre sujet : pas de lecture', async () => {
    const elsewhere = await start();
    await elsewhere.say('explique-moi comment naît un volcan', SPEAKER);
    expect((await elsewhere.say('dis-m’en plus')).requests.length).toBeGreaterThan(0);

    const moved = await start({ scripts: { CONVERSATION: [{ say: LONG }, { say: 'Bonne nuit.' }, { say: 'Rien d’autre.' }] } });
    await moved.say('explique-moi comment naît un volcan', SPEAKER);
    await moved.say('je vais me coucher', SPEAKER);
    expect((await moved.say('dis-m’en plus', SPEAKER)).requests.length).toBeGreaterThan(0);
  });

  it('dite sans « Jarvis » dans la discussion, la demande est pour lui, sans demander au modèle', async () => {
    const jarvis = await start();
    await jarvis.say('explique-moi comment naît un volcan', SPEAKER);
    const more = await jarvis.say('la suite', { ...SPEAKER, followUp: true });
    expect(more.of('not_addressed')).toEqual([]);
    expect(more.requests).toEqual([]);
    expect(more.reply).toContain('Il se forme là');
  });
});
