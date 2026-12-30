/**
 * Remplir des contours dans une image, avec des bords lissés. Chaque forme est peinte
 * par-dessus les précédentes, sur la même grille fine : deux couleurs qui se touchent
 * ne laissent pas de liseré entre elles.
 */

import type { Couleur, Image, Point } from './types.js';

export interface Forme {
  couleur: Couleur;
  /** Contours fermés ; un contour dans un autre fait un trou (pair-impair). */
  contours: readonly (readonly Point[])[];
}

/** Sous-points par pixel et par côté. */
const FIN = 4;

/** `formes` en coordonnées d'un dessin `largeur × hauteur`, rendues à `width × height`. */
export function peindre(
  formes: readonly Forme[],
  largeur: number,
  hauteur: number,
  width: number,
  height: number,
): Image {
  const data = new Uint8Array(width * height * 4);
  const sx = (width * FIN) / largeur;
  const sy = (height * FIN) / hauteur;
  const ligne = new Int16Array(width * FIN);
  const aretes = formes.map((forme) => {
    const liste: { y0: number; y1: number; x: number; pente: number }[] = [];
    for (const contour of forme.contours) {
      for (let i = 0; i < contour.length; i += 1) {
        const [ax, ay] = contour[i]!;
        const [bx, by] = contour[(i + 1) % contour.length]!;
        if (ay === by) continue;
        const haut = ay < by;
        const x0 = (haut ? ax : bx) * sx;
        const y0 = (haut ? ay : by) * sy;
        const x1 = (haut ? bx : ax) * sx;
        const y1 = (haut ? by : ay) * sy;
        liste.push({ y0, y1, x: x0, pente: (x1 - x0) / (y1 - y0) });
      }
    }
    return liste;
  });
  const somme = new Float64Array(width * 4);
  // Couleur de chaque forme déjà multipliée par son opacité : la boucle la plus chaude.
  const teintes = Float64Array.from(
    formes.flatMap(({ couleur: [r, g, b, a] }) => [r * a, g * a, b * a, a]),
  );
  for (let y = 0; y < height; y += 1) {
    somme.fill(0);
    for (let s = 0; s < FIN; s += 1) {
      const yf = y * FIN + s + 0.5;
      ligne.fill(-1);
      aretes.forEach((liste, index) => {
        const xs: number[] = [];
        for (const a of liste) if (yf >= a.y0 && yf < a.y1) xs.push(a.x + (yf - a.y0) * a.pente);
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const debut = Math.max(0, Math.ceil(xs[k]! - 0.5));
          const fin = Math.min(width * FIN, Math.ceil(xs[k + 1]! - 0.5));
          if (fin > debut) ligne.fill(index, debut, fin);
        }
      });
      for (let x = 0; x < width * FIN; x += 1) {
        const index = ligne[x]!;
        if (index < 0) continue;
        const p = ((x / FIN) | 0) * 4;
        const t = index * 4;
        somme[p] = somme[p]! + teintes[t]!;
        somme[p + 1] = somme[p + 1]! + teintes[t + 1]!;
        somme[p + 2] = somme[p + 2]! + teintes[t + 2]!;
        somme[p + 3] = somme[p + 3]! + teintes[t + 3]!;
      }
    }
    for (let x = 0; x < width; x += 1) {
      const p = x * 4;
      const a = somme[p + 3]!;
      const q = (y * width + x) * 4;
      if (a === 0) continue;
      data[q] = Math.round(somme[p]! / a);
      data[q + 1] = Math.round(somme[p + 1]! / a);
      data[q + 2] = Math.round(somme[p + 2]! / a);
      data[q + 3] = Math.round(a / (FIN * FIN));
    }
  }
  return { width, height, data };
}
