/**
 * Le plan de la pièce, sans dessin : ce qui est posé où, et par où l'on passe. Il se calcule d'après le nombre de places :
 * les bureaux font le tour, la table est au milieu, et la pièce grandit avec l'équipe.
 */
const ECART = 3.2; // d'un bureau au suivant
const BORD = 1.55; // du dernier bureau au mur
const CORPS = 0.25;

/** Un point donné dans le repère d'un meuble tourné de `ry`. */
export const depuis = ({ x, z, ry }, dx, dz) => ({
  x: x + dx * Math.cos(ry) + dz * Math.sin(ry),
  z: z - dx * Math.sin(ry) + dz * Math.cos(ry),
});
/** À côté d'une chaise, là où l'on se lève : à droite, à gauche, ou un peu en arrière quand les voisins sont proches. */
export const aCote = (siege) => [[-0.62, -0.08], [0.62, -0.08], [-0.5, -0.45], [0.5, -0.45]].map(([dx, dz]) => depuis(siege, dx, dz));

const rect = (m, dx0, dx1, dz0, dz1) => (p, corps) => {
  const c = Math.cos(m.ry);
  const s = Math.sin(m.ry);
  const x = (p.x - m.x) * c - (p.z - m.z) * s;
  const z = (p.x - m.x) * s + (p.z - m.z) * c;
  return x > dx0 - corps && x < dx1 + corps && z > dz0 - corps && z < dz1 + corps;
};
const rond = (m, r) => (p, corps) => Math.hypot(p.x - m.x, p.z - m.z) < r + corps;

/** Les places du tour d'une grille, de celle du fond vers l'avant ; la rangée de devant en dernier. */
function tour(colonnes, rangs) {
  const places = [];
  for (let j = 0; j < rangs; j++)
    for (let i = 0; i < colonnes; i++) {
      const [gauche, droite, fond, devant] = [i === 0, i === colonnes - 1, j === 0, j === rangs - 1];
      if (!gauche && !droite && !fond && !devant) continue;
      const coin = gauche && fond;
      places.push({
        x: (i - (colonnes - 1) / 2) * ECART + (coin ? 0.35 : 0), // la cheminée est dans ce coin
        z: (j - (rangs - 1) / 2) * ECART + (coin ? 0.35 : 0),
        // chacun regarde vers la pièce, et assez vers nous pour qu'on voie son visage
        ry: devant ? 0.45 : coin ? 0.6 : gauche ? 1.1 : droite ? 0.25 : 0.38,
        devant,
      });
    }
  return places.sort((a, b) => a.devant - b.devant || Math.round((a.x + a.z - b.x - b.z) * 10) || a.x - b.x);
}

