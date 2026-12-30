import { describe, expect, it } from 'vitest';
import { suiteEnv } from './suites.js';

describe('environnement des séries de tests', () => {
  it('l’étiquette d’un Jarvis d’essai ne passe pas aux tests, le reste passe', () => {
    const env = suiteEnv({ PATH: 'p', JARVIS_ESSAI: '1', JARVIS_ESSAI_DIR: 'd', Jarvis_Essai_Reprendre: '1', JARVIS_LAB_REAL: '0' });
    expect(env).toEqual({ PATH: 'p', JARVIS_LAB_REAL: '0', CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' });
  });

  it('l’environnement de Jarvis lui-même n’est pas modifié', () => {
    const env = { JARVIS_ESSAI: '1' };
    suiteEnv(env);
    expect(env).toEqual({ JARVIS_ESSAI: '1' });
  });
});
