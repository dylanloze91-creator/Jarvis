import { VOLETS, FIL, CODE, VOLET, DITS, I } from '../contenu.js';
import { creerMoments, voixInventee } from '../scenes/noyau.js';
import { projection } from './projection.js';
import { iris } from './iris.js';
import { essaim } from './essaim.js';
import { nuee } from './nuee.js';

export const STYLES = {
  nuee: { nom: 'Nuée', scene: nuee, cadres: { appel: { y: -0.1, zoom: 1.1 }, 'tel-appel': { y: -0.09, zoom: 1.4 }, grand: { x: 0.3, y: -0.045, zoom: 1.0 }, dev: { x: 0.31, y: 0.25, zoom: 0.66 }, petit: { x: -0.24, y: -0.225, zoom: 0.46 }, tel: { y: -0.275, zoom: 0.92 } } },
  projection: { nom: 'Projection', scene: projection, cadres: { appel: { y: 0.02, zoom: 1.12 }, 'tel-appel': { y: -0.06, zoom: 2.0 }, grand: { x: 0.265, y: 0.05, zoom: 1.0 }, dev: { x: 0.25, y: 0.22, zoom: 0.92 }, petit: { x: -0.27, y: -0.215, zoom: 0.42 }, tel: { x: 0, y: -0.27, zoom: 1.05 } } },
  iris: { nom: 'Iris', scene: iris, cadres: { appel: { y: -0.075, zoom: 0.84 }, 'tel-appel': { y: -0.11, zoom: 1.5 }, grand: { x: -0.455, y: 0, zoom: 1.34 }, dev: { x: -0.5, y: 0, zoom: 0.98 }, petit: { x: -0.5, y: 0, zoom: 1.05 }, tel: { y: -0.34, zoom: 1.3 } } },
  essaim: { nom: 'Essaim', scene: essaim, cadres: { appel: { y: -0.07, zoom: 1.1 }, 'tel-appel': { y: -0.09, zoom: 1.6 }, grand: { x: 0.31, y: -0.05, zoom: 0.9 }, dev: { x: 0.31, y: 0.27, zoom: 0.5 }, petit: { x: -0.24, y: -0.225, zoom: 0.36 }, tel: { y: -0.325, zoom: 0.78 } } },
};
export const ECRANS = { grand: ['Grand écran', 1600, 900], petit: ['Petite fenêtre', 720, 520], dev: ['Développeur', 1600, 900], appel: ['Appel', 1600, 900], tel: ['Téléphone', 390, 844], 'tel-appel': ['Appel sur le téléphone', 390, 844] };
/** Le cadre de l'essaim, en pixels de la page. */
const CADRE = { grand: { x: 44, y: 92, l: 1010, h: 772, c: 54 }, dev: { x: 44, y: 92, l: 900, h: 772, c: 54 }, petit: { x: 14, y: 72, l: 692, h: 434, c: 26 }, tel: { x: 14, y: 248, l: 362, h: 580, c: 26 } };

const nav = (e) => { const g = e === 'petit'; return `<nav>${e === 'grand' ? '' : `<button data-va="volet" title="Les outils">${I.menu}</button>`}<button class="appeler" data-va="${e === 'tel' ? 'tel-appel' : 'appel'}">${I.appel}<span>Appeler</span></button>${e === 'tel' ? '' : `<button data-va="${g ? 'grand' : 'petit'}" title="${g ? 'Agrandir' : 'Réduire'}">${g ? I.grand : I.petit}<span>${g ? 'Agrandir' : 'Réduire'}</span></button>`}</nav>`; };
const saisie = (e) => `<form class="saisie"><button type="button" class="joindre" title="Joindre">${I.plus}</button><span class="champ">${e === 'dev' ? 'Demande un changement, ou pose une question' : 'Demande ce que tu veux'}</span><button type="button" class="parler" title="Parler">${I.micro}</button><button type="button" class="envoyer" title="Envoyer">${I.envoyer}</button></form>`;
function gabarit(style, e, o) {
  const [, l, h] = ECRANS[e], retour = e === 'appel' ? 'grand' : 'tel';
  const debut = `<div class="ecran suite s-${style} ec-${e} ${o.volet ? 'volet-ouvert' : ''}" style="width:${l}px;height:${h}px"><canvas class="scene"></canvas><div class="ombre"></div><svg class="traits" width="${l}" height="${h}"></svg><div class="reperes"></div>`;
  if (e.endsWith('appel')) return `${debut}<header class="tete"><b class="nom">Jarvis</b><span class="etat">En appel <time>2:14</time></span></header><div class="dits"><b></b><p></p></div><div class="cmd"><button class="coupe" title="Couper le micro">${I.micro}<span>Micro</span></button><button data-va="${retour}" title="Revenir à la discussion">${I.bulle}<span>Discussion</span></button><button class="fin" data-va="${retour}" title="Raccrocher">${I.fin}<span>Raccrocher</span></button></div></div>`;
  return `${debut}<header class="tete"><b class="nom">Jarvis</b><span class="etat">${e === 'dev' ? 'Développeur' : 'Prêt'}</span>${nav(e)}</header><main class="fil"><div class="fil-i">${FIL[e]}</div></main>`
    + (e === 'dev' ? `<aside class="code">${CODE}</aside><button class="code-ferme" data-va="code">${I.code}<span>3 fichiers</span></button>` : '')
    + (e === 'grand' ? `<div class="volets">${VOLETS.map(([k, n]) => `<button data-va="volet" class="v-${k}">${I[k]}<span>${n}</span></button>`).join('')}</div>` : '')
    + (e === 'dev' && style === 'iris' ? '<div class="compte"><b>18<small>/24</small></b><span>essais passés</span></div>' : '')
    + `<aside class="volet">${VOLET}</aside>${saisie(e)}</div>`;
}