export function planPour(combien) {
  let [colonnes, rangs] = [4, 3];
  while (2 * (colonnes + rangs) - 4 < combien) {
    if (colonnes > rangs) rangs++;
    else colonnes++;
  }
  const L = (colonnes - 1) * ECART + 2 * BORD; // largeur (x)
  const P = (rangs - 1) * ECART + 2 * BORD; // profondeur (z)
  const PLACES = tour(colonnes, rangs);

  // Une chaise par place, pour que tous tiennent au topo.
  const parCote = Math.ceil((PLACES.length - 2) / 2);
  const TABLE = { x: 0, z: 0.35, long: parCote * 0.95 + 0.1, large: 1.5 };
  const cote = (sens) => Array.from({ length: parCote }, (_, i) => ({
    x: TABLE.x + (i - (parCote - 1) / 2) * 0.95, z: TABLE.z + sens * (TABLE.large / 2 + 0.42), ry: sens > 0 ? Math.PI : 0,
  }));
  const bout = (sens) => ({ x: TABLE.x + sens * (TABLE.long / 2 + 0.42), z: TABLE.z, ry: (-sens * Math.PI) / 2 });
  const SIEGES = [...cote(-1), bout(1), ...cote(1), bout(-1)];

  // Entre deux bureaux : une lampe, une étagère, une lampe…
  const entre = (n) => Array.from({ length: n - 1 }, (_, i) => ({ i, a: (i - (n - 2) / 2) * ECART }));
  const pair = ({ i }) => i % 2 === 0;
  const [fond, avant, gauche] = [-P / 2 + BORD, P / 2 - BORD, -L / 2 + BORD]; // rien à droite : une lampe y cacherait quelqu'un
  const LAMPES = [
    ...entre(colonnes).filter(pair).flatMap(({ a }) => [{ x: a, z: fond - 0.8 }, { x: a, z: avant - 0.55 }]),
    ...entre(rangs).filter(pair).map(({ a }) => ({ x: gauche - 0.7, z: a })),
  ];
  const ETAGERES = [
    ...entre(colonnes).filter((e) => !pair(e)).map(({ a, i }) => ({ x: a, z: -P / 2 + 0.25, ry: 0, graine: 8 + i })),
    ...entre(rangs).filter((e) => !pair(e)).map(({ a, i }) => ({ x: -L / 2 + 0.2, z: a, ry: Math.PI / 2, graine: 4 + i })),
  ];
  const CHEMINEE = { x: -L / 2 + 0.8, z: -P / 2 + 0.85 };
  const PLANTES = [
    { x: L / 2 - 0.5, z: -P / 2 + 0.5, taille: 1.35 }, { x: -L / 2 + 0.5, z: P / 2 - 0.45, taille: 1.35 }, { x: L / 2 - 0.5, z: P / 2 - 0.5, taille: 0.9 },
  ];

  const obstacles = [
    rect({ ...TABLE, ry: 0 }, -TABLE.long / 2, TABLE.long / 2, -TABLE.large / 2, TABLE.large / 2),
    ...SIEGES.map((s) => rond(s, 0.32)),
    ...PLACES.flatMap((p) => [rect(p, -0.88, 0.88, 0.29, 1.07), rond(p, 0.3)]),
    ...LAMPES.map((p) => rond(p, 0.17)),
    rect({ ...CHEMINEE, ry: Math.PI / 4 }, -0.75, 0.75, -0.4, 0.7),
    ...ETAGERES.map((e) => rect(e, -0.8, 0.8, -0.2, 0.2)),
    ...PLANTES.map((p) => rond(p, 0.3 * p.taille)),
  ];
  /** Quelqu'un de cette largeur (`corps`, un rayon) tient-il debout ici ? */
  const libre = (p, corps = CORPS) =>
    Math.abs(p.x) < L / 2 - corps && Math.abs(p.z) < P / 2 - corps && !obstacles.some((dedans) => dedans(p, corps));
  return { L, P, colonnes, rangs, PLACES, TABLE, SIEGES, LAMPES, ETAGERES, CHEMINEE, PLANTES, libre, chemin: (de, a) => chemin(libre, de, a) };
}

const PAS = 0.2;
const droitLibre = (libre, a, b) => {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.03);
  for (let i = 1; i < n; i++) if (!libre({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })) return false;
  return true;
};

/** Le chemin le plus court d'un point libre à un autre, sans traverser un meuble. `null` : aucun passage. */
function chemin(libre, de, a) {
  if (!libre(de) || !libre(a)) return null;
  const droit = (x, y) => droitLibre(libre, x, y);
  if (droit(de, a)) return [de, a];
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
    if (reste(p) < PAS * 1.5 && droit(p, a)) {
      const brut = [a];
      for (let x = n; x; x = x.avant) brut.unshift(point(x.i, x.j));
      return tirer(brut, droit);
    }
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if ((!di && !dj) || faits.has(cle(n.i + di, n.j + dj))) continue;
        const q = point(n.i + di, n.j + dj);
        if (!libre(q) || !droit(p, q)) continue;
        const g = n.g + PAS * Math.hypot(di, dj);
        ouverts.push({ i: n.i + di, j: n.j + dj, g, f: g + reste(q), avant: n });
      }
  }
  return null;
}

/** Tend le fil : seuls restent les points où il faut tourner. */
function tirer(points, droit) {
  const suite = [points[0]];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    while (j > i + 1 && !droit(points[i], points[j])) j--;
    suite.push(points[j]);
    i = j;
  }
  return suite;
}

export const longueur = (c) => c.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - c[i].x, p.z - c[i].z), 0);
