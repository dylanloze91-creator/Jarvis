import { describe, expect, it } from 'vitest';
import type { KlippyState, PrinterReport } from '../quotidien/moonraker.js';
import { PrintFollower, printEventSentence } from './suivi.js';

const at = (state: string, printDuration = 0, filename = 'synthetique-test.gcode', klippy: KlippyState = 'ready'): PrinterReport => ({
  klippy,
  status: { state, filename, progress: 0.5, printDuration, totalDuration: printDuration, bed: 60, bedTarget: 60, extruder: 215, extruderTarget: 215 },
});

function run(...reports: (PrinterReport | null)[]): (string | null)[] {
  const follower = new PrintFollower();
  return reports.map((report) => follower.see(report)?.kind ?? null);
}

describe('suivre une impression, lancée par n’importe qui', () => {
  it('commencée, en pause, reprise, finie : une fois chacune', () => {
    expect(run(at('standby', 0, ''), at('printing', 1), at('printing', 60), at('paused', 90), at('paused', 90), at('printing', 95), at('complete', 200), at('complete', 200))).toEqual([
      null, 'commencee', null, 'en-pause', null, 'reprise', 'finie', null,
    ]);
  });

  it('une impression déjà en cours ou déjà finie à l’ouverture de Jarvis n’est pas une nouvelle', () => {
    expect(run(at('complete', 500), at('complete', 500))).toEqual([null, null]);
    expect(run(at('printing', 500), at('complete', 900))).toEqual([null, 'finie']);
  });

  it('annulée, ratée, puis la même pièce relancée', () => {
    expect(run(at('printing', 10), at('cancelled', 20), at('printing', 1))).toEqual([null, 'annulee', 'commencee']);
    expect(run(at('printing', 10), at('error', 20))).toEqual([null, 'ratee']);
  });

  it('Klipper s’arrête en pleine impression : ratée, une seule fois', () => {
    expect(run(at('printing', 700), at('standby', 0, '', 'shutdown'), at('standby', 0, '', 'error'), at('standby', 0, ''))).toEqual([null, 'ratee', null, null]);
  });

  it('une lecture manquée, un redémarrage de Klipper au repos : rien', () => {
    expect(run(at('printing', 10), null, at('printing', 60), at('complete', 90))).toEqual([null, null, null, 'finie']);
    expect(run(at('complete', 90), at('standby', 0, '', 'error'), at('standby', 0, ''))).toEqual([null, null, null]);
  });

  it('les phrases', () => {
    expect(printEventSentence({ kind: 'finie', filename: 'synthetique-test.gcode', seconds: 6000 })).toBe('L’impression de « synthetique-test » est finie après 1 h 40.');
    expect(printEventSentence({ kind: 'ratee', filename: '', seconds: 30 })).toBe('L’impression s’est arrêtée sur une erreur. Va voir l’imprimante.');
  });
});
