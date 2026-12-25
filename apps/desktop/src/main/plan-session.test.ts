import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';

/**
 * Les demandes en plusieurs étapes (outils manquants, lot 5a) dans la vraie session : une étape à la
 * fois, vérifiée, et une fin honnête. Aucun vrai modèle, aucun vrai outil. Phrases inventées.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-plans-'));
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
const { PenseBeteService } = await import('./pensebete/service.js');

const SPEAKER = { place: { kind: 'enceinte' as const, name: 'Salon' }, source: 'voice' as const };
type Turn = Awaited<ReturnType<Awaited<ReturnType<typeof talk>>['say']>>;
const states = (turn: Turn): string[] => turn.of('plan').map((event) => event.plan.steps.map((step) => step.state[0]).join(''));

let folders = 0;
const daily = () => {
  const folder = join(userData, `essai-${(folders += 1)}`);
  return new PenseBeteService({ dir: join(folder, 'etat'), notesDir: () => join(folder, 'Notes'), timers: { set: () => null, clear: () => undefined } });
};

describe('une étape à la fois', () => {
  it('« Ouvre Word et monte le volume à 70 » : deux ordres, cochés, une seule réponse', async () => {
    const jarvis = await talk(core, ChatSession);
    const turn = await jarvis.say('Ouvre Word et monte le son du PC à 70');
    expect(turn.calls).toEqual([
      { name: 'open_application', arguments: { name: 'Word' } },
      { name: 'pc_volume', arguments: { action: 'regler', valeur: 70 } },
    ]);
    expect(turn.who).toEqual([]);
    expect(states(turn)).toEqual(['ca', 'fc', 'ff']);
    // Une phrase au début, une réponse à la fin : les étapes ne se racontent pas.
    expect(turn.of('started')).toHaveLength(1);
    expect(turn.of('started')[0]!.message.content).toBe('Ouvre Word et monte le son du PC à 70');
    expect(turn.of('waiting')[0]).toMatchObject({ message: 'D’accord, je fais ça en deux étapes.' });
    expect(turn.of('waiting')[0]!.say).toBeUndefined();
    expect(turn.of('delta')).toHaveLength(1);
    expect(turn.of('done')).toHaveLength(1);
    expect(turn.reply).toContain('Word');
    expect(turn.reply.split('\n')).toHaveLength(2);
    // Tout est gardé ; l'écran ne montre que la demande et la fin.
    const saved = await jarvis.saved();
    expect(core.shownMessages(saved.messages).map((message) => message.role)).toEqual(['user', 'assistant']);
    expect(saved.messages.filter((message) => message.step)).toHaveLength(8);
    expect(saved.messages[0]!.plan).toMatchObject({ state: 'fini', steps: [{ state: 'fait' }, { state: 'fait' }] });
    expect(saved.messages.some((message) => message.pending)).toBe(false);
  });

  it('à l’enceinte : une phrase dite au début, « C’est fait. » à la fin', async () => {
    const jarvis = await talk(core, ChatSession);
    const turn = await jarvis.say('Ouvre Word et monte le son du PC à 70', SPEAKER);
    expect(turn.of('waiting')[0]!.say).toBe('D’accord, je fais ça en deux étapes.');
    expect(turn.of('delta')).toEqual([{ type: 'delta', text: 'C’est fait.', whole: true }]);
    expect(turn.of('tool_result').every((event) => event.step)).toBe(true);
  });

  it('une équipe joue une étape : elle sait qu’elle n’en fait qu’une, et ne voit pas le plan', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['pc'], scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'close_application', arguments: { name: 'Chrome' } } }, { say: 'Chrome est fermé.' }] } });
    const turn = await jarvis.say('ouvre Word et occupe-toi de fermer la fenêtre du navigateur');
    // Pas deux ordres sûrs : la phrase suit le chemin habituel, en une seule demande.
    expect(turn.of('plan')).toHaveLength(0);
    // Le modèle dit « Très bien. » sans avoir cherché : rien ne s'ouvre au hasard.
    const lazy = await jarvis.say('cherche le fichier budget puis ouvre-le');
    expect(lazy.of('plan').at(-1)!.plan.steps.map((step) => step.state)).toEqual(['rate', 'attente']);
    expect(lazy.reply).toContain('Pas fait : « ouvre-le ».');
  });

  it('« envoie-le » : l’étape reprend le seul fichier trouvé, dans l’équipe Fichiers', async () => {
    const jarvis = await talk(core, ChatSession, {
      scripts: { FICHIERS: [{ call: { name: 'fichiers_trouver', arguments: { query: 'budget' } } }, { say: 'Trouvé : budget-2026.xlsx.' }, { call: { name: 'copy_file', arguments: { source: 'C:\\Users\\utilisateur\\Documents\\budget-2026.xlsx', destination: 'C:\\Users\\utilisateur\\Desktop\\budget-2026.xlsx' } } }, { say: 'Copié sur le bureau.' }] },
    });
    const turn = await jarvis.say('cherche le fichier budget et copie-le sur le bureau');
    expect(turn.of('plan').at(-1)!.plan.steps.map((step) => step.state)).toEqual(['fait', 'fait']);
    const files = turn.requests.filter((request) => request.who === 'FICHIERS');
    expect(files.length).toBeGreaterThan(0);
    const asked = files.at(-1)!;
    expect(asked.system).toContain('ÉTAPE 2 SUR 2');
    expect(JSON.stringify(asked.messages)).toContain('budget-2026.xlsx');
    expect(JSON.stringify(asked.messages)).not.toContain('cherche le fichier budget et copie-le');
  });
});

describe('une étape qui ne va pas au bout', () => {
  it('un raté arrête la suite et dit ce qui manque', async () => {
    const jarvis = await talk(core, ChatSession, { pannes: ['son-du-pc-muet'] });
    const turn = await jarvis.say('monte le son du PC à 70 puis ouvre Word');
    expect(turn.calls.map((call) => call.name)).not.toContain('open_application');
    expect(states(turn).at(-1)).toBe('ra');
    expect(turn.reply).toMatch(/^Je me suis arrêté à l’étape 1 sur 2/u);
    expect(turn.reply).toContain('Pas fait : « ouvre Word ».');
    expect(turn.reply).not.toMatch(/c’est fait/iu);
    expect((await jarvis.saved()).messages[0]!.plan!.state).toBe('arrete');
  });

  it('une carte refusée arrête tout ; à l’enceinte, la phrase dit où donner son accord', async () => {
    const jarvis = await talk(core, ChatSession, { confirm: ['close_application'] });
    jarvis.refuse();
    const turn = await jarvis.say('ferme Chrome puis ouvre Word');
    expect(turn.cards).toHaveLength(1);
    expect(turn.cards[0]!.step).toBe(true);
    expect(turn.calls).toEqual([]);
    expect(turn.reply).toContain('tu as refusé');
    expect(turn.reply).toContain('Pas fait : « ouvre Word ».');
    const speaker = await jarvis.say('ferme Chrome puis ouvre Word', SPEAKER);
    expect(speaker.reply).toContain('il me faut ton accord. Demande-le-moi sur le PC ou le téléphone.');
  });

  it('« stop » au milieu : plus rien ne part, et la réponse le dit', async () => {
    const jarvis = await talk(core, ChatSession);
    let turn: Turn | null = null;
    const original = jarvis.session.cancel.bind(jarvis.session);
    const tools = vi.spyOn(jarvis.calls, 'push').mockImplementation((...items) => {
      original();
      return Array.prototype.push.apply(jarvis.calls, items);
    });
    turn = await jarvis.say('ouvre Word puis ouvre Excel');
    tools.mockRestore();
    expect(jarvis.calls.map((call) => call.arguments.name)).toEqual(['Word']);
    expect(turn.of('plan').at(-1)!.plan.state).toBe('arrete');
    expect(turn.reply).not.toMatch(/^C’est fait/u);
    expect(turn.reply).toContain('« ouvre Excel »');
    // La phrase d'après repart normalement.
    expect((await jarvis.say('ouvre Paint')).calls).toHaveLength(1);
  });
});

describe('une question pendant une étape', () => {
  it('met le plan en pause ; la réponse finit cette étape, puis la suite', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() } });
    const first = await jarvis.say('mets un minuteur puis ouvre Word');
    expect(first.of('plan').at(-1)!.plan).toMatchObject({ state: 'pause', steps: [{ state: 'question' }, { state: 'attente' }] });
    expect(first.reply).toMatch(/\?$/u);
    expect(first.calls).toEqual([]);
    const second = await jarvis.say('dix minutes');
    expect(second.of('started')[0]!.message).toMatchObject({ content: 'dix minutes', step: { answer: true } });
    expect(second.of('plan')[0]!.messageId).toBe(first.of('started')[0]!.message.id);
    expect(second.calls).toEqual([{ name: 'open_application', arguments: { name: 'Word' } }]);
    expect(second.of('plan').at(-1)!.plan.state).toBe('fini');
    // À l'écran : la demande, la question, la réponse, la fin.
    expect(core.shownMessages((await jarvis.saved()).messages).map((message) => message.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  });

  it('un ordre n’est pas la réponse à « Combien de temps ? » : il est fait, le plan s’arrête', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() } });
    await jarvis.say('mets un minuteur puis ouvre Word', SPEAKER);
    const turn = await jarvis.say('ouvre Paint', SPEAKER);
    expect(turn.calls).toEqual([{ name: 'open_application', arguments: { name: 'Paint' } }]);
    expect((await jarvis.saved()).messages[0]!.plan!.state).toBe('arrete');
  });

  it('« laisse tomber » : le reste n’est pas fait, et c’est dit', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() } });
    await jarvis.say('mets un minuteur puis ouvre Word');
    const turn = await jarvis.say('laisse tomber');
    expect(turn.calls).toEqual([]);
    expect(turn.reply).toBe('D’accord, je m’arrête là. Pas fait : « mets un minuteur », « ouvre Word ».');
    expect((await jarvis.saved()).messages[0]!.plan!.state).toBe('arrete');
    // La question est oubliée : « dix minutes » n'y répond plus.
    expect((await jarvis.say('ouvre Paint')).calls).toHaveLength(1);
  });

  it('une autre demande : elle est faite, et les cases disent que le plan s’est arrêté', async () => {
    const jarvis = await talk(core, ChatSession, { confirm: [], brain: ['pc'], scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'demander_precision', arguments: { question: 'Quel programme ?', choix: ['Word', 'Excel'] } } }] } });
    const first = await jarvis.say('ouvre le programme de comptabilité puis monte le son du PC à 70');
    expect(first.of('plan').at(-1)!.plan.state).toBe('pause');
    const turn = await jarvis.say('ouvre Paint');
    expect(turn.calls).toEqual([{ name: 'open_application', arguments: { name: 'Paint' } }]);
    expect(turn.of('plan')).toHaveLength(0);
    expect((await jarvis.saved()).messages[0]!.plan!.state).toBe('arrete');
  });
});

describe('plus de quatre étapes, le doute, et ce qui n’est pas un plan', () => {
  const five = 'ouvre Word, ouvre Excel, ouvre Paint, ouvre Firefox et monte le son du PC à 70';

  it('cinq gestes : Jarvis propose les quatre premiers, puis la suite', async () => {
    const jarvis = await talk(core, ChatSession);
    const first = await jarvis.say(five);
    expect(first.calls).toEqual([]);
    expect(first.reply).toMatch(/^Ça fait 5 choses, j’en fais quatre à la fois\./u);
    const second = await jarvis.say('oui');
    expect(second.calls).toHaveLength(4);
    expect(second.reply).toMatch(/Je continue \?$/u);
    const third = await jarvis.say('oui vas-y');
    expect(third.calls).toEqual([{ name: 'pc_volume', arguments: { action: 'regler', valeur: 70 } }]);
    expect((await jarvis.saved()).messages[0]!.plan!.state).toBe('fini');
  });

  it('dans le doute, le cerveau écrit le plan ; illisible, la demande suit le chemin habituel', async () => {
    const text = 'dis à la cuisine que le repas est prêt et baisse le son du PC';
    const good = await talk(core, ChatSession, { scripts: { plan: [{ say: 'dis à la cuisine que le repas est prêt\nbaisse le son du PC' }] }, brain: ['pc'] });
    const turn = await good.say(text);
    expect(turn.who[0]).toBe('plan');
    expect(turn.of('plan')[0]!.plan.steps).toHaveLength(2);
    const bad = await talk(core, ChatSession, { scripts: { plan: [{ say: 'Bien sûr, je découpe ta demande.' }] }, brain: ['pc'] });
    expect((await bad.say(text)).of('plan')).toHaveLength(0);
  });

  it('« Simon et Garfunkel », « du pain et du lait », une photo jointe, sans chef d’orchestre : comme avant', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() } });
    for (const text of ['mets Simon et Garfunkel', 'ajoute du pain et du lait à la liste de courses', 'ouvre le dossier Devis et factures']) {
      const turn = await jarvis.say(text);
      expect(turn.of('plan')).toHaveLength(0);
      expect(turn.who).not.toContain('plan');
    }
    const plain = await talk(core, ChatSession, { orchestra: false });
    expect((await plain.say('Ouvre Word et monte le son du PC à 70')).of('plan')).toHaveLength(0);
  });

  it('la discussion ne perd rien quand son enregistrement échoue une fois', async () => {
    const store = new core.InMemoryConversationStore();
    const jarvis = await talk(core, ChatSession, { store });
    await jarvis.say('ouvre Paint');
    const update = vi.spyOn(store, 'update').mockRejectedValueOnce(new Error('disque plein'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const turn = await jarvis.say('ouvre Word puis ouvre Excel');
    update.mockRestore();
    log.mockRestore();
    // La demande suit alors le chemin habituel : elle n'est jamais jetée.
    expect(turn.of('started')[0]!.message.content).toBe('ouvre Word puis ouvre Excel');
    expect((await jarvis.saved()).messages.filter((message) => message.role === 'user').map((message) => message.content)).toEqual(['ouvre Paint', 'ouvre Word puis ouvre Excel']);
  });
});

describe('après un plan', () => {
  it('« non, Excel » refait la dernière étape, pas la phrase entière', async () => {
    const jarvis = await talk(core, ChatSession);
    await jarvis.say('monte le son du PC à 70 et ouvre Word');
    const turn = await jarvis.say('non, Excel');
    expect(turn.calls).toEqual([{ name: 'open_application', arguments: { name: 'Excel' } }]);
  });

  it('un contenu privé lu pendant une étape reste privé dans la réponse finale', async () => {
    const jarvis = await talk(core, ChatSession);
    const turn = await jarvis.say('lis-moi le presse-papiers et ouvre Word', { place: { kind: 'fenetre' } });
    expect(turn.calls[0]).toMatchObject({ name: 'presse_papiers_lire' });
    const last = turn.of('done')[0]!.messages.at(-1)!;
    expect(last).toMatchObject({ planTalk: expect.any(String), private: true });
  });

  it('la musique et le volume : la phrase de l’exemple', async () => {
    const jarvis = await talk(core, ChatSession);
    const turn = await jarvis.say('mets du jazz et monte le volume à 70', SPEAKER);
    expect(turn.calls.map((call) => call.name)).toEqual(['spotify_play', 'spotify_set_volume']);
    expect(turn.reply).toBe('C’est fait.');
  });
});
