/**
 * Dix logos inventés (aucune vraie marque, aucun client), dessinés puis abîmés par
 * le calcul : réduits, floutés, bruités, compressés. Sept doivent sortir prêts à
 * découper, trois doivent être refusés.
 */

import { peindre, type Forme } from './rendu.js';
import type { Couleur, Image, Point } from './types.js';

const BLANC: Couleur = [255, 255, 255, 255];
const NOIR: Couleur = [20, 20, 20, 255];
const ROUGE: Couleur = [200, 35, 45, 255];
const BLEU: Couleur = [25, 70, 160, 255];
const VERT: Couleur = [30, 130, 80, 255];
const JAUNE: Couleur = [245, 195, 30, 255];

const poly = (...p: Point[]): Point[] => p;
const rect = (x: number, y: number, w: number, h: number): Point[] => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
const rond = (cx: number, cy: number, r: number): Point[] =>
  Array.from({ length: 96 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 48), cy + r * Math.sin((i * Math.PI) / 48)] as Point);
const etoile = (cx: number, cy: number, r: number, creux: number, branches: number): Point[] =>
  Array.from({ length: branches * 2 }, (_, i) => {
    const a = (i * Math.PI) / branches - Math.PI / 2;
    const d = i % 2 ? creux : r;
    return [cx + d * Math.cos(a), cy + d * Math.sin(a)] as Point;
  });
const forme = (couleur: Couleur, ...contours: Point[][]): Forme => ({ couleur, contours });

/** Lettres en blocs : Z, O, K, I, L, T, E, A. `e` = épaisseur du trait. */
function lettre(nom: string, x: number, y: number, w: number, h: number, e: number): Point[][] {
  switch (nom) {
    case 'Z':
      return [poly([x, y], [x + w, y], [x + w, y + e], [x + e * 1.4, y + h - e], [x + w, y + h - e], [x + w, y + h], [x, y + h], [x, y + h - e], [x + w - e * 1.4, y + e], [x, y + e])];
    case 'O':
      return [rect(x, y, w, h), rect(x + e, y + e, w - 2 * e, h - 2 * e)];
    case 'I':
      return [rect(x + (w - e) / 2, y, e, h)];
    case 'L':
      return [poly([x, y], [x + e, y], [x + e, y + h - e], [x + w, y + h - e], [x + w, y + h], [x, y + h])];
    case 'T':
      return [poly([x, y], [x + w, y], [x + w, y + e], [x + (w + e) / 2, y + e], [x + (w + e) / 2, y + h], [x + (w - e) / 2, y + h], [x + (w - e) / 2, y + e], [x, y + e])];
    case 'E':
      return [poly([x, y], [x + w, y], [x + w, y + e], [x + e, y + e], [x + e, y + (h - e) / 2], [x + w * 0.8, y + (h - e) / 2], [x + w * 0.8, y + (h + e) / 2], [x + e, y + (h + e) / 2], [x + e, y + h - e], [x + w, y + h - e], [x + w, y + h], [x, y + h])];
    case 'K':
      return [rect(x, y, e, h), poly([x + e, y + h * 0.4], [x + w - e * 1.2, y], [x + w, y], [x + e, y + h * 0.66]), poly([x + e * 1.2, y + h * 0.38], [x + w, y + h], [x + w - e * 1.3, y + h], [x + e, y + h * 0.56])];
    case 'A':
      return [poly([x, y + h], [x + w * 0.35, y], [x + w * 0.65, y], [x + w, y + h], [x + w - e, y + h], [x + w * 0.72, y + h * 0.7], [x + w * 0.28, y + h * 0.7], [x + e, y + h]), poly([x + w * 0.5, y + e], [x + w * 0.66, y + h * 0.52], [x + w * 0.34, y + h * 0.52])];
    default:
      throw new Error(nom);
  }
}
const mot = (couleur: Couleur, texte: string, x: number, y: number, w: number, h: number, e: number, ecart: number): Forme[] =>
  [...texte].map((c, i) => forme(couleur, ...lettre(c, x + i * (w + ecart), y, w, h, e)));

export interface LogoInvente {
  nom: string;
  largeur: number;
  hauteur: number;
  formes: Forme[];
}

