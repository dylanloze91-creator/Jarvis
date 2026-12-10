/**
 * Une photo JPEG jointe dans la fenêtre, préparée comme celle du téléphone (« Montrer à Jarvis ») :
 * remise dans le bon sens (le sens noté par l'appareil photo) et ramenée à `PHOTO_COTE_MAX` pour son
 * plus grand côté. Sans cela, une photo d'iPhone entière (12 à 24 Mpx) dépasse le contexte du modèle
 * de vision : Ollama la refuse.
 *
 * Seules les photos JPEG plus grandes que la limite sont touchées ; une image plus petite, un PNG
 * (transparence) ou un WebP partent tels quels. En cas d'échec, la photo part telle quelle : le
 * processus principal a son propre filet (nouvel essai avec un contexte double).
 */
import { PHOTO_COTE_MAX, tailleReduite } from '@jarvis/core';

export async function reduirePhotoJointe(file: File): Promise<{ dataUrl: string; reduite: boolean } | null> {
  if (file.type !== 'image/jpeg' && !/\.jpe?g$/i.test(file.name)) return null;
  let image: ImageBitmap | null = null;
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const taille = tailleReduite(image.width, image.height, PHOTO_COTE_MAX);
    if (!taille.reduite) return null;
    const canvas = document.createElement('canvas');
    canvas.width = taille.largeur;
    canvas.height = taille.hauteur;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, taille.largeur, taille.hauteur);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    return dataUrl.startsWith('data:image/jpeg') ? { dataUrl, reduite: true } : null;
  } catch {
    return null;
  } finally {
    image?.close();
  }
}
