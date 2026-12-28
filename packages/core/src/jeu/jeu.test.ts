import { describe, expect, it } from 'vitest';
import { answersAnyway, gameHolds, isGame, readForegroundLine } from './jeu.js';

const KNOWN = new Set(['d:\\jeux\\course\\course.exe', 'c:\\program files (x86)\\steam\\steamapps\\common\\blender\\blender.exe']);

describe('reconnaître un jeu', () => {
  it('la liste de Windows et les dossiers des boutiques', () => {
    for (const path of [
      'D:\\Jeux\\Course\\Course.exe', 'E:\\SteamLibrary\\steamapps\\common\\Exemple\\bin\\exemple.exe', 'C:\\XboxGames\\Exemple\\Content\\exemple.exe',
      'C:\\Program Files\\Epic Games\\Exemple\\Binaries\\Win64\\Exemple.exe', 'E:\\Riot Games\\Exemple\\exemple.exe', 'E:/SteamLibrary/steamapps/common/Exemple/exemple.exe',
    ])
      expect(isGame(path, KNOWN), path).toBe(true);
  });

  it('ni les logiciels, ni les boutiques, ni Jarvis', () => {
    for (const path of [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Windows\\explorer.exe', 'C:\\Program Files (x86)\\Steam\\steam.exe', 'C:\\Users\\moi\\Jarvis\\Jarvis.exe',
      'C:\\Program Files\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe', 'C:\\Program Files\\Epic Games\\UE_5.4\\Engine\\Binaries\\Win64\\UnrealEditor.exe', 'E:\\Riot Games\\Riot Client\\RiotClientServices.exe',
      'E:\\SteamLibrary\\steamapps\\common\\wallpaper_engine\\wallpaper64.exe', 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Blender\\blender.exe',
      'E:\\SteamLibrary\\steamapps\\common\\Exemple\\UnityCrashHandler64.exe', 'D:\\Jeux\\Course\\notice.pdf', '',
    ])
      expect(isGame(path, KNOWN), path).toBe(false);
  });

  it('lit les lignes de l’écoute, et ignore le reste', () => {
    expect(readForegroundLine('J\tD:\\Jeux\\Été\\Course.exe\r')).toEqual({ kind: 'known', path: 'd:\\jeux\\été\\course.exe' });
    expect(readForegroundLine('F\t1234\tC:\\Windows\\explorer.exe')).toEqual({ kind: 'front', pid: 1234, path: 'c:\\windows\\explorer.exe' });
    expect(readForegroundLine('X\t1234')).toEqual({ kind: 'gone', pid: 1234 });
    for (const line of ['', 'X\t', 'X\tabc', 'F\t0\tC:\\a.exe', 'F\tabc\tC:\\a.exe', 'F\t12', 'J', 'autre chose']) expect(readForegroundLine(line), line).toBeNull();
  });
});

describe('pendant la partie', () => {
  it('seul le modèle qui parle, sur la petite carte, peut servir', () => {
    expect(gameHolds('parole', true)).toBe(false);
    expect(gameHolds('parole', false)).toBe(true);
    expect(gameHolds('tete', true)).toBe(true);
    expect(gameHolds('tete', false)).toBe(true);
  });

  it('« réponds quand même »', () => {
    for (const text of ['Réponds quand même', 'réponds quand même.', 'Jarvis, réponds-moi quand même', 'Vas-y quand même', 'Tu peux répondre quand même', 'Non, réponds quand même s’il te plaît', 'Fais-le quand même']) expect(answersAnyway(text), text).toBe(true);
    for (const text of ['Il a répondu quand même', 'Réponds à Paul quand même', 'Quand même !', 'Ajoute du lait quand même', 'Réponds']) expect(answersAnyway(text), text).toBe(false);
  });
});
