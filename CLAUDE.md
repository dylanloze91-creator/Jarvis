# Jarvis — contexte pour un agent ou un développeur

Ce fichier est à la **racine du code**. Les chemins partent de ce dossier. Il dit ce qu'est Jarvis, comment travailler dessus et **tout ce qu'il ne faut pas casser**. Il doit rester **sous 100 000 caractères** : au-delà, Claude Code n'en lit plus la fin (l'essai `apps/desktop/scripts/claudeMdInventaire.test.mjs` le vérifie).

**Règle pour tout agent qui finit un chantier :**

- le détail (ce qui a été fait, les fichiers, les essais) va dans `docs/historique/<domaine>.md`, à la suite ;
- dans `CLAUDE.md`, **une ligne seulement** dans « Historique par domaine » si le domaine est nouveau, et le bloc « À ne pas casser » du chantier dans « Règles par chantier » ;
- aucune règle n'est retirée de `CLAUDE.md` sans la décision de l'utilisateur.

Lis ce fichier avant de modifier le code. **Lis aussi `FEUILLE-DE-ROUTE.md` avant chaque tâche** : il dit vers où va Jarvis, qui fait quoi et dans quel ordre (tenu par Claude, le chat). Ne commence jamais une mission « en pause », et ne modifie pas ce fichier toi-même.

## État des versions (4 décembre 2026)

- **Jarvis Live publiée : 5.0.81** (release `v5.0.81`, 26 novembre, branche `main`) : corrections 5.0.80, enceintes, atelier 3D.
- **Jarvis Live 5.0.82** : prête sur `claude/live-5082` (modèles libérés après dix minutes sans usage, ratés de la 5.0.81), installateur fabriqué, **non publiée** : elle attend les essais de l'utilisateur et son « publie ».
- **Jarvis Test : `5.1.0-test.14`** sur `claude/dev` (canal `test.yml`, jamais dans `main` sans essai) : yeux, veille des impressions, Développeur facile, l'assistant qui sait.
- La version qui compte est celle de `apps/desktop/package.json` (décision D1 : jamais de suffixe `-beta` pour la Live). `@jarvis/core` reste à `0.1.0`. Le `package.json` racine n'est lu par rien.
- Modèle par défaut : `qwen2.5:3b` ; repli réglable (`fallbackModel`). L'état détaillé des versions d'avant est dans `docs/historique/application.md`.

---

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

Depuis le 23 novembre 2026, plusieurs sessions de Claude Code travaillent aussi en même temps, chacune dans sa copie du projet et sur sa branche (`FEUILLE-DE-ROUTE.md`). **Seul l'agent Corrections réunit le travail des autres dans `claude/dev`.** Un seul agent à la fois se sert de Jarvis Test, d'Ollama et de la carte graphique : il les réserve dans `AGENTS-COORDINATION.md` et les rend après.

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

L’installateur publié est `Jarvis-Setup-5.0.81.exe` (release GitHub `v5.0.81`, 26 novembre).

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
  CLAUDE.md                    ce contexte (règles ; moins de 100 000 caractères)
  docs/historique/             détail de chaque version et chantier, un fichier par domaine
  packages/core/               logique sans Electron
    src/settings.ts            schéma Zod unique de la config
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
  apps/desktop/                Electron (Live 5.0.81 sur main, Test 5.1.0-test.N sur claude/dev)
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

Ollama : API native `/api/chat` (pas le compat OpenAI), `num_ctx` forcé à 8192 (`OLLAMA_RECOMMENDED_NUM_CTX`), URL `http://127.0.0.1:11434`. Recos RTX 2060 6 Go : `packages/core/src/providers/ollamaModels.ts`. UI dédiée : `apps/desktop/src/renderer/src/components/OllamaSettings.tsx` (liste des modèles installés, test d’appel d’outil).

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

## UI

Overlay compact (`apps/desktop/src/main/window.ts` + `App.tsx`) tant que la fenêtre fait moins de 1100 px : coins 22px, fond transparent, glows cyan (`index.css`). Quatre vues : **chat**, **historique**, **réglages**, **journal d’audit**. Bouton « Ouvrir le tableau de bord » (`window.setChrome('dashboard')`).

