import { toolFailure, toolSuccess, toolUnverified, type ToolResult } from '@jarvis/core';
import { psQuote, runPowerShell, type RunResult } from './exec.js';

/**
 * § 8 des outils manquants (24 décembre 2026) : « Application lancée » était dit dès que
 * `Start-Process` rendait la main, sans regarder si quelque chose s'était ouvert. Ici, la même
 * commande PowerShell lance l'application **puis** regarde les programmes et leurs fenêtres,
 * pendant 4 secondes au plus. Elle s'arrête dès qu'une fenêtre est là : une application déjà
 * prête ne ralentit pas la réponse.
 */
export const APP_WATCH_MS = 4_000;
const APP_WATCH_STEP_MS = 150;

/**
 * - `window` : une fenêtre visible de l'application ;
 * - `running` : le programme tourne (il vient d'apparaître), sa fenêtre n'est pas encore là ;
 * - `already` : le programme tournait déjà avant, aucune fenêtre visible ;
 * - `none` : ni programme ni fenêtre ;
 * - `unknown` : Windows n'a pas répondu à temps, on ne sait pas.
 */
export type AppSighting = 'window' | 'running' | 'already' | 'none' | 'unknown';

export interface LaunchReport {
  /** La commande de lancement a été acceptée par Windows. */
  launched: boolean;
  /** Ce qui a été lancé (nom ou chemin). */
  target: string;
  sighting: AppSighting;
}

/** Ce qui permet de reconnaître l'application parmi les programmes et les titres de fenêtres. */
export interface AppHints {
  /** Nom du programme, sans `.exe` (« chrome », « WINWORD »). */
  process: string;
  /** Nom dit par l'utilisateur, cherché dans les titres (« calculatrice »). */
  title: string;
}

/** Noms trop courts : « r » ou « go » se retrouveraient dans n'importe quel programme. */
const MIN_HINT = 3;

function hintLines(hints: AppHints): string[] {
  const like = (value: string) =>
    value.trim().length >= MIN_HINT
      ? `('*' + [WildcardPattern]::Escape(${psQuote(value.trim())}) + '*')`
      : `[WildcardPattern]::Escape(${psQuote(value.trim())})`;
  return [`$byName = ${like(hints.process)}`, `$byTitle = ${like(hints.title)}`];
}

/** Lignes PowerShell : à placer avant (`before`) et après (`after`) le lancement. */
function watchLines(watchMs: number): { before: string; after: string } {
  return {
    before: `
$known = @{}
foreach ($p in @(Get-Process)) { $known[$p.Id] = [string]$p.MainWindowTitle }
$wasRunning = @(Get-Process | Where-Object { $_.ProcessName -like $byName }).Count -gt 0
$started = $null`.trim(),
    after: `
$deadline = [DateTime]::UtcNow.AddMilliseconds(${watchMs})
$seen = 'none'
while ($true) {
  $all = @(Get-Process)
  $window = @($all | Where-Object {
    $_.MainWindowHandle -ne 0 -and (
      ($_.ProcessName -like $byName) -or
      (-not $known.ContainsKey($_.Id)) -or
      ($_.MainWindowTitle -like $byTitle -and $known[$_.Id] -ne $_.MainWindowTitle)
    )
  })
  if ($window.Count -gt 0) { $seen = 'window'; break }
  if ([DateTime]::UtcNow -ge $deadline) {
    $alive = $false
    if ($started) { try { $alive = -not $started.HasExited } catch { $alive = $false } }
    $named = @($all | Where-Object { $_.ProcessName -like $byName })
    $fresh = @($named | Where-Object { -not $known.ContainsKey($_.Id) })
    if ($alive -or $fresh.Count -gt 0) { $seen = 'running' }
    elseif ($wasRunning -and $named.Count -gt 0) { $seen = 'already' }
    break
  }
  Start-Sleep -Milliseconds ${APP_WATCH_STEP_MS}
}
'SEEN=' + $seen`.trim(),
  };
}

/**
 * Lancement par nom ou par chemin. Tout ce qui vient du modèle passe par `psQuote`.
 * `try { … } catch { throw }` : sans lui, « fichier introuvable » n'arrête que la ligne, pas le script
 * (`-ErrorAction Stop` n'y change rien, vu en vrai), et la suite annonçait un lancement.
 */
export function buildLaunchScript(target: string, hints: AppHints, watchMs = APP_WATCH_MS): string {
  const watch = watchLines(watchMs);
  return [
    ...hintLines(hints),
    watch.before,
    `try { $started = Start-Process ${psQuote(target)} -PassThru -ErrorAction Stop } catch { throw }`,
    `'TARGET=' + ${psQuote(target)}`,
    watch.after,
  ].join('\n');
}

