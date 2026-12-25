/**
 * Volume du PC (outils manquants, lot 3a, 24 décembre 2026) : la sortie audio par défaut de Windows,
 * par son interface audio (`IAudioEndpointVolume`). Aucune dépendance native : un script PowerShell
 * **constant**, écrit dans un fichier temporaire et lancé par `-File`, comme la voix des enceintes
 * (`speaker/synth.ts`). Les deux seules valeurs, l'action et un nombre, lui sont passées en arguments.
 *
 * Mesuré le 24 décembre 2026 sur le PC de l'utilisateur : 0,6 à 1,2 s par appel (lecture).
 */
import { randomBytes } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPowerShellFile } from '../speaker/synth.js';
import type { RunOptions, RunResult } from '../tools/platform/exec.js';

export const VOLUME_ACTIONS = ['lire', 'monter', 'baisser', 'regler', 'couper', 'remettre'] as const;
export type VolumeAction = (typeof VOLUME_ACTIONS)[number];

/** Ce que Windows dit, avant et après : la réponse vient de la relecture, jamais de l'ordre donné. */
export interface VolumeState {
  avant: number;
  coupeAvant: boolean;
  niveau: number;
  coupe: boolean;
}

export type VolumeOutcome = { ok: true; state: VolumeState } | { ok: false; reason: string; timedOut: boolean };

const TIMEOUT_MS = 15_000;

/** Constant : rien n'entre dans ce texte. `[ValidateSet]` et `[ValidateRange]` refusent le reste. */
export const VOLUME_SCRIPT = `param([Parameter(Mandatory = $true)][ValidateSet('lire', 'monter', 'baisser', 'regler', 'couper', 'remettre')][string]$Action, [ValidateRange(0, 100)][int]$Valeur = 10)
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  void RegisterControlChangeNotify(IntPtr notify);
  void UnregisterControlChangeNotify(IntPtr notify);
  void GetChannelCount(out uint count);
  void SetMasterVolumeLevel(float decibels, ref Guid context);
  void SetMasterVolumeLevelScalar(float level, ref Guid context);
  void GetMasterVolumeLevel(out float decibels);
  void GetMasterVolumeLevelScalar(out float level);
  void SetChannelVolumeLevel(uint channel, float decibels, ref Guid context);
  void SetChannelVolumeLevelScalar(uint channel, float level, ref Guid context);
  void GetChannelVolumeLevel(uint channel, out float decibels);
  void GetChannelVolumeLevelScalar(uint channel, out float level);
  void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
  void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  void Activate(ref Guid iid, uint context, IntPtr parameters, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  void EnumAudioEndpoints(int flow, uint mask, out IntPtr devices);
  void GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumerator { }
public static class JarvisVolume {
  static IAudioEndpointVolume Endpoint() {
    IMMDevice device;
    ((IMMDeviceEnumerator)new MMDeviceEnumerator()).GetDefaultAudioEndpoint(0, 1, out device);
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object instance;
    device.Activate(ref iid, 23, IntPtr.Zero, out instance);
    return (IAudioEndpointVolume)instance;
  }
  public static int Level() { float level; Endpoint().GetMasterVolumeLevelScalar(out level); return (int)Math.Round(level * 100); }
  public static bool Muted() { bool muted; Endpoint().GetMute(out muted); return muted; }
  public static void Set(int level) { Guid none = Guid.Empty; Endpoint().SetMasterVolumeLevelScalar(level / 100f, ref none); }
  public static void Mute(bool muted) { Guid none = Guid.Empty; Endpoint().SetMute(muted, ref none); }
}
'@
$avant = [JarvisVolume]::Level()
$coupeAvant = [JarvisVolume]::Muted()
switch ($Action) {
  'monter' { [JarvisVolume]::Set([Math]::Min(100, $avant + $Valeur)); [JarvisVolume]::Mute($false) }
  'baisser' { [JarvisVolume]::Set([Math]::Max(0, $avant - $Valeur)) }
  'regler' { [JarvisVolume]::Set($Valeur); [JarvisVolume]::Mute($false) }
  'couper' { [JarvisVolume]::Mute($true) }
  'remettre' { [JarvisVolume]::Mute($false) }
}
@{ avant = $avant; coupeAvant = $coupeAvant; niveau = [JarvisVolume]::Level(); coupe = [JarvisVolume]::Muted() } | ConvertTo-Json -Compress
`;

export interface VolumeDeps {
  runFile?: (script: string, args: string[], options?: RunOptions) => Promise<RunResult>;
  platform?: NodeJS.Platform;
}

function parse(output: string): VolumeState | null {
  try {
    const value = JSON.parse(output.trim()) as Partial<VolumeState>;
    const level = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 100;
    if (!level(value.avant) || !level(value.niveau)) return null;
    return { avant: value.avant, coupeAvant: value.coupeAvant === true, niveau: value.niveau, coupe: value.coupe === true };
  } catch {
    return null;
  }
}

export async function pcVolume(action: VolumeAction, value: number, deps: VolumeDeps = {}): Promise<VolumeOutcome> {
  if ((deps.platform ?? process.platform) !== 'win32') return { ok: false, reason: 'pas sous Windows', timedOut: false };
  const script = join(tmpdir(), `jarvis-volume-${randomBytes(6).toString('hex')}.ps1`);
  try {
    await writeFile(script, `\uFEFF${VOLUME_SCRIPT.replace(/\r?\n/g, '\r\n')}`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    const result = await (deps.runFile ?? runPowerShellFile)(script, ['-Action', action, '-Valeur', String(Math.round(value))], { timeoutMs: TIMEOUT_MS });
    const state = result.code === 0 ? parse(result.stdout) : null;
    if (state) return { ok: true, state };
    return { ok: false, reason: (result.stderr || result.stdout || 'aucune réponse').trim().slice(0, 500), timedOut: result.timedOut };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error), timedOut: false };
  } finally {
    await rm(script, { force: true }).catch(() => undefined);
  }
}
