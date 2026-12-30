import type { LLMProvider } from '@jarvis/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isEvening, TriDuSoir } from './triDuSoir.js';

// Carte 09e, point 2 — quand le tri du soir part, et quand il ne part pas. Aucun vrai modèle.
const SOIR = new Date(2026, 11, 30, 21, 0).getTime();
const JOUR = new Date(2026, 11, 30, 15, 0).getTime();

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function build(options: { now?: number; loaded?: boolean; busy?: () => boolean; reste?: boolean; reply?: string | null; model?: boolean } = {}) {
  const asked: string[] = [];
  const clock = { now: options.now ?? SOIR };
  const state = { reste: options.reste ?? true, tris: 0 };
  const provider = {
    async *streamChat(request: { system: string; signal?: AbortSignal }) {
      asked.push(request.system);
      if (options.reply === null) yield { type: 'error' as const, error: 'panne' };
      else yield { type: 'text' as const, delta: options.reply ?? '[{"n":1,"titre":"Tiroir","projet":null,"comme":null}]' };
    },
  } as unknown as LLMProvider;
  const log: string[] = [];
  const tri = new TriDuSoir({
    model: () => (options.model === false ? null : { provider, loaded: async () => options.loaded ?? true }),
    busy: options.busy ?? (() => false),
    now: () => clock.now,
    delayMs: 1_000,
    log: (line) => log.push(line),
    idees: {
      resteATrier: async () => state.reste,
      trier: async (ask) => {
        state.tris += 1;
        try {
          const reply = await ask('CONSIGNE', 'LISTE');
          return { lues: 1, proposees: reply.includes('"titre"') ? 1 : 0 };
        } catch {
          return { lues: 1, proposees: 0 };
        }
      },
    },
  });
  const wait = async (ms = 1_500): Promise<void> => void (await vi.advanceTimersByTimeAsync(ms));
  return { tri, asked, clock, state, log, wait };
}

describe('le tri du soir', () => {
  it('le soir commence à 19 h', () => {
    expect([15, 18, 19, 23].map((hour) => isEvening(new Date(2026, 11, 30, hour, 30).getTime()))).toEqual([false, false, true, true]);
  });

  it('le soir, après un tour et un moment de calme : le modèle déjà chargé propose', async () => {
    const made = build();
    made.tri.turnEnded();
    expect(made.asked).toEqual([]);
    await made.wait();
    expect(made.asked).toEqual(['CONSIGNE']);
    expect(made.log.join(' ')).toContain('1 proposition(s)');
  });

  it.each([
    ['le jour', { now: JOUR }],
    ['le modèle n’est plus en mémoire', { loaded: false }],
    ['sans chef d’orchestre', { model: false }],
    ['aucune idée neuve', { reste: false }],
  ])('%s : aucun modèle n’est appelé', async (_nom, options) => {
    const made = build(options);
    made.tri.turnEnded();
    await made.wait(10_000);
    expect(made.asked).toEqual([]);
  });

  it('tant que la carte graphique sert, il attend ; puis il part', async () => {
    let busy = true;
    const made = build({ busy: () => busy });
    made.tri.turnEnded();
    await made.wait(5_000);
    expect(made.asked).toEqual([]);
    busy = false;
    await made.wait();
    expect(made.asked).toHaveLength(1);
  });

  it('un nouveau tour l’arrête avant qu’il parte ; il repart après', async () => {
    const made = build();
    made.tri.turnEnded();
    made.tri.cancel();
    await made.wait(5_000);
    expect(made.asked).toEqual([]);
    made.tri.resume();
    await made.wait();
    expect(made.asked).toHaveLength(1);
  });

  it('une réponse illisible : dit au journal, et pas de nouvel essai avant six heures', async () => {
    const made = build({ reply: 'Je ne sais pas.' });
    made.tri.turnEnded();
    await made.wait();
    expect(made.log.join(' ')).toContain('illisible');
    made.tri.turnEnded();
    await made.wait();
    expect(made.asked).toHaveLength(1);
    made.clock.now += 3 * 60 * 60_000;
    made.tri.turnEnded();
    await made.wait();
    expect(made.asked).toHaveLength(1);
  });
});