Fenêtre large : `apps/desktop/src/renderer/src/dashboard/Dashboard.tsx`. Sidebar, orbe, cartes (Automatisation désactivée, libellé « Bientôt » ; Google, « Lire mes emails » et le bouton Google : depuis 0.4.20, question au chat si Google est connecté, sinon Réglages → Google), discussion avec pastilles d’URL réellement citées, bloc système. CPU / RAM / version viennent de `system:snapshot` (`machineStats.ts`, `os`). Température affichée = `settings.temperature` (température du modèle, pas une sonde). Micro = réglage voix + libellé du périphérique s’il est connu, sinon « indisponible ». Mot de réveil : « Jarvis ».

États : boot « Démarrage de Jarvis… », vide, erreur de chargement, confirmation, barre vocale sous le composer. Les actions rapides passent par le chat (donc par les confirmations), jamais par un appel direct d’outil.

Scènes de capture (`?scene=chat|settings`, `?layout=compact`) : `App.tsx` + `preview/`. Aperçu hors Electron : `apps/desktop/vite.ui.config.ts` (port 43173).

---

## Updater / GitHub

Dernière publication : **5.0.81** (`https://github.com/dylanloze91-creator/Jarvis/releases/tag/v5.0.81`) — exe, `.blockmap` et `latest.yml` publiés : l’updater intégré la propose.

- `apps/desktop/electron-builder.yml` : `publish.provider: github`, owner `dylanloze91-creator`, repo `Jarvis`, `releaseType: release`, artifact `Jarvis-Setup-${version}.exe`
- `apps/desktop/src/main/updater.ts` : contrôle 15 s après le démarrage puis toutes les 4 h ; téléchargement auto ; **installation seulement si l’utilisateur clique**
- Hors exe packagé, le bouton « Vérifier » lit `latest.yml` public (`packages/core/src/update/feed.ts`, `githubLatestYmlUrl`) **sans jeton**
- Ne pas committer ni lire un jeton GitHub. Les clés de publication ne font pas partie de cet arbre.
- `release.sh` (racine) : s'appuie sur le compte déjà connecté dans `gh` (`gh auth status`), aucun fichier de jeton ; typecheck, lint, tests du cœur et du bureau obligatoires ; la suite du bureau tourne sans `dotnetProject.test.ts` ni `windowsDesktopMissionPath.test.ts`, puis `dotnetProject.test.ts` tourne seul si le SDK .NET est là ; `windowsDesktopMissionPath.test.ts` est **exclu depuis la 5.0.73** (« Construire manuel » échoue 8/8 depuis le 10 novembre après-midi, mission .exe simulée : gabarit par règles rapides, fichier du faux modèle introuvable ; décision de l'utilisateur, à réparer puis à remettre dans le script) ; sans SDK les deux sont ignorés ; tout autre test rouge arrête la publication ; le tag n'est jamais forcé (tag déjà présent sur origin à un autre commit = arrêt) ; `latest.yml` doit annoncer la version publiée.

---

## Deux Jarvis — Live et Test (branche `cursor/deux-jarvis`, version inchangée)

Pas de fusion dans `main`, pas de publication. Rapport des choix : `rapports/2026-11-12-deux-jarvis-choix.md`. Live reste l’application d’aujourd’hui (même `appId`, même dossier, mêmes ports, même raccourci, canal `latest` sans préversion).

Chemin d’une nouveauté :

1. une branche ;
2. relue par Claude ;
3. fusion dans une branche `dev` ;
4. Jarvis Test (`npm run package:win:test --workspace @jarvis/desktop`, canal `5.1.N-test.M`, fichier `test.yml`, préversion). Le script n’est pas à la racine : `profiles/jarvis.test.ts` fige les scripts racine ; `package:win` racine ne change pas ;
5. essayée par l’utilisateur ;
6. fusion dans `main` ;
7. Jarvis Live (`npm run package:win`, inchangé).

