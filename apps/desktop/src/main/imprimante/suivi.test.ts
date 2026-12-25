import { describe, expect, it, vi } from 'vitest';
import type { Announcement } from '@jarvis/core';
import { FakeMoonraker } from '../../../../../packages/core/src/quotidien/fakeMoonraker.testkit.js';
import { printerClient } from './port.js';
import { PRINT_WATCH_MS, PRINT_WATCH_OFF_MS, PrintWatch } from './suivi.js';

/** Fausse imprimante, faux temps : la minuterie est jouée à la main. */
function setup(on = true) {
  const fake = new FakeMoonraker();
  const state = { on, said: [] as Announcement[], events: [] as string[], delays: [] as number[], work: null as (() => void) | null };
  const watch = new PrintWatch({
    enabled: () => state.on,
    read: () => printerClient({}, fake.fetch)!.report(),
    announce: (announcement) => state.said.push(announcement),
    now: () => 1,
    setTimer: (work, ms) => (state.delays.push(ms), (state.work = work), 1),
    clearTimer: () => (state.work = null),
  });
  watch.onEvent((event) => state.events.push(event.kind));
  const next = async () => {
    const work = state.work;
    const armed = state.delays.length;
    state.work = null;
    work?.();
    await vi.waitFor(() => expect(state.delays.length > armed || !watch.active).toBe(true));
  };
  return { fake, state, watch, next };
}

describe('suivi des impressions', () => {
  it('coupé (le réglage absent) : aucune minuterie, aucune lecture', () => {
    const { fake, state, watch } = setup(false);
    watch.sync();
    expect(watch.active).toBe(false);
    expect(state.delays).toEqual([]);
    expect(fake.calls).toEqual([]);
  });

  it('allumé : une impression lancée par quelqu’un d’autre, sa pause et sa fin', async () => {
    const { fake, state, watch, next } = setup();
    watch.sync();
    await next();
    fake.status = { ...fake.status, state: 'printing', filename: 'synthetique-test.gcode', printDuration: 5 };
    await next();
    fake.status = { ...fake.status, state: 'paused', printDuration: 60 };
    await next();
    fake.status = { ...fake.status, state: 'complete', printDuration: 3700 };
    await next();
    await next();
    expect(state.events).toEqual(['commencee', 'en-pause', 'finie']);
    expect(state.said.map((said) => [said.title, said.text])).toEqual([
      ['Impression en pause', 'L’impression de « synthetique-test » est en pause. Elle attend peut-être quelque chose.'],
      ['Impression finie', 'L’impression de « synthetique-test » est finie après 1 h 02.'],
    ]);
    expect(state.said[0]).toMatchObject({ missed: false, repeat: 0, reminder: { kind: 'rappel', state: 'fini' } });
    expect(fake.calls.every((call) => call === 'GET /printer/objects/query')).toBe(true);
    expect(state.delays.at(-1)).toBe(PRINT_WATCH_MS);
  });

  it('éteinte : une lecture plus rare ; le réglage coupé arrête tout', async () => {
    const { fake, state, watch, next } = setup();
    fake.stopped = true;
    watch.sync();
    await next();
    expect(state.delays.at(-1)).toBe(PRINT_WATCH_OFF_MS);
    state.on = false;
    watch.sync();
    expect(watch.active).toBe(false);
    expect(state.work).toBeNull();
  });
});
