import { THREE, mat, lueur, boite, boule, cylindre, maille, membre, groupe, toile, hasard } from './outils.js';
import { bois, tissu, pierre } from './textures.js';

const H = 3.3;

// Un seul de chaque pour toute la pièce : son dessin est lourd.
const unique = (faire) => {
  let m = null;
  return () => (m ??= faire());
};
const bambou = unique(() => mat('#ffffff', { map: bois([30, 46, 52], 7, 11), roughness: 0.55 }));
const chene = unique(() => mat('#ffffff', { map: bois([28, 40, 40], 3, 23), roughness: 0.6 }));
const metal = () => mat('#1d2129', { metalness: 0.7, roughness: 0.4 });

function sol(scene, { L, P }) {
  const plancher = maille(
    new THREE.BoxGeometry(L, 0.3, P),
    mat('#ffffff', { map: bois([29, 40, 47], 16, 5, 1.4, 1.4), roughness: 0.48 }),
    scene, 0, -0.15, 0,
  );
  plancher.castShadow = false;
  boite(scene, L + 0.24, 0.34, P + 0.24, mat('#3a2a1e'), 0, -0.34, 0, 0.05);
}

/** Un mur vitré : soubassement, poteaux, traverse haute et vitres à peine visibles. */
function mur(scene, longueur, x, z, ry, travees) {
  const g = groupe(scene, x, 0, z, ry);
  const b = chene();
  boite(g, longueur, 0.42, 0.2, b, 0, 0.21, 0, 0.02);
  boite(g, longueur, 0.06, 0.27, bambou(), 0, 0.45, 0, 0.02);
  boite(g, longueur, 0.3, 0.24, b, 0, H - 0.15, 0, 0.03);
  const pas = longueur / travees;
  for (let i = 0; i <= travees; i++)
    boite(g, 0.19, H, 0.22, b, -longueur / 2 + i * pas, H / 2, 0, 0.025);
  const verre = new THREE.MeshStandardMaterial({
    color: '#86b8ff', roughness: 0.9, metalness: 0, transparent: true, opacity: 0.055, depthWrite: false,
  });
  for (let i = 0; i < travees; i++) {
    const cx = -longueur / 2 + (i + 0.5) * pas;
    const v = new THREE.Mesh(new THREE.PlaneGeometry(pas - 0.19, H - 0.75), verre);
    v.position.set(cx, (H + 0.15) / 2, 0);
    g.add(v);
    boite(g, 0.045, H - 0.75, 0.05, metal(), cx, (H + 0.15) / 2, 0);
    boite(g, pas, 0.045, 0.05, metal(), cx, H * 0.72, 0);
  }
  return g;
}

