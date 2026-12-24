import { describe, expect, it } from 'vitest';
import { buildAuditEntry } from '../audit/log.js';
import { createMessage, type ToolCallOutcome } from '../types.js';
import { PRIVATE_CONTENT_PLACEHOLDER, sealPrivateMessages, withoutPrivateTurns } from './privateTurns.js';

describe('contenu privé d’un tour (presse-papiers)', () => {
  const talk = [
    createMessage('user', 'bonjour'),
    createMessage('assistant', 'Bonjour.'),
    createMessage('user', 'qu’est-ce que j’ai copié ?'),
    createMessage('tool', 'code du portail 4821', { toolName: 'presse_papiers_lire', toolStatus: 'ok', private: true }),
    createMessage('assistant', 'Le code du portail, 4821.'),
    createMessage('user', 'merci'),
    createMessage('assistant', 'De rien.'),
  ];

  it('l’historique garde la réponse, pas le texte lu ; rien d’autre ne change', () => {
    const sealed = sealPrivateMessages(talk);
    expect(sealed.map((message) => message.content)).toEqual([
      'bonjour',
      'Bonjour.',
      'qu’est-ce que j’ai copié ?',
      PRIVATE_CONTENT_PLACEHOLDER,
      'Le code du portail, 4821.',
      'merci',
      'De rien.',
    ]);
    expect(sealed.map((message) => message.private)).toEqual([undefined, undefined, undefined, true, true, undefined, undefined]);
    expect(sealed[0]).toBe(talk[0]);
    // Relu d'un fichier déjà enregistré : même résultat.
    expect(sealPrivateMessages(sealed)).toEqual(sealed);
  });

  it('ni la mémoire ni l’apprentissage ne voient ce tour, les autres si', () => {
    const kept = withoutPrivateTurns(sealPrivateMessages(talk)).map((message) => message.content);
    expect(kept).toEqual(['bonjour', 'Bonjour.', 'merci', 'De rien.']);
    expect(withoutPrivateTurns(talk.slice(0, 2))).toEqual(talk.slice(0, 2));
  });

  it('le journal d’audit ne garde pas le contenu', () => {
    const outcome: ToolCallOutcome = {
      callId: 'a',
      name: 'presse_papiers_lire',
      arguments: {},
      category: null,
      status: 'ok',
      decision: 'auto',
      content: 'code du portail 4821',
      durationMs: 3,
      private: true,
    } as ToolCallOutcome;
    expect(JSON.stringify(buildAuditEntry(outcome))).not.toContain('4821');
    expect(buildAuditEntry(outcome).resultSummary).toBe('(contenu non noté)');
    expect(buildAuditEntry({ ...outcome, private: undefined }).resultSummary).toBe('code du portail 4821');
  });
});
