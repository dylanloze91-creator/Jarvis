/**
 * Les petits détails que le flou a mangés : une lettre de huit pixels, un point, un filet. Le dessin ne peut pas
 * les refaire sans les inventer, et le contrôle du dessin (`fidelite.ts`) ne les voit pas : ils n'ont pas
 * d'intérieur. Ici on les cherche sur l'image reçue elle-même, avant de dessiner.
 */
import { distance } from './couleurs.js';
import type { Couleur } from './types.js';

export interface Details {
  /** Les taches d'une couleur qui n'atteignent nulle part cette couleur (tailles, en pixels reçus). */
  sansCoeur: number[];
  /** Les taches pâles au milieu d'un aplat, loin de tout autre aplat net : taille et écart le plus fort. */
  pales: { taille: number; pic: number }[];
}

/** `aplat` : la couleur dominante de chaque pixel ; `pur` : le pixel est franchement de cette couleur. */
export function chercherDetails(doux: Float32Array, aplat: Uint8Array, pur: Uint8Array, couleurs: readonly Couleur[], width: number, height: number, ecartMin = 28, rayon = 2): Details {
  const pixels = width * height;
  const tache = new Int32Array(pixels).fill(-1);
  const tailles: number[] = [];
  const francs: number[] = [];
  for (let depart = 0; depart < pixels; depart += 1) {
    if (tache[depart]! >= 0) continue;
    const id = tailles.length;
    tache[depart] = id;
    const pile = [depart];
    let taille = 0;
    let franc = 0;
    while (pile.length) {
      const p = pile.pop()!;
      taille += 1;
      franc += pur[p]!;
      const x = p % width;
      for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width]) {
        if (q >= 0 && q < pixels && tache[q]! < 0 && aplat[q] === aplat[p]) {
          tache[q] = id;
          pile.push(q);
        }
      }
    }
    tailles.push(taille);
    francs.push(franc);
  }
  const sansCoeur = tailles.filter((taille, id) => francs[id] === 0 && taille >= 2);
  // Un pixel loin de la couleur de son aplat, sans autre aplat net tout près : ce n'est pas un bord.
  const orphelin = new Uint8Array(pixels);
  const ecart = new Float32Array(pixels);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      if (francs[tache[p]!] === 0) continue;
      const d = distance(doux, p * 4, couleurs[aplat[p]!]!);
      if (d <= ecartMin) continue;
      let bord = false;
      for (let yy = Math.max(0, y - rayon); yy <= Math.min(height - 1, y + rayon) && !bord; yy += 1)
        for (let xx = Math.max(0, x - rayon); xx <= Math.min(width - 1, x + rayon) && !bord; xx += 1) {
          const q = yy * width + xx;
          bord = aplat[q] !== aplat[p] && francs[tache[q]!]! > 0;
        }
      if (!bord) {
        orphelin[p] = 1;
        ecart[p] = d;
      }
    }
  const pales: Details['pales'] = [];
  for (let depart = 0; depart < pixels; depart += 1) {
    if (!orphelin[depart]) continue;
    orphelin[depart] = 0;
    const pile = [depart];
    let taille = 0;
    let pic = 0;
    while (pile.length) {
      const p = pile.pop()!;
      taille += 1;
      pic = Math.max(pic, ecart[p]!);
      const x = p % width;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const q = p + dy * width + dx;
          if (xx >= 0 && xx < width && q >= 0 && q < pixels && orphelin[q]) {
            orphelin[q] = 0;
            pile.push(q);
          }
        }
    }
    pales.push({ taille, pic });
  }
  return { sansCoeur, pales };
}

/** Une tache pâle d'au moins tant de pixels reçus… */
const PALE_MIN = 8;
/** …qui s'écarte franchement de son aplat : pas du grain ni de la compression (40 à 100 sur les bons logos). */
const PIC_MIN = 120;
/**
 * Vérificateur, 30/12 : douze petits traits gris clair sur du blanc, image de 180 px. Bien visibles, mais moins
 * écartés du fond qu'un détail foncé (84 à 96), donc sous `PIC_MIN` : ils disparaissaient et la réponse était
 * « prêt ». Une tache pâle plus grande compte à un écart plus faible, et une rangée de taches pâles compte aussi.
 * Mesuré sur les sept bons logos, huit tailles (90 à 600 px), quatre forces de dégâts dont une plus forte que tout
 * ce qui est accepté ailleurs (flou 1,4) : leurs taches de plus de 60 d'écart font 16 pixels au plus, celles de 20
 * pixels et plus restent sous 57 d'écart, et jamais plus de trois taches de 12 pixels à 55 d'écart. Les traits gris
 * donnent douze taches de 28 à 32 pixels.
 */
const GRANDE_PALE = 20;
const PIC_GRANDE = 75;
const RANGEE = 6;
const RANGEE_TAILLE = 12;
const RANGEE_PIC = 55;
/** Une tache d'une couleur, sans un seul pixel franc : au moins tant de pixels. */
const SANS_COEUR_MIN = 4;

/**
 * Mesuré sur 218 bons logos abîmés (sept dessins, huit tailles de 90 à 600 px, quatre forces de dégâts) et sur des
 * détails perdus refaits exprès (douze petites lettres, un point de 1,4 px, des tirets) : les détails perdus donnent
 * des taches de 21 à 116 pixels, à 160 et plus ; les bons logos, 6 pixels à 100 au plus, sauf six très petits et très
 * abîmés (90 à 180 px), où le creux d'une lettre est en effet bouché : refusés aussi, et c'est juste.
 */
export function detailMange(details: Details): boolean {
  return (
    details.pales.some((one) => (one.taille >= PALE_MIN && one.pic >= PIC_MIN) || (one.taille >= GRANDE_PALE && one.pic >= PIC_GRANDE)) ||
    details.pales.filter((one) => one.taille >= RANGEE_TAILLE && one.pic >= RANGEE_PIC).length >= RANGEE ||
    details.sansCoeur.some((taille) => taille >= SANS_COEUR_MIN)
  );
}
