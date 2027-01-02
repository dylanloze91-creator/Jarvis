# Jarvis 5.0.86 — contexte pour un autre développeur

État réel de cet arbre, version courte. **Le détail de chaque version est dans `docs/historique/CLAUDE-complet-2026-12-28.md`** (300 000 caractères : ne le lis jamais en entier, cherche le titre de la section puis lis ce morceau). Avant de toucher à un domaine, lis sa section là-bas ; les règles « à ne pas casser » sont toutes gardées ici.

- **Version** : `apps/desktop/package.json` → `"version": "5.0.86"`, jamais de suffixe `-beta`. Publiée : 5.0.86 (31 décembre 2026, commit `56e648a9`). La suivante attend un nouveau « publie » de l'utilisateur.
- **Équipe** : si tu es lancé comme développeur senior, développeur du bureau, vérificateur ou testeur manager, ta fiche est dans `equipe/`.

## Qu’est-ce que c’est

Jarvis est un **assistant Windows** : une fenêtre Electron **sans cadre, translucide, always-on-top**, absente de la barre des tâches, avec icône près de l’horloge. Raccourci global par défaut : `Control+Space`. `Échap` masque. Par défaut la fenêtre **reste visible** si on clique ailleurs (`stayVisibleOnBlur: true` dans `packages/core/src/settings.ts` ; l’ancienne clé `hideOnBlur` est ignorée).

Un modèle d’IA converse et agit sur le PC **uniquement** via des outils déclarés. Flux :

```
Utilisateur → Agent → Tool Manager → outils → Windows
```

Le modèle ne touche jamais le système directement. TypeScript strict, Electron 44, React 19, Tailwind 4, Zod, Vitest, npm workspaces. **Aucune dépendance native à compiler.** Cible machine : Windows, 64 Go RAM, RTX 2060 6 Go, i7 10e gén. Beaucoup d’outils (PowerShell, journal d’événements, Spotify desktop, SiteBlock) n’ont de sens que sur Windows.

Google (Gmail, Agenda, Drive, Docs, Sheets) est arrivé en 0.4.20 : voir la section « 0.4.20 — Google Workspace ».

---

## Travail à deux agents

Claude Code (PC Windows) et Cursor (souvent agent cloud) travaillent sur ce dépôt. Le registre est `AGENTS-COORDINATION.md` ; les mêmes règles sont dans `.cursor/rules/coordination.mdc`.

- **Avant toute tâche :** `git fetch`, lire `AGENTS-COORDINATION.md`, ne pas toucher aux fichiers réservés par l'autre agent.
- **Avant toute fusion dans main :** `npm run typecheck`, `npm test` et `npm run lint`. Les 5 tests dotnet échouent sur une machine sans SDK .NET : c'est attendu, tout autre échec bloque la fusion.
- **Après chaque changement de code :** appliquer la routine de vérification de `.cursor/rules/verification.mdc` (lancement `npm run build`, types, style, tests, secrets, relecture) et terminer par le « RAPPORT DE VÉRIFICATION » en français qu'elle impose, y compris la ligne « Testé en vrai (à la voix, sur le PC) : FAIT / PAS FAIT ».
- **Toujours sa propre branche :** `claude/...` pour Claude Code, `cursor/...` pour Cursor. Jamais directement sur `main`.
- **Inscrire sa tâche** dans `AGENTS-COORDINATION.md`, commiter et pousser ce fichier tout de suite.
- **GPU / Ollama :** ne pas lancer le banc (`npm run lab`) ni le générateur (`npm run lab:generate`) si la ressource est marquée occupée. La réserver avant, la libérer après.
- **En fin de tâche :** pousser la branche, mettre le statut à « terminé », libérer les fichiers.
- **Conflit Git :** ne rien écraser (pas de `--force`, pas de `reset --hard`), s'arrêter et demander à l'utilisateur.

---

## Installer les deps et lancer

Node `>= 20.19.0` (`package.json` racine). Workspaces : `packages/*` et `apps/*`. Depuis cette racine :

```bash
npm install
npm run build --workspace @jarvis/core   # obligatoire : @jarvis/core expose dist/
npm run dev              # = npm run dev --workspace @jarvis/desktop
```

`apps/desktop` dépend de `@jarvis/core` via `"main": "./dist/index.js"`. Sans build du core, le desktop ne résout pas le paquet. En parallèle, pour itérer le core : `npm run dev --workspace @jarvis/core` (tsc --watch).

Scripts utiles (racine) :

| Script | Effet |
| --- | --- |
| `npm run dev` | electron-vite, après `setup:voice` |
| `npm test` | Vitest des workspaces |
| `npm run typecheck` | tsc des workspaces |
| `npm run build` | core puis desktop |
| `npm run package:win` | installateur NSIS, `--publish never` |

Le script `setup:voice` remplit `apps/desktop/voice-assets/` (runtime ONNX, Whisper, openWakeWord, modèle Vosk français ; non commité, voir `.gitignore`). Premier `dev` / `build` : besoin de réseau.

L’installateur publié est `Jarvis-Setup-5.0.86.exe` (release GitHub `v5.0.86`, 31 décembre).

Données utilisateur (Electron `userData`, typiquement `%APPDATA%\Jarvis`) :

- `settings.json` — **toutes** les clés (LLM, recherche, Spotify, SiteBlock, voix)
- `conversations/` — un JSON par conversation
- `personalization.json`
- `knowledge-index.json`
- `audit-log.json`
- `spotify-token.json` (PKCE, mode 0600)
- `google-token.bin` (jetons Google chiffrés par `safeStorage`, jamais en clair)
- `developer/` — mode Développeur : `code-model.json`, `projects/registry.json` (projets importés ou créés), `projects/<projet>/memory.json` et `projects/<projet>/missions/` (décision D3 : rien dans les dépôts)

---

## Carte des dossiers

```
./
  package.json                 workspaces npm, scripts racine
  CLAUDE.md                    ce contexte
  packages/core/               logique sans Electron
    src/settings.ts            schéma Zod unique de la config
    src/modeles/               quel modèle sert à quoi, le seul endroit qui connaît leurs noms
    src/providers/             Ollama, OpenAI, Anthropic, mock
    src/tools/                 ToolManager, risques, confirmations
    src/agent/agent.ts         boucle modèle → outils
    src/speech/                contrats voix + chemins Whisper/openWakeWord
    src/search/                Google (défaut, sans clé), Wikipédia, Brave
    src/market/                Yahoo Finance (défaut), Finnhub
    src/knowledge/             prompt + URL locale embeddings
    src/siteblock/             intent, prompt, URL loopback
    src/media/                 intent Spotify
    src/update/                lecture latest.yml GitHub
    src/history/  src/audit/
  apps/desktop/                Electron (version 5.0.80)
    electron-builder.yml       NSIS, extraResources, publish GitHub
    electron.vite.config.ts    aliases onnxruntime-web (wasm, pas JSEP)
    scripts/setup-whisper.mjs
    scripts/setup-openwakeword.mjs
    src/shared/ipc.ts          canaux IPC (main + preload + renderer)
    src/main/index.ts          bootstrap, tray, raccourci, IPC
    src/main/window.ts         overlay 720×…, frameless, alwaysOnTop
    src/main/store.ts          lecture/écriture settings.json
    src/main/session.ts        un tour de chat + confirmations
    src/main/tools/            implémentations Windows + registre
    src/main/tools/index.ts    createToolManager() — point d’extension
    src/main/knowledge.ts      RAG local (index + embeddings Ollama)
    src/main/media/            Spotify PKCE + lecteur desktop
    src/main/siteblock/        pont HTTP loopback
    src/main/updater.ts
    src/main/voiceAssetsProtocol.ts    schéma jarvis-oww: (fichiers voix)
    src/preload/index.ts       surface window.jarvis uniquement
    src/renderer/src/App.tsx   overlay : chat / historique / réglages / journal
    src/renderer/src/index.css overlay « futuriste » (orbe, glow cyan)
    src/renderer/src/voice/    STT/TTS/wake word côté DOM
    voice-assets/              ort/, whisper/, openwakeword/, vosk/ après setup:voice
```

Règle : **`packages/core` n’importe pas Electron.** Fenêtre, fs, PowerShell, IPC, Spotify, SiteBlock, index disque → `apps/desktop`. Contrats, Zod, agent, registres → core.

---

## Fournisseurs LLM

Registre : `packages/core/src/providers/registry.ts` (`createDefaultRegistry`).

| id | Fichier | Clé | Modèle par défaut |
| --- | --- | --- | --- |
| `ollama` | `providers/ollama.ts` | non | **`qwen2.5:3b`** (`OLLAMA_DEFAULT_MODEL`) |
| `openai` | `providers/openai.ts` | oui | `gpt-4o-mini` |
| `anthropic` | `providers/anthropic.ts` | oui | `claude-sonnet-4-5` |
| `mock` | `providers/mock.ts` | non | `jarvis-demo` |

Ollama : API native `/api/chat` (pas le compat OpenAI), `num_ctx` forcé à 8192 (`OLLAMA_RECOMMENDED_NUM_CTX`), URL `http://127.0.0.1:11434`. Recos RTX 2060 6 Go : `packages/core/src/modeles/ollamaModels.ts`. UI dédiée : `apps/desktop/src/renderer/src/components/OllamaSettings.tsx` (liste des modèles installés, test d’appel d’outil).

**Où vit la clé :** champ `apiKey` de `settings.json`, lu/écrit par `apps/desktop/src/main/store.ts`. Jamais `process.env`. Commentaire explicite dans `packages/core/src/settings.ts` (Spotify / SiteBlock : même règle). OpenAI et Anthropic : champ « Clé API » du panneau, `type="password"`. Sans clé alors que `requiresApiKey` : `createOrFallback` bascule sur le mock et l’UI affiche « démonstration ».

Schéma vide (premier lancement, pas encore de `settings.json`) : `provider: 'mock'`. Le chemin produit recommandé est **Ollama + `qwen2.5:3b`** : l’utilisateur le choisit dans les réglages (engrenage → « Ollama (local, gratuit) » → Tester → Enregistrer). Il faut `ollama pull qwen2.5:3b` sur la machine.

Backend compatible OpenAI (LM Studio, OpenRouter…) : provider `openai` + `baseUrl`, **pas** un nouveau fichier.

---

## Tool manager, risques, confirmation

Cœur : `packages/core/src/tools/manager.ts`, types `packages/core/src/tools/types.ts`, politiques `packages/core/src/tools/permissions.ts`. Catalogue Electron : `apps/desktop/src/main/tools/index.ts`.

Trois niveaux `risk` :

- `safe` — lecture / réversible, exécuté tout de suite
- `confirm` — passe par `requestConfirmation` sauf si la politique de catégorie l’assouplit
- `denied` — enregistré mais **pas** exposé au modèle

Catégories des outils `confirm` : `apps`, `files`, `capture`, `shell`. Politiques : `always` (défaut) / `destructive-only` / `never`. Réglables dans l’UI **sauf `shell`**. `forceConfirm: true` **ignore** la politique.

Confirmations incompressibles dans cet arbre :

- `run_command` (`apps/desktop/src/main/tools/shell.ts`) — affiche la commande exacte
- `delete_file` (corbeille)
- mutations SiteBlock (`siteblock_set_blocking`, add/remove domain/period, start/stop focus)
- `index_jarvis_folder`, `clear_jarvis_memory`

UI : `apps/desktop/src/renderer/src/components/ConfirmationCard.tsx`. IPC `confirm` / `chat:confirm-respond` (`apps/desktop/src/shared/ipc.ts`). Session : `apps/desktop/src/main/session.ts`. Chaque exécution (ok / erreur / refus) va dans `audit-log.json`.

Spotify est volontairement `safe` (voix : une confirmation à chaque « pause » rendrait la chose inutilisable) — voir le commentaire dans `apps/desktop/src/main/tools/spotify.ts`.

---

## Spotify, SiteBlock, mémoire, recherche web

**Spotify** — 8 outils `spotify_*` dans `apps/desktop/src/main/tools/spotify.ts` (play, pause, resume, next, previous, volume, shuffle, current_track). Pont : `apps/desktop/src/main/media/SpotifyBridge.ts` / `SpotifyProvider.ts`. Client ID dans les réglages (`spotifyClientId`), **pas de Client Secret**, PKCE, redirect **exact** `http://127.0.0.1:53124/callback`. Premium requis pour piloter la lecture. Cible par défaut : appli de bureau Windows, pas le téléphone ; depuis 5.0.69, une enceinte Spotify Connect peut être choisie dans Réglages → Spotify (voir section « Spotify enceinte »).

**SiteBlock** — 8 outils `siteblock_*` (`apps/desktop/src/main/tools/siteblock.ts`). URL défaut `http://127.0.0.1:18741` ; **loopback uniquement** (`packages/core/src/siteblock/url.ts`). Jeton dans les réglages, ou lecture de `%APPDATA%\SiteBlock\api.json` s’il est vide. Toute mutation = `forceConfirm`.

**Mémoire / RAG local** — `apps/desktop/src/main/knowledge.ts`. Index `knowledge-index.json` : chunks fichiers / conversations / souvenirs. Embeddings **uniquement** via Ollama local, modèle `nomic-embed-text` (`/api/embed` puis `/api/embeddings`). Une `baseUrl` OpenAI/Anthropic/publique est refusée (`packages/core/src/knowledge/localUrl.ts`). Recherche hybride cosine + lexical. Outils : `search_jarvis_memory`, `remember_jarvis`, `index_jarvis_folder`, `get_jarvis_memory_stats`, `clear_jarvis_memory`. Les conversations sont indexées en fin de tour (`session.ts`). Distinct de la **personnalisation** (`personalization.json` : nom, ton, règles) — outils `*_jarvis_personalization`.

**Recherche web sans clé** — voir « 0.4.21 » pour la recherche d’actualité et la chaîne de repli. Défaut `searchProvider: 'google'` (`settings.ts`). HTML public, pas d’API (`packages/core/src/search/providers/google.ts`). Si Brave est choisi sans clé → repli Google (`search/registry.ts` `createOrFallback`). Outils : `web_search`, `web_research`, `fetch_page` (`apps/desktop/src/main/tools/web.ts`). `fetch_page` refuse les IP privées (`packages/core/src/web/urlSafety.ts`). Wikipédia et Brave restent dans le registre. Bourse : Yahoo Finance sans clé, Finnhub optionnel.