Une correction de Live va dans `main`, puis est reportée dans `dev`. Le brouillon `release-test.sh` est à côté de `release.sh` et ne le modifie pas. Il refuse de publier tant que la version n’est pas `5.1.N-test.M`.

---

## Historique par domaine

Le détail de chaque version et de chaque chantier est dans `docs/historique/`, un fichier par domaine. Lis celui de ton domaine avant de toucher à son code.

- **Voix : réveil, Whisper, micro, discussion, Piper** : `docs/historique/voix.md`
- **Jarvis Développeur : moteur, missions, projets, Développeur facile** : `docs/historique/developpeur.md`
- **Laboratoire et entraînement : banc, catalogue, générateur, élève, trieur** : `docs/historique/laboratoire-entrainement.md`
- **Enceintes et téléphone : pont, écran, raccordement, robot enceinte, Tailscale** : `docs/historique/enceintes-telephone.md`
- **Chef d'orchestre : équipes, caractère, règles express, vitesse, mémoire apprise** : `docs/historique/orchestre.md`
- **Images : module Forge + SDXL, Jarvis Imager, mode direct** : `docs/historique/images.md`
- **L'assistant qui sait** : `docs/historique/savoir.md`
- **Les yeux de Jarvis** : `docs/historique/yeux.md`
- **Atelier 3D** : `docs/historique/atelier.md`
- **Impression 3D : surveillance qui agit, veille, détecteur d'Obico** : `docs/historique/impression.md`
- **Services branchés : Google, recherche web, Spotify, robot, appendices** : `docs/historique/services.md`
- **Application : versions, interface, fiabilité, audits, quotidien, corrections** : `docs/historique/application.md`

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

## Catalogue d’outils (0.4.9)

Enregistrés dans `apps/desktop/src/main/tools/index.ts` :

| Outil | risk |
| --- | --- |
| `get_system_info`, `list_processes`, `get_active_window`, `search_files`, `read_file`, `get_system_errors` | safe |
| `web_search`, `web_research`, `fetch_page`, `get_stock_quote`, `youtube_transcript` | safe |
| `spotify_play/pause/resume/next/previous/set_volume/set_shuffle/current_track` | safe |
| `siteblock_get_status` | safe |
| `get_jarvis_personalization` | safe |
| `search_jarvis_memory`, `get_jarvis_memory_stats` | safe |
| `create_folder`, `open_application`, `close_application` | confirm |
| `move_file`, `copy_file`, `delete_file` (force) | confirm |
| `take_screenshot` | confirm |
| `run_command` (force) | confirm |
| `siteblock_set_blocking`, `add/remove_domain`, `start/stop_focus`, `add/remove_period` (force) | confirm |
| `set/add/forget/reset_jarvis_personalization` | confirm |
| `remember_jarvis` | confirm |
| `index_jarvis_folder`, `clear_jarvis_memory` (force) | confirm |
| `google_gmail_search/read`, `google_calendar_list`, `google_drive_search/read`, `google_docs_read`, `google_sheets_read` (0.4.20, si connecté) | safe |
| `google_gmail_draft`, `google_calendar_create/update`, `google_docs_create/append`, `google_sheets_append` (0.4.20, sans catégorie) | confirm |
| `google_gmail_send`, `google_calendar_delete`, `google_sheets_write` (force) | confirm |
| `rover_status`, `rover_stop`, `rover_emergency_stop` (robot, si son adresse est réglée) | safe |
| `rover_move`, `rover_turn` (sans catégorie), `rover_release_emergency` (force) | confirm |

---

## Ce qu’il ne faut pas casser

