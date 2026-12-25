import {
  deriveTitle,
  randomId,
  type ChatMessage,
  type Conversation,
  type ConversationSummary,
} from '../types.js';

/**
 * Persistance de l'historique. L'implémentation concrète dépend de la
 * plateforme (fichier JSON sur le bureau, stockage natif sur mobile), d'où
 * cette interface dans le cœur agnostique.
 */
export interface ConversationStore {
  list(): Promise<ConversationSummary[]>;
  get(id: string): Promise<Conversation | null>;
  save(conversation: Conversation): Promise<void>;
  /**
   * Relit la discussion, la change et l'enregistre **sans que rien ne s'intercale** (un verrou par
   * discussion) : le seul moyen de modifier une discussion que deux appareils partagent. `change` reçoit
   * la version enregistrée (`null` : pas encore de fichier) ; il rend `null` pour ne rien écrire.
   * Rend la discussion telle qu'elle est après.
   */
  update(id: string, change: (stored: Conversation | null) => Conversation | null): Promise<Conversation | null>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export function newConversation(messages: ChatMessage[] = []): Conversation {
  const now = Date.now();
  return {
    id: randomId(),
    title: deriveTitle(messages),
    createdAt: now,
    updatedAt: now,
    messages,
  };
}

/**
 * La base d'une écriture quand la discussion n'a pas (ou plus) de fichier. Neuve : elle-même, vide. Déjà
 * remplie en mémoire : elle a été **supprimée pendant le tour**, et ses anciens messages, son résumé et
 * son titre ne reviennent pas avec la réponse.
 */
export function withoutPast(conversation: Conversation): Conversation {
  if (conversation.messages.length === 0) return conversation;
  const { recap: _recap, remembered: _remembered, ...rest } = conversation;
  return { ...rest, title: 'Nouvelle conversation', messages: [] };
}

export function withMessages(conversation: Conversation, messages: ChatMessage[]): Conversation {
  return {
    ...conversation,
    messages,
    title:
      conversation.title === 'Nouvelle conversation' ? deriveTitle(messages) : conversation.title,
    updatedAt: Date.now(),
  };
}

export function summarize(conversation: Conversation): ConversationSummary {
  return {
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    messageCount: conversation.messages.filter((m) => m.role === 'user' || m.role === 'assistant')
      .length,
  };
}

export class InMemoryConversationStore implements ConversationStore {
  private readonly conversations = new Map<string, Conversation>();

  async list(): Promise<ConversationSummary[]> {
    return [...this.conversations.values()]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(summarize);
  }

  async get(id: string): Promise<Conversation | null> {
    return this.conversations.get(id) ?? null;
  }

  async save(conversation: Conversation): Promise<void> {
    this.conversations.set(conversation.id, conversation);
  }

  async update(id: string, change: (stored: Conversation | null) => Conversation | null): Promise<Conversation | null> {
    // Lecture, changement et écriture d'un seul tenant : aucun `await` entre les deux.
    const stored = this.conversations.get(id) ?? null;
    const next = change(stored);
    if (next) await this.save(next);
    return next ?? stored;
  }

  async remove(id: string): Promise<void> {
    this.conversations.delete(id);
  }

  async clear(): Promise<void> {
    this.conversations.clear();
  }
}
