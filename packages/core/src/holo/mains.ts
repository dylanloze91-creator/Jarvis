/**
 * Holo desk — lire une main : est-ce qu'elle pince, où, comment elle est tournée, est-elle ouverte.
 *
 * Les 21 points d'une main viennent de MediaPipe Hand Landmarker. Pur : seulement des nombres.
 *
 * Convention d'entrée (faite par `depuisMediaPipe`) : les points sont **comme à l'écran**, c'est-à-dire
 * dans l'image en miroir que l'utilisateur regarde.
 *  - `points` : x de 0 (gauche de l'écran) à 1 (droite), y de 0 (haut) à 1 (bas), z relatif
 *    (négatif = vers la caméra, même échelle que x) ;
 *  - `monde` (facultatif) : en mètres autour du centre de la main, x vers la droite de l'écran,
 *    y vers le bas, z qui s'éloigne de la caméra.
 */
import type { Vec3 } from '../atelier/stl.js';
import { croix, depuisColonnes, distance, moins, scalaire, unitaire, type Mat3 } from './vecteurs.js';

export interface PointMain {
  x: number;
  y: number;
  z: number;
}

export interface MainVue {
  points: readonly PointMain[];
  monde?: readonly PointMain[];
}

export const POINTS_PAR_MAIN = 21;
export const POIGNET = 0;
export const POUCE_BOUT = 4;
export const INDEX_BASE = 5;
export const INDEX_BOUT = 8;
export const MAJEUR_BASE = 9;
export const MAJEUR_BOUT = 12;
export const AURICULAIRE_BASE = 17;

/** Une main lisible : 21 points, tous des nombres. */
export function mainValide(main: MainVue | null | undefined): main is MainVue {
  const bon = (liste: readonly PointMain[] | undefined) =>
    Array.isArray(liste) && liste.length === POINTS_PAR_MAIN && liste.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.z));
  return Boolean(main) && bon(main!.points) && (main!.monde === undefined || bon(main!.monde));
}

/**
 * Passe des points de MediaPipe (image de la caméra, non retournée) aux points « comme à l'écran ».
 * `miroir` : vrai quand la vidéo est affichée en miroir (le cas du Holo desk).
 */
export function depuisMediaPipe(
  landmarks: readonly PointMain[],
  worldLandmarks: readonly PointMain[] | undefined,
  miroir = true,
): MainVue {
  const points = landmarks.map((p) => ({ x: miroir ? 1 - p.x : p.x, y: p.y, z: p.z }));
  if (!worldLandmarks || worldLandmarks.length !== POINTS_PAR_MAIN) return { points };
  return { points, monde: worldLandmarks.map((p) => ({ x: miroir ? -p.x : p.x, y: p.y, z: p.z })) };
}

/** Un point de la main dans le repère de la scène (y vers le haut, z vers l'utilisateur). */
function pointScene(main: MainVue, i: number, rapport: number): Vec3 {
  if (main.monde) {
    const p = main.monde[i]!;
    return [p.x, -p.y, -p.z];
  }
  // Sans les points en mètres : l'image, remise à la même échelle sur ses deux côtés.
  const p = main.points[i]!;
  return [p.x * rapport, -p.y, -p.z * rapport];
}

/** Taille de la main (poignet → base du majeur), dans la même unité que `pointScene`. */
function tailleScene(main: MainVue, rapport: number): number {
  return distance(pointScene(main, POIGNET, rapport), pointScene(main, MAJEUR_BASE, rapport));
}

/**
 * Écart entre le bout du pouce et le bout de l'index, compté en « tailles de main ».
 * Doigts qui se touchent : environ 0,15. Main ouverte : plus de 0,6.
 */
export function ecartPince(main: MainVue, rapport = 16 / 9): number {
  const taille = tailleScene(main, rapport);
  if (taille < 1e-9) return Infinity;
  return distance(pointScene(main, POUCE_BOUT, rapport), pointScene(main, INDEX_BOUT, rapport)) / taille;
}

