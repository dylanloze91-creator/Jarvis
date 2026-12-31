/** Qui est au bureau, et où. L'équipe vient des réglages, les places du plan ; les allures sont dessinées ici. */
import { groupe, boite, mat, lueur, THREE } from './outils.js';
import { humain, jarvis } from './personnages.js';
import { bureau, chaise, halo } from './decor.js';
import { panneau, projecteur, globe } from './hologrammes.js';

const ALLURES = {
  senior: {
    genre: 'code', teinte: '#f0a840',
    taille: 1.1, carrure: 1.08, peau: '#dd935f', cheveux: '#33211a', sourcils: '#2a1b14', arc: 0.06,
    yeux: '#3a2618', barbe: '#3b271d', coiffure: 'court', lunettes: false,
    haut: '#b2503a', col: '#e7e1d4', veste: null, capuche: true, bas: '#2b3446', chaussures: '#d9d4cb', phase: 0.3,
  },
  testeur: {
    genre: 'liste', teinte: '#5fdc8c',
    taille: 0.94, carrure: 0.9, peau: '#9c5f3b', cheveux: '#14100f', sourcils: '#14100f', arc: 0.14,
    yeux: '#1e130c', coiffure: 'boucles', lunettes: true,
    haut: '#2f7f63', col: '#e9e4da', veste: null, bas: '#3b3f4d', chaussures: '#e3b04b', phase: 1.9,
  },
  verificateur: {
    genre: 'courbe', teinte: '#b79cff',
    taille: 1.0, carrure: 0.93, peau: '#f0ac80', cheveux: '#b0572a', sourcils: '#8a4320', arc: 0.1,
    yeux: '#2f6b5a', coiffure: 'chignon', lunettes: false, casque: true,
    haut: '#6b56a8', col: '#e7e1d4', veste: '#2b2540', bas: '#20242f', chaussures: '#20242f', phase: 3.2,
  },
  correcteur: {
    genre: 'liste', teinte: '#ff86a6',
    taille: 1.06, carrure: 0.86, peau: '#74452c', cheveux: '#17110f', sourcils: '#17110f', arc: 0.16,
    yeux: '#1a100a', coiffure: 'tresses', lunettes: false, boucles: true,
    haut: '#ece4d6', col: '#c9486a', veste: '#c9486a', bas: '#31425f', chaussures: '#c9486a', phase: 2.6,
  },
  batisseur: {
    genre: 'courbe', teinte: '#3fd9cf',
    taille: 0.97, carrure: 1.14, peau: '#eeb48c', cheveux: '#8d8a86', sourcils: '#77736e', arc: 0.03,
    yeux: '#3f6f94', barbe: '#9a9690', coiffure: 'bonnet', lunettes: true,
    haut: '#23707a', col: '#e9dcc0', veste: null, bas: '#4a3b30', chaussures: '#8a5a34', phase: 5.1,
  },
  // le chef d'atelier : cheveux gris tirés en chignon, lunettes, un haut jaune qu'on repère aussi de dos
  chef: {
    genre: 'liste', teinte: '#ff9d3c',
    taille: 1.02, carrure: 0.98, peau: '#c98556', cheveux: '#c9c5bf', sourcils: '#8f8a83', arc: 0.05,
    yeux: '#2f2118', coiffure: 'chignon', lunettes: true,
    haut: '#f2bd1d', col: '#26324a', veste: '#26324a', bas: '#26324a', chaussures: '#1d2026', phase: 0.9,
  },
};

/** Quelqu'un dont l'allure n'est pas décrite : un mélange à lui, sa coiffure et ses couleurs changent d'une place à la suivante. */
function allureNeuve(cle, rang) {
  let g = 7;
  for (const c of cle) g = Math.imul(g ^ c.codePointAt(0), 0x5bd1e995) >>> 0;
  g = (g ^ (g >>> 15)) >>> 0;
  const un = (liste, sel) => liste[(g >>> sel) % liste.length];
  const teintes = ['#e6dc5a', '#ff9f6b', '#8fb8ff', '#c6e86b', '#f28be0', '#d9b48a'];
  const cheveux = un(['#221712', '#6a4025', '#c79a52', '#3d3a3a', '#8f3b22'], 3);
  return {
    genre: un(['code', 'liste', 'courbe'], 1), teinte: teintes[rang % teintes.length],
    taille: 0.94 + ((g >>> 5) % 17) / 100, carrure: 0.88 + ((g >>> 7) % 25) / 100, peau: un(['#f0b48c', '#c98556', '#8a5535', '#dd935f', '#5f3a26'], 9),
    cheveux, sourcils: cheveux, arc: 0.04 + ((g >>> 4) % 10) / 100, yeux: un(['#3a2618', '#2f6b5a', '#3f6f94'], 6),
    coiffure: ['boucles', 'chignon', 'court', 'tresses', 'bonnet'][rang % 5], lunettes: (g >>> 13) % 2 === 0,
    haut: ['#3d6fa8', '#a8763d', '#7a3d5e', '#6d8f3a', '#40464f', '#b59a3a'][rang % 6], col: '#e7e1d4', veste: un([null, '#2f3a4d', '#5a3a2a'], 16),
    bas: un(['#2b3446', '#4a4038', '#23262e'], 18), chaussures: un(['#d9d4cb', '#7a4a2a', '#20242f'], 20), phase: (g % 60) / 10,
  };
}

