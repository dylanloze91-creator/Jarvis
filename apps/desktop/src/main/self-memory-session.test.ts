import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as Core from '@jarvis/core';
import type { LearningRecord, LLMProvider } from '@jarvis/core';
import { talk, type TalkOptions } from './conversation.testkit.js';
import type * as SelfMemoryModule from './discussion/selfMemory.js';
import type * as KnowledgeModule from './knowledge.js';
import type * as SessionModule from './session.js';

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() }, shell: { openPath: async () => '' } }));

/**
 * Jarvis retient tout seul (outils manquants, lots 5b et 5b bis) : une vraie session, le vrai rangement
 * (`knowledge-index.json`) dans un dossier d'essai, un faux modèle. Les phrases sont inventées.
 */
let core: typeof Core;
let Session: typeof SessionModule.ChatSession;
let SelfMemory: typeof SelfMemoryModule.SelfMemory;
let KnowledgeStore: typeof KnowledgeModule.KnowledgeStore;
beforeAll(async () => {
  core = await import('@jarvis/core');
  ({ ChatSession: Session } = await import('./session.js'));
  ({ SelfMemory } = await import('./discussion/selfMemory.js'));
  ({ KnowledgeStore } = await import('./knowledge.js'));
});

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const HOUSE = { kind: 'enceinte', name: 'Salon' } as const;

async function setup(answers: string[], options: TalkOptions = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'jarvis-retenir-'));
  cleanups.push(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  // Pas de recherche par le sens dans les essais : Ollama n'est jamais joint.
  const knowledge = new KnowledgeStore({ getUserDataPath: () => dir, fetchImpl: async () => new Response('', { status: 503 }) });
  const store = new core.InMemoryConversationStore();
  const asked: string[] = [];
  const signs: string[] = [];
  const state = { on: true, loaded: true, hold: null as Promise<void> | null };
  const provider = {
    async *streamChat(request: Parameters<LLMProvider['streamChat']>[0]) {
      asked.push(request.messages[0]!.content);
      if (state.hold) await state.hold;
      yield { type: 'text' as const, delta: answers.shift() ?? 'aucun' };
    },
  } as unknown as LLMProvider;
  const selfMemory = new SelfMemory({
    store,
    knowledge,
    on: () => state.on,
    model: () => ({ provider, loaded: async () => state.loaded }),
    busy: () => false,
    delayMs: 5,
    onRetained: (records) => void signs.push(...records.map((item) => item.content)),
  });
  const made = await talk(core, Session, { store, ...options, deps: { knowledge, selfMemory, ...options.deps } });
  const facts = async (): Promise<string[]> => (await knowledge.listLearning()).filter((item) => item.retained).map((item) => `${item.status} ${item.content}`);
  /** Le passage d'arrière-plan est fini : la discussion est marquée relue. */
  const settled = async (): Promise<void> => {
    await vi.waitFor(async () => {
      const saved = await made.saved();
      expect(saved.remembered?.upTo).toBe(saved.messages.at(-1)!.id);
    });
  };
  return { ...made, knowledge, selfMemory, asked, signs, state, facts, settled };
}

const fact = (id: string, content: string, extra: Partial<LearningRecord> = {}): LearningRecord => ({
  id,
  type: 'fact',
  content,
  origin: 'user',
  createdAt: Date.now(),
  lastCheckedAt: Date.now(),
  confidence: 0.75,
  confidenceReason: '',
  status: 'validated',
  sources: [{ label: 'utilisateur', fetchedAt: Date.now() }],
  links: [],
  retained: { subject: content.split(' : ')[0]!, value: content.split(' : ')[1]!, said: 'phrase d’origine' },
  ...extra,
});

/** Dit quelque chose qu'aucune règle ne lit : le cerveau dira si c'est durable. */
const HOBBY = 'Ma femme collectionne les timbres';
const KEPT = 'Femme : collectionne les timbres';

/** PC chargé par la suite complète : ranger une phrase a pris plus d'une seconde (31/12). */
const SLOW = { timeout: 10_000 };
vi.setConfig({ testTimeout: 20_000 });

