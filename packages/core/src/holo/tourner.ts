/**
 * Holo desk — faire tourner la pièce avec la main : le calcul, pur, deux fois plus que la main.
 *
 * On compare la position de main du jour au repère (la dernière position de la main qui a
 * compté). En dessous du seuil, la main tremble : ni la pièce ni le repère ne changent, et
 * une rotation très lente finit quand même par compter. Au-delà de 60° d'un coup, c'est une
 * erreur de lecture : la pièce ne bouge pas, mais on repart de la nouvelle position de main.
 * Sinon, la pièce tourne autour du même axe que la main, dans le même sens, d'un angle
 * multiplié par le gain ; la rotation est ré-orthonormalisée (redresser) pour ne jamais se
 * déformer, et le repère devient la position de main.
 *
 * Pur : aucune écriture dans l'état reçu, toujours un objet distinct en retour.
 */
import type { Vec3 } from '../atelier/stl.js';
import { angleEntre, produit3, redresser, transposee, unitaire, type Mat3 } from './vecteurs.js';

/** L'état du calcul d'image en image. */
export interface EtatTourner {
  /** Dernière position de la main qui a compté. */
  repere: Mat3;
  /** Rotation actuelle de la pièce. */
  rotation: Mat3;
}

/** Réglages du calcul. */
export interface OptionsTourner {
  /** Combien de fois plus que la main la pièce tourne (défaut 2). */
  gain?: number;
  /** Angle minimal depuis le repère pour compter, en degrés (défaut 0,5). */
  seuil?: number;
}

/** Au-delà de ce saut d'une image à l'autre, c'est une erreur de lecture. */
const SAUT_DEGRES = 60;
/** Tolérance pour traiter « pile à 60° » comme une rotation normale, en degrés. */
const TOLERANCE_SAUT = 1e-9;

/**
 * Rend le nouvel état sans modifier celui reçu : la pièce tourne de `gain × angle` autour de
 * l'axe et dans le sens du mouvement de la main depuis le repère, ou reste telle quelle sous
 * le seuil ou après un saut de plus de 60°.
 */
export function tournerAvecLaMain(etat: EtatTourner, main: Mat3, options: OptionsTourner = {}): EtatTourner {
  const gain = options.gain ?? 2;
  const seuil = options.seuil ?? 0.5;
  const angle = angleEntre(etat.repere, main);
  if (angle > SAUT_DEGRES + TOLERANCE_SAUT) {
    // Erreur de lecture : la pièce ne bouge pas, la nouvelle position de main devient le repère.
    return { repere: [...main] as Mat3, rotation: [...etat.rotation] as Mat3 };
  }
  if (angle < seuil) {
    // Main presque immobile : ni la pièce ni le repère ne changent.
    return { repere: [...etat.repere] as Mat3, rotation: [...etat.rotation] as Mat3 };
  }
  // Rotation relative du repère vers la main, et son axe : la partie antisymétrique (R - Rᵀ)
  // vaut deux fois l'axe fois le sinus de l'angle. L'angle est au plus de 60° et au moins le
  // seuil, donc le sinus ne s'annule pas et l'axe est sans ambiguïté.
  const relative = produit3(main, transposee(etat.repere));
  const axe = unitaire([relative[7]! - relative[5]!, relative[2]! - relative[6]!, relative[3]! - relative[1]!]);
  if (!axe) {
    // Rotation dégénérée (angle nul) : on prend la nouvelle position de main comme repère.
    return { repere: [...main] as Mat3, rotation: [...etat.rotation] as Mat3 };
  }
  const rotation = redresser(produit3(rotateur(axe, angle * gain), etat.rotation));
  return { repere: [...main] as Mat3, rotation };
}

/** Ce que tourne la pièce quand la main tourne de 1 : le choix de Dylan (ni 1, ni 2). */
export const GAIN_ROTATION = 1.5;
/** Le jeu entre la main et la pièce, en degrés : une main qui tremble reste dedans, et la pièce ne bouge pas. */
export const JEU_ROTATION = 1.5;

/**
 * La pièce tenue suit la main avec un peu de jeu, comme au bout d'un fil court : en dessous de `JEU_ROTATION`, rien ;
 * au-delà, le repère avance vers la main et s'arrête à cette distance. Pas de marche à l'écran, et un tremblement
 * n'est jamais agrandi. Un saut de lecture suit la règle de `tournerAvecLaMain`.
 */
export function tournerTenue(etat: EtatTourner, main: Mat3): EtatTourner {
  const angle = angleEntre(etat.repere, main);
  if (angle <= JEU_ROTATION) return etat;
  if (angle > SAUT_DEGRES) return tournerAvecLaMain(etat, main);
  const relative = produit3(main, transposee(etat.repere));
  const axe = unitaire([relative[7]! - relative[5]!, relative[2]! - relative[6]!, relative[3]! - relative[1]!]);
  if (!axe) return etat;
  const repere = redresser(produit3(rotateur(axe, angle - JEU_ROTATION), etat.repere));
  return tournerAvecLaMain(etat, repere, { gain: GAIN_ROTATION, seuil: 0 });
}

/** Rotation de `degres` autour de l'axe unitaire `axe` (formule de Rodrigues). */
function rotateur(axe: Vec3, degres: number): Mat3 {
  const a = (degres * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const [ux, uy, uz] = axe;
  const unMoinsC = 1 - c;
  return [
    c + unMoinsC * ux * ux, unMoinsC * ux * uy - s * uz, unMoinsC * ux * uz + s * uy,
    unMoinsC * ux * uy + s * uz, c + unMoinsC * uy * uy, unMoinsC * uy * uz - s * ux,
    unMoinsC * ux * uz - s * uy, unMoinsC * uy * uz + s * ux, c + unMoinsC * uz * uz,
  ];
}