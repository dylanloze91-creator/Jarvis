<#
  Veille des impressions (yeux de Jarvis) : installation au démarrage de Windows, statut, pause, arrêt.

  Par défaut, observation seulement : la veille ne fait que des GET vers Moonraker.
  Le détecteur d'Obico (programme à part, licence AGPL-3.0, dans C:\dev\jarvis-data\yeux\obico, jamais
  dans l'installateur de Jarvis) regarde une photo par minute pendant une impression, sur le
  processeur. EN OBSERVATION SEULEMENT : son score est noté, il ne déclenche ni geste ni notification.
  « installer » ne touche pas à ce dossier : il dit seulement si le détecteur est là.
  « La surveillance qui agit » est COUPÉE par défaut. Elle s'active sur la page /surveillance de la
  veille (réglage dans surveillance.json, à côté de ce script une fois installé). Activée, la veille
  peut envoyer à l'imprimante : une pause sur un problème sûr lu dans Klipper, une annulation sans
  réponse au bout du délai choisi, et une reprise seulement si tu la demandes en deux temps sur la
  page de décision. Jamais de lancement ni de chauffe. « pause » ci-dessous coupe tout, surveillance
  comprise.
  « installer » fabrique aussi surveillance-veille.mjs (les règles du cœur, en un seul fichier) et le
  copie à côté du script : sans lui, la veille reste en lecture seule.
  « essai » : pendant 30 minutes au plus, la veille fait comme si la buse était 30° sous sa consigne
  (la vraie température ne change pas). Si la surveillance est activée et qu'une impression tourne,
  elle met donc en pause au bout de 3 minutes. Sert à vérifier la pause, la notification et la page.

    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 installer    # copie, tâche planifiée, lancement
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 statut
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 pause        # ne regarde plus l'imprimante
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 reprendre
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 arreter      # arrête jusqu'au prochain démarrage de Windows
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 demarrer
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 desinstaller # retire la tâche (les données restent)
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 essai        # essai de la surveillance qui agit (30 min au plus)
    powershell -ExecutionPolicy Bypass -File veille-impressions.ps1 fin-essai

  Tout vit dans C:\dev\jarvis-data\yeux\veille (hors du dépôt). La tâche lance une copie du script,
  pour qu'un changement de branche dans le dépôt ne change pas la veille en cours.
#>
param([Parameter(Position = 0)][ValidateSet('installer', 'statut', 'pause', 'reprendre', 'arreter', 'demarrer', 'desinstaller', 'essai', 'fin-essai')][string]$Action = 'statut')

$ErrorActionPreference = 'Stop'
$Veille = 'C:\dev\jarvis-data\yeux\veille'
$Tache = 'Jarvis - veille des impressions'
$Script = Join-Path $Veille 'observer-impressions.mjs'
$Paquet = Join-Path $Veille 'surveillance-veille.mjs'
$Surveillance = Join-Path $Veille 'surveillance.json'
$Essai = Join-Path $Veille 'essai-surveillance.json'
$Lanceur = Join-Path $Veille 'lancer-veille.vbs'
$Pause = Join-Path $Veille 'pause'
$Obico = 'C:\dev\jarvis-data\yeux\obico'
$FichierPid = Join-Path $Veille 'veille.json'

function Get-VeilleProcess {
  if (-not (Test-Path $FichierPid)) { return $null }
  try { $id = (Get-Content $FichierPid -Raw | ConvertFrom-Json).pid } catch { return $null }
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
  if ($p -and $p.CommandLine -match 'observer-impressions') { return $p }
  return $null
}

function Stop-Veille {
  # La tâche d'abord : arrêtée par l'utilisateur, elle ne se relance pas toute seule.
  if (Get-ScheduledTask -TaskName $Tache -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $Tache }
  $tous = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'observer-impressions' })
  foreach ($p in $tous) { Stop-Process -Id $p.ProcessId -Force; Write-Output "Veille arrêtée (pid $($p.ProcessId))." }
  if (-not $tous) { Write-Output 'Aucune veille en cours.' }
}

New-Item -ItemType Directory -Force $Veille | Out-Null

