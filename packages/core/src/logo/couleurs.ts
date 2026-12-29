/**
 * Retrouver les quelques aplats d'un logo dans une image abîmée. Un pixel de bord
 * est un mélange de deux aplats : on le lit comme « tant de l'un, tant de l'autre »,
 * au lieu d'en faire une couleur de plus.
 */

import type { Couleur, Image } from './types.js';

/** Couleur pondérée par son opacité : un mélange de pixels reste un mélange de ces valeurs. */
export function premultiplie(image: Image): Float32Array {
  const out = new Float32Array(image.width * image.height * 4);
  for (let i = 0; i < out.length; i += 4) {
    const a = image.data[i + 3]!;
    out[i] = (image.data[i]! * a) / 255;
    out[i + 1] = (image.data[i + 1]! * a) / 255;
    out[i + 2] = (image.data[i + 2]! * a) / 255;
    out[i + 3] = a;
  }
  return out;
}

/** Moyenne 3 × 3 pondérée : efface le grain avant de compter les couleurs. */
export function adoucir(pix: Float32Array, width: number, height: number): Float32Array {
  const out = new Float32Array(pix.length);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      for (let c = 0; c < 4; c += 1) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1) {
            const xx = Math.min(width - 1, Math.max(0, x + dx));
            const yy = Math.min(height - 1, Math.max(0, y + dy));
            s += pix[(yy * width + xx) * 4 + c]! * (2 - Math.abs(dx)) * (2 - Math.abs(dy));
          }
        out[(y * width + x) * 4 + c] = s / 16;
      }
  return out;
}

export const distance = (pix: Float32Array, i: number, c: Couleur): number =>
  Math.hypot(pix[i]! - c[0], pix[i + 1]! - c[1], pix[i + 2]! - c[2], pix[i + 3]! - c[3]);

/** Où se trouve le pixel entre `a` et `b` (t de 0 à 1), et à quelle distance de ce trait. */
export function entre(pix: Float32Array, i: number, a: Couleur, b: Couleur): { t: number; ecart: number } {
  let pv = 0;
  let vv = 0;
  for (let c = 0; c < 4; c += 1) {
    const v = b[c]! - a[c]!;
    pv += (pix[i + c]! - a[c]!) * v;
    vv += v * v;
  }
  const t = vv ? Math.min(1, Math.max(0, pv / vv)) : 0;
  let d = 0;
  for (let c = 0; c < 4; c += 1) d += (pix[i + c]! - a[c]! - t * (b[c]! - a[c]!)) ** 2;
  return { t, ecart: Math.sqrt(d) };
}

/** Écart entre un pixel et ses voisins : petit au milieu d'un aplat, grand sur un bord. */
export function contraste(pix: Float32Array, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      let max = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
        const j = (yy * width + xx) * 4;
        max = Math.max(max, Math.hypot(pix[i]! - pix[j]!, pix[i + 1]! - pix[j + 1]!, pix[i + 2]! - pix[j + 2]!, pix[i + 3]! - pix[j + 3]!));
      }
      out[y * width + x] = max;
    }
  return out;
}

/** Au-delà, deux couleurs sont des aplats différents. */
const ECART_COULEURS = 60;

/**
 * Les aplats : les couleurs les plus présentes là où l'image est calme. Une couleur
 * située entre deux autres n'est gardée que si elle occupe une vraie surface.
 */
export function palette(pix: Float32Array, calme: Float32Array, pixels: number): Couleur[] {
  const cases = new Map<number, { poids: number; calmes: number; s: number[] }>();
  for (let p = 0; p < pixels; p += 1) {
    const i = p * 4;
    const cle = ((pix[i]! / 24) | 0) * 1331 + ((pix[i + 1]! / 24) | 0) * 121 + ((pix[i + 2]! / 24) | 0) * 11 + ((pix[i + 3]! / 24) | 0);
    let c = cases.get(cle);
    if (!c) cases.set(cle, (c = { poids: 0, calmes: 0, s: [0, 0, 0, 0] }));
    const poids = calme[p]! < 30 ? 1 : 0.03;
    c.poids += poids;
    if (calme[p]! < 30) c.calmes += 1;
    for (let k = 0; k < 4; k += 1) c.s[k]! += pix[i + k]! * poids;
  }
  const candidats = [...cases.values()].sort((a, b) => b.poids - a.poids);
  const choisies: Couleur[] = [];
  for (const c of candidats) {
    if (choisies.length > 12) break;
    if (c.poids < pixels * 0.004) break;
    const couleur = c.s.map((v) => v / c.poids) as unknown as Couleur;
    const point = Float32Array.from(couleur);
    if (choisies.some((autre) => distance(point, 0, autre) < ECART_COULEURS)) continue;
    const melange = choisies.some((a, k) =>
      choisies.slice(k + 1).some((b) => {
        const m = entre(point, 0, a, b);
        return m.ecart < 30 && m.t > 0.12 && m.t < 0.88;
      }),
    );
    if (melange && c.calmes < pixels * 0.012) continue;
    choisies.push(couleur);
  }
  return choisies;
}
