import { VOLETS, FIL, CODE, VOLET, DITS, CARTE, I } from './contenu.js';
import { MOMENTS, creerMoments, voixInventee, hasard } from './scenes/noyau.js';
import { cerveau } from './scenes/cerveau.js';
import { meduse } from './scenes/meduse.js';
import { encre } from './scenes/encre.js';
import { etoile } from './scenes/etoile.js';
import { robot } from './scenes/robot.js';

export const STYLES = {
  furtif: { nom: 'Furtif', scene: cerveau, anim: 'Le cerveau', cadres: { appel: { x: 0.02, y: -0.03, zoom: 1.12 }, 'tel-appel': { y: -0.08, zoom: 1.28 }, petit: { zoom: 1.35 }, grand: { x: -0.02, zoom: 1.1 }, dev: { zoom: 1.3 }, tel: { zoom: 2.2 } } },
  abysse: { nom: 'Abysse', scene: meduse, anim: 'La méduse', cadres: { appel: { y: -0.02, zoom: 0.98 }, 'tel-appel': { y: -0.08, zoom: 1.3 }, petit: { x: 0.34, y: 0.02, zoom: 0.8 }, grand: { x: 0.29, y: 0.0, zoom: 0.92 }, dev: { x: 0.36, y: 0.02, zoom: 0.62 }, tel: { x: 0.02, y: -0.2, zoom: 0.8 } } },
  encre: { nom: 'Encre', scene: encre, anim: 'Le paysage d’encre', cadres: { appel: { y: 0.04, zoom: 1 }, 'tel-appel': { x: -0.05, y: 0.03, zoom: 1.35 }, petit: { x: 0.0, zoom: 1 }, grand: { x: -0.17, y: 0.07, zoom: 1.2 }, dev: { zoom: 1 }, tel: { x: 0.02, y: 0.02, zoom: 1.25 } } },
  systeme: { nom: 'Système', scene: etoile, anim: 'L’étoile et ses planètes', cadres: { appel: { y: -0.07, zoom: 1.12 }, 'tel-appel': { y: -0.12, zoom: 1.12 }, petit: { x: 0.34, y: -0.24, zoom: 0.75 }, grand: { x: 0.30, y: -0.16, zoom: 1.0 }, dev: { x: 0.33, y: 0.27, zoom: 0.62 }, tel: { x: 0.0, y: -0.27, zoom: 0.85 } } },
  atelier: { nom: 'Atelier', scene: robot, anim: 'Le robot de l’établi', cadres: { appel: { x: 0, y: -0.045, zoom: 1.08 }, 'tel-appel': { x: -0.1, y: -0.05, zoom: 1.2 }, petit: { x: 0.375, y: 0.13, zoom: 0.72 }, grand: { x: 0.29, y: 0.10, zoom: 1.0 }, dev: { x: 0.39, y: 0.16, zoom: 0.62 }, tel: { x: 0.0, y: -0.13, zoom: 0.66 } } },
};
export const ECRANS = { petit: ['Petite fenêtre', 720, 520], grand: ['Grand écran', 1600, 900], dev: ['Développeur', 1600, 900], appel: ['Appel', 1600, 900], tel: ['Téléphone', 390, 844], 'tel-appel': ['Appel sur le téléphone', 390, 844] };