switch ($Action) {
  'installer' {
    $source = Join-Path $PSScriptRoot 'observer-impressions.mjs'
    Copy-Item $source $Script -Force
    # Le paquet de la surveillance qui agit : refabriqué à partir du cœur quand ce script est lancé
    # depuis le dépôt, puis copié. S'il ne peut pas être fabriqué, la veille reste en lecture seule.
    $paquetSource = Join-Path $PSScriptRoot 'surveillance-veille.mjs'
    $fabrique = Join-Path $PSScriptRoot 'build-veille.mjs'
    if (Test-Path $fabrique) {
      & node $fabrique
      if ($LASTEXITCODE -ne 0) { Write-Warning 'Le paquet de la surveillance n''a pas pu être refabriqué.' }
    }
    if (Test-Path $paquetSource) {
      if ((Resolve-Path $paquetSource).Path -ne $Paquet) { Copy-Item $paquetSource $Paquet -Force }
      Write-Output 'Paquet de la surveillance qui agit : copié (elle reste coupée tant que tu ne l''actives pas sur la page /surveillance).'
    } else {
      Write-Warning 'Paquet de la surveillance qui agit absent : la veille reste en lecture seule.'
    }
    Copy-Item $PSCommandPath (Join-Path $Veille 'veille-impressions.ps1') -Force
    $node = (Get-Command node -ErrorAction Stop).Source
    # Lance node sans fenêtre et rend son code de sortie (la tâche relance la veille si elle plante).
    $vbs = @"
Set sh = CreateObject("WScript.Shell")
code = sh.Run("""$node"" ""$Script""", 0, True)
WScript.Quit code
"@
    Set-Content -Path $Lanceur -Value $vbs -Encoding ASCII
    $commande = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$Lanceur`"" -WorkingDirectory $Veille
    $declencheur = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    $reglages = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
      -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
    $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $Tache -Action $commande -Trigger $declencheur -Settings $reglages -Principal $principal `
      -Description 'Yeux de Jarvis : observe les impressions, photo toutes les 10 min, questionnaire à la fin. Détecteur d''Obico en observation (une photo par minute, noté seulement). Surveillance qui agit (pause, annulation) seulement si elle est activée sur la page /surveillance.' -Force | Out-Null
    Stop-Veille
    Start-ScheduledTask -TaskName $Tache
    Start-Sleep -Seconds 3
    Write-Output "Tâche « $Tache » installée et lancée."
    & $PSCommandPath statut
  }
  'statut' {
    $t = Get-ScheduledTask -TaskName $Tache -ErrorAction SilentlyContinue
    if ($t) { Write-Output "Tâche planifiée : $($t.State)" } else { Write-Output 'Tâche planifiée : absente' }
    $p = Get-VeilleProcess
    if ($p) { Write-Output "Veille : en marche (pid $($p.ProcessId), depuis $($p.CreationDate))" } else { Write-Output 'Veille : arrêtée' }
    if (Test-Path $Pause) { Write-Output 'Pause : OUI (supprime le fichier pause ou lance « reprendre »)' } else { Write-Output 'Pause : non' }
    $agit = $false
    if (Test-Path $Surveillance) { try { $agit = [bool]((Get-Content $Surveillance -Raw -Encoding UTF8 | ConvertFrom-Json).active) } catch { $agit = $false } }
    if (-not (Test-Path $Paquet)) { Write-Output 'Surveillance qui agit : pas installée (lecture seule)' }
    elseif ($agit) { Write-Output 'Surveillance qui agit : ACTIVÉE (pause et annulation possibles ; page /surveillance pour la couper)' }
    else { Write-Output 'Surveillance qui agit : coupée (lecture seule)' }
    $detecteur = (Test-Path (Join-Path $Obico 'venv\Scripts\python.exe')) -and (Test-Path (Join-Path $Obico 'outil\obico_veille.py')) -and [bool](Get-ChildItem (Join-Path $Obico 'modele\*.onnx') -ErrorAction SilentlyContinue)
    if ($detecteur) { Write-Output 'Détecteur d''Obico : présent (observation seulement : il note un score par minute, il ne fait rien)' }
    else { Write-Output "Détecteur d'Obico : absent ($Obico) - la veille marche sans lui, rien n'est noté" }
    Write-Output 'Carte graphique : la veille ne s''en sert plus'
    $journal = 'C:\dev\jarvis-data\yeux\impressions\observateur.log'
    if (Test-Path $journal) { Write-Output '--- dernières lignes du journal ---'; Get-Content $journal -Tail 5 -Encoding UTF8 }
  }
  'pause' { Set-Content -Path $Pause -Value (Get-Date -Format s); Write-Output 'Veille en pause (elle ne regarde plus l''imprimante et la surveillance qui agit ne fait plus rien ; le questionnaire reste servi).' }
  'reprendre' { Remove-Item $Pause -ErrorAction SilentlyContinue; Write-Output 'Veille reprise.' }
  'arreter' { Stop-Veille; Write-Output 'Elle redémarrera au prochain démarrage de Windows (ou « demarrer »). Pour de bon : « desinstaller ».' }
  'demarrer' { Start-ScheduledTask -TaskName $Tache; Write-Output 'Veille lancée.' }
  'essai' {
    $json = '{ "ecartBuse": -30, "depuis": "' + (Get-Date).ToUniversalTime().ToString('o') + '" }'
    [System.IO.File]::WriteAllText($Essai, $json)
    Write-Output 'Essai lancé pour 30 minutes : la veille lit la buse 30° plus froide qu''elle ne l''est (la vraie température ne change pas).'
    Write-Output 'Si la surveillance qui agit est activée et qu''une impression tourne : doute vers 1 min 30, pause vers 3 min, puis la notification.'
    Write-Output 'Pour arrêter l''essai avant : « fin-essai ».'
  }
  'fin-essai' { Remove-Item $Essai -ErrorAction SilentlyContinue; Write-Output 'Essai terminé.' }
  'desinstaller' {
    Stop-Veille
    Unregister-ScheduledTask -TaskName $Tache -Confirm:$false -ErrorAction SilentlyContinue
    Write-Output "Tâche « $Tache » retirée. Les impressions observées restent dans C:\dev\jarvis-data\yeux\impressions."
  }
}
