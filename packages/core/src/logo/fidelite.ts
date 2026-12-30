/**
 * Le dessin n'a-t-il rien perdu ni repeint ? Il est rendu à la taille de l'image
 * reçue, puis comparé à elle pixel par pixel. Un pixel est juste s'il est une des
 * couleurs que le dessin montre tout près de lui, ou un mélange de deux d'entre
 * elles (un bord flou). Sinon il y avait là autre chose.
 */

import { entre } from './couleurs.js';
import type { Couleur, Image } from './types.js';

/** Distance, sur l'image reçue, où une couleur du dessin compte encore comme « tout près ». */
const PRES = 2;
/** Au-delà, ce n'est plus du grain ni de la compression. */
const ECART = 32;
/**
 * Pixels faux entourés de pixels faux. Un bord décalé laisse un liseré presque sans
 * intérieur (7 au plus sur les dix logos d'essai) ; un élément perdu, une zone pleine.
 */
const ZONE_MAX = 12;

/** `recue` et `couleurs` sont pondérées par l'opacité ; `rendu` est à la taille de `recue`. */
export function elementPerdu(recue: Float32Array, rendu: Image, couleurs: readonly Couleur[]): boolean {
  const { width, height } = rendu;
  const pixels = width * height;
  // Pour chaque pixel du dessin, sa couleur franche (un bit), ou rien sur un bord lissé.
  const franc = new Int32Array(pixels);
  for (let p = 0; p < pixels; p += 1) {
    const i = p * 4;
    const a = rendu.data[i + 3]!;
    couleurs.forEach((c, k) => {
      const d = Math.hypot(
        (rendu.data[i]! * a) / 255 - c[0],
        (rendu.data[i + 1]! * a) / 255 - c[1],
        (rendu.data[i + 2]! * a) / 255 - c[2],
        a - c[3],
      );
      if (d < 20) franc[p] = 1 << k;
    });
  }
  const faux = new Uint8Array(pixels);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      let vues = 0;
      for (let yy = Math.max(0, y - PRES); yy <= Math.min(height - 1, y + PRES); yy += 1)
        for (let xx = Math.max(0, x - PRES); xx <= Math.min(width - 1, x + PRES); xx += 1) vues |= franc[yy * width + xx]!;
      if (!vues) continue;
      const i = (y * width + x) * 4;
      let proche = false;
      for (let k = 0; k < couleurs.length && !proche; k += 1) {
        if (!(vues & (1 << k))) continue;
        for (let l = k; l < couleurs.length && !proche; l += 1) {
          if (vues & (1 << l)) proche = entre(recue, i, couleurs[k]!, couleurs[l]!).ecart <= ECART;
        }
      }
      if (!proche) faux[y * width + x] = 1;
    }
  const coeur = Uint8Array.from(faux, (v, p) => {
    const x = p % width;
    return v && x > 0 && x < width - 1 && faux[p - 1] && faux[p + 1] && faux[p - width] && faux[p + width] ? 1 : 0;
  });
  // Les zones pleines se comptent sur les pixels faux qui se touchent.
  for (let depart = 0; depart < pixels; depart += 1) {
    if (!faux[depart]) continue;
    faux[depart] = 0;
    const pile = [depart];
    let pleins = 0;
    while (pile.length) {
      const p = pile.pop()!;
      pleins += coeur[p]!;
      const x = p % width;
      for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width]) {
        if (q >= 0 && q < pixels && faux[q]) {
          faux[q] = 0;
          pile.push(q);
        }
      }
    }
    if (pleins > ZONE_MAX) return true;
  }
  return false;
}
