/**
 * Suivre une impression, lancée par Jarvis ou par quelqu'un d'autre (outils manquants, lot 4). Pur.
 *
 * On donne chaque lecture de l'imprimante à `PrintFollower.see` ; il rend l'événement qui vient de se
 * produire : commencée, en pause, reprise, finie, ratée, annulée. Un seul par changement, jamais deux
 * fois le même. La première lecture ne dit rien : une impression déjà finie avant Jarvis n'est pas une
 * nouvelle. Une imprimante muette (réseau, veille) ne change rien : seule une lecture prête compte.
 *
 * Ce module ne lit rien et n'annonce rien lui-même. Dans l'appli, il ne tourne que si l'utilisateur
 * l'a demandé (`printer.announce`, absent = coupé : `main/imprimante/suivi.ts`).
 */
import type { PrinterReport } from '../quotidien/moonraker.js';
import { printName } from './etat.js';

export const PRINT_EVENTS = ['commencee', 'en-pause', 'reprise', 'finie', 'ratee', 'annulee'] as const;
export type PrintEventKind = (typeof PRINT_EVENTS)[number];

export interface PrintEvent {
  kind: PrintEventKind;
  filename: string;
  /** Secondes d'impression quand l'événement est arrivé. */
  seconds: number;
}

type Seen = 'rien' | 'imprime' | 'pause' | 'finie' | 'ratee' | 'annulee';

function seen(state: string): Seen | null {
  switch (state) {
    case 'printing':
      return 'imprime';
    case 'paused':
      return 'pause';
    case 'complete':
    case 'completed':
      return 'finie';
    case 'cancelled':
      return 'annulee';
    case 'error':
      return 'ratee';
    case 'standby':
      return 'rien';
    default:
      return null;
  }
}

export class PrintFollower {
  private last: { seen: Seen; filename: string; seconds: number } | null = null;

  /** `null` : l'imprimante n'a pas répondu. */
  see(report: PrinterReport | null): PrintEvent | null {
    if (!report) return null;
    const before = this.last;
    const { status } = report;
    if (report.klippy !== 'ready') {
      // Klipper s'arrête en pleine impression : c'est un raté, et il ne le dira plus jamais lui-même.
      const stopped = before && (before.seen === 'imprime' || before.seen === 'pause') && (report.klippy === 'shutdown' || report.klippy === 'error');
      if (!stopped) return null;
      this.last = { ...before, seen: 'ratee' };
      return { kind: 'ratee', filename: before.filename, seconds: before.seconds };
    }
    const now = seen(status.state);
    if (now === null) return null;
    this.last = { seen: now, filename: status.filename, seconds: status.printDuration };
    if (!before) return null;
    const event = (kind: PrintEventKind): PrintEvent => ({
      kind,
      filename: status.filename || before.filename,
      seconds: status.printDuration || before.seconds,
    });
    const running = before.seen === 'imprime' || before.seen === 'pause';
    // Le même travail continue ; un autre fichier, ou une durée revenue en arrière, en est un nouveau.
    const same = running && status.filename === before.filename && status.printDuration >= before.seconds - 1;
    if (now === 'imprime') {
      if (!same) return event('commencee');
      return before.seen === 'pause' ? event('reprise') : null;
    }
    if (now === 'pause') return before.seen === 'imprime' ? event('en-pause') : null;
    // Fini, annulé, raté : seulement si on l'a vue tourner. `standby` ne dit pas comment elle a fini.
    return running && now !== 'rien' ? event(now) : null;
  }
}

/** « 1 h 40 » ; sous cinq minutes, rien : une durée fausse ne sert à personne. */
function during(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 5) return '';
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? ` après ${hours} h ${String(minutes % 60).padStart(2, '0')}` : ` après ${minutes} minutes`;
}

export function printEventSentence(event: PrintEvent): string {
  const file = event.filename ? ` de « ${printName(event.filename)} »` : '';
  switch (event.kind) {
    case 'commencee':
      return `Une impression a commencé${event.filename ? ` : « ${printName(event.filename)} »` : ''}.`;
    case 'en-pause':
      return `L’impression${file} est en pause. Elle attend peut-être quelque chose.`;
    case 'reprise':
      return `L’impression${file} a repris.`;
    case 'finie':
      return `L’impression${file} est finie${during(event.seconds)}.`;
    case 'ratee':
      return `L’impression${file} s’est arrêtée sur une erreur${during(event.seconds)}. Va voir l’imprimante.`;
    case 'annulee':
      return `L’impression${file} a été annulée.`;
  }
}
