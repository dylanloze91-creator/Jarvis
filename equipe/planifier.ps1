# Cree (ou remet a jour) la tache Windows qui lance l'equipe le soir. Texte sans accents.
#   planifier.ps1                 heure et duree de reglages.json
#   planifier.ps1 -Heure 14:00    autre heure, gardee pour la suite
#   planifier.ps1 -Retirer        enleve la tache (les agents en route continuent)
# Sans droits administrateur : la tache tourne seulement quand la session Windows est ouverte.
param([string]$Heure, [switch]$Retirer)
$ErrorActionPreference = 'Stop'
$nom = 'Jarvis - equipe'
$etat = Join-Path $env:LOCALAPPDATA 'JarvisEquipe'

if ($Retirer) {
  Unregister-ScheduledTask -TaskName $nom -Confirm:$false
  Write-Host "Tache retiree : $nom"
  exit 0
}

# Le lanceur est copie hors du depot : un changement de branche ne peut pas le casser.
New-Item -ItemType Directory -Force -Path $etat | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'lancer.ps1') -Destination $etat -Force
$fichier = Join-Path $etat 'reglages.json'
if (-not (Test-Path -LiteralPath $fichier)) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'reglages.json') -Destination $etat }
$reglages = Get-Content -Raw -LiteralPath $fichier | ConvertFrom-Json
if ($Heure) {
  if ($Heure -notmatch '^([01]\d|2[0-3]):[0-5]\d$') { throw 'Heure attendue comme 22:00' }
  $reglages.heure = $Heure
  $reglages | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $fichier -Encoding ASCII
}

$lanceur = Join-Path $etat 'lancer.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$lanceur`" -Role tous"
$debut = [datetime]::ParseExact($reglages.heure, 'HH:mm', [cultureinfo]::InvariantCulture)
$declencheur = New-ScheduledTaskTrigger -Daily -At $debut
# Ensuite, un controle toutes les heures : il ne relance que ce qui est arrete.
$declencheur.Repetition = (New-ScheduledTaskTrigger -Once -At $debut -RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Hours $reglages.relancePendantHeures)).Repetition
$options = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $nom -Action $action -Trigger $declencheur -Settings $options -Description 'Lance les agents de Jarvis arretes. Ne touche pas a ceux qui tournent.' -Force | Out-Null
Write-Host "Tache prete : $nom, tous les jours a $($reglages.heure), controle chaque heure pendant $($reglages.relancePendantHeures) h."