---

## Updater / GitHub

Dernière publication : **5.0.86** (`https://github.com/dylanloze91-creator/Jarvis/releases/tag/v5.0.86`) — exe, `.blockmap` et `latest.yml` publiés : l’updater intégré la propose.

- `apps/desktop/electron-builder.yml` : `publish.provider: github`, owner `dylanloze91-creator`, repo `Jarvis`, `releaseType: release`, artifact `Jarvis-Setup-${version}.exe`
- `apps/desktop/src/main/updater.ts` : contrôle 15 s après le démarrage puis toutes les 4 h ; téléchargement auto ; **installation seulement si l’utilisateur clique**
- Hors exe packagé, le bouton « Vérifier » lit `latest.yml` public (`packages/core/src/update/feed.ts`, `githubLatestYmlUrl`) **sans jeton**
- Ne pas committer ni lire un jeton GitHub. Les clés de publication ne font pas partie de cet arbre.
- `release.sh` (racine) : s'appuie sur le compte déjà connecté dans `gh` (`gh auth status`), aucun fichier de jeton ; typecheck, lint, tests du cœur et du bureau obligatoires ; la suite du bureau tourne sans `dotnetProject.test.ts` ni `windowsDesktopMissionPath.test.ts`, puis `dotnetProject.test.ts` tourne seul si le SDK .NET est là ; `windowsDesktopMissionPath.test.ts` est **exclu depuis la 5.0.73** (« Construire manuel » échoue 8/8 depuis le 10 novembre après-midi, mission .exe simulée : gabarit par règles rapides, fichier du faux modèle introuvable ; décision de l'utilisateur, à réparer puis à remettre dans le script) ; sans SDK les deux sont ignorés ; tout autre test rouge arrête la publication ; le tag n'est jamais forcé (tag déjà présent sur origin à un autre commit = arrêt) ; `latest.yml` doit annoncer la version publiée.

---

## Comment ajouter

### Un outil

1. `defineTool({…})` dans un fichier sous `apps/desktop/src/main/tools/`
2. L’ajouter au tableau de `createToolManager()` dans `apps/desktop/src/main/tools/index.ts`
3. Rien d’autre : pas l’agent, pas l’IPC, pas l’UI de confirmation (`risk` suffit)

```ts
export const monOutil = defineTool({
  name: 'nom_technique',
  description: 'Pour le modèle, en français, précis.',
  risk: 'safe', // ou 'confirm' (+ category) ou 'denied'
  schema: z.object({ chemin: z.string() }),
  summarize: ({ chemin }) => `Action sur ${chemin}.`,
  execute: async ({ chemin }) => ({ ok: true, content: 'Texte pour le modèle.' }),
});
```

`forceConfirm` seulement pour suppression, élévation, commande arbitraire, blocage de sites, indexation/effacement mémoire, envoi de mail, écrasement de cellules.

### Un provider LLM

1. Implémenter `LLMProvider` (`packages/core/src/providers/types.ts`)
2. `register()` dans `createDefaultRegistry()` (`providers/registry.ts`)
3. Il apparaît dans le `<Select>` des réglages (`SettingsPanel.tsx` lit `settings.providers()`)

Compatible OpenAI : ne pas ajouter de classe — `baseUrl` suffit.

Même schéma pour la recherche (`packages/core/src/search/registry.ts`) et la bourse (`market/registry.ts`). Voix : STT/TTS via `apps/desktop/src/renderer/src/voice/registries.ts` si DOM, sinon core ; le mot de réveil n’a qu’un moteur (`createWakeWordEngine`).

### Un réglage

1. Champ Zod dans `packages/core/src/settings.ts` (défaut inclus) — `parseSettings` absorbe l’inconnu
2. Contrôle dans `SettingsPanel.tsx` (ou une section dédiée) ; `window.jarvis.settings.set(draft)`
3. Si le main a besoin d’un nouvel IPC : `src/shared/ipc.ts` → `preload/index.ts` → `main/index.ts`
4. **Jamais** `process.env` pour une clé, un token, un client id

---

## Revue 0.4.10 — règles ajoutées (ne pas défaire)

Corrections de la revue complète (détail : `docs/audit-0410.md` du store du projet). Version inchangée, rien de publié.

- **Réglages** : `parseSettings(input, fallback)` ne remplace que le champ invalide (modèle vidé, raccourci effacé…) par la valeur de `fallback`. À l’enregistrement, `main/index.ts` passe les réglages précédents : un champ vide ne remet plus tout à zéro (clés API comprises).
- **Tool Manager** : `defineTool` applique les défauts Zod avant `summarize`, `describeCommand` et `isDestructive` — la confirmation voit les mêmes valeurs que `execute`.
- **Agent** : si tous les appels d’un tour ont été refusés, la réponse est un texte fixe (« je n’ai rien fait… »), le modèle n’est pas relancé (même logique que Spotify / YouTube forcés). Les messages `tool` portent `toolStatus` pour que l’historique affiche « refusé » / « échec ».
- **PowerShell** : `runPowerShell` force la sortie UTF-8 (`POWERSHELL_UTF8_PREAMBLE`). Un texte venu du modèle n’entre dans un script que via `psQuote` (apostrophes), jamais entre guillemets doubles (`$(...)` s’y exécuterait). Exception (5.0.64) : la voix des enceintes lance un script PowerShell **constant** (`windowsSpeechScript`, `System.Speech.Synthesis`, `$ErrorActionPreference = 'Stop'`) par `powershell.exe -File` ; les deux chemins temporaires lui sont passés en arguments (`runPowerShellFile`), et le texte à lire est écrit dans le fichier d'entrée : rien d'extérieur n'entre dans le script. `get_system_errors` teste `NoMatchingEventsFound`, pas le message anglais.
- **Fenêtre** : `will-navigate` bloque toute navigation hors de l’interface ; un lien cliqué s’ouvre dans le navigateur seulement s’il est `http(s)`. `show()` recentre selon la largeur réelle (tableau de bord compris).
- **`take_screenshot`** : sans argument = écran principal (`getPrimaryDisplay`), source choisie par `display_id`, `getSources` borné à 15 s (`SCREENSHOT_TIMEOUT_MS`) avec un message d’erreur au lieu de rester « en cours ».
- **Journal d’audit** : écritures en file (`FileAuditLogStore`), plus d’entrée perdue quand deux outils finissent ensemble.
- **YouTube** : `loadYoutubePlayer` essaie tous les clients avant d’accepter un refus ; si YouTube bloque (`LOGIN_REQUIRED`, anti-robot), la réponse le dit (`youtubeRefusedMessage`) au lieu de prétendre « pas de sous-titres ». L’écoute abandonne après 5 min sans progression du renderer (`LISTEN_IDLE_TIMEOUT_MS`). Le filtre de chiffres garde les retours à la ligne (paragraphe puis points).
- **Mise à jour** : aucun contrôle périodique une fois la mise à jour téléchargée (le bouton « Installer » reste).
- **Voix** : `cancel()` de la synthèse (`interrupted` / `canceled`) n’est pas une erreur. Micro choisi débranché → micro par défaut ; erreurs `getUserMedia` en français.
- **Statut** : le fournisseur de démo (`mock`, défaut d’une première installation) s’affiche « démonstration », jamais « en ligne » (`lib/runtimeStatus.ts`).

## Ce qu’il ne faut pas casser