export function sapin(parent, x, y, z, h, graine) {
  const alea = hasard(graine);
  const g = groupe(parent, x, y, z, alea() * 6);
  cylindre(g, 0.05 * h, 0.07 * h, 0.3 * h, mat('#2b1d16'), 0, 0.15 * h, 0, 8);
  const vert = mat(['#173b36', '#1d463c', '#12302f'][Math.floor(alea() * 3)], { roughness: 1, flatShading: true });
  const neige = mat('#a9c2e8', { roughness: 0.9, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const r = h * (0.29 - i * 0.052);
    const hy = h * (0.3 + i * 0.18);
    maille(new THREE.ConeGeometry(r, h * 0.3, 9), vert, g, 0, hy, 0);
    maille(new THREE.ConeGeometry(r * 0.5, h * 0.13, 9), neige, g, 0, hy + h * 0.095, 0);
  }
}

/** La butte enneigée sur laquelle est posé le chalet, et la nuit autour. */
function dehors(scene, { L, P }) {
  const k = Math.max(1, (L + P) / 22.6); // la butte suit la pièce
  const neige = mat('#33466e', { roughness: 0.95 });
  const butte = maille(new THREE.CylinderGeometry(16.5 * k, 15.4 * k, 0.9, 96), neige, scene, -0.6, -0.97, -0.6);
  butte.castShadow = false;
  const alea = hasard(42);
  for (let i = 0; i < 46; i++) {
    // tas de neige, seulement derrière et sur les côtés
    const a = alea() * Math.PI * 2;
    const r = (8.8 + alea() * 3.4) * k;
    const x = -0.6 + Math.cos(a) * r;
    const z = -0.6 + Math.sin(a) * r;
    if ((Math.abs(x) < L / 2 + 0.8 && Math.abs(z) < P / 2 + 0.8) || x + z > 5) continue;
    boule(scene, 0.4 + alea() * 0.8, neige, x, -0.55, z, [1.4, 0.3, 1.2]).castShadow = false;
  }
  let n = 0;
  while (n < 64 * k * k) {
    const x = (-13 + alea() * 24) * k;
    const z = (-13 + alea() * 24) * k;
    const derriere = x < -L / 2 - 0.9 || z < -P / 2 - 0.9;
    const devant = x + z > 4; // rien devant la pièce
    if (!derriere || devant || Math.hypot(x + 0.6, z + 0.6) > 12.6 * k) continue;
    sapin(scene, x, -0.5, z, 1.3 + alea() * 2.1, 100 + n);
    n++;
  }
  for (const [x, z, h] of [[8.4, -6.4, 1.9], [9.3, -5.2, 1.3], [-6.2, 8.2, 1.7], [-5.1, 9.2, 1.2]])
    sapin(scene, x * k, -0.5, z * k, h, 300 + Math.round(x * 7));
}

/** Lampadaire : pied fin, abat-jour chaud. */
function lampe(scene, x, z) {
  cylindre(scene, 0.17, 0.19, 0.03, metal(), x, 0.015, z);
  cylindre(scene, 0.014, 0.014, 1.55, metal(), x, 0.79, z, 10);
  const abat = maille(
    new THREE.CylinderGeometry(0.15, 0.2, 0.3, 32, 1, true),
    mat('#3a2410', { emissive: '#ff9d45', emissiveIntensity: 0.85, side: THREE.DoubleSide, roughness: 0.9 }),
    scene, x, 1.68, z,
  );
  abat.castShadow = false;
}

export function chaise(parent, x, z, ry, assise = 0.5) {
  const g = groupe(parent, x, 0, z, ry);
  const t = mat('#2b3444', { roughness: 0.85 });
  boite(g, 0.5, 0.09, 0.48, t, 0, assise - 0.045, 0, 0.035);
  const dos = boite(g, 0.46, 0.56, 0.08, t, 0, assise + 0.36, -0.27, 0.035);
  dos.rotation.x = -0.1;
  boite(g, 0.07, 0.34, 0.04, metal(), 0, assise + 0.04, -0.28, 0.01);
  cylindre(g, 0.035, 0.035, assise - 0.1, metal(), 0, assise / 2, 0, 12);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    membre(g, [0, 0.085, 0], [Math.sin(a) * 0.3, 0.05, Math.cos(a) * 0.3], 0.025, 0.02, metal());
    boule(g, 0.032, metal(), Math.sin(a) * 0.3, 0.032, Math.cos(a) * 0.3);
  }
  return g;
}

export function plante(parent, x, z, taille, graine) {
  const alea = hasard(graine);
  const g = groupe(parent, x, 0, z);
  cylindre(g, 0.2 * taille, 0.15 * taille, 0.36 * taille, mat('#d9d4cb', { roughness: 0.5 }), 0, 0.18 * taille, 0);
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4;
    const h = 0.4 + alea() * 0.75;
    const r = 0.05 + alea() * 0.24;
    const f = boule(g, 0.1 * taille, mat(i % 3 ? '#2f7a54' : '#3f9466', { roughness: 0.7 }),
      Math.cos(a) * r * taille, h * taille, Math.sin(a) * r * taille, [0.55, 0.16, 1.25]);
    f.rotation.set(-0.5 - alea() * 0.6, -a + Math.PI / 2, 0, 'YXZ');
    membre(g, [0, 0.3 * taille, 0], [f.position.x, f.position.y, f.position.z], 0.008, 0.005, mat('#2c5a3e'));
  }
}

export function tasse(parent, x, y, z, couleur) {
  cylindre(parent, 0.042, 0.037, 0.095, mat(couleur, { roughness: 0.3 }), x, y + 0.048, z, 20);
  maille(new THREE.TorusGeometry(0.028, 0.008, 8, 20), mat(couleur, { roughness: 0.3 }), parent, x + 0.048, y + 0.05, z);
}

