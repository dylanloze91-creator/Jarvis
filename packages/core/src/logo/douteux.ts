/**
 * Les endroits à vérifier : là où le dessin ne redonne pas l'image reçue (choix de Dylan, façon b). Les refus de
 * `details.ts` et `fidelite.ts` cherchent ce qui est sûrement perdu, avec des seuils qu'un trait assez pâle finit
 * toujours par passer. Ici, on ne juge plus : le dessin est rendu à la taille reçue, flouté comme l'image reçue, et
 * comparé à elle en plein aplat, loin des bords. Ce qui dépasse est montré, jamais refusé.
 */
import type { Image } from './types.js';

/** Un rectangle, en pixels de l'image reçue. */
export interface Endroit {
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
}

/** Flous essayés pour retrouver celui de l'image reçue (écart type, en pixels). */
const FLOUS = [0, 0.5, 0.8, 1.1, 1.4, 1.8];
/** Au-delà de cette pente, on est près d'un bord du dessin : un bord un peu décalé n'est pas un élément perdu. */
const PENTE_MAX = 8;
/**
 * Près d'un bord, l'écart permis grandit avec la pente, et la tache doit être plus grande : un filet pâle collé à une
 * forme (relecture, 30/12). Mesuré : 16 pixels au plus sur les bons logos, une centaine pour la plupart des filets perdus.
 */
const PENTE_PERMISE = 0.5;
const TAILLE_BORD = 20;
/** Écart moyen (sur 255) entre le dessin et l'image reçue, une fois le grain lissé. */
const ECART = 14;
/**
 * Et sur au moins tant de pixels qui se touchent. Mesuré sur huit bons logos, six tailles : aux deux dégâts ordinaires,
 * 7 pixels au plus, sauf une fois 10 ; un petit trait pâle de 1,8 px de large en donne une dizaine, plus foncé davantage.
 */
const TAILLE = 9;
/**
 * Un contour fin tout autour d'une forme ressemble à un bord flou (vérificateur, 30/12) : pixel par pixel, rien ne les
 * distingue. Le long du bord, si : un bord flou mélange ses deux couleurs, un contour en apporte une troisième.
 * Mesuré : 10 à 26 pour un contour foncé ou gris moyen de 0,7 pixel et plus ; à ce seuil, cinq doutes de trop sur 63 bons
 * logos, surtout très abîmés. Un contour de la couleur du mélange (bleu pâle autour d'un bleu, sur du blanc) ou gris très
 * clair, de moins de 2 pixels, reste invisible.
 */
const ECART_LISERE = 11;
const TAILLE_LISERE = 80;
/** Au-delà, on montre les plus grands : la remarque dit qu'il y en a d'autres. */
export const ENDROITS_MAX = 8;

/** `recue` et `dessin` : pondérés par l'opacité, même taille. Du plus grand au plus petit. */
export function endroitsDouteux(recue: Float32Array, dessin: Image): Endroit[] {
  const { width, height } = dessin;
  const net = new Float32Array(dessin.data.length);
  for (let i = 0; i < net.length; i += 4) {
    // À la jointure de deux formes, le dessin laisse passer un peu de fond (trois quarts d'opacité au pire) : ce n'est pas un écart.
    const a = recue[i + 3]! >= 254 && dessin.data[i + 3]! >= 170 ? 255 : dessin.data[i + 3]!;
    for (let c = 0; c < 3; c += 1) net[i + c] = (dessin.data[i + c]! * a) / 255;
    net[i + 3] = a;
  }
  let proche: Float32Array = net;
  let meilleur = Infinity;
  for (const sigma of FLOUS) {
    const essai = flouter(net, width, height, sigma);
    let somme = 0;
    // Borné : un élément perdu ne doit pas faire choisir un autre flou.
    for (let i = 0; i < essai.length; i += 1) somme += Math.min(60, Math.abs(recue[i]! - essai[i]!));
    if (somme < meilleur) {
      meilleur = somme;
      proche = essai;
    }
  }
  const reste = flouter(Float32Array.from(recue, (v, i) => v - proche[i]!), width, height, 1);
  const marque = new Uint8Array(width * height);
  const pres = new Uint8Array(width * height);
  const lisere = couleurEtrangere(recue, proche, width, height);
  for (let p = 0; p < marque.length; p += 1) {
    const i = p * 4;
    const ecart = Math.hypot(reste[i]!, reste[i + 1]!, reste[i + 2]!, reste[i + 3]!);
    if (ecart <= ECART) continue;
    const bord = pente(proche, p, width, height);
    if (bord <= PENTE_MAX) marque[p] = 1;
    if (ecart > ECART + PENTE_PERMISE * Math.max(0, bord - PENTE_MAX)) pres[p] = 1;
  }
  return regrouper([...taches(marque, width, height, TAILLE), ...taches(pres, width, height, TAILLE_BORD), ...taches(lisere, width, height, TAILLE_LISERE)], Math.max(6, Math.round(Math.max(width, height) * 0.05))).sort((a, b) => b.largeur * b.hauteur - a.largeur * a.hauteur);
}