- **Le Tool Manager comme seul passage** vers le système. Pas d’`exec` / `fs` / `shell.openExternal` déclenché par le renderer (exceptions : un lien `http(s)` cliqué, ouvert dans le navigateur par `window.ts` ; l’URI fixe `ms-settings:privacy-microphone`, sans paramètre venu du renderer ; 5.0.63 : les deux lectures fixes `tailscale status --json` et `tailscale serve status --json`, sans paramètre venu du renderer).
- **Preload étroit** (`contextIsolation: true`, `nodeIntegration: false`). Pas d’`ipcRenderer` brut dans React.
- **`packages/core` sans Electron.**
- **Clés uniquement dans `settings.json`**, jamais d’env, jamais dans git (`.gitignore` ignore `.env`).
- **`forceConfirm`** sur `run_command`, `delete_file`, mutations SiteBlock, indexation/effacement mémoire. `ConfirmationCard` doit montrer `command` tel quel pour le shell.
- **Protocole `jarvis-oww:` + extraResources** (`voice-assets/`) pour le runtime ONNX, Whisper, openWakeWord et Vosk. Ne pas remettre les ONNX dans asar ni charger transformers depuis jsDelivr. Depuis le 21 décembre 2026 (« Whisper rapide », décision de l’utilisateur), `@huggingface/transformers` (build Node) et `onnxruntime-node` (Windows x64 seulement, sans DirectML) partent dans l’installateur, hors asar (`asarUnpack`), pour le Whisper des enceintes dans le processus principal (`speaker/nativeWhisper.ts`) ; `onnxruntime-web` reste exclu (bundlé par Vite dans la fenêtre).
- **Whisper** : garder la configuration « modèle local » de transformers.js (`configureTransformersEnv`) et `preprocessor_config.json` / `tokenizer*.json` dans `REQUIRED_VOICE_ASSETS`.
- **UI** : overlay compact sous 1100 px, tableau de bord au-dessus. Ne pas retirer les confirmations. Automatisation reste « Bientôt ».
- **Google** : outils absents du catalogue sans compte connecté ; écritures `confirm` **sans catégorie** (aucune politique ne les retire) ; envoi, suppression d’événement et écrasement de plage en `forceConfirm` ; relecture avant « fait » ; aucun outil de suppression de mail ; jetons via `safeStorage` seulement ; port 53125 (Spotify garde 53124).
- **Spotify PKCE** sans secret ; URI de redirect exacte ; outils `safe`.
- **SiteBlock loopback** uniquement.
- **Embeddings mémoire** : Ollama local seulement.
- **Recherche Google sans clé** comme repli. Ne pas rendre Brave obligatoire.
- **Recherche d’actualité (0.4.21)** : l’outil `web_search_current` reste interne (hors catalogue du modèle) ; le bloc des sources reste retiré de la synthèse vocale ; une recherche vide se dit, jamais une réponse de mémoire présentée comme actuelle. Ne pas dérouter l’horloge, Spotify, Google, la mémoire, les possessifs, le PC ni la bourse.
- **STT `browser-local`** : ne pas le réenregistrer.
- **`ort.wasm.min.mjs`** (pas `ort.min.mjs`), un seul onnxruntime-web pour Whisper et le mot de réveil.
- **Instance unique** (`requestSingleInstanceLock`), tray qui ne quitte pas à la fermeture de fenêtre, `stayVisibleOnBlur` par défaut.
- **Version** : bump `apps/desktop/package.json`, pas seulement la racine.
- **Modèles / voix réelles** : ne pas committer `voice-assets/**` (sauf son README), `test-fixtures/*.wav|mp3`.
- **Jarvis Développeur** : coupé par défaut ; outils `dev_*` dans leur propre gestionnaire, jamais dans le catalogue du chat ; une commande refusée par `classifyCommand` ne démarre jamais (`runner.ts`) ; jamais de push ni de publication ; `chat-unchanged.test.ts` reste vert sans régénérer ses fichiers.
- **Modèle de code (0.4.24)** : aucun téléchargement avant la validation de la configuration, et jamais sans la carte de confirmation ; Jarvis ne change jamais les variables du serveur Ollama (il les montre et attend la confirmation) ; `ollama-unchanged.test.ts` reste vert sans régénérer ses fichiers.
- **Tâches de code (0.4.25)** : toute écriture dans une copie isolée `jarvis-dev/*`, jamais dans la copie de l’utilisateur ; cœur, hors plan, suppression, retour arrière, « jeter » et dépendances toujours confirmés ; revue du diff avant les tests ; liste fixe de tests ; jamais de push ni de publication ; le chat garde la priorité sans qu’aucun fichier du chat ne change.
- **Profil Jarvis (0.5.0)** : valeurs identiques à 0.4.26, vérifiées par `engine/profiles/jarvis.test.ts` sans régénération ; `maxFixAttempts` absent = 3 ; aucune clé de rattachement vide dans le journal ; aucun modèle de code choisi d’avance.
- **Moteur (0.5.1)** : tout ce qui est propre à Windows dans `main/developer/` passe par `platform/` (garde : `platform/platform.test.ts`) ; une citation n’est « vérifiée » que relue dans le fichier ; le banc réel ne télécharge et ne choisit aucun modèle, et une tâche dont le fait de référence a disparu est « non mesurable », jamais réussie.
- **Jarvis 5.0 (5.0.0)** : tout ce qui précède à la fois ; le numéro de version ne prend jamais de suffixe (`-beta` changerait le canal de l'updater).
- **Petits modèles (5.0.1)** : chaque gabarit marche sans modèle (le Pong est jouable tel quel) ; une mission que le modèle Codeur ne peut pas tenir n'est jamais lancée en silence (`assessMission`) ; une correction qui reproduit le même échec arrête la boucle ; chaque étape garde son plafond de jetons et sa durée (`STEP_LIMITS`, `BENCH_LIMITS`) ; un JSON manquant après une relance mène à un secours écrit sur la ligne ; les fichiers de structure d'un gabarit restent toujours confirmés ; « Appliquer » d'un projet neuf vise ce projet, jamais le dépôt de Jarvis ; le chat garde le `fetch` global.
- **Améliorer et compétences (0.5.5)** : une proposition sans preuve relue par Jarvis n'est jamais retenue ni transformée en mission ; « Améliorer » ne modifie rien ; une compétence reste un projet à part avec `"chat": false`, le catalogue du chat ne change pas.
- **.NET (0.5.4)** : seules `dotnet build|test <solution> --no-restore` sont automatiques, et seulement dans la copie isolée ; tout ce qui télécharge, lance ou installe redemande ; jamais de publication NuGet ni de MSBuild direct ; jamais de droits administrateur ni de vrai fichier hosts dans les tests ; le SDK n'est jamais installé par Jarvis.
- **Projets (0.5.3)** : la copie de l’utilisateur ne change qu’avec « Appliquer » (ou « Annuler l’application »), toujours après une carte, copie propre exigée, conflit annulé ; « Construire » jamais publié ; rien de Jarvis dans les dépôts des projets ; un projet n’a ni la mémoire, ni les missions, ni les copies isolées de Jarvis.
- **Missions (0.5.2)** : une seule boucle de modification (`TaskRun`), les spécialistes s’y branchent par `TaskHooks` ; aucun modèle choisi par Jarvis (rôle sans modèle = mission refusée) ; un seul modèle chargé à la fois ; un point bloquant du REVIEWER ne passe jamais pour une réussite ; en mode direct comme ailleurs, un fichier hors plan ou protégé n'est jamais écrit sans carte, et « Validé par le plan » au journal n'est écrit que si le plan couvre l'action (branche `claude/missions-roles-5078`).

- **Générateur (5.0.56)** : un exercice n'est accepté que vert deux fois avec sa solution et rouge sur le départ ; rien de proche de l'évaluation ; le catalogue écrit avec Claude ne devient jamais un exemple d'entraînement.
- **Catalogue et entraînement (5.0.55)** : chaque mission du catalogue garde une solution de référence vérifiée par `labCatalog.test.ts` ; une mission d'évaluation ne devient jamais un exemple ; un exemple n'est écrit que si les tests cachés sont au vert.
- **Chef d'orchestre (5.0.60)** : coupé ou absent, le chat est celui d'avant à l'identique (tests figés sans régénération) ; une équipe ne reçoit que ses outils ; un calcul n'est fait sans modèle que si la demande n'est qu'une opération ; une réponse illisible du cerveau renvoie au chat d'avant, jamais à une équipe devinée ; `recoverToolCalls` n'est passé au chat qu'en mode orchestre.
- **Générateur exigeant (5.0.59)** : une phrase qui cite le test caché est retirée, jamais l'exercice accepté avec elle ; un quasi-doublon ou des tests qui laissent passer plus des deux tiers des erreurs glissées ne sont jamais acceptés ; le nettoyage du cahier garde toujours une copie et la raison de chaque écart.
- **Robot** : outils `rover_*` absents sans adresse et hors des tours sans rapport ; mouvements toujours confirmés (sans catégorie), arrêts jamais ; un mouvement annulé ou sans réponse envoie `/api/stop` ; réseau local seulement ; `roverBaseUrl`/`roverToken` sans défaut Zod.
- **Écoute (5.0.62)** : la discussion vocale se ferme seule après `followUpSeconds` sans parole (jamais d'écoute infinie) ; une mention de Jarvis n'envoie rien ; une phrase de suivi n'est écartée que sur un « non » clair, jamais sur une erreur ou un délai ; la vérification ne touche ni au texte tapé ni à la commande qui suit « Jarvis » ; l'avis franc reste dans les équipes du chef d'orchestre, le chat sans orchestre ne change pas.
- **Enceintes (5.0.64)** : coupé par défaut, coupé = aucun port ; port 53131 ouvert sur le réseau local mais toute adresse distante non privée refusée (403) ; aucun appel `/api/speaker/*` sans jeton ; seule l'empreinte des jetons sur le PC ; **toute carte de confirmation venue d'une enceinte est refusée d'office** (aucun écran pour la lire), et le modèle n'est pas relancé ; une `ChatSession` par enceinte, jamais celle de la fenêtre ni du téléphone ; le texte du modèle n'entre jamais dans le script PowerShell de la voix (script constant, texte lu depuis un fichier temporaire, chemins en arguments) ; corps WAV ≤ 1,5 Mo, 16 kHz mono seulement ; l'état des enceintes reste hors de `settings.json`.
- **Enceinte rapide** : les réglages `speakerFastMode`, `speakerVoice`, `speakerPreloadWhisper`, `speakerWarmup`, `speakerRulesAddressee`, `speakerKeepAwake` sont absents par défaut (`parseSettings({})` ne gagne aucune clé) ; le journal `enceinte-chrono.jsonl` ne contient que des durées et un chemin, jamais le texte dit ; une carte venue d'une enceinte reste refusée ; un « stop » ne lance pas de modèle ; la fenêtre, le téléphone et le chat tapé ne passent pas par les phrases réflexes ni par la vérification « règles seulement ».
- **Brancher une enceinte** : le pont coupé n'ouvre aucun port et aucune annonce mDNS ; `parseSettings({})` ne gagne aucune clé (l'état reste dans `speakers.json`) ; le mot de passe Wi-Fi et la clé en clair ne sont jamais écrits sur le disque ni dans un journal ; la clé ne se relit pas depuis la carte ; une carte de confirmation venue d'une enceinte reste refusée ; pas de `unsafe-eval` ; pas de dépendance native (`serialport`, `.node`).
- **Téléphone (5.0.63)** : coupé par défaut, coupé = aucun port ; serveur sur 127.0.0.1 uniquement, publié par Tailscale que l'utilisateur configure lui-même ; aucun appel `/api/*` sans jeton (sauf le jumelage, borné par un code de 6 chiffres, 10 minutes, 5 essais) ; seule l'empreinte des jetons sur le PC ; les confirmations restent les mêmes sur le téléphone ; le texte du modèle n'est jamais injecté comme HTML ; l'état du téléphone reste hors de `settings.json`.
- **Audit (5.0.64)** : un tour arrêté par l'utilisateur n'est ni un refus ni un échec ; « Fermé » / « fait » seulement après vérification ; « Enregistrer » n'envoie que les clés changées ; une commande vocale qui appelle Jarvis (« Attends Jarvis, … ») n'est jamais jetée comme mention ; les bulles d'outil restent en français ; sous Windows, à l'expiration du délai d'une commande, `taskkill /T /F` part avant tout signal (repli SIGTERM/SIGKILL seulement s'il échoue) ; `close_application` garde un seul délai partagé pour tous les processus et dit « accès refusé » au lieu d'échouer.
- **Robot enceinte (5.0.66)** : la voix est `robot/voix/`, jamais le service de pilotage ; rien n'est envoyé au PC avant le mot de réveil ; le « stop » local reste actif pendant la requête et la lecture ; le micro de la discussion est coupé pendant la lecture et 300 ms après ; une action à confirmer dite depuis l'enceinte reste refusée par le pont du PC.
- **Caractère** : la fiche n'entre que dans les consignes des équipes du chef d'orchestre, jamais dans le chat sans orchestre ni chez le cerveau ; `persona` absent ou coupé = prompt, accueil et profil du premier lancement inchangés ; la fiche ne modifie jamais les règles d'action (outils, confirmations, résultats jamais inventés) ; Jarvis reste honnête sur ce qu'il est, ne prétend jamais être humain ni avoir un corps ou une vie ; réponses vocales courtes ; aucun texte de la fiche dans les données d'entraînement.
- **Appels relus (5.0.54)** : `recoverToolCalls` reste une option du modèle de code et du laboratoire, jamais du chat sans décision ; un appel relu ne vise qu'un outil proposé à ce tour ; un texte illisible reste une erreur, jamais un appel deviné.
- **Entraînement de l'élève (5.0.65)** : aucun texte écrit par Claude ou Cursor n'entre dans les données d'entraînement (les tests n'utilisent que des exemples synthétiques marqués `synthetique-test`, jamais copiés dans le cahier) ; l'examen ne fuit jamais dans l'entraînement (`lab:prepare` écarte et liste tout exemple proche d'une mission d'`evalCatalog()`, et refuse de préparer sous 100 exemples gardés) ; le modèle entraîné (`jarvis-coder`) ne remplace jamais rien tout seul : il s'ajoute dans Ollama et le choix revient à l'utilisateur après `lab:compare`.
- **Voix Piper (5.0.67)** : défaut TTS inchangé (`browser-local`) ; Piper = processus séparé, texte jamais en argument de ligne de commande ; espeak-ng jamais lié dans l'appli ; repli voix Windows sur l'enceinte si Piper manque ; `chat-unchanged.test.ts` vert sans régénération.
- **Trieur (5.0.68)** : coupé par défaut (`orchestra.router` absent) ; aucune phrase utilisateur dans le dépôt ; l'examen ne complète jamais avec des phrases inventées ; l'examen ne fuit pas dans `trieur:generer` (proximité ≥ 0,40 écartée) ; `jarvis-trieur` ne remplace rien tout seul ; chat sans orchestre et orchestre sans trieur = comportement d'avant (`chat-unchanged`, `ollama-unchanged` verts sans régénération).
- **Missions depuis la discussion (5.0.68)** : `developer.chatMissions` absent ou faux = chat inchangé ; seul `proposer_mission` s'ajoute à l'équipe Code (jamais les `dev_*`) ; rien ne démarre sans « Lancer » ; une mission en cours bloque une nouvelle proposition ; l'enceinte ne lance jamais une mission ; `chat-unchanged.test.ts` vert sans régénération.
- **Mission directe (5.0.69)** : objectif sur le chemin direct = phrase utilisateur uniquement ; pastille `mission directe` sans appel au modèle Code ; filet si mission écrite en texte ; avec `chatMissions`, pas de redirection fenêtre → panneau Développeur ; `detect.test.ts` et `chat-missions-direct.test.ts` verts sans régénération des `__golden__`.
- **Jarvis Imager** : seules les sept tailles natives SDXL partent à Forge, jamais une génération directe en grand ; le 7B ne rédige pas la consigne Stable Diffusion (il transmet demande, projet, type, nombre de personnes) ; un modèle absent du disque n'est jamais choisi (repli SDXL de base) ; un rendu anime demandé ne part jamais en silence sur un modèle photo (avertissement + ligne du `.txt`), et un modèle anime n'est jamais pris pour une photo tant qu'un modèle photo est présent ; Juggernaut XI reste hors de tout usage commercial ; ADetailer n'est demandé que pour les personnes et seulement s'il est chargé par Forge ; les règles vivent dans `imager_rules.yaml`, jamais en dur ailleurs que dans leurs défauts ; une demande d'image (« génère une image de X de Y », « dessine X de Y ») n'est jamais prise pour un morceau Spotify, à l'enceinte comme dans la fenêtre.
- **Mode direct d'Imager** : un tour `/image` ou repéré par règles n'appelle **jamais** un modèle de langage (ni reformulation, ni jugement) et n'est jamais renvoyé au modèle, à la mémoire ni à l'apprentissage ; `generer_image` reçoit la demande mot pour mot (`currentTurn`), le 7B ne rédige plus de prompt ; « Améliorer mon prompt » n'est que des règles et un dictionnaire ; une demande venue de l'interface est bornée (`normalizeDirectRequest`) avant Forge ; Forge gardé chargé seulement panneau ouvert et option active, et une erreur recharge toujours le modèle.
- **Module images** : `images` absent ou coupé = catalogue, équipes et prompts d'avant ; aucun fichier lourd dans Git (Forge, modèles, images, LoRA restent hors dépôt) ; après chaque génération, réussie ou non, le modèle de langage est rechargé ; un Forge lancé par l'utilisateur n'est jamais arrêté par Jarvis ; l'API de Forge n'est jointe qu'en boucle locale ; Jarvis ne modifie jamais les variables du serveur Ollama (`keep_alive` par requête seulement) ; le fichier `.txt` compagnon est écrit pour chaque image ; une photo jointe n'est jamais envoyée au modèle de langage (seul son chemin, en note) et reste dans le dossier des images ; le renderer ne peut faire ouvrir qu'un fichier du dossier des images (`images:open`), jamais un autre chemin.
- **Lot A (fiabilité)** : `parseSettings({})` ne gagne pas `backup` ; le bilan ne télécharge ni ne relance rien ; un arrêt n’attend pas une carte ; la restauration et « tout effacer » passent par une carte ; le coffre n’envoie jamais une clé à la fenêtre ; sans chiffrement les clés restent dans `settings.json` comme avant ; `chat-unchanged`, `ollama-unchanged`, `orchestra-session`, `machineProfile` et `profiles/jarvis` restent verts sans régénérer les `__golden__`.

Travaux **hors scope** de cet arbre (ne pas les reprendre ici) : publication GitHub.

## Contrats 0.4.14

- **Outil** : `ToolResult.outcome` vaut `success`, `recoverable`, `definitive`, `timeout`, `cancelled` ou `missing_dependency`. `content` est une phrase française. `technicalDetail` est le journal. `ok` reste le booléen historique.
- **Secrets** : `redactSecrets` / `redactValue` avant l’audit et `debugLog`. Le drapeau est `settings.debugLogging`.
- **Web** : `web_search` et `web_research` (2 à 4 requêtes, dédoublonnage, lecture, comparaison). Libellés `FAIT`, `SOURCE`, `INTERPRÉTATION`, `INCERTITUDE`. HTML sans clé. Le premier lien n’est pas un fait.
- **Spotify** : succès seulement si `is_playing === true` et l’URI en cours est celle demandée. Redirect PKCE inchangé : `http://127.0.0.1:53124/callback`.
- **Mémoire** : `remember_jarvis`, `search_jarvis_memory`, `index_folder`, `search_documents`, `read_document`, `remember_video`. Passages seulement, jamais l’index entier dans le prompt. Embeddings `nomic-embed-text` si le modèle est là, sinon lexical.
- **Vidéo** : segments, score 0–100, synthèse, cadre finance, mémoire vidéo. `visionHook` répond « vision indisponible » sans prétendre lire un graphique.
- **Réveil** : buffer circulaire et cooldown dans le chemin openWakeWord existant. `scripts/setup-openwakeword.mjs` délègue à `setup-voice-assets.mjs`. Un seul `onnxruntime-web` 1.31. Whisper et `jarvis-oww` inchangés.

## Micro 0.4.16 — à ne pas défaire

