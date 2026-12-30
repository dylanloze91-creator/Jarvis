/** Une image en mémoire : 4 octets par pixel (rouge, vert, bleu, opacité), ligne par ligne. */
export interface Image {
  width: number;
  height: number;
  data: Uint8Array;
}

export type Point = readonly [number, number];
export type Couleur = readonly [number, number, number, number];