- **Le Tool Manager comme seul passage** vers le système. Pas d’`exec` / `fs` / `shell.openExternal` déclenché par le renderer (exceptions : un lien `http(s)` cliqué, ouvert dans le navigateur par `window.ts` ; l’URI fixe `ms-settings:privacy-microphone`, sans paramètre venu du renderer ; 5.0.63 : les deux lectures fixes `tailscale status --json` et `tailscale serve status --json`, sans paramètre venu du renderer).
- **Preload étroit** (`contextIsolation: true`, `nodeIntegration: false`). Pas d’`ipcRenderer` brut dans React.
- **`packages/core` sans Electron.**
- **Lot B** : `briefing`, `notes`, `routines` et `printer` sont facultatifs, sans défaut Zod. Leurs outils et les équipes Tâches et Impression restent hors du catalogue tant que l'utilisateur ne les a pas activés. Une routine n'accepte pas `run_command`.
- **Imprimante** : adresse locale seulement (`checkRoverBaseUrl`). Annuler n'attend pas un clic. Une enceinte ne lance pas d'impression.
- **Clés uniquement dans `settings.json`**, jamais d’env, jamais dans git (`.gitignore` ignore `.env`).
- **`forceConfirm`** sur `run_command`, `delete_file`, mutations SiteBlock, indexation/effacement mémoire. `ConfirmationCard` doit montrer `command` tel quel pour le shell.
- **Protocole `jarvis-oww:` + extraResources** (`voice-assets/`) pour le runtime ONNX, Whisper, openWakeWord et Vosk. Ne pas remettre les ONNX dans asar ni charger transformers depuis jsDelivr. Ne pas bundler `onnxruntime-node` / `@huggingface/transformers` dans l’exe (`electron-builder.yml`).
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

## Voix — à ne pas défaire

Détail : `docs/historique/voix.md`.

**À ne pas défaire (trouvé en testant le build installable)** :
- Tout appel au runtime ONNX (création de session, `run`, `pipe()` de Whisper) passe par `withOrtLock` (`voice/onnxRuntime.ts`). Whisper et openWakeWord partagent la même instance WebAssembly ; des appels entrelacés faisaient planter la fenêtre (SIGSEGV).
- La capture micro est un `AudioWorklet` (`voice/audioCapture.ts`), pas un `ScriptProcessorNode` : Whisper tourne sur le fil principal, et l’ancien nœud y perdait l’audio pendant chaque inférence (la commande dite après « Jarvis » disparaissait). Le silence de fin de dictée se mesure en durée d’audio, pas à l’horloge.
- Whisper : **ne pas** revenir à `remoteHost = jarvis-oww` ; garder la configuration « modèle local » de transformers.js (`configureTransformersEnv`).
- **Ne pas couper le silence de fin** donné à Whisper (`extendTrailingSilence`).

Ne pas réintroduire `ort.min.mjs` (JSEP/WebGPU), un import CDN de transformers.js, ni un second onnxruntime-web. Vosk n’utilise pas onnxruntime (Kaldi en WebAssembly). Son worker embarqué est corrigé au build (`scripts/voskCspPatch.mjs`, plugin Vite) : la colle Embind faisait `new Function`, refusé par la CSP ; **ne pas** ajouter `unsafe-eval` à la CSP.

## Laboratoire et entraînement — règles

Détail : `docs/historique/laboratoire-entrainement.md`.

- **Règle** : une mission de `evalCatalog()` n'entre jamais dans un jeu d'entraînement. Le score sur `--set eval` est la mesure du modèle ; s'il a vu ces missions, la mesure ne vaut plus rien.
- **Règle** : une donnée d'entraînement ne contient jamais un texte écrit par Claude (énoncé ou solution). Le générateur, les contrôles et le banc sont du code de Jarvis ; leurs sorties d'entraînement viennent du professeur ouvert.
- **Évaluation** : `l2-need-name` (ratée 3 fois par le 30B : il bloque `''` mais pas `'  '`) n'est pas modifiée ; changer une mission d'évaluation rendrait les mesures incomparables.
- **Règle (5.0.58) : jamais `import()` d'un chemin brut, toujours `pathToFileURL`.**
- Ne jamais régénérer les valeurs figées ni les fichiers `__golden__` pour faire passer un test (`chat-unchanged.test.ts`, `ollama-unchanged.test.ts`, `engine/profiles/jarvis.test.ts`).

## Règles par chantier

Les blocs « À ne pas casser » de chaque chantier, en entier. Le détail du chantier est dans le fichier indiqué.

### Jarvis Développeur facile, étape 1 (branche `claude/developpeur-facile`, Jarvis Test seulement)

