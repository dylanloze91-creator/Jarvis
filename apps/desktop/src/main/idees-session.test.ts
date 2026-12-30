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
  const dossier = (n += 1);
  const idees = new IdeesService({ dir: () => join(root, `idees-${dossier}`) });
  const jarvis = await talk(core, ChatSession, { ...options, deps: { idees: { answer: (said, confirmee) => idees.answer(said, confirmee) }, ...options.deps } });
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

  it('à la voix, « Jarvis » est déjà retiré et la ponctuation manque : gardée quand même, avec son projet', async () => {
    const jarvis = await start();
    const nue = await jarvis.say('idée faire une étagère au-dessus de l’établi', { source: 'voice' });
    expect(nue.reply).toBe('C’est gardé dans tes idées.');
    const out = await jarvis.say('j’ai une idée pour Zéphyr : lancer la musique au réveil', { source: 'voice' });
    expect(out.reply).toBe('C’est gardé dans tes idées, pour Zéphyr.');
    expect([...nue.who, ...out.who]).toEqual([]);
    expect([...nue.calls, ...out.calls]).toEqual([]);
  });

  it('une idée faite de deux ordres connus n’est pas coupée en étapes : gardée entière, rien n’est fait', async () => {
    const jarvis = await start();
    const idee = 'mets un minuteur de dix minutes et ajoute du lait à la liste de courses';
    const out = await jarvis.say(`j’ai une idée, ${idee}`);
    expect(out.reply).toBe('C’est gardé dans tes idées.');
    expect(out.who).toEqual([]);
    expect(out.calls).toEqual([]);
    expect((await jarvis.idees.toutes()).map((one) => one.texte)).toEqual([idee]);
  });

  it('une phrase de suivi à la voix qui annonce une idée n’est jugée par aucun modèle', async () => {
    const jarvis = await start({ settings: { voice: { addresseeCheck: true } } });
    const out = await jarvis.say('idée : un bouton rouge', { source: 'voice', followUp: true });
    expect(out.reply).toBe('C’est gardé dans tes idées.');
    expect(out.who).toEqual([]);
    // La même phrase sans l'annonce est bien jugée par un modèle : l'essai ne passe pas à vide.
    const autre = await jarvis.say('un bouton rouge', { source: 'voice', followUp: true });
    expect(autre.who[0]).toBe('chat');
  });

  it('après « j’ai une idée », la phrase suivante n’est pas avalée : « éteins la lumière » reste un ordre', async () => {
    const jarvis = await start({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'D’accord.' }] } });
    expect((await jarvis.say('Jarvis, j’ai une idée')).reply).toContain('Dis « idée »');
    const out = await jarvis.say('raconte-moi une blague');
    expect(out.reply).not.toContain('gardé');
    expect(await jarvis.idees.toutes()).toEqual([]);
  });

  it.each([
    'du coup j’ai une idée : ajouter un minuteur de dix minutes sur le drone',
    'j’ai, euh, une idée : ajouter un minuteur de dix minutes sur le drone',
  ])('annoncée avec des petits mots, l’idée est gardée et aucun minuteur n’est posé : « %s »', async (dit) => {
    const jarvis = await start();
    const out = await jarvis.say(dit, { source: 'voice' });
    expect(out.reply).toBe('C’est gardé dans tes idées.');
    expect(out.who).toEqual([]);
    expect(out.calls).toEqual([]);
    expect((await jarvis.idees.toutes()).map((one) => one.texte)).toEqual(['ajouter un minuteur de dix minutes sur le drone']);
  });

  describe('dans le doute, Jarvis demande', () => {
    const DITE = 'idée de nom pour le bateau : Mistral';
    it('« oui » : la phrase entière est gardée, sans modèle', async () => {
      const jarvis = await start({ settings: { voice: { addresseeCheck: true } } });
      const question = await jarvis.say(DITE, { source: 'voice' });
      expect(question.reply).toContain('Je la garde ?');
      expect(await jarvis.idees.toutes()).toEqual([]);
      const oui = await jarvis.say('oui garde-la', { source: 'voice', followUp: true });
      expect(oui.reply).toBe('C’est gardé dans tes idées.');
      expect([...question.who, ...oui.who]).toEqual([]);
      expect((await jarvis.idees.toutes()).map((one) => one.texte)).toEqual([DITE]);
    });
    it('« non » : la phrase d’avant est traitée comme une demande', async () => {
      const jarvis = await start({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Alizé, ou Tramontane.' }] } });
      await jarvis.say(DITE);
      const non = await jarvis.say('non');
      expect(non.reply).toContain('Tramontane');
      expect(JSON.stringify(non.requests)).toContain('Mistral');
      expect(await jarvis.idees.toutes()).toEqual([]);
    });
    it('« laisse tomber » : rien ; une autre demande suit son chemin, et la question est oubliée', async () => {
      const jarvis = await start({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Toc toc.' }, { say: 'Oui ?' }] } });
      await jarvis.say(DITE);
      expect((await jarvis.say('laisse tomber')).reply).toBe('D’accord, je ne garde rien.');
      await jarvis.say(DITE);
      expect((await jarvis.say('raconte-moi une blague')).reply).toContain('Toc');
      expect((await jarvis.say('oui')).reply).not.toContain('gardé');
      expect(await jarvis.idees.toutes()).toEqual([]);
    });
  });

  it('la question ne vaut que deux minutes, et un tour annulé l’efface', async () => {
    const jarvis = await start({ brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [{ say: 'Oui ?' }, { say: 'Oui ?' }] } });
    const phrase = 'idée de nom pour le bateau : Mistral';
    await jarvis.say(phrase);
    const plusTard = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5 * 60_000);
    const tard = await jarvis.say('ok');
    plusTard.mockRestore();
    expect(tard.reply).not.toContain('gardé');
    await jarvis.say(phrase);
    jarvis.session.cancel();
    expect((await jarvis.say('ok')).reply).not.toContain('gardé');
    expect(await jarvis.idees.toutes()).toEqual([]);
  });

  it('à la voix, une phrase douteuse dite à quelqu’un d’autre est d’abord jugée : pas de question', async () => {
    const jarvis = await start({ settings: { voice: { addresseeCheck: true } } });
    const out = await jarvis.say('Paul dit que j’ai une idée : un hamac', { source: 'voice', followUp: true });
    expect(out.who[0]).toBe('chat');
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
