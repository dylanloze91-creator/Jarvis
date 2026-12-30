import { describe, expect, it } from 'vitest';
import { ClaimGuard, NOT_READ_AFTER_FAILURE, NOT_READ_REPLY } from './claimGuard.js';
import type { AgentEvent } from './agent.js';

/**
 * Carte 04m — après une reprise qui demande une lecture du moment (météo, cours), rien ne sort sans relevé.
 * Relecture du 30/12 : aucun essai ne couvrait ce verrou, et trois réponses de tête passaient. Phrases inventées.
 */
type Step = { say: string; whole?: boolean } | { tool: string; ok: boolean };
function play(steps: Step[], canRetry = false): { shown: string; retry: boolean } {
  const guard = new ClaimGuard({ request: 'quel temps à Lyon, euh non, à Nantes', mustRead: true });
  guard.startHop({ team: 'web', canRetry });
  let shown = '';
  const push = (event: AgentEvent) => {
    for (const out of guard.push(event)) if (out.type === 'assistant_delta') shown += out.delta;
  };
  for (const step of steps) {
    if ('tool' in step) {
      push({ type: 'assistant_message', message: { id: 'm', role: 'assistant', content: '', createdAt: 0, toolCalls: [{ id: 'c', name: step.tool, arguments: {} }] } } as AgentEvent);
      push({ type: 'tool_result', outcome: { id: 'c', name: step.tool, status: step.ok ? 'ok' : 'error', content: step.ok ? 'Relevé : 11 degrés, pluie.' : 'Échec : service injoignable.' } } as unknown as AgentEvent);
    } else {
      if (!step.whole) for (const delta of step.say.split(/(?<= )/u)) push({ type: 'assistant_delta', delta });
      push({ type: 'assistant_message', message: { id: 'a', role: 'assistant', content: step.say, createdAt: 0 } } as AgentEvent);
    }
  }
  return { shown, retry: guard.wantsRetry };
}

describe('une lecture du moment après une reprise : jamais une valeur de tête (carte 04m)', () => {
  it('une réponse de tête : relancée une fois, puis la phrase honnête', () => {
    expect(play([{ say: 'À Nantes il fait 14 degrés avec un grand soleil.' }], true)).toEqual({ shown: '', retry: true });
    expect(play([{ say: 'À Nantes il fait 14 degrés avec un grand soleil.' }]).shown).toBe(NOT_READ_REPLY);
  });
  it.each(['À Nantes il fait 14 degrés avec un grand soleil. Tu veux aussi les prévisions de demain ?', 'Il fait quatorze degrés. Je regarde demain ?', 'Grand soleil à Nantes ! Autre chose ?'])(
    'une valeur suivie d’une question (« %s ») ne sort pas',
    (say) => {
      expect(play([{ say }]).shown).toBe(NOT_READ_REPLY);
    },
  );
  it('une vraie question sans valeur sort telle quelle', () => {
    expect(play([{ say: 'Nantes en Loire-Atlantique, c’est bien ça ?' }]).shown).toBe('Nantes en Loire-Atlantique, c’est bien ça ?');
  });
  it('après un outil en échec : un aveu sort, un aveu suivi d’une valeur non', () => {
    expect(play([{ tool: 'web_search', ok: false }, { say: 'Je n’ai pas pu joindre le service.' }]).shown).toBe('Je n’ai pas pu joindre le service.');
    expect(play([{ tool: 'web_search', ok: false }, { say: 'Je n’ai pas pu joindre le service, mais en décembre il fait environ 8 degrés à Nantes.' }]).shown).toBe(NOT_READ_AFTER_FAILURE);
  });
  it('une recherche dans la mémoire réussie ne lève pas le verrou ; un relevé, oui', () => {
    expect(play([{ tool: 'search_jarvis_memory', ok: true }, { say: 'À Nantes il fait 14 degrés.' }]).shown).not.toContain('14');
    expect(play([{ tool: 'web_search', ok: true }, { say: 'À Nantes il fait 11 degrés, il pleut.' }]).shown).toBe('À Nantes il fait 11 degrés, il pleut.');
  });
  it('un message arrivé d’un bloc, sans morceaux, est jugé pareil', () => {
    expect(play([{ say: 'À Nantes il fait 14 degrés.', whole: true }]).shown).toBe(NOT_READ_REPLY);
    expect(play([{ say: 'Quelle ville, exactement ?', whole: true }]).shown).toBe('Quelle ville, exactement ?');
  });
});
