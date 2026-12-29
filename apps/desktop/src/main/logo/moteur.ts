/**
 * Le moteur de logos, de PNG à PNG (carte 15d). Sans Electron : le bouton et
 * l'enregistrement viendront avec la suite, qui pourra aussi lire les JPEG.
 * L'image reçue n'est jamais modifiée.
 */

import { redessinerLogo, type DemandeLogo, type ImageLogo, type ResultatLogo } from '@jarvis/core';
import { decodePng, encodeRgbaPng } from '../images/png';
import { imageDimensions } from '../images/imageInfo';

export type ResultatPng =
  | (Omit<Extract<ResultatLogo, { pret: true }>, 'image'> & { png: Buffer })
  | Extract<ResultatLogo, { pret: false }>;

export function versRgba(fichier: Buffer): ImageLogo {
  const { width, height, channels, pixels } = decodePng(fichier);
  const data = new Uint8Array(width * height * 4);
  for (let p = 0; p < width * height; p += 1) {
    const i = p * channels;
    const gris = channels <= 2;
    data[p * 4] = pixels[i]!;
    data[p * 4 + 1] = pixels[gris ? i : i + 1]!;
    data[p * 4 + 2] = pixels[gris ? i : i + 2]!;
    data[p * 4 + 3] = channels === 4 ? pixels[i + 3]! : channels === 2 ? pixels[i + 1]! : 255;
  }
  return { width, height, data };
}

export function redessinerLogoPng(fichier: Buffer, demande: DemandeLogo): ResultatPng {
  const taille = imageDimensions(fichier);
  if (taille && taille.width * taille.height > 4_000_000) {
    return { pret: false, raison: 'L’image est bien trop grande pour un petit logo à redessiner.', aDemander: 'Donne une version réduite en PNG.' };
  }
  let image: ImageLogo;
  try {
    image = versRgba(fichier);
  } catch {
    return {
      pret: false,
      raison: 'Je n’arrive pas à lire ce fichier.',
      aDemander: 'Enregistre-le en PNG ordinaire (couleurs vraies, pas de palette), puis recommence.',
    };
  }
  const resultat = redessinerLogo(image, demande);
  if (!resultat.pret) return resultat;
  const { image: sortie, ...reste } = resultat;
  return { ...reste, png: encodeRgbaPng(sortie.width, sortie.height, Buffer.from(sortie.data)) };
}