/** Un bureau, devant la personne (vers +z dans son repère). */
/** `nu` : une place libre, rangée, sans rien dessus que son clavier. */
export function bureau(parent, x, z, ry, graine, nu = false) {
  const g = groupe(parent, x, 0, z, ry);
  const alea = hasard(graine);
  boite(g, 1.75, 0.065, 0.78, bambou(), 0, 0.755, 0.68, 0.025);
  for (const c of [-1, 1]) {
    boite(g, 0.06, 0.72, 0.06, metal(), c * 0.79, 0.36, 0.4);
    boite(g, 0.06, 0.72, 0.06, metal(), c * 0.79, 0.36, 0.96);
    boite(g, 0.06, 0.05, 0.62, metal(), c * 0.79, 0.7, 0.68);
  }
  boite(g, 0.5, 0.022, 0.17, mat('#222833', { metalness: 0.5, roughness: 0.4 }), 0, 0.8, 0.43, 0.008);
  boite(g, 0.46, 0.006, 0.13, lueur('#2a7fe0', 0.55), 0, 0.813, 0.43, 0.002);
  boite(g, 0.09, 0.028, 0.13, mat('#222833'), 0.38, 0.803, 0.44, 0.02);
  if (nu) return g;
  tasse(g, -0.55, 0.788, 0.52, ['#c8553d', '#e3b04b', '#d9d4cb', '#3d6fc8'][graine % 4]);
  boite(g, 0.26, 0.035, 0.34, mat('#365a8c'), 0.62, 0.806, 0.72, 0.008).rotation.y = alea() - 0.5;
  boite(g, 0.24, 0.028, 0.3, mat('#e7e1d4'), 0.62, 0.838, 0.72, 0.006).rotation.y = alea() - 0.5;
  return g;
}

/** Un plateau aux bouts arrondis, à plat. `trou` : seulement son contour, de cette largeur. */
function plateau(parent, long, large, epais, matiere, x, y, z, trou = 0) {
  const contour = (l, r) => {
    const s = new THREE.Shape();
    s.absarc(l / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2);
    s.absarc(-l / 2 + r, 0, r, Math.PI / 2, (3 * Math.PI) / 2);
    s.closePath();
    return s;
  };
  const forme = contour(long, large / 2);
  if (trou) forme.holes.push(contour(long - 2 * trou, large / 2 - trou));
  const g = new THREE.ExtrudeGeometry(forme, { depth: epais, bevelEnabled: !trou, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 40 });
  g.rotateX(-Math.PI / 2);
  return maille(g, matiere, parent, x, y, z);
}

function reunion(scene, { TABLE, SIEGES }) {
  const { x, z, long, large } = TABLE;
  const tapis = boite(scene, long + 2.5, 0.02, large + 2.5, mat('#ffffff', { map: tissu('#22364f', '#c9a06a', 9), roughness: 1 }), x, 0.01, z, 0.008);
  tapis.castShadow = false;
  plateau(scene, long, large, 0.055, bambou(), x, 0.728, z);
  plateau(scene, long - 0.75, large - 0.75, 0.006, lueur('#2a9bff', 2), x, 0.796, z, 0.022);
  for (const c of [-1, 1]) {
    cylindre(scene, 0.1, 0.16, 0.7, metal(), x + c * (long / 2 - 0.85), 0.36, z);
    boite(scene, 0.34, 0.04, 0.95, metal(), x + c * (long / 2 - 0.85), 0.04, z, 0.018);
  }
  cylindre(scene, 0.2, 0.24, 0.03, lueur('#2a8cff', 1.4), x, 0.8, z);
  SIEGES.forEach((s, i) => {
    chaise(scene, s.x, s.z, s.ry);
    if (i % 2) tasse(scene, s.x + Math.sin(s.ry) * 0.62 + 0.2, 0.793, s.z + Math.cos(s.ry) * 0.62, '#d9d4cb');
  });
}

