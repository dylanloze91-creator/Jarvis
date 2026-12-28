import { PHOTO_COTE_MAX, tailleReduite } from '@jarvis/core';

/**
 * Une photo pour les yeux : remise dans le sens noté par l'appareil, ramenée à `PHOTO_COTE_MAX`, en
 * JPEG. Une photo de téléphone entière dépasse ce que lit le modèle de vision. En cas d'échec, elle
 * part telle quelle.
 */
export async function reduirePourLesYeux<T extends { mime: string; dataBase64: string }>(photo: T): Promise<T> {
  let image: ImageBitmap | null = null;
  try {
    const octets = Uint8Array.from(atob(photo.dataBase64), (c) => c.charCodeAt(0));
    image = await createImageBitmap(new Blob([octets], { type: photo.mime }), { imageOrientation: 'from-image' });
    const taille = tailleReduite(image.width, image.height, PHOTO_COTE_MAX);
    const canvas = document.createElement('canvas');
    canvas.width = taille.largeur;
    canvas.height = taille.hauteur;
    const dessin = canvas.getContext('2d');
    if (!dessin) return photo;
    // Le transparent d'un PNG deviendrait noir en JPEG.
    dessin.fillStyle = '#fff';
    dessin.fillRect(0, 0, taille.largeur, taille.hauteur);
    dessin.imageSmoothingQuality = 'high';
    dessin.drawImage(image, 0, 0, taille.largeur, taille.hauteur);
    const url = canvas.toDataURL('image/jpeg', 0.92);
    return url.startsWith('data:image/jpeg') ? { ...photo, mime: 'image/jpeg', dataBase64: url.slice(url.indexOf(',') + 1) } : photo;
  } catch {
    return photo;
  } finally {
    image?.close();
  }
}
