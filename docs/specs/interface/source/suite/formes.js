// Les formes communes aux trois directions : le cerveau, le support et son casque, les signes des équipes.
import { THREE, hasard } from '../scenes/noyau.js';
import { SimplexNoise } from 'three/examples/jsm/math/SimplexNoise.js';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const B = new SimplexNoise({ random: hasard(11) });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Le cerveau du style Furtif : une direction donne un point, et la profondeur du pli à cet endroit. */
export function pointCerveau(d) {
  const s = d.x < 0 ? -1 : 1;
  const p = V(d.x * 0.8, d.y * 0.8, d.z * 1.06);
  p.z += 0.05 * p.y;
  if (p.y < -0.12) p.y = -0.12 + (p.y + 0.12) * 0.5;
  const g = Math.exp(-(((Math.abs(p.x) - 0.5) ** 2) * 7 + ((p.y + 0.3) ** 2) * 16 + ((p.z - 0.18) ** 2) * 4.5));
  p.x += s * (0.13 * g + 0.018); p.y -= 0.17 * g; p.z += 0.09 * g;
  p.y -= 0.2 * Math.exp(-(d.x * d.x) / 0.005) * Math.max(0, Math.min(1, (p.y + 0.1) / 0.45));
  const n = (k, o) => B.noise3d(p.x * k + o, p.y * k + o, p.z * k + o);
  const w = V(p.x * 2.1 + n(1.7, 3) * 0.55, p.y * 2.1 + n(1.7, 11) * 0.55, p.z * 2.1 + n(1.7, 23) * 0.55);
  const a = Math.abs(B.noise3d(w.x, w.y, w.z)), b = Math.abs(B.noise3d(w.x * 1.9 + 5, w.y * 1.9 + 5, w.z * 1.9 + 5));
  const pli = Math.min(a * 0.95, b * 1.25 + 0.05, Math.abs(d.x) * 1.6);
  return { p, pli };
}
/** N points bien répartis sur le cerveau. `garde` choisit selon la profondeur du pli. */
export function nuageCerveau(N, garde = () => true) {
  const pos = [], nor = [], plis = []; const h = hasard(3);
  while (pos.length < N) {
    const y = 1 - 2 * h(), a = 6.28318 * h(), r = Math.sqrt(1 - y * y), d = V(r * Math.cos(a), y, r * Math.sin(a));
    // Un dixième des points va au cervelet, rayé, et un peu à la tige : sans eux, la silhouette n'est qu'un galet.
    const ou = h(); if (ou < 0.13) { const pl = Math.abs(Math.sin(d.y * 9)) * 0.4; if (!garde(pl, h())) continue; pos.push(V(d.x * 0.47, d.y * 0.25 - 0.46, d.z * 0.34 - 0.68)); nor.push(V(d.x / 0.47, d.y / 0.25, d.z / 0.34).normalize()); plis.push(pl); continue; }
    if (ou < 0.16) { pos.push(V(Math.cos(a) * 0.11, -0.72 + y * 0.24, -0.36 + Math.sin(a) * 0.11 - y * 0.08)); nor.push(V(Math.cos(a), 0, Math.sin(a))); plis.push(0.3); continue; }
    const { p, pli } = pointCerveau(d); if (!garde(pli, h())) continue;
    pos.push(p.multiplyScalar(0.94 + 0.06 * Math.min(1, pli * 3))); nor.push(V(d.x / 0.8, d.y / 0.62, d.z / 1.06).normalize()); plis.push(pli);
  }
  return { pos, nor, plis };
}

/** Le support : une plaque à coins coupés, et un bras dont la selle suit l'arceau du casque. Une unité vaut 8 cm. */
export function geosSupport() {
  const p = new THREE.Shape(); [[-0.38, -0.5], [0.38, -0.5], [0.5, -0.36], [0.5, 0.36], [0.38, 0.5], [-0.38, 0.5], [-0.5, 0.36], [-0.5, -0.36]].forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath();
  for (const y of [0.36, -0.36]) { const t = new THREE.Path(); t.absarc(0, y, 0.05, 0, Math.PI * 2, true); p.holes.push(t); }
  const plaque = new THREE.ExtrudeGeometry(p, { depth: 0.09, bevelEnabled: false, curveSegments: 6 });
  // Le bras vu de face : bombé dessus, creusé dessous. Il avance vers toi, et un rebord retient l'arceau.
  const selle = (l, h, e) => { const s = new THREE.Shape(); s.moveTo(-l, -h); s.quadraticCurveTo(0, h * 1.25, l, -h); s.lineTo(l * 0.72, -h - 0.1); s.quadraticCurveTo(0, -h * 0.4, -l * 0.72, -h - 0.1); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 9 }); return g; };
  const bras = selle(0.34, 0.13, 0.62); bras.translate(0, 0, 0.09); const rebord = selle(0.4, 0.2, 0.07); rebord.translate(0, 0.03, 0.71);
  return [plaque, bras, rebord];
}
export function geosCasque(gros = 1) {
  const arc = new THREE.TorusGeometry(0.74, 0.045 * gros, 8, 44, Math.PI), pad = new THREE.TorusGeometry(0.665, 0.05 * gros, 8, 34, Math.PI * 0.6); pad.rotateZ(Math.PI * 0.2);
  const oeuf = (x, y, z, s, d) => { const g = new THREE.SphereGeometry(1, 26, 14); g.scale(x, y, z); g.rotateX(0.1); g.translate(s * d, -0.3, 0); return g; };
  const cote = (s) => { const f = new THREE.BoxGeometry(0.05 * gros, 0.34, 0.1); f.translate(s * 0.8, -0.04, 0); return [oeuf(0.13, 0.36, 0.27, s, 0.63), oeuf(0.1, 0.3, 0.23, s, 0.79), f]; };
  return [arc, pad, ...cote(-1), ...cote(1)];
}
export function geoVis() { const t = new THREE.CylinderGeometry(0.085, 0.05, 0.06, 12), c = new THREE.CylinderGeometry(0.035, 0.02, 0.38, 8); c.translate(0, -0.2, 0); const g = mergeGeometries([t.toNonIndexed(), c.toNonIndexed()]); g.rotateX(Math.PI / 2); return g; }

