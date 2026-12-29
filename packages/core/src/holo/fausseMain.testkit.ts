/**
 * Holo desk — une fausse main pour les essais : 21 points inventés, jamais une vraie image.
 *
 * La main est construite à plat, doigts vers le haut, puis tournée et posée dans l'image de façon
 * que son point de pince tombe où on le demande.
 */
import type { Vec3 } from '../atelier/stl.js';
import type { MainHolo } from './gestes.js';
import type { PointMain } from './mains.js';
import { appliquer, IDENTITE3, type Mat3 } from './vecteurs.js';

export interface FausseMain {
  /** Où tombe le point de pince dans l'image « comme à l'écran » (0 à 1). */
  x: number;
  y: number;
  /** Vrai : pouce et index se touchent. Un nombre : l'écart voulu, en tailles de main. */
  pince?: boolean | number;
  /** Rotation de la main dans le repère de la scène. */
  rotation?: Mat3;
  /** Taille de la main dans l'image (poignet → base du majeur, part de la hauteur). */
  taille?: number;
  /** Profondeur donnée au moteur. */
  z?: number;
  /** Faux : doigts repliés (un poing), pour ne pas faire le geste « revenir ». */
  doigtsTendus?: boolean;
  /** Vrai : le majeur seul est tendu, et c'est son bout qui tombe en (x, y). */
  majeur?: boolean;
}

const RAPPORT = 16 / 9;
/** Poignet → base du majeur, en mètres. */
const TAILLE_M = 0.095;

function squelette(ecart: number, tendus: boolean): Vec3[] {
  const bases: Vec3[] = [
    [-0.025, 0.09, 0],
    [0, TAILLE_M, 0],
    [0.02, 0.09, 0],
    [0.04, 0.08, 0],
  ];
  const longueurs = [0.08, 0.088, 0.08, 0.062];
  const p: Vec3[] = Array.from({ length: 21 }, (): Vec3 => [0, 0, 0]);
  p[1] = [-0.03, 0.02, 0];
  p[2] = [-0.05, 0.045, 0];
  p[3] = [-0.062, 0.065, 0];
  // Point où les deux doigts se rejoignent quand ils pincent.
  const rencontre: Vec3 = [-0.05, 0.115, 0.02];
  const demi = (ecart * TAILLE_M) / 2;
  p[4] = [rencontre[0] - demi, rencontre[1], rencontre[2]];
  bases.forEach((base, doigt) => {
    const i = 5 + doigt * 4;
    const l = longueurs[doigt]!;
    p[i] = base;
    if (tendus) {
      p[i + 1] = [base[0], base[1] + l * 0.45, 0];
      p[i + 2] = [base[0], base[1] + l * 0.75, 0];
      p[i + 3] = [base[0], base[1] + l, 0];
    } else {
      // Doigt replié vers la paume.
      p[i + 1] = [base[0], base[1] + l * 0.4, 0.02];
      p[i + 2] = [base[0], base[1] + l * 0.3, 0.045];
      p[i + 3] = [base[0], base[1] + l * 0.1, 0.04];
    }
  });
  // L'index vient à la rencontre du pouce.
  if (ecart < 0.9) {
    p[8] = [rencontre[0] + demi, rencontre[1], rencontre[2]];
    p[7] = [(p[5]![0] + p[8]![0]) / 2, p[5]![1] + 0.03, 0.015];
    p[6] = [p[5]![0], p[5]![1] + 0.02, 0.008];
  }
  return p;
}

export function fausseMain(options: FausseMain): MainHolo {
  if (options.majeur) {
    const { points, ...reste } = construire({ ...options, majeur: false, doigtsTendus: false }, true);
    const [dx, dy] = [options.x - points[12]!.x, options.y - points[12]!.y];
    return { ...reste, points: points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) };
  }
  return construire(options, false);
}

function construire(options: FausseMain, majeur: boolean): MainHolo {
  const ecart = options.pince === true ? 0.12 : options.pince === false || options.pince === undefined ? 1 : options.pince;
  const rotation = options.rotation ?? IDENTITE3;
  const base = squelette(ecart, options.doigtsTendus ?? true);
  if (majeur) squelette(1, true).slice(9, 13).forEach((p, i) => (base[9 + i] = p));
  const modele = base.map((v) => appliquer(rotation, v));
  // Mètres → hauteurs d'image.
  const k = (options.taille ?? 0.18) / TAILLE_M;
  const pinceScene: Vec3 = [(modele[4]![0] + modele[8]![0]) / 2, (modele[4]![1] + modele[8]![1]) / 2, 0];
  const points: PointMain[] = modele.map((v) => ({
    x: options.x + ((v[0] - pinceScene[0]) * k) / RAPPORT,
    y: options.y - (v[1] - pinceScene[1]) * k,
    z: (-v[2] * k) / RAPPORT,
  }));
  // Points « monde » de MediaPipe : mètres, y vers le bas, z qui s'éloigne de la caméra.
  const monde: PointMain[] = modele.map((v) => ({ x: v[0], y: -v[1], z: -v[2] }));
  return { points, monde, z: options.z ?? 0 };
}

export const RAPPORT_ESSAI = RAPPORT;