/** L'image reçue agrandie, un cadre autour de chaque endroit. L'image reçue n'est pas modifiée. */
export function montrerEndroits(recue: Image, endroits: readonly Endroit[]): Image {
  const k = Math.max(1, Math.min(8, Math.round(800 / Math.max(recue.width, recue.height))));
  const width = recue.width * k;
  const height = recue.height * k;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const s = (Math.floor(y / k) * recue.width + Math.floor(x / k)) * 4;
      data.set(recue.data.subarray(s, s + 4), (y * width + x) * 4);
    }
  const bord = Math.max(2, Math.round(Math.max(width, height) / 250));
  for (const { x, y, largeur, hauteur } of endroits) {
    // Un trait noir et un trait magenta : visibles sur n'importe quelle couleur de logo.
    for (const [ecart, couleur] of [[bord * 2, [0, 0, 0, 255]], [bord, [255, 0, 200, 255]]] as const) {
      const [x0, y0, x1, y1] = [x * k - ecart, y * k - ecart, (x + largeur) * k + ecart, (y + hauteur) * k + ecart];
      for (let yy = Math.max(0, y0); yy < Math.min(height, y1); yy += 1)
        for (let xx = Math.max(0, x0); xx < Math.min(width, x1); xx += 1) {
          if (xx - x0 < bord || x1 - 1 - xx < bord || yy - y0 < bord || y1 - 1 - yy < bord) data.set(couleur, (yy * width + xx) * 4);
        }
    }
  }
  return { width, height, data };
}

/** Les pixels du bord où l'écart moyen, le long du bord, sort du mélange des deux couleurs voisines. */
function couleurEtrangere(recue: Float32Array, dessin: Float32Array, width: number, height: number): Uint8Array {
  const marque = new Uint8Array(width * height);
  const bande = new Uint8Array(width * height);
  const ecarts = new Float32Array(dessin.length);
  const poids = new Float32Array(dessin.length);
  for (let p = 0; p < bande.length; p += 1) {
    if (pente(dessin, p, width, height) <= PENTE_MAX) continue;
    bande[p] = 1;
    poids[p * 4] = 1;
    for (let c = 0; c < 4; c += 1) ecarts[p * 4 + c] = recue[p * 4 + c]! - dessin[p * 4 + c]!;
  }
  const somme = flouter(ecarts, width, height, 3);
  const total = flouter(poids, width, height, 3);
  for (let p = 0; p < bande.length; p += 1) {
    if (!bande[p]) continue;
    const moyen = [0, 1, 2, 3].map((c) => somme[p * 4 + c]! / total[p * 4]!);
    if (Math.hypot(...moyen) <= ECART_LISERE) continue;
    const melange = traversee(dessin, p, width, height);
    const norme = melange.reduce((a, v) => a + v * v, 0);
    if (norme < 1) continue;
    const part = moyen.reduce((a, v, c) => a + v * melange[c]!, 0) / norme;
    if (Math.hypot(...moyen.map((v, c) => v - part * melange[c]!)) > ECART_LISERE) marque[p] = 1;
  }
  return marque;
}

