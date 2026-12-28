import { photoPourLesYeux, typeDesOctets, YEUX_IMAGE_MAX, type PhotoDiscussion, type PhotoYeux, type Settings } from '@jarvis/core';
import { PhotosEnMemoire } from './photos.js';
import type { EntreeRegarder, Regarder, SortieRegarder } from './regarder.js';

/** Les yeux de Jarvis : la seule porte de la session vers les photos montrées. Coupés par défaut. */
export interface Yeux {
  actif(): boolean;
  /** Garde en mémoire une photo jointe pour les yeux. `null` : yeux coupés, demande d'image, ou ni JPEG ni PNG. */
  recevoir(photos: readonly { dataBase64: string }[], question: string): PhotoDiscussion | null;
  /** `null` : photo plus en mémoire (30 minutes). */
  regarder(photoId: string, entree: Omit<EntreeRegarder, 'photo'>): Promise<SortieRegarder | null>;
  lire(photoId: string): PhotoYeux | null;
}

export function creerYeux(options: { getSettings: () => Settings; regarder: Regarder; maintenant?: () => number }): Yeux {
  const maintenant = options.maintenant ?? Date.now;
  const photos = new PhotosEnMemoire(maintenant);
  const actif = (): boolean => options.getSettings().yeux?.enabled === true;
  return {
    actif,
    recevoir(jointes, question) {
      if (!actif() || !photoPourLesYeux(question)) return null;
      for (const { dataBase64 } of jointes) {
        const octets = new Uint8Array(Buffer.from(dataBase64, 'base64'));
        const type = octets.byteLength <= YEUX_IMAGE_MAX ? typeDesOctets(octets) : null;
        if (type) return photos.garder({ octets, type, prisA: maintenant(), camera: 'Photo jointe' });
      }
      return null;
    },
    async regarder(photoId, entree) {
      const photo = photos.lire(photoId);
      return photo ? options.regarder({ ...entree, photo }) : null;
    },
    lire: (photoId) => photos.lire(photoId),
  };
}
