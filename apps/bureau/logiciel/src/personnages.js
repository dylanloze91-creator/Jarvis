import { THREE, mat, lueur, boite, boule, cylindre, maille, membre, membreMobile, tendre, groupe } from './outils.js';
import { poseDe } from './pose.js';

export const vivants = [];

function cheveux(tete, style, couleur) {
  const m = mat(couleur, { roughness: 0.55 });
  const calotte = (r, fin, y = 0.012, z = -0.012) => {
    const g = maille(new THREE.SphereGeometry(r, 36, 24, 0, Math.PI * 2, 0, fin), m, tete, 0, y, z);
    g.rotation.x = -0.42;
    return g;
  };
  if (style === 'chignon') {
    calotte(0.152, 1.6);
    boule(tete, 0.072, m, 0, 0.13, -0.1);
    membre(tete, [-0.135, 0.06, 0.02], [-0.13, -0.07, 0.03], 0.028, 0.012, m);
    membre(tete, [0.135, 0.06, 0.02], [0.13, -0.07, 0.03], 0.028, 0.012, m);
    boule(tete, 0.06, m, 0.05, 0.115, 0.085, [1.7, 0.6, 0.9]).rotation.z = -0.25;
  } else if (style === 'court') {
    calotte(0.151, 1.45);
    for (let i = 0; i < 5; i++) {
      const b = boule(tete, 0.045, m, -0.085 + i * 0.043, 0.128, 0.065, [1, 0.75, 1.3]);
      b.rotation.set(-0.3, 0, 0.35);
    }
  } else if (style === 'tresses') {
    // tirés en arrière, trois longues tresses finies par une perle
    calotte(0.15, 1.5);
    boule(tete, 0.06, m, 0, 0.045, -0.135);
    for (const [i, c] of [-1, 0, 1].entries()) {
      let y = 0.01;
      for (let n = 0; n < 7; n++) {
        boule(tete, 0.031 - n * 0.0022, m, c * (0.05 + n * 0.009), y, -0.155 - Math.sin(n / 2.2) * 0.02, [1, 0.95, 1]);
        y -= 0.046;
      }
      boule(tete, 0.017, mat('#e8b64a', { metalness: 0.7, roughness: 0.3 }), c * 0.113, y + 0.012, -0.153 + (i % 2) * 0.004);
    }
  } else if (style === 'bonnet') {
    const laine = mat('#d2703a', { roughness: 0.95 });
    const bord = maille(new THREE.TorusGeometry(0.139, 0.026, 12, 40), laine, tete, 0, 0.062, -0.012);
    bord.rotation.x = Math.PI / 2 - 0.16;
    const dome = maille(new THREE.SphereGeometry(0.15, 36, 20, 0, Math.PI * 2, 0, 1.45), laine, tete, 0, 0.062, -0.018);
    dome.scale.y = 0.95;
    dome.rotation.x = -0.16;
    boule(tete, 0.036, mat('#e7e1d4', { roughness: 1 }), 0, 0.215, -0.05);
    for (const c of [-1, 1]) boule(tete, 0.035, m, c * 0.128, 0.01, -0.025, [0.5, 1.2, 1]);
    boule(tete, 0.07, m, 0, 0.0, -0.095, [1.5, 0.9, 0.7]);
  } else {
    // boucles
    calotte(0.148, 1.5);
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const h = 1 - (i / 46) * 1.05;
      const r = Math.sqrt(Math.max(0, 1 - h * h));
      const z = Math.sin(a) * r;
      if (z > 0.45 && h < 0.62) continue;
      boule(tete, 0.05, m, Math.cos(a) * r * 0.14, h * 0.14 + 0.02, z * 0.14 - 0.012);
    }
  }
}