Détail : `docs/historique/developpeur.md`.

À ne pas casser :

- Live n'a ni `easyDeveloper`, ni coordinateur : une demande de création y suit le chemin d'avant ;
- une ligne de travail ne vient que d'une étape réelle et commencée du moteur ; « prêt » n'est dit que si le moteur a réussi ; une série d'essais en échec n'est jamais racontée comme réussie ;
- après un arrêt demandé par la carte, la mission du moteur doit vraiment finir : sinon toute nouvelle création est refusée ; l'insistance ne vise que la mission arrêtée, jamais une autre ;
- un lien de « Ça existe déjà » vient toujours d'un vrai résultat de recherche ;
- depuis une enceinte, une création n'est jamais lancée ;
- « Ouvrir le dossier » n'ouvre que le dossier du projet en cours, jamais un chemin venu de la fenêtre ;
- les sécurités du moteur (dossier neuf, tri des commandes, cartes) ne sont pas contournées par la carte.
- dans Jarvis Test, la création passe **avant** l'atelier 3D (`session.ts`, `creationAsked`) : « fais-moi une appli qui dessine des boîtes » est une création, « crée-moi un boîtier pour un compteur » reste une pièce ; aucune phrase d'essai de l'atelier ne doit être reconnue par `detectCreationRequest` (`atelier/phrases-creation.test.ts`) ;
- « fais moi une appli » sans trait d'union est une création, comme « fais-moi » (26 novembre).

### Jarvis Développeur facile, étape 3 : suivre son projet, Claude en renfort (branche `claude/developpeur-facile-etape3`, Jarvis Test seulement, coupé par défaut)

Détail : `docs/historique/developpeur.md`.

À ne pas casser :

- aucun appel à Claude sans le clic « Oui, avec Claude », jamais depuis une enceinte, jamais sans clé ;
- le plafond est revérifié avant chaque appel, et le coût réel compté après chaque appel ; un registre des dépenses illisible bloque l'appel ;
- rien ne part hors du dossier du projet ; clés, réglages et fichiers de jetons sont refusés avant l'envoi ;
- les prix ne se changent qu'après relecture de la documentation d'Anthropic, avec la date ;
- une étape du plan n'est dite faite que si ses étapes réelles sont finies ; `parseSettings({})` ne gagne aucune clé ; le chat du fournisseur Anthropic (`providers/anthropic.ts`) n'est pas touché par le renfort (il a été corrigé à part le 29 novembre, section « Corrections du 29 novembre ») ;
- rien de ce que Claude écrit n'entre dans un jeu d'entraînement.

### 5.0.79 — Jarvis Live : l'écran de l'enceinte (branche `claude/live-5079`)

Détail : `docs/historique/enceintes-telephone.md`.

À ne pas casser : l'écran ne bloque jamais le réveil, le micro ni le son ; un en-tête illisible ne change rien à l'écran ; un texte trop long est coupé sans casser une lettre accentuée, et une lettre accentuée entière en fin de texte est gardée.

### Informations sur l'écran de l'enceinte, côté PC (branche `claude/ecran-infos`, dans la Live 5.0.79)

Détail : `docs/historique/enceintes-telephone.md`.

À ne pas casser : sans enceinte reliée, catalogue, chemins et réponses sont ceux d'avant (`catalog-speaker-screen.test.ts`) ; l'information ne part jamais sans jeton ; `parseSettings({})` ne gagne aucune clé ; les `__golden__` ne sont pas régénérés.

### Jarvis plus rapide, sans nouveau modèle (branche `claude/rapide-sans-modele`, Jarvis Test seulement)

Détail : `docs/historique/orchestre.md`.

À ne pas casser :

- la ligne d'heure reste dans le message système, pour toutes les équipes : ni devant ni après la demande, sans la décision de l'utilisateur et sans repasser `banc:outils-pc` ;
- la mémoire courte ne garde jamais un outil qui agit, un outil à confirmer ni un échec ;
- la boucle de prolongation ne charge jamais un modèle qui n'est plus chargé ;
- le journal du tour et `vitesse.md` ne contiennent aucune phrase ; les demandes du banc n'entrent dans aucune conversation ni aucun jeu d'entraînement ;
- une règle express n'entre pas sans ses essais pour et contre.