function hologrammes(g, genre, graine) {
  projecteur(g, 0, 0.805, 0.9);
  return [
    panneau(g, genre, graine, 0.8, -0.98, 1.32, 0.8, Math.PI - 0.62, 1),
    panneau(g, genre === 'code' ? 'liste' : 'code', graine + 9, 0.66, 0.98, 1.25, 0.78, Math.PI + 0.62, 1),
    panneau(g, 'courbe', graine + 17, 0.42, 0.0, 1.0, 1.12, Math.PI, 0.5),
  ];
}

/** Assoit chacun à la place du même rang (`occupants`, dans l'ordre du plan). */
export function equipe(scene, occupants, plan) {
  const postes = {};
  for (const [n, m] of occupants.entries()) {
    const { x, z, ry } = plan.PLACES[n];
    const vide = m.allure === 'vide';
    const desk = bureau(scene, x, z, ry, n, m.libre);
    const commun = { nom: m.nom, poste: m.poste, chef: m.chef === true, libre: m.libre === true, x, z, ry };
    if (vide) {
      // le bureau attend ; pour une place libre, la chaise est rangée dessous
      const s = m.libre ? { ...depuisBureau(desk, 0, 0.12), ry } : { x: x - 0.25, z: z - 0.3, ry: ry + 0.7 };
      chaise(scene, s.x, s.z, s.ry);
      if (!m.libre) boite(groupe(desk, 0, 0.79, 0.75, Math.PI), 0.34, 0.1, 0.04, mat('#c9a06a', { metalness: 0.6, roughness: 0.35 }), 0, 0.05, 0, 0.012);
      const anneau = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.54, 64, 1), lueur('#3aa0ff', 1.2));
      anneau.rotation.x = -Math.PI / 2;
      const c = depuisBureau(desk, 0, -0.05);
      anneau.position.set(c.x, 0.012, c.z);
      scene.add(anneau);
      postes[m.cle] = { ...commun, teinte: '#7b8aa3', ancre: [c.x, 1.2, c.z], vide: true };
      continue;
    }
    const centre = depuisBureau(desk, 0, 0.45);
    halo(scene, centre.x, centre.z, 1.5, '#ff9a3c', 0.11);
    const robot = m.allure === 'robot';
    chaise(scene, x, z, ry, robot ? 0.53 : 0.5);
    const fiche = robot ? { genre: 'code', teinte: '#3aa0ff' } : (ALLURES[m.allure] ?? allureNeuve(m.cle, m.rang ?? n));
    const p = robot ? jarvis(scene, x, z, ry, true) : humain(scene, { ...fiche, assis: true }, x, z, ry);
    const ecrans = hologrammes(desk, fiche.genre, 5 + n * 31);
    const allumes = ecrans.map((e) => e.material.opacity);
    postes[m.cle] = {
      ...commun, robot, teinte: fiche.teinte, perso: p,
      /** Des nouvelles récentes : ses écrans brillent, et il tape s'il est à son bureau. Sinon : mains posées, écrans en veille. */
      vivre(actif, assisIci = true) {
        p.userData.vie.frappe = actif && assisIci;
        ecrans.forEach((e, i) => (e.material.opacity = allumes[i] * (actif && assisIci ? 1 : 0.28)));
      },
    };
  }
  globe(scene, plan.TABLE.x, 1.42, plan.TABLE.z);
  return postes;
}

function depuisBureau(desk, dx, dz) {
  const { x, z } = desk.localToWorld(new THREE.Vector3(dx, 0, dz));
  return { x, z };
}