function visage(tete, o) {
  const peau = mat(o.peau, { roughness: 0.55 });
  boule(tete, 0.14, peau, 0, 0, 0, [0.95, 1.08, 1]);
  boule(tete, 0.09, peau, 0, -0.075, 0.035, [1.08, 0.88, 0.95]); // menton
  boule(tete, 0.019, peau, 0, -0.02, 0.136, [0.85, 1.5, 1]); // nez
  const iris = mat(o.yeux, { roughness: 0.15 });
  for (const c of [-1, 1]) {
    boule(tete, 0.019, iris, c * 0.052, 0.01, 0.124, [0.9, 1.3, 0.6]);
    boule(tete, 0.0035, lueur('#ffffff', 0.4), c * 0.047, 0.019, 0.1345);
    const s = boite(tete, 0.056, 0.011, 0.02, mat(o.sourcils), c * 0.053, 0.053, 0.133, 0.005);
    s.rotation.z = -c * o.arc;
    boule(tete, 0.03, peau, c * 0.14, -0.005, -0.005, [0.5, 1, 0.8]); // oreilles
  }
  const bouche = maille(
    new THREE.TorusGeometry(0.03, 0.0055, 8, 24, Math.PI * 0.75),
    mat('#8e4a44'),
    tete,
    0,
    -0.058,
    0.126,
  );
  bouche.rotation.z = Math.PI * 1.125;
  if (o.barbe) {
    const b = mat(o.barbe, { roughness: 0.9 });
    for (let i = 0; i <= 14; i++) {
      const a = -1.35 + (i / 14) * 2.7;
      boule(tete, 0.032, b, Math.sin(a) * 0.112, -0.088 - Math.cos(a) * 0.022, Math.cos(a) * 0.098);
    }
    boite(tete, 0.066, 0.013, 0.018, b, 0, -0.047, 0.127, 0.006);
  }
  if (o.boucles) for (const c of [-1, 1]) boule(tete, 0.014, mat('#e8b64a', { metalness: 0.7, roughness: 0.3 }), c * 0.146, -0.04, 0.004);
  if (o.lunettes) {
    const m = mat('#1b1e24', { metalness: 0.6, roughness: 0.3 });
    for (const c of [-1, 1]) {
      maille(new THREE.TorusGeometry(0.039, 0.006, 8, 28), m, tete, c * 0.054, 0.012, 0.15);
      membre(tete, [c * 0.093, 0.016, 0.145], [c * 0.142, 0.02, 0.01], 0.005, 0.005, m);
    }
    boite(tete, 0.032, 0.008, 0.008, m, 0, 0.022, 0.155);
  }
}

/**
 * Un humain stylisé. Origine au sol, regarde vers +z.
 * o : taille (échelle), carrure, couleurs, coiffure ; assis : au bureau, les mains au clavier.
 */