export function monter(hote, { style = 'projection', ecran = 'grand', moment = 'attend', volet = false, densite = 1, va = () => {} } = {}) {
  hote.innerHTML = gabarit(style, ecran, { volet });
  const racine = hote.firstElementChild, canvas = racine.querySelector('.scene'), def = STYLES[style];
  const f = racine.querySelector('.fil'); if (f) f.scrollTop = 1e6;
  const vue = def.scene(canvas, ecran, style === 'essaim' ? CADRE[ecran] ?? null : null), c = def.cadres[ecran] ?? {};
  vue.S.cadrer(c); vue.S.taille(canvas.clientWidth, canvas.clientHeight, densite); vue.volet = volet;
  const M = creerMoments(moment); let debutPense = 0, dernier = moment, lisse = 0;
  const dits = racine.querySelector('.dits'), rep = racine.querySelector('.reperes'), traits = racine.querySelector('.traits'); const E = [];
  const ecrire = () => { if (dits) { dits.children[0].textContent = DITS[M.moment][0]; dits.children[1].textContent = DITS[M.moment][1]; } racine.dataset.moment = M.moment; }; ecrire();
  const basculer = (x) => { racine.classList.toggle('volet-ouvert', x); vue.volet = racine.classList.contains('volet-ouvert'); };
  racine.addEventListener('click', (x) => { const b = x.target.closest('button'); if (!b) return; const v = b.dataset.va; if (v === 'volet') basculer(); else if (v === 'code') racine.classList.toggle('sans-code'); else if (v) va(v); });
  return {
    racine, M, vue, basculer,
    vers(m) { M.vers(m); ecrire(); },
    d_un_coup(m) { M.d_un_coup(m); ecrire(); },
    image(t, dt, voixVraie = null) {
      M.avancer(dt); if (M.moment !== dernier) { dernier = M.moment; if (dernier === 'reflechit') debutPense = t; }
      const parle = M.moment === 'parle' || M.moment === 'ecoute', voix = voixVraie ?? (parle ? voixInventee(t, M.moment === 'ecoute' ? 1 : 0) : 0);
      // La lumière suit la voix en douceur, jamais par éclats : pas de clignotement rapide sur un grand écran.
      lisse += (voix - lisse) * (1 - Math.exp(-dt * (voix > lisse ? 9 : 3.2)));
      vue.image({ t, dt, w: M.poids, voix: lisse, depuis: t - debutPense });
      const cache = racine.classList.contains('volet-ouvert') ? 0 : 1;
      vue.reperes().forEach((r, i) => {
        if (!E[i]) { const s = document.createElement('span'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); rep.append(s); traits.append(p); E[i] = { s, p }; }
        const { s, p } = E[i], fo = Math.max(0, Math.min(1, r.force)) * cache; const html = `<b>${r.nom}</b><i>${r.detail}</i>`; if (s.dataset.h !== html) { s.dataset.h = html; s.innerHTML = html; }
        const L = s.offsetWidth, g = r.dx < 0; let x = r.x + r.dx, y = Math.max(ecran === 'dev' ? 520 : 96, r.y + r.dy); const large = racine.clientWidth; if (!g) x = Math.min(x, large - L - 14); else x = Math.max(x, L + 14);
        s.style.transform = `translate(${(g ? x - L : x).toFixed(1)}px,${(y - s.offsetHeight / 2).toFixed(1)}px)`; s.style.opacity = fo; s.classList.toggle('amb', !!r.amb); s.classList.toggle('g', g);
        const co = r.x + Math.sign(r.dx) * Math.min(Math.abs(r.dy), Math.abs(x - r.x) * 0.8); p.setAttribute('d', `M${r.x - 3} ${r.y}a3 3 0 1 0 6 0a3 3 0 1 0-6 0M${r.x} ${r.y}L${co} ${y}H${x + (g ? 8 : -8)}`); p.style.opacity = fo * 0.9; p.classList.toggle('amb', !!r.amb);
      });
    },
    jeter() { vue.S.jeter(); hote.textContent = ''; },
  };
}
