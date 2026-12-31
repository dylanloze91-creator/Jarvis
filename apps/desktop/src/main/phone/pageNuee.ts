/**
 * L'aspect « Nuée » de la page du téléphone (carte 18b) : une feuille de style et une sphère, ajoutées à la page quand le
 * réglage « Aspect » du PC est sur « Nuée ». Sans lui, la page servie est celle d'avant, au caractère près. Aucun texte,
 * aucun bouton et aucun canal ne changent : ici, seulement des couleurs, des formes et un dessin.
 */
import { PHONE_HTML } from './page.js';

export const PHONE_NUEE_HTML = PHONE_HTML.replace(
  '<script src="/app.js" defer></script>',
  '<link rel="stylesheet" href="/nuee.css">\n<script src="/app.js" defer></script>\n<script src="/nuee.js" defer></script>',
)
  .replace('content="#05080d"', 'content="#030405"')
  .replace('<main id="view-chat" class="chat" hidden>', '<main id="view-chat" class="chat" hidden>\n  <canvas id="nuee" aria-hidden="true"></canvas>');

export const PHONE_NUEE_CSS = String.raw`:root {
  --bg: #030405;
  --panel: #0f1a28;
  --line: rgba(255, 255, 255, 0.08);
  --text: #eaf2f5;
  --muted: #9db4cc;
  --accent: #6db4ff;
  --accent-soft: rgba(109, 180, 255, 0.14);
  --danger: #ff8f80;
  --coupe: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px));
}
h1, h2, .card-title { font-family: "Chakra Petch", "Avenir Next", "Segoe UI", sans-serif; }
button { border-radius: 0; clip-path: var(--coupe); }
button.ghost { border: 0; background: #13233a; }
button.icon { clip-path: none; }
.dot { display: none; }
.title h1 { font-size: 22px; font-weight: 600; }
header { border-bottom: 0; background: none; }
.chat { position: relative; isolation: isolate; }
#nuee { position: absolute; z-index: -1; left: 0; top: calc(env(safe-area-inset-top) + 34px); width: 100%; height: min(46vh, 360px); background: radial-gradient(closest-side, rgba(28, 88, 214, 0.17) 55%, transparent); pointer-events: none; transition: opacity 0.5s; }
/* La discussion est longue : la sphère s'efface derrière les mots. */
.chat.nuee-lit #nuee { opacity: 0.16; }
.messages { -webkit-mask-image: linear-gradient(transparent, #000 18px); mask-image: linear-gradient(transparent, #000 18px); }
.messages > :first-child { margin-top: auto; }
.msg.hint { margin-top: auto; }
.msg.user { background: rgba(19, 35, 58, 0.92); color: var(--text); border-radius: 0; clip-path: var(--coupe); }
.msg.assistant { max-width: 100%; padding: 2px 4px; background: rgba(3, 4, 5, 0.72); border: 0; border-radius: 0; }
.msg.note { border-radius: 0; }
.plan { border: 0; border-radius: 0; background: rgba(15, 26, 40, 0.92); }
.card, .setting, .daily-row, .daily-note, .banner, .install { border: 0; border-radius: 0; clip-path: var(--coupe); }
/* Une carte à valider est la chose la plus visible, comme sur le PC. */
.card:not(.atelier):not(.shared) { background: linear-gradient(118deg, #ffc05a, #ff9c2c); color: #1b1103; }
.card:not(.atelier):not(.shared) .card-title { color: #1b1103; font-size: 18px; }
.card:not(.atelier):not(.shared) pre { border-radius: 0; background: #1b1103; color: #ffdca3; }
.card:not(.atelier):not(.shared) button { background: #1b1103; color: #ffdca3; }
.card:not(.atelier):not(.shared) button.ghost { background: rgba(27, 17, 3, 0.16); color: #1b1103; }
.composer { border-top: 0; background: none; }
.composer textarea { border: 0; border-radius: 0; background: rgba(15, 26, 40, 0.94); clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px); }
.composer textarea:focus { background: #13233a; box-shadow: inset 0 -2px 0 var(--accent); }
.send { border-radius: 0; background: var(--text); color: #0a0f12; }
.send.stop { background: var(--danger); }
.mic { border-radius: 0; }
.mic.listening { color: #1b0604; }
.code, .pair-form input { border-radius: 0; }
.orb { background: radial-gradient(circle at 35% 30%, #d8ecff, #6db4ff 30%, #0b2a5a 72%); box-shadow: 0 0 48px rgba(109, 180, 255, 0.4); }
@media (prefers-reduced-motion: reduce) { #nuee { transition: none; } .mic.listening { animation: none; } }
`;

/**
 * La sphère, en points sur une toile ordinaire : vingt images par seconde au plus, rien quand la page est cachée, une image
 * fixe si le téléphone demande moins d'animations. Elle lit ce que la page montre déjà (Jarvis travaille, la dictée est
 * ouverte) ; elle n'ouvre pas le micro et ne parle à aucun serveur.
 */
