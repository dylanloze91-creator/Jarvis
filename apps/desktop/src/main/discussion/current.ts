import { randomId, type ChatDevice, type ConversationStore } from '@jarvis/core';
import type { DiscussionChange } from '../../shared/ipc.js';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

/**
 * La discussion en cours, la même pour le PC, le téléphone, Siri et les enceintes (outils manquants,
 * lot 5a, 25 décembre 2026). Chaque appareil garde sa session (un tour n'annule pas celui d'un autre),
 * mais tous lisent et écrivent la même discussion.
 *
 * - Un message envoyé dans une discussion en fait la discussion en cours.
 * - « Nouvelle discussion », sur n'importe quel appareil, en ouvre une neuve pour tous.
 * - Six heures sans rien dire nulle part : la phrase suivante ouvre une discussion neuve. L'ancienne
 *   reste dans l'historique, entière.
 *
 * Coupée (réglage, ou pas de chef d'orchestre) : personne ne l'interroge, chaque appareil a la sienne.
 */

/** Silence partout au bout duquel la phrase suivante ouvre une discussion neuve. */
export const DISCUSSION_IDLE_MS = 6 * 60 * 60_000;

interface Saved {
  id: string;
  lastAt: number;
}

const parse = jsonParser((value) => {
  const saved = value as Partial<Saved> | null;
  if (!saved || typeof saved.id !== 'string' || !/^[\w-]{1,80}$/.test(saved.id) || typeof saved.lastAt !== 'number') throw new Error('discussion en cours illisible');
  return { id: saved.id, lastAt: saved.lastAt };
});

export class CurrentDiscussion {
  private state: Saved | null = null;
  private loading: Promise<void> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<(change: DiscussionChange) => void>();

  constructor(
    private readonly deps: {
      file: () => string;
      store: Pick<ConversationStore, 'get'>;
      enabled: () => boolean;
      now?: () => number;
      idleMs?: number;
      log?: (line: string) => void;
    },
  ) {}

  /** Instant du dernier changement, où qu'il ait eu lieu (le téléphone demande s'il y a du neuf). */
  changedAt = 0;

  /** La discussion est-elle commune en ce moment ? */
  on(): boolean {
    return this.deps.enabled();
  }

  onChange(listener: (change: DiscussionChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** L'identifiant de la discussion en cours ; une neuve après un long silence. */
  async current(): Promise<string> {
    return (await this.peek()) ?? this.startNew();
  }

  /** La même, sans en ouvrir une : `null` après un long silence, ou si aucune n'a commencé. */
  async peek(): Promise<string | null> {
    await this.load();
    const state = this.state;
    return state && this.now() - state.lastAt <= (this.deps.idleMs ?? DISCUSSION_IDLE_MS) ? state.id : null;
  }

  /** Est-ce la discussion en cours ? Neuve, elle n'a pas encore de fichier : ce n'est pas une discussion perdue. */
  isFresh(id: string): boolean {
    return this.state?.id === id;
  }

  /** « Nouvelle discussion » : une page blanche pour tous. L'ancienne reste dans l'historique. */
  async startNew(from?: ChatDevice): Promise<string> {
    await this.load();
    const id = randomId();
    this.keep({ id, lastAt: this.now() });
    this.tell({ id, what: 'nouvelle', at: this.now(), ...(from ? { from } : {}) });
    return id;
  }

  /** Un tour commence ou finit dans cette discussion : elle est la discussion en cours. */
  async note(id: string, what: 'message' | 'reponse', from?: ChatDevice): Promise<void> {
    await this.load();
    // Une réponse qui arrive après « Nouvelle discussion » ne ramène pas l'ancienne.
    if (what === 'message' || this.state?.id === id) this.keep({ id, lastAt: this.now() });
    this.tell({ id, what, at: this.now(), ...(from ? { from } : {}) });
  }

  /** La discussion a été supprimée de l'historique : la suivante est neuve. */
  async forget(id?: string): Promise<void> {
    await this.load();
    if (this.state && (id === undefined || this.state.id === id)) await this.startNew();
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private load(): Promise<void> {
    this.loading ??= (async () => {
      const read = await readStateFile(this.deps.file(), parse).catch(() => null);
      const saved = read && (read.status === 'ok' || read.status === 'restored') ? read.value : null;
      // Une discussion effacée du disque n'est pas reprise.
      if (saved && (await this.deps.store.get(saved.id).catch(() => null))) this.state = saved;
    })();
    return this.loading;
  }

  private keep(state: Saved): void {
    this.state = state;
    this.writing = this.writing
      .then(() => writeStateFile(this.deps.file(), JSON.stringify(state), { keepBackup: false }))
      .catch((error: unknown) => this.deps.log?.(`[discussion] discussion en cours non notée : ${error instanceof Error ? error.message : String(error)}`));
  }

  /** Attend que l'état soit écrit (essais, fermeture). */
  flush(): Promise<void> {
    return this.writing;
  }

  private tell(change: DiscussionChange): void {
    this.changedAt = change.at;
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch {
        /* un écran qui ne se rafraîchit pas ne coupe pas la discussion */
      }
    }
  }
}
