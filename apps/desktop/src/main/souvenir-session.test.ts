import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';

/** Carte 04l dans la vraie session : faux modèles, faux outils, vrai service des rappels sur un dossier d'essai. Phrases inventées. */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-souvenir-'));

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
const { KnowledgeStore } = await import('./knowledge.js');

const START = new Date(2026, 11, 28, 14, 0, 0).getTime();
beforeAll(() => vi.useFakeTimers({ toFake: ['Date'], now: START }));
afterAll(() => {
  vi.useRealTimers();
  rmSync(userData, { recursive: true, force: true });
});

for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']) mkdirSync(join(userData, name));
const NO_MODEL = async () => new Response('nope', { status: 404 });

describe('se souvenir de toutes les discussions (carte 04l)', () => {
  it('dit dans une autre discussion : retrouvé, daté, donné à l’équipe Conversation sans outil', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'a'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:vieille', '', core.parseSettings({}), [{ at: START - 9 * 86_400_000, from: 'Téléphone', text: 'user: pour la terrasse je prends du mélèze\nassistant: très bon choix' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [{ say: 'Du mélèze, tu me l’as dit le 19 décembre.' }] } });
    const out = await jarvis.say('qu’est-ce que j’avais décidé pour la terrasse ?');
    expect(out.who).toEqual(['CONVERSATION']);
    const sent = JSON.stringify(out.requests);
    expect(sent).toContain('je prends du mélèze');
    expect(sent).toContain('19 décembre 2026, depuis Téléphone');
  });

  it('sujet inconnu : la phrase suit son chemin, et l’équipe sait que rien n’a été retrouvé ; la question ne se retrouve pas elle-même', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'b'), fetchImpl: NO_MODEL });
    for (let turn = 0; turn < 2; turn += 1) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Je ne retrouve pas.' }] } });
      const out = await jarvis.say('on avait dit quoi pour la piscine ?');
      expect(out.who).toEqual(['tri', 'CONVERSATION']);
      expect(JSON.stringify(out.requests)).toContain('n’a rien retrouvé');
      expect(JSON.stringify(out.requests)).not.toContain('RETROUVÉ DANS');
    }
    expect((await knowledge.listChunks()).map((one) => one.text).join()).not.toContain('piscine');
  });

  it('« de quoi on a parlé hier ? » : les passages d’hier, jamais Internet ; un jour sans rien est dit sans modèle', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'd'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:hier', '', core.parseSettings({}), [{ at: START - 86_400_000, text: 'user: samedi on fait une raclette\nassistant: miam' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [{ say: 'D’une raclette.' }, { say: 'Une raclette.' }] } });
    const out = await jarvis.say('de quoi on a parlé hier ?');
    expect(out.who).toEqual(['CONVERSATION']);
    expect(out.calls).toEqual([]);
    expect(JSON.stringify(out.requests)).toContain('raclette');
    const autre = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [{ say: 'Une raclette.' }] } });
    expect(JSON.stringify((await autre.say('on avait dit quoi pour samedi ?')).requests)).toContain('RETROUVÉ DANS');
    const rien = await jarvis.say('de quoi on a parlé avant-hier ?');
    expect(rien.who).toEqual([]);
    expect(rien.reply).toContain('aucune discussion pour ce moment-là (avant-hier)');
  });

  it('« de quoi on parlait hier ? », « on en était où ? » : les passages ; en pleine discussion, la Conversation sans recherche', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'h'), fetchImpl: NO_MODEL });
    const say = Array.from({ length: 5 }, () => ({ say: 'D’une raclette.' }));
    const vide = await talk(core, ChatSession, { deps: { knowledge } });
    expect((await vide.say('on en était où ?')).reply).toContain('aucune discussion d’avant');
    await knowledge.indexConversation('conversation:hier', '', core.parseSettings({}), [{ at: START - 18 * 3_600_000, text: 'user: samedi on fait une raclette\nassistant: miam' }]);
    for (const said of ['de quoi on parlait hier ?', 'qu’est-ce qu’on disait hier soir ?', 'on en était où ?', 'qu’est-ce que j’avais décidé ?']) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [...say] } });
      const out = await jarvis.say(said);
      expect(out.who, said).toEqual(['CONVERSATION']);
      expect(JSON.stringify(out.requests), said).toContain('raclette');
      const encore = await jarvis.say('de quoi on parlait ?');
      expect(encore.who).toEqual(['CONVERSATION']);
      expect(JSON.stringify(encore.requests)).not.toContain('RETROUVÉ DANS');
    }
  });

  it('« tu te souviens de mon anniversaire ? » : la Mémoire répond, avec ce qui a été retrouvé', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'e'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:a', '', core.parseSettings({}), [{ at: START - 9 * 86_400_000, text: 'user: anniversaire de Barnabé en mars' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { MÉMOIRE: [{ say: 'Pas le tien.' }] } });
    const out = await jarvis.say('tu te souviens de mon anniversaire ?');
    expect(out.who.join()).toMatch(/m[ée]moire/i);
  });

  it('« qu’est-ce que j’ai prévu samedi ? » va toujours au tri, jamais à l’armoire', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'f'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:a', '', core.parseSettings({}), [{ at: START - 86_400_000, text: 'user: demain il va pleuvoir ?' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['google', 'google'] });
    for (const said of ['qu’est-ce que j’ai prévu samedi ?', 'j’ai prévu quoi demain ?']) expect((await jarvis.say(said)).who[0]).toBe('tri');
  });

  it('un fait dit après la question est rangé ; un texte lâché part avec tout ce qui en a été dit', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'g'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: Array.from({ length: 6 }, () => 'conversation'), scripts: { CONVERSATION: Array.from({ length: 6 }, () => ({ say: 'Le bail coûte 912 euros.' })), TÊTE: Array.from({ length: 6 }, () => ({ say: 'Le bail coûte 912 euros.' })) } });
    await jarvis.say('tu te souviens du garage ? il s’appelle Dupuis et il ferme à 18 heures');
    await jarvis.say(`Voici le contrat.\n${'Le bail du local est reconduit chaque année au même prix. '.repeat(80)}`);
    await jarvis.say('résume ce texte en une phrase');
    await jarvis.say('oublie ce texte');
    await jarvis.say('la clôture sera peinte en gris ce printemps');
    await vi.waitFor(async () => {
      const text = (await knowledge.listChunks()).map((one) => one.text).join();
      expect(text).toContain('Dupuis');
      expect(text).toContain('la clôture');
      expect(text).not.toContain('reconduit');
      expect(text).not.toContain('résume ce texte');
    }, { timeout: 20_000 });
  });

  it('une question personnelle que rien n’avait prévue : retrouvée sans tri', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'i'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:a', '', core.parseSettings({}), [
      { at: START - 3_600_000, text: 'user: j’ai rangé les clés de la cave dans la boîte à biscuits\nassistant: noté' },
      { at: START - 3_500_000, text: 'user: le chat de ma voisine s’appelle Gribouille\nassistant: joli nom' },
      { at: START - 3_400_000, text: 'user: je veux installer un portemanteau dans l’entrée\nassistant: bonne idée' },
    ]);
    const cases = [['j’avais rangé où les clés de la cave ?', 'boîte à biscuits'], ['comment s’appelle le chat de ma voisine ?', 'Gribouille'], ['qu’est-ce que je voulais installer dans l’entrée ?', 'portemanteau']] as const;
    for (const [said, fact] of cases) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { MÉMOIRE: [{ say: 'Voilà.' }], CONVERSATION: [{ say: 'Voilà.' }] } });
      const out = await jarvis.say(said);
      expect(out.who, said).not.toContain('tri');
      expect(JSON.stringify(out.requests), said).toContain(fact);
      expect(JSON.stringify(out.requests), said).toContain('c’était aujourd’hui');
    }
  });

  it('rien dans l’armoire : le chemin d’avant, sans note ; « c’est quoi le code de mon portail ? » reçoit ce qui a été dit, après le tri', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'j'), fetchImpl: NO_MODEL });
    const vide = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Je ne sais pas.' }] } });
    const out = await vide.say('j’avais prêté quoi à mon cousin ?');
    expect(out.who).toEqual(['tri', 'CONVERSATION']);
    expect(JSON.stringify(out.requests)).not.toContain('RETROUVÉ DANS');
    await knowledge.indexConversation('conversation:b', '', core.parseSettings({}), [{ at: START - 2 * 86_400_000, text: 'user: le code de mon portail c’est tulipe bleue\nassistant: noté' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Tulipe bleue.' }] } });
    const found = await jarvis.say('c’est quoi le code de mon portail ?');
    expect(found.who).toEqual(['tri', 'CONVERSATION']);
    expect(JSON.stringify(found.requests)).toContain('tulipe bleue');
    expect(JSON.stringify(found.requests)).toContain('c’était avant-hier');
  });

  it('une armoire pleine : autre verbe, singulier, chose dont on parle souvent, question restée sans réponse (relecture)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'k'), fetchImpl: NO_MODEL });
    const settings = core.parseSettings({});
    const others = ['il pleut encore', 'le chien a mangé', 'on regarde un film', 'la voisine a sonné', 'la voisine tond sa pelouse', 'ma voisine fait du bruit', 'j’ai croisé la voisine', 'la voisine part en vacances', 'la voisine a un vélo', 'le four chauffe', 'il reste du pain'];
    const facts = ['la clé de la cave est dans la boîte à biscuits', 'la voiture est au parking Foch, niveau 2', 'j’ai passé ma perceuse à Marc', 'ma voisine s’appelle Odile', 'le code de mon portail c’est tulipe bleue, tu notes ?', 'un jour il faudra changer la Clio', 'je range mes factures dans le dossier maison'];
    const kept = [...facts.map((one) => `user: ${one}\nassistant: C’est noté.`), ...others.map((one) => `user: ${one}\nassistant: D’accord.`), 'user: j’avais rangé où les clés de la cave\nassistant: Je ne sais pas.', 'user: j’avais rangé où les clés de la cave\nassistant: Je ne sais pas.'];
    for (const [i, text] of kept.entries()) await knowledge.indexConversation(`conversation:${i}`, '', settings, [{ at: START - (60 - i) * 3_600_000, text }]);
    const answers = [['j’avais rangé où les clés de la cave ?', 'biscuits'], ['j’ai garé la voiture où ?', 'parking Foch'], ['à qui j’ai prêté ma perceuse ?', 'Marc'], ['comment s’appelle ma voisine ?', 'Odile'], ['c’est quoi le code de mon portail ?', 'tulipe']] as const;
    for (const [said, fact] of answers) {
      const found = await knowledge.recallTalk(said, core.personalAsked(said, new Date())!.asked, settings);
      expect(found.map((one) => one.text).join(), said).toContain(fact);
      expect(found.map((one) => one.text).join(), said).not.toContain('Je ne sais pas');
    }
    // Une action ou une recherche garde son chemin, même avec un passage voisin.
    for (const said of ['tu peux ouvrir le dossier où j’ai rangé mes factures ?', 'je pensais acheter une Clio, combien elle coûte ?']) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['fichiers'] });
      expect((await jarvis.say(said)).who.join(), said).not.toMatch(/m[ée]moire/i);
    }
  });

  it('une invention de Jarvis ne revient jamais comme souvenir ; le PC est relu à chaque fois (essais du 30/12)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'l'), fetchImpl: NO_MODEL });
    for (let turn = 0; turn < 3; turn += 1) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation', 'pc'], scripts: { CONVERSATION: [{ say: 'Ton passeport est dans le tiroir du bureau.' }], PC: [{ say: 'Il reste 54 Go sur ton disque.' }] } });
      const out = await jarvis.say('j’avais rangé où mon passeport ?');
      expect(out.who).toEqual(['tri', 'CONVERSATION']);
      expect(JSON.stringify(out.requests)).toContain('Ne devine jamais un fait');
      expect(JSON.stringify(out.requests)).not.toContain('tiroir');
      const disk = await jarvis.say('combien de place j’ai sur mon disque ?');
      expect(disk.who[0]).toBe('tri');
      expect(disk.who.join()).toContain('PC');
      await vi.waitFor(async () => expect((await knowledge.listChunks()).map((one) => one.text).join()).toContain('disque'), { timeout: 20_000 });
      expect((await knowledge.listChunks()).map((one) => one.text).join()).not.toMatch(/tiroir|54 Go/);
    }
  });

  it('ce qui vient d’être dit est rangé avec sa date', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'c'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'] });
    await jarvis.say('je pense que la grange sera finie avant le printemps, tu vois');
    await vi.waitFor(async () => {
      const chunks = await knowledge.listChunks();
      expect(chunks.map((one) => one.title)).toContain('Discussion du lundi 28 décembre 2026');
      expect(chunks.map((one) => one.text).join()).toContain('la grange');
    }, { timeout: 20_000 });
  });
});