- Un seul `getUserMedia` (le service `microphone`), contraintes brutes, `getUserMedia` borné, reprise sur `ended` / `devicechange` / contrôle 5 s.
- `micError` ne contient que des échecs du micro, avec le nom exact de l’erreur. Jamais « Micro indisponible » seul.
- Le choix du micro s’applique tout de suite ; l’étape « Accès au micro » passe en premier dans « Tester la voix ».
- Autorisations : `setPermissionRequestHandler` (micro seul, depuis l’interface) **et** `setPermissionCheckHandler` (audio accordé, caméra refusée), décisions journalisées (`main/mediaPermissions.ts`).
- `backgroundThrottling: false` : la fenêtre masquée écoute toujours.
- Whisper ne tourne qu’après un réveil (ou en repli si Vosk manque). Depuis 0.4.17 il tourne dans un worker (voir « 0.4.17 ») ; s’il retombe dans la page, chaque inférence y bloque l’interface. Avec le déclencheur Whisper de 0.4.15, un son continu dans l’entrée retardait `getUserMedia` de 18 à 65 s (mesuré sur la VM).

## À ne pas casser, par chantier

### 5.0.81 — l'atelier 3D dans la Live (branche `claude/live-5081`)

- rien ne part à l'imprimante sans la carte de confirmation ; jamais depuis une enceinte ; « lancée » seulement si l'imprimante le dit ;
- les préréglages OrcaSlicer de l'utilisateur sont lus, jamais modifiés ; `job_queue/start` n'est jamais appelé, la file reste en pause ;
- une pièce dont le contrôle rate n'est jamais montrée comme bonne ; une cote n'est jamais inventée (cotes d'un composant : mesurées, trouvées avec leur source, ou « large » et dites telles) ;
- `parseSettings({})` ne gagne aucune clé (`printer` est facultatif) ; les `__golden__` ne sont pas régénérés ;
- la fenêtre ne lit que les fichiers `.stl` et `.png` des dossiers de pièces (`atelier:fichier`), jamais un autre chemin.

### 5.0.82 — modèles libérés après usage, ratés de la 5.0.81 (branche `claude/live-5082`)

- Jarvis ne décharge que ses modèles de discussion (`modelsToRelease`), jamais celui d'une mission, de la vision ou d'un autre programme, et jamais pendant un tour, une mission ou un entraînement ;
- aucun `keep_alive` négatif : un modèle ne reste jamais chargé sans limite ; les variables du serveur Ollama ne sont jamais modifiées ;
- « où est le fichier » n'ouvre que le dossier de la pièce à l'écran, depuis la fenêtre ; jamais un chemin venu de la phrase, jamais depuis le téléphone ou une enceinte ;
- « fais moins haut » sur une pièce reste un changement ; « imprime le fichier boite.gcode » reste une impression.
- **Correctif du 7 décembre (avant publication)** : une demande de modélisation 3D va toujours à l'atelier (`demandeModelisation`, `packages/core/src/atelier/approche.ts` : modélise, fabrique-moi, imprime-moi un objet, fais-moi en 3D, ou « dessine » avec des cotes ou un mot de pièce ; « dessine-moi un chat » reste à Imager, un logiciel reste à l'équipe Code, `objetLogiciel`). Objet sans modèle : la forme connue la plus proche aux cotes dites (`formeApprochee` : tour, bloc, cube = socle carré plein ; disque, colonne = socle rond ; base rectangulaire = cale aux deux bouts égaux, qui le reste quand la hauteur change, `garderBlocPlein` ; plus haut que 10 cm = boîte creuse, dite), proposée avec « ça te va ? » ; une cote manquante est demandée, une cote hors limites est dite ; rien d'approchant = dit, avec ce que l'atelier sait faire. Seulement sans pièce à l'écran (« fais un trou de 8 » change la pièce). Essais : `approche.test.ts` (31 phrases atelier, 15 Imager, 15 Code), `atelier-session.test.ts`, `tourAtelier.test.ts` (fenêtre, téléphone, enceinte).

### 5.0.79 — Jarvis Live : l'écran de l'enceinte (branche `claude/live-5079`)

l'écran ne bloque jamais le réveil, le micro ni le son ; un en-tête illisible ne change rien à l'écran ; un texte trop long est coupé sans casser une lettre accentuée, et une lettre accentuée entière en fin de texte est gardée.

### Informations sur l'écran de l'enceinte, côté PC (branche `claude/ecran-infos`, dans la Live 5.0.79)

sans enceinte reliée, catalogue, chemins et réponses sont ceux d'avant (`catalog-speaker-screen.test.ts`) ; l'information ne part jamais sans jeton ; `parseSettings({})` ne gagne aucune clé ; les `__golden__` ne sont pas régénérés.

### Corrections 5.0.80 : mémoire apprise, règle express à outil, outils qui rataient (Live 5.0.80, branche `claude/live-5080`)

- une phrase qui commence seulement par « non » ne devient jamais une règle validée toute seule ;
- le rappel ne compte pas les petits mots, et l'en-tête des règles ne dit jamais de ne pas appeler un outil ;
- une règle express n'appelle qu'un outil de `EXPRESS_RULE_TOOLS` (lecture, sans argument, sans carte), et garde ses phrases pour et contre ;
- un nom d'outil seul entre accolades n'est un appel que pour un outil proposé sans paramètre obligatoire, et jamais dans le chat sans orchestre ;
- après « suivant » ou « précédent », Spotify est relu : jamais « Morceau suivant » sans savoir ce qui joue ;
- les données de Live ne sont jamais modifiées par un banc : copie temporaire seulement.

### Cerveau Qwen 4, banc du cerveau, couper la parole (branche `qwen4-cerveau`, nuit du 21 décembre 2026)

une enceinte non modifiée garde exactement le même comportement ; `orchestra.cerveau` absent = 7B et équipes comme avant ; un réglage inconnu de `cerveau` n'efface que le bloc orchestre (règle de `parseSettings`).

### Corrections du 22 décembre 2026 (branche `corrections-22-dec`, partie de `outils-qwen4`)

- une phrase sans mot de musique qui ressemble à une demande ne lance jamais Spotify ; dans le doute Jarvis demande, il ne devine pas ;
- « Je n'ai pas compris » n'est jamais dit sur un doute : il faut « incompris » au tri **et** un « charabia » clair à la seconde question ; une demande claire que personne ne sait faire va à l'équipe Conversation ;
- « réfléchis bien » passe avant la musique ; une comparaison ne répond jamais de mémoire ni par « va voir tel site » ;
- aucun fichier de résultats d'un banc ne contient le lieu du domicile, un nom de machine ni un identifiant de matériel de l'utilisateur (`masquerLieu` ; identifiants de cartes graphiques inventés dans les tests) : le dépôt est public ;
- `heavyFetch` ne sert qu'à la tête ; le flux du téléphone ne reste jamais muet plus de 10 s ; `/api/turn` exige le jeton et ne rend que le tour de l'appareil qui demande ;
- aucun réglage sensible dans `PHONE_SETTING_FIELDS` (`isSensitiveSettingPath`, testé contre le schéma) ; `parseSettings({})` ne gagne aucune clé ;
- `orchestra.cartes` absent = un seul serveur, rien n'est lancé ni lu ; Jarvis n'arrête que les serveurs de modèles qu'il a lancés (ou notés) et ne change jamais les variables du serveur Ollama de l'utilisateur ; serveurs pas prêts = serveur habituel, jamais une demande perdue.

### Bases du quotidien : listes, rappels, minuteurs, réveils, carnet de notes (branche `bases-quotidien`, 24 décembre 2026)

- sans la dépendance `pensebete`, la session, le catalogue et les consignes sont ceux d'avant ; `parseSettings({})` ne gagne aucune clé ; les `__golden__` ne sont pas régénérés ;
- « je ne peux pas » ne sort jamais pour une liste, un rappel, un minuteur, un réveil ou une note : règles d'abord, équipe Quotidien ensuite ;
- pas de faux positif : « retiens que… » reste la mémoire, « ajoute un rendez-vous… » et « rappelle-moi mes rendez-vous de demain » restent l'agenda Google, « rappelle-moi le nom de… » reste une question ; musique, processus, fichiers, atelier, imprimante, horloge et calcul ne sont jamais pris (`quotidien.test.mjs`, `phrases-dictees.test.ts`) ;
- rien n'est jamais effacé pour de bon : tâche retirée, liste supprimée et note supprimée se reprennent (un rappel annulé reste dans le fichier, 200 anciens au plus, mais aucune commande ne le reprend) ; supprimer ou vider une liste entière demande un « oui » de vive voix, jamais une carte, jamais le modèle seul ;
- une note n'est écrite que dans le dossier des notes, et « C'est noté » n'est dit qu'après relecture du fichier ; le carnet n'est pas la mémoire sur l'utilisateur ;
- un rappel n'est dit « posé » qu'une fois écrit sur le disque ; un jour sans heure donne une heure par défaut **dite** dans la réponse ; un rappel manqué est annoncé une fois, sans son sur une enceinte ;
- une annonce ne part vers une enceinte qu'avec son jeton, sur le réseau privé, et jamais pont coupé ; une enceinte non reprogrammée garde son comportement ;
- les sorties d'un rappel passent par les canaux (`addChannel`) : ne pas écrire une sortie en dur dans le service ;
- une mission d'essai du banc ne contient aucune donnée personnelle (phrases inventées), et le banc n'est jamais lancé avec de vrais modèles sans que la carte graphique soit libre ;
- téléphone, notifications : une adresse d'abonnement hors de `PUSH_SERVICE_HOSTS` n'est jamais appelée ; la clé privée VAPID ne quitte jamais le PC (ni la page, ni la sauvegarde, ni le journal) ; le journal ne porte ni le texte d'un rappel ni l'adresse d'un abonnement ; une notification par rappel ; accès téléphone coupé = rien d'envoyé ; pas de dépendance ajoutée pour le Web Push ;
- téléphone, fichiers : seuls les fichiers des quatre dossiers de ce que Jarvis fabrique sont offerts, au seul appareil qui a demandé, par un identifiant opaque ; un chemin du PC n'est jamais envoyé au téléphone ; jamais de HTML ni d'exécutable dans `PHONE_SHARE_TYPES` ;
- raccourci Siri : la clé du raccourci n'ouvre que `/api/siri` (ni réglages, ni discussions, ni fichiers, ni `/api/quotidien`) et le jeton d'un téléphone n'ouvre pas `/api/siri` ; seule l'empreinte de la clé est sur le disque, la clé n'est rendue qu'une fois et la page ne la garde pas ; **toute carte de confirmation est refusée d'office et dite**, aucune mission n'est lancée ; une session par clé, jamais celle de la page ni de la fenêtre ; chaque réponse, même un refus, porte une phrase `dire` ; `phone.json` ne gagne la clé `shortcuts` que s'il existe une clé ; le guide dit toujours ce qui n'a pas été vérifié sur un iPhone.

### Outils manquants, lot 1 : filet de sécurité et outils regroupés des équipes (branche `bases-quotidien`, 24 décembre 2026)

- le catalogue enregistré, le chat sans chef d'orchestre et les `__golden__` ne connaissent ni les façades ni le filet ; `parseSettings({})` ne gagne aucune clé ;
- une façade n'exécute rien elle-même et ne retire jamais une confirmation : l'outil réel passe par le gestionnaire d'origine ; aucune fonction des outils regroupés ne se perd (`teamFacades.test.ts`) ;
- un nouvel outil d'équipe va dans `TEAM_SPECS` sous le nom que voit l'équipe ; s'il ressemble à un autre, le regrouper dans `teamFacades.ts` plutôt que l'ajouter à côté ;
- au plus un changement d'équipe par tour, puis une fin honnête : jamais de boucle, jamais une action annoncée sans outil ;
- une équipe ne devine pas une information qui manque : elle demande ; une question en attente n'avale pas un ordre sans rapport ;
- `changements-de-famille.json` contient les phrases de l'utilisateur : jamais dans le dépôt (public), jamais envoyé.

### Outils manquants, lot 2 : vérifier avant de dire « c'est fait », et lot 1 bis (branche `bases-quotidien`, 24 décembre 2026)

- un outil qui agit ne rend « fait » qu'après avoir relu le résultat ; sinon `toolUnverified` ou un échec avec sa raison en une phrase française ;
- un outil de lecture ajouté doit être reconnu par `isReadOnlyTool`, un outil qui agit jamais (essai dans `safety-net-session.test.ts`) ; un nouveau verbe d'action va dans les groupes de `claimGuard.ts`, avec ses phrases pour et contre ;
- le garde ne relance qu'une fois par tour et n'appelle jamais un second modèle pour juger ; une réponse ordinaire n'est ni retenue ni changée ;
- une action confirmée par une carte n'est jamais refaite sans redemander ;
- une politesse, une offre ou une question de discussion n'est jamais une question en attente ;
- une phrase d'échec changée dans un outil doit l'être dans `pannes.mjs` ; les règles nouvelles gardent leurs phrases pour et contre (`phrases-24-dec.test.ts`).

### Outils manquants, lots 2 bis et 3a : écraser demande un accord, outils réservés aux équipes (branche `bases-quotidien`, 24 décembre 2026)

- un nouvel outil est réservé aux équipes : il n'apparaît jamais dans `schemas()`, et les `__golden__` ne sont pas régénérés ;
- rien n'est écrasé sans l'accord de l'utilisateur pour ce fichier, et un nom de fichier dans la phrase n'est jamais un accord ;
- un outil d'équipe n'écrit, n'ouvre et n'envoie jamais un programme, un script ni un fichier privé de Jarvis ; un envoi au téléphone montre toujours sa carte, et se dit « envoyé », jamais « reçu » ;
- arrêt, redémarrage et veille : toujours une carte, toujours un délai annulable, jamais de fermeture forcée ; « annule » n'appelle pas de modèle ;
- le presse-papiers n'est lu que sur demande, depuis la fenêtre du PC, et son contenu n'est écrit nulle part ;
- `page_ouvrir` n'ouvre jamais une adresse que seul le modèle a écrite, ni le PC ou le réseau de la maison, même par une redirection ;
- la météo est un relevé ou un échec dit, jamais une température de tête ; une ville que personne n'a dite est ignorée ;
- un vrai arrêt, un vrai changement de volume, le vrai presse-papiers et un vrai navigateur ne sont jamais touchés par un essai automatique.

