import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { ChatRequest, ChatStreamEvent, LLMProvider } from '../providers/types.js';
import { defineTool, ToolManager } from '../tools/manager.js';
import { toolSuccess } from '../tools/outcome.js';
import { messagesTokens } from '../history/budget.js';
import { OLD_RESULT } from './loopContext.js';
import { CONCLUDE_NOW, runToolLoop, toolView, WRITE_NOW } from './toolLoop.js';

function provider(replies: ChatStreamEvent[][]): LLMProvider & { requests: ChatRequest[] } {
  const requests: ChatRequest[] = [];
  return {
    id: 'fake',
    label: 'fake',
    model: 'fake',
    requiresApiKey: false,
    requests,
    async *streamChat(request) {
      requests.push(request);
      for (const event of replies[requests.length - 1] ?? [{ type: 'done', finishReason: 'stop' }])
        yield event;
    },
  };
}

const ran: string[] = [];
const manager = new ToolManager().registerAll(
  ['lire', 'jeter'].map((name) =>
    defineTool({
      name,
      description: name,
      risk: 'safe',
      schema: z.object({}),
      execute: async () => {
        ran.push(name);
        return toolSuccess(`${name} fait`);
      },
    }),
  ),
);

describe('boucle d’outils de Jarvis Développeur', () => {
  it('vue filtrée : l’outil caché n’est ni montré ni exécuté ; un point d’arrêt avant chaque tour', async () => {
    const llm = provider([
      [
        { type: 'tool_call', call: { id: '1', name: 'jeter', arguments: {} } },
        { type: 'tool_call', call: { id: '2', name: 'lire', arguments: {} } },
        { type: 'done', finishReason: 'tool_calls' },
      ],
      [
        { type: 'text', delta: 'fini' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const rounds: number[] = [];
    const result = await runToolLoop({
      provider: llm,
      tools: toolView(manager, ['lire']),
      system: 's',
      prompt: 'p',
      beforeRound: async (round) => {
        rounds.push(round);
      },
    });
    expect(llm.requests[0]!.tools?.map((tool) => tool.name)).toEqual(['lire']);
    expect(ran).toEqual(['lire']);
    expect(result.calls.map((c) => [c.name, c.status])).toEqual([
      ['jeter', 'error'],
      ['lire', 'ok'],
    ]);
    expect(rounds).toEqual([1, 2]);
    expect(result).toMatchObject({ finalText: 'fini', stoppedBy: 'answer' });
  });

  it('un arrêt demandé au point d’arrêt interrompt la boucle', async () => {
    const result = await runToolLoop({
      provider: provider([]),
      tools: manager,
      system: 's',
      prompt: 'p',
      beforeRound: async () => {
        throw new Error('Annulé.');
      },
    });
    expect(result).toMatchObject({ stoppedBy: 'error', error: 'Annulé.', rounds: 1 });
  });
});

describe('la boucle ne perd plus son travail', () => {
  const read = (id: string, path = 'a'): ChatStreamEvent[] => [
    { type: 'tool_call', call: { id, name: 'lire_fichier', arguments: { path } } },
    { type: 'done', finishReason: 'tool_calls' },
  ];
  const say = (text: string): ChatStreamEvent[] => [
    { type: 'text', delta: text },
    { type: 'done', finishReason: 'stop' },
  ];
  const files = (content: (path: string) => string) =>
    new ToolManager().registerAll([
      defineTool({
        name: 'lire_fichier',
        description: 'lit',
        risk: 'safe',
        schema: z.object({ path: z.string() }),
        execute: async ({ path }) => toolSuccess(content(path)),
      }),
    ]);

  it('au dernier tour, le modèle n’a plus d’outil et conclut avec ce qu’il a lu', async () => {
    const llm = provider([read('1', 'a'), read('2', 'b'), say('voilà')]);
    const result = await runToolLoop({
      provider: llm,
      tools: files((path) => `contenu ${path}`),
      system: 's',
      prompt: 'p',
      maxRounds: 3,
      conclude: true,
    });
    expect(result).toMatchObject({ finalText: 'voilà', stoppedBy: 'answer', rounds: 3 });
    expect(llm.requests[2]!.tools).toEqual([]);
    expect(llm.requests[2]!.messages.at(-1)!.content).toBe(CONCLUDE_NOW);
  });

  it('sans l’option, une boucle d’écriture garde ses outils jusqu’au bout', async () => {
    const llm = provider([read('1', 'a'), read('2', 'b')]);
    const result = await runToolLoop({ provider: llm, tools: files(() => 'x'), system: 's', prompt: 'p', maxRounds: 2 });
    expect(result.stoppedBy).toBe('max-rounds');
    expect(llm.requests[1]!.tools).toHaveLength(1);
  });

  it('la même lecture redemandée est dite telle, puis le modèle doit conclure', async () => {
    const llm = provider([read('1'), read('2'), read('3'), read('4'), say('fini')]);
    const result = await runToolLoop({
      provider: llm,
      tools: files(() => 'le contenu'),
      system: 's',
      prompt: 'p',
      maxRounds: 12,
      conclude: true,
    });
    const results = llm.requests.at(-1)!.messages.filter((m) => m.role === 'tool').map((m) => m.content);
    expect(results[0]).toBe('le contenu');
    expect(results.slice(1).every((text) => text.startsWith('Même appel, même résultat'))).toBe(true);
    expect(result).toMatchObject({ rounds: 5, finalText: 'fini' });
  });

  it('un fichier changé entre-temps est rendu en entier', async () => {
    let version = 0;
    const llm = provider([read('1'), read('2'), say('ok')]);
    await runToolLoop({ provider: llm, tools: files(() => `version ${(version += 1)}`), system: 's', prompt: 'p' });
    expect(llm.requests[2]!.messages.filter((m) => m.role === 'tool').map((m) => m.content)).toEqual(['version 1', 'version 2']);
  });

  it('contexte plein : la demande et les dernières lectures restent, les vieilles partent et peuvent être relues', async () => {
    const big = (path: string) => `début ${path} ${'mot '.repeat(1_500)}`;
    const llm = provider([read('1', 'a'), read('2', 'b'), read('3', 'c'), read('4', 'a'), say('ok')]);
    await runToolLoop({
      provider: llm,
      tools: files(big),
      system: 'consigne',
      prompt: 'LA DEMANDE',
      maxRounds: 8,
      maxTokens: 500,
      contextTokens: 5_000,
    });
    const sent = llm.requests[3]!.messages;
    expect(sent[0]!.content).toBe('LA DEMANDE');
    const results = sent.filter((m) => m.role === 'tool').map((m) => m.content);
    expect(results[0]).toBe(OLD_RESULT);
    expect(results[2]).toBe(big('c'));
    // « a » n'était plus sous ses yeux : il le reçoit en entier, pas « même résultat que plus haut ».
    expect(llm.requests[4]!.messages.filter((m) => m.role === 'tool').at(-1)!.content).toBe(big('a'));
    for (const request of llm.requests) {
      expect(messagesTokens(request.messages)).toBeLessThan(5_000 - 500);
    }
  });

  it('étape d’écriture : la même demande répétée ferme les lectures, une écriture les rouvre', async () => {
    const ask = (name: string): ChatStreamEvent[] => [
      { type: 'tool_call', call: { id: name, name, arguments: {} } },
      { type: 'done', finishReason: 'tool_calls' },
    ];
    const run = async (names: string[], writeTools?: ReadonlySet<string>) => {
      const llm = provider(names.map(ask));
      ran.length = 0;
      const result = await runToolLoop({ provider: llm, tools: manager, system: 's', prompt: 'p', maxRounds: 24, writeTools });
      return { result, ran: [...ran], shown: llm.requests.map((request) => request.tools?.map((tool) => tool.name).join(' ')) };
    };
    const writes = new Set(['jeter']);
    const saved = await run(['lire', 'lire', 'lire', 'lire', 'jeter', 'lire'], writes);
    expect(saved.ran).toEqual(['lire', 'lire', 'lire', 'jeter', 'lire']);
    expect(saved.shown.slice(3, 7)).toEqual(['lire jeter', 'jeter', 'lire jeter', 'lire jeter']);
    // Il s'entête : la boucle s'arrête bien avant les 24 tours, et ça se voit au dernier appel.
    const stuck = await run(Array(24).fill('lire'), writes);
    expect([stuck.result.rounds, stuck.result.stoppedBy, stuck.result.calls.at(-1)?.content]).toEqual([7, 'max-rounds', WRITE_NOW]);
    // Sans cette option, rien ne change.
    expect((await run(Array(24).fill('lire'))).ran).toHaveLength(24);
  });

  it('plusieurs lectures d’un coup : il lit le refus et garde des tours pour écrire', async () => {
    const turn = (...paths: string[]): ChatStreamEvent[] => [
      ...paths.map((path): ChatStreamEvent => ({ type: 'tool_call', call: { id: path, name: 'lire_fichier', arguments: { path } } })),
      { type: 'done', finishReason: 'tool_calls' },
    ];
    const run = async (turns: ChatStreamEvent[][]) => {
      const llm = provider(turns);
      const writer = files((path) => `contenu ${path}`).registerAll([
        defineTool({ name: 'ecrire', description: 'écrit', risk: 'safe', schema: z.object({}), execute: async () => toolSuccess('écrit') }),
      ]);
      const result = await runToolLoop({ provider: llm, tools: writer, system: 's', prompt: 'p', maxRounds: 24, writeTools: new Set(['ecrire']) });
      return { result, llm };
    };
    const write: ChatStreamEvent[] = [
      { type: 'tool_call', call: { id: 'w', name: 'ecrire', arguments: {} } },
      { type: 'done', finishReason: 'tool_calls' },
    ];
    // Le cas du vérificateur : « a » lu à trois tours, puis quatre demandes d'un coup.
    const late = await run([turn('a'), turn('a'), turn('a'), turn('a', 'b', 'c', 'd'), write]);
    expect(late.llm.requests[4]!.tools?.map((tool) => tool.name)).toEqual(['ecrire']);
    expect(late.result.calls.at(-1)).toMatchObject({ name: 'ecrire', status: 'ok' });
    // Les fichiers jamais ouverts de ce tour sont lus : rien n'a encore été dit au modèle.
    expect(late.result.calls.slice(3, 7).map((call) => call.status)).toEqual(['error', 'ok', 'ok', 'ok']);
    // Les quatre mêmes fichiers à chaque tour : le refus est lu avant tout arrêt.
    const all = turn('a', 'b', 'c', 'd');
    const same = await run([all, all, all, all, write]);
    expect(same.llm.requests[4]!.tools?.map((tool) => tool.name)).toEqual(['ecrire']);
    expect(same.result.calls.at(-1)).toMatchObject({ name: 'ecrire', status: 'ok' });
    const stubborn = await run(Array(24).fill(all));
    expect([stubborn.result.rounds, stubborn.result.stoppedBy]).toEqual([7, 'max-rounds']);
  });
});
