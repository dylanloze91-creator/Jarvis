/**
 * 5.0.63 — l'appli web du téléphone, servie par `server.ts`. Trois fichiers statiques, sans
 * bibliothèque ni CDN (la politique de sécurité de la page n'autorise que ce serveur). Le texte du
 * modèle est toujours affiché par `textContent`, jamais comme du HTML.
 *
 * Chaque fichier est un `String.raw` : pas d'accent grave ni de « dollar accolade » à l'intérieur
 * (les expressions régulières utilisent \x60 pour l'accent grave). Une exception voulue : les cases
 * d'une demande en plusieurs étapes, reprises du cœur.
 */
import { PLAN_STEP_MARKS } from '@jarvis/core';

export const PHONE_HTML = String.raw`<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Jarvis">
<meta name="theme-color" content="#05080d">
<meta name="referrer" content="no-referrer">
<title>Jarvis</title>
<link rel="apple-touch-icon" href="/icon.png">
<link rel="icon" href="/icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/app.css">
<script src="/app.js" defer></script>
</head>
<body>
<main id="view-pair" class="pair" hidden>
  <div class="orb" aria-hidden="true"></div>
  <h1>Jarvis</h1>
  <p class="lead">Relie ce téléphone à Jarvis sur ton PC.</p>
  <section id="install" class="install" hidden>
    <p><strong>Pour l’avoir comme une appli :</strong></p>
    <ol>
      <li>Touche <strong>Partager</strong> (le carré avec la flèche), puis <strong>Sur l’écran d’accueil</strong>.</li>
      <li>Ouvre <strong>Jarvis</strong> depuis la nouvelle icône.</li>
      <li>Tape ce code : <span id="install-code" class="code"></span></li>
    </ol>
    <button id="use-here" type="button" class="ghost">Ou l’utiliser ici, dans Safari</button>
  </section>
  <form id="pair-form" class="pair-form" autocomplete="off">
    <label for="code">Code affiché sur le PC (Réglages → Téléphone)</label>
    <input id="code" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="123456" autocomplete="one-time-code">
    <button id="pair-button" type="submit">Relier</button>
    <p id="pair-error" class="error-text" role="alert"></p>
  </form>
</main>
<main id="view-chat" class="chat" hidden>
  <header>
    <div class="title">
      <div class="dot" aria-hidden="true"></div>
      <div>
        <h1>Jarvis</h1>
        <p id="status" class="status">Connexion…</p>
      </div>
    </div>
    <div class="header-actions">
      <button id="mode" type="button" class="icon" hidden></button>
      <button id="open-daily" type="button" class="icon" aria-label="Listes, rappels et notes" hidden>☑</button>
      <button id="open-settings" type="button" class="icon" aria-label="Réglages" hidden>⚙</button>
      <button id="speak" type="button" class="icon" aria-label="Lecture des réponses">🔊</button>
      <button id="new" type="button" class="icon" aria-label="Nouvelle discussion">＋</button>
    </div>
  </header>
  <div id="siri-banner" class="banner" hidden>
    <span id="siri-banner-text"></span>
    <button id="siri-banner-open" type="button" class="ghost">Voir</button>
  </div>
  <div id="question-banner" class="banner" role="status" hidden>
    <span id="question-text"></span>
    <button id="question-yes" type="button">Oui</button>
    <button id="question-no" type="button" class="ghost">Non</button>
  </div>
  <div id="messages" class="messages" aria-live="polite"></div>
  <div id="retained-banner" class="banner" hidden>
    <span id="retained-text"></span>
    <button id="retained-forget" type="button" class="ghost">Oublie ça</button>
  </div>
  <p id="tip" class="tip" hidden>Astuce : le micro du clavier permet de dicter.</p>
  <div id="photo-row" class="photo-row" hidden>
    <img id="photo-preview" alt="Photo à montrer à Jarvis">
    <span id="photo-text">Pose ta question sur cette photo.</span>
    <button id="photo-remove" type="button" class="ghost">Retirer</button>
  </div>
  <form id="composer" class="composer" autocomplete="off">
    <button id="photo" type="button" class="icon mic" aria-label="Montrer une photo" hidden>📷</button>
    <input id="photo-file" type="file" accept="image/*" hidden>
    <button id="mic" type="button" class="icon mic" aria-label="Parler">🎤</button>
    <textarea id="input" rows="1" placeholder="Demande à Jarvis…" enterkeyhint="send"></textarea>
    <button id="send" type="submit" class="send" aria-label="Envoyer">➤</button>
  </form>
</main>
<main id="view-daily" class="settings" hidden>
  <header>
    <div class="title">
      <button id="close-daily" type="button" class="ghost back" aria-label="Retour à la discussion">‹ Discussion</button>
      <div>
        <h1>Listes, rappels, notes</h1>
        <p id="daily-status" class="status" role="status"></p>
      </div>
    </div>
  </header>
  <nav class="daily-tabs" aria-label="Listes, rappels et notes">
    <button id="daily-tab-listes" type="button" class="ghost">Listes</button>
    <button id="daily-tab-rappels" type="button" class="ghost">Rappels</button>
    <button id="daily-tab-notes" type="button" class="ghost">Notes</button>
  </nav>
  <div id="daily-push" class="device-entry" hidden>
    <button id="daily-open-device" type="button" class="ghost">🔔 Notifications des rappels sur ce téléphone</button>
  </div>
  <div id="daily-body" class="settings-list"></div>
</main>
<main id="view-settings" class="settings" hidden>
  <header>
    <div class="title">
      <button id="close-settings" type="button" class="ghost back" aria-label="Retour à la discussion">‹ Discussion</button>
      <div>
        <h1>Réglages</h1>
        <p id="settings-status" class="status" role="status"></p>
      </div>
    </div>
  </header>
  <div id="device-entry" class="device-entry" hidden>
    <button id="open-device" type="button" class="ghost">📱 Ce téléphone : notifications</button>
  </div>
  <div id="memory-entry" class="device-entry" hidden>
    <button id="open-memory" type="button" class="ghost">🧠 Ce que Jarvis a retenu tout seul</button>
  </div>
  <div id="ideas-entry" class="device-entry" hidden>
    <button id="open-ideas" type="button" class="ghost">💡 Boîte à idées</button>
  </div>
  <div id="settings-list" class="settings-list"></div>
</main>
<main id="view-ideas" class="settings" hidden>
  <header>
    <div class="title">
      <button id="close-ideas" type="button" class="ghost back" aria-label="Retour aux réglages">‹ Réglages</button>
      <div>
        <h1>Boîte à idées</h1>
        <p id="ideas-status" class="status" role="status"></p>
      </div>
    </div>
  </header>
  <div id="ideas-body" class="settings-list"></div>
</main>
<main id="view-memory" class="settings" hidden>
  <header>
    <div class="title">
      <button id="close-memory" type="button" class="ghost back" aria-label="Retour aux réglages">‹ Réglages</button>
      <div>
        <h1>Ce que Jarvis a retenu</h1>
        <p id="memory-status" class="status" role="status"></p>
      </div>
    </div>
  </header>
  <div id="memory-body" class="settings-list"></div>
</main>
<main id="view-device" class="settings" hidden>
  <header>
    <div class="title">
      <button id="close-device" type="button" class="ghost back" aria-label="Retour">‹ Retour</button>
      <div>
        <h1>Ce téléphone</h1>
        <p id="device-status" class="status" role="status"></p>
      </div>
    </div>
  </header>
  <div class="settings-list">
    <section id="push-section" hidden>
      <h2>Notifications des rappels</h2>
      <div class="setting">
        <p id="push-state" class="setting-label"></p>
        <p id="push-help" class="setting-help"></p>
        <div class="device-actions">
          <button id="push-enable" type="button" hidden>Activer les notifications</button>
          <button id="push-test" type="button" class="ghost" hidden>Envoyer un essai</button>
          <button id="push-disable" type="button" class="ghost" hidden>Désactiver</button>
        </div>
      </div>
    </section>
    <section id="siri-section" hidden>
      <h2>Raccourci Siri</h2>
      <div class="setting">
        <p class="setting-label">Parler à Jarvis sans ouvrir cette page</p>
        <p class="setting-help">Un raccourci de l’iPhone, à fabriquer une seule fois dans l’app Raccourcis : tu dis « Dis Siri, Jarvis », tu dictes ta demande, et Siri dit la réponse. Il lui faut deux choses : l’adresse ci-dessous et une clé.</p>
        <p class="setting-help">Adresse à recopier :</p>
        <p id="siri-url" class="copy-box"></p>
        <div class="device-actions">
          <button id="siri-copy-url" type="button" class="ghost">Copier l’adresse</button>
        </div>
      </div>
      <div class="setting">
        <p id="siri-state" class="setting-label"></p>
        <p id="siri-help" class="setting-help"></p>
        <div id="siri-secret-box" hidden>
          <p id="siri-secret" class="copy-box"></p>
          <div class="device-actions">
            <button id="siri-copy-secret" type="button">Copier la clé</button>
          </div>
        </div>
        <div class="device-actions">
          <button id="siri-create" type="button">Créer la clé</button>
          <button id="siri-remove" type="button" class="ghost" hidden>Supprimer la clé</button>
        </div>
      </div>
      <div id="siri-talk" class="setting" hidden>
        <p class="setting-label">Ce que tu as demandé avec le raccourci</p>
        <p class="setting-help">La discussion du raccourci est gardée sur le PC. Tu peux la relire et la continuer ici.</p>
        <div class="device-actions">
          <button id="siri-open" type="button" class="ghost">Voir la discussion du raccourci</button>
        </div>
      </div>
      <details class="setting steps">
        <summary>Fabriquer le raccourci en 5 étapes</summary>
        <ol>
          <li>Ouvre l’app <strong>Raccourcis</strong>, touche <strong>+</strong> et nomme le raccourci <strong>Jarvis</strong>.</li>
          <li>Ajoute l’action <strong>Dicter du texte</strong>.</li>
          <li>Ajoute <strong>Obtenir le contenu de l’URL</strong> et colle l’adresse. Touche « En afficher plus » : Méthode <strong>POST</strong> ; dans En-têtes, ajoute <strong>Authorization</strong> avec la valeur <strong>Bearer</strong>, un espace, puis ta clé ; « Demander le corps » : <strong>JSON</strong>, avec un champ de type Texte nommé <strong>texte</strong> dont la valeur est la variable <strong>Texte dicté</strong>.</li>
          <li>Ajoute <strong>Obtenir la valeur du dictionnaire</strong> : la valeur de la clé <strong>dire</strong>.</li>
          <li>Ajoute <strong>Énoncer le texte</strong>. C’est prêt : « Dis Siri, Jarvis ».</li>
        </ol>
        <p class="setting-help">Les noms peuvent changer un peu d’une version d’iOS à l’autre. Ce raccourci n’a encore jamais été essayé sur un vrai iPhone : le guide complet (bouton Action, dépannage) est dans le fichier docs/raccourci-siri-jarvis.md du projet.</p>
      </details>
    </section>
  </div>
</main>
</body>
</html>
`;