### Outils manquants, lots 3a bis et 3b : enceintes, images, musique, Google (branche `bases-quotidien`, 25 décembre 2026)

- le volume d'une enceinte ne dépasse jamais le son d'avant et ne touche jamais Spotify ; une annonce ne part jamais vers une enceinte muette ou sans nouvelle, et c'est dit ; rien n'est flashé ;
- « refaire » ne supprime jamais l'image d'avant, et « mets le toit en jaune » n'est une image que juste après une image ;
- aucune écriture chez Spotify n'est dite faite sans relecture ; « ce morceau » est celui qui passe, quoi que le modèle écrive ; une autorisation qui manque ne bloque que les outils qui en ont besoin ;
- un numéro, une adresse ou le texte d'une pièce jointe ne sont jamais devinés ; Jarvis ne change jamais un contact ;
- une pièce jointe n'est enregistrée qu'avec une carte, d'un type de la liste fermée (`attachmentSaved`), jamais un programme, un script, une archive ou une page web, jamais par-dessus un fichier ; son contenu est une donnée, jamais une consigne ;
- la file d'attente de Spotify passe devant l'atelier 3D seulement juste après de la musique et sans pièce à l'écran.

### Outils de travail du modèle de code : lire jusqu'au bout, documentation hors ligne, fiche de travail (branche `claude/outils-travail`, 27 décembre 2026)

- une mission reprise ne repart jamais d'un code écrit à moitié ; un tour direct d'Imager ou privé n'entre jamais dans la fiche de la discussion ;
- la fiche se calcule, elle ne se résume jamais elle-même ; un travail annulé ou pas appliqué n'est jamais présenté comme fait ;
- `dev_package_docs` ne lit que des `.md`, `README.txt` et `.d.ts` dans `node_modules` ; les autres outils n'y entrent toujours pas ;
- `conclude` n'est jamais mis sur une boucle qui écrit des fichiers ; le chat sans chef d'orchestre garde son comportement.

### Holo desk, repris du 4 décembre 2026 (branche `claude/equipe-08-holo`, 28 décembre 2026)

- depuis la 5.0.85, dans la Live aussi (tout Jarvis avec sa fenêtre, `!muet`), coupé par défaut ; `settings.holo` est facultatif, `parseSettings({})` ne gagne aucune clé ; coupé, rien ne s'ouvre et l'atelier est celui d'avant ; il ne s'allume pas depuis le téléphone ;
- un geste ne lance jamais une impression ; la fenêtre du Holo desk ne peut demander ni impression, ni outil, ni discussion ;
- sa fenêtre et sa session sont à part : la vidéo seulement, jamais le micro ; celle de Jarvis refuse toujours la caméra ; fermer détruit la fenêtre, donc coupe la caméra ; aucune image ni point des mains gardé ;
- jamais une autre webcam que celle choisie, jamais une au hasard s'il y en a plusieurs, jamais une que « Les yeux » notent dans une chambre (`choisirWebcams`) ; décocher le Holo desk ferme sa fenêtre ;
- une ancienne version rouverte n'écrase jamais une version plus récente (`numeroReserve`, `etapes.ts`) ; une discussion sans pièce ne vise celle du Holo desk que sur le PC, fenêtre ouverte ou fermée depuis moins de dix minutes ;
- MediaPipe ne vient que du disque, empreintes contrôlées ; le modèle des mains n'est téléchargé que sur demande (`setup-holo.mjs --telecharger`) ; l'installateur emporte `voice-assets/holo` (`resources/holo`) ;
- `preload/holo.ts` ne charge qu'`electron` (une fenêtre isolée ne charge rien d'autre) ; jamais ouvert depuis le téléphone ni une enceinte ;
- « dégage ça » (08b) : montrer n'enlève rien, seule la phrase le fait, sur le PC, fenêtre ouverte ; rien d'allumé, ou allumé avant un changement de pièce ou de version = la question, jamais une partie devinée (`holoService.enlever`) ; la place d'un élément se lit dans les formes de son gabarit (`placeScad.ts`, un lecteur du dessin, jamais des motifs de texte), et une forme non reconnue n'est pas proposée ; un contrôle raté ne change rien ; sur un STL importé, seulement un morceau détaché entier (`morceaux.ts`), jamais une coupe.

### Le grand contexte de la tête (branche `claude/equipe-05a-contexte`, 28 décembre 2026)

- Qwen 4 reçoit 131 072 jetons sur un PC de 64 Go, 8 192 sinon ; la taille ne dépend jamais de la demande (Ollama rechargerait le modèle) : tout appel passe par `modelNumCtx`, et VX suit la même règle ;
- le petit modèle garde 8 192 ; sans `ramBytes`, tout est comme avant ; Ollama à court de mémoire = l'ancienne taille jusqu'au prochain lancement, jamais un texte coupé en silence ;
- un très long texte collé va à la tête, et ses phrases ne sont jamais prises pour des ordres : seules sa première phrase et sa dernière ligne le sont ; aucun bout du texte ne part dans une recherche ; ensuite, les questions de doute et le tri passent avant elle (`refersToText`) ;
- tant que la tête a un long texte sous les yeux, rien de ce qui change (heure, mémoire, résumé, notes) n'entre dans sa consigne : il va après la demande (`tail`), sinon Ollama relit tout le texte à chaque question.
- l'annonce « Je passe la main à Qwen 4… » n'est jamais relue par un modèle ni comptée comme une réponse (`withoutHandoffNotices`, `headTurn`) : rien d'écrit = une seconde fois, puis un échec dit ; la dernière ligne d'un texte collé n'est un ordre que si elle demande quelque chose ;
- le texte reste sous les yeux de la tête tant que la discussion continue sans pause de plus de trente minutes (jamais un compte de phrases ni de mots) ; après une pause, une phrase qui le désigne le fait relire et l'attente est dite, sinon le petit modèle reçoit `LOST_TEXT_NOTE` ; trop de suite : les échanges du milieu partent, par dix, jamais le texte ; un texte trop long pour être gardé : c'est dit (`LOST_TEXT_REPLY`), jamais une réponse sans lui ;
- « oublie ce texte » (ou une note collée) est une règle : elle lâche ce qui a été collé, sans modèle, sans carte (`dropsGivenText`), et aucun modèle ne le relit (`droppedTexts`) ; dans les équipes, toute la mémoire n'est jamais proposée à l'effacement si la phrase ne le demande pas en toutes lettres (`asksToEmptyMemory`) ;
- après une pause, une phrase vague (« et ensuite ? ») reçoit une réponse fixe (`LOST_TEXT_ASK`), jamais le petit modèle ; la tête qui a le texte ne passe pas la main ; une blague, un bonjour ou un merci ne passe pas par le texte.

### Prendre les devants : nouvelles, maison ou dehors, ntfy (lot 6, branche `claude/equipe-06-devants`, 28 décembre 2026)

- coupé tant que `initiative.enabled` n'est pas vrai (5.0.85) : Jarvis est alors celui d'avant ;
- Jarvis ne parle de lui-même que par `InitiativeService` (`apps/desktop/src/main/initiative/`) ; la décision est dans le cœur (`packages/core/src/initiative/`), sans modèle, avec des phrases écrites d'avance ;
- sans chef d'orchestre, la session, les boutons du téléphone et les annonces d’impression sont ceux d’avant ; `settings.initiative` est facultatif, `parseSettings({})` ne gagne aucune clé ; les annonces d'impression restent coupées par défaut ;
- une nouvelle est notée dite **avant** d'être dite (`userData/initiative/etat.json`) : elle peut manquer, jamais se répéter ; la nuit et pendant une discussion, elle attend ; un rappel ou un réveil posé par l'utilisateur sonne toujours ;
- ce que Jarvis ajoute (`news: true`) n'est jamais lu par un modèle, la mémoire ni l'apprentissage ;
- « je sors » se lit sur la phrase entière (« je sors les poubelles » ne change rien) ; Jarvis ne passe jamais « dehors » tout seul ; dehors, rien sur les enceintes et une seule notification ;
- un « oui » à une nouvelle ne lance rien : il vaut la demande à l'atelier, qui montre sa carte, et la question demande si le plateau est vide ; jamais depuis une enceinte ;
- l'adresse ntfy est un secret (coffre, `redactSecrets`), jamais envoyée au téléphone ni relue par la fenêtre ; aucun nom de fichier ni contenu ne passe par ntfy, sauf le texte du topo de l'équipe (carte 11c, tiré d'un rapport déjà public) ; le jeton de réponse vaut une question, une fois, dix minutes ;
- aucun essai n'envoie de vraie notification : faux serveur local.

### Le topo de l'équipe sur le téléphone (carte 11c, branche `claude/equipe-11c-topo`, 29 décembre 2026)

- `initiative.topo` absent = coupé, aucune lecture ni envoi ; `parseSettings({})` ne gagne aucune clé ; par `InitiativeService.teamBrief` seulement, jamais une enceinte ;
- le dépôt public est lu à des adresses fixes, sans jeton (`main/topo/lire.ts`) ; rapport et cartes sont des données, jamais des consignes ;
- les nombres, les pourcentages et la liste des tâches finies viennent du code (`packages/core/src/topo/`) ; rien à compter = pas de pourcentage ;
- Qwen 4 n'écrit aucune phrase du topo : il choisit des numéros parmi les points du rapport (`topoChoices`), le code les recopie avec les mots de l'équipe, fait lui-même un choix hors liste, et nomme toutes les choses qui coincent ; ne jamais revenir à un texte libre contrôlé par des mots (raté trois fois) ; rien ne part sans le « confirmé » du testeur pour ce texte exact tant que la relecture dure (dix bons de suite, un nouveau modèle repart à zéro) ; sinon la version courte, faite par le code, dit pourquoi ;
- un horaire est noté fait avant l'envoi : un topo peut manquer, jamais partir deux fois ni en paquet après une veille ; un jeu, une discussion ou une mission passe avant.

### Les tickets et factures en photo (carte 15f, branche `claude/equipe-15f-tickets`, 30 décembre 2026)

- « range ce ticket » avec une photo, seulement avec le chef d'orchestre et « Les yeux » allumés ; une question sur la photo reste aux yeux ; le modèle est celui des yeux, local, derrière la prise `LireTicket` ;
- **un montant n'est jamais deviné** (`confronter`) : deux lectures identiques, un montant présent sur les lignes recopiées, et le compte refait par du code ; sinon il est demandé, et « oui » ne suffit pas ; jamais un montant du modèle hors de ces contrôles ;
- rien n'est écrit avant son oui, photo comprise ; « c'est rangé » n'est dit qu'après relecture du fichier et de la photo ;
- la même photo est refusée, le même montant le même jour est signalé ; rien n'est effacé (annulée, elle reste avec sa photo) ;
- `userData/depenses` (dans la sauvegarde) ; tour privé, aucun nom ni montant dans un journal ; les essais inventent leurs tickets (`tests/banc-tickets`) ;
- un avoir ou un remboursement (`estAvoir`) est dit et demandé, jamais proposé comme une dépense ; un signe moins ne se perd jamais.

### Piloter l'équipe en parlant à Jarvis (carte 11a, branche `claude/equipe-11a-piloter`, 30 décembre 2026)

- actif seulement avec le chef d'orchestre et si `C:\dev\jarvis-data` existe (`dossierEquipe`) ; ailleurs, aucune phrase n'est prise et rien n'est lu ; aucun réglage nouveau ;
- la phrase est lue en entier par règles (`packages/core/src/equipe/phrases.ts`), jamais par un modèle ; « l'équipe de France », « mon équipe », « qu'est-ce qui m'attend demain ? » suivent leur chemin d'avant ; « ajoute ça aux tâches : … » va à l'équipe, « ajoute à mes tâches : … » reste la liste de l'utilisateur ;
- une carte « en cours » n'est dite en cours que si son journal ou la ligne « État » de son agent a moins de deux heures (`suivreCartes`) ; une carte qui porte `quand:` n'attend personne ;
- un « oui » ne compte que pour la question que Jarvis vient de poser : phrase d'après, même appareil, même discussion, dix minutes au plus ; sinon il suit son chemin et n'accorde rien ; « oui » suivi d'autre chose (« oui, mais… ») n'est noté qu'après confirmation ; un tour remplacé pendant la lecture ne laisse aucune question ouverte ;
- publier, payer, installer, supprimer, caméra, imprimante… (`demandeUnAccord`) : gardé avec `aRedire: true`, qui ne vaut pas accord ;
- une enceinte ou Siri écoute l'état et garde une idée, jamais une réponse ni un ordre ;
- les mots restent dans `C:\dev\jarvis-data\equipe-messages`, jamais dans le dépôt ni un journal ; « noté » n'est dit qu'après relecture du fichier, « lu » que sur un reçu d'agent (`equipe/messages.mjs`) ; Jarvis ne relance aucun agent ;
- GitHub sans jeton : 60 demandes par heure, partagées avec le bureau 3D ; `readTeam` garde ce qu'il a lu (`TeamMemory`), ne pas relire tout à chaque question.

### L'aperçu d'un bandeau sur la photo d'un client (carte 15e, branche `claude/equipe-15e-bandeau`, 30 décembre 2026)

- la voiture ne change pas : hors du bandeau, chaque point de l'image est celui de la photo (`packages/core/src/bandeau/poser.ts`, essai point par point) ; aucun modèle, rien à télécharger, aucun repérage automatique du pare-brise ;
- « Aperçu, sans cotes » est toujours écrit sur l'image, sans réglage pour l'enlever ;
- la photo ne quitte pas la fenêtre et n'est jamais recopiée ; seul l'aperçu est écrit, dans Documents (`main/bandeau/enregistrer.ts`), sous un nom choisi par Jarvis, jamais par-dessus un autre ;
- les quatre points sont remis dans l’ordre à chaque fois qu’on en lâche un, même quand la forme est acceptée (sinon le texte sort couché), et la ligne d’aide garde sa place (la photo ne bouge pas sous le doigt) ;
- « Enregistrer pour publier » attend les deux cases (accord du client, plaque et visages cachés) ; une nouvelle photo ou une zone découverte les redemande ; ce qui est caché l'est sous une couleur unie prise autour (`masquerZone`), jamais un flou : un flou de plaque se relit ;
- ce qui passe devant le bandeau est cherché une seule fois, à la taille de l'écran (`repererDevant`), et sert au fichier : cherché en pleine taille, le grain d'une photo effaçait le bandeau ;
- aucune photo d'un client dans le dépôt, un essai ou l'entraînement : les images d'essai sont dessinées.

### « Où j'en étais ? » (carte 15a, branche `claude/equipe-15a-ou-j-en-etais`, 30 décembre 2026)
- un souci noté comme réglé (« le problème est réglé », « j’ai réglé le problème ») n’est pas dit bloquant ; au moindre mot de doute, il le reste.
- avec le chef d'orchestre seulement, sans modèle ni réglage ; lecture seule (`packages/core/src/projets/`, `main/projets/service.ts`) : listes, notes, mémoire, et les cartes de l'équipe pour Jarvis et VX ;
- chaque ligne recopie une source et dit d'où elle vient et de quand ; rien trouvé = « je ne sais pas », jamais un modèle derrière ; une source illisible est dite ;
- une note « bloqué » n'est dite au présent que si rien n'a été noté ni coché depuis ; un souvenir est toujours dit « je ne sais pas si c'est encore vrai » ; ni fiche remplacée, ni doute ;
- « où en est X ? » n'est pris que si X est une liste, une note, ou Jarvis / VX : « ma commande » suit son chemin d'avant ; « où on en était ? » tout seul parle de la discussion ;
- l'état de l'équipe passe par `EquipeService.pourLePoint` (même lecture, même minute que la 11a) et n'est lu que pour Jarvis, VX ou « tous mes projets » ;
- le détail (`TITRE_DETAIL`) se lit à l'écran, jamais à voix haute (`stripScreenDetail`) ; une enceinte ou Siri ne le reçoit pas ;
- une carte qui porte `quand:`, quelle que soit sa valeur, n'est jamais la prochaine tâche.
### Les commandes à la voix (carte 15b, branche `claude/equipe-15b-commandes`, 30 décembre 2026)

- lues par règles, avant tout modèle (`packages/core/src/commandes/`), seulement avec le chef d'orchestre ; montants en centimes entiers, additions par du code ;
- **chaque mot doit être compris** (`net`, `LIAISON`, `MAL_LU`) : un mot en trop, et Jarvis relit ce qu'il a compris et demande au lieu de noter ; une réponse ou une correction suit la même règle, sinon la phrase garde son chemin (« finalement réveille-moi demain ») ;
- une correction se lit avec la commande sous les yeux (`lireCorrection`, son `contenu`) : ce qu'elle remplace (« pas 30 ») et l'article nommé (« le logo ») sont mis à part d'abord, puis le reste se lit comme une valeur ; une correction pas comprise est **dite**, jamais envoyée à un modèle, qui répondrait « c'est corrigé » sans rien changer ;
- un client du carnet nommé, même dans une discussion neuve (`lireOrdreDuClient`, `client.ts`) : ce qui nomme la commande et les mots du geste sont mis à part, le **reste** doit être une valeur comprise en entier. Comprise et « la commande » dite : changé ; sinon demandé ; pas comprise : « rien n'a changé », jamais un modèle derrière. Une tournure manque : ajouter un mot à `GESTE` ou `PETITS`, pas une phrase entière. Livrée, elle ne change pas sans un oui ; un rappel, un message à transmettre ou une image passent devant (`AUTRE_ORDRE`) ;
- jamais devinés : « en tout » ou « chacun », une quantité ou un jour vagues, la commande visée quand il y en a plusieurs ;
- une question ne vaut que pour la phrase d'après, même appareil, même discussion ; **la commande, elle, reste celle de la discussion** (`Commande.discussion`, écrite au carnet) : après « merci » seulement, et moins de dix minutes, une correction qui la désigne (`viseCommande` : « pas 30 », le client, l'article) la change ; si on a parlé d'autre chose, Jarvis demande si c'est elle ; si autre chose a été **fait** (volume, rappel, image), « non, 35 pas 30 » parle de cette chose, sauf s'il dit « euros »;
- **dès qu'une vente est dans la discussion (annulée ou pas finie comprise), chaque réponse d'un modèle est relue face au carnet** (`garde.ts`, `reponseFausse`) : un autre prix, un autre nombre, un autre jour, ou un changement annoncé sans être écrit, et ce qui est au carnet est dit à la place ; `suiteDeCommande` (la phrase de l'utilisateur) ne fait que durcir ou adoucir, elle ne décide jamais seule (trier sa phrase a raté trois fois) ; une tournure ajoutée garde ses essais pour et contre (`commandes-session.test.ts`) ;
- un client nommé et une phrase qui touche à sa commande (`toucheSaCommande`), laissée au modèle : un mensonge net est remplacé ; dans le doute, sa réponse sort et **la vérité est ajoutée** (`aPreciser`, « Dans ton carnet, rien n'a changé. »). Ne pas resserrer le remplacement pour attraper un mot de plus : il mange des réponses justes. Ce que le client **veut** de sa commande (`VEUT` avec l'article, « en rouge » ou « la moitié » seuls) ne va jamais au modèle ; « je garde 3 bandeaux », c'est l'utilisateur qui garde ;
- « elle est annulée ? », « quelles commandes j'ai en cours ? », « il me doit combien ? » : le carnet répond aussi (`demandeSonEtat`, `lireListe`) ; une commande annulée n'est jamais due ni en cours, dans le carnet comme dans la réponse d'un modèle (`autreEtat`) ; « il », « elle », « c'est » ne la visent que si aucun autre sujet n'est venu (`apporteUnSujet`) ; un article ou un prénom sans « la commande » ne la vise que dans sa discussion ;
- « remets-la », « annule celle de X » (`lireGeste`, `gesteSurElle`) : fait seulement si on parle encore de cette commande ; sinon demandé ; après un autre geste (musique, réunion, rappel), « la » et « celle de X » ne sont pas pris ; un tour qui n'a fait que parler ou lire ne compte pas comme un geste (`siRienFait`) ;
- « Lina a payé » (`lirePaiement`) : toujours la même réponse, le carnet ne note pas les paiements ; « on a payé », c'est l'utilisateur qui paie ; `questionNue` n'enlève que des mots qui **demandent** (dire si, vérifier que) : « tu peux me rappeler que… », « je voudrais que… » restent des ordres ;
- « c'est corrigé ? », « combien me doit X ? », « combien au total ? », « je livre quand ? » se répondent par le carnet, sans modèle (`demandeLeCarnet`) ; les paiements ne sont pas notés, et ça se dit ; « maman en veut 3 » ne change jamais la commande d'un client ;
- « c'est noté » n'est dit qu'après relecture du fichier ; un carnet illisible n'est jamais remplacé ; rien n'est effacé (annulée, elle reste ; une correction garde la version d'avant) ;
- le tour est privé (`PenseBeteTurn.private`) : ni mémoire, ni apprentissage, ni service en ligne ; aucun nom, article ni prix dans un journal ; les essais inventent leurs clients.