### Correction des outils de l'équipe PC (branche `claude/correction-outils-pc`, Jarvis Test `5.1.0-test.2`)

Détail : `docs/historique/orchestre.md`.

À ne pas casser :

- une note de Jarvis n'est jamais placée dans la demande de l'utilisateur ;
- le banc des outils du PC garde sa personnalisation et ses demandes qui agissent ; un changement du prompt des équipes repasse par lui ;
- l'installateur de Live ne ferme jamais Jarvis Test, et celui de Test ne ferme jamais Jarvis Live.

### Corrections 5.0.80 : mémoire apprise, règle express à outil, outils qui rataient (branche `claude/corrections-5080`, dans Jarvis Test d'abord)

Détail : `docs/historique/orchestre.md`.

À ne pas casser :

- une phrase qui commence seulement par « non » ne devient jamais une règle validée toute seule ;
- le rappel ne compte pas les petits mots, et l'en-tête des règles ne dit jamais de ne pas appeler un outil ;
- une règle express n'appelle qu'un outil de `EXPRESS_RULE_TOOLS` (lecture, sans argument, sans carte), garde ses phrases pour et contre, et laisse dans la discussion la trace de l'outil appelé ;
- un nom d'outil seul entre accolades n'est un appel que pour un outil proposé sans paramètre obligatoire, et jamais dans le chat sans orchestre ;
- après « suivant » ou « précédent », Spotify est relu : jamais « Morceau suivant » sans savoir ce qui joue ;
- les données de Live ne sont jamais modifiées par un banc : copie temporaire seulement.

### L'assistant qui sait : recherche vérifiée, fiche « mon monde », carnet de réponses (branche `claude/assistant-qui-sait`, Jarvis Test seulement, coupé par défaut)

Détail : `docs/historique/savoir.md`.

À ne pas casser :

- réglage absent ou coupé, chef d'orchestre coupé, ou Jarvis Live : le chat, les équipes et les prompts sont ceux d'avant ; `parseSettings({})` ne gagne aucune clé ; aucun `__golden__` régénéré ;
- un fait n'est gardé que si sa phrase est retrouvée dans le texte lu et sa valeur dans cette phrase ; jamais une réponse de mémoire ; modèle muet = « je n'ai pas pu lire les pages » ;
- la confiance, les désaccords et l'avertissement d'un sujet dangereux sont écrits par du code, jamais par le modèle ; jamais `sur` sur un sujet dangereux sans document ni site officiel ;
- la fiche ne garde ni plaque, ni VIN, ni numéro de série ; la note libre ne part ni sur Internet ni chez Claude ;
- une entrée « c'était faux » n'est plus jamais donnée, et le raté part au carnet des ratés ;
- Claude : seulement dans ses trois cas, toujours sur la carte, jamais depuis une enceinte, plafond revérifié avant l'appel, coût réel compté après, registre illisible = pas d'appel ; sa réponse est au niveau `ia`, marquée, jamais dans l'apprentissage ni un jeu d'entraînement ;
- l'ajout d'un document garde sa confirmation ; les documents, la fiche et le carnet restent dans `userData`, jamais dans le dépôt ;
- les essais n'utilisent que des pages, des fiches et des questions inventées (`fauxWeb.testkit.ts`, adresses en `.test`).
- À ne pas casser : une valeur de la mauvaise sorte n'est jamais gardée ; « Sûr » jamais sans valeur de la sorte attendue ; le juge ne peut que jeter, et un modèle muet ou en erreur ne fait rien perdre ; la grille ne sert jamais à entraîner et n'est pas retouchée pour faire monter une note.

### Atelier 3D (Jarvis Test, puis Live 5.0.81) : l'atelier parlé comme on parle (nuit du 25 au 26 novembre)

Détail : `docs/historique/atelier.md`.

À ne pas casser :