export function humain(parent, o, x, z, ry) {
  const g = groupe(parent, x, 0, z, ry);
  const corps = groupe(g);
  corps.scale.setScalar(o.taille);
  const k = o.carrure;
  const haut = mat(o.haut, { roughness: 0.85 });
  const bas = mat(o.bas, { roughness: 0.8 });
  const peau = mat(o.peau, { roughness: 0.55 });
  const chaussure = mat(o.chaussures, { roughness: 0.5 });
  const assis = o.assis;
  const mesures = {
    assis: { hanche: 0.58, genou: [0.14, 0.58, 0.42], pied: [0.15, 0.1, 0.46], coude: [0.245 * k, 0.215, 0.11], main: [0.12, 0.23, 0.37] },
    debout: { hanche: 0.94, genou: [0.11, 0.52, 0.015], pied: [0.125, 0.1, 0], coude: [0.235 * k, 0.17, 0], main: [0.25 * k, -0.08, 0.05] },
    hancheX: 0.1 * k,
  };
  const pose = poseDe(mesures, { debout: assis ? 0 : 1 });
  const { hanche } = pose;
  const suivre = []; // ce qui se replace quand la pose change

  for (const [i, c] of [-1, 1].entries()) {
    const { h, genou, pied } = pose.jambes[i];
    const cuisse = membreMobile(corps, h, genou, 0.093 * k, 0.07 * k, bas);
    const mollet = membreMobile(corps, genou, pied, 0.07 * k, 0.052 * k, bas);
    const soulier = boite(corps, 0.12, 0.095, 0.25, chaussure, c * 0.1, 0.05, 0, 0.045);
    const placer = (p) => {
      const j = p.jambes[i];
      cuisse(j.h, j.genou);
      mollet(j.genou, j.pied);
      soulier.position.set(j.pied[0], j.pied[1] - 0.05, j.pied[2] + 0.055);
    };
    placer(pose);
    suivre.push(placer);
  }
  const bassin = boule(corps, 0.15 * k, bas, 0, hanche + 0.01, 0, [1.15, 0.72, 0.85]);
  suivre.push((p) => (bassin.position.y = p.hanche + 0.01));

  const buste = groupe(corps, 0, hanche, 0);
  const profil = [
    [0.128, 0.02], [0.138, 0.12], [0.162, 0.27], [0.176, 0.39], [0.158, 0.47], [0.085, 0.525], [0.05, 0.54],
  ].map(([r, y]) => new THREE.Vector2(r * k, y));
  const torse = maille(new THREE.LatheGeometry(profil, 36), haut, buste);
  torse.scale.z = 0.72;
  maille(new THREE.TorusGeometry(0.055, 0.017, 10, 28), mat(o.col), buste, 0, 0.535, 0).rotation.x =
    Math.PI / 2;
  if (o.veste) {
    // gilet ouvert : deux pans sur un tee-shirt
    boite(buste, 0.075 * k, 0.36, 0.02, mat(o.col), 0, 0.27, 0.113 * k, 0.01);
    for (const c of [-1, 1]) {
      const pan = boite(buste, 0.018, 0.37, 0.022, mat(o.veste), c * 0.047 * k, 0.27, 0.122 * k, 0.008);
      pan.rotation.z = -c * 0.035;
    }
  }
  if (o.capuche) boule(buste, 0.12, haut, 0, 0.49, -0.1, [1.15, 0.7, 0.7]);

  const bras = [];
  for (const [i, c] of [-1, 1].entries()) {
    const epaule = [c * 0.19 * k, 0.45, 0];
    const { coude, main } = pose.bras[i];
    const a = groupe(buste);
    const haut2 = membreMobile(a, epaule, coude, 0.065 * k, 0.047 * k, haut);
    const avant = membreMobile(a, coude, main, 0.047 * k, 0.034, o.mancheCourte ? peau : haut);
    const paume = boule(a, 0.043, peau, main[0], main[1], main[2] + 0.022, [0.95, 0.65, 1.25]);
    suivre.push((p) => {
      const b = p.bras[i];
      haut2(epaule, b.coude);
      avant(b.coude, b.main);
      paume.position.set(b.main[0], b.main[1], b.main[2] + 0.022);
    });
    bras.push(a);
  }

  cylindre(buste, 0.047, 0.054, 0.1, peau, 0, 0.565, 0);
  const tete = groupe(buste, 0, 0.735, 0.01);
  tete.scale.setScalar(1.04);
  visage(tete, o);
  cheveux(tete, o.coiffure, o.cheveux);
  if (o.casque) {
    const m = mat('#20242d', { roughness: 0.4, metalness: 0.4 });
    const arc = maille(new THREE.TorusGeometry(0.162, 0.014, 10, 40, Math.PI), m, buste, 0, 0.55, 0);
    arc.rotation.set(Math.PI / 2 + 0.2, 0, 0);
    arc.scale.set(0.8, 0.9, 1);
    for (const c of [-1, 1]) cylindre(buste, 0.048, 0.048, 0.045, m, c * 0.11, 0.55, 0.075).rotation.x = 1.2;
  }

  vivant(g, { buste, tete, bras, phase: o.phase, assis, mesures, suivre, pose, taille: o.taille, tetes: 0.99 });
  return g;
}

/** Ce qu'il faut pour le faire vivre : respirer, taper, et changer de pose (`poser`). */
function vivant(g, { buste, tete, bras, phase, assis, mesures, suivre, pose, taille, tetes }) {
  const vie = {
    buste, tete, bras, phase, frappe: assis, regard: 0, y: pose.hanche, taille,
    poser(etat) {
      const p = poseDe(mesures, etat);
      vie.y = p.hanche;
      for (const f of suivre) f(p);
      g.userData.hauteur = (p.hanche + tetes) * taille;
    },
  };
  g.userData.vie = vie;
  g.userData.hauteur = (pose.hanche + tetes) * taille;
  vivants.push(vie);
}