describe('une forme courante : lue par règles, écrite avant la réponse', () => {
  it('une fiche, un petit signe, aucun modèle pour l’écrire ; la phrase va à la Conversation, sans tri ni outil', async () => {
    const made = await setup([], { scripts: { CONVERSATION: [{ say: 'Joli nom. C’est noté !' }] } });
    const turn = await made.say('Mon chien s’appelle Rex');
    expect(await made.facts()).toEqual(['validated Chien : Rex']);
    expect(made.signs).toEqual(['Chien : Rex']);
    expect(turn.routes).toEqual([['conversation', 'express']]);
    expect(turn.who).toEqual(['CONVERSATION']);
    expect(turn.requests[0]!.tools).toEqual([]);
    expect(turn.requests[0]!.system).toContain(core.TELLING_NOTE);
    // La fiche existe : « c'est noté » est vrai.
    expect(turn.reply).toBe('Joli nom. C’est noté !');
    await made.settled();
    expect(made.asked).toEqual([]);
    expect((await made.selfMemory.view()).items[0]).toMatchObject({ content: 'Chien : Rex', said: 'Mon chien s’appelle Rex', state: 'retenu', device: '' });
    expect(await made.selfMemory.latest()).toEqual([{ id: expect.any(String), content: 'Chien : Rex' }]);
  });

  it('une nouvelle réponse remplace l’ancienne', async () => {
    const made = await setup([]);
    await made.say('Mon fils a huit ans');
    await made.say('Mon fils a neuf ans maintenant');
    expect(await made.facts()).toEqual(['validated Âge de mon fils : neuf ans', 'rejected Âge de mon fils : huit ans']);
  });

  it('dans une demande : le fait est gardé, la demande suit son chemin', async () => {
    const made = await setup([]);
    const turn = await made.say('Mon chien s’appelle Rex, mets un minuteur de dix minutes');
    expect(await made.facts()).toEqual(['validated Chien : Rex']);
    expect(turn.routes[0]?.[0]).not.toBe('conversation');
  });

  it('un ordre sur la mémoire, la réponse à une question de Jarvis : rien de plus n’est retenu', async () => {
    const made = await setup(['1']);
    await made.knowledge.retain([fact('a', 'Dentiste : docteur Petit')]);
    await made.say('Oublie ce que tu sais sur mon dentiste');
    await made.settled();
    expect(await made.facts()).toEqual([]);
    expect(made.asked).toEqual([]);
  });
});

describe('« c’est noté » n’est dit que si c’est vrai', () => {
  const reply = async (text: string, said: string, how: Parameters<Awaited<ReturnType<typeof setup>>['say']>[1] = {}): Promise<string> => {
    const made = await setup([], { scripts: { CONVERSATION: [{ say: said }] } });
    const turn = await made.say(text, how);
    // Ce qui est lu est aussi ce qui est enregistré.
    expect((await made.saved()).messages.at(-1)!.content.trim()).toBe(turn.reply.trim());
    return turn.reply.trim();
  };

  it('rien d’écrit : la phrase est retirée, le reste part', async () => {
    expect(await reply('Le concert était génial', 'Super ! J’ai bien noté que tu as aimé.')).toBe('Super !');
    expect(await reply('Le concert était génial', 'C’est noté !')).toBe('D’accord.');
    expect(await reply(HOBBY, 'Une belle passion. Je m’en souviendrai.')).toBe('Une belle passion.');
  });

  it('dit à une enceinte, donc pas encore confirmé : non plus', async () => {
    expect(await reply('Mon chien s’appelle Rex', 'Je le retiens. Il est grand ?', { place: HOUSE, source: 'voice' })).toBe('Il est grand ?');
  });
});

describe('une question à laquelle une fiche répond', () => {
  it('sans modèle ; sans fiche, la phrase fixe (carte 04l)', async () => {
    const made = await setup([]);
    await made.say('Ma fille s’appelle Inès');
    const turn = await made.say('Comment s’appelle ma fille ?');
    expect([turn.reply, turn.who, turn.routes]).toEqual(['C’est Inès.', [], [['memoire', 'direct']]]);
    expect((await made.say('Comment s’appelle ma voisine ?')).reply).toBe('Je ne retrouve pas ça dans nos discussions.');
  });
});