- une phrase qui répond à une question de l'atelier ne part jamais à un modèle ; une phrase d'un autre domaine n'est jamais retenue par l'atelier (`routage.test.ts`) ;
- un nombre dit seul ne change jamais une mesure sans la nommer ;
- les réponses de l'atelier restent masquées aux modèles, et les équipes n'annoncent ni « version » ni cotes ;
- le banc des phrases n'appelle jamais la vraie imprimante (garde sur `mainsailos` et le port 7125 dans le banc) ;
- les phrases de `phrasesAtelier.ts` et de `style.test.ts` n'entrent dans aucun jeu d'entraînement.

### Atelier 3D, petits restes de la revue de nuit (branche `claude/atelier-restes`, Jarvis Test seulement)

Détail : `docs/historique/atelier.md`.

À ne pas casser :

- une cote par défaut n'est jamais écrite dans un fichier, jamais dite sûre, et cède devant une mesure, une lecture ou une valeur choisie ;
- la bibliothèque seule (`geometrieCarte(c, {})`) ne connaît toujours aucune cote pour les composants « à mesurer » : les cotes par défaut sont une couche à part, ajoutée par le PC ;
- le banc de la recherche ne dépasse jamais son compte du jour, et ne lit la clé que dans une copie temporaire du coffre.

### La surveillance qui agit, dans la veille des impressions (branche `claude/surveillance-qui-agit`)

Détail : `docs/historique/impression.md`.

À ne pas casser :

- coupée ou paquet absent : aucun POST vers l'imprimante, aucune lecture en plus ;
- aucune règle de surveillance dans le script de la veille ni dans `veilleAgit.ts` ;
- un geste ne part jamais d'après la caméra ou le modèle de vision ;
- « vérifié » n'est dit qu'après relecture de l'imprimante ; la reprise n'est jamais automatique ;
- le jeton n'est écrit ni au journal ni sur le disque (empreinte seulement), et meurt avec l'alerte ;
- une notification ne contient jamais le nom du fichier d'impression ; pas de sujet de notification ni d'adresse du tailnet dans le dépôt ;
- gestes en POST seulement, hôte du tailnet et origine vérifiés.

### Le détecteur d'Obico dans la veille, en observation seulement (3 décembre, `claude/dev`, Jarvis Test `5.1.0-test.13`)

Détail : `docs/historique/impression.md`.

À ne pas casser :

- le détecteur d'Obico n'entre jamais dans le dépôt ni dans l'installateur ; la veille ne fait que lancer un programme extérieur ;
- son score ne déclenche rien tant que l'utilisateur ne l'a pas décidé : ni pause, ni annulation, ni notification ;
- ses seuils sont ceux d'Obico, jamais réglés sur les photos d'examen ;
- les étiquettes viennent seulement des réponses de l'utilisateur ; les photos d'examen ne servent jamais à entraîner ;
- la veille n'appelle plus Ollama ; une lecture illisible du détecteur est une erreur notée, jamais un score deviné ;
- jamais `resolve/main` pour une voix Piper, et jamais une empreinte changée sans avoir compris pourquoi.

### Jarvis Test, nuit du 24 novembre : volume, état de l'image, playlists et albums (branche `claude/nuit-test-1124`)

Détail : `docs/historique/services.md`.

À ne pas casser : le plafond de l'enceinte n'est jamais appliqué ailleurs que dans le fournisseur ; une réponse sur l'état de l'image ne vient que de `jobReport()`, jamais d'un modèle ; une playlist n'est annoncée « Lecture » que si son contexte joue.

### Socle des appendices (branche `claude/socle-appendices`, Jarvis Test seulement, coupé par défaut)

Détail : `docs/historique/services.md`.

À ne pas casser :

- sans appendice relié, catalogue, chemins et réponses sont ceux d'avant (`appendices-session.test.ts`) ; Live n'a rien de tout cela ;
- une action d'appendice ne part jamais sans carte tant que `APPENDICE_POLICY` le dit ; l'arrêt et l'arrêt d'urgence n'attendent jamais ; relâcher l'arrêt d'urgence demande une carte ;
- « terminé » sans mesure n'est jamais dit comme fait ; un appendice muet est nommé, avec le rappel du bouton physique ;
- le jeton n'est jamais écrit en clair, ni envoyé à la fenêtre, ni dans un journal ;
- aucun port n'est écrit en dur : celui du pont vient de la table d'édition.

