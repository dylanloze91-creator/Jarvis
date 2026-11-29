/**
 * 5.0.63 — l'appli web du téléphone, servie par `server.ts`. Trois fichiers statiques, sans
 * bibliothèque ni CDN (la politique de sécurité de la page n'autorise que ce serveur). Le texte du
 * modèle est toujours affiché par `textContent`, jamais comme du HTML.
 *
 * Chaque fichier est un `String.raw` : pas d'accent grave ni de « dollar accolade » à l'intérieur
 * (les expressions régulières utilisent \x60 pour l'accent grave).
 */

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
      <button id="speak" type="button" class="icon" aria-label="Lecture des réponses">🔊</button>
      <button id="new" type="button" class="icon" aria-label="Nouvelle discussion">＋</button>
    </div>
  </header>
  <div id="messages" class="messages" aria-live="polite"></div>
  <p id="tip" class="tip" hidden>Astuce : le micro du clavier permet de dicter.</p>
  <form id="composer" class="composer" autocomplete="off">
    <button id="mic" type="button" class="icon mic" aria-label="Parler">🎤</button>
    <button id="eye" type="button" class="icon" aria-label="Montrer à Jarvis">📷</button>
    <input id="eye-file" type="file" accept="image/*,video/*" hidden>
    <textarea id="input" rows="1" placeholder="Demande à Jarvis…" enterkeyhint="send"></textarea>
    <button id="send" type="submit" class="send" aria-label="Envoyer">➤</button>
  </form>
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
.eye-photo { margin: 0; align-self: flex-start; max-width: 92%; border-radius: 14px; overflow: hidden; border: 1px solid rgba(80, 220, 255, 0.25); }
.eye-photo img { display: block; width: 100%; }
.eye-photo figcaption { font-size: 12px; opacity: 0.7; padding: 4px 8px; }
.messages { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 16px 12px; display: flex; flex-direction: column; gap: 10px; }
.msg { max-width: 86%; padding: 10px 14px; border-radius: 18px; white-space: pre-wrap; word-wrap: break-word; overflow-wrap: anywhere; }
.msg.user { align-self: flex-end; background: var(--accent); color: #031018; border-bottom-right-radius: 6px; }
.msg.assistant { align-self: flex-start; background: var(--panel); border: 1px solid var(--line); border-bottom-left-radius: 6px; }
.msg.note { align-self: flex-start; font-size: 12px; color: var(--muted); background: var(--accent-soft); padding: 4px 10px; border-radius: 999px; }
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
.atelier-3d { display: block; width: 100%; height: 280px; border-radius: 10px; touch-action: none; }
.mic.listening { background: var(--danger); animation: pulse 1.2s infinite; }
@keyframes pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(251, 113, 133, 0.6); } 50% { box-shadow: 0 0 0 10px rgba(251, 113, 133, 0); } }
`;

export const PHONE_JS = String.raw`(function () {
  'use strict';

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
  if (window.location.hash && window.history && window.history.replaceState) {
    window.history.replaceState(null, '', window.location.pathname);
  }

  var token = load(TOKEN_KEY);
  var conversationId = load(CONVERSATION_KEY);
  var speakReplies = load(SPEAK_KEY) !== 'off';
  var piperVoice = false;
  var phoneAudio = null;
  var busy = false;
  var controller = null;
  var current = null;
  var tools = {};

  var list = $('messages');
  var input = $('input');
  var sendButton = $('send');
  var micButton = $('mic');

  function show(view) {
    $('view-pair').hidden = view !== 'pair';
    $('view-chat').hidden = view !== 'chat';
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
    var cut = text.search(/\n\s*(\*\*)?Sources\b/);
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

  function speak(text) {
    if (!speakReplies) return;
    var spoken = speakable(text);
    if (!spoken) return;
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
          });
          return phoneAudio.play();
        })
        .catch(function () {
          /* rien : le texte reste lisible à l'écran */
        });
      return;
    }
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    var utterance = new SpeechSynthesisUtterance(spoken.slice(0, 1500));
    utterance.lang = 'fr-FR';
    var voice = frenchVoice();
    if (voice) utterance.voice = voice;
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
    messagesEl.appendChild(card);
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
          img.src = URL.createObjectURL(new Blob([buffer], { type: 'image/png' }));
          figure.insertBefore(img, legende);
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
    note.textContent = event.label + ' · ' + event.model;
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

  function handle(event) {
    switch (event.type) {
      case 'started':
        conversationId = event.conversationId;
        save(CONVERSATION_KEY, conversationId);
        break;
      case 'delta':
        if (!current) current = bubble('assistant', '');
        current._raw = (current._raw || '') + event.text;
        fillAssistant(current, current._raw);
        scrollDown();
        break;
      case 'route':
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
        current = null;
        missionProposalCard(event);
        break;
      case 'yeux':
        current = null;
        eyePhoto(event);
        break;
      case 'confirm':
        current = null;
        confirmationCard(event);
        break;
      case 'atelier':
        current = null;
        atelierCard(event);
        break;
      case 'error':
        current = null;
        bubble('error', event.message);
        break;
      case 'done': {
        current = null;
        if (event.conversationId) {
          conversationId = event.conversationId;
          save(CONVERSATION_KEY, conversationId);
        }
        var messages = event.messages || [];
        for (var i = messages.length - 1; i >= 0; i -= 1) {
          if (messages[i].role === 'assistant' && messages[i].content && messages[i].content.trim()) {
            speak(messages[i].content);
            // L'assistant qui sait : « Ça a marché » / « C'était faux » sous la réponse.
            if (messages[i].savoir && typeof messages[i].savoir.entreeId === 'string' && !messages[i].savoir.retour) savoirCard(messages[i].savoir.entreeId);
            break;
          }
          if (messages[i].role === 'user') break;
        }
        break;
      }
      default:
        break;
    }
  }

  // L'assistant qui sait : deux boutons sous la réponse, envoyés au PC avec le jeton du téléphone.
  function savoirCard(entreeId) {
    var card = document.createElement('div');
    card.className = 'card';
    var title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = 'Cette réponse t’a servi ?';
    var actions = document.createElement('div');
    actions.className = 'card-actions';
    var yes = document.createElement('button');
    yes.textContent = 'Ça a marché';
    var no = document.createElement('button');
    no.textContent = 'C’était faux';
    function answer(retour) {
      yes.disabled = true;
      no.disabled = true;
      api('/api/savoir/retour', { id: entreeId, retour: retour, conversationId: conversationId || '' })
        .then(function (response) {
          if (response.status === 401) forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          card.classList.add('answered');
          title.textContent = response.ok ? (retour === 'marche' ? 'Noté : ça a marché.' : 'Noté : c’était faux. Je ne la redonnerai plus.') : 'Je n’ai pas pu le noter.';
        })
        .catch(function () {
          yes.disabled = false;
          no.disabled = false;
        });
    }
    yes.onclick = function () { answer('marche'); };
    no.onclick = function () { answer('faux'); };
    actions.appendChild(yes);
    actions.appendChild(no);
    card.appendChild(title);
    card.appendChild(actions);
    $('messages').appendChild(card);
    scrollDown();
  }

  // Les yeux : une photo de Jarvis arrive par un lien à usage unique, lu avec le jeton du téléphone.
  function eyePhoto(event) {
    if (typeof event.image !== 'string' || event.image.indexOf('/api/oeil/image/') !== 0) return;
    var figure = document.createElement('figure');
    figure.className = 'eye-photo';
    var caption = document.createElement('figcaption');
    caption.textContent = 'Caméra « ' + (event.camera || '') + ' » · photo prise à ' + new Date(event.prisA).toLocaleTimeString('fr-FR');
    figure.appendChild(caption);
    $('messages').appendChild(figure);
    scrollDown();
    fetch(event.image, { headers: { Authorization: 'Bearer ' + token } })
      .then(function (response) {
        if (!response.ok) throw new Error('expirée');
        return response.blob();
      })
      .then(function (blob) {
        var img = document.createElement('img');
        img.alt = 'Photo de la caméra';
        img.src = URL.createObjectURL(blob);
        figure.insertBefore(img, caption);
        scrollDown();
      })
      .catch(function () {
        caption.textContent = 'Photo plus disponible (lien expiré) : elle est dans la discussion sur le PC.';
      });
  }

  // « Montrer à Jarvis » : l'appareil photo de l'iPhone, une photo à la fois, réduite à 1600 px.
  function shrinkPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('photo illisible'));
        }, 'image/jpeg', 0.85);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('photo illisible'));
      };
      img.src = url;
    });
  }

  function showToJarvis(file) {
    var note = bubble('note', 'Photo en route vers Jarvis…');
    shrinkPhoto(file)
      .then(function (blob) {
        if (blob.size > 5 * 1024 * 1024) throw new Error('Photo trop grande.');
        return fetch('/api/oeil/photo', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'image/jpeg' },
          body: blob,
        });
      })
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        return response.json().then(function (data) {
          if (!response.ok) throw new Error(data.error || 'Photo refusée.');
          var question = input.value.trim();
          note.textContent = question
            ? 'Photo envoyée : Jarvis la regarde.'
            : 'Photo envoyée. Pose ta question (dans les 5 minutes) : Jarvis regardera la photo.';
          if (question) {
            input.value = '';
            send(question, 'text');
          }
        });
      })
      .catch(function (error) {
        note.textContent = 'Photo non envoyée : ' + (error && error.message ? error.message : 'erreur');
      });
  }

  // Les yeux, point 4 : une vidéo choisie avec « Montrer à Jarvis ». Safari en tire une petite image
  // par seconde, garde les images clés (mêmes règles que le PC : une toutes les 2 à 5 s, plus tôt quand
  // l'image change, 40 au plus, 3 minutes au plus) et le son en 16 kHz. Le fichier reste sur l'iPhone.
  var VIDEO_MAX_S = 180;
  var VIDEO_MAX_OCTETS = 200 * 1024 * 1024;
  function waitFor(target, name, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { done(new Error('la vidéo ne répond pas')); }, ms);
      function ok() { done(); }
      function ko() { done(new Error('vidéo illisible')); }
      function done(error) {
        clearTimeout(timer);
        target.removeEventListener(name, ok);
        target.removeEventListener('error', ko);
        if (error) reject(error); else resolve();
      }
      target.addEventListener(name, ok);
      target.addEventListener('error', ko);
    });
  }
  function toBase64(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(out);
  }
  function jpegBase64(canvas) {
    var qualities = [0.7, 0.55, 0.4];
    function attempt(k) {
      return new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', qualities[k]); }).then(function (blob) {
        if (blob && blob.size <= 1024 * 1024) return blob.arrayBuffer().then(function (b) { return toBase64(new Uint8Array(b)); });
        if (k + 1 < qualities.length) return attempt(k + 1);
        throw new Error('image trop lourde');
      });
    }
    return attempt(0);
  }
  function grayDistance(a, b) {
    var sum = 0;
    for (var i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    return sum / a.length / 255;
  }
  function pickKeyFrames(samples) {
    var chosen = [0];
    var last = samples[0];
    for (var i = 1; i < samples.length; i++) {
      var gap = samples[i].t - last.t;
      if (gap < 2) continue;
      if (gap >= 5 || grayDistance(samples[i].gray, last.gray) >= 0.12) { chosen.push(i); last = samples[i]; }
    }
    if (chosen.length <= 40) return chosen;
    var out = [];
    for (var k = 0; k < 40; k++) {
      var index = chosen[Math.round((k * (chosen.length - 1)) / 39)];
      if (out.indexOf(index) < 0) out.push(index);
    }
    return out;
  }
  function soundOf(file, seconds) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return Promise.resolve(null);
    var ctx = new Ctx();
    return file.arrayBuffer()
      .then(function (buffer) {
        return new Promise(function (resolve, reject) { ctx.decodeAudioData(buffer, resolve, reject); });
      })
      .then(function (decoded) {
        // Mono puis 16 kHz, par interpolation linéaire (sans OfflineAudioContext, inégal selon les iOS).
        var rate = decoded.sampleRate;
        var n = Math.max(1, Math.floor(Math.min(decoded.duration, seconds) * 16000));
        var channels = [];
        for (var c = 0; c < decoded.numberOfChannels; c++) channels.push(decoded.getChannelData(c));
        var pcm = new Uint8Array(n * 2);
        var view = new DataView(pcm.buffer);
        var loud = 0;
        for (var i = 0; i < n; i++) {
          var pos = (i * rate) / 16000;
          var j = Math.floor(pos);
          var f = pos - j;
          var v = 0;
          for (var c2 = 0; c2 < channels.length; c2++) {
            var ch = channels[c2];
            var a = ch[j] || 0;
            var b = ch[j + 1] === undefined ? a : ch[j + 1];
            v += a + (b - a) * f;
          }
          v = Math.max(-1, Math.min(1, v / channels.length));
          if (Math.abs(v) > loud) loud = Math.abs(v);
          view.setInt16(i * 2, Math.round(v < 0 ? v * 32768 : v * 32767), true);
        }
        return loud > 0.0001 ? toBase64(pcm) : null;
      })
      .catch(function () { return null; })
      .then(function (result) {
        try { ctx.close(); } catch (e) { /* rien */ }
        return result;
      });
  }
  function readVideo(file, progress) {
    if (file.size > VIDEO_MAX_OCTETS) return Promise.reject(new Error('vidéo de plus de 200 Mo'));
    var url = URL.createObjectURL(file);
    var player = document.createElement('video');
    player.muted = true;
    player.playsInline = true;
    player.setAttribute('playsinline', '');
    player.preload = 'auto';
    player.src = url;
    var small = document.createElement('canvas');
    small.width = 32;
    small.height = 18;
    var big = document.createElement('canvas');
    var samples = [];
    var images = [];
    var duration = 0;
    function finish() {
      player.removeAttribute('src');
      player.load();
      URL.revokeObjectURL(url);
    }
    return waitFor(player, 'loadeddata', 20000)
      .then(function () {
        duration = player.duration;
        if (!isFinite(duration) || duration <= 0) throw new Error('durée de la vidéo inconnue');
        var scale = Math.min(1, 768 / Math.max(player.videoWidth || 640, player.videoHeight || 360));
        big.width = Math.max(1, Math.round((player.videoWidth || 640) * scale));
        big.height = Math.max(1, Math.round((player.videoHeight || 360) * scale));
        var watched = Math.min(duration, VIDEO_MAX_S);
        var times = [];
        for (var t = 0; t < watched - 0.05; t += 1) times.push(t);
        if (!times.length) times.push(0);
        var chain = Promise.resolve();
        times.forEach(function (time, i) {
          chain = chain.then(function () {
            progress('Je lis la vidéo : image ' + (i + 1) + ' sur ' + times.length + '…');
            player.currentTime = time;
            return waitFor(player, 'seeked', 10000);
          }).then(function () {
            var sc = small.getContext('2d');
            sc.drawImage(player, 0, 0, 32, 18);
            var rgba = sc.getImageData(0, 0, 32, 18).data;
            var gray = new Uint8Array(32 * 18);
            for (var p = 0; p < gray.length; p++) gray[p] = Math.round(0.299 * rgba[p * 4] + 0.587 * rgba[p * 4 + 1] + 0.114 * rgba[p * 4 + 2]);
            samples.push({ t: time, gray: gray });
            big.getContext('2d').drawImage(player, 0, 0, big.width, big.height);
            return jpegBase64(big).then(function (b64) { images.push(b64); });
          });
        });
        return chain;
      })
      .then(function () {
        progress('J’écoute le son de la vidéo…');
        return soundOf(file, Math.min(duration, VIDEO_MAX_S));
      })
      .then(function (sound) {
        finish();
        var keys = pickKeyFrames(samples).map(function (i) { return { t: samples[i].t, jpegBase64: images[i] }; });
        var video = { nom: String(file.name || 'vidéo').slice(0, 120), duree: duration, tronquee: duration > VIDEO_MAX_S, images: keys };
        if (sound) video.audioPcm16Base64 = sound;
        return video;
      }, function (error) {
        finish();
        throw error;
      });
  }
  function showVideoToJarvis(file) {
    var note = bubble('note', 'Je lis la vidéo…');
    readVideo(file, function (message) { note.textContent = message; })
      .then(function (video) {
        note.textContent = 'Vidéo en route vers Jarvis (' + video.images.length + ' images clés' + (video.audioPcm16Base64 ? ', avec le son' : ', sans son') + ')…';
        return fetch('/api/oeil/video', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify(video),
        });
      })
      .then(function (response) {
        if (!response) return;
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        return response.json().then(function (data) {
          if (!response.ok) throw new Error(data.error || 'Vidéo refusée.');
          var question = input.value.trim();
          note.textContent = question
            ? 'Vidéo envoyée : Jarvis la regarde (une à deux minutes).'
            : 'Vidéo envoyée. Pose ta question (dans les 5 minutes), ou envoie « résume la vidéo ».';
          if (question) {
            input.value = '';
            send(question, 'text');
          }
        });
      })
      .catch(function (error) {
        note.textContent = 'Vidéo non envoyée : ' + (error && error.message ? error.message : 'erreur');
      });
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

  function send(text, source) {
    var trimmed = (text || '').trim();
    if (!trimmed) return;
    unlockSpeech();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (controller) controller.abort();
    clearHint();
    current = null;
    bubble('user', trimmed);
    var mine = typeof AbortController === 'function' ? new AbortController() : null;
    controller = mine;
    setBusy(true);
    api('/api/chat', { text: trimmed, conversationId: conversationId, source: source || 'text' }, mine ? mine.signal : undefined)
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        if (!response.ok) {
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
        return readStream(response);
      })
      .catch(function (error) {
        if (error && error.name === 'AbortError') return;
        bubble('error', 'Connexion perdue : le PC est-il allumé, avec Jarvis ouvert et Tailscale connecté ? La réponse sera dans l’historique.');
        setStatus('PC injoignable', true);
      })
      .then(function () {
        if (controller === mine) {
          controller = null;
          setBusy(false);
        }
      });
  }

  function stop() {
    if (controller) controller.abort();
    controller = null;
    setBusy(false);
    api('/api/cancel', {}).catch(function () {
      /* rien */
    });
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  }

  function newConversation() {
    if (busy) stop();
    conversationId = null;
    save(CONVERSATION_KEY, null);
    list.textContent = '';
    emptyHint();
  }

  function loadConversation() {
    list.textContent = '';
    if (!conversationId) {
      emptyHint();
      return Promise.resolve();
    }
    return api('/api/conversation?id=' + encodeURIComponent(conversationId)).then(function (response) {
      if (response.status === 401) {
        forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
        return;
      }
      if (!response.ok) {
        conversationId = null;
        save(CONVERSATION_KEY, null);
        emptyHint();
        return;
      }
      return response.json().then(function (data) {
        (data.messages || []).forEach(function (message) {
          bubble(message.role === 'user' ? 'user' : 'assistant', message.content);
        });
        emptyHint();
      });
    });
  }

  function start() {
    setStatus('Connexion…', false);
    return api('/api/me')
      .then(function (response) {
        if (response.status === 401) {
          forgetDevice('Ce téléphone n’est plus relié. Demande un nouveau code sur le PC.');
          return;
        }
        return response.json().then(function (data) {
          piperVoice = data.voice === 'piper';
          setStatus('Relié à Jarvis ' + (data.version || ''), false);
          return loadConversation();
        });
      })
      .catch(function () {
        setStatus('PC injoignable', true);
        emptyHint();
      });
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
    if (busy && !input.value.trim()) {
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
  $('eye').addEventListener('click', function () {
    $('eye-file').click();
  });
  $('eye-file').addEventListener('change', function () {
    var file = this.files && this.files[0];
    this.value = '';
    if (!file) return;
    if (/^video\//.test(file.type || '') || /\.(mov|mp4|m4v|webm)$/i.test(file.name || '')) showVideoToJarvis(file);
    else showToJarvis(file);
  });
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
