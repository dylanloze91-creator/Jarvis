import { THREE, groupe, cylindre, lueur, toile } from './outils.js';
import { hologramme } from './textures.js';

export const flottants = [];

const additive = (map, opacite) =>
  new THREE.MeshBasicMaterial({
    map,
    color: '#8fd0ff',
    transparent: true,
    opacity: opacite,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

/** Un panneau courbe qui flotte. Il regarde vers +z dans son groupe. */
export function panneau(parent, genre, graine, l, x, y, z, ry = 0, opacite = 0.9) {
  const h = l * 0.625;
  const rayon = l * 1.5;
  const angle = l / rayon;
  const g = new THREE.CylinderGeometry(rayon, rayon, h, 24, 1, true, Math.PI - angle / 2, angle);
  g.translate(0, 0, rayon);
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      map: hologramme(genre, graine), transparent: true, opacity: opacite, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  m.position.set(x, y, z);
  m.rotation.y = ry;
  parent.add(m);
  flottants.push({ objet: m, y, phase: graine });
  return m;
}

/** Le socle de projection posé sur un bureau, et son faisceau. */
export function projecteur(parent, x, y, z) {
  cylindre(parent, 0.1, 0.12, 0.035, lueur('#2a8cff', 1.6), x, y, z);
  const degrade = toile(8, 128, (c, L, H) => {
    const d = c.createLinearGradient(0, H, 0, 0);
    d.addColorStop(0, 'rgba(70,170,255,0.5)');
    d.addColorStop(1, 'rgba(70,170,255,0)');
    c.fillStyle = d;
    c.fillRect(0, 0, L, H);
  });
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.09, 0.42, 32, 1, true),
    additive(degrade, 0.55),
  );
  cone.position.set(x, y + 0.22, z);
  parent.add(cone);
}

/** La grande maquette de projet au-dessus de la table de réunion. */
export function globe(parent, x, y, z) {
  const g = groupe(parent, x, y, z);
  const trait = new THREE.LineBasicMaterial({
    color: '#59b9ff',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coeur = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.27, 1)),
    trait,
  );
  g.add(coeur);
  [0.42, 0.52].forEach((r, i) => {
    const anneau = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.006, 8, 80),
      new THREE.MeshBasicMaterial({
        color: '#7fd0ff',
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    anneau.rotation.x = Math.PI / 2 + (i ? -0.35 : 0.25);
    g.add(anneau);
  });
  flottants.push({ objet: g, y, phase: 3, tourne: true });
  return g;
}