/** D'une couleur à l'autre, de part et d'autre du bord : la plus grande différence parmi neuf pixels espacés de trois. */
function traversee(pix: Float32Array, p: number, width: number, height: number): number[] {
  const x = p % width;
  const y = (p - x) / width;
  const autour: number[] = [];
  for (let yy = y - 3; yy <= y + 3; yy += 3)
    for (let xx = x - 3; xx <= x + 3; xx += 3) if (yy >= 0 && yy < height && xx >= 0 && xx < width) autour.push((yy * width + xx) * 4);
  let plus = 0;
  let out = [0, 0, 0, 0];
  for (const a of autour)
    for (const b of autour) {
      const d = [0, 1, 2, 3].map((c) => pix[a + c]! - pix[b + c]!);
      const n = d.reduce((t, v) => t + v * v, 0);
      if (n > plus) [plus, out] = [n, d];
    }
  return out;
}

function pente(pix: Float32Array, p: number, width: number, height: number): number {
  const x = p % width;
  const y = (p - x) / width;
  let somme = 0;
  for (let c = 0; c < 4; c += 1) {
    let bas = Infinity;
    let haut = -Infinity;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(height - 1, y + 1); yy += 1)
      for (let xx = Math.max(0, x - 1); xx <= Math.min(width - 1, x + 1); xx += 1) {
        const v = pix[(yy * width + xx) * 4 + c]!;
        bas = Math.min(bas, v);
        haut = Math.max(haut, v);
      }
    somme += (haut - bas) ** 2;
  }
  return Math.sqrt(somme);
}

/** Les taches d'au moins `mini` pixels qui se touchent, chacune dans son rectangle. */
function taches(marque: Uint8Array, width: number, height: number, mini: number): Endroit[] {
  const out: Endroit[] = [];
  for (let depart = 0; depart < marque.length; depart += 1) {
    if (!marque[depart]) continue;
    marque[depart] = 0;
    const pile = [depart];
    let taille = 0;
    let [x0, y0, x1, y1] = [width, height, 0, 0];
    while (pile.length) {
      const p = pile.pop()!;
      const x = p % width;
      const y = (p - x) / width;
      taille += 1;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      for (let yy = Math.max(0, y - 1); yy <= Math.min(height - 1, y + 1); yy += 1)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(width - 1, x + 1); xx += 1) {
          const q = yy * width + xx;
          if (!marque[q]) continue;
          marque[q] = 0;
          pile.push(q);
        }
    }
    if (taille >= mini) out.push({ x: x0, y: y0, largeur: x1 - x0 + 1, hauteur: y1 - y0 + 1 });
  }
  return out;
}

/** Douze petits traits en rangée font un seul endroit à regarder, pas douze. */
function regrouper(endroits: Endroit[], pres: number): Endroit[] {
  const out = [...endroits];
  for (let i = 0; i < out.length; i += 1)
    for (let j = i + 1; j < out.length; j += 1) {
      const [a, b] = [out[i]!, out[j]!];
      if (a.x > b.x + b.largeur + pres || b.x > a.x + a.largeur + pres || a.y > b.y + b.hauteur + pres || b.y > a.y + a.hauteur + pres) continue;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      out[i] = { x, y, largeur: Math.max(a.x + a.largeur, b.x + b.largeur) - x, hauteur: Math.max(a.y + a.hauteur, b.y + b.hauteur) - y };
      out.splice(j, 1);
      // Agrandi : il peut maintenant en toucher un autre, déjà passé.
      i = -1;
      break;
    }
  return out;
}

/** Flou gaussien, les quatre valeurs de chaque pixel. */
function flouter(src: Float32Array, width: number, height: number, sigma: number): Float32Array {
  if (sigma === 0) return src;
  const rayon = Math.ceil(sigma * 3);
  const noyau = Array.from({ length: 2 * rayon + 1 }, (_, i) => Math.exp(-((i - rayon) ** 2) / (2 * sigma * sigma)));
  const total = noyau.reduce((a, b) => a + b, 0);
  let pix = src;
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    const out = new Float32Array(pix.length);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1)
        for (let k = -rayon; k <= rayon; k += 1) {
          const xx = Math.min(width - 1, Math.max(0, x + k * dx));
          const yy = Math.min(height - 1, Math.max(0, y + k * dy));
          const poids = noyau[k + rayon]! / total;
          const s = (yy * width + xx) * 4;
          const d = (y * width + x) * 4;
          for (let c = 0; c < 4; c += 1) out[d + c] = out[d + c]! + pix[s + c]! * poids;
        }
    pix = out;
  }
  return pix;
}
