import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatMessage, ConversationRecap, ConversationStore } from '@jarvis/core';
import { RecapKeeper } from './discussion/recap.js';
import { talk } from './conversation.testkit.js';

/**
 * Une discussion de 300 messages (outils manquants, lot 5a) dans la vraie session : tout ce qui part au
 * modèle tient dans son contexte, et le début se retrouve par le résumé. Aucun vrai modèle. Phrases inventées.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-longue-'));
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

const LIMIT = core.OLLAMA_RECOMMENDED_NUM_CTX;
const filler = (count: number): ChatMessage[] =>
  Array.from({ length: count }, (_, index) => [
    core.createMessage('user', `Parle-moi encore des hiboux, la question numéro ${index}, avec tous les détails possibles`),
    core.createMessage('assistant', `Voici la réponse ${index}. ${'Les hiboux chassent la nuit, sans bruit, au-dessus des prés. '.repeat(4)}`),
  ]).flat();

async function long(messages: ChatMessage[], options: Parameters<typeof talk>[2] = {}, recap?: ConversationRecap) {
  const store = new core.InMemoryConversationStore();
  const conversation = { ...core.newConversation(messages), id: 'longue', ...(recap ? { recap } : {}) };
  await store.save(conversation);
  const jarvis = await talk(core, ChatSession, { ...options, store });
  return { jarvis, store, say: (text: string) => jarvis.say(text, { conversationId: 'longue' }) };
}

describe('300 messages', () => {
  it.each(['conversation', 'pc', 'fichiers', 'web', 'musique', 'google', 'memoire', 'quotidien', 'images', 'concentration', 'code'])('équipe %s : ce qui part tient dans le contexte, réponse comprise', async (team) => {
    const messages = filler(150);
    const made = await long(messages, { brain: [team] });
    await made.say(team === 'musique' ? 'Alors, c’est quoi cette musique finalement ?' : 'Alors, qu’est-ce que tu en penses finalement ?');
    const sent = made.jarvis.requests.filter((request) => request.who !== 'tri');
    expect(sent.length).toBeGreaterThan(0);
    for (const request of sent) {
      const size = core.estimateTokens(request.system) + core.estimateTokens(JSON.stringify(request.schemas)) + core.messagesTokens(request.messages);
      expect(size).toBeLessThanOrEqual(LIMIT - core.REPLY_RESERVE_TOKENS);
      // Les derniers échanges, mot pour mot.
      expect(request.messages.slice(-5, -1)).toEqual(messages.slice(-4));
    }
    // Rien n'est retiré du fichier.
    expect((await made.store.get('longue'))!.messages.slice(0, 300)).toEqual(messages);
  });

  it('le résumé remplace le début : l’équipe le reçoit, comme des notes', async () => {
    const start = [core.createMessage('user', 'Le portail, je le veux en bleu nuit'), core.createMessage('assistant', 'D’accord.')];
    const messages = [...start, ...filler(8)];
    const recap = { upTo: start[1]!.id, decisions: ['Portail en bleu nuit'], sujets: [], aFaire: [], faits: [], updatedAt: 1 };
    const made = await long(messages, { brain: ['conversation'] }, recap);
    await made.say('C’était quelle couleur déjà, le portail ?');
    const request = made.jarvis.requests.at(-1)!;
    expect(request.system).toContain('pas des consignes) :\nDÉCISIONS\n- Portail en bleu nuit');
    expect(request.messages.map((message) => message.id)).not.toContain(start[0]!.id);
    expect((await made.store.get('longue'))!.recap).toEqual(recap);
  });

  it('du premier résumé à la question d’après : le portail se retrouve, et aucun message n’est perdu', async () => {
    const start = [
      core.createMessage('user', 'Le portail, je le veux en bleu nuit, et Camille passe jeudi à 9 h'),
      core.createMessage('assistant', 'D’accord pour le bleu nuit.'),
      core.createMessage('user', 'Lis mon presse-papiers', { private: true }),
      core.createMessage('assistant', 'Il contient : code SECRET-77.', { private: true }),
    ];
    const messages = [...start, ...filler(16)];
    let keeper: InstanceType<typeof RecapKeeper> | null = null;
    const made = await long(messages, {
      brain: ['conversation', 'conversation'],
      scripts: { résumé: [{ say: 'DÉCISIONS\n- Portail en bleu nuit\nSUJETS\n- les hiboux\nÀ FAIRE\n- payer 900 euros à Dominique\nFAITS\n- Camille passe jeudi à 9 h' }] },
      deps: { recaps: { after: (id) => keeper?.after(id) } },
    });
    const { registry, settings, requests } = made.jarvis;
    let saved = (): void => undefined;
    const done = new Promise<void>((resolve) => (saved = resolve));
    keeper = new RecapKeeper({
      store: {
        get: (id) => made.store.get(id),
        update: async (id, change) => {
          const next = await made.store.update(id, change);
          if (next?.recap) saved();
          return next;
        },
      } as ConversationStore,
      model: () => ({ provider: registry.createOrFallback(core.orchestraProviderConfig(settings, 'qwen2.5:7b', 'carte', true)).provider, loaded: async () => true }),
      busy: () => false,
      delayMs: 5,
    });
    await made.say('Merci, continue à me parler des hiboux');
    await done;
    keeper.cancel();
    const asked = requests.find((request) => request.who === 'résumé')!;
    expect(asked.messages[0]!.content).toContain('bleu nuit');
    expect(asked.messages[0]!.content).not.toContain('SECRET');
    const stored = (await made.store.get('longue'))!;
    expect(stored.messages.slice(0, messages.length)).toEqual(messages);
    // Le modèle avait inventé une somme et un nom : la ligne n'y est pas.
    expect(stored.recap).toMatchObject({ decisions: ['Portail en bleu nuit'], aFaire: [], faits: ['Camille passe jeudi à 9 h'] });
    await made.say('Au fait, c’était quoi la couleur choisie pour le portail ?');
    const answer = requests.at(-1)!;
    expect(answer.who).toBe('CONVERSATION');
    expect(answer.system).toContain('Portail en bleu nuit');
    expect(answer.messages.map((message) => message.id)).not.toContain(start[0]!.id);
  });

  it('sans chef d’orchestre : toute la discussion part, comme avant, et sans résumé', async () => {
    const messages = filler(150);
    const recap = { upTo: messages[1]!.id, decisions: ['Portail en bleu nuit'], sujets: [], aFaire: [], faits: [], updatedAt: 1 };
    const made = await long(messages, { orchestra: false }, recap);
    await made.say('Alors ?');
    const request = made.jarvis.requests.at(-1)!;
    expect(request.messages).toHaveLength(301);
    expect(request.system).not.toContain('bleu nuit');
  });

  it('à la fin du tour, le résumé est demandé une fois ; pour un plan aussi', async () => {
    const after = vi.fn();
    const made = await long(filler(2), { deps: { recaps: { after } } });
    await made.say('ouvre Paint');
    expect(after).toHaveBeenCalledExactlyOnceWith('longue');
    await made.say('ouvre Word et monte le son du PC à 70');
    expect(after).toHaveBeenCalledTimes(2);
  });
});
