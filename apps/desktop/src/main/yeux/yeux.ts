import {
  demandeWebcam,
  lireVideoJointe,
  photoPourLesYeux,
  typeDesOctets,
  webcamsPermises,
  YEUX_IMAGE_MAX,
  type DemandeWebcam,
  type PhotoDiscussion,
  type PhotoYeux,
  type Settings,
  type VideoYeux,
  type WebcamYeux,
} from '@jarvis/core';
import { PhotosEnMemoire } from './photos.js';
import type { SourceWebcam } from './webcam.js';
import type { EntreeRegarderVideo, RegarderVideo, SortieRegarderVideo } from './regarderVideo.js';
import type { EntreeRegarder, Regarder, SortieRegarder } from './regarder.js';

/** Les yeux de Jarvis : la seule porte de la session vers les photos montrées. Coupés par défaut. */
export interface Yeux {
  actif(): boolean;
  /** Garde en mémoire une photo jointe pour les yeux. `null` : yeux coupés, demande d'image, ou ni JPEG ni PNG. */
  recevoir(photos: readonly { dataBase64: string }[], question: string): PhotoDiscussion | null;
  /** Carte 15f — une photo de ticket, quel que soit le texte. `null` : yeux coupés, ou ni JPEG ni PNG. */
  recevoirTicket(photos: readonly { dataBase64: string }[]): PhotoDiscussion | null;
  /** Une vidéo jointe, contrôlée. Seule sa première image reste en mémoire après la réponse. */
  recevoirVideo(video: unknown): { photo: PhotoDiscussion; video: VideoYeux } | { dit: string };
  regarderVideo(entree: EntreeRegarderVideo): Promise<SortieRegarderVideo>;
  /** « Regarde le bureau » : la webcam permise. `null` : yeux coupés, aucune webcam cochée, ou une autre demande. */
  demandeWebcam(texte: string): DemandeWebcam | null;
  /** Prend une photo avec cette webcam, encore permise à cet instant, et la garde en mémoire. */
  prendre(webcam: WebcamYeux, signal?: AbortSignal): Promise<PhotoDiscussion | { raison: string }>;
  /** `null` : photo plus en mémoire (30 minutes). */
  regarder(photoId: string, entree: Omit<EntreeRegarder, 'photo'>): Promise<SortieRegarder | null>;
  lire(photoId: string): PhotoYeux | null;
}

export function creerYeux(options: { getSettings: () => Settings; regarder: Regarder; regarderVideo?: RegarderVideo; webcam?: SourceWebcam; maintenant?: () => number }): Yeux {
  const maintenant = options.maintenant ?? Date.now;
  const photos = new PhotosEnMemoire(maintenant);
  const actif = (): boolean => options.getSettings().yeux?.enabled === true;
  const permises = (): WebcamYeux[] => (actif() && options.webcam ? webcamsPermises(options.getSettings().yeux?.webcams) : []);
  const garderJointe = (jointes: readonly { dataBase64: string }[]): PhotoDiscussion | null => {
    if (!actif()) return null;
    for (const { dataBase64 } of jointes) {
      const octets = new Uint8Array(Buffer.from(dataBase64, 'base64'));
      const type = octets.byteLength <= YEUX_IMAGE_MAX ? typeDesOctets(octets) : null;
      if (type) return photos.garder({ octets, type, prisA: maintenant(), camera: 'Photo jointe' });
    }
    return null;
  };
  return {
    actif,
    recevoirVideo(jointe) {
      if (!actif() || !options.regarderVideo) return { dit: 'Pour que je regarde une vidéo, allume « Les yeux » dans les réglages.' };
      const lue = lireVideoJointe(jointe, (base64) => new Uint8Array(Buffer.from(base64, 'base64')), maintenant());
      if (!lue.ok) return { dit: `Je n’ai pas pu lire cette vidéo : ${lue.raison}.` };
      const { video } = lue;
      return { video, photo: photos.garder({ octets: video.images[0]!.octets, type: 'image/jpeg', prisA: video.recuA, camera: 'Vidéo jointe' }) };
    },
    regarderVideo(entree) {
      if (!options.regarderVideo) throw new Error('les yeux ne savent pas regarder une vidéo ici');
      return options.regarderVideo(entree);
    },
    demandeWebcam: (texte) => demandeWebcam(texte, permises()),
    async prendre(webcam, signal) {
      if (!permises().some(({ nom, piece }) => nom === webcam.nom && piece === webcam.piece)) return { raison: 'Cette webcam n’est plus permise.' };
      const photo = await options.webcam!.photo(webcam, signal);
      return 'raison' in photo ? photo : photos.garder(photo);
    },
    recevoir: (jointes, question) => (photoPourLesYeux(question) ? garderJointe(jointes) : null),
    recevoirTicket: (jointes) => garderJointe(jointes),
    async regarder(photoId, entree) {
      const photo = photos.lire(photoId);
      return photo ? options.regarder({ ...entree, photo }) : null;
    },
    lire: (photoId) => photos.lire(photoId),
  };
}
