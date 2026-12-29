/**
 * Holo desk — quelles faces de la pièce auront besoin d’un support à l’impression.
 *
 * Z est la hauteur, dans le sens de l’impression. Un mur droit fait 0° depuis la verticale, un
 * plafond bien plat fait 90°. Une face a besoin d’un support quand elle regarde vers le bas et
 * qu’elle est plus couchée que `angleMax` (45° par défaut) ; pile à cet angle, elle n’en a pas.
 *
 * Deux faces sont laissées de côté : celles qui posent déjà sur le plateau — le plateau est à la
 * hauteur du point le plus bas de la pièce, avec 0,2 mm d’écart accepté — et les triangles
 * écrasés, qui n’ont pas de surface.
 *
 * Pur : `positions` n’est jamais écrit, seulement lu. 9 nombres par triangle : x, y, z des trois
 * coins en millimètres, dans le sens inverse des aiguilles d’une montre vus de dehors.
 */

/** Angle, en degrés, au-delà duquel une face couchée vers le bas a besoin d’un support. */
export const ANGLE_MAX_PAR_DEFAUT = 45;

/** Écart accepté entre une face et le plateau (le point le plus bas de la pièce), en mm. */
export const ECART_PLATEAU_MM = 0.2;

/** Tolérance sur l’égalité exacte à l’angle : les flottants débordent d’un tout petit peu. */
const TOLERANCE_ANGLE = 1e-9;

/**
 * Tolérance sur l’écart au plateau : les positions sont en flottan simple précision (0,2 mm y
 * devient 0,200000003), il faut donc cette marge pour reconnaître une face posée sur le plateau.
 */
const TOLERANCE_PLATEAU = 1e-6;

/** En dessous, la normale est trop petite pour avoir une direction : le triangle n’a pas de surface. */
const SURFACE_MIN = 1e-9;

export interface OptionsSupports {
  /** Angle au-delà duquel une face couchée vers le bas a besoin d’un support, en degrés (défaut 45). */
  angleMax?: number;
}

/**
 * Un `true` par triangle, dans le même ordre que `positions` : cette face aura besoin d’un
 * support à l’impression. Lève une erreur en français s’il manque des nombres pour finir un
 * triangle ; une pièce vide rend une liste vide.
 */
export function facesASupport(positions: Float32Array, options: OptionsSupports = {}): boolean[] {
  if (positions.length % 9 !== 0) {
    throw new Error(
      `Il manque des nombres pour finir un triangle : il y a ${positions.length} nombres, or il en faut 9 par triangle.`,
    );
  }
  const angleMax = options.angleMax ?? ANGLE_MAX_PAR_DEFAUT;
  const triangles = positions.length / 9;

  // Le point le plus bas de la pièce : c’est là que pose le plateau.
  let zMin = Infinity;
  for (let i = 2; i < positions.length; i += 3) {
    const z = positions[i]!;
    if (z < zMin) zMin = z;
  }

  const sortie: boolean[] = [];
  for (let t = 0; t < triangles; t += 1) {
    const o = t * 9;
    const ux = positions[o + 3]! - positions[o]!;
    const uy = positions[o + 4]! - positions[o + 1]!;
    const uz = positions[o + 5]! - positions[o + 2]!;
    const vx = positions[o + 6]! - positions[o]!;
    const vy = positions[o + 7]! - positions[o + 1]!;
    const vz = positions[o + 8]! - positions[o + 2]!;
    // Normale vers l’extérieur : (B − A) × (C − A), les coins étant dans le sens inverse des aiguilles.
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const norme = Math.hypot(nx, ny, nz);
    if (!(norme > SURFACE_MIN)) {
      sortie.push(false); // triangle écrasé : deux coins confondus, ou les trois alignés
      continue;
    }
    // Angle depuis la verticale : 0 pour un mur droit, 90 pour un plafond bien plat.
    const angle = (Math.asin(Math.min(1, Math.abs(nz) / norme)) * 180) / Math.PI;
    const limite = zMin + ECART_PLATEAU_MM + TOLERANCE_PLATEAU;
    const surLePlateau = positions[o + 2]! <= limite && positions[o + 5]! <= limite && positions[o + 8]! <= limite;
    sortie.push(nz < 0 && !surLePlateau && angle > angleMax + TOLERANCE_ANGLE);
  }
  return sortie;
}