describe('le reste : après la réponse, en arrière-plan', () => {
  it('le cerveau rend un numéro ; la fiche est la proposition de l’utilisateur', async () => {
    const made = await setup(['1']);
    await made.say(HOBBY);
    await made.settled();
    expect(await made.facts()).toEqual([`validated ${KEPT}`]);
    expect(made.signs).toEqual([KEPT]);
    expect((await made.selfMemory.view()).items[0]).toMatchObject({ content: KEPT, said: HOBBY, state: 'retenu', device: '' });
  });

  it('une réponse illisible : rien, et la discussion n’est pas relue sans fin', async () => {
    const made = await setup(['Femme | timbres | elle collectionne']);
    await made.say(HOBBY);
    await made.settled();
    expect(await made.facts()).toEqual([]);
    expect(made.asked).toHaveLength(1);
  });

  it('un numéro écrit dans une fiche peut être redonné ; un autre, jamais (lot 5b bis)', async () => {
    const ask = async (number: string): Promise<string> => {
      const made = await setup([], { brain: ['memoire'], scripts: { MÉMOIRE: [1, 2].map(() => ({ say: `Le garage répond au ${number}.` })) } });
      await made.knowledge.retain([fact('g', 'Garage : ouvert le samedi, 01 99 00 12 34')]);
      return (await made.say('je voudrais appeler le garage, tu te souviens du numéro ?')).reply;
    };
    expect(await ask('01 99 00 12 34')).toBe('Le garage répond au 01 99 00 12 34.');
    expect(await ask('01 99 00 56 78')).toBe(core.unseenReply('telephone'));
  });

  it('plus tard : l’équipe la reçoit comme un fait, jamais comme une règle', async () => {
    const made = await setup([]);
    await made.knowledge.retain([fact('a', 'Chien : Rex')]);
    const turn = await made.say('Quel cadeau pour mon chien ?');
    const system = turn.requests.at(-1)!.system;
    expect(system).toContain(core.RETAINED_HEADER);
    expect(system).toContain('- Chien : Rex');
    expect(system).not.toContain(core.LEARNING_RULES_HEADER);
  });

  it('« qu’est-ce que tu sais sur moi ? » la trouve ; une réponse remplacée ou à confirmer, non', async () => {
    const made = await setup([]);
    await made.knowledge.retain([fact('a', 'Dentiste : docteur Martin'), fact('b', 'Dentiste : docteur Petit')]);
    await made.knowledge.retain([fact('c', 'Médecin : docteur Roux', { status: 'candidate', retained: { subject: 'Médecin', value: 'docteur Roux', said: '', toConfirm: true } })]);
    const found = (await made.knowledge.search('préférences et informations sur l’utilisateur', made.settings)).map((hit) => hit.text);
    expect(found).toEqual(['Dentiste : docteur Petit']);
  });

  it('une demande, une question, la météo : aucun modèle n’est appelé', async () => {
    const made = await setup([]);
    await made.say('Quelle est la capitale de l’Australie ?');
    await made.settled();
    expect(made.asked).toEqual([]);
    expect(await made.facts()).toEqual([]);
  });

  it('le texte lu par un outil et la réponse de Jarvis ne partent pas au cerveau', async () => {
    const made = await setup([], { scripts: { CONVERSATION: [{ say: 'Bien noté. Au fait, votre voisin s’appelle Marcel.' }] } });
    await made.say(HOBBY);
    await made.settled();
    expect(made.asked).toHaveLength(1);
    expect(made.asked[0]).toContain(`1. ${HOBBY}`);
    expect(made.asked[0]).not.toContain('Marcel');
  });

  it('dit à une enceinte : à confirmer, sans signe, et pas servi', async () => {
    const made = await setup([]);
    await made.say('Mon chien s’appelle Rex', { place: HOUSE, source: 'voice' });
    expect(await made.facts()).toEqual(['candidate Chien : Rex']);
    expect((await made.selfMemory.view()).items[0]).toMatchObject({ state: 'a-confirmer', device: 'Salon' });
    expect(await made.selfMemory.latest()).toEqual([]);
    const turn = await made.say('Comment s’appelle mon chien ?');
    // La fiche n'est pas affirmée (« C'est Rex ») : seule la phrase dite est citée, sans modèle (carte 04l).
    expect([turn.requests, turn.reply]).toEqual([[], 'Tu m’as dit aujourd’hui : « Mon chien s’appelle Rex ».']);
  });

  it('un nouveau tour arrête la question ; rien n’est perdu', async () => {
    let release = (): void => undefined;
    const made = await setup(['1', '1']);
    made.state.hold = new Promise((resolve) => (release = resolve));
    await made.say(HOBBY);
    await vi.waitFor(() => expect(made.asked).toHaveLength(1));
    made.selfMemory.cancel();
    made.state.hold = null;
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await made.facts()).toEqual([]);
    made.selfMemory.resume(1);
    await made.settled();
    expect(await made.facts()).toEqual([`validated ${KEPT}`]);
  });

  it('modèle pas chargé, réglage coupé : rien', async () => {
    const made = await setup(['1']);
    made.state.loaded = false;
    await made.say(HOBBY);
    await new Promise((resolve) => setTimeout(resolve, 30));
    made.state.loaded = true;
    made.state.on = false;
    await made.say('Mon chat s’appelle Félix');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(made.asked).toEqual([]);
    expect(await made.facts()).toEqual([]);
  });

  it('une discussion supprimée pendant la question : rien n’est écrit', async () => {
    let release = (): void => undefined;
    const made = await setup(['1']);
    made.state.hold = new Promise((resolve) => (release = resolve));
    await made.say(HOBBY);
    await vi.waitFor(() => expect(made.asked).toHaveLength(1));
    await made.store.remove(made.id()!);
    release();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await made.facts()).toEqual([]);
  });

  it('les messages de la discussion ne bougent pas', async () => {
    const made = await setup(['1']);
    await made.say(HOBBY);
    const before = (await made.saved()).messages;
    await made.settled();
    expect((await made.saved()).messages).toEqual(before);
  });
});

