import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { THREE };

/** Aléa fixe : la scène est la même à chaque ouverture. */
export function hasard(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map();
export function mat(couleur, options = {}) {
  const cle = couleur + JSON.stringify(options);
  if (!cache.has(cle)) {
    cache.set(
      cle,
      new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.7, metalness: 0, ...options }),
    );
  }
  return cache.get(cle);
}

/** Matière lumineuse : reprise par le halo (bloom). */
export function lueur(couleur, force = 2) {
  return mat('#000000', { emissive: couleur, emissiveIntensity: force });
}

export function maille(geometrie, matiere, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometrie, matiere);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function boite(parent, l, h, p, matiere, x, y, z, rayon = 0.02) {
  const r = Math.min(rayon, l / 2.2, h / 2.2, p / 2.2);
  return maille(new RoundedBoxGeometry(l, h, p, 3, r), matiere, parent, x, y, z);
}

export function cylindre(parent, rHaut, rBas, h, matiere, x, y, z, faces = 32) {
  return maille(new THREE.CylinderGeometry(rHaut, rBas, h, faces), matiere, parent, x, y, z);
}

export function boule(parent, r, matiere, x, y, z, echelle) {
  const m = maille(new THREE.SphereGeometry(r, 32, 24), matiere, parent, x, y, z);
  if (echelle) m.scale.set(...echelle);
  return m;
}

/** Un membre : deux bouts arrondis reliés par un cône. */
export function membre(parent, a, b, ra, rb, matiere) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const axe = vb.clone().sub(va);
  const m = maille(
    new THREE.CylinderGeometry(rb, ra, axe.length(), 20, 1, true),
    matiere,
    parent,
  );
  m.position.copy(va).addScaledVector(axe, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axe.normalize());
  boule(parent, ra, matiere, ...a);
  boule(parent, rb, matiere, ...b);
  return m;
}

/** Le même membre, dont les deux bouts bougent : `poser(a, b)`. */
export function membreMobile(parent, a, b, ra, rb, matiere) {
  const m = membre(parent, a, b, ra, rb, matiere);
  const [boutA, boutB] = parent.children.slice(-2);
  const long = new THREE.Vector3(...b).distanceTo(new THREE.Vector3(...a));
  return (a2, b2) => {
    tendre(m, a2, b2, long, 1);
    boutA.position.set(...a2);
    boutB.position.set(...b2);
  };
}

const DE = new THREE.Vector3();
const AXE = new THREE.Vector3();
const HAUT = new THREE.Vector3();
/** Place un objet entre deux points. `sens` : 1 si son haut va vers b, -1 si c'est son bas. */
export function tendre(objet, a, b, longueur, sens) {
  DE.set(...a);
  AXE.set(...b).sub(DE);
  const l = AXE.length();
  objet.position.copy(DE).addScaledVector(AXE, 0.5);
  objet.quaternion.setFromUnitVectors(HAUT.set(0, sens, 0), AXE.divideScalar(l));
  objet.scale.y = l / longueur;
}

export function groupe(parent, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}

export function toile(largeur, hauteur, dessiner) {
  const c = document.createElement('canvas');
  c.width = largeur;
  c.height = hauteur;
  dessiner(c.getContext('2d'), largeur, hauteur);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