### La Nuée, l'aspect des fenêtres (carte 18, branche `claude/equipe-18-nuee`, 31 décembre 2026)

- réglage `aspect` (Réglages → Application → Fenêtre) : absent ou `avant`, les fenêtres d'avant à l'identique ; `parseSettings({})` ne gagne aucune clé ;
- un habillage (`renderer/src/nuee/`) : `NueeShell` place les mêmes composants que `App.tsx` et `Dashboard.tsx` ; un seul chemin pour envoyer (`UnifiedJarvisChat`, `useAccueil().sendText`), mêmes canaux, même preload ; ce qui se partage avec la grande fenêtre d'avant est dans `dashboard/useAccueil.ts` et `dashboard/cartes.tsx` ;
- une fonction qui a un bouton dans une fenêtre d'avant en a un ici (`outils.ts`, avec son essai) ; la discussion garde plus de la moitié de la grande fenêtre ;
- couleurs, tailles et densité de la sphère : `nuee/reglages.ts` seulement ; couleurs de la fenêtre : en tête de `nuee.css`, dont tout est sous `.nuee` ;
- la sphère (`cadence.ts`) : trente images par seconde au plus, rien fenêtre cachée, pendant un jeu, sous un panneau, ou si Windows demande moins d'animations ; `jeu` et `cachee` viennent de `system:snapshot` (la page se croit toujours visible, `backgroundThrottling: false`) ; ce qu'elle coûte se lit dans le panneau « Machine » ;
- au milieu de la sphère, seulement la vraie pièce de l'atelier ; rien d'inventé.

### Le côté développement de la Nuée (carte 18c, branche `claude/equipe-18c-developpement`, 31 décembre 2026)

- seulement avec l'aspect Nuée ; l'ancien aspect garde son écran, et les deux partagent `useDeveloppeur` (ouverture, voix, discussion) ;
- **supprimer un projet du PC** passe par une seule porte (`project/suppression.ts`, `answerRemoval`) : une carte avec le nom, le chemin exact et le nombre de fichiers, jamais une phrase, une enceinte ni le téléphone ; la fenêtre n'envoie qu'un numéro de carte, le chemin vient du registre ;
- tout est relu entre la carte et le clic, et au moindre changement la carte est montrée de nouveau ; refusés : ce que liste `platform/proteges.ts`, un lien, un dossier qui en contient un autre de la liste ou qui est dedans, une copie du code de Jarvis, une mission en cours ;
- la corbeille seulement (`shell.trashItem`, jamais `moveToTrash`, qui efface pour de bon un dossier trop gros) ; ce que la corbeille ne peut pas prendre est refusé avant (`platform/corbeille.ts`), et ne pas savoir vaut un refus ; « supprimé » n'est dit qu'une fois le dossier parti ;
- « Fermer » ne bouge rien sur le PC (`fermeLe` au registre) ;
- la page d'un projet s'affiche dans un cadre d'une autre origine (`frame-src http://127.0.0.1:*`), sans aucun canal de Jarvis ; un programme ne se lance qu'après une carte ;
- pas de bouton « Logiciels branchés » tant que la 15g n'est pas validée.

### L'appel avec la Nuée, et le téléphone (carte 18b, branche `claude/equipe-18b-appel`, 31 décembre 2026)

- un appel ne s'ouvre que par le bouton « Appeler », avec l'aspect Nuée ; c'est le même `useVoice` : un seul micro, une seule dictée, rien d'enregistré ;
- pendant un appel, ses phrases partent sans « Jarvis » ni vérification ; **jamais une écoute sans fin** : une minute sans un mot (`CALL_SILENCE_MS`) et « Jarvis » redevient nécessaire ;
- raccrocher ferme le micro s'il n'était ouvert que pour l'appel, et la réponse encore en route ne se dit pas ; « Micro » le ferme vraiment (le bail est rendu) ;
- lui couper la parole se juge à un seul endroit (`voice/couperLaParole.ts`), par tranches de 16 ms et par les sons forts, jamais par une moyenne : un « Stop » d'un tiers de seconde suffit, quelle que soit la taille des trames ; ce que le micro reçoit de lui s'apprend à partir du premier son (`onStart`) ;
- quand il se tait pendant un appel (il cherche, il attend), une phrase s’ouvre sur une **voyelle** (`EntendreUnMot`, même fichier), pas sur une durée : « Stop » a 130 ms de voix, moins qu’une toux. Hors d’un appel, `EndOfSpeechDetector` et ses 150 ms ne changent pas ;
- à la fin d'un tour, seule la réponse à la **dernière** phrase se dit (`aDireDuTour`) ; un tour arrêté ne dit rien, même s'il avait commencé à écrire ;
- l'appel (`nuee/phraseEnAppel.ts`) : dit pendant qu'il travaille, « stop » arrête tout de suite, « oui » n'est jamais gardé (il ne vaut que pour une question déjà entendue), le reste part à la fin sauf s'il vient de poser une question ; quitter l'aspect Nuée raccroche et ferme le micro ;
- une carte ouverte pendant l'appel se dit à voix haute (`shared/accordEnAppel.ts`, `nuee/accordEnAppel.ts`) : une fois par carte, phrase tirée du seul nom de l'outil (ni commande, ni chemin, ni contenu, jamais un modèle), après sa phrase ou celle de Jarvis, jamais par-dessus ; le micro reste ouvert et le tour attend ; accepter reste un clic, « stop » refuse ; un outil à confirmer ajouté a sa phrase (`catalog-equipes.test.ts`) ; une réponse arrivée pendant qu'un bruit est écouté se dit ensuite (`enSuspens`) ;
- `voixSortante` lit une copie du son pour la sphère : ne jamais rien brancher entre la voix et le haut-parleur ;
- l'or et le nom de l'équipe viennent de l'événement `route` du tour, seulement pendant qu'il travaille ; rien d'inventé ;
- la discussion reste montée sous l'appel (brouillon gardé) ; une carte à valider passe devant la sphère ;
- téléphone : `pageNuee.ts` ajoute une feuille de style et un dessin ; sans l'aspect, la page est la même au caractère près ; pas de bouton « Appeler » tant que la page ne sait pas écouter en continu.

### Les ratés de Jarvis (carte 11b, branche `claude/equipe-11b-rates`, 30 décembre 2026)