/** Les facettes du style Furtif : des triangles de graphite, toujours les mêmes. */
function facettes(l, h, pas, clair = 1) {
  const g = hasard(21), cx = Math.ceil(l / pas) + 2, cy = Math.ceil(h / pas) + 2, P = [];
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) P.push([(i - 0.5 + (j % 2) * 0.5 + (g() - 0.5) * 0.55) * pas, (j - 0.5 + (g() - 0.5) * 0.55) * pas]);
  let s = '';
  for (let j = 0; j < cy - 1; j++) for (let i = 0; i < cx - 1; i++) {
    const a = j * cx + i, T = j % 2 ? [[a, a + 1, a + cx + 1], [a, a + cx + 1, a + cx]] : [[a, a + 1, a + cx], [a + 1, a + cx + 1, a + cx]];
    for (const t of T) { const m = t.reduce((q, k) => [q[0] + P[k][0] / 3, q[1] + P[k][1] / 3], [0, 0]); const v = Math.max(0, (g() * 0.75 + 0.25 * (1 - m[1] / h)) * (1.1 - 0.55 * Math.hypot(m[0] / l - 0.32, m[1] / h - 0.1))) * clair; const c = (o, k) => Math.round(o + v * k); const f = `rgb(${c(13, 22)},${c(16, 25)},${c(19, 28)})`; s += `<path d="M${t.map((k) => P[k].map((x) => x.toFixed(1)).join(' ')).join('L')}Z" fill="${f}" stroke="${f}" stroke-width=".7"/>`; }
  }
  return `<svg class="facettes" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}">${s}</svg>`;
}
/** Le cadre lumineux, à coins coupés, comme sur le boîtier. */
const cadreFurtif = (l, h, c) => { const d = `M${c} 3H${l - c * 1.6}L${l - 3} ${c * 1.0}V${h - c}L${l - c} ${h - 3}H${c * 1.6}L3 ${h - c}V${c}Z`; return `<svg class="cadre" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}"><path class="fond" d="${d}"/><path class="lueur" d="${d}"/><path class="trait" d="${d}"/></svg>`; };
const DECOR = {
  furtif: (e) => { const [, l, h] = ECRANS[e]; const F = { petit: [696, 404, 26, 12, 58], grand: [1424, 770, 60, 40, 84], dev: [932, 770, 50, 40, 84], tel: [366, 652, 26, 12, 92], }[e]; return facettes(l, h, l < 800 ? 92 : 150, 1.75) + (F ? `<div class="tour" style="left:${F[3]}px;top:${F[4]}px">${cadreFurtif(F[0], F[1], F[2])}</div>` : ''); },
  abysse: () => '<div class="voile"></div>',
  encre: () => '<div class="feuille"></div>',
  systeme: (e) => { const [, l, h] = ECRANS[e]; const k = l < 800 ? 0.55 : 1, y = { petit: 420, grand: 742, dev: 742, appel: 748, tel: 716, 'tel-appel': 668 }[e]; const b = 34 * k;
    return `<svg class="cabine" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}"><defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f45"/><stop offset=".08" stop-color="#23272c"/><stop offset="1" stop-color="#121417"/></linearGradient><linearGradient id="n" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0e10"/><stop offset=".6" stop-color="#23272b"/><stop offset="1" stop-color="#4a4f55"/></linearGradient></defs>
      <path fill="url(#m)" d="M0 ${y + b}C${l * 0.2} ${y - b * 0.2} ${l * 0.35} ${y - b * 0.5} ${l / 2} ${y - b * 0.5}S${l * 0.8} ${y - b * 0.2} ${l} ${y + b}V${h}H0Z"/><path fill="none" stroke="#ff9a4d" stroke-opacity=".55" stroke-width="1.5" d="M0 ${y + b}C${l * 0.2} ${y - b * 0.2} ${l * 0.35} ${y - b * 0.5} ${l / 2} ${y - b * 0.5}S${l * 0.8} ${y - b * 0.2} ${l} ${y + b}"/>
      ${l > 800 ? `<path fill="url(#n)" d="M0 0H70L0 330Z"/><path fill="url(#n)" transform="matrix(-1 0 0 1 ${l} 0)" d="M0 0H70L0 330Z"/><path fill="#16191c" d="M0 0H${l}V12H0Z"/>` : ''}</svg>`; },
  atelier: () => '',
};

const nav = (e) => { const g = e === 'petit'; return `<nav>${e === 'grand' ? '' : `<button data-va="volet" title="Les volets">${I.menu}</button>`}<button class="appeler" data-va="${e === 'tel' ? 'tel-appel' : 'appel'}">${I.appel}<span>Appeler</span></button>${e === 'tel' ? '' : `<button data-va="${g ? 'grand' : 'petit'}" title="${g ? 'Agrandir' : 'Réduire'}">${g ? I.grand : I.petit}<span>${g ? 'Agrandir' : 'Réduire'}</span></button>`}</nav>`; };
const saisie = (e) => `<form class="saisie"><button type="button" class="joindre" title="Joindre">${I.plus}</button><span class="champ">${e === 'dev' ? 'Demande un changement, ou pose une question' : 'Demande ce que tu veux'}</span><button type="button" class="parler" title="Parler">${I.micro}</button><button type="button" class="envoyer" title="Envoyer">${I.envoyer}</button></form>`;
function gabarit(style, e, o) {
  const [, l, h] = ECRANS[e];
  const debut = `<div class="ecran st-${style} ec-${e} ${o.volet ? 'volet-ouvert' : ''} ${o.sansCode ? 'sans-code' : ''}" style="width:${l}px;height:${h}px"><canvas class="scene"></canvas><div class="decor">${DECOR[style](e)}</div>`;
  if (e.endsWith('appel')) return `${debut}<header class="tete"><b class="nom">Jarvis</b><span class="etat">En appel <time>2:14</time></span></header><div class="noms"></div><div class="dits"><b></b><p></p></div>${o.carte ? CARTE : ''}<div class="cmd"><button class="coupe" title="Couper le micro">${I.micro}<span>Micro</span></button><button data-va="${e === 'appel' ? 'grand' : 'tel'}" title="Revenir à la discussion">${I.bulle}<span>Discussion</span></button><button class="fin" data-va="${e === 'appel' ? 'grand' : 'tel'}" title="Raccrocher">${I.fin}<span>Raccrocher</span></button></div></div>`;
  return `${debut}<header class="tete"><b class="nom">Jarvis</b><span class="etat">${e === 'dev' ? 'Développeur' : 'Prêt'}</span>${nav(e)}</header><main class="fil"><div class="fil-i">${e === 'tel' && (style === 'furtif' || style === 'systeme') ? FIL['tel-long'] : FIL[e]}</div></main>`
    + (e === 'dev' ? `<aside class="code">${CODE}</aside><button class="code-ferme" data-va="code">${I.code}<span>3 fichiers</span></button>` : '')
    + (e === 'grand' ? `<div class="volets">${VOLETS.map(([k, n]) => `<button data-va="volet" class="v-${k}">${I[k]}<span>${n}</span></button>`).join('')}</div>` : '') + `<aside class="volet">${VOLET}</aside>${saisie(e)}</div>`;
}