describe('voir, corriger, oublier à la voix', () => {
  it('« qu’est-ce que tu as retenu aujourd’hui ? » : sans modèle', async () => {
    const made = await setup([]);
    await made.say('Mon chien s’appelle Rex');
    const turn = await made.say('Qu’est-ce que tu as retenu aujourd’hui ?', { source: 'voice' });
    expect(turn.reply).toBe('J’ai retenu aujourd’hui : chien, Rex.');
    expect(turn.who).toEqual([]);
    expect(turn.routes).toEqual([['memoire', 'direct']]);
  });

  it('« oublie ça » juste après : la fiche n’est plus dans le fichier', async () => {
    const made = await setup([]);
    await made.say('Mon chien s’appelle Rex');
    expect((await made.say('Oublie ça')).reply).toBe('C’est oublié : « Chien : Rex ».');
    expect(await made.facts()).toEqual([]);
  });

  it('« oublie ça » avant le passage : la phrase ne sera pas relue', async () => {
    let release = (): void => undefined;
    const made = await setup(['1']);
    made.state.hold = new Promise((resolve) => (release = resolve));
    await made.say(HOBBY);
    await vi.waitFor(() => expect(made.asked).toHaveLength(1));
    expect((await made.say('oublie ça')).reply).toBe('D’accord, je ne le retiens pas.');
    release();
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(await made.facts()).toEqual([]);
  });

  it('« non, c’est faux, mon dentiste c’est… » : corrigé, et l’ancienne réponse reste visible', async () => {
    const made = await setup([]);
    await made.knowledge.retain([fact('a', 'Dentiste : docteur Martin')]);
    const turn = await made.say('Non, c’est faux, mon dentiste c’est le docteur Petit');
    expect(turn.reply).toBe('C’est corrigé : dentiste, le docteur Petit. Avant, j’avais : docteur Martin.');
    expect(turn.who).toEqual([]);
    expect(await made.facts()).toEqual(['validated Dentiste : le docteur Petit', 'rejected Dentiste : docteur Martin']);
    // La phrase n'est pas devenue une règle en plus.
    expect((await made.knowledge.listLearning()).filter((item) => !item.retained)).toEqual([]);
  });

  it('« oublie ce que tu sais sur mon chien » ; deux fiches : il demande laquelle', async () => {
    const made = await setup([]);
    await made.knowledge.retain([fact('a', 'Chien : Rex'), fact('b', 'Âge du chien : trois ans')]);
    expect((await made.say('Oublie ce que tu sais sur mon chien')).reply).toBe('C’est oublié : « Chien : Rex ».');
    expect(await made.facts()).toEqual(['validated Âge du chien : trois ans']);
    await made.knowledge.retain([fact('c', 'Chien : Rex')]);
    expect((await made.say('Oublie ce que tu sais sur l’âge de mon chien')).reply).toBe('C’est oublié : « Âge du chien : trois ans ».');
    expect(await made.facts()).toEqual(['validated Chien : Rex']);
  });

  it('sans fiche sur ce sujet, la phrase suit son chemin d’avant', async () => {
    const made = await setup([]);
    const turn = await made.say('Non, mon dentiste c’est le docteur Petit');
    expect(turn.who.length).toBeGreaterThan(0);
  });

  it('sans la dépendance, la session est celle d’avant', async () => {
    const made = await setup([], { deps: { selfMemory: undefined } });
    const turn = await made.say('Oublie ça');
    expect(turn.who.length).toBeGreaterThan(0);
    expect((await made.saved()).remembered).toBeUndefined();
  });
});