export const PHONE_NUEE_JS = String.raw`(function () {
  'use strict';
  var toile = document.getElementById('nuee');
  var vue = document.getElementById('view-chat');
  var messages = document.getElementById('messages');
  var envoyer = document.getElementById('send');
  var micro = document.getElementById('mic');
  var dessin = toile && toile.getContext ? toile.getContext('2d') : null;
  if (!dessin || !window.requestAnimationFrame) return;
  var calme = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var graine = 14;
  function hasard() {
    graine = (graine * 16807) % 2147483647;
    return graine / 2147483647;
  }
  var N = 2600;
  var points = [];
  for (var i = 0; i < N; i += 1) {
    var y = 1 - (2 * (i + 0.5)) / N;
    var r = Math.sqrt(1 - y * y);
    var a = i * 2.399963;
    var loin = i % 11 === 0 ? 1.04 + hasard() * 0.3 : 0.97 + hasard() * 0.05;
    points.push([Math.cos(a) * r, y, Math.sin(a) * r, loin, hasard()]);
  }
  var temps = 0;
  var agite = 0;
  var avant = 0;
  var demande = 0;
  /* Sans rien de neuf, elle se fige au bout de vingt secondes : la batterie d'abord. */
  var jusque = 0;
  function image() {
    var densite = Math.min(window.devicePixelRatio || 1, 2);
    var l = Math.round(toile.clientWidth * densite);
    var h = Math.round(toile.clientHeight * densite);
    if (!l || !h) return;
    if (toile.width !== l || toile.height !== h) {
      toile.width = l;
      toile.height = h;
    }
    dessin.clearRect(0, 0, l, h);
    dessin.globalCompositeOperation = 'lighter';
    var rayon = Math.min(l, h) * 0.4;
    var c = Math.cos(temps * 0.12);
    var s = Math.sin(temps * 0.12);
    for (var k = 0; k < points.length; k += 1) {
      var p = points[k];
      var vague = Math.sin(p[0] * 4 + temps * 1.3) * Math.sin(p[1] * 5 - temps * 0.9) * Math.sin(p[2] * 4 + temps);
      var d = p[3] + vague * (0.025 + 0.09 * agite);
      var x = (p[0] * c + p[2] * s) * d;
      var z = (p[2] * c - p[0] * s) * d;
      var bord = 1 - Math.abs(z);
      var amas = 0.55 + 0.45 * Math.sin(p[0] * 3 + 1.7) * Math.cos(p[1] * 3.4 - 0.6);
      var clair = Math.min(1, (0.26 + 1.1 * bord * bord) * (0.35 + amas) * (0.6 + p[4] * 0.6) + (p[4] > 0.96 ? 0.6 : 0));
      var taille = (1.05 + p[4] * 1.1 + (p[4] > 0.96 ? 0.9 : 0)) * densite * (0.85 + 0.25 * z);
      dessin.fillStyle = p[4] > 0.9 ? 'rgba(214,236,255,' + clair + ')' : 'rgba(84,158,255,' + clair + ')';
      dessin.fillRect(l / 2 + x * rayon, h / 2 - p[1] * d * rayon, taille, taille);
    }
  }
  function tour(maintenant) {
    demande = 0;
    if (document.hidden || vue.hidden) return;
    demande = window.requestAnimationFrame(tour);
    if (maintenant - avant < 48) return;
    var ecoule = Math.min((maintenant - avant) / 1000, 0.1);
    avant = maintenant;
    var travaille = envoyer.classList.contains('stop');
    var ecoute = micro.classList.contains('listening');
    var vise = ecoute ? 1 : travaille ? 0.6 : 0;
    agite += (vise - agite) * Math.min(1, ecoule * 3);
    temps += ecoule * (travaille ? 2.2 : 1);
    image();
    if (!travaille && !ecoute && (maintenant > jusque || vue.classList.contains('nuee-lit')) && agite < 0.02) {
      window.cancelAnimationFrame(demande);
      demande = 0;
    }
  }
  function reveiller() {
    jusque = window.performance.now() + 20000;
    /* Dès que les mots montent jusqu'à elle, elle s'efface. */
    var premier = messages.firstElementChild;
    var plein = messages.scrollHeight > messages.clientHeight + 4 || (premier && premier.offsetTop < toile.offsetTop + toile.clientHeight * 0.55);
    if (plein && !(premier && premier.classList.contains('hint'))) vue.classList.add('nuee-lit');
    else vue.classList.remove('nuee-lit');
    if (calme) return image();
    if (!demande && !document.hidden && !vue.hidden) demande = window.requestAnimationFrame(tour);
  }
  document.addEventListener('visibilitychange', reveiller);
  window.addEventListener('resize', reveiller);
  if (window.MutationObserver) {
    new window.MutationObserver(reveiller).observe(messages, { childList: true, subtree: true, characterData: true });
    new window.MutationObserver(reveiller).observe(vue, { attributes: true, attributeFilter: ['hidden'] });
    new window.MutationObserver(reveiller).observe(envoyer, { attributes: true, attributeFilter: ['class'] });
    new window.MutationObserver(reveiller).observe(micro, { attributes: true, attributeFilter: ['class'] });
  }
  reveiller();
})();
`;
