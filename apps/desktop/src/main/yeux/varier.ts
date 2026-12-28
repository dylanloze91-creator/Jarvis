import { nativeImage, type NativeImage } from 'electron';
import type { Quart } from './regarder.js';
import { tournerPixels } from './tourner.js';

/** Côté le plus long d'une photo tournée : assez pour lire, sans copier des dizaines de Mo. */
const COTE_TOURNEE = 1_600;

/** La même image tournée d'un quart de tour (1 : sens des aiguilles d'une montre, 3 : l'autre). */
function tourner(image: NativeImage, quart: 1 | 3): NativeImage {
  const taille = image.getSize();
  const echelle = Math.min(1, COTE_TOURNEE / Math.max(taille.width, taille.height));
  const petite = echelle < 1 ? image.resize({ width: Math.max(1, Math.round(taille.width * echelle)), quality: 'best' }) : image;
  const { width, height } = petite.getSize();
  const depart = petite.toBitmap();
  if (depart.length !== width * height * 4) return image;
  return nativeImage.createFromBitmap(tournerPixels(depart, width, height, quart), { width: height, height: width });
}

/**
 * La même photo, un peu recadrée et réduite : ce qui est vraiment écrit se relit, ce qui est inventé change.
 * En cas d'échec, la photo telle quelle.
 */
export function varierPhoto(octets: Uint8Array, essai: number, quart: Quart = 0): Uint8Array {
  const image = nativeImage.createFromBuffer(Buffer.from(octets));
  if (image.isEmpty()) return octets;
  const { width, height } = image.getSize();
  const marge = essai === 0 ? 0.04 : 0.08;
  const x = Math.round(width * marge);
  const y = Math.round(height * marge);
  const cadre = image.crop({ x, y, width: width - 2 * x, height: height - 2 * y });
  const reduite = essai === 0 ? cadre.resize({ width: Math.max(1, Math.round((width - 2 * x) * 0.85)), quality: 'best' }) : cadre;
  const jpeg = (quart ? tourner(reduite, quart) : reduite).toJPEG(94);
  return jpeg.byteLength ? new Uint8Array(jpeg) : octets;
}
