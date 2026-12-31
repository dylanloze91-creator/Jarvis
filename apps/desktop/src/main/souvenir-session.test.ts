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

for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u']) mkdirSync(join(userData, name));
const NO_MODEL = async () => new Response('nope', { status: 404 });

describe('se souvenir de toutes les discussions (carte 04l)', () => {
  it('dit dans une autre discussion : cité mot pour mot, daté, sans aucun modèle', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'a'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:vieille', '', core.parseSettings({}), [{ at: START - 9 * 86_400_000, from: 'Téléphone', text: 'user: pour la terrasse je prends du mélèze\nassistant: très bon choix' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge } });
    const out = await jarvis.say('qu’est-ce que j’avais décidé pour la terrasse ?');
    expect(out.who).toEqual([]);
    expect(out.reply).toBe('Tu m’as dit il y a 9 jours, le 19 décembre : « pour la terrasse je prends du mélèze ».');
  });

  it('sujet inconnu : une phrase fixe, sans modèle ; la question ne se retrouve pas elle-même', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'b'), fetchImpl: NO_MODEL });
    for (let turn = 0; turn < 2; turn += 1) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge } });
      for (const said of ['on avait dit quoi pour la piscine ?', 'j’avais prêté quoi à mon cousin ?', 'tu te souviens du code de mon casier ?']) {
        const out = await jarvis.say(said);
        expect(out.who, said).toEqual([]);
        expect(out.reply, said).toBe('Je ne retrouve pas ça dans nos discussions.');
      }
    }
    expect(await knowledge.listChunks()).toEqual([]);
  });

  it('« de quoi on a parlé hier ? » : les phrases d’hier, jamais Internet ; un jour sans rien est dit', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'd'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:hier', '', core.parseSettings({}), [{ at: START - 86_400_000, text: 'user: samedi on fait une raclette\nassistant: miam' }]);
    for (const said of ['de quoi on a parlé hier ?', 'on avait dit quoi pour samedi ?']) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge } });
      const out = await jarvis.say(said);
      expect([out.who, out.calls, out.reply], said).toEqual([[], [], 'Tu m’as dit hier : « samedi on fait une raclette ».']);
    }
    const rien = await (await talk(core, ChatSession, { deps: { knowledge } })).say('de quoi on a parlé avant-hier ?');
    expect(rien.who).toEqual([]);
    expect(rien.reply).toContain('aucune discussion pour ce moment-là (avant-hier)');
  });

  it('« de quoi on parlait hier ? », « on en était où ? » : cité ; en pleine discussion, la Conversation sans recherche', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'h'), fetchImpl: NO_MODEL });
    const vide = await talk(core, ChatSession, { deps: { knowledge } });
    expect((await vide.say('on en était où ?')).reply).toContain('aucune discussion d’avant');
    await knowledge.indexConversation('conversation:hier', '', core.parseSettings({}), [{ at: START - 18 * 3_600_000, text: 'user: samedi on fait une raclette\nassistant: miam' }]);
    for (const said of ['de quoi on parlait hier ?', 'qu’est-ce qu’on disait hier soir ?', 'on en était où ?', 'qu’est-ce que j’avais décidé ?']) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [{ say: 'D’une raclette.' }] } });
      const out = await jarvis.say(said);
      expect(out.who, said).toEqual([]);
      expect(out.reply, said).toContain('« samedi on fait une raclette »');
      expect((await jarvis.say('de quoi on parlait ?')).who).toEqual(['CONVERSATION']);
    }
  });

  it('ce que la mémoire a noté est cité ; « tu te souviens de Waterloo ? » garde son chemin', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'e'), fetchImpl: NO_MODEL });
    await knowledge.remember('Mon anniversaire est le 3 mai.', core.parseSettings({}));
    const jarvis = await talk(core, ChatSession, { deps: { knowledge } });
    const out = await jarvis.say('tu te souviens de mon anniversaire ?');
    expect([out.who, out.reply]).toEqual([[], 'J’ai noté : « Mon anniversaire est le 3 mai. ».']);
    const autre = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { MÉMOIRE: [{ say: 'Une bataille.' }], CONVERSATION: [{ say: 'Une bataille.' }] } });
    expect((await autre.say('tu te souviens de Waterloo ?')).reply).toBe('Une bataille.');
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
      const jarvis = await talk(core, ChatSession, { deps: { knowledge } });
      const out = await jarvis.say(said);
      expect(out.who, said).toEqual([]);
      expect(out.reply, said).toContain(fact);
      expect(out.reply, said).toMatch(/^Tu m’as dit aujourd’hui : « /);
    }
  });

  it('« c’est quoi le code de mon portail ? » : le tri d’abord, puis la phrase citée, ou la phrase fixe', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'j'), fetchImpl: NO_MODEL });
    const ask = async (said: string, team: string) => (await talk(core, ChatSession, { deps: { knowledge }, brain: [team] })).say(said);
    const rien = await ask('c’est quoi le code de mon portail ?', 'conversation');
    expect([rien.who, rien.reply]).toEqual([['tri'], 'Je ne retrouve pas ça dans nos discussions.']);
    await knowledge.indexConversation('conversation:b', '', core.parseSettings({}), [
      { at: START - 2 * 86_400_000, text: 'user: le code de mon portail c’est tulipe bleue\nassistant: noté' },
      { at: START - 2 * 86_400_000, text: 'user: le mariage de Karim est en salle Ravel' },
    ]);
    const found = await ask('c’est quoi le code de mon portail ?', 'conversation');
    expect([found.who, found.reply]).toEqual([['tri'], 'Tu m’as dit avant-hier : « le code de mon portail c’est tulipe bleue ».']);
    expect((await ask('le mariage de Karim c’est dans quelle salle ?', 'memoire')).reply).toContain('salle Ravel');
    // Donnée à la Conversation, un nom propre : peut-être de la culture générale, le modèle garde la main.
    expect((await ask('le mariage de Karim c’est dans quelle salle ?', 'conversation')).who).toEqual(['tri', 'CONVERSATION']);
    expect((await ask('le dentiste de Lou c’est à quel étage ?', 'memoire')).reply).toBe('Je ne retrouve pas ça dans nos discussions.');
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
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['pc', 'conversation'], scripts: { PC: [{ say: 'Il reste 54 Go sur ton disque.' }], CONVERSATION: [{ say: 'Dans le tiroir du bureau.' }] } });
      const out = await jarvis.say('j’avais rangé où mon passeport ?');
      expect([out.who, out.reply]).toEqual([[], 'Je ne retrouve pas ça dans nos discussions.']);
      const disk = await jarvis.say('combien de place j’ai sur mon disque ?');
      expect(disk.who[0]).toBe('tri');
      expect(disk.who.join()).toContain('PC');
      await jarvis.say('la remise est repeinte');
      await vi.waitFor(async () => expect((await knowledge.listChunks()).map((one) => one.text).join()).toContain('remise'), { timeout: 20_000 });
      expect((await knowledge.listChunks()).map((one) => one.text).join()).not.toMatch(/54 Go|assistant:|passeport/);
    }
  });

  it('une invention rangée avant le 30/12 ne ressort plus, ni citée, ni par l’outil de la mémoire', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'm'), fetchImpl: NO_MODEL });
    const settings = core.parseSettings({});
    await knowledge.indexConversation('conversation:a', '', settings, [
      { at: START - 86_400_000, text: 'user: Jarvis, mon passeport, il est où ?\nassistant: Ton passeport est dans le tiroir du bureau.' },
      { at: START - 80_000_000, text: 'user: ma sœur collectionne les œufs peints\nassistant: Ta sœur a aussi un passeport.' },
    ]);
    expect(await knowledge.search('passeport tiroir', settings, 5)).toEqual([]);
    expect((await knowledge.search('soeur oeufs', settings, 5)).map((one) => one.text)).toEqual(['user: ma sœur collectionne les œufs peints']);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'] });
    expect((await jarvis.say('j’avais rangé où mon passeport ?')).reply).toBe('Je ne retrouve pas ça dans nos discussions.');
    expect((await jarvis.say('ma soeur collectionne quoi ?')).reply).toContain('œufs peints');
  });

  it('dit plus haut dans la même discussion : cité aussi', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'n'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Très bien.' }] } });
    await jarvis.say('j’ai passé ma perceuse à Marc');
    expect((await jarvis.say('à qui j’ai prêté ma perceuse ?')).reply).toBe('Tu m’as dit aujourd’hui : « j’ai passé ma perceuse à Marc ».');
  });

  it('ce que Jarvis vient de répondre ici reste au modèle, qui l’a sous les yeux (relecture)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'o'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: Array.from({ length: 4 }, () => 'conversation'), scripts: { CONVERSATION: Array.from({ length: 4 }, () => ({ say: 'Noisette.' })) } });
    await jarvis.say('propose-moi un prénom pour mon hamster');
    await jarvis.say('d’accord je prends ça');
    expect((await jarvis.say('comment s’appelle mon hamster ?')).reply).toBe('Noisette.');
  });

  it('un texte lâché, et ce qui en a été dit, ne ressort pas non plus dans la même discussion (relecture)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'p'), fetchImpl: NO_MODEL });
    const say = () => Array.from({ length: 6 }, () => ({ say: 'Bien.' }));
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: Array.from({ length: 6 }, () => 'conversation'), scripts: { CONVERSATION: say(), TÊTE: say() } });
    await jarvis.say(`Voici le contrat.\n${'Le bail du local est reconduit chaque année au même prix. '.repeat(80)}`);
    await jarvis.say('dans le contrat ma caution est de neuf cents euros');
    await jarvis.say('oublie ce texte');
    expect((await jarvis.say('c’est quoi ma caution ?')).reply).not.toContain('neuf cents');
  });

  it('dit hier, redemandé dans une longue discussion, mal rangé par le tri : jamais raconté (essai en vrai, 23 h 29)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'q'), fetchImpl: NO_MODEL });
    const facts = ['le spectacle des petits c’est à la salle Colibri', 'le carrelage de la salle de bain vient de chez Mosaïka', 'mon oncle il collectionne les tire-bouchons', 'j’hésite entre le canapé gris et le canapé moutarde', 'mon garagiste s’appelle Trabuchon', 'les factures on les fait en bleu nuit', 'la haie on la coupe à un mètre vingt', 'je laisse la clé de ma maison sous le pot'];
    for (const [i, text] of facts.entries()) await knowledge.indexConversation(`conversation:${i}`, '', core.parseSettings({}), [{ at: START - 86_400_000, text: `user: ${text}\nassistant: Très bien.` }]);
    const cases = [
      ['c’est dans quelle salle le spectacle des petits ?', 'Colibri'], ['il vient d’où le carrelage de la salle de bain ?', 'Mosaïka'], ['mon oncle collectionne quoi déjà ?', 'tire-bouchons'], ['j’hésitais entre quels canapés ?', 'moutarde'],
      ['tu te souviens du nom de mon garagiste ?', 'Trabuchon'], ['on avait dit quoi pour la couleur des factures ?', 'bleu nuit'], ['on avait dit quelle hauteur pour la haie ?', 'un mètre vingt'], ['je laisse où la clé de ma maison ?', 'sous le pot'],
    ] as const;
    // Une seule discussion, posée deux fois : une question déjà abordée plus haut ne doit pas repartir au modèle.
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: Array.from({ length: 30 }, () => 'conversation'), scripts: { CONVERSATION: Array.from({ length: 30 }, () => ({ say: 'Des montres anciennes.' })) } });
    await jarvis.say('mon oncle, il aime quoi comme musique ?');
    const missed: string[] = [];
    for (let turn = 0; turn < 2; turn += 1) for (const [said, fact] of cases) {
      const out = await jarvis.say(said);
      if (!out.reply.includes(fact) || out.who.includes('CONVERSATION')) missed.push(`${said} → ${out.who.join()} ${out.reply}`);
    }
    expect(missed).toEqual([]);
  });

  it('en pleine discussion, avec d’autres mots, et la fiche quand aucune phrase ne répond (relecture)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'r'), fetchImpl: NO_MODEL });
    const settings = core.parseSettings({});
    const facts = ['notre anniversaire de mariage c’est le 12 juin', 'notre nounou habite à Bron', 'j’ai rangé mon passeport dans le coffre', 'mon frère habite à Lille', 'mon frère est allergique aux noix', 'mon fils a judo le mardi', 'ma belle-mère arrive jeudi', 'ma voiture fait un bruit bizarre au freinage'];
    for (const [i, text] of facts.entries()) await knowledge.indexConversation(`conversation:${i}`, '', settings, [{ at: START - 86_400_000, text: `user: ${text}` }]);
    await knowledge.remember('La marque de ma voiture est Skoda.', settings);
    const cases = [
      ['c’est quand notre anniversaire de mariage ?', '12 juin'], ['elle habite où notre nounou ?', 'Bron'], ['je l’ai foutu où mon passeport ?', 'coffre'], ['mon frère il vit où ?', 'Lille'], ['mon fils il a judo quel jour ?', 'mardi'],
      ['elle débarque quand ma belle-mère ?', 'jeudi'], ['c’est quoi la marque de ma voiture ?', 'Skoda'],
    ] as const;
    const missed: string[] = [];
    for (const [said, fact] of cases) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation', 'conversation', 'conversation'], scripts: { CONVERSATION: Array.from({ length: 4 }, () => ({ say: 'Il était une fois.' })) } });
      await jarvis.say('raconte-moi une histoire de pirates');
      const out = await jarvis.say(said);
      if (!out.reply.includes(fact) || /noix|freinage/.test(out.reply)) missed.push(`${said} → ${out.who.join()} ${out.reply}`);
    }
    expect(missed).toEqual([]);
  });

  it('un choix fait à l’instant passe devant l’hésitation d’avant (relecture)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 's'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: Array.from({ length: 4 }, () => 'conversation'), scripts: { CONVERSATION: Array.from({ length: 4 }, () => ({ say: 'D’accord.' })) } });
    await jarvis.say('j’hésite entre une perceuse Makita et une perceuse Bosch');
    await jarvis.say('bon je prends la première');
    const out = await jarvis.say('j’avais choisi quelle perceuse déjà ?');
    expect([out.who, out.reply]).toEqual([[], 'Tu m’as dit aujourd’hui : « j’hésite entre une perceuse Makita et une perceuse Bosch » puis « bon je prends la première ».']);
  });

  it('un problème posé avec ses chiffres va au modèle, jamais « je ne retrouve pas » (essai de tout ensemble du 31/12)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 't'), fetchImpl: NO_MODEL });
    for (const said of ['je pars à 8h et je roule 3h, j’arrive à quelle heure ?', 'je mesure 1m80, c’est quoi en pieds ?', 'mon pain ne lève pas, c’est quoi le problème ?']) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Voilà le compte.' }] } });
      expect((await jarvis.say(said)).reply).toBe('Voilà le compte.');
    }
  });

  it('un fait raconté puis une question sur lui reste un souvenir, cité ou « je ne retrouve pas » (contrôle du 31/12)', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'u'), fetchImpl: NO_MODEL });
    const facts = ['ma voisine voulait une échelle', 'le dessert chez ma tante c’était une charlotte', 'les papiers de la voiture sont dans la boîte bleue', 'j’ai mis les 2 clés de ma 208 dans le vide-poche', 'ma montre est dans la coupelle de l’entrée', 'le code de mon portail est 4821B', 'mon contrôle technique c’est le 14 janvier'];
    for (const [i, text] of facts.entries()) await knowledge.indexConversation(`conversation:${i}`, '', core.parseSettings({}), [{ at: START - 86_400_000, text: `user: ${text}\nassistant: Très bien.` }]);
    const cases = [
      ['ma voisine est passée ce matin, elle voulait quoi ?', 'échelle'], ['on a mangé chez ma tante, c’était quoi le dessert ?', 'charlotte'], ['j’ai rangé les papiers de la voiture, ils sont où ?', 'boîte bleue'],
      ['j’avais mis où les 2 clés de ma 208 ?', 'vide-poche'], ['tu te souviens de ma montre ?', 'coupelle'],
      ['le code de mon portail, c’est quoi ?', '4821B'], ['il me reste 2 jours, mon contrôle technique c’est quand ?', '14 janvier'], ['le nom de mon voisin, c’est quoi ?', 'Je ne retrouve pas ça'], ['j’ai acheté 2 billets à 35 euros, mon concert c’est quand ?', 'Je ne retrouve pas ça'],
      ['mon chat est malade, c’est quoi le nom de mon vétérinaire ?', 'Je ne retrouve pas ça'], ['ma fille est au CE2, sa maîtresse s’appelle comment ?', 'Je ne retrouve pas ça'],
    ] as const;
    const missed: string[] = [];
    for (const [said, fact] of cases) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Une invention.' }] } });
      const out = await jarvis.say(said);
      if (!out.reply.includes(fact)) missed.push(`${said} → ${out.who.join()} ${out.reply}`);
    }
    expect(missed).toEqual([]);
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