const nu = (g) => { const x = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal') x.deleteAttribute(k); return x; };
export function semer(geos, N, graine = 5) {
  const m = new THREE.Mesh(mergeGeometries(geos.map(nu))), h = hasard(graine), e = new MeshSurfaceSampler(m).setRandomGenerator(h).build(), pos = [], nor = [];
  for (let i = 0; i < N; i++) { const p = V(), n = V(); e.sample(p, n); pos.push(p); nor.push(n); }
  return { pos, nor };
}
const boite = (l, h, p, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(l, h, p); g.translate(x, y, z); return g; };
const barre = (a, b, e = 0.12) => { const u = V(...a), v = V(...b), g = new THREE.CylinderGeometry(e, e, u.distanceTo(v), 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), v.clone().sub(u).normalize())); g.translate(...u.add(v).multiplyScalar(0.5).toArray()); return g; };
/** Les signes : ce que devient l'essaim quand une équipe travaille. */
export const SIGNES = {
  objet: () => { const c = geosCasque(1.7); c.forEach((g) => g.translate(0, -0.42, 0.42)); return [...c, ...geosSupport()].map((g) => g.translate(0, 0.32, -0.3).scale(1.15, 1.15, 1.15)); },
  // Mémoire : des fiches empilées. Internet : un globe et ses anneaux. Imprimante : son portique et la pièce.
  memoire: () => [0, 1, 2, 3].map((i) => { const g = boite(1.5, 0.1, 1.15, 0, -0.62 + i * 0.4, 0); g.rotateY(i * 0.22 - 0.3); return g; }),
  internet: () => { const a = new THREE.SphereGeometry(0.58, 24, 16); return [a, ...[[0.4, 0, 0], [1.5, 0.5, 0], [1.2, -0.9, 0]].map(([x, y]) => { const t = new THREE.TorusGeometry(0.98, 0.035, 5, 60); t.rotateX(x); t.rotateY(y); return t; })]; },
  imprimante: () => [boite(1.7, 0.14, 1.4, 0, -0.85, 0), barre([-0.78, -0.8, 0], [-0.78, 0.9, 0], 0.07), barre([0.78, -0.8, 0], [0.78, 0.9, 0], 0.07), barre([-0.8, 0.9, 0], [0.8, 0.9, 0], 0.07), barre([-0.8, 0.35, 0.05], [0.8, 0.35, 0.05], 0.05), boite(0.3, 0.32, 0.3, 0.12, 0.33, 0.12), new THREE.ConeGeometry(0.09, 0.2, 6).rotateX(Math.PI).translate(0.12, 0.08, 0.12), boite(0.7, 0.36, 0.6, 0, -0.55, 0)],
  code: () => [-1, 1].flatMap((s) => [[[0.45, 0.95], [0.72, 0.82]], [[0.72, 0.82], [0.76, 0.2]], [[0.76, 0.2], [1.05, 0]], [[1.05, 0], [0.76, -0.2]], [[0.76, -0.2], [0.72, -0.82]], [[0.72, -0.82], [0.45, -0.95]]].map(([a, b]) => barre([a[0] * s, a[1], 0], [b[0] * s, b[1], 0], 0.12))).concat([barre([-0.16, -0.5, 0], [0.16, 0.5, 0], 0.09)]),
};
/** Un éclairage de studio doux pour le graphite. */
export function studio(S, force = 0.55, teinte = 0xbfe6ff) {
  const e = new THREE.Scene(); const pan = (c, i, l, h, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); e.add(m); };
  e.background = new THREE.Color(0x07090b); pan(0xffffff, 9, 5, 1.4, [-4, 6, 3]); pan(teinte, 5, 1.2, 7, [7, 1, 1]); pan(0xffffff, 2.2, 6, 0.5, [0, -5, 5]); pan(teinte, 3.5, 4, 0.7, [-6, 0, -4]);
  const g = new THREE.PMREMGenerator(S.renderer); S.scene.environment = g.fromScene(e, 0.03).texture; S.scene.environmentIntensity = force; g.dispose();
}
export { V };
