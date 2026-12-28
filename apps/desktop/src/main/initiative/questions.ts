/**
 * La réponse « oui » ou « non » à une question envoyée sur le téléphone (outils manquants, lot 6).
 *
 * Le jeton voyage dans la notification, par un serveur qui n'est pas à l'utilisateur : il ne vaut que
 * pour **une** question, une seule fois, dix minutes. Il ne fait rien lui-même : un « oui » demande
 * seulement à la page du téléphone d'ouvrir la carte. Rien n'est écrit sur le disque.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { ANSWER_TOKEN, ANSWER_TTL_MS } from '@jarvis/core';

const digest = (token: string): Buffer => createHash('sha256').update(token, 'utf8').digest();

export class AnswerTokens {
  private open: { hash: Buffer; expiresAt: number } | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /** Un jeton neuf ; celui de la question d'avant ne vaut plus rien. */
  issue(): string {
    const token = randomBytes(16).toString('base64url');
    this.open = { hash: digest(token), expiresAt: this.now() + ANSWER_TTL_MS };
    return token;
  }

  /** Ce jeton attend-il encore sa réponse ? Le regarder ne l'use pas (la page, un aperçu de lien). */
  valid(token: string): boolean {
    if (!this.open || !ANSWER_TOKEN.test(token)) return false;
    return timingSafeEqual(this.open.hash, digest(token)) && this.open.expiresAt > this.now();
  }

  /** La réponse arrive : le jeton est usé, quelle qu'elle soit. */
  use(token: string): boolean {
    if (!this.valid(token)) return false;
    this.open = null;
    return true;
  }

  clear(): void {
    this.open = null;
  }
}
