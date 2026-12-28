import { describe, expect, it } from 'vitest';
import { activeOrchestra } from './agent/orchestra.js';
import { holoActif } from './holo/phrases.js';
import { initiativeOn } from './initiative/etat.js';
import { parseSettings } from './settings.js';

/** Un fichier de réglages de la 5.0.83, valeurs inventées : les blocs et les clés que cette version écrivait. */
const FROM_5083 = {
  provider: 'ollama',
  model: 'qwen2.5:7b',
  baseUrl: 'http://127.0.0.1:11434',
  hotkey: 'Control+Space',
  spotifyClientId: 'client-invente',
  spotifyAskDevice: true,
  speakerFastMode: true,
  speakerVoice: 'local-piper',
  homeLocation: { label: 'Ville inventée', latitude: 1.5, longitude: 2.5 },
  toolPolicies: { apps: 'never', files: 'destructive-only', capture: 'always', shell: 'always' },
  voice: { enabled: true, wakeWord: 'Jarvis', wakeWordSensitivity: 1, ttsProvider: 'piper', ttsVoice: 'fr_FR-siwis-medium', followUpSeconds: 6 },
  developer: { enabled: true, codeModel: 'modele-code', roleModels: { CODER: 'modele-codeur', REVIEWER: 'modele-relecteur' }, chatMissions: true },
  orchestra: {
    enabled: true,
    brain: 'cerveau-choisi',
    teams: { conversation: { model: 'modele-a', place: 'carte' }, code: { model: 'modele-b', place: 'processeur' } },
    outils3d: false,
    cartes: 'separees',
  },
  persona: { enabled: true, style: 'direct', humour: false },
  images: { enabled: true },
  printer: { enabled: true, baseUrl: 'http://192.168.0.9:7125' },
};

describe('mise à jour depuis la 5.0.83', () => {
  const next = parseSettings(FROM_5083);

  it('garde tous les réglages, équipes et modèles compris', () => {
    expect(next).toMatchObject(FROM_5083);
    expect(activeOrchestra(next)?.brain).toBe('cerveau-choisi');
  });

  it('n’allume rien de neuf qui dérange ou qui regarde', () => {
    for (const key of ['yeux', 'holo', 'vx', 'initiative']) expect(next).not.toHaveProperty(key);
    expect(next.printer).not.toHaveProperty('announce');
    expect(initiativeOn(next)).toBe(false);
    expect(holoActif(next, true)).toBe(false);
  });
});
