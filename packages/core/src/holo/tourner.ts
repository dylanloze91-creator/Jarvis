/**
 * Holo desk — faire tourner la pièce avec la main : une fois et demie ce que tourne la main (choix de Dylan).
 *
 * Tout se calcule depuis la prise, comme dans la 5.0.85 : une erreur de lecture ne s'ajoute pas aux suivantes, et la
 * main revenue à sa place rend la pièce comme elle était, par n'importe quel chemin. Calculée d'une image à l'autre,
 * une seule erreur laissait la pièce tournée de plus de 100° pour de bon (essai à quinze images par seconde).
 *
 * Pur : aucune écriture dans l'état reçu.
 */
import type { Vec3 } from '../atelier/stl.js';
import { angleEntre, distance, fois, norme, produit3, redresser, transposee, unitaire, type Mat3 } from './vecteurs.js';

/** Ce que tourne la pièce quand la main tourne de 1. */
export const GAIN_ROTATION = 1.5;
/** Le jeu entre la main et la pièce, en degrés : une main qui tremble reste dedans, et la pièce ne bouge pas. */
export const JEU_ROTATION = 1.5;

/** D'une image à l'autre, une main ne tourne pas de plus de 60° : c'est une paume mal lue. La pièce attend… */
const SAUT_DEGRES = 60;
/** …sauf si la lecture reste la même, à ça près, quatre images de suite. Des lectures au hasard ne sont jamais suivies. */
const SAUT_PAREIL = 45;
const SAUT_IMAGES = 3;

export interface PriseTournante {
  /** Rotation de la main et de la pièce au moment de la prise. */
  main0: Mat3;
  piece0: Mat3;
  /** La main sans son tremblement : elle la suit de près, comme au bout d'un fil court. */
  calme: Mat3;
  /** Ce qu'elle a tourné depuis la prise : la direction est l'axe, la longueur est l'angle en degrés. */
  tour: Vec3;
  /** Où la main a été lue, trop loin pour être vraie, et combien d'images de suite au même endroit. */
  ailleurs: { main: Mat3; fois: number } | null;
}

export function commencerTour(main: Mat3, piece: Mat3): PriseTournante {
  return { main0: main, piece0: piece, calme: main, tour: [0, 0, 0], ailleurs: null };
}

export function tournerTenue(prise: PriseTournante, main: Mat3): { prise: PriseTournante; rotation: Mat3 } {
  const reste = tourEntre(prise.calme, main);
  const angle = norme(reste);
  if (angle > SAUT_DEGRES) {
    const pareil = prise.ailleurs && angleEntre(prise.ailleurs.main, main) < SAUT_PAREIL ? prise.ailleurs.fois : 0;
    if (pareil < SAUT_IMAGES) return { prise: { ...prise, ailleurs: { main, fois: pareil + 1 } }, rotation: piece(prise.piece0, prise.tour) };
  }
  const calme = angle <= JEU_ROTATION ? prise.calme : redresser(produit3(rotateur(fois(reste, 1 - JEU_ROTATION / angle)), prise.calme));
  // 200° dans un sens ou 160° dans l'autre, c'est la même main : on garde le sens d'où elle vient, sinon la pièce
  // sauterait au passage du demi-tour.
  const court = tourEntre(prise.main0, calme);
  const axe = unitaire(court);
  const long = axe ? fois(axe, norme(court) - 360) : court;
  const tour = distance(court, prise.tour) <= distance(long, prise.tour) ? court : long;
  return { prise: { ...prise, calme, tour, ailleurs: null }, rotation: piece(prise.piece0, tour) };
}

const piece = (depart: Mat3, tour: Vec3): Mat3 => redresser(produit3(rotateur(fois(tour, GAIN_ROTATION)), depart));

/** Le tour le plus court de `a` à `b`. */
function tourEntre(a: Mat3, b: Mat3): Vec3 {
  const angle = angleEntre(a, b);
  const r = produit3(b, transposee(a));
  // R − Rᵀ vaut deux fois l'axe fois le sinus de l'angle ; au demi-tour exact, l'axe se lit sur R + 1.
  const axe =
    angle < 179.9
      ? unitaire([r[7]! - r[5]!, r[2]! - r[6]!, r[3]! - r[1]!])
      : ([[r[0]! + 1, r[1]!, r[2]!], [r[3]!, r[4]! + 1, r[5]!], [r[6]!, r[7]!, r[8]! + 1]] as Vec3[]).map(unitaire).find((v, i) => v && r[i * 4]! > -0.4);
  return axe ? fois(axe, angle) : [0, 0, 0];
}

/** La rotation d'un tour (axe × angle en degrés), par la formule de Rodrigues. */
function rotateur(tour: Vec3): Mat3 {
  const axe = unitaire(tour);
  const a = (norme(tour) * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const [ux, uy, uz] = axe ?? [0, 0, 1];
  const unMoinsC = 1 - c;
  return [
    c + unMoinsC * ux * ux, unMoinsC * ux * uy - s * uz, unMoinsC * ux * uz + s * uy,
    unMoinsC * ux * uy + s * uz, c + unMoinsC * uy * uy, unMoinsC * uy * uz - s * ux,
    unMoinsC * ux * uz - s * uy, unMoinsC * uy * uz + s * ux, c + unMoinsC * uz * uz,
  ];
}
