/**
 * Alléger le dessin sans changer l'image : les pièces immobiles d'une même matière ne font plus qu'un objet. Une étagère
 * de quarante livres se demande alors en quelques fois à la carte graphique, pas en quarante.
 */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THREE } from './outils.js';

const VERS = new THREE.Matrix4();

/** Une copie de la pièce, à sa place dans le repère commun, avec la même forme de données que les autres. */
function poser(piece, inverse) {
  const g = piece.geometry.clone().applyMatrix4(VERS.multiplyMatrices(inverse, piece.matrixWorld));
  for (const nom of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(nom)) g.deleteAttribute(nom);
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return g;
}

/** `bouge(objet)` : vrai pour ce qui doit rester à part, avec tout ce qu'il porte. */
export function fondre(racine, bouge = () => false) {
  racine.updateWorldMatrix(true, true);
  const inverse = racine.matrixWorld.clone().invert();
  const lots = new Map();
  const ranger = (objet) => {
    for (const x of objet.children) {
      if (bouge(x)) continue;
      ranger(x);
      // une pièce qui en porte d'autres reste ; une vitre aussi, l'ordre du dessin y compte
      if (!x.isMesh || x.children.length || x.material.transparent) continue;
      const cle = `${x.material.uuid}|${x.castShadow}|${x.receiveShadow}`;
      if (!lots.has(cle)) lots.set(cle, []);
      lots.get(cle).push(x);
    }
  };
  ranger(racine);
  for (const pieces of lots.values()) {
    if (pieces.length < 2) continue;
    const { material, castShadow, receiveShadow } = pieces[0];
    const seul = new THREE.Mesh(mergeGeometries(pieces.map((p) => poser(p, inverse))), material);
    Object.assign(seul, { castShadow, receiveShadow });
    for (const p of pieces) {
      p.removeFromParent();
      p.geometry.dispose();
    }
    racine.add(seul);
  }
}
