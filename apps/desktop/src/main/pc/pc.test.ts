import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunResult } from '../tools/platform/exec.js';
import { createPcPort, playingElsewhere, type ClipboardLike } from './port.js';
import { POWER_DELAY_MS, PowerControl } from './power.js';
import { pcVolume, VOLUME_SCRIPT } from './volume.js';

/**
 * Outils manquants, lot 3a. Aucun essai ne touche au vrai PC : Windows, le son, l'arrêt et le
 * presse-papiers sont simulés.
 */
const ran = (result: Partial<RunResult> = {}): RunResult => ({ code: 0, stdout: '', stderr: '', timedOut: false, ...result }) as RunResult;

describe('volume du PC : un script constant, deux arguments', () => {
  it('écrit le script, passe les valeurs en arguments, lit la réponse et efface le fichier', async () => {
    let path = '';
    const out = await pcVolume('regler', 40.4, {
      platform: 'win32',
      runFile: async (script, args) => {
        path = script;
        expect(args).toEqual(['-Action', 'regler', '-Valeur', '40']);
        const written = readFileSync(script, 'utf8');
        expect(written.charCodeAt(0)).toBe(0xfeff);
        expect(written.slice(1).replace(/\r\n/g, '\n')).toBe(VOLUME_SCRIPT.replace(/\r\n/g, '\n'));
        return ran({ stdout: '{"avant":70,"coupeAvant":true,"niveau":40,"coupe":false}\r\n' });
      },
    });
    expect(out).toEqual({ ok: true, state: { avant: 70, coupeAvant: true, niveau: 40, coupe: false } });
    expect(existsSync(path)).toBe(false);
  });

  it('le script ne contient aucune valeur du tour et borne ses deux arguments', () => {
    expect(VOLUME_SCRIPT).toContain("[ValidateSet('lire', 'monter', 'baisser', 'regler', 'couper', 'remettre')]");
    expect(VOLUME_SCRIPT).toContain('[ValidateRange(0, 100)]');
    expect(VOLUME_SCRIPT).not.toMatch(/Invoke-Expression|\biex\b|DownloadString/i);
  });

  it('un échec, un délai ou une réponse illisible se disent', async () => {
    const attempt = (result: Partial<RunResult>) => pcVolume('lire', 0, { platform: 'win32', runFile: async () => ran(result) });
    expect(await attempt({ code: 1, stderr: 'Element not found' })).toEqual({ ok: false, reason: 'Element not found', timedOut: false });
    expect(await attempt({ code: null as never, timedOut: true })).toMatchObject({ ok: false, timedOut: true });
    expect(await attempt({ stdout: 'bonjour' })).toMatchObject({ ok: false });
    expect(await attempt({ stdout: '{"avant":70,"niveau":400}' })).toMatchObject({ ok: false });
    expect(await pcVolume('lire', 0, { platform: 'linux' })).toMatchObject({ ok: false });
  });
});

