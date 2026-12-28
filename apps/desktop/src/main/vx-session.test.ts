import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';

/** VX dans la vraie session de chat : aucun modèle, rien au journal ni à la mémoire. Noms inventés. */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-vx-session-'));
vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.0', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));
const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
afterAll(() => rmSync(userData, { recursive: true, force: true }));

function monter(options: { active?: boolean; provider?: 'ollama' | 'openai'; rend?: { etat: 'fait' | 'question' | 'reponse' | 'rate'; texte: string }[]; orchestre?: boolean } = {}) {
  const settings = core.parseSettings({ provider: options.provider ?? 'ollama', model: 'qwen2.5:7b', apiKey: 'x', ...(options.orchestre ? { orchestra: { enabled: true, brain: 'qwen2.5:7b', teams: {} } } : {}) });
  const auModele: string[][] = [];
  const registry = new core.ProviderRegistry();
  for (const descriptor of [core.ollamaDescriptor, core.openAIDescriptor]) {
    registry.register({ ...descriptor }, (config) => ({
      id: descriptor.id,
      label: descriptor.label,
      model: config.model,
      requiresApiKey: false,
      async *streamChat(request) {
        auModele.push(request.messages.map((x) => x.content));
        yield { type: 'text' as const, delta: 'Réponse du modèle.' };
        yield { type: 'done' as const, finishReason: 'stop' as const };
      },
    }));
  }
  const demandes: string[] = [];
  const questions: [string, boolean][] = [];
  const appris: string[] = [];
  const events: ChatEvent[] = [];
  const store = new core.InMemoryConversationStore();
  const auditLog = new core.InMemoryAuditLogStore();
  const session = new ChatSession({
    registry,
    tools: new core.ToolManager(),
    store,
    auditLog,
    getSettings: () => settings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async (_id: string, texte: string) => (appris.push(texte), 0) } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    vx: {
      active: () => options.active ?? true,
      question: async (quoi, detail) => (questions.push([quoi, detail]), detail ? 'VX est ouvert sur « Essai inventé ».' : 'VX est ouvert, avec un montage dedans.'),
      demander: async (texte) => (demandes.push(texte), options.rend?.shift() ?? { etat: 'fait' as const, texte: 'C’est fait dans VX : Intro raccourcie.' }),
    },
  });
  const sender = { isDestroyed: () => false, send: (_canal: string, event: ChatEvent) => events.push(event) } as unknown as Electron.WebContents;
  let id: string | null = null;
  const dire = async (text: string, extra: Partial<SendChatInput> = {}) => {
    events.length = 0;
    await session.send(sender, { conversationId: id, text, ...extra });
    id = (await store.list())[0]?.id ?? null;
    return id ? (await store.get(id))!.messages : [];
  };
  return { dire, demandes, questions, auModele, appris, events, auditLog };
}

describe('VX dans la discussion', () => {
  it('« où en est mon montage ? » : répondu sans modèle, tour privé', async () => {
    const m = monter();
    const messages = await m.dire('où en est mon montage ?');
    expect(messages.map((x) => [x.role, x.content, x.private])).toEqual([
      ['user', 'où en est mon montage ?', true],
      ['assistant', 'VX est ouvert sur « Essai inventé ».', true],
    ]);
    expect(m.auModele).toEqual([]);
    expect(m.appris).toEqual([]);
    expect(m.events.at(-1)).toMatchObject({ type: 'done' });
  });

  it('« dis à VX de… » : une seule demande, même avec un « et » ; le journal ne garde ni la demande ni la réponse', async () => {
    const m = monter();
    const messages = await m.dire('Dis à VX de raccourcir l’intro et de baisser la musique');
    expect(m.demandes).toEqual(['raccourcir l’intro et de baisser la musique']);
    expect(messages.at(-1)!.content).toBe('C’est fait dans VX : Intro raccourcie.');
    expect(m.events.filter((e) => e.type === 'tool_result')).toMatchObject([{ status: 'ok', content: 'VX a répondu.' }]);
    const journal = JSON.stringify(await m.auditLog.list());
    expect(journal).toContain('vx_demande');
    expect(journal).not.toMatch(/ntro/);
  });

  it('un refus est dit, jamais « fait »', async () => {
    const m = monter({ rend: [{ etat: 'rate', texte: 'VX est fermé. Je ne lui ai rien transmis.' }] });
    expect((await m.dire('dis à VX de raccourcir l’intro')).at(-1)!.content).toContain('VX est fermé');
    expect(m.events.filter((e) => e.type === 'tool_result')).toMatchObject([{ status: 'error' }]);
  });

  it.each([{ kind: 'telephone' as const }, { kind: 'enceinte' as const, name: 'Salon' }])('$kind : on peut demander où il en est, pas changer le montage', async (place) => {
    const m = monter();
    const vu = await m.dire('où en est mon montage ?', { place });
    expect(m.questions).toEqual([['etat', false]]);
    expect(m.events.find((e) => e.type === 'delta')).toMatchObject({ text: 'VX est ouvert, avec un montage dedans.' });
    expect(vu.at(-1)!.private).toBeUndefined();
    expect((await m.dire('dis à VX de raccourcir l’intro', { place })).at(-1)!.content).toContain('que depuis le PC');
    expect(m.demandes).toEqual([]);
  });

  it('un service en ligne ne reçoit jamais ce qui a été dit de VX', async () => {
    const m = monter({ provider: 'openai' });
    await m.dire('où en est mon montage ?');
    await m.dire('raconte-moi une blague');
    expect(JSON.stringify(m.auModele)).not.toMatch(/montage|inventé/);
  });

  it('dans un plan : une question de VX arrête la suite, la réponse va à VX, puis la suite part', async () => {
    const m = monter({ orchestre: true, rend: [{ etat: 'question', texte: 'VX demande : de combien ?' }] });
    const messages = await m.dire('dis à VX de raccourcir l’intro, puis dis à VX d’exporter la vidéo');
    expect(m.demandes).toEqual(['raccourcir l’intro']);
    expect(messages.at(-1)!.content).toContain('de combien');
    expect(messages[0]!.private).toBe(true);
    await m.dire('de deux secondes');
    expect(m.demandes).toEqual(['raccourcir l’intro', 'de deux secondes', 'exporter la vidéo']);
    expect(m.auModele).toEqual([]);
  });

  it.each([
    ['dis à VX de raccourcir l’intro puis mets du jazz', 'raccourcir l’intro'],
    ['dis à VX de raccourcir l’intro puis rappelle-moi demain à 8 h de poster', 'raccourcir l’intro'],
    ['mets du jazz puis dis à VX de raccourcir l’intro', 'raccourcir l’intro'],
    ['dis à VX de raccourcir l’intro puis coupe à 12 secondes', 'raccourcir l’intro puis coupe à 12 secondes'],
  ])('« %s »', async (phrase, demande) => {
    const m = monter({ orchestre: true });
    await m.dire(phrase);
    // « Mets du jazz » d'abord n'a aucun outil ici : le plan s'arrête avant VX.
    expect(m.demandes).toEqual(phrase.startsWith('mets') ? [] : [demande]);
  });

  it('réglage coupé : la phrase suit le chemin d’avant', async () => {
    const m = monter({ active: false });
    await m.dire('où en est mon montage ?');
    expect(m.questions).toEqual([]);
    expect(m.auModele.length).toBeGreaterThan(0);
  });
});
