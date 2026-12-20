import { describe, expect, it } from 'vitest';
import { parseSettings } from '../settings.js';
import { speakerWarmupRequests } from '../speaker/warmup.js';
import { ollamaLoadOptions } from '../vitesse/options.js';
import { modelsToCheck } from '../health/models.js';
import {
  activeOrchestra,
  activeRouter,
  applyBrainChoice,
  orchestraProviderConfig,
  QWEN4_DEFAULT_MODEL,
  qwen4ModelOf,
  SUGGESTED_ORCHESTRA,
  teamAssignment,
  usesQwen4,
} from './orchestra.js';

const current = {
  enabled: true,
  brain: 'qwen2.5:7b',
  teams: { ...SUGGESTED_ORCHESTRA.teams },
  router: { model: 'jarvis-trieur:latest', place: 'carte' as const },
};

describe('choix du cerveau (7B actuel ou Qwen 4)', () => {
  it('sans choix ou « actuel » : les réglages d’avant, le même objet', () => {
    expect(applyBrainChoice(current)).toBe(current);
    const actuel = { ...current, cerveau: 'actuel' as const };
    expect(applyBrainChoice(actuel)).toBe(actuel);
    expect(applyBrainChoice(undefined)).toBeUndefined();
    const config = activeOrchestra({ provider: 'ollama', orchestra: current });
    expect(config?.brain).toBe('qwen2.5:7b');
    expect(teamAssignment(config!, 'musique')).toEqual({ model: 'qwen2.5:3b', place: 'processeur' });
    expect(activeRouter({ provider: 'ollama', orchestra: current })?.model).toBe('jarvis-trieur:latest');
  });

  it('Qwen 4 : cerveau et toutes les équipes = Qwen 4 sur la carte, pas de trieur', () => {
    const orchestra = { ...current, cerveau: 'qwen4' as const };
    const config = activeOrchestra({ provider: 'ollama', orchestra });
    expect(config?.brain).toBe(QWEN4_DEFAULT_MODEL);
    for (const team of ['conversation', 'musique', 'memoire', 'code', 'pc'] as const) {
      expect(teamAssignment(config!, team)).toEqual({ model: QWEN4_DEFAULT_MODEL, place: 'carte' });
    }
    expect(activeRouter({ provider: 'ollama', orchestra })).toBeNull();
    expect(usesQwen4(orchestra)).toBe(true);
    expect(usesQwen4({ ...orchestra, enabled: false })).toBe(false);
  });

  it('Qwen 4 avec une autre étiquette (autre compression)', () => {
    const orchestra = { ...current, cerveau: 'qwen4' as const, qwen4Model: ' qwen4-ud:iq4xs ' };
    expect(qwen4ModelOf(orchestra)).toBe('qwen4-ud:iq4xs');
    expect(activeOrchestra({ provider: 'ollama', orchestra })?.brain).toBe('qwen4-ud:iq4xs');
    expect(qwen4ModelOf({ qwen4Model: '  ' })).toBe(QWEN4_DEFAULT_MODEL);
  });

  it('orchestre coupé ou autre fournisseur : rien, même avec Qwen 4 choisi', () => {
    expect(activeOrchestra({ provider: 'ollama', orchestra: { ...current, enabled: false, cerveau: 'qwen4' } })).toBeNull();
    expect(activeOrchestra({ provider: 'openai', orchestra: { ...current, cerveau: 'qwen4' } })).toBeNull();
  });

  it('Qwen 4 : réflexion coupée, mêmes options que le cerveau d’avant', () => {
    const config = orchestraProviderConfig({}, QWEN4_DEFAULT_MODEL, 'carte', true);
    expect(config.ollama).toEqual({ keepAlive: '30m', think: false, recoverToolCalls: true });
    expect(orchestraProviderConfig({}, 'qwen2.5:7b', 'carte', true).ollama?.think).toBeUndefined();
  });

  it('le réglage est lu dans settings.json ; une valeur inconnue fait retomber le seul bloc orchestre', () => {
    const settings = parseSettings({ provider: 'ollama', orchestra: { ...current, cerveau: 'qwen4' } });
    expect(settings.orchestra?.cerveau).toBe('qwen4');
    expect(parseSettings({}).orchestra).toBeUndefined();
    const wrong = parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: { ...current, cerveau: 'gpt' } });
    expect(wrong.orchestra).toBeUndefined();
    expect(wrong.model).toBe('qwen2.5:3b');
  });

  it('préchauffage des enceintes, options de chargement et bilan de santé suivent le choix', () => {
    const base = parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: { ...current, cerveau: 'qwen4' } });
    expect(speakerWarmupRequests({ ...base, speakerKeepAwake: true }).map((request) => request.model)).toEqual([
      QWEN4_DEFAULT_MODEL,
    ]);
    expect(ollamaLoadOptions(base, QWEN4_DEFAULT_MODEL)).toEqual({ num_ctx: 8192 });
    const names = modelsToCheck(base).map((duty) => duty.name);
    expect(names).toContain(QWEN4_DEFAULT_MODEL);
    expect(names).not.toContain('jarvis-trieur:latest');
    expect(names).not.toContain('qwen3.5:4b');
    const before = parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: current });
    expect(speakerWarmupRequests({ ...before, speakerKeepAwake: true }).map((request) => request.model)).toEqual([
      'jarvis-trieur:latest',
      'qwen2.5:7b',
    ]);
  });
});
