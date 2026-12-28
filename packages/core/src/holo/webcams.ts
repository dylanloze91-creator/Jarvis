/**
 * Holo desk — quelle webcam allumer. Jamais une autre à la place de celle choisie, jamais une au hasard
 * quand il y en a plusieurs, et jamais une que « Les yeux » disent dans une chambre ou une salle de bain.
 */
import { pieceInterdite, type WebcamYeux } from '../yeux/webcam.js';

/** Le nom gardé par « Les yeux » est coupé à 100 lettres : la comparaison aussi. */
const court = (nom: string): string => nom.slice(0, 100);

/** Les webcams que « Les yeux » disent dans une chambre ou une salle de bain. */
export const webcamsInterdites = (webcams: readonly WebcamYeux[] | undefined): string[] =>
  (webcams ?? []).filter(({ piece }) => pieceInterdite(piece)).map(({ nom }) => court(nom));

export const webcamHoloPermise = (nom: string, interdites: readonly string[]): boolean => nom !== '' && !interdites.includes(court(nom));

export type ChoixWebcams = { face: string; gauche: string; gaucheManque: boolean } | { raison: string };

/** `vues` : les noms donnés par Windows, dans l'ordre. */
export function choisirWebcams(vues: readonly string[], choix: { camFace: string; camGauche: string }, interdites: readonly string[]): ChoixWebcams {
  if (vues.length === 0) return { raison: 'Je ne trouve aucune webcam sur ce PC.' };
  const permises = vues.filter((nom) => webcamHoloPermise(nom, interdites));
  const { camFace, camGauche } = choix;
  let face = camFace;
  if (camFace) {
    if (!webcamHoloPermise(camFace, interdites)) return { raison: 'Cette webcam est notée dans une chambre ou une salle de bain : elle reste éteinte. Choisis-en une autre avec le bouton « Webcams ».' };
    if (!vues.includes(camFace)) return { raison: `« ${camFace} » n’est pas branchée. Je n’en allume pas une autre à sa place : choisis avec le bouton « Webcams ».` };
  } else {
    if (permises.length === 0) return { raison: 'Aucune webcam ne peut servir : elles sont sans nom, ou notées dans une chambre ou une salle de bain.' };
    if (vues.length > 1) return { raison: 'Il y a plusieurs webcams. Choisis celle qui est en face de toi avec le bouton « Webcams » : je n’en allume aucune sans ton choix.' };
    face = permises[0]!;
  }
  if (vues.filter((nom) => nom === face).length > 1) return { raison: 'Deux webcams portent le même nom : je ne sais pas laquelle allumer. Débranches-en une.' };
  const veutGauche = camGauche !== '' && camGauche !== face;
  const gauche = veutGauche && webcamHoloPermise(camGauche, interdites) && vues.filter((nom) => nom === camGauche).length === 1 ? camGauche : '';
  return { face, gauche, gaucheManque: veutGauche && !gauche };
}