export const PHONE_CSS = String.raw`:root {
  color-scheme: dark;
  --bg: #05080d;
  --panel: #0c131c;
  --line: rgba(255, 255, 255, 0.08);
  --text: #e6edf5;
  --muted: #8a97a8;
  --accent: #38d9f5;
  --accent-soft: rgba(56, 217, 245, 0.14);
  --danger: #fb7185;
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body { margin: 0; height: 100%; background: var(--bg); color: var(--text); }
body { font: 16px/1.45 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif; overscroll-behavior: none; }
[hidden] { display: none !important; }
button { font: inherit; border: 0; border-radius: 12px; padding: 12px 16px; background: var(--accent); color: #031018; font-weight: 600; cursor: pointer; }
button:disabled { opacity: 0.5; }
button.ghost { background: transparent; color: var(--accent); border: 1px solid rgba(56, 217, 245, 0.35); }
button.icon { background: transparent; color: var(--text); padding: 8px 10px; font-size: 20px; line-height: 1; }

.pair { min-height: 100%; padding: calc(env(safe-area-inset-top) + 48px) 24px calc(env(safe-area-inset-bottom) + 24px); display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; }
.orb { width: 96px; height: 96px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #b8f4ff, var(--accent) 35%, #0b3a4a 75%); box-shadow: 0 0 48px rgba(56, 217, 245, 0.45); }
.pair h1 { margin: 8px 0 0; font-size: 30px; letter-spacing: 0.04em; }
.lead { margin: 0; color: var(--muted); }
.install { width: 100%; max-width: 420px; text-align: left; background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 16px; }
.install ol { padding-left: 20px; margin: 8px 0 12px; }
.install li { margin: 6px 0; }
.install button { width: 100%; }
.code { font: 600 22px/1.2 ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: 0.18em; color: var(--accent); }
.pair-form { width: 100%; max-width: 420px; display: flex; flex-direction: column; gap: 10px; margin-top: 8px; }
.pair-form label { color: var(--muted); font-size: 14px; }
.pair-form input { font: 600 26px/1.2 ui-monospace, "SF Mono", Menlo, monospace; text-align: center; letter-spacing: 0.3em; padding: 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--panel); color: var(--text); outline: none; }
.pair-form input:focus { border-color: var(--accent); }
.error-text { color: var(--danger); min-height: 1.4em; margin: 0; font-size: 14px; }

.chat { height: 100%; display: flex; flex-direction: column; }
header { display: flex; align-items: center; justify-content: space-between; padding: calc(env(safe-area-inset-top) + 8px) 12px 8px 16px; border-bottom: 1px solid var(--line); background: rgba(5, 8, 13, 0.92); }
.title { display: flex; align-items: center; gap: 10px; }
.title h1 { margin: 0; font-size: 18px; }
.dot { width: 12px; height: 12px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 12px var(--accent); }
.status { margin: 0; font-size: 12px; color: var(--muted); }
.status.bad { color: var(--danger); }
.header-actions { display: flex; gap: 2px; }
.messages { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 16px 12px; display: flex; flex-direction: column; gap: 10px; }
.msg { max-width: 86%; padding: 10px 14px; border-radius: 18px; white-space: pre-wrap; word-wrap: break-word; overflow-wrap: anywhere; }
.msg .from { display: block; font-size: 11px; opacity: 0.7; margin-bottom: 2px; }
.msg.user { align-self: flex-end; background: var(--accent); color: #031018; border-bottom-right-radius: 6px; }
.msg.assistant { align-self: flex-start; background: var(--panel); border: 1px solid var(--line); border-bottom-left-radius: 6px; }
.msg.note { align-self: flex-start; font-size: 12px; color: var(--muted); background: var(--accent-soft); padding: 4px 10px; border-radius: 999px; }
.msg.note.waiting { font-style: italic; border-radius: 14px; white-space: normal; }
.msg.note.waiting.late { color: var(--danger); }
.plan { align-self: flex-end; max-width: 86%; margin: -4px 0 0; padding: 8px 12px; list-style: none; border: 1px solid var(--line); border-radius: 14px; font-size: 13px; }
.plan li { display: flex; gap: 8px; color: var(--muted); }
.plan li.cours, .plan li.question, .plan li.fait { color: var(--text); }
.plan li.rate, .plan li.refuse { color: var(--danger); }
.plan .mark { width: 12px; text-align: center; color: var(--accent); }
.plan .rate .mark, .plan .refuse .mark { color: var(--danger); }
.msg.error { align-self: stretch; max-width: 100%; color: var(--danger); background: rgba(251, 113, 133, 0.08); border: 1px solid rgba(251, 113, 133, 0.25); font-size: 14px; }
.msg.hint { align-self: center; text-align: center; color: var(--muted); font-size: 14px; margin-top: 30%; }
.sources-compact { margin: 8px 0 0; font-size: 13px; color: var(--muted); }
.sources-compact a { color: var(--accent); text-decoration: underline; }
.card { align-self: stretch; background: var(--panel); border: 1px solid rgba(56, 217, 245, 0.4); border-radius: 16px; padding: 14px; }
.card p { margin: 0 0 8px; }
.card-title { font-weight: 600; color: var(--accent); }
.card pre { margin: 0 0 10px; padding: 10px; border-radius: 10px; background: #02050a; color: #c9f3ff; font-size: 13px; white-space: pre-wrap; word-break: break-all; }
.card-actions { display: flex; gap: 10px; }
.card-actions button { flex: 1; }
.card.answered .card-actions { display: none; }
.tip { margin: 0; padding: 0 16px 4px; color: var(--muted); font-size: 12px; text-align: center; }
.composer { display: flex; align-items: flex-end; gap: 6px; padding: 8px 10px calc(env(safe-area-inset-bottom) + 8px); border-top: 1px solid var(--line); background: rgba(5, 8, 13, 0.96); }
.photo-row { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; }
.photo-row img { width: 56px; height: 56px; object-fit: cover; border-radius: 10px; }
.photo-row span { flex: 1; }
.msg img.shown { display: block; width: 100%; max-width: 220px; border-radius: 10px; margin-bottom: 6px; }
.composer textarea { flex: 1; resize: none; max-height: 140px; font: inherit; font-size: 16px; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: 20px; padding: 10px 14px; outline: none; }
.composer textarea:focus { border-color: rgba(56, 217, 245, 0.5); }
.send { width: 44px; height: 44px; padding: 0; border-radius: 50%; font-size: 18px; }
.send.stop { background: var(--danger); }
.mic { width: 44px; height: 44px; border-radius: 50%; }
.route-val { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.route-team { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: var(--panel); border: 1px solid var(--line); color: var(--text); font-weight: 600; }
.route-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; max-width: 100%; }
.route-actions { display: inline-flex; flex-wrap: wrap; gap: 4px; }
.route-done { font-size: 12px; color: #6ee7b7; }
.card.atelier figure { margin: 0 0 10px; }
.card.atelier img { display: block; width: 100%; border-radius: 10px; background: #f8f9fa; }
.card.atelier figcaption { font-size: 12px; color: var(--muted); margin-top: 4px; }
.card.atelier dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 0 0 10px; font-size: 14px; }
.card.atelier dt { color: var(--muted); }
.card.atelier dd { margin: 0; }
.card.atelier button { width: 100%; }
.atelier-changement { color: var(--accent); font-size: 14px; }
.card.atelier button.save { margin-top: 8px; }
.card.shared { align-self: flex-start; width: 100%; max-width: 420px; }
.shared-file { margin: 0 0 12px; }
.shared-file:last-child { margin-bottom: 0; }
.shared-file img { display: block; width: 100%; border-radius: 10px; background: #0c131c; }
.sent-title { margin: 0 0 10px; font-weight: 600; }
.shared-name { margin: 6px 0; font-size: 13px; color: var(--muted); word-break: break-all; }
.shared-file button { width: 100%; }
.atelier-3d { display: block; width: 100%; height: 280px; border-radius: 10px; touch-action: none; }
.mic.listening { background: var(--danger); animation: pulse 1.2s infinite; }
.settings { height: 100%; display: flex; flex-direction: column; }
button.back { padding: 8px 12px; font-size: 14px; white-space: nowrap; }
.settings-list { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 4px 12px calc(env(safe-area-inset-bottom) + 24px); }
.settings-list h2 { margin: 20px 4px 8px; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); }
.settings-list h3 { margin: 14px 4px 6px; font-size: 13px; font-weight: 600; color: var(--muted); }
.setting { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; margin-bottom: 8px; }
.setting-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.setting-label { font-weight: 600; }
.setting-value { color: var(--accent); font-weight: 600; white-space: nowrap; }
.setting-help { margin: 6px 0 0; font-size: 13px; color: var(--muted); }
.setting-note { margin: 6px 0 0; font-size: 12px; color: #fbbf24; }
.setting-state { margin: 4px 0 0; font-size: 12px; min-height: 1.3em; color: #6ee7b7; }
.setting-state.bad { color: var(--danger); }
.setting input[type="checkbox"] { flex: none; width: 26px; height: 26px; accent-color: var(--accent); }
.setting input[type="range"] { display: block; width: 100%; margin: 12px 0 2px; accent-color: var(--accent); }
.setting select, .setting input[type="text"] { display: block; width: 100%; margin-top: 10px; font: inherit; font-size: 16px; color: var(--text); background: #02050a; border: 1px solid var(--line); border-radius: 10px; padding: 9px 10px; outline: none; }
.setting select:focus, .setting input[type="text"]:focus { border-color: rgba(56, 217, 245, 0.5); }
.settings-foot { margin: 20px 4px 0; font-size: 13px; color: var(--muted); text-align: center; }
.daily-tabs { display: flex; gap: 8px; padding: 4px 12px 8px; }
.daily-tabs button { flex: 1; padding: 9px 6px; font-size: 15px; }
.daily-tabs button.on { background: var(--accent); color: #031018; }
.daily-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 10px; }
.daily-chips button { padding: 7px 12px; font-size: 14px; }
.daily-chips button.on { background: var(--accent); color: #031018; }
.daily-form { display: flex; gap: 8px; margin: 0 0 10px; }
.daily-form input { flex: 1; min-width: 0; font: inherit; font-size: 16px; color: var(--text); background: #02050a; border: 1px solid var(--line); border-radius: 10px; padding: 10px; outline: none; }
.daily-form input:focus { border-color: rgba(56, 217, 245, 0.5); }
.daily-form button { padding: 10px 14px; }
.daily-row { display: flex; align-items: center; gap: 10px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 10px 12px; margin-bottom: 8px; }
.daily-row.ringing { border-color: rgba(251, 191, 36, 0.6); }
.daily-row.past { opacity: 0.6; }
.daily-row.past .daily-text { text-decoration: line-through; }
.daily-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.daily-sub { display: block; font-size: 12px; color: var(--muted); }
.daily-row button { flex: none; padding: 8px 10px; font-size: 14px; }
.daily-row button.check { width: 34px; height: 34px; padding: 0; border-radius: 9px; background: transparent; border: 2px solid rgba(255, 255, 255, 0.35); color: var(--accent); }
.daily-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: -2px 0 10px; }
.daily-actions button { padding: 7px 10px; font-size: 13px; }
.daily-note { white-space: pre-wrap; overflow-wrap: anywhere; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; margin: 0 0 10px; font: inherit; }
.daily-empty { margin: 14px 4px; color: var(--muted); font-size: 14px; }
.device-entry { padding: 4px 12px 8px; }
.device-entry button { width: 100%; padding: 10px 12px; font-size: 15px; }
.device-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.device-actions button { flex: 1; min-width: 140px; }
.copy-box { margin: 8px 0 0; padding: 9px 10px; font-family: ui-monospace, Menlo, monospace; font-size: 13px; word-break: break-all; color: var(--text); background: #02050a; border: 1px solid var(--line); border-radius: 10px; -webkit-user-select: all; user-select: all; }
.steps summary { font-weight: 600; cursor: pointer; }
.steps ol { margin: 10px 0 0; padding-left: 20px; font-size: 14px; }
.steps li { margin-bottom: 8px; }
.banner { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 12px 8px; padding: 8px 12px; font-size: 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; }
.banner button { flex: none; padding: 6px 14px; }
@keyframes pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(251, 113, 133, 0.6); } 50% { box-shadow: 0 0 0 10px rgba(251, 113, 133, 0); } }
`;

