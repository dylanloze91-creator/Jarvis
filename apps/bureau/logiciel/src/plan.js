/** Le plan de la pièce, sans dessin : ce qui est posé où, et par où l'on passe. */
export const L = 12; // largeur (x)
export const P = 10.6; // profondeur (z)

export const TABLE = { x: -0.1, z: 0.1, r: 1.08 };
export const SIEGES = Array.from({ length: 5 }, (_, i) => {
  const a = (i / 5) * Math.PI * 2 + 0.55;
  return { x: TABLE.x + Math.sin(a) * 1.5, z: TABLE.z + Math.cos(a) * 1.5, ry: a + Math.PI };
});
export const PLACES = {
  fond: { x: -3.9, z: -3.3, ry: 0.55 },
  droite: { x: 1.15, z: -4.05, ry: 0.3 },
  gauche: { x: -4.25, z: 2.15, ry: 1.2 },
  'avant-droite': { x: 3.9, z: -0.75, ry: 0.2 },
  avant: { x: 1.9, z: 3.5, ry: 0.35 },
};
export const CHEMINEE = { x: -5.2, z: -4.45 };
export const ETAGERES = [{ x: -5.8, z: 0.15, ry: Math.PI / 2, graine: 4 }, { x: 3.9, z: -5.05, ry: 0, graine: 8 }];
export const PLANTES = [
  { x: 5.55, z: -4.75, taille: 1.35 }, { x: -5.5, z: 4.8, taille: 1.45 }, { x: -1.5, z: -4.8, taille: 1.1 }, { x: 5.5, z: 4.75, taille: 0.9 },
];

/** Un point donné dans le repère d'un meuble tourné de `ry`. */
export const depuis = ({ x, z, ry }, dx, dz) => ({
  x: x + dx * Math.cos(ry) + dz * Math.sin(ry),
  z: z - dx * Math.sin(ry) + dz * Math.cos(ry),
});
export const lampeDe = (place) => depuis(PLACES[place], place === 'avant' ? 1.35 : -1.4, -0.75);

/** À côté d'une chaise, là où l'on se lève : à droite ou à gauche. */
export const aCote = (siege) => [-0.62, 0.62].map((dx) => depuis(siege, dx, -0.08));

const CORPS = 0.25;
const rect = (m, dx0, dx1, dz0, dz1) => (p, corps) => {
  const c = Math.cos(m.ry);
  const s = Math.sin(m.ry);
  const x = (p.x - m.x) * c - (p.z - m.z) * s;
  const z = (p.x - m.x) * s + (p.z - m.z) * c;
  return x > dx0 - corps && x < dx1 + corps && z > dz0 - corps && z < dz1 + corps;
};
const rond = (m, r) => (p, corps) => Math.hypot(p.x - m.x, p.z - m.z) < r + corps;
const OBSTACLES = [
  rond(TABLE, TABLE.r),
  ...SIEGES.map((s) => rond(s, 0.32)),
  ...Object.entries(PLACES).flatMap(([nom, p]) => [rect(p, -0.88, 0.88, 0.29, 1.07), rond(p, 0.3), rond(lampeDe(nom), 0.17)]),
  rect({ ...CHEMINEE, ry: Math.PI / 4 }, -0.75, 0.75, -0.4, 0.7),
  ...ETAGERES.map((e) => rect(e, -0.8, 0.8, -0.2, 0.2)),
  ...PLANTES.map((p) => rond(p, 0.3 * p.taille)),
];
/** Quelqu'un de cette largeur (`corps`, un rayon) tient-il debout ici ? */
export const libre = (p, corps = CORPS) =>
  Math.abs(p.x) < L / 2 - corps && Math.abs(p.z) < P / 2 - corps && !OBSTACLES.some((dedans) => dedans(p, corps));

const PAS = 0.2;
const droitLibre = (a, b) => {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.03);
  for (let i = 1; i < n; i++) if (!libre({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })) return false;
  return true;
};

/** Le chemin le plus court d'un point libre à un autre, sans traverser un meuble. `null` : aucun passage. */
export function chemin(de, a) {
  if (droitLibre(de, a)) return [de, a];
  const cle = (i, j) => `${i},${j}`;
  const point = (i, j) => (i === 0 && j === 0 ? de : { x: de.x + i * PAS, z: de.z + j * PAS });
  const reste = (p) => Math.hypot(a.x - p.x, a.z - p.z);
  const ouverts = [{ i: 0, j: 0, g: 0, f: reste(de), avant: null }];
  const faits = new Map();
  while (ouverts.length) {
    let m = 0;
    for (let k = 1; k < ouverts.length; k++) if (ouverts[k].f < ouverts[m].f) m = k;
    const n = ouverts.splice(m, 1)[0];
    if (faits.has(cle(n.i, n.j))) continue;
    faits.set(cle(n.i, n.j), n);
    const p = point(n.i, n.j);
    if (reste(p) < PAS * 1.5 && droitLibre(p, a)) {
      const brut = [a];
      for (let x = n; x; x = x.avant) brut.unshift(point(x.i, x.j));
      return tirer(brut);
    }
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if ((!di && !dj) || faits.has(cle(n.i + di, n.j + dj))) continue;
        const q = point(n.i + di, n.j + dj);
        if (!libre(q) || !droitLibre(p, q)) continue;
        const g = n.g + PAS * Math.hypot(di, dj);
        ouverts.push({ i: n.i + di, j: n.j + dj, g, f: g + reste(q), avant: n });
      }
  }
  return null;
}

/** Tend le fil : seuls restent les points où il faut tourner. */
function tirer(points) {
  const suite = [points[0]];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1 && !droitLibre(points[i], points[j])) j--;
    suite.push(points[j]);
    i = j;
  }
  return suite;
}

export const longueur = (c) => c.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - c[i].x, p.z - c[i].z), 0);
