/**
 * Suivre les impressions, lancées par Jarvis ou par quelqu'un d'autre (outils manquants, lot 4).
 *
 * **Coupé tant que l'utilisateur ne l'a pas demandé** (`printer.announce`, absent = coupé) : aucune
 * minuterie, aucune lecture de l'imprimante. Allumé : une lecture toutes les 30 s, plus rare quand elle
 * est éteinte. Ce que `PrintFollower` voit part aux écouteurs (`onEvent`) ; les nouvelles qui
 * intéressent quelqu'un qui n'est pas devant l'imprimante passent par les canaux des rappels.
 */
import { printEventSentence, PrintFollower, type Announcement, type PrintEvent, type PrintEventKind, type PrinterReport } from '@jarvis/core';

export const PRINT_WATCH_MS = 30_000;
/** Imprimante éteinte : elle ne va pas finir une pièce. */
export const PRINT_WATCH_OFF_MS = 120_000;

/** Commencée, reprise, annulée : quelqu'un vient de le faire, il le sait déjà. */
const TOLD: ReadonlySet<PrintEventKind> = new Set(['finie', 'ratee', 'en-pause']);
const TITLES: Record<PrintEventKind, string> = {
  commencee: 'Impression commencée',
  'en-pause': 'Impression en pause',
  reprise: 'Impression reprise',
  finie: 'Impression finie',
  ratee: 'Impression arrêtée',
  annulee: 'Impression annulée',
};

export interface PrintWatchDeps {
  /** Le réglage, relu à chaque tour : le couper arrête tout. */
  enabled(): boolean;
  /** Lit l'imprimante. Lève si elle ne répond pas. */
  read(): Promise<PrinterReport>;
  /** Les canaux des rappels (fenêtre, enceintes, téléphone). */
  announce(announcement: Announcement): void;
  now?(): number;
  setTimer?(work: () => void, ms: number): unknown;
  clearTimer?(timer: unknown): void;
}

/** L'annonce d'un événement, dans la forme des rappels ; `null` : cet événement ne se dit pas. */
export function printAnnouncement(event: PrintEvent, now: number): Announcement | null {
  if (!TOLD.has(event.kind)) return null;
  const text = printEventSentence(event);
  return {
    reminder: { id: `impression-${now.toString(36)}`, kind: 'rappel', text: text.slice(0, 200), createdAt: now, dueAt: now, state: 'fini', firedAt: now, rings: 1 },
    text,
    title: TITLES[event.kind],
    missed: false,
    repeat: 0,
  };
}

export class PrintWatch {
  private timer: unknown = null;
  private follower = new PrintFollower();
  private readonly listeners = new Set<(event: PrintEvent) => void>();
  private running = false;

  constructor(private readonly deps: PrintWatchDeps) {}

  /** Toutes les nouvelles, annoncées ou non. Rend de quoi se désabonner. */
  onEvent(listener: (event: PrintEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get active(): boolean {
    return this.running;
  }

  /** Suit le réglage : à appeler au démarrage et après chaque enregistrement. */
  sync(): void {
    if (!this.deps.enabled()) return this.stop();
    if (this.running) return;
    this.running = true;
    this.follower = new PrintFollower();
    this.arm(0);
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) (this.deps.clearTimer ?? ((timer) => clearTimeout(timer as NodeJS.Timeout)))(this.timer);
    this.timer = null;
  }

  private arm(ms: number): void {
    this.timer = (this.deps.setTimer ?? ((work, after) => setTimeout(work, after)))(() => void this.tick(), ms);
  }

  private async tick(): Promise<void> {
    this.timer = null;
    const report = await this.deps.read().catch(() => null);
    if (!this.running) return;
    if (!this.deps.enabled()) return this.stop();
    const event = this.follower.see(report);
    if (event) {
      for (const listener of this.listeners) {
        try {
          listener(event);
        } catch {
          // Un écouteur en échec ne coupe ni les autres ni le suivi.
        }
      }
      const announcement = printAnnouncement(event, (this.deps.now ?? Date.now)());
      if (announcement) this.deps.announce(announcement);
    }
    this.arm(report?.klippy === 'ready' ? PRINT_WATCH_MS : PRINT_WATCH_OFF_MS);
  }
}