export const PHONE_JS = String.raw`(function () {
  'use strict';

  /* Les cases d'une demande en plusieurs étapes, les mêmes que dans la fenêtre du PC. */
  var PLAN_MARKS = ${JSON.stringify(PLAN_STEP_MARKS)};

  var TOKEN_KEY = 'jarvis.phone.token';
  var CONVERSATION_KEY = 'jarvis.phone.conversation';
  var SPEAK_KEY = 'jarvis.phone.speak';

  function $(id) {
    return document.getElementById(id);
  }
  function load(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }
  function save(key, value) {
    try {
      if (value === null || value === undefined) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch (error) {
      /* stockage indisponible : on garde la valeur en mémoire */
    }
  }

  var standalone =
    window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  var hashMatch = /code=(\d{6})/.exec(window.location.hash || '');
  var hashCode = hashMatch ? hashMatch[1] : '';
  /* Page ouverte depuis une notification : l'onglet à montrer une fois reliée. */
  var startView = /rappels/.test(window.location.hash || '')
    ? 'rappels'
    : /siri/.test(window.location.hash || '')
      ? 'siri'
      : /fichiers/.test(window.location.hash || '')
        ? 'fichiers'
        : '';
  if (window.location.hash && window.history && window.history.replaceState) {
    window.history.replaceState(null, '', window.location.pathname);
  }

  var token = load(TOKEN_KEY);
  var conversationId = load(CONVERSATION_KEY);
  var speakReplies = load(SPEAK_KEY) !== 'off';
  var piperVoice = false;
  var phoneAudio = null;
  /* Phrase d'attente en train d'être dite, et au plus combien de temps la réponse l'attend. */
  var news = null;
  var NEWS_MS = 5000;
  var busy = false;
  var controller = null;
  var current = null;
  var tools = {};
  /* La carte des fichiers reçus pendant le tour en cours (image, pièce, capture). */
  var filesBox = null;
  /* Attente et reprise (22 décembre 2026) : voir « Attente et reprise » plus bas. */
  var TURN_SEEN_KEY = 'jarvis.phone.turn-seen';
  var STALL_MS = 35000;
  var POLL_MS = 3000;
  var lastDataAt = 0;
  var watchdog = null;
  var followTimer = null;
  var following = false;
  var waitingBubble = null;
  var pendingBubble = null;
  var streamTurnId = '';
  /* Change dès que la liste est refaite ou qu'une demande s'y ajoute : une discussion arrivée en retard
     n'efface pas ce qui a été écrit entre-temps. */
  var screenChange = 0;
  /* Change dès que l'utilisateur parle ou choisit une discussion : l'ouverture n'en remet pas une autre. */
  var talkChange = 0;
  var loadPending = 0;
  /* L'ancienne discussion n'a pas pu s'afficher (demande envoyée avant) : relue à la fin du tour. */
  var historyHidden = false;
  /* Ce que la relecture ne rendrait pas (erreur, carte) : alors elle attend un tour de plus. */
  var keepScreen = false;
  var discussionKnown = false;
  /* Discussion commune (25 décembre 2026) : voir « Discussion commune » plus bas. */
  var SYNC_MS = 5000;
  var syncTimer = null;
  var sharedDiscussion = false;
  var seenChange = '';
  var shownMark = '';
  var renewal = null;

  var list = $('messages');
  var input = $('input');
  var sendButton = $('send');
  var micButton = $('mic');

  function show(view) {
    $('view-pair').hidden = view !== 'pair';
    $('view-chat').hidden = view !== 'chat';
    $('view-settings').hidden = view !== 'settings';
    $('view-daily').hidden = view !== 'daily';
    $('view-device').hidden = view !== 'device';
    $('view-memory').hidden = view !== 'memory';
    $('view-ideas').hidden = view !== 'ideas';
  }

  function setStatus(text, bad) {
    var status = $('status');
    status.textContent = text;
    status.className = bad ? 'status bad' : 'status';
  }

  function scrollDown() {
    window.requestAnimationFrame(function () {
      list.scrollTop = list.scrollHeight;
    });
  }

  /* La photo choisie, pas encore envoyée. */
  var photo = null;

  function bubble(kind, text) {
    var element = document.createElement('div');
    element.className = 'msg ' + kind;
    if (kind === 'assistant') fillAssistant(element, text);
    else element.textContent = text;
    list.appendChild(element);
    scrollDown();
    return element;
  }

  function emptyHint() {
    if (list.children.length === 0) {
      var hint = bubble('hint', 'Écris ou dicte ta demande : Jarvis répond depuis ton PC.');
      hint.id = 'empty-hint';
    }
  }

  function clearHint() {
    var hint = $('empty-hint');
    if (hint) hint.remove();
  }

  function forgetDevice(message) {
    token = null;
    save(TOKEN_KEY, null);
    show('pair');
    $('pair-error').textContent = message || '';
  }

  function deviceName() {
    var agent = window.navigator.userAgent || '';
    if (/iPad/.test(agent)) return 'iPad';
    if (/iPhone/.test(agent)) return 'iPhone';
    if (/Android/.test(agent)) return 'Android';
    return 'Téléphone';
  }

  function api(path, body, signal) {
    var options = {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
      signal: signal,
    };
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    return fetch(path, options);
  }

  /* ---------- Jumelage ---------- */

  function preparePairing() {
    $('code').value = hashCode;
    if (hashCode && !standalone) {
      $('install').hidden = false;
      $('install-code').textContent = hashCode;
    }
  }

  function pair(code) {
    var error = $('pair-error');
    error.textContent = '';
    if (!/^\d{6}$/.test(code)) {
      error.textContent = 'Le code a 6 chiffres : il est affiché sur le PC, dans Réglages → Téléphone.';
      return;
    }
    $('pair-button').disabled = true;
    fetch('/api/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code, name: deviceName() }),
      cache: 'no-store',
    })
      .then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok || !data.token) throw new Error(data.error || 'Code refusé.');
          token = data.token;
          save(TOKEN_KEY, token);
          show('chat');
          start();
        });
      })
      .catch(function (reason) {
        error.textContent =
          reason && reason.message && reason.message !== 'Failed to fetch' && reason.message !== 'Load failed'
            ? reason.message
            : 'Jarvis ne répond pas : le PC est-il allumé, avec Tailscale connecté ?';
      })
      .then(function () {
        $('pair-button').disabled = false;
      });
  }

  /* ---------- Voix ---------- */

  var speechUnlocked = false;
  function unlockSpeech() {
    if (speechUnlocked || !window.speechSynthesis) return;
    speechUnlocked = true;
    try {
      var silent = new SpeechSynthesisUtterance(' ');
      silent.volume = 0;
      window.speechSynthesis.speak(silent);
    } catch (error) {
      /* rien */
    }
  }

  function frenchVoice() {
    var voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    for (var i = 0; i < voices.length; i += 1) {
      if (/^fr(-|_|$)/i.test(voices[i].lang)) return voices[i];
    }
    return null;
  }

  function speakable(text) {
    var cut = text.search(/\n\s*(\*\*)?(Sources\b|Dans tes listes, tes notes et les cartes\*\*)/);
    var body = cut >= 0 ? text.slice(0, cut) : text;
    return body
      .replace(/\x60{3}[\s\S]*?\x60{3}/g, ' (bloc de code) ')
      .replace(/[*_#\x60>]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .trim();
  }

  function mediaLabel(segment) {
    var trimmed = (segment || '').trim();
    var paren = trimmed.indexOf(' (');
    if (paren >= 0) return trimmed.slice(0, paren).trim();
    var comma = trimmed.indexOf(',');
    return (comma >= 0 ? trimmed.slice(0, comma) : trimmed).trim() || 'source';
  }

  function splitSourcesFooter(text) {
    var marker = '\n\nSources (recherche web du';
    var start = text.lastIndexOf(marker);
    if (start < 0) return { body: text, links: [] };
    var body = text.slice(0, start).replace(/\s+$/, '');
    var footer = text.slice(start);
    var links = [];
    var lineRe = /^-\s*\[\d+\]\s+.+\s+—\s+(.+?)\s+—\s+(https?:\/\/[^\s<>)\]]+)\s*$/iu;
    footer.split('\n').forEach(function (line) {
      var match = line.match(lineRe);
      if (!match) return;
      var url = match[2].replace(/[.,;:]+$/, '');
      if (!/^https?:\/\//i.test(url)) return;
      links.push({ label: mediaLabel(match[1]), url: url });
    });
    return { body: body, links: links };
  }

  function fillAssistant(element, text) {
    while (element.firstChild) element.removeChild(element.firstChild);
    var split = splitSourcesFooter(text || '');
    var body = document.createElement('div');
    body.textContent = split.body;
    element.appendChild(body);
    if (!split.links.length) return;
    var line = document.createElement('p');
    line.className = 'sources-compact';
    var prefix = document.createElement('span');
    prefix.textContent = 'Sources : ';
    line.appendChild(prefix);
    split.links.forEach(function (link, index) {
      if (index) line.appendChild(document.createTextNode(', '));
      if (/^https?:\/\//i.test(link.url)) {
        var anchor = document.createElement('a');
        anchor.href = link.url;
        anchor.textContent = link.label;
        anchor.rel = 'noopener noreferrer';
        anchor.target = '_blank';
        line.appendChild(anchor);
      } else {
        line.appendChild(document.createTextNode(link.label));
      }
    });
    element.appendChild(line);
  }

  /* Une phrase d'attente (« Je cherche. ») se dit tout de suite ; la réponse, si elle arrive avant la fin, la suit. */
  function sayNow(text) {
    if (!speakReplies || news) return;
    var mine = { reply: '' };
    news = mine;
    var next = function () {
      if (news !== mine) return;
      news = null;
      if (mine.reply) speak(mine.reply);
    };
    setTimeout(next, NEWS_MS);
    aloud(text, next);
  }

  function speak(text) {
    if (!speakReplies) return;
    if (news) {
      news.reply = text;
      return;
    }
    aloud(text, function () {});
  }

  function aloud(text, ended) {
    var spoken = speakable(text);
    if (!spoken) return ended();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (phoneAudio) {
      phoneAudio.pause();
      phoneAudio = null;
    }
    if (piperVoice) {
      fetch('/api/speak', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spoken }),
        cache: 'no-store',
      })
        .then(function (response) {
          if (!response.ok) throw new Error('Voix Piper indisponible');
          return response.blob();
        })
        .then(function (blob) {
          var url = URL.createObjectURL(blob);
          phoneAudio = new Audio(url);
          phoneAudio.addEventListener('ended', function () {
            URL.revokeObjectURL(url);
            ended();
          });
          return phoneAudio.play();
        })
        .catch(function () {
          /* rien : le texte reste lisible à l'écran */
          ended();
        });
      return;
    }
    if (!window.speechSynthesis) return ended();
    window.speechSynthesis.cancel();
    var utterance = new SpeechSynthesisUtterance(spoken.slice(0, 1500));
    utterance.lang = 'fr-FR';
    var voice = frenchVoice();
    if (voice) utterance.voice = voice;
    utterance.onend = ended;
    utterance.onerror = ended;
    window.speechSynthesis.speak(utterance);
  }

  function renderSpeakButton() {
    var button = $('speak');
    button.textContent = speakReplies ? '🔊' : '🔇';
    button.setAttribute('aria-label', speakReplies ? 'Couper la lecture des réponses' : 'Lire les réponses à voix haute');
  }

  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  var recognition = null;

  function stopListening() {
    micButton.classList.remove('listening');
    if (recognition) {
      try {
        recognition.stop();
      } catch (error) {
        /* déjà arrêtée */
      }
    }
  }

  function listen() {
    if (!Recognition) return;
    if (recognition) {
      stopListening();
      return;
    }
    unlockSpeech();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    var heard = '';
    recognition = new Recognition();
    recognition.lang = 'fr-FR';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = function (event) {
      heard = '';
      for (var i = 0; i < event.results.length; i += 1) heard += event.results[i][0].transcript;
      input.value = heard;
      autosize();
    };
    recognition.onerror = function (event) {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        bubble('error', 'Le micro est refusé : autorise-le pour Jarvis (Réglages de l’iPhone → Safari → Micro), ou utilise le micro du clavier.');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        bubble('error', 'Dictée interrompue (' + event.error + '). Le micro du clavier marche aussi.');
      }
    };
    recognition.onend = function () {
      micButton.classList.remove('listening');
      recognition = null;
      var text = heard.trim();
      if (text) {
        input.value = '';
        autosize();
        send(text, 'voice');
      }
    };
    micButton.classList.add('listening');
    try {
      recognition.start();
    } catch (error) {
      micButton.classList.remove('listening');
      recognition = null;
    }
  }

  /* ---------- Discussion ---------- */

  function statusLabel(status) {
    if (status === 'ok') return 'fait';
    if (status === 'denied') return 'refusé';
    return 'échec';
  }

  function missionProposalCard(event) {
    var card = document.createElement('div');
    card.className = 'card';
    var title = document.createElement('p');
    title.className = 'card-title';
    title.textContent = 'Mission proposée';
    card.appendChild(title);
    var env = event.message && event.message.chatMission;
    var data = env && env.kind === 'proposal' ? env.data : null;
    var body = document.createElement('p');
    body.textContent = data ? data.objectif : 'Valide la mission sur le PC.';
    card.appendChild(body);
    var hint = document.createElement('p');
    hint.className = 'muted';
    hint.textContent = 'Lance ou modifie la mission sur le PC (projet et bouton Lancer).';
    card.appendChild(hint);
    list.appendChild(card);
    scrollDown();
  }

  function confirmationCard(event) {
    var card = document.createElement('div');
    card.className = 'card';
    var title = document.createElement('p');
    title.className = 'card-title';
    title.textContent = event.forced ? 'Confirmation obligatoire' : 'Jarvis demande ton accord';
    var details = document.createElement('p');
    details.textContent = event.details;
    card.appendChild(title);
    card.appendChild(details);
    if (event.command) {
      var command = document.createElement('pre');
      command.textContent = event.command;
      card.appendChild(command);
    }
    var actions = document.createElement('div');
    actions.className = 'card-actions';
    function answer(approved) {
      yes.disabled = true;
      no.disabled = true;
      api('/api/confirm', { requestId: event.requestId, approved: approved })
        .then(function (response) {
          if (response.status === 401) forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          card.classList.add('answered');
          title.textContent = approved ? 'Accepté' : 'Refusé';
        })
        .catch(function () {
          yes.disabled = false;
          no.disabled = false;
        });
    }
    var no = document.createElement('button');
    no.className = 'ghost';
    no.textContent = 'Refuser';
    no.onclick = function () {
      answer(false);
    };
    var yes = document.createElement('button');
    yes.textContent = 'Accepter';
    yes.onclick = function () {
      answer(true);
    };
    actions.appendChild(no);
    actions.appendChild(yes);
    card.appendChild(actions);
    list.appendChild(card);
    scrollDown();
    if (window.navigator.vibrate) window.navigator.vibrate(60);
  }

  /* ---------- Fichiers reçus du PC : image générée, pièce 3D, capture d'écran ---------- */
  /* Le PC n'envoie jamais un chemin : un nom, une taille et un lien lu avec le jeton du téléphone. */

  function sizeLabel(bytes) {
    var size = Number(bytes) || 0;
    if (size < 1024 * 1024) return Math.max(1, Math.round(size / 1024)) + ' Ko';
    return String(Math.round((size / (1024 * 1024)) * 10) / 10).replace('.', ',') + ' Mo';
  }

  /* Enregistrer : la feuille de partage d'iOS (« Enregistrer l'image », « Enregistrer dans Fichiers ») */
  /* quand le téléphone sait partager un fichier, sinon un téléchargement. Appelé dans le geste. */
  function saveBlob(blob, name) {
    var browser = window.navigator || {};
    var shared = null;
    try {
      if (typeof File === 'function') shared = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    } catch (error) {
      shared = null;
    }
    if (shared && browser.share && browser.canShare && browser.canShare({ files: [shared] })) {
      browser.share({ files: [shared] }).catch(function () {
        /* feuille de partage fermée sans rien choisir */
      });
      return;
    }
    var link = document.createElement('a');
    var address = URL.createObjectURL(blob);
    link.href = address;
    link.download = name;
    link.hidden = true;
    list.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(address);
    }, 60000);
  }

  function loadShared(shared) {
    return api(shared.url).then(function (response) {
      if (response.status === 401) forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
      if (!response.ok) throw new Error('expiré');
      return response.blob();
    });
  }

  /* Une image s'affiche tout de suite ; un autre fichier est une ligne avec son nom. */
  /* « later » : rien n'est chargé avant un appui (fichiers envoyés depuis le PC, revus à chaque ouverture). */
  function sharedFile(shared, later) {
    var isImage = shared.genre === 'image';
    var box = make(isImage ? 'figure' : 'div', 'shared-file');
    var name = make(isImage ? 'figcaption' : 'p', 'shared-name', shared.nom + ' · ' + sizeLabel(shared.taille));
    var button = make('button', 'ghost', 'Préparation…');
    button.type = 'button';
    button.disabled = true;
    box.appendChild(name);
    box.appendChild(button);
    var ready = null;
    function fetchIt() {
      button.disabled = true;
      button.textContent = 'Préparation…';
      loadShared(shared)
        .then(function (blob) {
          ready = blob;
          if (isImage) {
            var img = document.createElement('img');
            img.alt = shared.nom;
            img.src = URL.createObjectURL(blob);
            box.insertBefore(img, name);
            scrollDown();
          }
          button.textContent = 'Enregistrer';
          button.disabled = false;
        })
        .catch(function () {
          /* Lien expiré (plus d'un jour, ou Jarvis relancé) : jamais un chemin, seulement où le revoir. */
          name.textContent = shared.nom + ' : à revoir sur le PC (le lien a expiré).';
          button.remove();
        });
    }
    button.addEventListener('click', function () {
      if (ready) saveBlob(ready, shared.nom);
      else fetchIt();
    });
    /* Un gros fichier n'est chargé que si on le demande : la 4G n'est pas gratuite. */
    if (!later && (isImage || (Number(shared.taille) || 0) <= 8 * 1024 * 1024)) fetchIt();
    else {
      button.textContent = 'Préparer le fichier (' + sizeLabel(shared.taille) + ')';
      button.disabled = false;
    }
    return box;
  }

  function filesCard(files) {
    var card = make('div', 'card shared');
    (files || []).forEach(function (shared) {
      card.appendChild(sharedFile(shared));
    });
    list.appendChild(card);
    scrollDown();
    return card;
  }

  /* ---------- Fichiers envoyés depuis le PC (« envoie devis.pdf sur mon téléphone ») ---------- */

  var sentCard = null;

  /* Gardés un jour par le PC, et tant que Jarvis tourne : la carte revient à chaque ouverture. */
  function loadSentFiles(focus) {
    return api('/api/envois')
      .then(function (response) {
        return response.ok ? response.json() : { files: [] };
      })
      .then(function (data) {
        if (sentCard) sentCard.remove();
        sentCard = null;
        var files = (data && data.files) || [];
        if (files.length === 0) {
          if (focus) setStatus('Ce fichier n’est plus disponible : renvoie-le depuis le PC.', true);
          return;
        }
        sentCard = make('div', 'card shared');
        sentCard.appendChild(make('p', 'sent-title', files.length > 1 ? 'Fichiers envoyés depuis ton PC' : 'Fichier envoyé depuis ton PC'));
        files.forEach(function (shared) {
          sentCard.appendChild(sharedFile(shared, true));
        });
        list.appendChild(sentCard);
        scrollDown();
      })
      .catch(function () {
        /* un Jarvis sans cette fonction, ou PC injoignable : rien à montrer */
      });
  }

  function openSentFiles() {
    show('chat');
    return loadSentFiles(true);
  }

  function safeName(text) {
    return (
      String(text || 'piece')
        .replace(/[^A-Za-z0-9À-ÿ_-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'piece'
    );
  }

  /* ---------- Atelier 3D : la pièce rendue ---------- */

  /* Lien à usage unique, lu avec le jeton : un fichier (image PNG ou STL) en mémoire. */
  function fichierAtelier(url) {
    return api(url).then(function (response) {
      if (response.status === 401) forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
      if (!response.ok) throw new Error('expiré');
      return response.arrayBuffer();
    });
  }

  /* STL ASCII (OpenSCAD) ou binaire → liste de triangles [x1,y1,z1, x2,…]. */
  function lireStl(buffer) {
    var octets = new Uint8Array(buffer);
    var debut = '';
    for (var i = 0; i < Math.min(octets.length, 256); i += 1) debut += String.fromCharCode(octets[i]);
    var triangles = [];
    if (/^\s*solid/.test(debut) && debut.indexOf('facet') >= 0) {
      var texte = new TextDecoder().decode(octets);
      var nombre = '([-+0-9.eE]+)';
      var re = new RegExp('vertex\\s+' + nombre + '\\s+' + nombre + '\\s+' + nombre, 'g');
      var m;
      while ((m = re.exec(texte))) triangles.push(+m[1], +m[2], +m[3]);
    } else {
      var vue = new DataView(buffer);
      var n = vue.getUint32(80, true);
      for (var t = 0; t < n; t += 1) {
        var base = 84 + t * 50 + 12;
        for (var k = 0; k < 9; k += 1) triangles.push(vue.getFloat32(base + k * 4, true));
      }
    }
    return new Float32Array(triangles);
  }

  /* Vue 3D sur un canevas : rotation au doigt, triangles triés de loin en près, ombrage simple. */
  function vue3d(conteneur, triangles) {
    var canvas = document.createElement('canvas');
    canvas.className = 'atelier-3d';
    conteneur.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var min = [Infinity, Infinity, Infinity];
    var max = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < triangles.length; i += 3) {
      for (var a = 0; a < 3; a += 1) {
        if (triangles[i + a] < min[a]) min[a] = triangles[i + a];
        if (triangles[i + a] > max[a]) max[a] = triangles[i + a];
      }
    }
    var centre = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    var rayon = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
    var lacet = -0.6;
    var tangage = 1.0;
    var n = triangles.length / 9;
    var ordre = new Array(n);
    var px = new Float32Array(n * 3);
    var py = new Float32Array(n * 3);
    var pz = new Float32Array(n * 3);
    function dessiner() {
      var ratio = window.devicePixelRatio || 1;
      var largeur = canvas.clientWidth || 300;
      var hauteur = canvas.clientHeight || 240;
      canvas.width = Math.round(largeur * ratio);
      canvas.height = Math.round(hauteur * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = '#0c131c';
      ctx.fillRect(0, 0, largeur, hauteur);
      var cl = Math.cos(lacet), sl = Math.sin(lacet), ct = Math.cos(tangage), st = Math.sin(tangage);
      var echelle = (Math.min(largeur, hauteur) * 0.8) / rayon;
      for (var s = 0; s < n * 3; s += 1) {
        var x = triangles[s * 3] - centre[0], y = triangles[s * 3 + 1] - centre[1], z = triangles[s * 3 + 2] - centre[2];
        var x1 = x * cl - y * sl, y1 = x * sl + y * cl;
        var y2 = y1 * ct - z * st, z2 = y1 * st + z * ct;
        px[s] = largeur / 2 + x1 * echelle;
        py[s] = hauteur / 2 - z2 * echelle;
        pz[s] = y2;
      }
      for (var t = 0; t < n; t += 1) ordre[t] = t;
      ordre.sort(function (p, q) {
        return pz[q * 3] + pz[q * 3 + 1] + pz[q * 3 + 2] - (pz[p * 3] + pz[p * 3 + 1] + pz[p * 3 + 2]);
      });
      for (var o = 0; o < n; o += 1) {
        var f = ordre[o] * 3;
        var ux = px[f + 1] - px[f], uy = py[f + 1] - py[f], uz = pz[f + 1] - pz[f];
        var vx = px[f + 2] - px[f], vy = py[f + 2] - py[f], vz = pz[f + 2] - pz[f];
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        var norme = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        var lumiere = Math.abs((nx * 0.3 - ny * 0.6 - nz * 0.75) / norme);
        var c = Math.round(60 + 160 * lumiere);
        ctx.fillStyle = 'rgb(' + Math.round(c * 0.35) + ',' + Math.round(c * 0.75) + ',' + c + ')';
        ctx.beginPath();
        ctx.moveTo(px[f], py[f]);
        ctx.lineTo(px[f + 1], py[f + 1]);
        ctx.lineTo(px[f + 2], py[f + 2]);
        ctx.closePath();
        ctx.fill();
      }
    }
    var dernier = null;
    var prevu = false;
    function plus_tard() {
      if (prevu) return;
      prevu = true;
      window.requestAnimationFrame(function () {
        prevu = false;
        dessiner();
      });
    }
    canvas.addEventListener('pointerdown', function (e) {
      dernier = { x: e.clientX, y: e.clientY };
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dernier) return;
      lacet += (e.clientX - dernier.x) * 0.01;
      tangage = Math.max(-1.5, Math.min(1.5, tangage + (e.clientY - dernier.y) * 0.01));
      dernier = { x: e.clientX, y: e.clientY };
      plus_tard();
    });
    function lacher() {
      dernier = null;
    }
    canvas.addEventListener('pointerup', lacher);
    canvas.addEventListener('pointercancel', lacher);
    dessiner();
  }

  function atelierCard(event) {
    var card = document.createElement('div');
    card.className = 'card atelier';
    var title = document.createElement('p');
    title.className = 'card-title';
    title.textContent = 'Atelier 3D · ' + event.nom + ', version ' + event.numero;
    card.appendChild(title);
    var fiche = document.createElement('p');
    fiche.textContent = event.fiche;
    card.appendChild(fiche);
    if (event.changement) {
      var changement = document.createElement('p');
      changement.className = 'atelier-changement';
      changement.textContent = 'Changement : ' + event.changement;
      card.appendChild(changement);
    }
    (event.images || []).forEach(function (image) {
      var figure = document.createElement('figure');
      var legende = document.createElement('figcaption');
      legende.textContent = image.vue === 'dessus' ? 'Vue de dessus' : 'Vue de trois quarts';
      figure.appendChild(legende);
      card.appendChild(figure);
      fichierAtelier(image.url)
        .then(function (buffer) {
          var img = document.createElement('img');
          img.alt = legende.textContent;
          var picture = new Blob([buffer], { type: 'image/png' });
          img.src = URL.createObjectURL(picture);
          figure.insertBefore(img, legende);
          var keep = makeButton('Enregistrer l’image', 'ghost save', function () {
            saveBlob(picture, safeName(event.nom) + '-v' + event.numero + (image.vue === 'dessus' ? '-dessus' : '') + '.png');
          });
          figure.appendChild(keep);
          scrollDown();
        })
        .catch(function () {
          legende.textContent += ' : image expirée, redemande la pièce.';
        });
    });
    if (event.mesures && event.mesures.length) {
      var liste = document.createElement('dl');
      event.mesures.forEach(function (mesure) {
        var nom = document.createElement('dt');
        nom.textContent = mesure.nom;
        var valeur = document.createElement('dd');
        valeur.textContent = mesure.valeur;
        liste.appendChild(nom);
        liste.appendChild(valeur);
      });
      card.appendChild(liste);
    }
    if (event.modele) {
      var bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'ghost';
      bouton.textContent = 'Préparation de la vue 3D…';
      bouton.disabled = true;
      card.appendChild(bouton);
      /* Le lien expire vite : le STL est lu tout de suite, la vue s'ouvre au toucher. */
      fichierAtelier(event.modele)
        .then(function (buffer) {
          var triangles = lireStl(buffer);
          if (!triangles.length) throw new Error('vide');
          bouton.textContent = 'Voir en 3D (tourne-la au doigt)';
          bouton.disabled = false;
          var keepModel = makeButton('Enregistrer le fichier 3D (STL)', 'ghost save', function () {
            saveBlob(new Blob([buffer], { type: 'model/stl' }), safeName(event.nom) + '-v' + event.numero + '.stl');
          });
          card.appendChild(keepModel);
          bouton.onclick = function () {
            bouton.remove();
            vue3d(card, triangles);
            scrollDown();
          };
        })
        .catch(function () {
          bouton.textContent = 'Vue 3D indisponible';
        });
    }
    list.appendChild(card);
    scrollDown();
  }

  function submitRouteValidation(validation, chosenTeam, onDone) {
    api('/api/validate-team', {
      phrase: validation.phrase,
      context: validation.context,
      proposedTeam: validation.proposedTeam,
      chosenTeam: chosenTeam,
      path: validation.path,
    })
      .then(function (response) {
        if (response.status === 401) forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
        if (!response.ok) return;
        onDone(chosenTeam === validation.proposedTeam ? 'confirme' : 'corrige');
      })
      .catch(function () {
        /* rien demandé à l’oral */
      });
  }

  function routeRow(event) {
    var wrap = document.createElement('div');
    wrap.className = 'route-row';
    var note = document.createElement('div');
    note.className = 'msg note';
    note.textContent = event.label + ' · ' + event.model + (event.how === 'changement' && event.from ? ' · demande passée par ' + event.from : '');
    wrap.appendChild(note);
    if (!event.validation) {
      list.appendChild(wrap);
      scrollDown();
      return;
    }
    var actions = document.createElement('div');
    actions.className = 'route-actions';
    var okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'route-val';
    okBtn.textContent = '✓';
    okBtn.setAttribute('aria-label', 'Confirmer l’équipe');
    var changeBtn = document.createElement('button');
    changeBtn.type = 'button';
    changeBtn.className = 'route-val';
    changeBtn.textContent = 'Changer';
    var done = document.createElement('span');
    done.className = 'route-done';
    done.hidden = true;
    actions.appendChild(okBtn);
    actions.appendChild(changeBtn);
    wrap.appendChild(actions);
    wrap.appendChild(done);
    list.appendChild(wrap);
    scrollDown();
    okBtn.onclick = function () {
      submitRouteValidation(event.validation, event.validation.proposedTeam, function (kind) {
        actions.hidden = true;
        done.hidden = false;
        done.textContent = kind === 'confirme' ? 'Équipe validée' : 'Équipe corrigée';
      });
    };
    changeBtn.onclick = function () {
      actions.textContent = '';
      event.validation.teams.forEach(function (team) {
        var pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'route-team';
        pick.textContent = team.label;
        pick.onclick = function () {
          submitRouteValidation(event.validation, team.id, function (kind) {
            actions.hidden = true;
            done.hidden = false;
            done.textContent = kind === 'confirme' ? 'Équipe validée' : 'Équipe corrigée';
          });
        };
        actions.appendChild(pick);
      });
    };
  }

  /* Une demande en plusieurs étapes : ses cases avancent sous la phrase. */
  function showPlan(plan) {
    var card = null;
    for (var i = 0; i < list.children.length; i += 1) {
      if (list.children[i]._plan === plan.id) card = list.children[i];
    }
    if (!card) {
      card = document.createElement('ol');
      card.className = 'plan';
      card._plan = plan.id;
      list.appendChild(card);
    }
    while (card.firstChild) card.removeChild(card.firstChild);
    plan.steps.forEach(function (step) {
      var shown = PLAN_MARKS[step.state] || PLAN_MARKS.attente;
      var line = document.createElement('li');
      line.className = step.state;
      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = shown.mark;
      mark.setAttribute('aria-label', shown.label);
      line.appendChild(mark);
      line.appendChild(document.createTextNode(step.text));
      card.appendChild(line);
    });
    scrollDown();
  }

  function handle(event) {
    switch (event.type) {
      case 'started':
        conversationId = event.conversationId;
        save(CONVERSATION_KEY, conversationId);
        break;
      case 'ping':
        /* Ligne envoyée par le PC pour que la connexion ne reste jamais muette. */
        break;
      case 'waiting':
        showWaiting(event.message, event.overdue === true);
        if (event.say) sayNow(event.say);
        break;
      case 'plan':
        showPlan(event.plan);
        break;
      case 'delta':
        /* « Je passe la main à Qwen 4 » n'est pas encore la réponse : la nouvelle d'attente reste. */
        if (event.text.indexOf('Je passe la main') !== 0) clearWaiting();
        if (!current) current = bubble('assistant', '');
        current._raw = (current._raw || '') + event.text;
        fillAssistant(current, current._raw);
        scrollDown();
        break;
      case 'route':
        if (event.validation) keepScreen = true;
        current = null;
        routeRow(event);
        break;
      case 'tool_start':
        current = null;
        tools[event.callId] = bubble('note', (event.summary || 'Outil ' + event.toolName) + '…');
        break;
      case 'tool_progress':
        if (tools[event.callId]) tools[event.callId].textContent = 'Outil : ' + event.message;
        break;
      case 'tool_result':
        if (tools[event.callId]) tools[event.callId].textContent = 'Outil ' + event.toolName + ' : ' + statusLabel(event.status);
        break;
      case 'mission_proposal':
        keepScreen = true;
        current = null;
        missionProposalCard(event);
        break;
      case 'news':
        /* Ce que Jarvis ajoute de lui-même : sa propre bulle, sous la réponse. */
        current = null;
        bubble('assistant', event.message.content);
        break;
      case 'confirm':
        current = null;
        confirmationCard(event);
        break;
      case 'atelier':
        keepScreen = true;
        current = null;
        atelierCard(event);
        break;
      case 'fichier':
        /* Sous le texte en cours, sans le couper : la suite de la réponse reste dans sa bulle. */
        if (!filesBox) filesBox = filesCard([]);
        filesBox.appendChild(sharedFile(event));
        scrollDown();
        break;
      case 'error':
        keepScreen = true;
        current = null;
        clearWaiting();
        bubble('error', event.message);
        if (streamTurnId) save(TURN_SEEN_KEY, streamTurnId);
        break;
      case 'done': {
        current = null;
        filesBox = null;
        clearWaiting();
        if (event.conversationId) {
          conversationId = event.conversationId;
          save(CONVERSATION_KEY, conversationId);
        }
        var messages = event.messages || [];
        shownMark = event.mark || '';
        var added = '';
        for (var i = messages.length - 1; i >= 0; i -= 1) {
          if (messages[i].role === 'assistant' && messages[i].content && messages[i].content.trim()) {
            if (messages[i].news) {
              added = '\n' + messages[i].content;
              continue;
            }
            speak(messages[i].content + added);
            break;
          }
          if (messages[i].role === 'user') break;
        }
        /* « Je sors », « oui » : le mode ou la question a pu changer. */
        loadMode();
        break;
      }
      default:
        break;
    }
  }

  function setBusy(value) {
    busy = value;
    sendButton.textContent = value ? '■' : '➤';
    sendButton.setAttribute('aria-label', value ? 'Arrêter' : 'Envoyer');
    sendButton.classList.toggle('stop', value);
  }

  function readStream(response) {
    if (!response.body || !response.body.getReader) {
      return response.text().then(function (text) {
        text.split('\n').forEach(function (line) {
          if (line.trim()) handle(JSON.parse(line));
        });
      });
    }
    var reader = response.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';
    function pump() {
      return reader.read().then(function (chunk) {
        lastDataAt = Date.now();
        if (chunk.done) {
          if (buffer.trim()) handle(JSON.parse(buffer));
          return;
        }
        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(function (line) {
          if (line.trim()) handle(JSON.parse(line));
        });
        return pump();
      });
    }
    return pump();
  }

  /* ---------- Montrer une photo ---------- */
  /* Réduite ici à 1600 px, gardée dans la page jusqu'à l'envoi, jamais enregistrée sur le téléphone. */
  function shrinkPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = document.createElement('img');
      img.onload = function () {
        var scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        var draw = canvas.getContext('2d');
        draw.fillStyle = '#fff';
        draw.fillRect(0, 0, canvas.width, canvas.height);
        draw.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(
          function (blob) {
            if (blob) resolve(blob);
            else reject(new Error('photo illisible'));
          },
          'image/jpeg',
          0.88,
        );
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('photo illisible'));
      };
      img.src = url;
    });
  }

  function toBase64(blob) {
    return blob.arrayBuffer().then(function (buffer) {
      var bytes = new Uint8Array(buffer);
      var parts = '';
      for (var i = 0; i < bytes.length; i += 8192) parts += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      return window.btoa(parts);
    });
  }

  function dropPhoto() {
    if (photo) URL.revokeObjectURL(photo.url);
    photo = null;
    $('photo-row').hidden = true;
  }

  function choosePhoto(file) {
    shrinkPhoto(file)
      .then(function (blob) {
        return toBase64(blob).then(function (data) {
          dropPhoto();
          photo = { data: data, url: URL.createObjectURL(blob) };
          $('photo-preview').src = photo.url;
          $('photo-row').hidden = false;
        });
      })
      .catch(function () {
        bubble('error', 'Photo illisible : essaie avec une autre.');
      });
  }

  function send(text, source) {
    var shown = photo;
    var trimmed = (text || '').trim() || (shown ? 'Qu’est-ce que tu vois sur cette photo ?' : '');
    if (!trimmed) return;
    unlockSpeech();
    news = null;
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (controller) controller.abort();
    if (following) endFollow();
    clearWaiting();
    clearHint();
    current = null;
    filesBox = null;
    screenChange += 1;
    talkChange += 1;
    if (loadPending) historyHidden = true;
    keepScreen = false;
    var asked = bubble('user', trimmed);
    if (shown) {
      /* L'image reste dans la bulle : son adresse n'est pas rendue. */
      photo = null;
      $('photo-row').hidden = true;
      var image = document.createElement('img');
      image.className = 'shown';
      image.alt = 'Photo montrée à Jarvis';
      image.src = shown.url;
      asked.insertBefore(image, asked.firstChild);
    }
    var mine = typeof AbortController === 'function' ? new AbortController() : null;
    controller = mine;
    streamTurnId = '';
    setBusy(true);
    startWatchdog(mine);
    var ask = function () {
      var body = { text: trimmed, conversationId: conversationId, source: source || 'text' };
      if (shown) body.photo = shown.data;
      return api('/api/chat', body, mine ? mine.signal : undefined);
    };
    /* « Nouvelle » vient d'être touché : la page blanche est prise pour tous avant d'envoyer la phrase. */
    (renewal ? renewal.then(ask) : ask())
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        if (!response.ok) {
          keepScreen = true;
          return response.json().then(
            function (data) {
              bubble('error', data.error || 'Jarvis n’a pas pu répondre.');
            },
            function () {
              bubble('error', 'Jarvis n’a pas pu répondre (' + response.status + ').');
            },
          );
        }
        if ($('status').classList.contains('bad')) setStatus('Relié à Jarvis', false);
        streamTurnId = (response.headers && response.headers.get('X-Jarvis-Turn')) || '';
        return readStream(response);
      })
      .catch(function (error) {
        if (error && error.name === 'AbortError') return;
        /* Le flux est tombé (téléphone verrouillé, réseau) : le PC continue ; la page va chercher la suite. */
        if (controller === mine) followTurn(mine);
      })
      .then(function () {
        if (controller === mine) {
          controller = null;
          stopWatchdog();
          setBusy(false);
          if (historyHidden && !keepScreen) return loadConversation(true);
        }
      })
      .catch(function () {
        /* Relecture ratée : la page se remettra à jour au retour dessus. */
      });
  }

  function stop() {
    if (controller) controller.abort();
    controller = null;
    stopWatchdog();
    if (following) endFollow();
    clearWaiting();
    setBusy(false);
    api('/api/cancel', {})
      .then(function () {
        reloadWhenStopped(10);
      })
      .catch(function () {
        /* rien */
      });
  }

  /* Après « Arrêter » : la phrase arrêtée n'est dans la discussion qu'une fois le tour fini sur le PC. */
  function reloadWhenStopped(tries) {
    function wanted() {
      return historyHidden && !keepScreen && !busy && !following;
    }
    if (!wanted() || tries <= 0) return;
    setTimeout(function () {
      if (!wanted()) return;
      api('/api/turn')
        .then(function (response) {
          return response.ok ? response.json() : null;
        })
        .then(function (data) {
          if (!data || !wanted()) return;
          if (data.turn && data.turn.active) return reloadWhenStopped(tries - 1);
          return loadConversation(true);
        })
        .catch(function () {
          /* PC injoignable : la page se remettra à jour au retour dessus. */
        });
    }, 1000);
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  }

  function newConversation() {
    if (busy) stop();
    screenChange += 1;
    talkChange += 1;
    loadPending = 0;
    historyHidden = false;
    conversationId = null;
    save(CONVERSATION_KEY, null);
    list.textContent = '';
    waitingBubble = null;
    pendingBubble = null;
    shownMark = '';
    emptyHint();
    /* Pendant la connexion, on ne sait pas encore si la discussion est commune : le PC le sait. */
    if (discussionKnown && !sharedDiscussion) return;
    var mine = api('/api/discussion', {})
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (data) {
        if (data && data.shared) seenChange = changeOf(data);
      })
      .catch(function () {
        /* PC injoignable : la phrase suivante le dira */
      })
      .then(function () {
        if (renewal === mine) renewal = null;
      });
    renewal = mine;
  }

  /* ---------- Discussion commune (25 décembre 2026) ---------- */
  /* Le PC, le téléphone et les enceintes suivent la même discussion : la page demande de temps en temps
     s'il y a du neuf, et se remet à jour si un autre appareil a parlé. Rien n'est lu à voix haute ici.
     Réglage coupé sur le PC : la page garde sa discussion, comme avant. */

  function changeOf(data) {
    return data.id + ':' + data.changedAt;
  }

  function askDiscussion() {
    return api('/api/discussion')
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (data) {
        discussionKnown = true;
        sharedDiscussion = !!(data && data.shared);
        showRetained((data && data.retained) || []);
        if (sharedDiscussion && !syncTimer) syncTimer = setInterval(syncDiscussion, SYNC_MS);
        return sharedDiscussion ? data : null;
      })
      .catch(function () {
        return null;
      });
  }

  /* À l'ouverture : la discussion en cours, même commencée ailleurs. */
  function joinDiscussion() {
    var seen = talkChange;
    return askDiscussion().then(function (data) {
      if (!data || !data.id || seen !== talkChange) return;
      seenChange = changeOf(data);
      conversationId = data.id;
      save(CONVERSATION_KEY, conversationId);
    });
  }

  function idle() {
    return token && !busy && !following && !renewal && document.visibilityState !== 'hidden' && !$('view-chat').hidden;
  }

  function syncDiscussion() {
    if (!sharedDiscussion || !idle()) return Promise.resolve();
    var seen = screenChange;
    return askDiscussion().then(function (data) {
      if (!data || !data.id || !idle() || changeOf(data) === seenChange) return;
      var change = changeOf(data);
      return api('/api/conversation?id=' + encodeURIComponent(data.id))
        .then(function (response) {
          if (response.status === 404) return { messages: [], mark: '' };
          return response.ok ? response.json() : null;
        })
        .then(function (talk) {
          if (!talk || !idle() || seen !== screenChange) return;
          seenChange = change;
          if (talk.mark === shownMark && conversationId === data.id) return;
          conversationId = data.id;
          save(CONVERSATION_KEY, conversationId);
          screenChange += 1;
          loadPending = 0;
          historyHidden = false;
          list.textContent = '';
          waitingBubble = null;
          pendingBubble = null;
          showConversation(talk);
        });
    }).catch(function () {
      /* PC injoignable un instant : au prochain passage */
    });
  }

  function showConversation(data) {
    (data.messages || []).forEach(function (message) {
      var line = bubble(message.role === 'user' ? 'user' : 'assistant', (message.photo ? '📷 ' : '') + message.content);
      /* Dite sur un autre appareil : « PC », « Siri », « Salon ». */
      if (message.from) {
        var from = document.createElement('span');
        from.className = 'from';
        from.textContent = message.from;
        line.insertBefore(from, line.firstChild);
      }
      if (message.plan) showPlan(message.plan);
      /* Les fichiers encore offerts à ce téléphone reviennent sous la réponse. */
      if (message.files && message.files.length) filesCard(message.files);
    });
    shownMark = data.mark || '';
    emptyHint();
  }

  /* ---------- Maison ou dehors, et la question d'une nouvelle ---------- */
  /* Dehors, Jarvis se tait sur les enceintes et prévient par une notification. Un « oui » donné dans la
     notification arrive ici : la page le dit à Jarvis comme si on l'avait écrit, et sa carte s'affiche. */

  var mode = null;

  function renderMode() {
    var button = $('mode');
    button.hidden = !mode;
    $('question-banner').hidden = !(mode && mode.question);
    if (!mode) return;
    button.textContent = mode.away ? '🚶' : '🏠';
    button.setAttribute('aria-label', mode.away ? 'Mode dehors : toucher quand tu es rentré' : 'Mode maison : toucher quand tu sors');
    $('question-text').textContent = mode.question ? mode.question.text : '';
  }

  function askMode(body) {
    return api('/api/mode', body).then(function (response) {
      return response.ok ? response.json() : null;
    });
  }

  function loadMode() {
    return askMode()
      .then(function (data) {
        mode = data && data.on ? data : null;
        renderMode();
        if (!mode || !mode.question || !mode.question.ready || busy || following) return;
        /* Une seule page prend ce « oui », une seule fois. */
        return askMode({ take: true }).then(function (taken) {
          if (taken && taken.ok) answerQuestion('Oui');
        });
      })
      .catch(function () {
        /* PC injoignable : le bouton garde son dernier état */
      });
  }

  function answerQuestion(reply) {
    if (busy) {
      setStatus('Jarvis répond encore : réessaie à la fin.', true);
      return;
    }
    if (mode) mode.question = null;
    renderMode();
    show('chat');
    send(reply, 'text');
  }

  /* Un bouton touché : la question a pu tomber entre-temps, « Oui » tout seul répondrait à autre chose. */
  function tapQuestion(reply) {
    if (busy) {
      setStatus('Jarvis répond encore : réessaie à la fin.', true);
      return;
    }
    askMode({ claim: true })
      .then(function (data) {
        if (data && data.ok) return answerQuestion(reply);
        if (mode) mode.question = null;
        renderMode();
        bubble('note', 'Cette question n’attend plus de réponse.').className = 'msg note waiting';
      })
      .catch(function () {
        bubble('error', 'PC injoignable : ta réponse n’est pas partie.');
      });
  }

  function switchMode() {
    if (!mode) return;
    askMode({ away: !mode.away })
      .then(function (data) {
        if (!data) throw new Error('mode');
        mode = data;
        renderMode();
        clearHint();
        bubble('note', data.text).className = 'msg note waiting';
        offerAlerts();
      })
      .catch(function () {
        bubble('error', 'PC injoignable : le mode n’a pas changé.');
      });
  }

  /* Dehors sur un téléphone qui ne reçoit pas encore : le chemin le plus court vers le bouton. */
  function offerAlerts() {
    if (!mode || !mode.away || !pushOffered || (pushLocal && pushServer)) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'ghost';
    button.textContent = '🔔 Activer les notifications sur ce téléphone';
    button.addEventListener('click', function () {
      openDevice('chat');
    });
    list.appendChild(button);
    scrollDown();
  }

  /* ---------- Attente et reprise (22 décembre 2026) ---------- */
  /* Tant que Jarvis travaille, le PC envoie des nouvelles (« Je charge Qwen 4… ») et au moins une
     ligne toutes les 10 secondes. Si plus rien n'arrive, si le flux tombe ou si la page est
     rechargée, la page demande au PC où en est la demande (/api/turn) et affiche la suite. */

  function showWaiting(text, late) {
    if (waitingBubble) waitingBubble.remove();
    waitingBubble = bubble('note', text);
    waitingBubble.className = late ? 'msg note waiting late' : 'msg note waiting';
  }

  function clearWaiting() {
    if (waitingBubble) waitingBubble.remove();
    waitingBubble = null;
  }

  function stopWatchdog() {
    if (watchdog) clearTimeout(watchdog);
    watchdog = null;
  }

  /* Plus rien reçu depuis 35 s alors qu'une ligne arrive au moins toutes les 10 s : le flux est mort. */
  function startWatchdog(mine) {
    stopWatchdog();
    lastDataAt = Date.now();
    function check() {
      watchdog = null;
      if (controller !== mine || following) return;
      if (Date.now() - lastDataAt > STALL_MS) {
        followTurn(mine);
        return;
      }
      watchdog = setTimeout(check, 5000);
    }
    watchdog = setTimeout(check, 5000);
  }

  function endFollow() {
    following = false;
    if (followTimer) clearTimeout(followTimer);
    followTimer = null;
    clearWaiting();
    pendingBubble = null;
    setBusy(false);
  }

  /* Le flux de la réponse est perdu : on le ferme (sans arrêter le tour sur le PC) et on suit par /api/turn. */
  function followTurn(mine) {
    if (following) return;
    following = true;
    stopWatchdog();
    if (mine && controller === mine) {
      controller = null;
      mine.abort();
    }
    pendingBubble = current;
    current = null;
    setBusy(true);
    showWaiting('Connexion coupée : je récupère la réponse sur le PC…', false);
    pollTurn(0);
  }

  function adoptConversation(turn) {
    if (turn && turn.conversationId) {
      conversationId = turn.conversationId;
      save(CONVERSATION_KEY, conversationId);
    }
  }

  function showPending(turn) {
    if (turn.reply && turn.reply.trim()) {
      if (!pendingBubble) pendingBubble = bubble('assistant', '');
      fillAssistant(pendingBubble, turn.reply);
    }
    showWaiting(turn.news || 'Jarvis travaille toujours sur ta demande…', turn.elapsedMs >= 180000);
  }

  /* Le tour est fini sur le PC : la discussion enregistrée est relue, l'erreur éventuelle montrée. */
  function finishFollow(turn) {
    endFollow();
    adoptConversation(turn);
    return loadConversation().then(function () {
      if (!turn) return;
      save(TURN_SEEN_KEY, turn.id);
      if (turn.error) bubble('error', turn.error);
    });
  }

  function pollTurn(failures) {
    followTimer = null;
    if (!following) return;
    api('/api/turn')
      .then(function (response) {
        if (response.status === 401) {
          endFollow();
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return null;
        }
        if (!response.ok) throw new Error('turn');
        return response.json();
      })
      .then(function (data) {
        if (!data || !following) return;
        if ($('status').classList.contains('bad')) setStatus('Relié à Jarvis', false);
        var turn = data.turn;
        if (turn && turn.active) {
          adoptConversation(turn);
          showPending(turn);
          followTimer = setTimeout(function () {
            pollTurn(0);
          }, POLL_MS);
          return;
        }
        return finishFollow(turn);
      })
      .catch(function () {
        if (!following) return;
        setStatus('PC injoignable', true);
        showWaiting('PC injoignable pour le moment : je réessaie. La réponse sera gardée dans la discussion.', true);
        followTimer = setTimeout(function () {
          pollTurn(failures + 1);
        }, Math.min(15000, POLL_MS * (failures + 1)));
      });
  }

  /* À l'ouverture ou au retour sur la page : une demande est-elle encore en cours sur le PC, ou
     s'est-elle finie par une erreur que la page n'a pas vue ? */
  function checkTurn() {
    if (busy || following) return Promise.resolve();
    return api('/api/turn')
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (data) {
        var turn = data && data.turn;
        if (!turn || busy || following) return;
        if (turn.active) {
          var known = !turn.conversationId || turn.conversationId === conversationId;
          adoptConversation(turn);
          return (known && !loadPending ? Promise.resolve() : loadConversation()).then(function () {
            if (busy || following) return;
            screenChange += 1;
            clearHint();
            /* La demande en cours n'est pas encore dans la discussion enregistrée. */
            bubble('user', turn.text);
            following = true;
            setBusy(true);
            showPending(turn);
            followTimer = setTimeout(function () {
              pollTurn(0);
            }, POLL_MS);
          });
        }
        if (load(TURN_SEEN_KEY) === turn.id) return;
        save(TURN_SEEN_KEY, turn.id);
        if (!conversationId && turn.conversationId) {
          adoptConversation(turn);
          return loadConversation().then(function () {
            if (turn.error) bubble('error', turn.error);
          });
        }
        if (turn.error && (!turn.conversationId || turn.conversationId === conversationId)) bubble('error', turn.error);
      })
      .catch(function () {
        /* PC injoignable : rien à reprendre pour le moment */
      });
  }

  /* keep : ce qui est à l'écran y reste jusqu'à l'arrivée de la discussion. */
  function loadConversation(keep) {
    screenChange += 1;
    var mine = screenChange;
    loadPending = 0;
    historyHidden = false;
    if (!keep) list.textContent = '';
    waitingBubble = null;
    pendingBubble = null;
    current = null;
    filesBox = null;
    if (!conversationId) {
      emptyHint();
      return Promise.resolve();
    }
    loadPending = mine;
    return api('/api/conversation?id=' + encodeURIComponent(conversationId)).then(function (response) {
      if (response.status === 401) {
        forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
        return;
      }
      if (mine !== screenChange) return;
      if (!response.ok && keep) return;
      if (!response.ok) {
        conversationId = null;
        save(CONVERSATION_KEY, null);
        emptyHint();
        return;
      }
      return response.json().then(function (data) {
        if (mine !== screenChange) return;
        if (keep) list.textContent = '';
        showConversation(data);
      });
    }).then(settled, function (error) {
      settled();
      throw error;
    });
    function settled() {
      if (loadPending === mine) loadPending = 0;
    }
  }

  function start() {
    var before = talkChange;
    setStatus('Connexion…', false);
    return api('/api/me')
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        return response.json().then(function (data) {
          piperVoice = data.voice === 'piper';
          $('photo').hidden = !data.yeux;
          setStatus('Relié à Jarvis ' + (data.version || ''), false);
          offerSettings();
          offerDaily();
          offerDevice();
          return joinDiscussion()
            .then(function () {
              /* Une demande est déjà partie : la discussion se relit quand elle est finie, et une erreur reste. */
              var spoke = before !== talkChange;
              if (!busy && !following && !(spoke && keepScreen)) return loadConversation(spoke);
              historyHidden = true;
            })
            .then(checkTurn)
            .then(function () {
              if (startView === 'rappels') {
                startView = '';
                openReminders();
              }
              if (startView === 'siri') {
                startView = '';
                loadSiri().then(openSiriTalk);
              }
              var wanted = startView === 'fichiers';
              if (wanted) startView = '';
              return loadSentFiles(wanted);
            })
            .then(loadMode);
        });
      })
      .catch(function () {
        setStatus('PC injoignable', true);
        emptyHint();
      });
  }

  /* ---------- Réglages ---------- */
  /* Le PC n'envoie que les réglages permis au téléphone ; tout texte est posé par textContent. */

  var settingsList = $('settings-list');
  var SETTINGS_READY = 'Chaque changement est enregistré tout de suite.';
  var NOT_SAVED = 'PC injoignable : le réglage n’a pas été enregistré.';

  function settingsStatus(text, bad) {
    var status = $('settings-status');
    status.textContent = text;
    status.className = bad ? 'status bad' : 'status';
  }

  function settingState(path, text, bad) {
    var rows = settingsList.querySelectorAll('.setting');
    for (var index = 0; index < rows.length; index += 1) {
      if (rows[index].getAttribute('data-path') !== path) continue;
      var state = rows[index].querySelector('.setting-state');
      state.textContent = text;
      state.className = bad ? 'setting-state bad' : 'setting-state';
    }
  }

  function shownNumber(value) {
    return String(value).replace('.', ',');
  }

  function changeSetting(path, value, control, restore) {
    control.disabled = true;
    settingsStatus('Enregistrement…', false);
    api('/api/settings', { path: path, value: value })
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        return response
          .json()
          .then(
            function (data) {
              return data || {};
            },
            function () {
              return {};
            },
          )
          .then(function (data) {
            if (response.ok && data.view) {
              renderSettings(data.view);
              if (path === 'yeux.enabled') $('photo').hidden = value !== true;
              if (path === 'initiative.enabled') loadMode();
              settingsStatus('Enregistré.', false);
              settingState(path, 'Enregistré.', false);
              return;
            }
            var message = data.error || 'Le réglage n’a pas été enregistré.';
            control.disabled = false;
            restore();
            return loadSettings().then(function () {
              settingsStatus(message, true);
              settingState(path, message, true);
            });
          });
      })
      .catch(function () {
        control.disabled = false;
        restore();
        settingsStatus(NOT_SAVED, true);
        settingState(path, NOT_SAVED, true);
      });
  }

  function settingControl(field, id, line) {
    var control;
    if (field.kind === 'toggle') {
      control = document.createElement('input');
      control.type = 'checkbox';
      control.checked = field.value === true;
      control.addEventListener('change', function () {
        changeSetting(field.path, control.checked, control, function () {
          control.checked = field.value === true;
        });
      });
      line.appendChild(control);
    } else if (field.kind === 'choice') {
      control = document.createElement('select');
      var known = false;
      (field.options || []).forEach(function (option) {
        var item = document.createElement('option');
        item.value = option.value;
        item.textContent = option.label;
        if (option.value === field.value) {
          item.selected = true;
          known = true;
        }
        control.appendChild(item);
      });
      if (!known) {
        var other = document.createElement('option');
        other.value = '';
        other.textContent = 'Autre choix, réglé sur le PC';
        other.disabled = true;
        other.selected = true;
        control.appendChild(other);
      }
      control.addEventListener('change', function () {
        if (!control.value) return;
        changeSetting(field.path, control.value, control, function () {
          control.value = known ? field.value : '';
        });
      });
    } else if (field.kind === 'number') {
      var shown = document.createElement('span');
      shown.className = 'setting-value';
      shown.textContent = shownNumber(field.value);
      line.appendChild(shown);
      control = document.createElement('input');
      control.type = 'range';
      control.min = String(field.min);
      control.max = String(field.max);
      control.step = String(field.step || 1);
      control.value = String(field.value);
      control.addEventListener('input', function () {
        shown.textContent = shownNumber(control.value);
      });
      control.addEventListener('change', function () {
        var wanted = Number(control.value);
        if (!isFinite(wanted) || wanted === field.value) return;
        changeSetting(field.path, wanted, control, function () {
          control.value = String(field.value);
          shown.textContent = shownNumber(field.value);
        });
      });
    } else {
      control = document.createElement('input');
      control.type = 'text';
      control.value = typeof field.value === 'string' ? field.value : '';
      if (field.maxLength) control.maxLength = field.maxLength;
      control.setAttribute('autocomplete', 'off');
      control.setAttribute('autocapitalize', 'off');
      control.setAttribute('autocorrect', 'off');
      control.setAttribute('enterkeyhint', 'done');
      control.spellcheck = false;
      control.addEventListener('change', function () {
        changeSetting(field.path, control.value, control, function () {
          control.value = typeof field.value === 'string' ? field.value : '';
        });
      });
    }
    control.id = id;
    return control;
  }

  function settingRow(field, id) {
    var row = document.createElement('div');
    row.className = 'setting';
    row.setAttribute('data-path', field.path);
    var line = document.createElement('div');
    line.className = 'setting-row';
    var label = document.createElement('label');
    label.className = 'setting-label';
    label.htmlFor = id;
    label.textContent = field.label;
    line.appendChild(label);
    row.appendChild(line);
    var control = settingControl(field, id, line);
    if (field.kind !== 'toggle') row.appendChild(control);
    if (field.help) {
      var help = document.createElement('p');
      help.className = 'setting-help';
      help.textContent = field.help;
      row.appendChild(help);
    }
    if (field.note) {
      var note = document.createElement('p');
      note.className = 'setting-note';
      note.textContent = field.note;
      row.appendChild(note);
    }
    var state = document.createElement('p');
    state.className = 'setting-state';
    state.setAttribute('role', 'status');
    row.appendChild(state);
    return row;
  }

  function renderSettings(view) {
    var top = settingsList.scrollTop;
    var count = 0;
    settingsList.textContent = '';
    (view.sections || []).forEach(function (section) {
      var title = document.createElement('h2');
      title.textContent = section.title;
      settingsList.appendChild(title);
      var group = '';
      (section.fields || []).forEach(function (field) {
        if (field.group && field.group !== group) {
          group = field.group;
          var sub = document.createElement('h3');
          sub.textContent = group;
          settingsList.appendChild(sub);
        }
        count += 1;
        settingsList.appendChild(settingRow(field, 'setting-' + count));
      });
    });
    if (view.pcOnly) {
      var foot = document.createElement('p');
      foot.className = 'settings-foot';
      foot.textContent = view.pcOnly;
      settingsList.appendChild(foot);
    }
    settingsList.scrollTop = top;
  }

  function loadSettings() {
    return api('/api/settings')
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return false;
        }
        if (!response.ok) return false;
        return response.json().then(function (view) {
          renderSettings(view);
          return true;
        });
      })
      .catch(function () {
        return false;
      });
  }

  /* Le bouton n'apparaît que si ce Jarvis sait servir les réglages. */
  function offerSettings() {
    if (!$('open-settings').hidden) return;
    api('/api/settings')
      .then(function (response) {
        if (response.ok) $('open-settings').hidden = false;
      })
      .catch(function () {
        /* PC injoignable : le bouton reste caché */
      });
  }

  function openSettings() {
    show('settings');
    /* L'entrée n'apparaît que si ce Jarvis sait servir cette liste. */
    loadMemory();
    loadIdeas();
    settingsStatus('Chargement…', false);
    loadSettings().then(function (ok) {
      if (!token) return;
      settingsStatus(ok ? SETTINGS_READY : 'PC injoignable : réglages non chargés.', !ok);
    });
  }

  /* ---------- Ce que Jarvis a retenu tout seul ---------- */
  /* La même liste et les mêmes gestes que sur le PC ; tout texte est posé par textContent. */

  var memoryBody = $('memory-body');
  var memoryView = null;
  var memoryArmed = '';
  var memoryEditing = '';
  var retainedNow = [];
  var retainedSeen = {};

  function memoryStatus(text, bad) {
    var status = $('memory-status');
    status.textContent = text;
    status.className = bad ? 'status bad' : 'status';
  }

  function memoryAct(action) {
    return api('/api/memoire', action)
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return false;
        }
        return response.json().then(function (data) {
          if (data.view) memoryView = data.view;
          memoryArmed = '';
          var good = response.ok && data.ok !== false;
          if (good) memoryEditing = '';
          renderMemory();
          memoryStatus(data.text || data.error || (good ? 'C’est fait.' : 'Le PC a refusé.'), !good);
          return good;
        });
      })
      .catch(function () {
        memoryStatus('PC injoignable : rien n’a été changé.', true);
        return false;
      });
  }

  function memoryRow(item) {
    var row = make('div', 'setting');
    if (memoryEditing === item.id) {
      var form = make('form', 'daily-form');
      form.autocomplete = 'off';
      var field = make('input');
      field.type = 'text';
      field.value = item.content;
      field.maxLength = 300;
      field.setAttribute('aria-label', 'Texte de la fiche');
      var keep = make('button', '', 'Garder');
      keep.type = 'submit';
      form.appendChild(field);
      form.appendChild(keep);
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (field.value.trim()) memoryAct({ type: 'correct', id: item.id, text: field.value.trim() });
      });
      row.appendChild(form);
    } else {
      row.appendChild(make('p', 'setting-label', item.content + (item.state === 'a-confirmer' ? ' (à confirmer)' : '')));
    }
    var when = new Date(item.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    row.appendChild(
      make(
        'p',
        'setting-help',
        'Le ' + when + (item.author ? ', écrit par Claude, ajouté depuis un fichier' : item.device ? ', ' + item.device : '') + ' : « ' + item.said + ' »' +
          (item.state === 'a-confirmer' ? ' Dit à une enceinte, quelqu’un d’autre a pu parler : Jarvis ne s’en sert pas encore.' : '')
      )
    );
    var actions = make('div', 'device-actions');
    if (item.state !== 'retenu') {
      actions.appendChild(
        makeButton(item.state === 'ancien' ? 'Reprendre' : 'C’est juste', '', function () {
          memoryAct({ type: 'confirm', id: item.id });
        })
      );
    }
    if (item.state !== 'ancien') {
      actions.appendChild(
        makeButton(memoryEditing === item.id ? 'Annuler' : 'Corriger', 'ghost', function () {
          memoryEditing = memoryEditing === item.id ? '' : item.id;
          renderMemory();
        })
      );
    }
    var armed = memoryArmed === item.id;
    actions.appendChild(
      makeButton(armed ? 'Sûr ? Appuie encore' : 'Oublier', 'ghost', function () {
        if (armed) {
          memoryAct({ type: 'forget', id: item.id });
        } else {
          memoryArmed = item.id;
          renderMemory();
        }
      })
    );
    row.appendChild(actions);
    return row;
  }

  function renderMemory() {
    if (!memoryView) return;
    var top = memoryBody.scrollTop;
    memoryBody.textContent = '';
    var items = memoryView.items || [];
    var old = items.filter(function (item) {
      return item.state === 'ancien';
    });
    var current = items.filter(function (item) {
      return item.state !== 'ancien';
    });
    memoryBody.appendChild(
      make(
        'p',
        'setting-help',
        memoryView.on
          ? 'Des faits que tu as dits, jamais des consignes. Jarvis ne retient ni tes mails, ni ton presse-papiers, ni un mot de passe.'
          : 'Coupé : Jarvis ne retient que ce que tu lui demandes. Se rallume dans les réglages du chef d’orchestre.'
      )
    );
    if (memoryView.full) memoryBody.appendChild(make('p', 'setting-help', 'Le carnet est plein : rien de nouveau n’est ajouté. Oublie quelques fiches.'));
    if (!current.length) memoryBody.appendChild(make('p', 'daily-empty', 'Rien pour l’instant.'));
    current.forEach(function (item) {
      memoryBody.appendChild(memoryRow(item));
    });
    if (old.length) {
      memoryBody.appendChild(make('h3', '', 'Anciennes réponses, remplacées'));
      old.forEach(function (item) {
        memoryBody.appendChild(memoryRow(item));
      });
    }
    memoryBody.scrollTop = top;
  }

  function loadMemory() {
    return api('/api/memoire')
      .then(function (response) {
        if (!response.ok) return false;
        return response.json().then(function (view) {
          memoryView = view;
          $('memory-entry').hidden = false;
          renderMemory();
          return true;
        });
      })
      .catch(function () {
        return false;
      });
  }

  function openMemory() {
    memoryArmed = '';
    memoryEditing = '';
    show('memory');
    memoryStatus('Chargement…', false);
    loadMemory().then(function (ok) {
      if (token) memoryStatus(ok ? '' : 'PC injoignable : rien n’a été chargé.', !ok);
    });
  }

  /* ---------- Boîte à idées (carte 09e) ---------- */
  /* Les idées dites à Jarvis, à trier : garder, écarter, donner à l'équipe. Tout texte est posé par textContent. */

  var ideasBody = $('ideas-body');
  var ideasList = null;
  var ideasArmed = '';
  /* Un choix est parti, sa réponse n'est pas revenue : les autres appuis attendent. */
  var ideasBusy = false;

  function ideasStatus(text, bad) {
    var status = $('ideas-status');
    status.textContent = text;
    status.className = bad ? 'status bad' : 'status';
  }

  function ideaChoose(id, choix) {
    if (ideasBusy) return Promise.resolve();
    ideasBusy = true;
    ideasStatus('Envoi…', false);
    return api('/api/idees', { id: id, choix: choix })
      .then(function (response) {
        ideasBusy = false;
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        return response.json().then(function (data) {
          if (data.idees) ideasList = data.idees;
          ideasArmed = '';
          var good = response.ok && data.ok !== false;
          renderIdeas();
          ideasStatus(data.text || data.error || (good ? 'C’est fait.' : 'Le PC a refusé.'), !good);
        });
      })
      .catch(function () {
        ideasBusy = false;
        /* La réponse s'est perdue : le PC a peut-être fait le choix. La liste relue dit ce qu'il en est. */
        ideasArmed = '';
        loadIdeas().then(function (ok) {
          ideasStatus(ok ? 'La réponse du PC s’est perdue : regarde si l’idée est encore dans la liste.' : 'PC injoignable : je ne sais pas si ton choix est passé.', true);
        });
      });
  }

  function ideaRow(idea) {
    var row = make('div', 'setting');
    row.appendChild(make('p', 'setting-label', idea.texte));
    var when = new Date(idea.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    row.appendChild(make('p', 'setting-help', 'Le ' + when + (idea.projet ? ', pour ' + idea.projet : '')));
    /* Ce que le tri du soir propose : montré à côté, le texte dit reste au-dessus, tel quel. */
    if (idea.propose) {
      row.appendChild(
        make('p', 'setting-help', 'Proposé par le tri : « ' + idea.propose.titre + ' »' + (idea.propose.projet ? ', projet ' + idea.propose.projet : '') + '.')
      );
      if (idea.propose.commeTexte) row.appendChild(make('p', 'setting-help', 'Ressemble à : « ' + idea.propose.commeTexte + ' »'));
    }
    var actions = make('div', 'device-actions');
    actions.appendChild(
      makeButton('Garder', '', function () {
        ideaChoose(idea.id, 'garder');
      })
    );
    actions.appendChild(
      makeButton('Écarter', 'ghost', function () {
        ideaChoose(idea.id, 'ecarter');
      })
    );
    var armed = ideasArmed === idea.id;
    actions.appendChild(
      makeButton(armed ? 'Sûr ? Appuie encore' : 'Donner à l’équipe', 'ghost', function () {
        if (armed) {
          ideaChoose(idea.id, 'donner');
        } else {
          ideasArmed = idea.id;
          renderIdeas();
        }
      })
    );
    row.appendChild(actions);
    return row;
  }

  function renderIdeas() {
    if (!ideasList) return;
    var top = ideasBody.scrollTop;
    ideasBody.textContent = '';
    ideasBody.appendChild(
      make('p', 'setting-help', 'Ce que tu as dit à Jarvis en commençant par « idée ». Rien n’est effacé : une idée écartée reste dans le carnet. Une idée donnée à l’équipe est un souhait, pas un accord.')
    );
    if (!ideasList.length) ideasBody.appendChild(make('p', 'daily-empty', 'Rien à trier.'));
    ideasList.forEach(function (idea) {
      ideasBody.appendChild(ideaRow(idea));
    });
    ideasBody.scrollTop = top;
  }

  function loadIdeas() {
    return api('/api/idees')
      .then(function (response) {
        if (response.status === 401 && !$('view-ideas').hidden) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return false;
        }
        if (!response.ok) return false;
        return response.json().then(function (view) {
          ideasList = view.idees || [];
          $('ideas-entry').hidden = false;
          renderIdeas();
          return true;
        });
      })
      .catch(function () {
        return false;
      });
  }

  function openIdeas() {
    ideasArmed = '';
    show('ideas');
    ideasStatus('Chargement…', false);
    loadIdeas().then(function (ok) {
      if (token) ideasStatus(ok ? '' : 'PC injoignable : rien n’a été chargé.', !ok);
    });
  }

  /* Le petit signe : quelque chose vient d'être retenu, et « Oublie ça » juste à côté. */
  function showRetained(facts) {
    retainedNow = facts.filter(function (fact) {
      return !retainedSeen[fact.id];
    });
    $('retained-banner').hidden = !retainedNow.length;
    if (!retainedNow.length) return;
    $('retained-text').textContent =
      'Retenu : ' +
      retainedNow
        .map(function (fact) {
          return fact.content;
        })
        .join(' ; ');
  }

  function forgetRetained() {
    var facts = retainedNow;
    Promise.all(
      facts.map(function (fact) {
        return memoryAct({ type: 'forget', id: fact.id }).then(function (ok) {
          if (ok) retainedSeen[fact.id] = true;
          return ok;
        });
      })
    ).then(function (results) {
      var ok = results.every(Boolean);
      if (ok) showRetained([]);
      else $('retained-text').textContent = 'PC injoignable : rien n’a été oublié. Réessaie.';
    });
  }

  /* ---------- Listes, rappels, notes ---------- */
  /* Les mêmes données et les mêmes actions que sur le PC ; tout texte est posé par textContent. */

  var dailyBody = $('daily-body');
  var dailyTab = 'listes';
  var dailyView = null;
  var dailyList = '';
  var dailyNote = '';
  var dailyNoteText = null;
  var dailyNoteLoading = '';
  var dailyArmed = '';
  var dailyPast = false;
  var dailyTimer = null;

  function dailyStatus(text, bad) {
    var status = $('daily-status');
    status.textContent = text;
    status.className = bad ? 'status bad' : 'status';
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function makeButton(label, className, onClick) {
    var button = make('button', className, label);
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  }

  function firstLine(text) {
    return String(text || '').split('\n')[0];
  }

  function dailyAct(action) {
    dailyStatus('Enregistrement…', false);
    return api('/api/quotidien', action)
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return false;
        }
        return response.json().then(function (data) {
          if (data.view) {
            data.view.receivedAt = Date.now();
            dailyView = data.view;
          }
          if (action.type === 'note-write' || action.type === 'note-delete') dailyNoteText = null;
          renderDaily();
          var good = response.ok && data.ok !== false;
          dailyStatus(firstLine(data.text || data.error || (good ? 'C’est fait.' : 'Le PC a refusé.')), !good);
          return good;
        });
      })
      .catch(function () {
        dailyStatus('PC injoignable : rien n’a été changé.', true);
        return false;
      });
  }

  function dailyForm(placeholder, label, maxLength, onSubmit) {
    var form = make('form', 'daily-form');
    form.autocomplete = 'off';
    var field = make('input');
    field.type = 'text';
    field.placeholder = placeholder;
    field.maxLength = maxLength;
    field.setAttribute('aria-label', placeholder);
    var button = make('button', '', label);
    button.type = 'submit';
    form.appendChild(field);
    form.appendChild(button);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var value = field.value.trim();
      if (!value) return;
      field.value = '';
      /* false : la demande n'est pas partie, le texte reste dans le champ. */
      if (onSubmit(value) === false) field.value = value;
    });
    return form;
  }

  /* Bouton à deux temps : le premier appui demande « Sûr ? », le second agit. */
  function armedButton(key, label, sure, onConfirm) {
    var armed = dailyArmed === key;
    return makeButton(armed ? sure : label, 'ghost', function () {
      if (dailyArmed === key) {
        dailyArmed = '';
        onConfirm();
      } else {
        dailyArmed = key;
        renderDaily();
      }
    });
  }

  function countdown(ms) {
    if (ms <= 0) return 'maintenant';
    var total = Math.ceil(ms / 1000);
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    if (hours >= 24) return 'dans ' + Math.floor(hours / 24) + ' j ' + (hours % 24) + ' h';
    if (hours > 0) return 'dans ' + hours + ' h ' + (minutes < 10 ? '0' : '') + minutes;
    if (minutes > 0) return 'dans ' + minutes + ' min ' + (seconds < 10 ? '0' : '') + seconds + ' s';
    return 'dans ' + seconds + ' s';
  }

  function renderLists(view) {
    var lists = view.lists || [];
    var current = null;
    lists.forEach(function (list) {
      if (list.id === dailyList) current = list;
    });
    if (!current) current = lists[0];
    if (!current) {
      dailyBody.appendChild(make('p', 'daily-empty', 'Aucune liste.'));
      return;
    }
    dailyList = current.id;
    var chips = make('div', 'daily-chips');
    lists.forEach(function (list) {
      chips.appendChild(
        makeButton(list.name + ' · ' + list.open.length, list.id === current.id ? 'ghost on' : 'ghost', function () {
          dailyList = list.id;
          dailyArmed = '';
          renderDaily();
        })
      );
    });
    dailyBody.appendChild(chips);
    dailyBody.appendChild(
      dailyForm('Ajouter à « ' + current.name + ' »…', 'Ajouter', 200, function (value) {
        dailyAct({ type: 'task-add', texts: [value], list: current.name });
      })
    );
    if (!current.open.length) dailyBody.appendChild(make('p', 'daily-empty', 'Rien à faire sur cette liste.'));
    current.open.forEach(function (item) {
      var row = make('div', 'daily-row');
      var check = makeButton('', 'check', function () {
        dailyAct({ type: 'task-check', query: item.text, list: current.name });
      });
      check.setAttribute('aria-label', 'Cocher : ' + item.text);
      row.appendChild(check);
      row.appendChild(make('span', 'daily-text', item.text));
      var remove = makeButton('Retirer', 'ghost', function () {
        dailyAct({ type: 'task-delete', query: item.text, list: current.name });
      });
      row.appendChild(remove);
      dailyBody.appendChild(row);
    });
    if (current.past.length) {
      var actions = make('div', 'daily-actions');
      actions.appendChild(
        makeButton((dailyPast ? 'Cacher' : 'Voir') + ' ce qui est coché ou retiré (' + current.past.length + ')', 'ghost', function () {
          dailyPast = !dailyPast;
          renderDaily();
        })
      );
      dailyBody.appendChild(actions);
      if (dailyPast) {
        current.past.forEach(function (item) {
          var row = make('div', 'daily-row past');
          row.appendChild(make('span', 'daily-text', item.text));
          row.appendChild(
            makeButton('Reprendre', 'ghost', function () {
              dailyAct({ type: 'task-uncheck', query: item.text, list: current.name });
            })
          );
          dailyBody.appendChild(row);
        });
      }
    }
    dailyBody.appendChild(make('h3', '', 'Autre liste'));
    dailyBody.appendChild(
      dailyForm('Nom d’une nouvelle liste…', 'Créer', 40, function (value) {
        dailyAct({ type: 'list-create', name: value });
      })
    );
    var foot = make('div', 'daily-actions');
    foot.appendChild(
      armedButton('list:' + current.id, current.main ? 'Vider cette liste' : 'Supprimer cette liste', 'Sûr ? Appuie encore', function () {
        dailyAct({ type: 'list-delete', name: current.name, clear: !!current.main, confirmed: true });
      })
    );
    dailyBody.appendChild(foot);
  }

  function renderReminders(view) {
    var skew = Date.now() - (view.receivedAt || Date.now());
    var now = (view.now || Date.now()) + skew;
    var live = [];
    var past = [];
    (view.reminders || []).forEach(function (reminder) {
      (reminder.state === 'attente' || reminder.state === 'sonne' ? live : past).push(reminder);
    });
    var whenField = null;
    var form = dailyForm('Me rappeler de…', 'Créer', 200, function (value) {
      var when = whenField.value.trim();
      if (!when) {
        dailyStatus('Dis quand : « demain à 8 h », « dans 1 heure »…', true);
        return false;
      }
      whenField.value = '';
      dailyAct({ type: 'reminder-create', kind: 'rappel', when: when, text: value });
    });
    whenField = make('input');
    whenField.type = 'text';
    whenField.placeholder = 'Quand ? demain à 8 h…';
    whenField.maxLength = 60;
    whenField.setAttribute('aria-label', 'Quand');
    form.insertBefore(whenField, form.lastChild);
    dailyBody.appendChild(form);
    var timers = make('div', 'daily-chips');
    [5, 10, 15, 30, 60].forEach(function (minutes) {
      timers.appendChild(
        makeButton('Minuteur ' + (minutes === 60 ? '1 h' : minutes + ' min'), 'ghost', function () {
          dailyAct({ type: 'reminder-create', kind: 'minuteur', durationMs: minutes * 60000 });
        })
      );
    });
    dailyBody.appendChild(timers);
    if (!live.length) dailyBody.appendChild(make('p', 'daily-empty', 'Aucun rappel, minuteur ni réveil en attente.'));
    live.forEach(function (reminder) {
      var ringing = reminder.state === 'sonne';
      var row = make('div', ringing ? 'daily-row ringing' : 'daily-row');
      var text = make('span', 'daily-text', reminder.label);
      text.appendChild(
        make('span', 'daily-sub', ringing ? (reminder.missed ? 'Manqué pendant que le PC était éteint ou en veille' : 'A sonné, sans réponse') : countdown(reminder.dueAt - now))
      );
      row.appendChild(text);
      if (ringing) {
        row.appendChild(
          makeButton('C’est bon', '', function () {
            dailyAct({ type: 'reminder-ack', id: reminder.id });
          })
        );
      }
      dailyBody.appendChild(row);
      var actions = make('div', 'daily-actions');
      [['+ 10 min', 600000], ['+ 1 h', 3600000], ['+ 1 jour', 86400000]].forEach(function (choice) {
        actions.appendChild(
          makeButton(choice[0], 'ghost', function () {
            dailyAct({ type: 'reminder-postpone', id: reminder.id, byMs: choice[1] });
          })
        );
      });
      if (!ringing) {
        actions.appendChild(
          makeButton('Annuler', 'ghost', function () {
            dailyAct({ type: 'reminder-cancel', id: reminder.id });
          })
        );
      }
      dailyBody.appendChild(actions);
    });
    if (past.length) {
      dailyBody.appendChild(make('h3', '', 'Derniers passés'));
      past.forEach(function (reminder) {
        var row = make('div', 'daily-row past');
        var text = make('span', 'daily-text', reminder.label);
        text.appendChild(make('span', 'daily-sub', reminder.state === 'annule' ? 'annulé' : reminder.missed ? 'manqué' : 'fait'));
        row.appendChild(text);
        dailyBody.appendChild(row);
      });
    }
    dailyBody.appendChild(
      make('p', 'settings-foot', 'Un rappel sonne sur le PC et les enceintes, pas encore sur ce téléphone. Le PC doit être allumé et pas en veille.')
    );
  }

  function loadNote(name) {
    dailyNote = name;
    dailyNoteText = null;
    dailyNoteLoading = name;
    return api('/api/quotidien/note?name=' + encodeURIComponent(name))
      .then(function (response) {
        return response.json().then(function (data) {
          if (dailyNoteLoading === name) dailyNoteLoading = '';
          if (dailyNote !== name) return;
          dailyNoteText = response.ok ? (data.cut ? '[…]\n' : '') + String(data.content || '') : 'Note introuvable.';
          renderDaily();
        });
      })
      .catch(function () {
        if (dailyNoteLoading === name) dailyNoteLoading = '';
        if (dailyNote !== name) return;
        dailyNoteText = 'PC injoignable : note non chargée.';
        renderDaily();
      });
  }

  function renderNotes(view) {
    var notes = view.notes || [];
    var current = null;
    notes.forEach(function (note) {
      if (note.name === dailyNote) current = note;
    });
    if (!current) current = notes[0];
    if (notes.length) {
      var chips = make('div', 'daily-chips');
      notes.forEach(function (note) {
        chips.appendChild(
          makeButton(note.name, current && note.name === current.name ? 'ghost on' : 'ghost', function () {
            dailyArmed = '';
            loadNote(note.name);
            renderDaily();
          })
        );
      });
      dailyBody.appendChild(chips);
    }
    dailyBody.appendChild(
      dailyForm(current ? 'Ajouter à « ' + current.name + ' »…' : 'Écrire une note…', 'Noter', 1000, function (value) {
        var action = { type: 'note-write', text: value };
        if (current) action.note = current.name;
        dailyAct(action);
      })
    );
    if (!current) {
      dailyBody.appendChild(make('p', 'daily-empty', 'Aucune note pour l’instant. Dis à Jarvis : « note que… ».'));
    } else {
      if (current.name !== dailyNote || dailyNoteText === null) {
        dailyBody.appendChild(make('p', 'daily-empty', 'Chargement de la note…'));
        if (dailyNoteLoading !== current.name) loadNote(current.name);
      } else {
        dailyBody.appendChild(make('pre', 'daily-note', dailyNoteText.trim() || 'Cette note est vide.'));
        var foot = make('div', 'daily-actions');
        foot.appendChild(
          armedButton('note:' + current.name, 'Mettre à la corbeille des notes', 'Sûr ? Appuie encore', function () {
            dailyAct({ type: 'note-delete', note: current.name });
          })
        );
        dailyBody.appendChild(foot);
      }
    }
    dailyBody.appendChild(make('h3', '', 'Autre note'));
    var nameField = null;
    var other = dailyForm('Texte de la nouvelle note…', 'Créer', 1000, function (value) {
      var name = nameField.value.trim();
      if (!name) {
        dailyStatus('Donne un nom à la nouvelle note.', true);
        return false;
      }
      nameField.value = '';
      dailyNote = name;
      dailyAct({ type: 'note-write', text: value, note: name });
    });
    nameField = make('input');
    nameField.type = 'text';
    nameField.placeholder = 'Nom…';
    nameField.maxLength = 60;
    nameField.setAttribute('aria-label', 'Nom de la nouvelle note');
    other.insertBefore(nameField, other.firstChild);
    dailyBody.appendChild(other);
    dailyBody.appendChild(make('p', 'settings-foot', 'Tes notes sont des fichiers texte sur le PC, dans le dossier « Notes de Jarvis ».'));
  }

  /* Un champ rempli : l'écran n'est pas redessiné sous les doigts par l'horloge. */
  function dailyTyping() {
    var fields = dailyBody.querySelectorAll('input');
    for (var i = 0; i < fields.length; i += 1) if (fields[i].value) return true;
    return false;
  }

  function refreshDaily() {
    if (!dailyTyping()) renderDaily();
  }

  function renderDaily() {
    if (!dailyView) return;
    var top = dailyBody.scrollTop;
    dailyBody.textContent = '';
    ['listes', 'rappels', 'notes'].forEach(function (tab) {
      $('daily-tab-' + tab).className = tab === dailyTab ? 'ghost on' : 'ghost';
    });
    if (dailyTab === 'listes') renderLists(dailyView);
    else if (dailyTab === 'rappels') renderReminders(dailyView);
    else renderNotes(dailyView);
    dailyBody.scrollTop = top;
  }

  function loadDaily() {
    return api('/api/quotidien')
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return false;
        }
        if (!response.ok) return false;
        return response.json().then(function (view) {
          view.receivedAt = Date.now();
          dailyView = view;
          refreshDaily();
          return true;
        });
      })
      .catch(function () {
        return false;
      });
  }

  /* Le bouton n'apparaît que si ce Jarvis sait servir les listes, les rappels et les notes. */
  function offerDaily() {
    if (!$('open-daily').hidden) return;
    api('/api/quotidien')
      .then(function (response) {
        if (response.ok) $('open-daily').hidden = false;
      })
      .catch(function () {
        /* PC injoignable : le bouton reste caché */
      });
  }

  function stopDailyTimer() {
    if (dailyTimer) clearInterval(dailyTimer);
    dailyTimer = null;
  }

  function openDaily() {
    show('daily');
    dailyArmed = '';
    dailyStatus('Chargement…', false);
    loadDaily().then(function (ok) {
      if (!token) return;
      dailyStatus(ok ? '' : 'PC injoignable : rien n’a été chargé.', !ok);
    });
    stopDailyTimer();
    /* Comptes à rebours à l'écran, et relecture sur le PC toutes les 20 s (un rappel a pu sonner). */
    var ticks = 0;
    dailyTimer = setInterval(function () {
      if ($('view-daily').hidden) {
        stopDailyTimer();
        return;
      }
      ticks += 1;
      if (ticks % 20 === 0) loadDaily();
      else if (dailyTab === 'rappels') refreshDaily();
    }, 1000);
  }

  function setDailyTab(tab) {
    dailyTab = tab;
    dailyArmed = '';
    renderDaily();
  }

  /* Ouvre l'onglet « Rappels » (toucher d'une notification). */
  function openReminders() {
    dailyTab = 'rappels';
    openDaily();
  }

  /* ---------- Ce téléphone : notifications ---------- */
  /* La permission n'est demandée que sur un appui : un refus ne se rattrape que dans les réglages du téléphone. */

  var nav = window.navigator || {};
  var isApple = /iPhone|iPad|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  var deviceBack = 'chat';
  var pushOffered = false;
  var pushKey = '';
  var pushServer = false;
  var pushLocal = null;
  var OTHER_WAY =
    'En attendant, tes rappels se voient ici, bouton ☑ puis onglet « Rappels ». Il y a aussi l’appli ntfy, si le chef d’orchestre est allumé : son adresse se règle sur le PC, dans Réglages → Parler → Initiative.';

  function deviceStatus(text, bad) {
    var status = $('device-status');
    status.textContent = text;
    status.className = bad ? 'status bad' : 'status';
  }

  function pushSupported() {
    return 'serviceWorker' in nav && 'PushManager' in window && 'Notification' in window;
  }

  function keyBytes(text) {
    var base = String(text).replace(/-/g, '+').replace(/_/g, '/');
    while (base.length % 4) base += '=';
    var raw = window.atob(base);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }

  function keyText(buffer) {
    var bytes = new Uint8Array(buffer);
    var raw = '';
    for (var i = 0; i < bytes.length; i += 1) raw += String.fromCharCode(bytes[i]);
    return window.btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function renderPush() {
    var state = $('push-state');
    var help = $('push-help');
    $('push-section').hidden = !pushOffered;
    $('push-enable').hidden = true;
    $('push-test').hidden = true;
    $('push-disable').hidden = true;
    if (!pushSupported()) {
      state.textContent = 'Pas de notification possible ici pour l’instant.';
      help.textContent =
        (isApple && !standalone
          ? 'Sur iPhone, Jarvis ne peut envoyer des notifications que s’il est sur l’écran d’accueil (iOS 16.4 ou plus récent) : dans Safari, touche Partager, puis « Sur l’écran d’accueil », ouvre Jarvis depuis sa nouvelle icône et reviens ici. '
          : 'Ce téléphone ne sait pas recevoir de notifications d’une page (sur iPhone : iOS 16.4 au moins, et Jarvis ouvert depuis son icône de l’écran d’accueil). ') +
        OTHER_WAY;
      return;
    }
    var permission = window.Notification.permission;
    if (permission === 'denied') {
      state.textContent = 'Les notifications sont refusées pour Jarvis sur ce téléphone.';
      help.textContent =
        'Le téléphone ne reposera pas la question. Pour les autoriser : Réglages du téléphone → Notifications → Jarvis. Si Jarvis n’y est pas, supprime son icône de l’écran d’accueil, remets-la, puis reviens ici. ' +
        OTHER_WAY;
      return;
    }
    if (pushLocal && pushServer && permission === 'granted') {
      state.textContent = 'Notifications activées sur ce téléphone.';
      help.textContent =
        'Quand un rappel, un minuteur ou un réveil sonne, le PC envoie une notification ici. Le PC doit être allumé et relié à Internet à ce moment-là.';
      $('push-test').hidden = false;
      $('push-disable').hidden = false;
      return;
    }
    state.textContent = 'Notifications pas encore activées.';
    help.textContent =
      'En touchant le bouton, le téléphone te demande l’autorisation, une seule fois. Réponds « Autoriser » : si tu refuses, il ne reposera plus la question et il faudra passer par les Réglages du téléphone.';
    $('push-enable').hidden = false;
  }

  function sendSubscription(subscription) {
    return api('/api/push', { action: 'subscribe', subscription: subscription.toJSON() }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw new Error(data.error || 'Abonnement refusé par le PC.');
        pushServer = true;
        return true;
      });
    });
  }

  /* L'abonnement de ce téléphone, s'il en a un. */
  function localSubscription() {
    if (!pushSupported()) return Promise.resolve(null);
    return nav.serviceWorker
      .getRegistration('/')
      .then(function (registration) {
        return registration ? registration.pushManager.getSubscription() : null;
      })
      .catch(function () {
        return null;
      });
  }

  function loadPush() {
    return api('/api/push')
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return false;
        }
        if (!response.ok) return false;
        return response.json().then(function (data) {
          pushOffered = true;
          pushKey = data.publicKey || '';
          pushServer = data.subscribed === true;
          return localSubscription().then(function (subscription) {
            pushLocal = subscription || null;
            /* Le téléphone est abonné mais le PC ne le sait plus : on le lui redit, sans rien demander. */
            if (pushLocal && !pushServer && window.Notification.permission === 'granted') {
              return sendSubscription(pushLocal).catch(function () {
                return true;
              });
            }
            return true;
          });
        });
      })
      .catch(function () {
        return false;
      });
  }

  /* L'abonnement, refait si le PC a changé de clés depuis. */
  function subscribeWith(registration) {
    var wanted = { userVisibleOnly: true, applicationServerKey: keyBytes(pushKey) };
    return registration.pushManager.getSubscription().then(function (existing) {
      if (!existing) return registration.pushManager.subscribe(wanted);
      var used = existing.options && existing.options.applicationServerKey;
      if (!used || keyText(used) === pushKey) return existing;
      return existing.unsubscribe().then(function () {
        return registration.pushManager.subscribe(wanted);
      });
    });
  }

  function enablePush() {
    if (!pushSupported() || !pushKey) return;
    deviceStatus('Le téléphone demande l’autorisation…', false);
    var asked;
    try {
      /* Appelé dans le geste même : iOS n'affiche la question que sur un appui. */
      asked = new Promise(function (resolve) {
        var result = window.Notification.requestPermission(resolve);
        if (result && result.then) result.then(resolve);
      });
    } catch (error) {
      asked = Promise.resolve('denied');
    }
    asked
      .then(function (permission) {
        if (permission !== 'granted') {
          renderPush();
          deviceStatus('Autorisation non donnée.', true);
          return;
        }
        return nav.serviceWorker
          .register('/sw.js')
          .then(function () {
            return nav.serviceWorker.ready;
          })
          .then(subscribeWith)
          .then(function (subscription) {
            pushLocal = subscription;
            return sendSubscription(subscription);
          })
          .then(function () {
            renderPush();
            deviceStatus('Notifications activées.', false);
          });
      })
      .catch(function (reason) {
        renderPush();
        deviceStatus('Notifications non activées : ' + ((reason && reason.message) || 'erreur du téléphone') + '.', true);
      });
  }

  function disablePush() {
    deviceStatus('Désactivation…', false);
    var local = pushLocal
      ? pushLocal.unsubscribe().catch(function () {
          return false;
        })
      : Promise.resolve(true);
    local
      .then(function () {
        pushLocal = null;
        return api('/api/push', { action: 'unsubscribe' });
      })
      .then(function () {
        pushServer = false;
        renderPush();
        deviceStatus('Notifications désactivées.', false);
      })
      .catch(function () {
        renderPush();
        deviceStatus('PC injoignable : réessaie.', true);
      });
  }

  function testPush() {
    deviceStatus('Envoi de l’essai…', false);
    api('/api/push', { action: 'test' })
      .then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok) throw new Error(data.error || 'Essai refusé.');
          deviceStatus('Essai envoyé : la notification arrive dans quelques secondes.', false);
        });
      })
      .catch(function (reason) {
        var message = reason && reason.message;
        deviceStatus(message && message !== 'Failed to fetch' && message !== 'Load failed' ? message : 'PC injoignable : essai non envoyé.', true);
      });
  }

  /* ---------- Ce téléphone : raccourci Siri ---------- */
  /* Une clé à part, créée ici, pour le raccourci « Jarvis » de l'iPhone. Elle n'est montrée qu'une
     fois et n'ouvre que la route du raccourci. */

  var siriOffered = false;
  var siriData = null;
  var siriSecret = '';
  var siriArmed = '';
  var siriTimer = null;

  function siriAddress() {
    return window.location.origin + ((siriData && siriData.path) || '/api/siri');
  }

  function siriDate(ms) {
    try {
      return new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (error) {
      return '';
    }
  }

  /* Une demande faite avec Siri n'a pas eu sa réponse à voix haute : elle se lit ici. */
  function renderSiriBanner() {
    var pending = siriData && siriData.key ? siriData.pending : null;
    $('siri-banner').hidden = !pending;
    if (!pending) return;
    $('siri-banner-text').textContent =
      pending === 'ready'
        ? 'Ta demande faite avec Siri : la réponse est prête.'
        : 'Ta demande faite avec Siri : Jarvis y travaille encore.';
    $('siri-banner-open').hidden = !siriData.conversationId;
  }

  function renderSiri() {
    $('siri-section').hidden = !siriOffered;
    if (!siriOffered) return;
    var has = !!(siriData && siriData.key);
    var day = has ? siriDate(siriData.key.createdAt) : '';
    $('siri-url').textContent = siriAddress();
    $('siri-state').textContent = has ? 'Clé créée' + (day ? ' le ' + day : '') + '.' : 'Pas encore de clé.';
    $('siri-help').textContent = siriSecret
      ? 'Voici ta clé. Copie-la maintenant et colle-la dans le raccourci : elle ne sera plus jamais montrée.'
      : has
        ? 'La clé n’est plus affichée : le PC n’en garde qu’une empreinte. Si tu l’as perdue, crée-en une nouvelle (l’ancienne cessera de marcher).'
        : 'La clé ne sert qu’au raccourci : elle ne donne accès ni à tes réglages, ni à tes discussions, ni à tes fichiers. Et depuis le raccourci, Jarvis ne fait rien qui demande ton accord.';
    $('siri-secret-box').hidden = !siriSecret;
    $('siri-secret').textContent = siriSecret;
    $('siri-create').textContent =
      siriArmed === 'create' ? 'Confirmer : remplacer la clé' : has ? 'Créer une nouvelle clé' : 'Créer la clé';
    $('siri-remove').hidden = !has;
    $('siri-remove').textContent = siriArmed === 'remove' ? 'Confirmer : supprimer la clé' : 'Supprimer la clé';
    $('siri-talk').hidden = !(has && siriData.conversationId);
  }

  /* Tant qu'une demande faite avec Siri travaille encore, la page redemande où elle en est. */
  function watchSiri() {
    if (siriTimer) {
      clearTimeout(siriTimer);
      siriTimer = null;
    }
    if (!token || !siriData || siriData.pending !== 'running' || document.visibilityState === 'hidden') return;
    siriTimer = setTimeout(function () {
      siriTimer = null;
      loadSiri().then(function () {
        renderSiriBanner();
        if (!$('view-device').hidden) renderSiri();
      });
    }, 5000);
  }

  function loadSiri() {
    return api('/api/raccourci')
      .then(function (response) {
        if (!response.ok) return false;
        return response.json().then(function (data) {
          siriOffered = true;
          siriData = data;
          watchSiri();
          return true;
        });
      })
      .catch(function () {
        return false;
      });
  }

  function siriRequest(action, waiting) {
    deviceStatus(waiting, false);
    return api('/api/raccourci', { action: action }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw new Error(data.error || 'Demande refusée par le PC.');
        return data;
      });
    });
  }

  function siriFailed(reason) {
    var message = reason && reason.message;
    renderSiri();
    deviceStatus(message && message !== 'Failed to fetch' && message !== 'Load failed' ? message : 'PC injoignable : réessaie.', true);
  }

  function createSiriKey() {
    /* Remplacer une clé casse le raccourci déjà fabriqué : deux appuis. */
    if (siriData && siriData.key && siriArmed !== 'create') {
      siriArmed = 'create';
      renderSiri();
      deviceStatus('L’ancienne clé cessera de marcher : il faudra coller la nouvelle dans le raccourci.', false);
      return;
    }
    siriArmed = '';
    siriRequest('create', 'Création de la clé…')
      .then(function (data) {
        siriSecret = typeof data.secret === 'string' ? data.secret : '';
        delete data.secret;
        siriData = data;
        renderSiri();
        renderSiriBanner();
        deviceStatus(siriSecret ? 'Clé créée : copie-la maintenant.' : 'Clé non reçue : réessaie.', !siriSecret);
      })
      .catch(siriFailed);
  }

  function removeSiriKey() {
    if (siriArmed !== 'remove') {
      siriArmed = 'remove';
      renderSiri();
      deviceStatus('Sans clé, le raccourci ne pourra plus parler à Jarvis.', false);
      return;
    }
    siriArmed = '';
    siriRequest('remove', 'Suppression de la clé…')
      .then(function (data) {
        siriSecret = '';
        siriData = data;
        renderSiri();
        renderSiriBanner();
        deviceStatus('Clé supprimée : le raccourci ne peut plus parler à Jarvis.', false);
      })
      .catch(siriFailed);
  }

  function copyForShortcut(text, done) {
    if (!text) return;
    if (!nav.clipboard || !nav.clipboard.writeText) {
      deviceStatus('Copie impossible ici : appuie longtemps sur le texte pour le copier.', true);
      return;
    }
    nav.clipboard
      .writeText(text)
      .then(function () {
        deviceStatus(done, false);
      })
      .catch(function () {
        deviceStatus('Copie refusée par le téléphone : appuie longtemps sur le texte pour le copier.', true);
      });
  }

  /* La discussion du raccourci devient celle de la page : on y lit la réponse, on peut la continuer. */
  function openSiriTalk() {
    if (!siriData || !siriData.conversationId) return;
    if (busy) {
      setStatus('Jarvis répond encore ici : réessaie à la fin.', true);
      deviceStatus('Jarvis répond encore dans la discussion : réessaie à la fin.', true);
      return;
    }
    talkChange += 1;
    conversationId = siriData.conversationId;
    save(CONVERSATION_KEY, conversationId);
    if (siriData.pending === 'ready') {
      siriData.pending = null;
      api('/api/raccourci', { action: 'seen' }).catch(function () {});
    }
    renderSiriBanner();
    show('chat');
    loadConversation();
  }

  function renderDevice() {
    renderPush();
    renderSiri();
  }

  /* Les entrées n'apparaissent que si ce Jarvis sait servir cet écran. */
  function offerDevice() {
    return Promise.all([loadPush(), loadSiri()]).then(function () {
      $('device-entry').hidden = !(pushOffered || siriOffered);
      $('open-device').textContent =
        '📱 Ce téléphone : ' + (pushOffered && siriOffered ? 'notifications, raccourci Siri' : siriOffered ? 'raccourci Siri' : 'notifications');
      $('daily-push').hidden = !pushOffered;
      renderSiriBanner();
      if (!$('view-device').hidden) renderDevice();
    });
  }

  function openDevice(back) {
    siriArmed = '';
    deviceBack = back;
    show('device');
    deviceStatus('', false);
    renderDevice();
    offerDevice();
  }

  /* ---------- Branchements ---------- */

  $('pair-form').addEventListener('submit', function (event) {
    event.preventDefault();
    pair($('code').value.trim());
  });
  $('use-here').addEventListener('click', function () {
    pair(hashCode);
  });
  $('composer').addEventListener('submit', function (event) {
    event.preventDefault();
    if (busy && !input.value.trim() && !photo) {
      stop();
      return;
    }
    var text = input.value;
    input.value = '';
    autosize();
    send(text, 'text');
  });
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      $('composer').requestSubmit ? $('composer').requestSubmit() : sendButton.click();
    }
  });
  $('new').addEventListener('click', newConversation);
  $('photo').addEventListener('click', function () {
    $('photo-file').click();
  });
  $('photo-file').addEventListener('change', function () {
    var files = $('photo-file').files;
    if (files && files[0]) choosePhoto(files[0]);
    $('photo-file').value = '';
  });
  $('photo-remove').addEventListener('click', dropPhoto);
  $('open-settings').addEventListener('click', openSettings);
  $('open-daily').addEventListener('click', openDaily);
  $('close-daily').addEventListener('click', function () {
    stopDailyTimer();
    show('chat');
  });
  $('daily-tab-listes').addEventListener('click', function () {
    setDailyTab('listes');
  });
  $('daily-tab-rappels').addEventListener('click', function () {
    setDailyTab('rappels');
  });
  $('daily-tab-notes').addEventListener('click', function () {
    setDailyTab('notes');
  });
  $('close-settings').addEventListener('click', function () {
    show('chat');
  });
  $('open-memory').addEventListener('click', openMemory);
  $('close-memory').addEventListener('click', openSettings);
  $('open-ideas').addEventListener('click', openIdeas);
  $('close-ideas').addEventListener('click', openSettings);
  $('retained-forget').addEventListener('click', forgetRetained);
  $('mode').addEventListener('click', switchMode);
  $('question-yes').addEventListener('click', function () {
    tapQuestion('Oui');
  });
  $('question-no').addEventListener('click', function () {
    tapQuestion('Non');
  });
  $('open-device').addEventListener('click', function () {
    openDevice('settings');
  });
  $('daily-open-device').addEventListener('click', function () {
    stopDailyTimer();
    openDevice('daily');
  });
  $('close-device').addEventListener('click', function () {
    /* La clé du raccourci ne reste pas à l'écran une fois l'écran quitté. */
    siriSecret = '';
    siriArmed = '';
    if (deviceBack === 'daily') openDaily();
    else if (deviceBack === 'settings') openSettings();
    else show('chat');
  });
  $('push-enable').addEventListener('click', enablePush);
  $('push-disable').addEventListener('click', disablePush);
  $('push-test').addEventListener('click', testPush);
  $('siri-copy-url').addEventListener('click', function () {
    copyForShortcut(siriAddress(), 'Adresse copiée.');
  });
  $('siri-copy-secret').addEventListener('click', function () {
    copyForShortcut(siriSecret, 'Clé copiée : colle-la dans le raccourci.');
  });
  $('siri-create').addEventListener('click', createSiriKey);
  $('siri-remove').addEventListener('click', removeSiriKey);
  $('siri-open').addEventListener('click', openSiriTalk);
  $('siri-banner-open').addEventListener('click', openSiriTalk);
  /* Toucher une notification pendant que Jarvis est déjà ouvert : le service worker le dit à la page. */
  if (nav.serviceWorker && nav.serviceWorker.addEventListener) {
    nav.serviceWorker.addEventListener('message', function (event) {
      var data = event && event.data;
      if (token && data && data.type === 'jarvis-open' && /rappels/.test(String(data.url || ''))) openReminders();
      if (token && data && data.type === 'jarvis-open' && /siri/.test(String(data.url || ''))) loadSiri().then(openSiriTalk);
      if (token && data && data.type === 'jarvis-open' && /fichiers/.test(String(data.url || ''))) openSentFiles();
      if (token && data && data.type === 'jarvis-open' && /nouvelles/.test(String(data.url || ''))) {
        show('chat');
        loadMode();
      }
    });
  }
  $('speak').addEventListener('click', function () {
    speakReplies = !speakReplies;
    save(SPEAK_KEY, speakReplies ? 'on' : 'off');
    if (!speakReplies && window.speechSynthesis) window.speechSynthesis.cancel();
    if (!speakReplies && phoneAudio) {
      phoneAudio.pause();
      phoneAudio = null;
    }
    renderSpeakButton();
  });
  if (Recognition) {
    micButton.addEventListener('click', listen);
  } else {
    micButton.hidden = true;
    $('tip').hidden = false;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && token && !busy) start();
    /* Retour sur la page pendant une réponse : si le flux s'est tu, on va chercher la suite sur le PC. */
    else if (document.visibilityState === 'visible' && token && busy && !following && controller && Date.now() - lastDataAt > 15000) {
      followTurn(controller);
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && token && !$('view-settings').hidden) loadSettings();
    if (document.visibilityState === 'visible' && token && !$('view-daily').hidden) loadDaily();
    if (document.visibilityState === 'visible' && token && !$('view-device').hidden) offerDevice();
    if (document.visibilityState === 'visible' && token && siriOffered && $('view-device').hidden) loadSiri().then(renderSiriBanner);
  });

  renderSpeakButton();
  preparePairing();
  if (token) {
    show('chat');
    start();
  } else {
    show('pair');
  }
})();
`;