export const BONS_LOGOS: readonly LogoInvente[] = [
  { nom: 'pastille', largeur: 1000, hauteur: 1000, formes: [forme(BLANC, rect(0, 0, 1000, 1000)), forme(BLEU, rond(500, 500, 430)), forme(BLANC, etoile(500, 500, 300, 130, 5))] },
  { nom: 'zoki', largeur: 1000, hauteur: 400, formes: [forme(BLANC, rect(0, 0, 1000, 400)), ...mot(NOIR, 'ZOKI', 70, 90, 180, 220, 55, 45)] },
  { nom: 'ecusson', largeur: 800, hauteur: 1000, formes: [forme(BLANC, rect(0, 0, 800, 1000)), forme(ROUGE, poly([80, 80], [720, 80], [720, 560], [400, 930], [80, 560])), forme(JAUNE, poly([400, 190], [620, 520], [180, 520])), forme(NOIR, rect(180, 590, 440, 80))] },
  { nom: 'soleil', largeur: 1000, hauteur: 1000, formes: [forme(BLANC, rect(0, 0, 1000, 1000)), forme(NOIR, etoile(500, 500, 450, 270, 10)), forme(JAUNE, rond(500, 500, 220))] },
  { nom: 'anneaux', largeur: 1200, hauteur: 700, formes: [forme(BLANC, rect(0, 0, 1200, 700)), forme(VERT, rond(420, 350, 280), rond(420, 350, 170)), forme(BLEU, rond(820, 350, 250), rond(820, 350, 150))] },
  { nom: 'atelier', largeur: 1200, hauteur: 600, formes: [forme(NOIR, rect(0, 0, 1200, 600)), forme(JAUNE, poly([80, 480], [300, 100], [520, 480])), ...mot(BLANC, 'ATE', 580, 200, 160, 220, 48, 45)] },
  // Fond transparent, comme un PNG détouré.
  { nom: 'goutte', largeur: 900, hauteur: 900, formes: [forme(VERT, rond(450, 560, 270)), forme(VERT, poly([450, 60], [690, 435], [210, 435])), forme(BLANC, rond(450, 560, 110))] },
];

/** Reproduit les dégâts d'un petit logo envoyé par message. */
export interface Degats {
  /** Largeur de l'image envoyée. */
  px: number;
  /** Flou gaussien, en pixels de l'image envoyée. */
  flou: number;
  /** Grain, écart type sur 255. */
  grain: number;
  /** Compression par blocs de 8 : pas de quantification (0 = aucune). */
  blocs: number;
}

export const DEGATS: Degats = { px: 180, flou: 1.1, grain: 5, blocs: 24 };

export function propre(logo: LogoInvente, width: number): Image {
  return peindre(logo.formes, logo.largeur, logo.hauteur, width, Math.round((width * logo.hauteur) / logo.largeur));
}

export function abimer(image: Image, d: Degats, graine = 7): Image {
  const { width, height } = image;
  let data = Float64Array.from(image.data);
  const rayon = Math.ceil(d.flou * 3);
  const noyau = Array.from({ length: 2 * rayon + 1 }, (_, i) => Math.exp(-((i - rayon) ** 2) / (2 * d.flou * d.flou || 1)));
  const total = noyau.reduce((a, b) => a + b, 0);
  for (const [dx, dy] of d.flou > 0 ? [[1, 0], [0, 1]] : []) {
    const sortie = new Float64Array(data.length);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1)
        for (let c = 0; c < 4; c += 1) {
          let v = 0;
          for (let k = -rayon; k <= rayon; k += 1) {
            const xx = Math.min(width - 1, Math.max(0, x + k * dx!));
            const yy = Math.min(height - 1, Math.max(0, y + k * dy!));
            v += data[(yy * width + xx) * 4 + c]! * noyau[k + rayon]!;
          }
          sortie[(y * width + x) * 4 + c] = v / total;
        }
    data = sortie;
  }
  if (d.blocs > 0) compresser(data, width, height, d.blocs);
  let etat = graine;
  const hasard = (): number => {
    etat = (etat * 48271) % 2147483647;
    return etat / 2147483647;
  };
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const bruit = d.grain * Math.sqrt(-2 * Math.log(hasard())) * Math.cos(2 * Math.PI * hasard());
    for (let c = 0; c < 3; c += 1) out[i + c] = Math.max(0, Math.min(255, Math.round(data[i + c]! + bruit)));
    out[i + 3] = Math.max(0, Math.min(255, Math.round(data[i + 3]!)));
  }
  return { width, height, data: out };
}

