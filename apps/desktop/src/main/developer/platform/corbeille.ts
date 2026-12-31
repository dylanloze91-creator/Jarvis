import { randomBytes } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPowerShellFile } from '../../speaker/synth.js';
import type { RunOptions, RunResult } from '../../tools/platform/exec.js';

/**
 * La corbeille de Windows prendra-t-elle ce dossier (carte 18c) ? Trop gros pour elle, éteinte, disque réseau ou clé
 * USB : Windows effacerait pour de bon, ou refuserait. On le sait avant, et rien ne part. Script **constant** : le
 * chemin lui est passé en argument, et seule sa lettre de disque sert.
 */
export const SCRIPT_CORBEILLE = `param([Parameter(Mandatory = $true)][string]$Chemin)
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$disque = [System.IO.Path]::GetPathRoot($Chemin).TrimEnd('\\')
if ($disque -notmatch '^[A-Za-z]:$') { @{ genre = 0 } | ConvertTo-Json -Compress; exit 0 }
$volume = Get-CimInstance -ClassName Win32_Volume -Filter "DriveLetter='$disque'"
if (-not $volume) { @{ genre = 0 } | ConvertTo-Json -Compress; exit 0 }
$eteinte = $false
foreach ($ruche in 'HKCU:', 'HKLM:') {
  $regle = Get-ItemProperty -LiteralPath "$ruche\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer" -ErrorAction SilentlyContinue
  if ($regle -and $regle.NoRecycleFiles -eq 1) { $eteinte = $true }
}
$place = $null
if ($volume.DeviceID -match '\\{[0-9A-Fa-f-]+\\}') {
  $reglage = Get-ItemProperty -LiteralPath "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\$($Matches[0])" -ErrorAction SilentlyContinue
  if ($reglage) {
    if ($reglage.NukeOnDelete -eq 1) { $eteinte = $true }
    $place = $reglage.MaxCapacity
  }
}
@{ genre = [int]$volume.DriveType; taille = [double]$volume.Capacity; placeMo = $place; eteinte = $eteinte } | ConvertTo-Json -Compress
`;

export interface EtatCorbeille {
  /** Ce que Windows appelle `DriveType` : 3 est un disque du PC. 0 : aucun disque à cette lettre (réseau). */
  genre: number;
  taille?: number;
  placeMo?: number | null;
  eteinte?: boolean;
}

/** Pourquoi elle ne peut pas le prendre ; null si elle le peut. Pur. */
export function refusCorbeille(etat: EtatCorbeille | null, octets: number): string | null {
  if (!etat) return 'Windows ne m’a pas dit si sa corbeille peut le prendre.';
  if (etat.genre === 2) return 'Ce dossier est sur une clé ou un disque amovible : il n’a pas de corbeille.';
  if (etat.genre !== 3) return 'Ce dossier n’est pas sur un disque du PC : il n’a pas de corbeille.';
  if (etat.eteinte) return 'La corbeille de Windows est éteinte sur ce disque : il serait effacé pour de bon.';
  // Jamais réglée : Windows prend environ 5 % du disque.
  const place = typeof etat.placeMo === 'number' ? etat.placeMo * 1024 * 1024 : (etat.taille ?? 0) * 0.05;
  return octets >= place ? 'Ce dossier est trop gros pour la corbeille de Windows : il serait effacé pour de bon.' : null;
}

export async function lireCorbeille(
  chemin: string,
  lancer: (script: string, args: string[], options?: RunOptions) => Promise<RunResult> = runPowerShellFile,
): Promise<EtatCorbeille | null> {
  const script = join(tmpdir(), `jarvis-corbeille-${randomBytes(6).toString('hex')}.ps1`);
  try {
    await writeFile(script, `\uFEFF${SCRIPT_CORBEILLE.replace(/\r?\n/g, '\r\n')}`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    const sortie = await lancer(script, ['-Chemin', chemin], { timeoutMs: 20_000 });
    if (sortie.code !== 0 || sortie.timedOut) return null;
    const etat = JSON.parse(sortie.stdout.trim()) as Partial<EtatCorbeille>;
    return typeof etat.genre === 'number' ? (etat as EtatCorbeille) : null;
  } catch {
    return null;
  } finally {
    await rm(script, { force: true }).catch(() => undefined);
  }
}
