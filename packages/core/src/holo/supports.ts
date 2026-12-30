/**
 * Holo desk — quelles faces d’une pièce auront besoin d’un support à l’impression. Pur :
 * seulement des nombres, aucune mutation des positions reçues.
 *
 * Z est la hauteur, dans le sens de l’impression. Une face a besoin d’un support si elle regarde
 * vers le bas et qu’elle est plus couchée que `angleMax` degrés, compté depuis la verticale : un
 * mur droit fait 0 degré, un plafond bien plat fait 90 degrés. Une face entièrement posée sur le
 * plateau (les trois coins à la hauteur du point le plus bas de la pièce, 0,2 mm près) n’en a pas
 * besoin ; un triangle écrasé, sans surface, n’en a jamais besoin.
 */
import type { Vec3 } from '../atelier/stl.js';
import { croix, moins, norme } from './vecteurs.js';

/** Écart de hauteur toléré pour une face posée sur le plateau (mm). */
const TOLERANCE_PLATEAU = 0.2;
/** Micro-tolérance (en degrés) pour les égalités d’angle exactes, comme les coins à 0,2 mm. */
const TOLERANCE = 1e-6;

export interface OptionsSupports {
  /** Angle maximum depuis la verticale (degrés). Défaut : 45. Pile à l’angle : pas de support. */
  angleMax?: number;
}

/**
 * Un booléen par triangle, dans le même ordre que les 9 nombres par triangle de `positions`
 * (x, y, z des trois coins, en millimètres, sens inverse des aiguilles d’une montre vus de
 * dehors). Les positions reçues ne sont jamais modifiées.
 */
export function facesASupport(positions: Float32Array, options: OptionsSupports = {}): boolean[] {
  if (positions.length % 9 !== 0) {
    throw new Error(
      `Les positions doivent contenir un multiple de 9 nombres (9 nombres par triangle) : ${positions.length} reçus.`,
    );
  }
  const angleMax = options.angleMax ?? 45;

  // Le plateau est à la hauteur du point le plus bas de la pièce, sur toute la pièce.
  let minZ = Infinity;
  for (let i = 2; i < positions.length; i += 3) {
    const z = positions[i]!;
    if (z < minZ) minZ = z;
  }

  const resultat: boolean[] = [];
  const hauteurPlateau = minZ + TOLERANCE_PLATEAU + TOLERANCE;
  for (let t = 0; t < positions.length; t += 9) {
    const a: Vec3 = [positions[t]!, positions[t + 1]!, positions[t + 2]!];
    const b: Vec3 = [positions[t + 3]!, positions[t + 4]!, positions[t + 5]!];
    const c: Vec3 = [positions[t + 6]!, positions[t + 7]!, positions[t + 8]!];
    const normale = croix(moins(b, a), moins(c, a));
    const longueur = norme(normale);

    // Triangle écrasé, sans surface : jamais de support.
    if (longueur < 1e-9) {
      resultat.push(false);
      continue;
    }
    // Face entièrement posée sur le plateau (les trois coins à z ≤ minZ + 0,2) : pas de support.
    if (a[2] <= hauteurPlateau && b[2] <= hauteurPlateau && c[2] <= hauteurPlateau) {
      resultat.push(false);
      continue;
    }
    // Support seulement si la face regarde vers le bas (nz < 0) et dépasse strictement angleMax.
    const nz = normale[2]!;
    if (nz >= 0) {
      resultat.push(false);
      continue;
    }
    const theta = (Math.asin(Math.min(1, -nz / longueur)) * 180) / Math.PI;
    resultat.push(theta > angleMax + TOLERANCE);
  }
  return resultat;
}