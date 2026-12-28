import { nativeImage } from 'electron';

/**
 * La même photo, un peu recadrée et réduite : ce qui est vraiment écrit se relit, ce qui est inventé change.
 * En cas d'échec, la photo telle quelle.
 */
export function varierPhoto(octets: Uint8Array, essai: number): Uint8Array {
  const image = nativeImage.createFromBuffer(Buffer.from(octets));
  if (image.isEmpty()) return octets;
  const { width, height } = image.getSize();
  const marge = essai === 0 ? 0.04 : 0.08;
  const x = Math.round(width * marge);
  const y = Math.round(height * marge);
  const cadre = image.crop({ x, y, width: width - 2 * x, height: height - 2 * y });
  const reduite = essai === 0 ? cadre.resize({ width: Math.max(1, Math.round((width - 2 * x) * 0.85)), quality: 'best' }) : cadre;
  const jpeg = reduite.toJPEG(94);
  return jpeg.byteLength ? new Uint8Array(jpeg) : octets;
}