export function monter(hote, { style = 'furtif', ecran = 'grand', moment = 'attend', volet = false, carte = false, sansCode = false, densite = 1, va = () => {} } = {}) {
  hote.innerHTML = gabarit(style, ecran, { volet, carte, sansCode });
  const racine = hote.firstElementChild, canvas = racine.querySelector('.scene'), def = STYLES[style];
  const f = racine.querySelector('.fil'); if (f) f.scrollTop = 1e6;
  const cl = canvas.clientWidth, ch = canvas.clientHeight;
  const vue = def.scene(canvas); vue.S.cadrer(def.cadres[ecran] ?? {}); vue.S.taille(cl, ch, densite); vue.S.cadrer(def.cadres[ecran] ?? {});
  const M = creerMoments(moment); let debutPense = 0, dernier = moment, lisse = 0;
  const noms = racine.querySelector('.noms'), dits = racine.querySelector('.dits');
  racine.dataset.moment = moment;
  const ecrire = () => { if (dits) { dits.children[0].textContent = DITS[M.moment][0]; dits.children[1].textContent = DITS[M.moment][1]; } racine.dataset.moment = M.moment; };
  ecrire();
  racine.addEventListener('click', (x) => { const b = x.target.closest('button'); if (!b) return; const v = b.dataset.va; if (v === 'volet') racine.classList.toggle('volet-ouvert'); else if (v === 'code') racine.classList.toggle('sans-code'); else if (v) va(v); });
  let etiq = null;
  return {
    racine, M, vue,
    vers(m) { M.vers(m); ecrire(); },
    d_un_coup(m) { M.d_un_coup(m); ecrire(); },
    image(t, dt, voixVraie = null) {
      M.avancer(dt); if (M.moment !== dernier) { dernier = M.moment; if (dernier === 'reflechit') debutPense = t; }
      const parle = M.moment === 'parle' || M.moment === 'ecoute';
      const voix = voixVraie ?? (parle ? voixInventee(t, M.moment === 'ecoute' ? 1 : 0) : 0);
      // La lumière suit la voix en douceur, jamais par éclats : pas de clignotement rapide sur un grand écran.
      lisse += (voix - lisse) * (1 - Math.exp(-dt * (voix > lisse ? 9 : 3.2)));
      vue.image({ t, dt, w: M.poids, voix: lisse, vive: voix, depuis: t - debutPense });
      racine.style.setProperty('--voix', voix.toFixed(3));
      if (noms) { const E = vue.etiquettes(); etiq ??= E.map((x) => { const s = document.createElement('span'); s.textContent = x.nom; noms.append(s); return s; }); E.forEach((x, i) => { const s = etiq[i]; const m = s.offsetWidth / 2 + 10; x.x = Math.min(racine.clientWidth - m, Math.max(m, x.x)); s.style.transform = `translate(${x.x.toFixed(1)}px,${x.y.toFixed(1)}px) translate(-50%,-50%)`; s.style.setProperty('--f', x.force.toFixed(3)); s.classList.toggle('la', x.force > 0.3); s.style.visibility = style === 'systeme' && x.y > racine.clientHeight * 0.8 ? 'hidden' : ''; }); }
    },
    jeter() { vue.S.jeter(); hote.textContent = ''; },
  };
}
export { MOMENTS };
