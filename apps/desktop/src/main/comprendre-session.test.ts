import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';

/** Carte 04k dans la vraie session : faux modèles, faux outils, vrai service des rappels sur un dossier d'essai. Phrases inventées. */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-comprendre-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.86', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { PenseBeteService } = await import('./pensebete/service.js');

const START = new Date(2026, 11, 28, 14, 0, 0).getTime();
beforeAll(() => vi.useFakeTimers({ toFake: ['Date'], now: START }));
afterAll(() => {
  vi.useRealTimers();
  rmSync(userData, { recursive: true, force: true });
});

let folders = 0;
const daily = () => {
  const folder = join(userData, `essai-${(folders += 1)}`);
  let ids = 0;
  return new PenseBeteService({ dir: join(folder, 'etat'), notesDir: () => join(folder, 'Notes'), now: () => START, makeId: () => `id${(ids += 1)}`, timers: { set: () => null, clear: () => undefined } });
};

const ON = { orchestra: { enabled: true, brain: 'qwen2.5:7b', comprendre: true } };
const tri = (out: { requests: Array<{ system?: string }> }) => out.requests.map((one) => one.system ?? '').find((one) => one.includes('chef d’orchestre')) ?? '';

describe('comprendre avant d’agir (carte 04k)', () => {
  it('un ordre net reste fait par les règles, sans aucun modèle', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, settings: ON });
    for (const dit of ['mets un minuteur de 12 minutes', 'rappelle-moi demain à 9 heures de ne pas oublier le colis', 'ajoute des citrons à la liste de courses']) {
      expect((await jarvis.say(dit)).who, dit).toEqual([]);
    }
    expect((await service.snapshot()).reminders).toHaveLength(2);
  });

  // Vérificateur, 30/12 : avec « s’il te plaît », les mêmes ordres passaient par le tri.
  it('la politesse ne change rien : fait par les règles, sans aucun modèle', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, settings: ON });
    for (const dit of ['mets un minuteur de 10 minutes s’il te plaît', 'arrête le minuteur s’il te plaît', 'mets un réveil à 7 heures, s’il te plaît', 'ajoute du lait à la liste de courses s’il te plaît']) {
      expect((await jarvis.say(dit)).who, dit).toEqual([]);
    }
    expect((await service.snapshot()).reminders.filter((one) => one.kind === 'reveil')).toHaveLength(1);
  });

  it('une phrase moins nette : la règle ne pose rien, le tri la lit avec l’indice, puis l’équipe', async () => {
    const service = daily();
    const dit = 'mets un réveil à 6 heures seulement si Paul vient demain';
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, settings: ON, brain: ['quotidien'], scripts: { QUOTIDIEN: [{ say: 'Paul vient demain ?' }] } });
    const out = await jarvis.say(dit);
    expect(out.who).toEqual(['tri', 'QUOTIDIEN']);
    expect(tri(out)).toContain('l’équipe quotidien');
    expect((await service.snapshot()).reminders).toEqual([]);
  });

  it('réglage absent : les mêmes phrases suivent le chemin d’avant, consigne du tri comprise', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() }, brain: ['conversation'] });
    const out = await jarvis.say('je trouve que les lundis sont longs mais bon');
    expect(tri(out)).not.toContain('Indice');
    expect(tri(out)).not.toContain('hesite');
  });

  it('le tri suit la phrase entière, pas l’indice', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() }, settings: ON, brain: ['conversation'] });
    const out = await jarvis.say('mon ancien réveil était horrible mais je le mettais quand même');
    expect(out.who).toEqual(['tri', 'CONVERSATION']);
  });

  it('il hésite : une question courte, rien n’est fait ; la réponse complète la demande', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() }, settings: ON, brain: ['hesite musique pc', 'musique'] });
    const out = await jarvis.say('c’est beaucoup trop fort là, je n’entends rien d’autre');
    expect(out.who).toEqual(['tri']);
    expect(out.reply).toBe('Tu parles de quoi : la musique, ou le PC ?');
    const next = await jarvis.say('la musique');
    expect(next.calls.concat(next.who as never[]).length).toBeGreaterThan(0);
    expect(next.reply).not.toContain('Tu parles de quoi');
  });

  // Relecture, 30/12 : le réveil était posé par les règles alors que « la musique » venait d'être choisie.
  it.each([['la musique', 'MUSIQUE'], ['le premier', 'MUSIQUE'], ['plutôt celle du salon', 'tri']])('réponse « %s » : aucune règle ne reprend la demande', async (reponse, qui) => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, settings: ON, brain: ['hesite musique quotidien', 'hesite musique quotidien'] });
    expect((await jarvis.say('programme un réveil plus doux à 7 heures demain mais avec du jazz')).reply).toContain('Tu parles de quoi');
    const next = await jarvis.say(reponse);
    expect(next.who[0]).toBe(qui);
    expect(next.reply).not.toContain('Tu ');
    expect((await service.snapshot()).reminders).toEqual([]);
  });

  it('pendant un jeu : les règles gardent la demande, aucun modèle', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service, game: { holds: () => true, on: () => undefined, off: () => undefined } as never }, settings: ON });
    const out = await jarvis.say('réveille-moi demain à 7 heures, j’ai un train');
    expect(out.who).toEqual([]);
    expect((await service.snapshot()).reminders).toHaveLength(1);
  });

  it('Ollama ne répond rien : les règles du quotidien, comme avant', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, settings: ON, brain: [''] });
    const out = await jarvis.say('réveille-moi demain à 7 heures, j’ai un train');
    expect(out.who).toEqual(['tri']);
    expect((await service.snapshot()).reminders).toHaveLength(1);
  });

  it('réponse illisible du modèle : l’équipe que les règles désignaient', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, settings: ON, brain: ['???'], scripts: { QUOTIDIEN: [{ say: 'À quelle heure ?' }] } });
    expect((await jarvis.say('mets un réveil à 6 heures seulement si Paul vient demain')).who).toEqual(['tri', 'QUOTIDIEN']);
  });
});