/** Le point de pince dans l'image : le milieu entre le bout du pouce et le bout de l'index. */
export function pointPince(main: MainVue): { x: number; y: number } {
  const a = main.points[POUCE_BOUT]!;
  const b = main.points[INDEX_BOUT]!;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Taille de la main dans l'image, en part de la hauteur de l'image (poignet → base du majeur).
 * Sert à estimer la profondeur avec une seule webcam : une main plus près paraît plus grande.
 */
export function tailleImage(main: MainVue, rapport = 16 / 9): number {
  const a = main.points[POIGNET]!;
  const b = main.points[MAJEUR_BASE]!;
  return Math.hypot((a.x - b.x) * rapport, a.y - b.y);
}

/** Poignet → base du majeur d'une main d'adulte, en mètres : les points « monde » sont ramenés à cette taille. */
const TAILLE_MONDE = 0.095;
const PAUME = [0, 1, 5, 9, 13, 17] as const;

/**
 * La taille qu'aurait la main dans l'image si la paume faisait face à la webcam. Une main qui tourne paraît
 * plus petite sans être plus loin : la paume vue est comparée à la même paume en mètres, sous le même angle.
 */
export function tailleSansRotation(main: MainVue, rapport = 16 / 9): number {
  const etalement = (points: readonly PointMain[], kx: number): number => {
    const x = PAUME.map((i) => points[i]!.x * kx);
    const y = PAUME.map((i) => points[i]!.y);
    const milieu = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
    const [mx, my] = [milieu(x), milieu(y)];
    return Math.sqrt(x.reduce((s, n, i) => s + (n - mx) ** 2 + (y[i]! - my) ** 2, 0));
  };
  const monde = main.monde ? etalement(main.monde, 1) : 0;
  if (monde > 1e-4) return (etalement(main.points, rapport) / monde) * TAILLE_MONDE;
  // Sans les mètres : la longueur dans les trois directions.
  return distance(pointScene({ points: main.points }, POIGNET, rapport), pointScene({ points: main.points }, MAJEUR_BASE, rapport));
}

/**
 * Orientation de la paume : trois axes bien droits, tirés du poignet, de la base de l'index et de
 * la base de l'auriculaire. `null` si la main est vue trop de profil pour le dire.
 */
export function reperePaume(main: MainVue, rapport = 16 / 9): Mat3 | null {
  const poignet = pointScene(main, POIGNET, rapport);
  const versIndex = unitaire(moins(pointScene(main, INDEX_BASE, rapport), poignet));
  const versAuriculaire = moins(pointScene(main, AURICULAIRE_BASE, rapport), poignet);
  if (!versIndex) return null;
  const normale = unitaire(croix(versIndex, versAuriculaire));
  if (!normale) return null;
  return depuisColonnes(versIndex, croix(normale, versIndex), normale);
}

function doigtTendu(main: MainVue, bout: number, rapport: number): boolean {
  const poignet = pointScene(main, POIGNET, rapport);
  // bout − 2 : l'articulation du milieu du doigt.
  return distance(pointScene(main, bout, rapport), poignet) > distance(pointScene(main, bout - 2, rapport), poignet) * 1.15;
}

/** Le bout du doigt est revenu vers le poignet, plus près que son articulation. */
function doigtReplie(main: MainVue, bout: number, rapport: number): boolean {
  const poignet = pointScene(main, POIGNET, rapport);
  return distance(pointScene(main, bout, rapport), poignet) < distance(pointScene(main, bout - 2, rapport), poignet);
}

/**
 * Le majeur montre : lui seul est tendu, l'index, l'annulaire et l'auriculaire sont repliés. Une pince garde
 * l'index à moitié ouvert, le signe « stop » tend les quatre doigts : les trois gestes ne se confondent pas.
 */
export function majeurMontre(main: MainVue, rapport = 16 / 9): boolean {
  return doigtTendu(main, MAJEUR_BOUT, rapport) && [INDEX_BOUT, 16, 20].every((bout) => doigtReplie(main, bout, rapport));
}

/**
 * La main fait le signe « stop » : quatre doigts tendus vers le haut, pouce écarté, main à plat
 * face à l'écran. C'est le geste « revenir ».
 */
export function mainOuverteFace(main: MainVue, rapport = 16 / 9): boolean {
  if (![INDEX_BOUT, MAJEUR_BOUT, 16, 20].every((bout) => doigtTendu(main, bout, rapport))) return false;
  if (ecartPince(main, rapport) < 0.6) return false;
  const repere = reperePaume(main, rapport);
  if (!repere) return false;
  // La normale de la paume pointe vers l'écran (ou droit à l'opposé : on ne distingue pas le dos).
  if (Math.abs(repere[8]) < 0.75) return false;
  const versHaut = unitaire(moins(pointScene(main, MAJEUR_BOUT, rapport), pointScene(main, POIGNET, rapport)));
  return Boolean(versHaut) && scalaire(versHaut!, [0, 1, 0]) > 0.8;
}
