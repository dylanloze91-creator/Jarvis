import { describe, expect, it } from 'vitest';
import { PIPER_MODEL_ASSETS, PIPER_VOICES_REVISION, PIPER_WINDOWS_BUNDLE_CHECKS, resolvePiperBinaryTarget } from './piperAssets.js';

describe('resolvePiperBinaryTarget', () => {
  it('force win-x64 quand JARVIS_PIPER_TARGET=win-x64 sur Linux', () => {
    expect(resolvePiperBinaryTarget({ platform: 'linux', targetOverride: 'win-x64' })).toBe('win-x64');
  });

  it('prend linux-x64 sur Linux sans override', () => {
    expect(resolvePiperBinaryTarget({ platform: 'linux' })).toBe('linux-x64');
  });

  it('prend win-x64 sur Windows sans override', () => {
    expect(resolvePiperBinaryTarget({ platform: 'win32' })).toBe('win-x64');
  });
});

describe('PIPER_WINDOWS_BUNDLE_CHECKS', () => {
  it('exige piper.exe, les DLL et espeak-ng-data', () => {
    const paths = PIPER_WINDOWS_BUNDLE_CHECKS.map((check) => check.relativePath);
    expect(paths).toContain('bin/win-x64/piper/piper.exe');
    expect(paths).toContain('bin/win-x64/piper/espeak-ng-data/fr_dict');
    expect(paths.some((path) => path.endsWith('.dll'))).toBe(true);
  });
});

describe('adresses des voix Piper', () => {
  it('visent une révision figée du dépôt des voix, jamais la branche main', () => {
    // Fin novembre 2026, le dépôt a remplacé ses voix sur main : un téléchargement neuf n'avait plus
    // l'empreinte attendue et arrêtait la construction. Une révision figée ne change jamais.
    expect(PIPER_VOICES_REVISION).toMatch(/^[0-9a-f]{40}$/);
    for (const voix of PIPER_MODEL_ASSETS) {
      for (const adresse of [voix.onnxUrl, voix.jsonUrl]) {
        expect(adresse).toContain('/resolve/' + PIPER_VOICES_REVISION + '/');
        expect(adresse).not.toContain('/resolve/main/');
      }
      expect(voix.onnxSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(voix.jsonSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