describe('veille, arrêt, redémarrage : un délai tenu par Jarvis, annulable', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function control(result: Partial<RunResult> = {}) {
    const calls: string[] = [];
    const failures: string[] = [];
    const power = new PowerControl({
      shutdown: async (args) => (calls.push(args.join(' ')), ran(result)),
      suspend: async () => (calls.push('veille'), ran(result)),
      onFailure: (action, reason) => failures.push(`${action} : ${reason}`),
    });
    return { power, calls, failures };
  }

  it('rien avant la fin du délai, puis la commande, sans fermer les applications de force', async () => {
    const { power, calls } = control();
    power.schedule('eteindre');
    expect(power.pending()?.action).toBe('eteindre');
    await vi.advanceTimersByTimeAsync(POWER_DELAY_MS.eteindre - 1);
    expect(calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toEqual(['/s /t 0']);
    expect(power.pending()).toBeNull();
    power.schedule('redemarrer');
    await vi.advanceTimersByTimeAsync(POWER_DELAY_MS.redemarrer);
    power.schedule('veille');
    await vi.advanceTimersByTimeAsync(POWER_DELAY_MS.veille);
    expect(calls).toEqual(['/s /t 0', '/r /t 0', 'veille']);
  });

  it('annulé : rien ne part ; une nouvelle demande remplace la première', async () => {
    const { power, calls } = control();
    expect(power.cancel()).toBeNull();
    power.schedule('eteindre');
    expect(power.cancel()).toBe('eteindre');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls).toEqual([]);
    power.schedule('eteindre');
    power.schedule('redemarrer');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls).toEqual(['/r /t 0']);
  });

  it('un refus de Windows est signalé ; une veille qui dépasse son délai est un réveil, pas un échec', async () => {
    const { power, failures } = control({ code: 5, stderr: 'Accès refusé.' });
    power.schedule('eteindre');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(failures).toEqual(['eteindre : Accès refusé.']);
    const asleep = control({ code: 1, timedOut: true });
    asleep.power.schedule('veille');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asleep.failures).toEqual([]);
  });
});

describe('ce que les outils touchent', () => {
  const clipboard = (parts: Partial<ClipboardLike> = {}): ClipboardLike => ({
    readText: async () => 'bonjour',
    writeText: async () => undefined,
    read: async () => [],
    has: async () => false,
    ...parts,
  });

  it('la musique joue ailleurs que sur ce PC', () => {
    expect(playingElsewhere({ isPlaying: true, deviceName: 'Enceinte du salon', deviceType: 'Speaker' }, 'MON-PC')).toBe('Enceinte du salon');
    expect(playingElsewhere({ isPlaying: true, deviceName: 'MON-PC', deviceType: 'Computer' }, 'MON-PC')).toBeNull();
    expect(playingElsewhere({ isPlaying: true, deviceName: 'mon-pc' }, 'MON-PC')).toBeNull();
    expect(playingElsewhere({ isPlaying: false, deviceName: 'Enceinte du salon' }, 'MON-PC')).toBeNull();
    expect(playingElsewhere(null, 'MON-PC')).toBeNull();
  });

  it('Spotify absent, en panne ou trop lent : on ne sait pas, et le volume du PC n’attend pas', async () => {
    const base = { clipboard: clipboard(), power: new PowerControl(), hostname: 'MON-PC', playbackTimeoutMs: 20 };
    expect(await createPcPort(base).musicElsewhere!()).toBeNull();
    expect(await createPcPort({ ...base, playback: () => null }).musicElsewhere!()).toBeNull();
    expect(await createPcPort({ ...base, playback: async () => Promise.reject(new Error('401')) }).musicElsewhere!()).toBeNull();
    expect(await createPcPort({ ...base, playback: () => new Promise(() => undefined) }).musicElsewhere!()).toBeNull();
    expect(await createPcPort({ ...base, playback: async () => ({ isPlaying: true, deviceName: 'Salon' }) }).musicElsewhere!()).toBe('Salon');
  });

  it('presse-papiers : texte, image, ou contenu marqué secret par un gestionnaire de mots de passe', async () => {
    const read = (parts: Partial<ClipboardLike>) => createPcPort({ clipboard: clipboard(parts), power: new PowerControl(), hostname: 'x' }).clipboard.read();
    expect(await read({})).toEqual({ text: 'bonjour', other: false, secret: false });
    expect(await read({ readText: async () => '', read: async () => [{ types: ['image/png'] }] })).toEqual({ text: '', other: true, secret: false });
    let readCalled = false;
    const secret = await read({
      has: async (format) => format.includes('ExcludeClipboardContentFromMonitorProcessing'),
      readText: async () => ((readCalled = true), 'motdepasse'),
    });
    expect(secret).toEqual({ text: '', other: false, secret: true });
    expect(readCalled).toBe(false);
  });
});