### Carnet des ratés (branche `cursor/carnet-des-rates`, version inchangée)

Détail : `docs/historique/application.md`.

À ne pas casser : le carnet ne s'ajoute pas au prompt ni au catalogue ; une phrase normale envoie la même requête au modèle, carnet actif ou non.

### Nuit du 26 au 27 novembre : modèles libérés après usage, ratés de la Live 5.0.81, essai réel de Développeur facile (Jarvis Test `5.1.0-test.6`)

Détail : `docs/historique/application.md`.

À ne pas casser :

- Jarvis ne décharge que ses modèles de discussion (`modelsToRelease`), jamais celui d'une mission, de la vision ou d'un autre programme, et jamais pendant un tour, une mission ou un entraînement ;
- aucun `keep_alive` négatif : un modèle ne reste jamais chargé sans limite ; les variables du serveur Ollama ne sont jamais modifiées ;
- « où est le fichier » n'ouvre que le dossier de la pièce à l'écran, depuis la fenêtre ; jamais un chemin venu de la phrase, jamais depuis le téléphone ou une enceinte ;
- « fais moins haut » sur une pièce reste un changement ; « imprime le fichier boite.gcode » reste une impression.

### Corrections du 29 novembre, dans le nuage (branche `claude/dev`, Jarvis Test)

Détail : `docs/historique/application.md`.

À ne pas casser :

- aucun paramètre d'échantillonnage n'est envoyé à Anthropic ; les blocs de réflexion ne sont jamais écrits sur le disque ;
- Jarvis ne retire jamais la réservation vivante d'un autre (seulement une réservation périmée), et ne décharge rien pour la prendre ;
- le chat sans orchestre et les `__golden__` ne changent pas.

### Le Holo desk (branche `claude/holo-desk`, Jarvis Test seulement, coupé par défaut)

Détail : `docs/historique/atelier.md` ; cahier `docs/specs/holo-desk.md` ; rapport `rapports/2026-12-04-holo-desk.md`. Fusionné dans `claude/dev` le 10 décembre 2026.

À ne pas casser :

- la session de la fenêtre de Jarvis refuse toujours la caméra ; celle du Holo desk n'accorde que la vidéo, jamais le micro ;
- aucun fichier de MediaPipe ne vient d'Internet au lancement ; jamais `unsafe-eval` ; aucune adresse Internet dans la page ni dans `renderer/src/holo/` ;
- la caméra s'éteint dès que la fenêtre se ferme ; rien n'est enregistré, sauf le réglage de profondeur ;
- aucun geste n'imprime, et la fenêtre du Holo desk n'a ni discussion, ni outil, ni impression ;
- le redessin passe par l'atelier (`fabriquerVersion`), jamais par une mise à l'échelle du maillage, sauf pour un STL importé, avec son avertissement ;
- `preload/holo.ts` n'importe qu'Electron ;
- Live n'a pas le Holo desk ; `parseSettings({})` ne gagne aucune clé ; aucun `__golden__` régénéré.

### Banc des deux cartes graphiques et du Qwen4-35B-A3B (7 décembre, branche `claude/cartes`, aucun réglage de Jarvis changé)

Détail : `docs/historique/application.md` et `rapports/2026-12-07-cartes-qwen4.md`.

À ne pas casser :

- llama.cpp et ses modèles restent hors du dépôt et hors de l'installateur ; `llama-server` n'écoute que sur `127.0.0.1` ;
- le chemin « comme OpenAI » des bancs du savoir et des photos n'accepte qu'une adresse en boucle locale, et ne sert qu'à mesurer : les grilles ne sont pas retouchées et rien n'entre dans un jeu d'entraînement ;
- Jarvis ne change jamais les variables du serveur Ollama pour choisir une carte (`CUDA_VISIBLE_DEVICES`, `OLLAMA_VULKAN`) : il les montre, l'utilisateur les règle.