/** Jarvis : armure en blocs, graphite, lumières bleues. Dessin à nous. */
export function jarvis(parent, x, z, ry, assis = false) {
  const g = groupe(parent, x, 0, z, ry);
  const armure = mat('#5d6878', { metalness: 0.5, roughness: 0.47, envMapIntensity: 3.2 });
  const sombre = mat('#353c49', { metalness: 0.55, roughness: 0.45, envMapIntensity: 2.6 });
  const joint = mat('#181c24', { metalness: 0.4, roughness: 0.6, envMapIntensity: 2 });
  const bleu = lueur('#1e86ff', 2.6);
  const mesures = {
    assis: { hanche: 0.62, genou: [0.16, 0.62, 0.43], pied: [0.17, 0.14, 0.47], coude: [0.37, 0.22, 0.12], main: [0.18, 0.21, 0.38] },
    debout: { hanche: 0.98, genou: [0.15, 0.54, 0.02], pied: [0.17, 0.13, 0], coude: [0.37, 0.18, 0], main: [0.39, -0.09, 0.05] },
    hancheX: 0.13,
  };
  const pose = poseDe(mesures, { debout: assis ? 0 : 1 });
  const { hanche } = pose;
  const suivre = [];
  /** Une pièce qui garde son écart avec une articulation. */
  const accrocher = (piece, lire) => {
    const [x, y, z] = lire(pose);
    const e = [piece.position.x - x, piece.position.y - y, piece.position.z - z];
    suivre.push((p) => {
      const q = lire(p);
      piece.position.set(q[0] + e[0], q[1] + e[1], q[2] + e[2]);
    });
  };

  const bloc = (p, a, b, l, pr, m) => {
    // un bloc tendu entre deux points
    const h = groupe(p);
    const long = new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b));
    boite(h, l, long * 0.86, pr, m, 0, 0, 0, 0.028);
    h.userData.tendre = (a2, b2) => tendre(h, a2, b2, long, -1);
    h.userData.tendre(a, b);
    return h;
  };

  for (const [i, c] of [-1, 1].entries()) {
    const { h, genou, pied } = pose.jambes[i];
    const cuisse = bloc(g, h, genou, 0.16, 0.17, sombre);
    const plaque = boite(cuisse, 0.12, 0.2, 0.04, armure, 0, 0, assis ? -0.09 : 0.09, 0.015);
    const tibia = bloc(g, genou, pied, 0.17, 0.19, armure);
    boite(tibia, 0.028, 0.2, 0.02, bleu, c * 0.035, 0.02, 0.097, 0.008);
    const auGenou = (p) => p.jambes[i].genou;
    const auPied = (p) => p.jambes[i].semelle;
    accrocher(boite(g, 0.13, 0.13, 0.13, joint, ...genou, 0.03), auGenou);
    accrocher(boite(g, 0.15, 0.09, 0.17, armure, genou[0], genou[1] + 0.01, genou[2] + 0.055, 0.025), auGenou);
    accrocher(boite(g, 0.19, 0.12, 0.31, sombre, pied[0], 0.063, pied[2] + 0.06, 0.035), auPied);
    accrocher(boite(g, 0.195, 0.025, 0.1, armure, pied[0], 0.128, pied[2] + 0.14, 0.008), auPied);
    suivre.push((p) => {
      const j = p.jambes[i];
      cuisse.userData.tendre(j.h, j.genou);
      tibia.userData.tendre(j.genou, j.pied);
      plaque.position.z = p.debout > 0.5 ? 0.09 : -0.09;
    });
  }
  const auBassin = (p) => [0, p.hanche, 0];
  accrocher(boite(g, 0.34, 0.14, 0.21, joint, 0, hanche + 0.01, 0, 0.035), auBassin);
  accrocher(boite(g, 0.14, 0.13, 0.05, armure, 0, hanche - 0.01, 0.11, 0.02), auBassin);
  for (const c of [-1, 1]) accrocher(boite(g, 0.09, 0.17, 0.23, armure, c * 0.2, hanche, 0, 0.025), auBassin);

  const buste = groupe(g, 0, hanche, 0);
  boite(buste, 0.25, 0.17, 0.17, joint, 0, 0.14, 0, 0.04);
  for (let i = 0; i < 2; i++) boite(buste, 0.19, 0.05, 0.04, sombre, 0, 0.11 + i * 0.065, 0.085, 0.012);
  boite(buste, 0.46, 0.31, 0.27, armure, 0, 0.37, 0, 0.055);
  boite(buste, 0.34, 0.1, 0.28, sombre, 0, 0.25, 0.005, 0.03);
  for (const c of [-1, 1]) {
    const plaque = boite(buste, 0.19, 0.17, 0.05, armure, c * 0.108, 0.415, 0.137, 0.022);
    plaque.rotation.y = c * 0.13;
    boite(buste, 0.11, 0.017, 0.012, bleu, c * 0.115, 0.3, 0.152, 0.005).rotation.z = c * 0.3;
  }
  boite(buste, 0.036, 0.19, 0.02, bleu, 0, 0.385, 0.162, 0.008); // la fente du boîtier
  boite(buste, 0.3, 0.26, 0.12, sombre, 0, 0.37, -0.16, 0.035); // dos
  boite(buste, 0.035, 0.16, 0.012, bleu, 0, 0.37, -0.222, 0.005);
  boite(buste, 0.22, 0.05, 0.19, joint, 0, 0.545, 0, 0.018);

  const bras = [];
  for (const [i, c] of [-1, 1].entries()) {
    const epaule = [c * 0.32, 0.46, 0];
    const { coude, main } = pose.bras[i];
    const a = groupe(buste);
    boite(a, 0.19, 0.16, 0.23, armure, c * 0.33, 0.49, 0, 0.045);
    boite(a, 0.12, 0.02, 0.236, bleu, c * 0.34, 0.435, 0, 0.006);
    boite(a, 0.09, 0.09, 0.1, joint, c * 0.25, 0.46, 0, 0.025);
    const haut = bloc(a, epaule, coude, 0.11, 0.12, sombre);
    accrocher(boite(a, 0.1, 0.1, 0.1, joint, ...coude, 0.03), (p) => p.bras[i].coude);
    const avant = bloc(a, coude, main, 0.14, 0.15, armure);
    boite(avant, 0.012, 0.13, 0.03, bleu, c * 0.072, 0, 0, 0.004);
    const aMain = (p) => p.bras[i].main;
    accrocher(boite(a, 0.1, 0.075, 0.12, sombre, main[0], main[1], main[2] + 0.02, 0.022), aMain);
    for (let d = -1; d <= 1; d++)
      accrocher(boite(a, 0.024, 0.028, 0.07, joint, main[0] + d * 0.03, main[1] - 0.015, main[2] + 0.1, 0.008), aMain);
    suivre.push((p) => {
      haut.userData.tendre(epaule, p.bras[i].coude);
      avant.userData.tendre(p.bras[i].coude, p.bras[i].main);
    });
    bras.push(a);
  }

  boite(buste, 0.1, 0.09, 0.1, joint, 0, 0.59, 0, 0.02);
  const tete = groupe(buste, 0, 0.75, 0.01);
  boite(tete, 0.29, 0.27, 0.27, armure, 0, 0, 0, 0.065);
  boite(tete, 0.25, 0.17, 0.05, joint, 0, -0.01, 0.125, 0.022);
  boite(tete, 0.205, 0.038, 0.014, lueur('#46b4ff', 3.4), 0, 0.012, 0.153, 0.012); // visière
  boite(tete, 0.07, 0.008, 0.01, lueur('#1e86ff', 1.2), 0, -0.055, 0.152, 0.003);
  boite(tete, 0.17, 0.07, 0.07, sombre, 0, -0.125, 0.095, 0.022); // mâchoire
  boite(tete, 0.09, 0.035, 0.24, sombre, 0, 0.147, -0.005, 0.012);
  for (const c of [-1, 1]) {
    boite(tete, 0.055, 0.13, 0.12, sombre, c * 0.165, -0.005, -0.01, 0.018);
    boite(tete, 0.008, 0.07, 0.022, bleu, c * 0.196, -0.005, -0.01, 0.003);
  }

  vivant(g, { buste, tete, bras, phase: 4.1, assis, mesures, suivre, pose, taille: 1, tetes: 0.95 });
  return g;
}

export function animer(t) {
  for (const v of vivants) {
    v.buste.position.y = v.y + Math.sin(t * 1.6 + v.phase) * 0.004;
    v.tete.rotation.y = v.regard + Math.sin(t * 0.37 + v.phase * 2) * 0.12;
    v.bras.forEach((b, i) => {
      b.position.y = v.frappe ? Math.max(0, Math.sin(t * 9 + i * Math.PI + v.phase)) * 0.008 : 0;
    });
  }
}
