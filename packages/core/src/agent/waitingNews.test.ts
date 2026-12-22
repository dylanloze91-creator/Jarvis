import { describe, expect, it } from 'vitest';
import { heavyModelLabel, isWaitingOverdue, waitingDuration, waitingNews, WAITING_OVERDUE_MS } from './waitingNews.js';

describe('nouvelles pendant qu’un modèle lent travaille', () => {
  it('dit ce qui se passe, avec la durée', () => {
    expect(waitingNews({ elapsedMs: 2_000, label: 'Qwen 4', loaded: false, tool: null })).toBe('Je charge Qwen 4… (2 s)');
    expect(waitingNews({ elapsedMs: 65_000, label: 'Qwen 4', loaded: false, tool: null })).toBe('Je charge Qwen 4… (1 min 05)');
    expect(waitingNews({ elapsedMs: 12_000, label: 'Qwen 4', loaded: false, tool: 'web_search_current' })).toBe(
      'Je cherche sur Internet… (12 s)',
    );
    expect(waitingNews({ elapsedMs: 90_000, label: 'Qwen 4', loaded: true, tool: null })).toBe('Qwen 4 réfléchit… (1 min 30)');
    expect(waitingNews({ elapsedMs: 30_000, label: 'Qwen 4', loaded: null, tool: null })).toBe('Qwen 4 travaille… (30 s)');
    expect(waitingNews({ elapsedMs: 20_000, label: null, loaded: null, tool: null })).toBe('Je travaille toujours dessus… (20 s)');
    expect(waitingNews({ elapsedMs: 20_000, label: null, loaded: null, tool: 'read_file' })).toBe('Je travaille… (20 s)');
  });

  it('au-delà de 3 minutes, il le dit', () => {
    expect(isWaitingOverdue(WAITING_OVERDUE_MS - 1)).toBe(false);
    expect(isWaitingOverdue(WAITING_OVERDUE_MS)).toBe(true);
    expect(waitingNews({ elapsedMs: 250_000, label: 'Qwen 4', loaded: true, tool: null })).toBe(
      'Ça fait plus de 3 minutes (4 min 10) : Qwen 4 travaille toujours. La réponse s’affichera ici dès qu’elle arrive.',
    );
    expect(waitingNews({ elapsedMs: 200_000, label: 'Qwen 4', loaded: false, tool: null })).toContain(
      'Qwen 4 est toujours en train de se charger',
    );
    expect(waitingNews({ elapsedMs: 200_000, label: null, loaded: null, tool: 'fetch_page' })).toContain(
      'Jarvis cherche toujours sur Internet',
    );
  });

  it('durées et nom du modèle', () => {
    expect(waitingDuration(0)).toBe('0 s');
    expect(waitingDuration(59_400)).toBe('59 s');
    expect(waitingDuration(120_000)).toBe('2 min');
    expect(heavyModelLabel('qwen4:35b-a3b')).toBe('Qwen 4');
    expect(heavyModelLabel('qwen3.5:9b')).toBe('Qwen 3.5');
    expect(heavyModelLabel('mistral:7b')).toBe('mistral:7b');
  });
});
