// La page à ouvrir : choisir un style, un écran, et voir Jarvis bouger. Rien ne sort de l'ordinateur.
import { monter, STYLES, ECRANS } from './page.js';
import { voixInventee } from './scenes/noyau.js';
const $ = (x) => document.getElementById(x);
const etat = { style: Object.keys(STYLES)[0], ecran: innerWidth < 700 ? 'tel-appel' : 'appel', auto: true };
try { const d = JSON.parse(decodeURIComponent(location.hash.slice(1) || '{}')); if (STYLES[d.style]) etat.style = d.style; if (ECRANS[d.ecran]) etat.ecran = d.ecran; } catch { /* adresse sans choix */ }
const MOTS = { attend: 'Il attend', ecoute: 'Il écoute', reflechit: 'Il réfléchit', parle: 'Il parle' };
window.__vue = () => vue;
let vue = null, micro = null, dit = false, debut = 0, t = 0;
const boutons = (hote, liste, choisi, clic) => { hote.innerHTML = ''; for (const [k, n] of liste) { const b = document.createElement('button'); b.textContent = n; b.setAttribute('aria-pressed', String(k === choisi)); b.onclick = () => clic(k); hote.append(b); } };
function caler() { const [, l, h] = ECRANS[etat.ecran], c = $('cadre'); const k = Math.min((c.clientWidth - 12) / l, (c.clientHeight - 6) / h, 1.35); $('hote').style.cssText = `width:${l}px;height:${h}px;transform:scale(${k}) translate(-50%,-50%)`; return k; }
const estAppel = () => etat.ecran.endsWith('appel');
function commandes() {
  boutons($('styles'), Object.entries(STYLES).map(([k, s]) => [k, s.nom]), etat.style, (k) => { etat.style = k; ouvrir(); });
  boutons($('ecrans'), Object.entries(ECRANS).map(([k, e]) => [k, e[0]]), etat.ecran, (k) => { etat.ecran = k; ouvrir(); });
  boutons($('moments'), estAppel() ? [['auto', 'Tout seul'], ...Object.entries(MOTS)] : [], etat.auto ? 'auto' : vue?.M.moment, (k) => { etat.auto = k === 'auto'; debut = t; if (k !== 'auto') vue.vers(k); commandes(); });
  boutons($('options'), estAppel() ? [['micro', micro ? 'Couper mon micro' : 'Essayer avec ma voix'], ['dire', 'Le faire parler']] : [], micro ? 'micro' : '', (k) => (k === 'micro' ? ecouter() : dire()));
  $('mot').textContent = estAppel() ? (micro ? 'Parle : l’animation suit ta voix. Rien n’est enregistré ni envoyé.' : '') : 'Clique dans l’image : Appeler, Agrandir, Réduire et les volets marchent. Échap replie.';
}
function ouvrir() { vue?.jeter(); const k = caler(); vue = monter($('hote'), { ...etat, densite: Math.min(1.5, Math.max(0.6, k * devicePixelRatio)), va: (e) => { etat.ecran = e; ouvrir(); } }); etat.auto = true; debut = t; commandes(); try { history.replaceState(null, '', `#${encodeURIComponent(JSON.stringify({ style: etat.style, ecran: etat.ecran }))}`); } catch { /* ouverte d'un fichier */ } }
async function ecouter() {
  if (micro) { micro.flux.getTracks().forEach((x) => x.stop()); micro.ctx.close(); micro = null; etat.auto = true; debut = t; return commandes(); }
  try { const flux = await navigator.mediaDevices.getUserMedia({ audio: true }), ctx = new AudioContext(), a = ctx.createAnalyser(); a.fftSize = 1024; ctx.createMediaStreamSource(flux).connect(a); micro = { flux, ctx, a, d: new Float32Array(1024), v: 0 }; etat.auto = false; vue.vers('ecoute'); commandes(); } catch { $('mot').textContent = 'Le micro n’a pas voulu s’ouvrir. L’animation continue avec une voix inventée.'; }
}
function dire() {
  etat.auto = false; vue.vers('parle'); commandes();
  if (!window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance('Dix centimètres, ça tient. Compte vingt minutes de plus.'); u.lang = 'fr-FR'; dit = true; u.onend = u.onerror = () => { dit = false; if (!etat.auto && vue.M.moment === 'parle') { vue.vers('attend'); commandes(); } }; speechSynthesis.speak(u);
}
const SUITE = [['attend', 4], ['ecoute', 5], ['reflechit', 6.3], ['parle', 6]];
let avant = 0;
function boucle(ms) {
  requestAnimationFrame(boucle); if (document.hidden || ms - avant < 31) return; // trente images par seconde, et rien quand la page est cachée
  const dt = Math.min(0.1, (ms - avant) / 1000 || 0.03); avant = ms; t += dt; if (!vue) return;
  if (etat.auto && estAppel()) { let x = (t - debut) % 21.3; for (const [m, d] of SUITE) { if (x < d) { if (vue.M.moment !== m) vue.vers(m); break; } x -= d; } }
  let v = null; if (micro) { micro.a.getFloatTimeDomainData(micro.d); let s = 0; for (const x of micro.d) s += x * x; const n = Math.min(1, Math.sqrt(s / 1024) * 9); micro.v += (n - micro.v) * (n > micro.v ? 0.6 : 0.2); v = micro.v; } else if (dit) v = Math.max(0.15, voixInventee(t));
  vue.image(t, dt, v);
}
new ResizeObserver(() => caler()).observe($('cadre'));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && vue) { if (vue.basculer) vue.basculer(false); else vue.racine.classList.remove('volet-ouvert'); } });
document.fonts.ready.then(() => { ouvrir(); requestAnimationFrame(boucle); });