/** Transformée en cosinus par blocs de 8, coefficients arrondis : les « pâtés » d'un JPEG. */
function compresser(data: Float64Array, width: number, height: number, pas: number): void {
  const cos = Array.from({ length: 8 }, (_, u) => Array.from({ length: 8 }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u ? 0.5 : Math.SQRT1_2 / 2)));
  for (let by = 0; by + 8 <= height; by += 8)
    for (let bx = 0; bx + 8 <= width; bx += 8)
      for (let c = 0; c < 3; c += 1) {
        const coef: number[][] = [];
        for (let u = 0; u < 8; u += 1) {
          coef.push([]);
          for (let v = 0; v < 8; v += 1) {
            let s = 0;
            for (let x = 0; x < 8; x += 1) for (let y = 0; y < 8; y += 1) s += data[((by + y) * width + bx + x) * 4 + c]! * cos[u]![x]! * cos[v]![y]!;
            const q = pas * (1 + (u + v) / 4);
            coef[u]!.push(Math.round(s / q) * q);
          }
        }
        for (let x = 0; x < 8; x += 1)
          for (let y = 0; y < 8; y += 1) {
            let s = 0;
            for (let u = 0; u < 8; u += 1) for (let v = 0; v < 8; v += 1) s += coef[u]![v]! * cos[u]![x]! * cos[v]![y]!;
            data[((by + y) * width + bx + x) * 4 + c] = s;
          }
      }
}

export function envoye(logo: LogoInvente, degats: Degats = DEGATS): Image {
  const grand = propre(logo, degats.px * 4);
  const width = degats.px;
  const height = Math.round(grand.height / 4);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      let a = 0;
      const s = [0, 0, 0];
      for (let dy = 0; dy < 4; dy += 1)
        for (let dx = 0; dx < 4; dx += 1) {
          const p = (Math.min(grand.height - 1, y * 4 + dy) * grand.width + x * 4 + dx) * 4;
          a += grand.data[p + 3]!;
          for (let c = 0; c < 3; c += 1) s[c]! += grand.data[p + c]! * grand.data[p + 3]!;
        }
      const q = (y * width + x) * 4;
      for (let c = 0; c < 3; c += 1) data[q + c] = a ? Math.round(s[c]! / a) : 0;
      data[q + 3] = Math.round(a / 16);
    }
  return abimer({ width, height, data }, degats);
}

/** Les trois qui doivent être refusés, avec le mot attendu dans la raison. */
export function mauvaisLogos(): { nom: string; image: Image; attendu: RegExp }[] {
  const zoki = BONS_LOGOS[1]!;
  const trop = envoye(zoki, { px: 90, flou: 3.2, grain: 5, blocs: 24 });

  const degrade: Image = envoye(BONS_LOGOS[0]!, { px: 180, flou: 0.8, grain: 3, blocs: 0 });
  for (let y = 0; y < degrade.height; y += 1)
    for (let x = 0; x < degrade.width; x += 1) {
      const p = (y * degrade.width + x) * 4;
      // Le bleu de la pastille devient un dégradé du bleu au rouge.
      if (degrade.data[p + 2]! > 100 && degrade.data[p]! < 120) {
        const t = x / degrade.width;
        degrade.data[p] = Math.round(25 + 205 * t);
        degrade.data[p + 1] = Math.round(70 - 30 * t);
        degrade.data[p + 2] = Math.round(160 - 110 * t);
      }
    }

  const photo: Image = { width: 160, height: 120, data: new Uint8Array(160 * 120 * 4) };
  for (let y = 0; y < 120; y += 1)
    for (let x = 0; x < 160; x += 1) {
      const p = (y * 160 + x) * 4;
      photo.data[p] = 128 + 110 * Math.sin(x / 19 + y / 31);
      photo.data[p + 1] = 128 + 100 * Math.sin(y / 13 - x / 41 + 2);
      photo.data[p + 2] = 128 + 90 * Math.sin((x + y) / 23 + 4);
      photo.data[p + 3] = 255;
    }

  return [
    { nom: 'trop-flou', image: trop, attendu: /flou/i },
    { nom: 'degrade', image: degrade, attendu: /dégradé/i },
    { nom: 'photo', image: abimer(photo, { px: 160, flou: 0, grain: 12, blocs: 0 }), attendu: /photo|dégradé/i },
  ];
}

/** Part de pixels de la bonne couleur, comparée au dessin d'origine propre. */
export function ressemblance(sortie: Image, origine: Image): number {
  let bons = 0;
  for (let i = 0; i < sortie.data.length; i += 4) {
    const ecart = Math.hypot(
      (sortie.data[i]! * sortie.data[i + 3]! - origine.data[i]! * origine.data[i + 3]!) / 255,
      (sortie.data[i + 1]! * sortie.data[i + 3]! - origine.data[i + 1]! * origine.data[i + 3]!) / 255,
      (sortie.data[i + 2]! * sortie.data[i + 3]! - origine.data[i + 2]! * origine.data[i + 3]!) / 255,
      sortie.data[i + 3]! - origine.data[i + 3]!,
    );
    if (ecart < 80) bons += 1;
  }
  return bons / (sortie.width * sortie.height);
}