describe('dans la fenêtre et sur le téléphone', () => {
  it('confirmer, corriger, oublier ; un mot de passe est refusé', async () => {
    const made = await setup([]);
    await made.knowledge.retain([fact('a', 'Chien : Rex', { status: 'candidate', retained: { subject: 'Chien', value: 'Rex', said: 'Mon chien s’appelle Rex', toConfirm: true } })]);
    const { selfMemory } = made;
    expect(await selfMemory.act({ type: 'confirm', id: 'a' })).toEqual({ ok: true, text: 'C’est noté : « Chien : Rex ».' });
    expect((await selfMemory.act({ type: 'correct', id: 'a', text: 'Chien : Max' })).text).toBe('C’est noté : « Chien : Max ».');
    expect((await selfMemory.act({ type: 'correct', id: 'a', text: 'mot de passe : Tulipe' })).ok).toBe(false);
    expect((await selfMemory.view()).items[0]).toMatchObject({ content: 'Chien : Max', said: 'Mon chien s’appelle Rex', state: 'retenu' });
    expect((await selfMemory.act({ type: 'forget', id: 'a' })).ok).toBe(true);
    expect(await selfMemory.act({ type: 'forget', id: 'a' })).toEqual({ ok: false, text: 'Cette fiche n’existe plus.' });
  });
});