/** Recherche dans les dossiers d'installation, puis lancement du premier programme trouvé. */
export function buildSearchLaunchScript(query: string, hints: AppHints, watchMs = APP_WATCH_MS): string {
  const watch = watchLines(watchMs);
  return `
$query = ${psQuote(query)}
$roots = @($env:ProgramFiles, \${env:ProgramFiles(x86)}, "$env:LOCALAPPDATA\\Programs", $env:LOCALAPPDATA) | Where-Object { $_ }
$match = Get-ChildItem -Path $roots -Recurse -Depth 3 -Filter ('*' + $query + '*.exe') -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $match) { throw "introuvable" }
${hintLines(hints).join('\n')}
${watch.before}
try { $started = Start-Process -FilePath $match.FullName -PassThru -ErrorAction Stop } catch { throw }
'TARGET=' + $match.FullName
${watch.after}`.trim();
}

/** Regarder seulement, sans rien lancer (application ouverte par un autre chemin : Spotify). */
export function buildWatchScript(hints: AppHints, watchMs = APP_WATCH_MS): string {
  const watch = watchLines(watchMs);
  return [
    ...hintLines(hints),
    '$known = @{}',
    'foreach ($p in @(Get-Process | Where-Object { $_.ProcessName -notlike $byName })) { $known[$p.Id] = [string]$p.MainWindowTitle }',
    '$wasRunning = $false',
    '$started = $null',
    watch.after,
  ].join('\n');
}

/**
 * Un document ouvert par Windows (`fichier_ouvrir`) : une fenêtre porte-t-elle son nom ? `title` : le
 * nom du fichier sans son extension (« rapport - Word », « photo – Photos »), ou les titres possibles
 * d'une page web (`page_ouvrir`) : un seul suffit. Rien n'est lancé ici.
 */
export function buildTitleWatchScript(title: string | readonly string[], watchMs = APP_WATCH_MS): string {
  const names = (typeof title === 'string' ? [title] : title).map((name) => `('*' + [WildcardPattern]::Escape(${psQuote(name.trim())}) + '*')`);
  return [
    `$titles = @(${names.join(', ')})`,
    `$deadline = [DateTime]::UtcNow.AddMilliseconds(${watchMs})`,
    "$seen = 'none'",
    'while ($true) {',
    "  if (@(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Where-Object { $name = $_.MainWindowTitle; @($titles | Where-Object { $name -like $_ }).Count -gt 0 }).Count -gt 0) { $seen = 'window'; break }",
    '  if ([DateTime]::UtcNow -ge $deadline) { break }',
    `  Start-Sleep -Milliseconds ${APP_WATCH_STEP_MS}`,
    '}',
    "'SEEN=' + $seen",
  ].join('\n');
}

export async function watchWindowTitle(title: string | readonly string[]): Promise<boolean> {
  if (!title.length) return false;
  const result = await runPowerShell(buildTitleWatchScript(title), { timeoutMs: APP_WATCH_MS + 6_000 });
  return /^SEEN=window\s*$/mu.test(result.stdout);
}

const SIGHTINGS: readonly AppSighting[] = ['window', 'running', 'already', 'none'];

export function readLaunchReport(result: RunResult, fallbackTarget: string): LaunchReport {
  const target = /^TARGET=(.*)$/mu.exec(result.stdout)?.[1]?.trim();
  const seen = /^SEEN=(\w+)\s*$/mu.exec(result.stdout)?.[1] as AppSighting | undefined;
  return {
    launched: target !== undefined,
    target: target || fallbackTarget,
    sighting: seen && SIGHTINGS.includes(seen) ? seen : 'unknown',
  };
}

/** Ce que Jarvis peut dire de ce lancement. « Lancée » seulement si un programme ou une fenêtre est là. */
export function describeLaunch(name: string, target: string, sighting: AppSighting): ToolResult {
  const label = target && target.toLowerCase() !== name.toLowerCase() ? `${name} (${target})` : name;
  switch (sighting) {
    case 'window':
      return toolSuccess(`Application lancée : ${label}. Vérifié : sa fenêtre est ouverte.`);
    case 'running':
      return toolSuccess(
        `Application lancée : ${label}. Vérifié : le programme tourne, sa fenêtre n'est pas encore visible.`,
      );
    case 'already':
      return toolUnverified(`« ${name} » tournait déjà, je lui ai demandé d'ouvrir sa fenêtre`);
    case 'none':
      return toolFailure(
        'timeout',
        `Échec : Windows a accepté de lancer « ${name} », mais aucun programme ni fenêtre n'est apparu en ${Math.round(APP_WATCH_MS / 1000)} secondes. Il est peut-être très lent à démarrer.`,
        `rien vu après le lancement de ${target}`,
      );
    default:
      return toolUnverified(`J'ai demandé à Windows de lancer « ${name} »`);
  }
}

/** Après un lancement fait ailleurs : une fenêtre ou un programme de ce nom est-il là ? */
export async function watchApplication(hints: AppHints): Promise<AppSighting> {
  const result = await runPowerShell(buildWatchScript(hints), { timeoutMs: APP_WATCH_MS + 6_000 });
  return readLaunchReport(result, hints.process).sighting;
}
