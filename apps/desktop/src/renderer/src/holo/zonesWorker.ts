/**
 * Holo desk — l'intérieur, l'extérieur et les endroits à soutenir de la pièce, calculés à côté : sur une pièce détaillée, cela
 * prend plus d'une seconde, et la vidéo ne doit pas se figer pendant ce temps.
 */
import { facesASupport, lireStl, paroisInterieures } from '@jarvis/core';

export interface DemandeZones {
  numero: number;
  stl: Uint8Array;
}
export interface ZonesCalculees {
  numero: number;
  interieur: Uint8Array | null;
  /** Un par triangle ; `null` : le fichier n'a pas pu être lu. */
  supports: Uint8Array | null;
}

const ici = self as unknown as { onmessage: ((e: MessageEvent<DemandeZones>) => void) | null; postMessage(message: ZonesCalculees): void };
ici.onmessage = ({ data }) => {
  let interieur: Uint8Array | null = null;
  let supports: Uint8Array | null = null;
  try {
    const maillage = lireStl(data.stl);
    supports = Uint8Array.from(facesASupport(maillage.positions), Number);
    interieur = paroisInterieures(maillage);
  } catch {
    // Fichier illisible : la page l'a déjà dit en l'affichant.
  }
  ici.postMessage({ numero: data.numero, interieur, supports });
};
