import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';

/**
 * Suites et corrections (outils manquants, lot 5a) dans la vraie session : « non, Excel » refait
 * l'action d'avant avec la modification. Aucun vrai modèle, aucun vrai outil. Phrases inventées.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-suites-'));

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
const { PenseBeteService } = await import('./pensebete/service.js');

const START = new Date(2026, 11, 28, 14, 0, 0).getTime();
beforeAll(() => vi.useFakeTimers({ toFake: ['Date'], now: START }));
afterAll(() => {
  vi.useRealTimers();
  rmSync(userData, { recursive: true, force: true });
});

let folders = 0;
const daily = (clock = { now: START }) => {
  const folder = join(userData, `essai-${(folders += 1)}`);
  let ids = 0;
  return new PenseBeteService({ dir: join(folder, 'etat'), notesDir: () => join(folder, 'Notes'), now: () => clock.now, makeId: () => `id${(ids += 1)}`, timers: { set: () => null, clear: () => undefined } });
};

describe('une suite repart de l’action d’avant', () => {
  it('« Ouvre Word », puis « non, Excel » : Excel s’ouvre, sans modèle ; la phrase affichée reste la sienne', async () => {
    const jarvis = await talk(core, ChatSession);
    await jarvis.say('Ouvre Word');
    const turn = await jarvis.say('non, Excel');
    expect(turn.calls).toEqual([{ name: 'open_application', arguments: { name: 'Excel' } }]);
    expect(turn.who).toEqual([]);
    expect(turn.of('started')[0]!.message.content).toBe('non, Excel');
    const users = (await jarvis.saved()).messages.filter((message) => message.role === 'user');
    expect(users.map((message) => [message.content, message.asked])).toEqual([['Ouvre Word', undefined], ['non, Excel', 'Ouvre Excel']]);
  });

  it('le son : « monte le son du PC », « encore », « non, 40 »', async () => {
    const jarvis = await talk(core, ChatSession);
    await jarvis.say('monte le son du PC');
    expect((await jarvis.say('encore')).calls).toEqual([{ name: 'pc_volume', arguments: { action: 'monter' } }]);
    expect((await jarvis.say('un peu moins')).calls).toEqual([{ name: 'pc_volume', arguments: { action: 'baisser' } }]);
    expect((await jarvis.say('non, 40')).calls).toEqual([{ name: 'pc_volume', arguments: { action: 'regler', valeur: 40 } }]);
  });

  it('« et à Lyon ? » après la météo de Lille : le relevé est lu pour Lyon', async () => {
    const jarvis = await talk(core, ChatSession, { scripts: { INTERNET: [{ say: 'À Lille, il fait 9 degrés.' }, { say: 'À Lyon, il fait 9 degrés.' }] } });
    await jarvis.say('quel temps fait-il à Lille demain ?');
    const turn = await jarvis.say('non, à Lyon');
    expect(turn.calls[0]).toMatchObject({ name: 'meteo_lire', arguments: { ville: 'Lyon' } });
  });

  it('« non, le toit je le veux jaune » : la dernière image est refaite avec ce changement, sans modèle', async () => {
    const jarvis = await talk(core, ChatSession);
    const conversation = core.newConversation([
      core.createMessage('user', 'Dessine une maison en bois', { direct: 'image', directPrompt: 'une maison en bois' }),
      core.createMessage('assistant', 'Image générée.', { direct: 'image' }),
    ]);
    await jarvis.store.save(conversation);
    jarvis.use(conversation.id);
    const turn = await jarvis.say('non, le toit je le veux jaune');
    expect(turn.calls).toEqual([{ name: 'image_refaire', arguments: { changement: 'le toit en jaune' } }]);
    expect(turn.who).toEqual([]);
  });

  it('l’action à carte la remontre : rien n’est refait d’office', async () => {
    const jarvis = await talk(core, ChatSession, { confirm: ['telephone_envoyer'], brain: ['fichiers'], scripts: { FICHIERS: [{ call: { name: 'telephone_envoyer', arguments: { chemin: 'devis.pdf' } } }, { say: '' }, { call: { name: 'telephone_envoyer', arguments: { chemin: 'facture.pdf' } } }, { say: '' }] } });
    expect((await jarvis.say('envoie devis.pdf sur mon téléphone')).cards).toHaveLength(1);
    jarvis.refuse();
    const turn = await jarvis.say('non, facture.pdf');
    expect(turn.cards).toHaveLength(1);
    expect(turn.calls).toEqual([]);
  });

  it('« non, dans Documents » : la demande complète et l’appel d’avant vont à la même équipe', async () => {
    const jarvis = await talk(core, ChatSession, {
      brain: ['fichiers'],
      scripts: {
        FICHIERS: [
          { call: { name: 'fichier_ecrire', arguments: { chemin: 'Bureau/courses.txt', texte: 'pain, lait' } } },
          { say: 'C’est écrit.' },
          { call: { name: 'fichier_ecrire', arguments: { chemin: 'Documents/courses.txt', texte: 'pain, lait' } } },
          { say: 'C’est écrit dans Documents.' },
        ],
      },
    });
    await jarvis.say('écris un fichier courses.txt sur le bureau avec pain, lait');
    const turn = await jarvis.say('non, dans Documents');
    expect(turn.who).not.toContain('tri');
    expect(turn.requests[0]!.messages.at(-1)!.content).toContain('(précision : dans Documents)');
    expect(turn.requests[0]!.system).toContain('SUITE DE LA DEMANDE D’AVANT');
    expect(turn.requests[0]!.system).toContain('Bureau/courses.txt');
    expect(turn.calls).toEqual([{ name: 'fichier_ecrire', arguments: { chemin: 'Documents/courses.txt', texte: 'pain, lait' } }]);
  });

  it('dans le doute, le cerveau peut répondre « suite » : la demande d’avant repart, complétée', async () => {
    const jarvis = await talk(core, ChatSession, {
      brain: ['suite'],
      scripts: { FICHIERS: [{ call: { name: 'fichiers_trouver', arguments: { nom: 'devis' } } }, { say: 'Je l’ai trouvé.' }, { say: 'Le voici.' }] },
    });
    await jarvis.say('retrouve le devis du garage');
    const turn = await jarvis.say('l’autre, du même artisan');
    expect(turn.who[0]).toBe('tri');
    expect(turn.requests[0]!.system).toContain('réponds : suite');
    expect(turn.routes[0]).toEqual(['fichiers', 'cerveau']);
    expect(turn.requests[1]!.messages.at(-1)!.content).toBe('retrouve le devis du garage (précision : l’autre, du même artisan)');
  });

  it('« celui de l’année dernière » n’a plus besoin du cerveau (lot 5b)', async () => {
    const jarvis = await talk(core, ChatSession, {
      scripts: { FICHIERS: [{ call: { name: 'fichiers_trouver', arguments: { nom: 'devis garage' } } }, { say: 'Je l’ai trouvé.' }, { say: 'Le voici.' }] },
    });
    await jarvis.say('retrouve le devis du garage');
    const turn = await jarvis.say('celui de l’année dernière');
    expect(turn.who[0]).toBe('FICHIERS');
    expect(turn.requests[0]!.messages.at(-1)!.content).toBe('retrouve le devis du garage de l’année dernière');
  });

  it('après une simple réponse, la consigne du cerveau est celle d’avant', async () => {
    const jarvis = await talk(core, ChatSession);
    await jarvis.say('raconte-moi une blague');
    const turn = await jarvis.say('une plus longue cette fois');
    expect(turn.requests[0]!.system).not.toContain('réponds : suite');
  });
});

describe('minuteurs, rappels et listes', () => {
  it('« non, 20 minutes » modifie le minuteur, sans en créer un second', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    await jarvis.say('mets un minuteur de 10 minutes');
    const turn = await jarvis.say('non, 20 minutes');
    expect(turn.reply).toBe("C'est corrigé : le minuteur sonnera dans 20 minutes, à 14 h 20.");
    const { reminders } = await service.snapshot();
    expect(reminders.map((reminder) => [reminder.kind, reminder.dueAt - START])).toEqual([['minuteur', 1_200_000]]);
    // Et une suite de suite.
    await jarvis.say('non, 30 minutes');
    expect((await service.snapshot()).reminders.map((reminder) => reminder.dueAt - START)).toEqual([1_800_000]);
  });

  it('le dernier rappel posé, pas le prochain à sonner', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    await jarvis.say('rappelle-moi de sortir le chien à 15 h');
    await jarvis.say('rappelle-moi d’appeler le garage demain à 8 h');
    await jarvis.say('non, 9 h');
    const { reminders } = await service.snapshot();
    expect(reminders.map((reminder) => new Date(reminder.dueAt).toString().slice(8, 21)).sort()).toEqual(['28 2026 15:00', '29 2026 09:00']);
  });

  it('« et du lait » va dans la même liste', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    await jarvis.say('ajoute du pain à ma liste');
    await jarvis.say('et du lait');
    expect((await service.snapshot()).lists[0]!.open.map((task) => task.text)).toEqual(['du pain', 'du lait'].map((text) => expect.stringContaining(text.slice(3))));
  });
});

describe('refait avec les paramètres connus, sans modèle (lot 5b)', () => {
  it('« Crée un dossier Vacances sur le bureau », « non, plutôt Voyage » : une carte à chaque fois, l’ancien reste et c’est dit', async () => {
    const jarvis = await talk(core, ChatSession, { confirm: ['create_folder'] });
    const first = await jarvis.say('Crée un dossier Vacances sur le bureau');
    expect([first.who, first.cards.length]).toEqual([[], 1]);
    expect(first.reply).toBe('Le dossier « Vacances » est créé sur le bureau.');
    const turn = await jarvis.say('non, plutôt Voyage');
    expect([turn.who, turn.cards.length]).toEqual([[], 1]);
    expect(turn.calls).toEqual([{ name: 'create_folder', arguments: { name: 'Voyage', location: 'desktop' } }]);
    expect(turn.reply).toBe('Le dossier « Voyage » est créé sur le bureau. Le premier, « Vacances », reste sur le bureau.');
    jarvis.refuse();
    const refused = await jarvis.say('non, dans Documents');
    expect(refused.calls).toEqual([]);
    expect(refused.reply).not.toMatch(/est créé/u);
  });

  it('« Écris un fichier… », « non, dans Documents » : le même texte, sans rien remplacer d’office', async () => {
    const jarvis = await talk(core, ChatSession, {
      scripts: { FICHIERS: [{ call: { name: 'fichier_ecrire', arguments: { nom: 'courses.txt', contenu: 'pain\nlait', dossier: 'Bureau' } } }, { say: 'C’est écrit.' }] },
    });
    await jarvis.say('Écris un fichier courses.txt sur le bureau avec pain et lait');
    const turn = await jarvis.say('non, dans Documents');
    expect(turn.who).toEqual([]);
    expect(turn.calls[0]).toMatchObject({ name: 'fichier_ecrire', arguments: { nom: 'courses.txt', contenu: 'pain\nlait', dossier: 'Documents' } });
    expect(turn.reply).toContain('Le premier fichier reste où il était.');
  });

  it('un autre nom, une autre enceinte : sans modèle, la carte à chaque renommage (lot 5b bis)', async () => {
    const jarvis = await talk(core, ChatSession, { confirm: ['fichier_renommer'] });
    const first = await jarvis.say('Renomme plan.txt en cuisine.txt');
    expect([first.who, first.cards.length, first.reply]).toEqual([[], 1, 'Renommé : « plan.txt » s’appelle maintenant « cuisine.txt » (Documents).']);
    const turn = await jarvis.say('non, en salle-de-bain.txt');
    expect([turn.who, turn.cards.length]).toEqual([[], 1]);
    expect(turn.calls).toEqual([{ name: 'fichier_renommer', arguments: { chemin: 'cuisine.txt', nouveau_nom: 'salle-de-bain.txt' } }]);

    await jarvis.say('Annonce au lit sur l’enceinte du salon');
    const other = await jarvis.say('non, dans la chambre');
    expect([other.who, other.calls]).toEqual([[], [{ name: 'annonce_vocale', arguments: { message: 'Au lit', enceinte: 'chambre' } }]]);
    expect(other.reply).toContain('La première (salon) était déjà partie.');
  });

  it('un fichier envoyé au téléphone : l’autre fichier remontre sa carte, et un refus ne l’envoie pas (lot 5b bis)', async () => {
    const jarvis = await talk(core, ChatSession, {
      confirm: ['telephone_envoyer'],
      scripts: { FICHIERS: [{ call: { name: 'telephone_envoyer', arguments: { chemin: 'bail.pdf' } } }, { say: 'Le bail est parti.' }] },
    });
    expect((await jarvis.say('Envoie bail.pdf sur mon téléphone')).cards).toHaveLength(1);
    jarvis.refuse();
    const turn = await jarvis.say('non, quittance.pdf');
    expect([turn.who, turn.cards.length, turn.calls]).toEqual([[], 1, []]);
    expect(turn.reply).toBe('D’accord, je n’ai rien fait.');
    jarvis.accept();
    expect((await jarvis.say('et assurance.pdf')).calls).toEqual([{ name: 'telephone_envoyer', arguments: { chemin: 'assurance.pdf' } }]);
  });

  it('« et celui de Karim ? » : la fiche de l’autre contact est lue (lot 5b bis)', async () => {
    const jarvis = await talk(core, ChatSession, { scripts: { GOOGLE: [{ say: 'Voilà.' }, { say: 'Voilà.' }] } });
    await jarvis.say('C’est quoi le numéro de Paul ?');
    const turn = await jarvis.say('et celui de Karim ?');
    expect(turn.calls[0]).toMatchObject({ name: 'contact_trouver', arguments: { nom: 'karim' } });
  });

  it('« Mets du jazz », « un peu moins fort », « encore » : le volume, et le jazz ne repart pas', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['musique'], scripts: { MUSIQUE: [{ call: { name: 'spotify_set_volume', arguments: { percent: 40 } } }, { say: 'Volume à 40.' }] } });
    await jarvis.say('Mets du jazz');
    await jarvis.say('un peu moins fort');
    const turn = await jarvis.say('encore');
    expect(turn.calls).toEqual([{ name: 'spotify_set_volume', arguments: { percent: 30 } }]);
    expect((await jarvis.say('encore')).calls).toEqual([{ name: 'spotify_set_volume', arguments: { percent: 20 } }]);
  });
});

describe('ce qui a été dit dans la discussion', () => {
  it('« Camille passe quel jour déjà ? » : la phrase est redonnée mot pour mot à la Conversation, sans mémoire ni tri', async () => {
    const jarvis = await talk(core, ChatSession, { scripts: { CONVERSATION: [{ say: 'Noté.' }, { say: 'Jeudi à 9 h.' }] } });
    await jarvis.say('Camille passe jeudi à 9 h pour regarder la chaudière');
    const turn = await jarvis.say('Camille passe quel jour déjà ?');
    expect(turn.who).toEqual(['CONVERSATION']);
    expect(turn.requests[0]!.system).toContain('DÉJÀ DIT DANS CETTE DISCUSSION');
    expect(turn.requests[0]!.system).toContain('« Camille passe jeudi à 9 h pour regarder la chaudière »');
    expect(turn.calls).toEqual([]);
  });
});

describe('« laisse tomber » et ce qui ne s’invente pas (lot 5b bis)', () => {
  it('« Quitte Excel », puis « bon, laisse tomber » : une phrase courte, ni modèle ni outil', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'D’accord, je le relance.' }] } });
    await jarvis.say('Quitte Excel');
    const turn = await jarvis.say('bon, laisse tomber');
    expect([turn.who, turn.calls, turn.reply]).toEqual([[], [], core.LET_GO_DONE_REPLY]);
    // Rien à laisser tomber : la phrase suit son chemin.
    jarvis.use(null);
    expect((await jarvis.say('laisse tomber')).who).toEqual(['tri', 'CONVERSATION']);
  });

  it('un rappel et un minuteur restent, une liste aussi : seule la discussion s’arrête', async () => {
    const pensebete = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete } });
    await jarvis.say('mets un minuteur de dix minutes');
    const turn = await jarvis.say('non c’est bon');
    expect([turn.who, turn.reply]).toEqual([[], core.LET_GO_DONE_REPLY]);
    expect((await pensebete.context()).ringing).toBeFalsy();
  });

  const COORDS = 'Voici ses coordonnées :\nPortable : 06 39 98 45 67\nMail : lina@exemple.org';
  it('un numéro inventé ne part jamais : relance, puis la vérité ; rien ne reste dans la discussion', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['memoire'], scripts: { MÉMOIRE: [{ say: COORDS }, { say: COORDS }] } });
    const turn = await jarvis.say('tu te rappelles comment joindre Lina ?');
    expect(turn.who).toEqual(['tri', 'MÉMOIRE', 'MÉMOIRE']);
    expect(turn.reply).toBe(core.unseenReply('mail'));
    expect(JSON.stringify((await jarvis.saved()).messages)).not.toMatch(/06 39|lina@/u);
  });

  it('le même numéro, donné plus tôt par lui, passe', async () => {
    const said = 'Le portable de Lina est le 06 39 98 45 67.';
    const jarvis = await talk(core, ChatSession, { brain: ['conversation', 'memoire'], scripts: { CONVERSATION: [{ say: 'D’accord.' }], MÉMOIRE: [{ say: said }] } });
    await jarvis.say('Lina a un nouveau portable, le 06 39 98 45 67');
    expect((await jarvis.say('tu te rappelles comment joindre Lina ?')).reply).toBe(said);
  });
});

describe('jamais à tort', () => {
  it('« arrête ça » pendant qu’un minuteur sonne : la sonnerie s’arrête, pas la musique ; sans sonnerie, la musique (tâche 04h)', async () => {
    const clock = { now: START };
    const pensebete = daily(clock);
    const jarvis = await talk(core, ChatSession, { deps: { pensebete }, brain: ['musique'], scripts: { MUSIQUE: [{ call: { name: 'spotify_set_volume', arguments: { percent: 40 } } }, { say: 'Volume à 40.' }] } });
    await jarvis.say('minuteur 5 minutes');
    await jarvis.say('règle le volume de la musique à 40');
    clock.now += 5 * 60_000 + 1_000;
    await pensebete.tick();
    expect(await pensebete.isRinging()).toBe(true);
    expect((await jarvis.say('arrête ça')).calls.map((call) => call.name)).not.toContain('spotify_pause');
    expect(await pensebete.isRinging()).toBe(false);
    jarvis.use(null);
    await jarvis.say('règle le volume de la musique à 40');
    expect((await jarvis.say('arrête ça')).calls.map((call) => call.name)).toEqual(['spotify_pause']);
  });

  it('« non » seul, une question, un ordre neuf : le chemin d’avant', async () => {
    const jarvis = await talk(core, ChatSession);
    await jarvis.say('Ouvre Word');
    for (const text of ['non', 'pourquoi ?', 'quelle heure est-il ?']) expect((await jarvis.say(text)).calls, text).toEqual([]);
    const again = await jarvis.say('Ouvre Excel');
    expect(again.calls).toEqual([{ name: 'open_application', arguments: { name: 'Excel' } }]);
    expect((await jarvis.saved()).messages.filter((message) => message.asked)).toEqual([]);
  });

  it('sans chef d’orchestre, aucune phrase n’est récrite', async () => {
    const jarvis = await talk(core, ChatSession, { orchestra: false, scripts: { chat: [{ call: { name: 'open_application', arguments: { name: 'Word' } } }, { say: 'Voilà.' }] } });
    await jarvis.say('Ouvre Word');
    const turn = await jarvis.say('non, Excel');
    expect(turn.requests[0]!.messages.at(-1)!.content).toBe('non, Excel');
  });
});