/**
 * Service worker de la page : il ne sert qu'aux notifications. Chaque message reçu du PC est montré
 * (iOS retire l'abonnement d'une page qui reçoit des messages sans rien afficher). Il ne met rien en
 * cache et n'intercepte aucune requête : la page se charge toujours depuis le PC.
 */
export const PHONE_SW = String.raw`/* Jarvis : notifications du téléphone. */
self.addEventListener('install', function () {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
function localPath(value) {
  return typeof value === 'string' && value.charAt(0) === '/' && value.charAt(1) !== '/' ? value : '/';
}
self.addEventListener('push', function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {};
  }
  var title = typeof data.title === 'string' && data.title ? data.title : 'Jarvis';
  var options = {
    body: typeof data.body === 'string' ? data.body : '',
    tag: typeof data.tag === 'string' && data.tag ? data.tag : 'jarvis',
    icon: '/icon.png',
    badge: '/icon.png',
    data: { url: localPath(data.url) },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', function (event) {
  var url = localPath(event.notification && event.notification.data && event.notification.data.url);
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (windows) {
      for (var i = 0; i < windows.length; i += 1) {
        if (windows[i].focus) {
          windows[i].postMessage({ type: 'jarvis-open', url: url });
          return windows[i].focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
`;

export const PHONE_MANIFEST = JSON.stringify({
  name: 'Jarvis',
  short_name: 'Jarvis',
  lang: 'fr',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#05080d',
  theme_color: '#05080d',
  icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png', purpose: 'any' }],
});