/** Carte 04l : l'armoire, le résumé et le modèle ne ramènent jamais ce qui a été oublié. Nom inventé. */
describe('ce qui est oublié ne revient jamais', () => {
  const NAME = 'Trabuchon';
  const TOLD = `Mon garagiste s’appelle ${NAME}`;
  const plain = (count: number) => Array.from({ length: count }, () => ({ say: 'Très bien.' }));
  const cupboard = async (made: Awaited<ReturnType<typeof setup>>): Promise<string> => (await made.knowledge.listChunks()).map((chunk) => chunk.text).join('\n');

  it.each(['oublie ça', 'oublie ce que tu sais sur mon garagiste'])('« %s » : ni dans une autre discussion, ni au tour suivant', async (order) => {
    const made = await setup([], { brain: Array.from({ length: 9 }, () => 'conversation'), scripts: { CONVERSATION: plain(9) } });
    await made.say('la clôture sera peinte en gris ce printemps, tu vois');
    await made.say(TOLD);
    await vi.waitFor(async () => expect(await cupboard(made)).toContain(NAME), SLOW);
    expect((await made.say(order)).reply).toContain('C’est oublié');
    expect(await cupboard(made)).not.toContain(NAME);
    expect(await cupboard(made)).toContain('clôture');
    // Le tour suivant range la discussion de nouveau : rien ne revient, et le modèle ne le voit plus.
    const next = await made.say('le portail sera refait en bois après les vacances, je crois');
    expect(JSON.stringify(next.requests)).not.toContain(NAME);
    await vi.waitFor(async () => expect(await cupboard(made)).toContain('portail'), SLOW);
    expect(await cupboard(made)).not.toContain(NAME);
    made.use(null);
    const asked = await made.say('on avait dit quoi pour mon garagiste ?');
    expect(JSON.stringify(asked.requests)).not.toContain(NAME);
    expect(JSON.stringify(asked.requests)).not.toContain('RETROUVÉ DANS');
  }, 20_000);

  it('dit aussi dans une autre discussion et dans un résumé : les deux sont nettoyés', async () => {
    const made = await setup([], { brain: Array.from({ length: 9 }, () => 'conversation'), scripts: { CONVERSATION: plain(9) } });
    await made.say(TOLD);
    const first = made.id()!;
    await made.store.update(first, (stored) => ({ ...stored!, recap: { upTo: stored!.messages.at(-1)!.id, decisions: [], sujets: [], aFaire: [], faits: [`Le garagiste est ${NAME}`, 'La clôture sera grise'], updatedAt: 1 } }));
    made.use(null);
    await made.say(`je dois rappeler mon garagiste, ${NAME}, demain matin`);
    await vi.waitFor(async () => expect((await cupboard(made)).split(NAME).length).toBeGreaterThan(2), SLOW);
    await made.say('oublie ce que tu sais sur mon garagiste');
    expect(await cupboard(made)).not.toContain(NAME);
    expect((await made.store.get(first))!.recap!.faits).toEqual(['La clôture sera grise']);
  }, 20_000);

  it('« oublie ça » sans fiche : l’échange d’avant sort de l’armoire, les autres restent', async () => {
    const made = await setup([], { brain: Array.from({ length: 9 }, () => 'conversation'), scripts: { CONVERSATION: plain(9) } });
    await made.say('la clôture sera peinte en gris ce printemps, tu vois');
    await made.say('je crois que la grange coûtera douze mille euros à refaire');
    await vi.waitFor(async () => expect(await cupboard(made)).toContain('grange'), SLOW);
    await made.say('oublie ça');
    expect(await cupboard(made)).not.toContain('grange');
    expect(await cupboard(made)).toContain('clôture');
  }, 20_000);

  it('« oublie ça » après une réponse de Qwen 4 : l’annonce ne garde pas l’échange dans l’armoire', async () => {
    const made = await setup([], { scripts: { CONVERSATION: plain(3) } });
    const at = Date.now();
    const talkOf = [core.createMessage('user', 'mon projet secret est une cabane rouge'), core.createMessage('assistant', core.TETE_HANDOFF_NOTICE), core.createMessage('assistant', 'Belle idée.')];
    await made.store.save({ id: 'tete', title: 'x', createdAt: at, updatedAt: at, messages: talkOf });
    await made.knowledge.indexConversation('conversation:tete', '', core.parseSettings({}), [{ at, text: 'user: mon projet secret est une cabane rouge\nassistant: Belle idée.' }]);
    made.use('tete');
    await made.say('oublie ça');
    expect(await cupboard(made)).toBe('');
  });

  it.each(['oublie ce que je t’ai dit sur ma terrasse', 'oublie tout ce que tu sais sur ma terrasse', 'oublie ce qu’on a dit sur la terrasse', 'oublie tout sur la terrasse'])('« %s », sans fiche : les échanges qui en parlent partent, et c’est dit', async (order) => {
    const made = await setup([], { brain: Array.from({ length: 9 }, () => 'conversation'), scripts: { CONVERSATION: plain(9) } });
    await made.say('la clôture sera peinte en gris ce printemps, tu vois');
    await made.say('je vais refaire la terrasse en mélèze');
    await made.knowledge.remember('la terrasse fait vingt mètres carrés', core.parseSettings({}));
    await vi.waitFor(async () => expect(await cupboard(made)).toContain('mélèze'), SLOW);
    made.use(null);
    const out = await made.say(order);
    expect(out.who).toEqual([]);
    expect(out.reply).toBe('C’est oublié : « la terrasse fait vingt mètres carrés », et un échange qui en parlait.');
    expect(await cupboard(made)).not.toContain('terrasse');
    expect(await cupboard(made)).toContain('clôture');
    made.use(null);
    expect(JSON.stringify((await made.say('on avait dit quoi pour la terrasse ?')).requests)).not.toContain('mélèze');
    // Une seconde fois : plus rien, et il le dit au lieu de laisser un modèle répondre « c'est oublié ».
    expect((await made.say(order)).reply).toContain('je n’ai rien effacé');
  }, 20_000);

  it('un mot courant, beaucoup d’échanges : il donne le nombre et n’efface rien ; « tout » vaut accord', async () => {
    const made = await setup([], { brain: Array.from({ length: 9 }, () => 'conversation'), scripts: { CONVERSATION: plain(9) } });
    for (const said of ['mélèze', 'chêne', 'pin', 'douglas']) await made.say(`je pensais à une terrasse en ${said}, tu vois`);
    await vi.waitFor(async () => expect(await cupboard(made)).toContain('douglas'), SLOW);
    expect((await made.say('oublie ce que je t’ai dit sur la terrasse')).reply).toBe('J’ai 4 échanges qui en parlent. Pour que je les oublie tous, dis : « oublie tout ce que je t’ai dit sur la terrasse ».');
    expect(await cupboard(made)).toContain('mélèze');
    expect((await made.say('oublie ce que je t’ai dit sur la terrasse tout à l’heure')).reply).toContain('J’ai 4 échanges');
    expect(await cupboard(made)).toContain('mélèze');
    expect((await made.say('oublie tout ce que je t’ai dit sur la terrasse tout de suite')).reply).toContain('C’est oublié : 4 échanges');
    expect(await cupboard(made)).toBe('');
  }, 20_000);

  it('« la réunion de lundi » : celle de lundi part, les autres réunions restent', async () => {
    const made = await setup([], { brain: Array.from({ length: 6 }, () => 'conversation'), scripts: { CONVERSATION: plain(6) } });
    await made.say('je pensais que la réunion de lundi serait pénible, tu vois');
    await made.say('je crois que la réunion de chantier de jeudi va durer');
    await made.say('souviens-toi que la réunion des parents est le 14');
    await vi.waitFor(async () => expect(await cupboard(made)).toContain('chantier'), SLOW);
    expect((await made.say('oublie ce que je t’ai dit sur la réunion de lundi')).reply).toContain('C’est oublié');
    const left = await cupboard(made);
    expect(left).not.toContain('pénible');
    expect(left).toContain('chantier');
    expect(left).toContain('la réunion des parents est le 14');
  }, 20_000);

  it('une fiche et d’autres échanges sur le même sujet : tout part', async () => {
    const made = await setup([], { brain: Array.from({ length: 9 }, () => 'conversation'), scripts: { CONVERSATION: plain(9) } });
    await made.say(TOLD);
    await made.say('je crois que mon garagiste sera fermé tout le mois de février');
    await vi.waitFor(async () => expect(await cupboard(made)).toContain('février'), SLOW);
    expect((await made.say('oublie tout ce que tu sais sur mon garagiste')).reply).toBe(`C’est oublié : « Garagiste : ${NAME} », et un échange qui en parlait.`);
    expect(await cupboard(made)).toBe('');
  }, 20_000);

  it('« retenir tout seul » coupé : « oublie ça » nettoie quand même l’armoire', async () => {
    const made = await setup([], { brain: Array.from({ length: 9 }, () => 'conversation'), scripts: { CONVERSATION: plain(9) } });
    made.state.on = false;
    Object.assign((made.selfMemory as unknown as { deps: object }).deps, { recalls: () => true });
    await made.say('je vais refaire la terrasse en mélèze');
    await vi.waitFor(async () => expect(await cupboard(made)).toContain('mélèze'), SLOW);
    expect((await made.say('oublie ça')).reply).toBe('D’accord, je ne le retiens pas.');
    expect(await cupboard(made)).toBe('');
  });

  it('effacé depuis les réglages : pareil', async () => {
    const made = await setup([], { scripts: { CONVERSATION: plain(9) } });
    await made.say(TOLD);
    await vi.waitFor(async () => expect(await cupboard(made)).toContain(NAME), SLOW);
    await made.selfMemory.remove((await made.knowledge.listLearning()).find((item) => item.retained)!.id);
    expect(await cupboard(made)).not.toContain(NAME);
    expect(await made.facts()).toEqual([]);
  });

  it('un rangement commencé avant l’oubli ne remet rien', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-retenir-'));
    cleanups.push(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
    let free = (): void => undefined;
    const held = new Promise<void>((resolve) => void (free = resolve));
    const knowledge = new KnowledgeStore({ getUserDataPath: () => dir, fetchImpl: async () => (await held, new Response('', { status: 503 })) });
    const storing = knowledge.indexConversation('conversation:a', '', core.parseSettings({}), [{ at: 1, text: `user: ${TOLD}` }, { at: 2, text: 'user: la clôture sera grise' }]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await knowledge.forgetTalk((exchange) => exchange.includes(NAME));
    free();
    await storing;
    expect((await knowledge.listChunks()).map((chunk) => chunk.text)).toEqual(['user: la clôture sera grise']);
  });
});
