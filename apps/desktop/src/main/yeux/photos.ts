import { randomUUID } from 'node:crypto';
import type { PhotoDiscussion, PhotoYeux } from '@jarvis/core';

export const PHOTOS_MAX = 20;
export const PHOTO_DUREE_MS = 30 * 60_000;

/** Les photos montrées à Jarvis : en mémoire seulement, 20 au plus, 30 minutes chacune. La discussion n'en garde que la référence. */
export class PhotosEnMemoire {
  private readonly photos = new Map<string, PhotoYeux>();

  constructor(private readonly maintenant: () => number = Date.now) {}

  garder(photo: PhotoYeux): PhotoDiscussion {
    this.nettoyer();
    const photoId = randomUUID();
    this.photos.set(photoId, photo);
    // Effacée à l'heure, même si plus personne ne regarde de photo.
    setTimeout(() => this.photos.delete(photoId), PHOTO_DUREE_MS).unref();
    while (this.photos.size > PHOTOS_MAX) this.photos.delete(this.photos.keys().next().value!);
    return { photoId, prisA: photo.prisA, camera: photo.camera };
  }

  lire(photoId: string): PhotoYeux | null {
    this.nettoyer();
    return this.photos.get(photoId) ?? null;
  }

  private nettoyer(): void {
    const limite = this.maintenant() - PHOTO_DUREE_MS;
    for (const [id, photo] of this.photos) if (photo.prisA < limite) this.photos.delete(id);
  }
}
