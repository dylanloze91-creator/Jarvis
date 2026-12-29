/**
 * Holo desk — l'intérieur et l'extérieur de la pièce, calculés à côté : sur une pièce détaillée, cela
 * prend plus d'une seconde, et la vidéo ne doit pas se figer pendant ce temps.
 */
import { lireStl, paroisInterieures } from '@jarvis/core';

export interface DemandeZones {
  numero: number;
  stl: Uint8Array;
}
export interface ZonesCalculees {
  numero: number;
  interieur: Uint8Array | null;
}

const ici = self as unknown as { onmessage: ((e: MessageEvent<DemandeZones>) => void) | null; postMessage(message: ZonesCalculees): void };
ici.onmessage = ({ data }) => {
  let interieur: Uint8Array | null = null;
  try {
    interieur = paroisInterieures(lireStl(data.stl));
  } catch {
    // Fichier illisible : la page l'a déjà dit en l'affichant.
  }
  ici.postMessage({ numero: data.numero, interieur });
};
