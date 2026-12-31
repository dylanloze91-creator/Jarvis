import { describe, expect, it } from 'vitest';
import { isWaitingOverdue, waitingDuration, waitingNews, WAITING_OVERDUE_MS } from './waitingNews.js';

describe('nouvelles pendant qu’un modèle lent travaille', () => {
  it('dit ce qui se passe, avec la durée', () => {
    expect(waitingNews({ elapsedMs: 2_000, heavy: true, loaded: false, tool: null })).toBe('Je charge mon grand modèle… (2 s)');
    expect(waitingNews({ elapsedMs: 65_000, heavy: true, loaded: false, tool: null })).toBe('Je charge mon grand modèle… (1 min 05)');
    expect(waitingNews({ elapsedMs: 12_000, heavy: true, loaded: false, tool: 'web_search_current' })).toBe(
      'Je cherche sur Internet… (12 s)',
    );
    expect(waitingNews({ elapsedMs: 90_000, heavy: true, loaded: true, tool: null })).toBe('Je réfléchis… (1 min 30)');
    expect(waitingNews({ elapsedMs: 30_000, heavy: true, loaded: null, tool: null })).toBe('Je travaille… (30 s)');
    expect(waitingNews({ elapsedMs: 20_000, heavy: false, loaded: null, tool: null })).toBe('Je travaille toujours dessus… (20 s)');
    expect(waitingNews({ elapsedMs: 20_000, heavy: false, loaded: null, tool: 'read_file' })).toBe('Je travaille… (20 s)');
  });

  it('au-delà de 3 minutes, il le dit', () => {
    expect(isWaitingOverdue(WAITING_OVERDUE_MS - 1)).toBe(false);
    expect(isWaitingOverdue(WAITING_OVERDUE_MS)).toBe(true);
    expect(waitingNews({ elapsedMs: 250_000, heavy: true, loaded: true, tool: null })).toBe(
      'Ça fait plus de 3 minutes (4 min 10) : je travaille toujours. La réponse s’affichera ici dès qu’elle arrive.',
    );
    expect(waitingNews({ elapsedMs: 200_000, heavy: true, loaded: false, tool: null })).toContain(
      'mon grand modèle est toujours en train de se charger',
    );
    expect(waitingNews({ elapsedMs: 200_000, heavy: false, loaded: null, tool: 'fetch_page' })).toContain(
      'je cherche toujours sur Internet',
    );
  });

  it('jamais un nom de modèle, à l’écran ni à voix haute', () => {
    for (const loaded of [true, false, null]) for (const tool of [null, 'web_search', 'read_file']) for (const elapsedMs of [5_000, 200_000]) expect(waitingNews({ elapsedMs, heavy: true, loaded, tool, readingMinutes: 3 })).not.toMatch(/qwen|\d+b\b/i);
  });

  it('durées', () => {
    expect(waitingDuration(0)).toBe('0 s');
    expect(waitingDuration(59_400)).toBe('59 s');
    expect(waitingDuration(120_000)).toBe('2 min');
  });
});