- repérés par règles (`packages/core/src/rates/reperer.ts`), avec le chef d'orchestre seulement, en silence : aucune question, et la phrase suit son chemin ; dans le doute rien n'est noté ; « non, en jaune » est une retouche ;
- **un seul journal** : `userData/rates/rates.json` (phrase, bouton « C'était faux », réponse du carnet dite fausse) ; n'en ouvre pas un autre ; les corrections apprises (`learning/`) restent des règles, `familyChanges` reste au trieur ;
- un tour privé, une photo, VX ou Imager direct n'y entrent jamais (`echangeRate`) ;
- **l'équipe travaille en ligne : elle ne reçoit que `rates-pour-l-equipe.json`** (titre, compte, outils), jamais une phrase de l'utilisateur ; un titre du modèle n’est gardé que s’il est fait des mots de `VOCABULAIRE` (`titreSansLui`), jamais une liste de mots interdits ; donner plus demande son oui écrit ;
- effacer efface partout : journal, `.bak`, fichier de l'équipe, fiche de correction qui en venait ; hors de la sauvegarde et de tout jeu d'entraînement ;
- le tri du soir ne range que si le modèle est déjà chargé, et une réponse illisible ne change rien ; l'équipe reproduit avec une phrase **inventée** avant de corriger, puis `node equipe/rates.mjs --corrige`.

### Le chef d'atelier (carte 11d, branche `claude/equipe-11d-chef-atelier`, 30 décembre 2026)

- les blocages se calculent sans modèle (`packages/core/src/equipe/blocages.ts`) ; le bureau 3D a les siens (`apps/bureau/logiciel/src/etat/blocages.js`, il ne charge pas le cœur) : **mêmes règles, mêmes dix situations** (`situations.json`), à changer des deux côtés ;
- un travail long n'est pas un blocage : sans la liste des envois (`readPushes`), personne n'est dit silencieux ; dans le doute, rien ;
- coupé avec le topo (`initiative.topo`) ; il regarde aux heures du topo et une fois entre deux, jamais plus ; sa phrase part dans le topo, une fois par blocage, et une notification à part seulement si toute l'équipe est arrêtée ;
- **relancer un agent est écrit mais éteint** : `initiative.relancer` est absent, aucune case ne l'allume, Dylan décidera ; il ne change ni une carte, ni un ordre, ni un rôle ;
- son personnage ne se déplace que pour un blocage de la liste, jamais pour faire joli.

### « Creuse cette idée cette nuit » (carte 15c, branche `claude/equipe-15c-la-nuit`, 31 décembre 2026)

- par règles (`packages/core/src/idees/creuser.ts`, `main/idees/nuit.ts`), avec le chef d'orchestre ; il faut Qwen 4 et « Réponses vérifiées », sinon c'est dit tout de suite et rien n'est promis ;
- une idée par nuit, de 23 h à 6 h 30, seulement au calme et si la carte graphique ne sert à personne (`libre` : « on ne sait pas » = non) ; un jeu, une discussion ou une mission l'arrête net, et ce qui est trouvé est gardé après chaque question ;
- chaque prix et chaque valeur vient de `enqueter`, avec son lien et sa date ; le reste est dit « de mémoire » et ne porte **aucun nombre** (`lireMemoire`) ; affaiblir ce filtre est interdit ;
- il n'a aucun outil : rien n'est acheté, installé ni modifié ; une idée n'est jamais un accord ;
- seules les questions partent sur Internet, sans nom propre (`peutSortir`) ; ni l'idée ni son titre ne passent par le topo, le téléphone ou un journal technique ;
- une ligne de plus dans le topo passe par `TopoDeps.plus` : elle est écrite par le code, et une ligne qui rate ne retient jamais le topo.

### Changer de modèle sans rien casser (carte 14, branche `claude/equipe-14-modeles`, 31 décembre 2026)

- **`packages/core/src/modeles/` est le seul endroit qui connaît un nom de modèle**, avec les réglages et les essais ; `aucunNom.test.ts` lit tout le code et le vérifie. Ailleurs, on demande un rôle (`modeleDe('tete' | 'discussion' | 'code', settings)`) ou un savoir-faire (`saitReflechir`, `grandContexteDe`, `STRATA_SERT`), jamais un nom ;
- ce qu'un modèle sans fiche sait faire vient d'Ollama (`noterModeles`, à chaque lecture de la liste) ; ce qui n'est pas su n'est pas deviné, les réglages d'avant s'appliquent. Une tête non mesurée lit 65 536 jetons au plus ;
- les valeurs enregistrées ne changent pas : `orchestra.cerveau: 'qwen4'` veut dire « la tête répond à tout » et `orchestra.qwen4Model` est le modèle de la tête, quel qu'il soit. Le fichier partagé avec VX garde son nom ;
- à l'écran et à la voix, c'est « Jarvis », « je », « ma tête » ou « mon grand modèle » ; un nom de modèle se lit dans les réglages et dans le détail (info-bulle, panneau Système, missions). « Demande à Qwen 4 » reste compris (`NOM_DIT_TETE`) ; les annonces d'avant restent reconnues (`ANCIENNES_ANNONCES`) ;
- un choix se fait par `choisirModele` (Réglages → Cerveau → « Les modèles de Jarvis ») : enregistré tout de suite, l'ancien est gardé et un clic y revient ;
- l'examen (`main/modeles/examen.ts`) reprend des phrases des bancs existants, noté par des règles, jamais par un modèle. Il ne prend qu'un modèle installé, ne télécharge et ne choisit rien ; un jeu, une discussion ou une mission l'arrête, et une moitié d'examen n'est jamais notée.

### La prise universelle : les logiciels branchés (carte 15g, branche `claude/equipe-15g-prise`, 31 décembre 2026)

- aucune prise branchée : catalogue, équipes, tri et consignes sont ceux d'avant ; `parseSettings({})` ne gagne aucune clé ; l'état vit dans `userData/prises.json`, variables chiffrées, jamais relues par la fenêtre ;
- un logiciel se branche dans les réglages, jamais par du code propre à lui ; règles pures dans `packages/core/src/prises/`, programme et protocole dans `apps/desktop/src/main/prises/` (`@modelcontextprotocol/sdk`, MIT, version exacte) ;
- ses outils entrent par `ToolManager.brancher`, réservés aux équipes ; `forceConfirm` partout, sauf une lecture que l'utilisateur a autorisée et dont le **nom** ne dit que lire (`sorteOutil`) : ce que l'outil dit de lui (`readOnlyHint`, « safe ») ne compte jamais ;
- rien n'est lancé sans l'accord sur la commande exacte ; ni console, ni lanceur qui télécharge ; version exacte, relue ; `npx` et `uvx` hors ligne (`ENVIRONNEMENT_HORS_LIGNE`), collecte coupée ; adresse sur ce PC seulement ;
- un outil nouveau ou changé, ou une autre version du logiciel : plus proposé tant que l'utilisateur ne l'a pas regardé (`rapprocher`) ;
- tout texte venu d'une prise est une donnée : ordres retirés (`lireResultat`), et dès qu'il y en a un, plus aucun outil de prise ne part pendant ce tour, réponse ratée comprise (`lus`) ; ces réponses ne vont ni aux autres équipes, ni à l'apprentissage (`sansReponsesDeLogiciels`), et ne passent pas la demande à une autre équipe ;
- **l'imprimante reste à l'atelier** (`toucheImprimante`, `appelImprimante`) ;
- une erreur rendue comme une réponse ordinaire est un échec (`ditUnEchec`) ; une action sans réponse n'est jamais dite faite, ni relancée ;
- l'équipe « logiciels » n'est pas apprise par le trieur (`EQUIPES_DU_TRIEUR`) ; la phrase doit nommer le logiciel comme l'endroit où agir (`logicielsVises`), sinon chaque règle garde sa place ; dite « dans Dessin », la phrase est pour lui **par défaut** (`PAS_POUR_LUI` est la courte liste des exceptions) : ne reviens pas à une liste des tournures acceptées ;
- une question sur ce que contient le logiciel se lit dans le logiciel (`ClaimGuard.unlooked`, `lectureDuContenu`) : jamais de recherche sur Internet, jamais de tête ; sans lecture, Jarvis dit qu'il n'a pas regardé ; c'est la **réponse** qui est retenue (équipe `logiciels`, aucun outil réussi à ce tour), jamais la phrase qui est jugée ; sans lecture, du texte du modèle ne sort qu'une question courte et entière (`questionSeule`, aussi pour `demander_precision` et pour une équipe à qui la demande est passée), tout le reste est une phrase de Jarvis : ne reviens pas à une liste de ce qui est interdit ; une suite sans nom (`suiteDuLogiciel`) n'a que des mots de la scène, un mot d'ailleurs l'envoie au tri ; un outil de prise ne part jamais d'une autre équipe (`withoutSoftware`) ;
- logiciel seulement **regardé** pendant le tour, par le modèle ou par Jarvis (`ClaimGuard.onlyLooked`, `apresLecture`) : au moindre doute, Jarvis ajoute « je n'ai rien changé dans le logiciel », toujours vrai ; **après une question, ce qui décrit reste** (« la scène est enregistrée »), seul part le morceau dont Jarvis se dit l'auteur ou que la lecture dément ; après un geste demandé (`geste`, ordres en « tu le supprimes ? » compris), l'annonce est retirée ; le texte recopié d'un document n'est jamais amputé ; une réponse coupée en route sort quand même ;
- ce que Jarvis dit avoir fait est comparé au geste vraiment parti (`dernierGeste`, `vraiDuGeste` : sa sorte, l'objet, la couleur), jamais à une liste de tournures ; le « oui » à « c'est fait ? » n'est vrai que si le **dernier** geste a réussi (`dernierGesteFait`), et il n'est alors jamais nié ;
- « oui » à « tu veux que je supprime aussi le cube ? » (`offreAcceptee`) : l'ordre vient de la question de Jarvis ; **chaque mot** de la réponse doit être un accord, sinon rien ne part, et « c'est fait » n'est pas dit ;
- le fil (`filDuLogiciel`) : il tient par défaut, seul le coupe ce qui change clairement de sujet (`changeDeSujet`) : ne reviens pas à une liste des mots qui ne le coupent pas ; tant qu'il tient et que la phrase ne nomme pas autre chose (`autreSujet`), une autre équipe ne dit ni l'état ni un changement du logiciel (`affirmeSurLeLogiciel`), sauf si elle vient d'agir avec son propre outil ;
- réponse de mémoire à une question (la scène est déjà plus haut dans la discussion) : à la relance, c'est Jarvis qui ouvre le logiciel (`lectureDOffice`), jamais pour un geste, jamais avec les paramètres d'un autre document ;
- une suite sans le nom du logiciel (`suiteDuLogiciel`) : après un autre échange, seulement un geste sur une chose de la scène ou sur un objet par le nom **donné à l'outil** ; ce que le logiciel **répond** ne choisit jamais à qui Jarvis parle ;
- les essais passent par de fausses prises écrites à la main (`tests/fausses-prises/`), dont une piégée.

### Un jeu passe avant tout (carte 09f, branche `claude/equipe-09f-jeu`, 28 décembre 2026)

- `settings.jeu` absent = allumé, sans défaut Zod ; Ollama seulement ; décoché = aucune écoute ;
- l'écoute (`main/jeu/`) est un script PowerShell **constant** réveillé par Windows, jamais une liste des programmes relue en boucle ; aucun nom de jeu n'est écrit ni journalisé ; le jeu et les programmes des autres ne sont jamais touchés (le seul droit demandé est d'attendre leur fin) ;
- la règle agit là où un modèle serait appelé (`modelLeftToGame`), jamais sur l'équipe entière : « pause » et « mets du jazz » marchent pendant une partie ;
- seul le modèle qui parle, en entier sur la petite carte, répond pendant une partie (`gameHolds`) ; tout nouvel appel à un modèle demande d'abord `gameWatch.holds()` (discussion : `game.holds`) ;
- `jeu.json` (dossier partagé avec VX, carte 09h) dit aux autres programmes qu'un jeu tourne : jamais le nom du jeu, une minute au plus sans nouvelles ; tout essai avec un vrai modèle se lance par `node scripts/jeu-en-cours.mjs -- …` ;
- une mission se met en pause comme pour une discussion (`ChatActivity.hold`), et ses délais ne courent pas (`pauseDeadlines`) ; une réponse en cours n'est jamais coupée.

### VX : où en est un montage, et lui transmettre une demande (branche `claude/equipe-09b-montage`, 28 décembre 2026)

- `vx.enabled` absent = aucune phrase n'est lue, le chemin d'avant ; tout est par règles (`packages/core/src/vx/`, `apps/desktop/src/main/vx/liaison.ts`), avant tout modèle et sans jamais tenir Qwen 4 : VX en a besoin pour répondre ;
- un avancement n'est dit que si VX l'a mesuré ; un état de plus d'une minute ou d'un programme fermé = « VX est fermé » ;
- « c'est fait » seulement si VX l'a dit ; une demande retirée n'est jamais faite, une demande prise sans réponse se dit « je ne sais pas » ;
- « la vidéo », « ça avance ? » ne parlent de VX que si le tour d'avant, dans la même discussion, en parlait (`vxTalk`) ; « VX coupe la vidéo » raconte, « VX, coupe la vidéo » demande ; le temps qu'il reste n'est pas mesuré, et ça se dit ;
- un montage ne se change que depuis le PC ; ailleurs, ni nom de projet ni détail ;
- le tour est privé (demande et réponse) : ni journal, ni mémoire, ni service en ligne ; les essais inventent leurs noms ;
- le format des fichiers partagés ne change que des deux côtés à la fois (`docs/specs/jarvis-et-vx.md`).

### Le point bourse (carte 09g, branche `claude/equipe-09g-bourse`, 28 décembre 2026)

- aucun chiffre ne vient d'un modèle (`packages/core/src/bourse/`) ; une raison est le titre d'un article de la semaine, mot pour mot, avec son lien, qui nomme la valeur et dit le même mouvement ; sinon « je n'ai pas trouvé pourquoi » ;
- jamais « achète », « vends » ni prévision ; aucun compte, aucun ordre ;
- la liste reste dans `userData/bourse/suivi.json` : ni réglages, ni journal, ni ntfy (`neutralSentence`) ; un fichier illisible n'est jamais remplacé par une liste vide ;
- sans mot de bourse, seul un nom connu (`connues.ts`) compte : « suis Marie » n'envoie jamais un prénom à la source ; le point du dimanche et les alertes passent par `InitiativeService.told`, donc coupés tant que « prendre les devants » l'est ; `parseSettings({})` ne gagne aucune clé.

### Des souvenirs depuis un fichier (carte 09i, branche `claude/equipe-09i-souvenirs`, 28 décembre 2026)

- rien n'est retenu avant la validation ; la fenêtre ne rend que des numéros de lignes, jamais un texte ni un chemin ; le fichier n'est ni modifié ni recopié, et aucun modèle ne le lit ;
- `retained.author: 'claude'` : ces lignes n'entraînent aucun modèle, ni l'échange qui a pu s'en servir (`drawsOnClaude`) ;
- une ligne qui parle de confirmation, de vérification ou d'outil est refusée (`importFacts.ts`) ; « Comment lui parler » ne règle que le ton, 800 caractères au plus, jamais une règle à faire respecter ;
- une fiche ne part au modèle que si la demande concerne l'utilisateur **et** le même sujet (`importRecall.ts`, sans modèle) ; ses vingt questions d'essai restent vertes ;
- la date d'une ligne de fichier ne part jamais au modèle, sauf pour un âge ; le prénom du fichier y devient « l'utilisateur » (`aboutUser`), mais seulement s'il est dans les réglages ou s'il a répondu « c'est moi » : jamais deviné, l'allergie d'un proche deviendrait la sienne (`ownerOf`) ; « on regarde quoi ce soir ? » est une idée (`asksForIdea`), jamais une recherche web, dans les équipes seulement ;
- aucun essai, aucune carte ni aucun journal ne contient une ligne d'un vrai fichier.

### L'assistant qui sait, morceau 1 : calculs exacts (carte 10, branche `claude/equipe-10-savoir`, 28 décembre 2026)

- `packages/core/src/savoir/` repris de `claude/dev` ; `calculs.ts` et ses essais sont ceux d'origine : une tournure nouvelle va dans `calculExact.ts`, une unité du quotidien dans `unites.ts` ;
- la phrase entière doit être un calcul : au moindre mot inconnu, elle suit son chemin ; une valeur qui manque est demandée, jamais devinée ;
- seulement avec le chef d'orchestre ; à la voix, le résultat d'abord, sans la formule.

### L'assistant qui sait, morceau 2 : la recherche vérifiée (carte 10, branche `claude/equipe-10-savoir`, 28 décembre 2026)

- `settings.savoir` est facultatif et coupé tant que `enabled` n'est pas vrai ; `parseSettings({})` ne gagne aucune clé ; il faut le chef d'orchestre et la tête, sinon le chemin d'avant ;
- `packages/core/src/savoir/enquete.ts` : cinq pages au plus, lues ensemble par la tête en un seul appel, puis une contre-lecture de la réponse face aux seules phrases citées ; relancé une fois après un refus ; jamais de réponse de mémoire ;
- le code décide : chaque preuve se retrouve mot pour mot dans les passages donnés, chaque nombre, unité et référence de la réponse dans les preuves ou la question, et la réponse a la sorte demandée ; affaiblir un de ces contrôles pour gagner des réponses est interdit ;
- la confiance (« Sûr », « Probable », « Pas sûr ») vient des sites, jamais du modèle ; un sujet dangereux porte son avertissement ;
- « ma voiture » sans marque ni modèle : le modèle est demandé, rien n'est cherché ;
- une valeur technique donnée sans recherche porte « De mémoire, pas vérifié » (`piece.ts`) : tout nombre sans appui compte, quelle que soit son unité ; le filet reste plus large que ce qui se cherche.

### L'assistant qui sait, morceau 3 : « Mon monde » et le carnet (carte 10d, branche `claude/equipe-10d-monde`, 28 décembre 2026)

- `userData/savoir/mon-monde.json` et `carnet.json`, jamais dans `settings.json` ; coupé avec `settings.savoir` ou sans chef d'orchestre : le chemin d'avant ;
- la fiche refuse une plaque, un VIN ou un numéro de série ; seuls une voiture ou une machine nommées par la question partent dans une recherche, jamais un projet ;
- le carnet ne garde qu'une réponse prouvée ; un prix ou une nouveauté est cherché à nouveau ; un sujet dangereux garde son avertissement ; une réponse dite fausse ne revient jamais sans le dire ;
- « ça a marché » et « c'était faux » ne valent que juste après une réponse trouvée, sur le même appareil ; « ça marche » tout court n'est pas un retour.

### Développeur utilisable par la fenêtre (cartes 03e à 03j, branche `claude/equipe-03e-modele-qui-code`, 29 décembre 2026)

- le modèle qui code se choisit à un seul endroit (`CODE_MODEL_PLACE`, `withCodeModelChoice`) ; le nom affiché avant « Lancer » est celui qui écrit (`plannedCoder`) : un autre ne part jamais sans être nommé et sans un second clic ;
- dans la discussion de Jarvis, une demande de code propose une mission (`codeChangeRequest.ts`, règles, sans modèle), jamais lancée sans clic ni « oui » ; une question reste une question ; aucun refus sans dire quoi faire ;
- une mission s'annule par le bouton et par la phrase (`asksToCancelMission`, phrase entière), pendant une étape comme pendant une question ; « annulée » n'est dit qu'une fois vrai, et ne compte pas comme un échec du modèle ;
- les questions d'une mission s'affichent dans la discussion, une réponse par question ;
- une mission, une carte (`ChatMissionHub.cardOf`) : une mission n'écrit jamais dans la carte d'une autre, un lancement refusé garde sa carte avec la raison ; les boutons d'un rapport ne touchent que le travail de leur mission (`otherReport`) ;
- après « Appliquer » ou « Annuler l'application », le rapport ne dit que ce qui est vrai maintenant (`reportAfter`) ; une application annulée ne se refait pas (Git dirait « déjà à jour ») ; rien n'est annulé si rien n'a été fusionné (`canRevertApply`) ;
- un Jarvis d'essai garde le dossier choisi, mais ne travaille jamais dans la copie de la Live (`reservedRepo`, `copieDeLaLive`) ;
- le champ de demande et « Envoyer » restent visibles à 720 × 520.

### La boucle libre du Développeur, étape 1 (carte 12, branche `claude/equipe-12-codeur`, 31 décembre 2026)

- `developer.boucleLibre` absent = coupé, les étapes d'avant à l'identique ; `parseSettings({})` ne gagne aucune clé ; seulement « modifier » et « corriger » ;
- une seule conversation (`packages/core/src/developer/boucleLibre.ts`, `TaskFlow.boucleLibre`) : le modèle lit, écrit, lance et corrige ; c'est Jarvis, jamais lui, qui dit « réussi », après les essais, la preuve, le style et le relecteur ;
- `dev_lancer` ne lance qu’une liste fermée (`lireLancement`), sans console, et rien n’est lancé avant `relireAvantDeLancer`, qui lit tout ce que le modèle a ajouté (fichier « binaire », ignoré ou d’un autre nom compris) : élargir la liste ou sauter la relecture est interdit ;
- **rien hors de la copie n’est écrit** : c’est la cage de Node (`task/cage.ts`, `--permission` par `NODE_OPTIONS`) qui le garantit, jamais une liste de mots ; un programme enfant qui n’est pas node est arrêté à l’exécution par le garde chargé avant tout (`GARDE`), sauf s’il est accordé (`Cages.regler`) ; un lien du projet qui mène dehors demande un accord avant tout (`liensQuiSortent`) ; toute commande passe par `Cages.runner` ; ce qui n’est pas node (.NET, Python, un Node trop ancien) demande un accord une fois par mission (`sansCage`) ;
- les essais ne laissent pas de trace (`withoutTrace`) : ce qui est livré est exactement ce qui a été relu ;
- un essai d'avant changé pour passer au vert n'est jamais une réussite : ceux d'origine sont rejoués avec le nouveau code (`essaisDAvant`) ;
- pas d'étape « objectif » : le codeur et le relecteur n'ont que les mots de la demande (un objectif écrit sans avoir vu le code inventait des exigences) ;
- dans la copie isolée, pas de carte pour un fichier ordinaire ; un fichier protégé garde la sienne, et un programme qui en change un en douce est défait (`rendreLesProteges`) ;
- un code sensible refusé retourne au modèle et n'est pas redemandé ; le même échec trois fois, ou rien d'écrit trois fois, arrête et le dit ;
- les essais de `node --test` sont comptés (`parseTestOutput`, deux formats) : un essai sauté ou un fichier sans essai ne compte pas ;
- un modèle rechargé pendant le changement (`modelSwitch.ts`) n'est pas une panne : attendre, recommencer, et couper net sur « annule » ; une erreur à cet endroit finit la mission, elle ne reste jamais « en cours » ;
- « Nouveau projet » sur la carte de la discussion crée un projet (`NEW_PROJECT_SCOPE` n'est jamais cherché dans les projets).

## Sections détaillées

Titres à chercher dans `docs/historique/CLAUDE-complet-2026-12-28.md` :

- Voix (openWakeWord + Whisper)
- UI
- UI telle que livrée en 0.4.9
- 0.4.17 — écoute visible, latence, apprentissage du réveil, réglages en onglets
- 0.4.18 — discussion courte après le réveil
- 0.4.19 — suivi de 2 s
- 0.4.20 — Google Workspace
- 0.4.21 — recherche web à jour (ajout seul)
- 0.4.22 — base saine (correctifs P2, P3, P8 de l’audit)
- 0.4.23 — Jarvis Développeur, phase 1 (lecture seule)
- 0.4.24 — Jarvis Développeur, phase 2 (modèle de code et banc d’essai)
- 0.4.25 — Jarvis Développeur, phase 3 (copie isolée et boucle modification → tests → correction)
- 0.4.26 — profil matériel au premier lancement
- 0.5.0 — socle « projet » de Jarvis 5.0 (invisible)
- 0.5.1 — comprendre : couche plateforme, questions sur le code, banc réel
- 0.5.2 — spécialistes et missions sur Jarvis
- 0.5.3 — projets : appliquer, construire, mémoire, Project Factory
- 0.5.4 — applis Windows (.NET)
- 0.5.5 — s'améliorer et apprendre : missions « Améliorer » et « Compétence »
- 5.0.0 — Jarvis 5.0 : le moteur Jarvis Développeur
- 5.0.1 — petits modèles : gabarits qui marchent, difficulté mesurée, arrêts nets
- Missions : Codeur par rôle, réflexion coupée, revue non faite dite telle quelle (branche `claude/missions-roles-5078`, pour la 5.0.78)
- 5.0.54 — appels d'outils écrits en texte relus, banc du laboratoire sur n'importe quel modèle
- 5.0.55 — catalogue de missions et exemples d'entraînement de code
- 5.0.56 — générateur d'exercices : les données d'entraînement viennent d'un modèle ouvert
- 5.0.57 — générateur : seconde chance et détail des refus
- 5.0.58 — suite de tests verte sous Windows
- 5.0.59 — mesure de départ : appels relus mieux réparés ; générateur plus exigeant
- 5.0.60 — chef d'orchestre du chat (réglage, coupé par défaut)
- 5.0.61 — générateur : plus de variété
- Robot Jarvis Rover (ajout seul)
- 5.0.62 — écoute qui sait quand on lui parle ; avis franc
- 5.0.63 — Jarvis sur le téléphone (Tailscale, coupé par défaut)
- 5.0.64 — audit : bogues, lisibilité, ergonomie (ajout seul)
- 5.0.64 — Enceinte Jarvis (ESP32-S3 sur le Wi-Fi local, coupé par défaut)
- 5.0.65 — outils d'entraînement de l'élève
- 5.0.68 — le trieur, premier petit spécialiste
- 5.0.66 — le robot comme enceinte
- 5.0.68 — une seule discussion qui fait tout
- 5.0.69 — la carte de mission à coup sûr
- Lot A — Fiabilité (bilan, sauvegarde, ce que Jarvis sait, coffre)
- 5.0.70 — Jarvis plus simple
- 5.0.69 — Spotify sur l'enceinte Connect choisie
- 5.0.67 — voix locale Piper
- Studio de voix (chantier 2, hors scope 5.0.67)
- Caractère de Jarvis (ajout seul, coupé par défaut)
- Jarvis Imager — le spécialiste des images (branche `claude/jarvis-imager`, suite de `claude/module-images`)
- Mode direct de Jarvis Imager — passer outre le cerveau (branche `claude/imager-mode-direct`)
- Module images — Forge + SDXL en local (branche `claude/module-images`, coupé par défaut)
- Catalogue d’outils (0.4.9)
- Jarvis Réflexe — enceinte plus rapide (côté PC, version inchangée)
- Brancher une enceinte en cinq minutes
- Bourse express et tri plus sûr (branche `cursor/bourse-et-tri`)
- 5.0.77 — Jarvis Live (version stable, corrections seulement)
- 5.0.81 — l'atelier 3D dans la Live (branche `claude/live-5081`)
- 5.0.82 — modèles libérés après usage, ratés de la 5.0.81 (branche `claude/live-5082`)
- 5.0.79 — Jarvis Live : l'écran de l'enceinte (branche `claude/live-5079`)
- Informations sur l'écran de l'enceinte, côté PC (branche `claude/ecran-infos`, dans la Live 5.0.79)
- Corrections 5.0.80 : mémoire apprise, règle express à outil, outils qui rataient (Live 5.0.80, branche `claude/live-5080`)
- Cerveau Qwen 4, banc du cerveau, couper la parole (branche `qwen4-cerveau`, nuit du 21 décembre 2026)
- Missions du 21 décembre 2026 (branche `qwen4-cerveau`, `MISSIONS-21-DEC.md`)
- Outils 3D et mode « exemples » (branche `outils-qwen4`, 21 décembre 2026)
- Corrections du 22 décembre 2026 (branche `corrections-22-dec`, partie de `outils-qwen4`)
- Bases du quotidien : listes, rappels, minuteurs, réveils, carnet de notes (branche `bases-quotidien`, 24 décembre 2026)
- Outils manquants, lot 1 : filet de sécurité et outils regroupés des équipes (branche `bases-quotidien`, 24 décembre 2026)
- Outils manquants, lot 2 : vérifier avant de dire « c'est fait », et lot 1 bis (branche `bases-quotidien`, 24 décembre 2026)
- Outils manquants, lots 2 bis et 3a : écraser demande un accord, outils réservés aux équipes (branche `bases-quotidien`, 24 décembre 2026)
- Outils manquants, lots 3a bis et 3b : enceintes, images, musique, Google (branche `bases-quotidien`, 25 décembre 2026)
- Outils de travail du modèle de code : lire jusqu'au bout, documentation hors ligne, fiche de travail (branche `claude/outils-travail`, 27 décembre 2026)
