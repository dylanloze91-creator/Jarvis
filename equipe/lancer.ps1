# Lance un agent de l'equipe Jarvis, ou tous. Texte sans accents : Windows PowerShell 5.1.
#   lancer.ps1 -Role senior | testeur | verificateur   lance cet agent dans cette fenetre
#   lancer.ps1 -Role tous               ouvre une fenetre par agent qui ne tourne pas deja
# Un agent deja en route n'est jamais touche : chaque fenetre tient un verrou que Windows
# libere tout seul quand la fenetre se ferme ou plante.
param(
  [Parameter(Mandatory = $true)][ValidateSet('senior', 'testeur', 'verificateur', 'tous')][string]$Role,
  [string]$Racine = 'C:\dev',
  [switch]$Essai
)
$ErrorActionPreference = 'Stop'
$branche = 'origin/claude/equipe'
$depot = Join-Path $Racine 'Jarvis'
$etat = Join-Path $env:LOCALAPPDATA 'JarvisEquipe'
New-Item -ItemType Directory -Force -Path $etat | Out-Null

function Note([string]$texte) {
  $ligne = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $texte
  Add-Content -Path (Join-Path $etat 'journal.txt') -Value $ligne -Encoding UTF8
  Write-Host $ligne
}

function Test-EnRoute([string]$nom) {
  $verrou = New-Object System.Threading.Mutex($false, "Local\JarvisEquipe-$nom")
  try {
    try { $libre = $verrou.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $libre = $true }
    if ($libre) { $verrou.ReleaseMutex() }
    return (-not $libre)
  } finally { $verrou.Dispose() }
}

if ($Role -eq 'tous') {
  foreach ($nom in 'senior', 'testeur', 'verificateur') {
    if (Test-EnRoute $nom) { Note "$nom : deja en route, rien a faire"; continue }
    Note "$nom : arrete, je le lance"
    if ($Essai) { continue }
    $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Role $nom -Racine `"$Racine`""
    Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments
    Start-Sleep -Seconds 20
  }
  exit 0
}

$verrou = New-Object System.Threading.Mutex($false, "Local\JarvisEquipe-$Role")
try { $pris = $verrou.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $pris = $true }
if (-not $pris) { Note "$Role : deja en route dans une autre fenetre, je ne lance rien"; exit 0 }

try {
  # Sa copie du code. Une copie deja la est gardee telle quelle : l'agent la met a jour lui-meme.
  $copie = Join-Path $Racine "Jarvis-$Role"
  if (-not (Test-Path -LiteralPath $copie)) {
    & git -C $depot fetch origin
    if ($LASTEXITCODE -ne 0) { throw 'git fetch a echoue' }
    & git -C $depot worktree add --detach $copie $branche
    if ($LASTEXITCODE -ne 0) { throw "impossible de creer la copie $copie" }
  }

  $claude = Join-Path $env:USERPROFILE '.local\bin\claude.exe'
  if (-not (Test-Path -LiteralPath $claude)) { $claude = (Get-Command claude -ErrorAction Stop).Source }

  $reglages = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'reglages.json') | ConvertFrom-Json
  $modele = $reglages.$Role.modele
  # Un reglages.json d'avant l'ajout d'un poste ne le connait pas.
  if (-not $modele) { $modele = 'sonnet' }

  # L'abonnement, jamais une cle payante : ces variables passeraient devant. Cette fenetre seulement.
  Remove-Item Env:ANTHROPIC_API_KEY, Env:ANTHROPIC_AUTH_TOKEN -ErrorAction SilentlyContinue

  $noms = @{ senior = 'Jarvis senior'; testeur = 'Jarvis testeur'; verificateur = 'Jarvis verificateur' }
  $consigne = "Tu es le poste $Role de l'equipe Jarvis. Lis equipe/REGLES.md puis equipe/ROLE-$($Role.ToUpper()).md en entier, fais la section Au demarrage, puis travaille sans attendre de reponse."
  Note "$Role : lance ($modele)"
  if ($Essai) { Note "essai : $claude dans $copie"; exit 0 }
  Set-Location -LiteralPath $copie
  & $claude --remote-control $noms[$Role] --model $modele --permission-mode auto $consigne
  Note "$Role : fini (code $LASTEXITCODE)"
} catch {
  Note "$Role : ERREUR $($_.Exception.Message)"
  exit 1
} finally {
  $verrou.ReleaseMutex()
  $verrou.Dispose()
}