/** Le poêle en pierre et le coin détente, au fond à gauche. */
function cheminee(scene, x, z) {
  const g = groupe(scene, x, 0, z, Math.PI / 4);
  const p = mat('#ffffff', { map: pierre(77), roughness: 0.95 });
  boite(g, 1.25, 1.35, 0.55, p, 0, 0.675, 0, 0.05);
  boite(g, 0.62, 2, 0.42, p, 0, 2.3, -0.05, 0.04);
  boite(g, 1.45, 0.1, 0.68, bambou(), 0, 1.4, 0.02, 0.03);
  boite(g, 0.74, 0.58, 0.04, mat('#0b0806'), 0, 0.5, 0.275, 0.02);
  for (let i = 0; i < 7; i++) {
    const h = 0.18 + ((i * 5) % 7) * 0.032;
    maille(new THREE.ConeGeometry(0.06, h, 10), lueur(i % 2 ? '#ff7a1a' : '#ffb13b', 2.6), g,
      -0.24 + i * 0.08, 0.3 + h / 2, 0.3).scale.z = 0.35;
  }
  cylindre(g, 0.055, 0.055, 0.6, mat('#3b2415'), 0, 0.27, 0.32, 12).rotation.z = Math.PI / 2;
  boite(g, 1.45, 0.09, 0.95, mat('#2a2d33'), 0, 0.045, 0.2, 0.02);
}

/** Étagère basse avec des livres. */
function etagere(scene, x, z, ry, graine) {
  const g = groupe(scene, x, 0, z, ry);
  const alea = hasard(graine);
  for (const y of [0.08, 0.5, 0.93]) boite(g, 1.6, 0.05, 0.36, bambou(), 0, y, 0, 0.012);
  for (const c of [-0.78, 0, 0.78]) boite(g, 0.05, 0.92, 0.36, bambou(), c, 0.49, 0, 0.012);
  for (const y of [0.105, 0.525]) {
    let px = -0.72;
    while (px < 0.68) {
      const l = 0.035 + alea() * 0.035;
      const h = 0.24 + alea() * 0.11;
      if (Math.abs(px) > 0.06 && alea() > 0.12)
        boite(g, l, h, 0.24, mat(['#3d6fc8', '#c8553d', '#e3b04b', '#2f7a54', '#d9d4cb', '#6a5a8c'][Math.floor(alea() * 6)]),
          px, y + h / 2, 0, 0.006);
      px += l + 0.008;
    }
  }
  return g;
}

export function decor(scene, plan) {
  const { L, P } = plan;
  const [travL, travP] = [L, P].map((x) => Math.round(x / 2.05));
  sol(scene, plan);
  mur(scene, L, 0, -P / 2 - 0.1, 0, travL);
  mur(scene, P, -L / 2 - 0.1, 0, Math.PI / 2, travP);
  // poutres du chalet : un bras de force à chaque poteau, et les fermes au-dessus des murs
  const b = chene();
  for (let i = 0; i <= travL; i++) {
    const x = -L / 2 + (i * L) / travL;
    membre(scene, [x, 2.45, -P / 2 + 0.02], [x, 3.12, -P / 2 + 0.55], 0.055, 0.055, b);
    boite(scene, 0.15, 0.17, 0.75, b, x, 3.19, -P / 2 + 0.32);
  }
  for (let i = 0; i <= travP; i++) {
    const z = -P / 2 + (i * P) / travP;
    membre(scene, [-L / 2 + 0.02, 2.45, z], [-L / 2 + 0.55, 3.12, z], 0.055, 0.055, b);
    boite(scene, 0.75, 0.17, 0.15, b, -L / 2 + 0.32, 3.19, z);
  }
  // pignon sur le mur du fond
  const sommet = [0, H + 0.95, -P / 2 - 0.1];
  for (const c of [-1, 1]) membre(scene, [c * (L / 2), H, -P / 2 - 0.1], sommet, 0.11, 0.11, b);
  membre(scene, [0, H, -P / 2 - 0.1], sommet, 0.08, 0.08, b);
  dehors(scene, plan);
  reunion(scene, plan);
  cheminee(scene, plan.CHEMINEE.x, plan.CHEMINEE.z);
  for (const l of plan.LAMPES) lampe(scene, l.x, l.z);
  for (const e of plan.ETAGERES) etagere(scene, e.x, e.z, e.ry, e.graine);
  plan.PLANTES.forEach((p, i) => plante(scene, p.x, p.z, p.taille, i + 1));
}

/** Lumière douce et ronde posée sur le sol (tache de lampe). */
export function halo(scene, x, z, r, couleur, opacite) {
  const t = toile(128, 128, (c) => {
    const d = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    d.addColorStop(0, 'rgba(255,255,255,1)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = d;
    c.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({
      map: t, color: couleur, transparent: true, opacity: opacite,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.024, z);
  scene.add(m);
}
