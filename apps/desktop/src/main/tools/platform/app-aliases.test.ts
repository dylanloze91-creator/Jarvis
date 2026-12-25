import { describe, expect, it } from 'vitest';
import { findAlias, normalizeAppName } from './app-aliases.js';

describe('noms d’applications tels que Whisper les écrit (banc du 21 décembre)', () => {
  it('« crôme », « discorde », « spot ifaï », « blo de note » trouvent la bonne application', () => {
    expect(findAlias('crôme')?.win).toBe('chrome.exe');
    expect(findAlias('Crôme.')?.win).toBe('chrome.exe');
    expect(findAlias('discorde')?.win).toBe('Discord.exe');
    expect(findAlias('spot ifaï')?.win).toBe('Spotify.exe');
    expect(findAlias('blo de note')?.win).toBe('notepad.exe');
    expect(findAlias('Bloc-notes')?.win).toBe('notepad.exe');
  });

  it('le gestionnaire des tâches (« introuvable » avant le 25 décembre 2026)', () => {
    expect(findAlias('Gestionnaire des tâches')?.win).toBe('taskmgr.exe');
  });

  it('les noms d’avant restent les mêmes', () => {
    expect(findAlias('Google Chrome')?.win).toBe('chrome.exe');
    expect(findAlias('steam')?.win).toBe('steam.exe');
    expect(findAlias('Rover')).toBeUndefined();
    expect(normalizeAppName('  Photoshop  ')).toBe('photoshop');
  });
});
