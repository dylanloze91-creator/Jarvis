import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatActivity } from '../developer/task/chatActivity.js';
import { FOREGROUND_SCRIPT } from './foregroundScript.js';
import { GameWatch, type GameWatchDeps } from './gameWatch.js';

/** Écoute simulée : aucun PowerShell, aucun vrai jeu. */
class FakeListener extends EventEmitter {
  stdout = new PassThrough();
  stdin = new PassThrough();
  killed = false;
  kill(): boolean {
    this.killed = true;
    return true;
  }
}
const tick = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));
const GAME = 'D:\\Jeux\\Exemple\\exemple.exe';

let watch: GameWatch | null = null;
afterEach(() => watch?.stop());

function build(extra: Partial<GameWatchDeps> = {}) {
  const calls: string[] = [];
  const log: string[] = [];
  const listeners: FakeListener[] = [];
  let enabled = true;
  watch = new GameWatch({
    enabled: () => enabled,
    folder: () => 'inutile',
    onStart: () => calls.push('ouvert'),
    onEnd: () => calls.push('fini'),
    listen: async () => {
      const listener = new FakeListener();
      listeners.push(listener);
      return listener;
    },
    log: (line) => log.push(line),
    checkMs: 5,
    overMs: 40,
    restartMs: 5,
    ...extra,
  });
  const front = async (pid: number, path: string) => {
    listeners.at(-1)!.stdout.write(`F\t${pid}\t${path}\r\n`);
    await tick();
  };
  const gone = (pid: number) => listeners.at(-1)!.stdout.write(`X\t${pid}\r\n`);
  return { watch, gone, calls, log, listeners, front, turn: (on: boolean) => ((enabled = on), watch!.sync()) };
}

describe('un jeu passe avant tout', () => {
  it('ouvert, puis fermé ; changer de fenêtre n’arrête pas la partie', async () => {
    const { watch: w, gone, calls, log, listeners, front } = build();
    w.sync();
    await tick();
    listeners[0]!.stdout.write(`J\t${GAME}\r\n`);
    await front(10, 'C:\\Windows\\explorer.exe');
    expect(w.playing()).toBe(false);
    await front(20, GAME);
    expect(w.holds()).toBe(true);
    await front(30, 'C:\\Windows\\explorer.exe');
    await tick(60);
    expect(w.holds()).toBe(true);
    expect(calls).toEqual(['ouvert']);
    gone(20);
    await tick(120);
    expect(w.playing()).toBe(false);
    expect(calls).toEqual(['ouvert', 'fini']);
    expect(log.join()).not.toContain('xemple');
  });

  it('un lanceur se ferme, le jeu s’ouvre : une seule partie', async () => {
    const { watch: w, gone, calls, front } = build({ overMs: 400 });
    w.sync();
    await tick();
    await front(1, 'E:\\SteamLibrary\\steamapps\\common\\Exemple\\lanceur.exe');
    gone(1);
    await tick(30);
    await front(2, 'E:\\SteamLibrary\\steamapps\\common\\Exemple\\exemple.exe');
    await tick(30);
    expect(w.playing()).toBe(true);
    expect(calls).toEqual(['ouvert']);
  });

  it('« réponds quand même » vaut pour cette partie seulement', async () => {
    const { watch: w, gone, front } = build();
    w.sync();
    await tick();
    await front(1, 'C:\\XboxGames\\Exemple\\Content\\exemple.exe');
    w.answerAnyway();
    expect([w.playing(), w.holds()]).toEqual([true, false]);
    gone(1);
    await tick(120);
    await front(2, 'C:\\XboxGames\\Exemple\\Content\\exemple.exe');
    expect(w.holds()).toBe(true);
  });

  it('un utilitaire rangé avec les jeux, laissé derrière : la partie finit ; un jeu connu de Windows, réduit : non', async () => {
    const { watch: w, listeners, front } = build({ forgottenMs: 30 });
    w.sync();
    await tick();
    await front(1, 'E:\\SteamLibrary\\steamapps\\common\\Utilitaire\\outil.exe');
    await tick(60);
    expect(w.playing()).toBe(true);
    await front(2, 'C:\\Windows\\explorer.exe');
    await tick(150);
    expect(w.playing()).toBe(false);
    listeners[0]!.stdout.write(`J\t${GAME}\r\n`);
    await front(3, GAME);
    await front(2, 'C:\\Windows\\explorer.exe');
    await tick(150);
    expect(w.playing()).toBe(true);
  });

  it('l’écoute tombe pendant la partie : la nouvelle suit le même jeu', async () => {
    const { watch: w, gone, listeners, front } = build();
    w.sync();
    await tick();
    await front(7, 'C:\\XboxGames\\Exemple\\Content\\exemple.exe');
    listeners[0]!.emit('exit');
    await tick(30);
    expect(w.playing()).toBe(true);
    expect(String(listeners[1]!.stdin.read())).toBe('7\n');
    gone(7);
    await tick(120);
    expect(w.playing()).toBe(false);
  });

  it('Jarvis se ferme pendant la partie : rien ne repart', async () => {
    const { watch: w, calls, front } = build();
    w.sync();
    await tick();
    await front(7, 'C:\\XboxGames\\Exemple\\Content\\exemple.exe');
    const before = calls.length;
    w.quit();
    await tick(120);
    expect(calls).toHaveLength(before);
    expect(w.playing()).toBe(true);
  });

  it('coupé : rien n’est lancé ; décoché pendant une partie : tout revient', async () => {
    const { watch: w, calls, listeners, front, turn } = build();
    turn(false);
    await tick();
    expect(listeners).toHaveLength(0);
    turn(true);
    await tick();
    await front(1, 'C:\\XboxGames\\Exemple\\Content\\exemple.exe');
    turn(false);
    expect(calls).toEqual(['ouvert', 'fini']);
    expect(listeners[0]!.killed).toBe(true);
    expect(w.playing()).toBe(false);
  });

  it('l’écoute tombe : relancée trois fois, puis Jarvis s’en passe et le dit', async () => {
    const { watch: w, listeners, log } = build();
    w.sync();
    await tick();
    for (let round = 0; round < 6; round += 1) {
      listeners.at(-1)!.emit('exit');
      await tick(20);
    }
    expect(listeners).toHaveLength(4);
    expect(log.join()).toContain('dix minutes');
  });

  it('une mission attend la fin de la partie, puis repart', async () => {
    const activity = new ChatActivity();
    activity.hold(true);
    const resumed = vi.fn();
    const waiting = activity.whenIdle(0).then(resumed);
    activity.begin();
    activity.end();
    await tick();
    expect(resumed).not.toHaveBeenCalled();
    activity.hold(false);
    await waiting;
    expect(activity.busy).toBe(false);
  });

  it('le script est constant : aucune valeur de l’extérieur', () => {
    expect(FOREGROUND_SCRIPT).toContain('SetWinEventHook');
    expect(FOREGROUND_SCRIPT).not.toMatch(/\$args|param\(|Invoke-Expression|DownloadString/i);
  });
});
