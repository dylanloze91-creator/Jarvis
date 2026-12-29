/** Qui est au bureau, et où. Les noms et les places viennent des réglages ; les allures sont dessinées ici. */
import { groupe, boite, mat, lueur, THREE } from './outils.js';
import { humain, jarvis } from './personnages.js';
import { bureau, chaise, lampe, halo } from './decor.js';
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
};

const PLACES = {
  fond: { x: -3.9, z: -3.3, ry: 0.55 },
  droite: { x: 1.15, z: -4.05, ry: 0.3 },
  gauche: { x: -4.25, z: 2.15, ry: 1.2 },
  'avant-droite': { x: 3.9, z: -0.75, ry: 0.2 },
  avant: { x: 1.9, z: 3.5, ry: 0.35 },
};

function hologrammes(g, genre, graine) {
  projecteur(g, 0, 0.805, 0.9);
  return [
    panneau(g, genre, graine, 0.8, -0.98, 1.32, 0.8, Math.PI - 0.62, 1),
    panneau(g, genre === 'code' ? 'liste' : 'code', graine + 9, 0.66, 0.98, 1.25, 0.78, Math.PI + 0.62, 1),
    panneau(g, 'courbe', graine + 17, 0.42, 0.0, 1.0, 1.12, Math.PI, 0.5),
  ];
}

/** Assoit chacun à sa place. Quelqu'un sans place connue reste dans la liste, sans personnage. */
export function equipe(scene, membres) {
  const postes = {};
  let n = 0;
  for (const m of membres) {
    const place = PLACES[m.place];
    if (!place || Object.values(postes).some((p) => p.place === m.place)) continue;
    const { x, z, ry } = place;
    const vide = m.allure === 'vide';
    const desk = bureau(scene, x, z, ry, n);
    const centre = desk.localToWorld(new THREE.Vector3(0, 0, 0.45));
    halo(scene, centre.x, centre.z, 1.5, '#ff9a3c', 0.11);
    const pied = desk.localToWorld(new THREE.Vector3(m.place === 'avant' ? 1.35 : -1.4, 0, -0.75));
    lampe(scene, pied.x, pied.z);

    if (vide) {
      // place vide : la chaise est tirée, le bureau attend
      chaise(scene, x - 0.25, z - 0.3, ry + 0.7);
      const plaque = groupe(desk, 0, 0.79, 0.75, Math.PI);
      boite(plaque, 0.34, 0.1, 0.04, mat('#c9a06a', { metalness: 0.6, roughness: 0.35 }), 0, 0.05, 0, 0.012);
      const anneau = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.54, 64, 1), lueur('#3aa0ff', 1.2));
      anneau.rotation.x = -Math.PI / 2;
      const c = desk.localToWorld(new THREE.Vector3(0, 0, -0.05));
      anneau.position.set(c.x, 0.012, c.z);
      scene.add(anneau);
      postes[m.cle] = { place: m.place, teinte: '#7b8aa3', ancre: [c.x, 1.55, c.z], x: c.x, z: c.z, vide: true };
      n++;
      continue;
    }

    const robot = m.allure === 'robot';
    chaise(scene, x, z, ry, robot ? 0.53 : 0.5);
    const fiche = robot ? { genre: 'code', teinte: '#3aa0ff' } : (ALLURES[m.allure] ?? ALLURES.senior);
    const p = robot ? jarvis(scene, x, z, ry, true) : humain(scene, { ...fiche, assis: true }, x, z, ry);
    const ecrans = hologrammes(desk, fiche.genre, 5 + n * 31);
    const allumes = ecrans.map((e) => e.material.opacity);
    postes[m.cle] = {
      place: m.place, teinte: fiche.teinte, ancre: [x, p.userData.hauteur + 0.24, z], x, z, ry,
      /** Des nouvelles récentes : il tape, ses écrans brillent. Sinon il est là, au repos, écrans en veille. */
      vivre(actif) {
        p.userData.vie.frappe = actif;
        ecrans.forEach((e, i) => (e.material.opacity = allumes[i] * (actif ? 1 : 0.28)));
      },
    };
    n++;
  }
  globe(scene, -0.1, 1.42, 0.1);
  return postes;
}
