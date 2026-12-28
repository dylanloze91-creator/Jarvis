import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { talk, type Step, type TalkOptions } from './conversation.testkit.js';

/** La recherche vérifiée (carte 10, morceau 2) dans la vraie session. Faux web, faux modèle ; pages et chiffres inventés. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-savoir-session-'));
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

const QUESTION = 'Quel couple pour un servomoteur EX996R ?';
const LIGNE = 'Le servomoteur EX996R fournit un couple de 11 kg·cm sous 6 V.';
const URL_PAGE = 'https://boutique.test/ex996r';
const BONNE: Step = { say: '{"bonne":true}' };
const reponse = (texte: string): Step => ({ say: JSON.stringify({ trouve: true, reponse: texte, preuves: [{ page: 1, extrait: LIGNE }] }) });

async function start(steps: Step[], options: TalkOptions & { enabled?: boolean } = {}) {
  const lues: string[] = [];
  const jarvis = await talk(core, ChatSession, {
    ...options,
    scripts: { chat: steps },
    settings: { orchestra: { enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4' }, ...(options.enabled === false ? {} : { savoir: { enabled: true } }), ...options.settings },
    deps: {
      savoir: {
        chercher: async () => [URL_PAGE],
        lire: async (url) => (lues.push(url), { texte: `Servomoteur EX996R (page inventée)\n${LIGNE}\nMoteur et capteur compris, pour robot.` }),
      },
      ...options.deps,
    },
  });
  return { ...jarvis, lues };
}

describe('la recherche vérifiée', () => {
  it('une lecture par la tête, une contre-lecture, la réponse prouvée et ses sources', async () => {
    const jarvis = await start([reponse('Il donne 11 kg·cm sous 6 V.'), BONNE]);
    const out = await jarvis.say(QUESTION);
    expect(out.who).toEqual(['chat', 'chat']);
    expect(out.reply).toContain('11 kg·cm');
    expect(out.reply).toContain(URL_PAGE);
    expect(out.of('route').at(-1)).toMatchObject({ team: 'web', label: 'Recherche vérifiée' });
    expect(out.of('waiting').map((event) => event.message)[0]).toContain('Je cherche sur Internet');
  });

  it('un chiffre inventé n’est jamais dit', async () => {
    const jarvis = await start([reponse('Il donne 25 kg·cm.'), reponse('Il donne 25 kg·cm.')]);
    const out = await jarvis.say(QUESTION);
    expect(out.reply).not.toContain('25');
    expect(out.reply).toContain('rien trouvé de sûr');
  });

  it('à la voix, la consigne demande une réponse courte', async () => {
    const jarvis = await start([reponse('Il donne 11 kg·cm sous 6 V.'), BONNE]);
    expect((await jarvis.say(QUESTION, { source: 'voice' })).requests[0]!.system).toContain('voix haute');
  });

  it('réglage absent, ou sans chef d’orchestre : rien n’est cherché, le chemin d’avant', async () => {
    const eteint = await start([], { enabled: false });
    expect((await eteint.say(QUESTION)).of('route').at(-1)?.label).not.toBe('Recherche vérifiée');
    const sans = await start([], { settings: { orchestra: undefined } });
    await sans.say(QUESTION);
    expect([eteint.lues, sans.lues]).toEqual([[], []]);
  });

  it('une autre demande garde son chemin', async () => {
    const jarvis = await start([]);
    for (const phrase of ['mets du jazz', 'explique-moi les marées', 'rappelle-moi de vérifier le fusible demain à 9 h']) await jarvis.say(phrase);
    expect(jarvis.lues).toEqual([]);
  });

  it('pendant un jeu, la tête n’est pas appelée', async () => {
    const jarvis = await start([], { deps: { game: { on: () => true, holds: () => true, answerAnyway: () => undefined } as never } });
    const out = await jarvis.say(QUESTION);
    expect([out.who, jarvis.lues]).toEqual([[], []]);
  });

  it('un jeu lancé pendant la recherche : la tête n’est plus appelée', async () => {
    let joue = false;
    const jarvis = await start([], {
      deps: {
        game: { on: () => joue, holds: () => joue, answerAnyway: () => undefined } as never,
        savoir: { chercher: async () => ((joue = true), [URL_PAGE]), lire: async () => `Servomoteur EX996R (page inventée)\n${LIGNE}` },
      },
    });
    const out = await jarvis.say(QUESTION);
    expect([out.who, out.reply]).toEqual([[], core.GAME_HOLD_REPLY]);
  });

  it('un long texte sous les yeux de la tête : il répond de ce dont il parle, la recherche du reste', async () => {
    const texte = `Le journal de l’atelier. Le servomoteur EX996R a cassé mardi. ${'Camille range les outils et note ce qui manque sur le banc. '.repeat(400)}`;
    const jarvis = await start([{ say: 'Résumé.' }, { say: 'Mardi.' }, reponse('Il donne 11 kg·cm sous 6 V.'), BONNE], { deps: { ramBytes: () => 64 * 1024 ** 3 } });
    await jarvis.say(`Résume ce texte :\n${texte}`);
    const dedans = await jarvis.say('Pourquoi le servomoteur EX996R ne marche plus dans le journal ?');
    expect([dedans.of('route').at(-1)?.team, jarvis.lues]).toEqual(['tete', []]);
    // « AX12 » n’est pas dans le texte.
    const dehors = await jarvis.say('Quel couple pour un servomoteur AX12 ?');
    expect(dehors.of('route').at(-1)).toMatchObject({ label: 'Recherche vérifiée' });
  });

  it('un arrêt pendant la lecture n’affirme rien', async () => {
    let lache = (): void => undefined;
    const jarvis = await start([{ wait: new Promise<void>((resolve) => (lache = resolve)), say: '{"trouve":fal' }]);
    const tour = jarvis.say(QUESTION);
    await vi.waitFor(() => expect(jarvis.requests).toHaveLength(1));
    jarvis.session.cancel();
    lache();
    expect((await tour).reply).toBe('');
  });
});
