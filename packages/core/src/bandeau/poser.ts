/**
 * Pose le bandeau sur la photo (carte 15e), sans modèle : seule la zone du bandeau change, au pixel près.
 *
 * - Les **reflets** : ce que la vitre renvoie de plus clair que son fond est remis par-dessus le bandeau, comme sur un vrai
 *   autocollant brillant. La lumière est celle de la photo entière : une ombre qui coupe le pare-brise n'est pas suivie.
 * - Les **essuie-glaces** : un trait fin et sombre qui entre dans la zone par un bord reste devant. C'est une proposition :
 *   ce qui est peint à la main l'ajoute ou l'enlève.
 */
import { appliquerMatrice, bombe, bordDuBandeau, inverser, tailleDe, versPhoto, type Coins } from './geometrie.js';

export interface ImageRgba {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

export interface ReglagesBandeau {
  coins: Coins;
  /** De 0 (droit) à 0,6 : de combien le milieu monte, en hauteur de bandeau. */
  courbure: number;
  /** 0 : mat ; 1 : tous les reflets de la vitre. */
  reflets: number;
}

/** Peint à la main, par pixel : 1, passe devant le bandeau ; 2, passe derrière ; 0, rien de peint. */
export type Peint = Uint8Array;

/** Ce qui reste devant le bandeau : une part de 0 à 1 par point, sur toute la photo, à n'importe quelle taille. */
export interface Devant {
  image: Float32Array;
  width: number;
  height: number;
}

export interface Zone {
  x: number;
  y: number;
  width: number;
  height: number;
}

const borner = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const lineaire = Float32Array.from({ length: 256 }, (_, one) => (one / 255 <= 0.04045 ? one / 255 / 12.92 : ((one / 255 + 0.055) / 1.055) ** 2.4));
const versOctet = (value: number): number => {
  const v = borner(value, 0, 1);
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
};

/** Le rectangle de la photo que le bandeau touche. */
export function zoneDuBandeau(photo: { width: number; height: number }, coins: Coins, courbure: number, marge = 2): Zone {
  const bord = bordDuBandeau(coins, courbure);
  const x = Math.floor(borner(Math.min(...bord.map((one) => one.x)) - marge, 0, photo.width));
  const y = Math.floor(borner(Math.min(...bord.map((one) => one.y)) - marge, 0, photo.height));
  const droite = Math.ceil(borner(Math.max(...bord.map((one) => one.x)) + marge, 0, photo.width));
  const bas = Math.ceil(borner(Math.max(...bord.map((one) => one.y)) + marge, 0, photo.height));
  return { x, y, width: Math.max(0, droite - x), height: Math.max(0, bas - y) };
}

function luminances(photo: ImageRgba, zone: Zone): Float32Array {
  const out = new Float32Array(zone.width * zone.height);
  for (let j = 0; j < zone.height; j += 1)
    for (let i = 0; i < zone.width; i += 1) {
      const p = ((zone.y + j) * photo.width + zone.x + i) * 4;
      out[j * zone.width + i] = 0.2126 * lineaire[photo.data[p]!]! + 0.7152 * lineaire[photo.data[p + 1]!]! + 0.0722 * lineaire[photo.data[p + 2]!]!;
    }
  return out;
}

/** Moyenne glissante, deux passages dans chaque sens : proche d'un flou doux, au même coût quelle que soit la taille. */
function flouter(source: Float32Array, width: number, height: number, rayon: number): Float32Array {
  const passe = (entree: Float32Array, longueur: number, lignes: number, pas: number, saut: number): Float32Array => {
    const sortie = new Float32Array(entree.length);
    for (let ligne = 0; ligne < lignes; ligne += 1) {
      const debut = ligne * saut;
      let somme = 0;
      let nombre = 0;
      for (let k = 0; k < Math.min(rayon, longueur); k += 1) {
        somme += entree[debut + k * pas]!;
        nombre += 1;
      }
      for (let k = 0; k < longueur; k += 1) {
        if (k + rayon < longueur) {
          somme += entree[debut + (k + rayon) * pas]!;
          nombre += 1;
        }
        if (k - rayon - 1 >= 0) {
          somme -= entree[debut + (k - rayon - 1) * pas]!;
          nombre -= 1;
        }
        sortie[debut + k * pas] = somme / nombre;
      }
    }
    return sortie;
  };
  let image = source;
  if (rayon < 1) return image;
  for (let tour = 0; tour < 2; tour += 1) image = passe(passe(image, width, height, 1, width), height, width, width, 1);
  return image;
}

/** Le plus grand (ou le plus petit) voisin, dans un carré de `rayon`. */
function voisin(source: Float32Array, width: number, height: number, rayon: number, grand: boolean): Float32Array {
  const passe = (entree: Float32Array, longueur: number, lignes: number, pas: number, saut: number): Float32Array => {
    const sortie = new Float32Array(entree.length);
    const file = new Int32Array(longueur);
    for (let ligne = 0; ligne < lignes; ligne += 1) {
      const debut = ligne * saut;
      const lire = (k: number): number => entree[debut + k * pas]!;
      let tete = 0;
      let queue = 0;
      for (let k = 0; k < longueur + rayon; k += 1) {
        if (k < longueur) {
          while (queue > tete && (grand ? lire(file[queue - 1]!) <= lire(k) : lire(file[queue - 1]!) >= lire(k))) queue -= 1;
          file[queue] = k;
          queue += 1;
        }
        const centre = k - rayon;
        if (centre < 0) continue;
        while (file[tete]! < centre - rayon) tete += 1;
        sortie[debut + centre * pas] = lire(file[tete]!);
      }
    }
    return sortie;
  };
  return passe(passe(source, width, height, 1, width), height, width, width, 1);
}

const COUVERT_MAX = 0.3;

/**
 * Ce qui reste devant : les essuie-glaces trouvés, puis ce qui est peint. À calculer une seule fois, sur l'image montrée à
 * l'écran, et à redonner pour l'image finale : le fichier est alors ce que l'utilisateur a vu.
 */
export function repererDevant(photo: ImageRgba, coins: Coins, courbure: number, essuieGlaces: boolean, peint: Peint | null = null): Devant {
  const { width, height } = photo;
  const image = new Float32Array(width * height);
  const { hauteur } = tailleDe(coins);
  // Une marge autour : un essuie-glace se reconnaît à ce qu'il vient de dehors.
  const zone = zoneDuBandeau(photo, coins, courbure, Math.ceil(hauteur * 0.4));
  if (essuieGlaces && zone.width && zone.height) {
    const inverse = inverser(versPhoto(coins));
    const dedans = new Float32Array(zone.width * zone.height);
    for (let p = 0; p < dedans.length; p += 1) {
      const { x: u, y } = appliquerMatrice(inverse, zone.x + (p % zone.width) + 0.5, zone.y + Math.floor(p / zone.width) + 0.5);
      const v = y + bombe(borner(u, 0, 1), courbure);
      if (u >= 0 && u < 1 && v >= 0 && v < 1) dedans[p] = 1;
    }
    const trouves = trouverEssuieGlaces(luminances(photo, zone), dedans, zone, hauteur);
    for (let j = 0; j < zone.height; j += 1) image.set(trouves.subarray(j * zone.width, (j + 1) * zone.width), (zone.y + j) * width + zone.x);
  }
  if (peint) for (let p = 0; p < image.length; p += 1) if (peint[p]) image[p] = peint[p] === 1 ? 1 : 0;
  return { image, width, height };
}

/** Entre quatre points : agrandi, le bord d'un trait reste doux. */
function lireDevant({ image, width, height }: Devant, x: number, y: number): number {
  const [tx, ty] = [borner(x - 0.5, 0, width - 1), borner(y - 0.5, 0, height - 1)];
  const [x0, y0] = [Math.floor(tx), Math.floor(ty)];
  const [x1, y1] = [Math.min(width - 1, x0 + 1), Math.min(height - 1, y0 + 1)];
  const [fx, fy] = [tx - x0, ty - y0];
  return (image[y0 * width + x0]! * (1 - fx) + image[y0 * width + x1]! * fx) * (1 - fy) + (image[y1 * width + x0]! * (1 - fx) + image[y1 * width + x1]! * fx) * fy;
}

/** `dedans` : 1 dans le bandeau, 0 dehors. */
function trouverEssuieGlaces(brute: Float32Array, dedans: Float32Array, { width, height }: Zone, hauteur: number): Float32Array {
  // Le grain d'une photo sombre ferait des traits partout : un balai, lui, est plus large qu'un point.
  const lum = hauteur >= 16 ? flouter(brute, width, height, 1) : brute;
  const rayon = Math.max(2, Math.round(hauteur * 0.14));
  // Boucher les traits sombres plus fins que deux rayons : ce qui a changé était un trait.
  const bouche = voisin(voisin(lum, width, height, rayon, true), width, height, rayon, false);
  const trait = new Uint8Array(lum.length);
  for (let p = 0; p < lum.length; p += 1) if (bouche[p]! - lum[p]! > Math.max(0.012, bouche[p]! * 0.45)) trait[p] = 1;
  const garde = new Float32Array(lum.length);
  let gardes = 0;
  let interieur = 0;
  for (const part of dedans) if (part > 0.5) interieur += 1;
  const vus = new Uint8Array(lum.length);
  for (let depart = 0; depart < lum.length; depart += 1) {
    if (!trait[depart] || vus[depart]) continue;
    const morceau = [depart];
    vus[depart] = 1;
    let dans = 0;
    let dehors = 0;
    let [x0, x1, y0, y1] = [width, 0, height, 0];
    for (let k = 0; k < morceau.length; k += 1) {
      const p = morceau[k]!;
      const x = p % width;
      const y = (p - x) / width;
      if (dedans[p]! > 0.5) {
        dans += 1;
        [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      } else dehors += 1;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const [nx, ny] = [x + dx, y + dy];
          const q = ny * width + nx;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height && trait[q] && !vus[q]) {
            vus[q] = 1;
            morceau.push(q);
          }
        }
    }
    const longueur = Math.hypot(x1 - x0, y1 - y0);
    // Un balai entre par un bord, il est long et plein ; un reflet de branche flotte au milieu ou s'éparpille.
    if (dans && dehors > 2 && longueur >= hauteur * 0.45 && dans >= longueur * 1.5) {
      gardes += dans;
      for (const p of morceau) garde[p] = 1;
    }
  }
  // Des balais ne couvrent jamais autant : c'est une erreur, et le bandeau disparaîtrait.
  if (gardes > interieur * COUVERT_MAX) return new Float32Array(lum.length);
  return flouter(voisin(garde, width, height, 1, true), width, height, 1);
}

export interface BandeauPose {
  zone: Zone;
  /** Les pixels de `zone`, à remettre à leur place dans la photo. */
  data: Uint8ClampedArray;
}

/** `dessin` : le bandeau à plat, son texte compris ; ses pixels transparents laissent voir la vitre. La photo n'est pas touchée. */
export function poserBandeau(photo: ImageRgba, dessin: ImageRgba, reglages: ReglagesBandeau, devant: Devant | null = null): BandeauPose {
  const { coins, courbure } = reglages;
  const { largeur, hauteur } = tailleDe(coins);
  const zone = zoneDuBandeau(photo, coins, courbure, Math.ceil(hauteur * 0.1) + 2);
  const { width, height } = zone;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let j = 0; j < height; j += 1) data.set(photo.data.subarray(((zone.y + j) * photo.width + zone.x) * 4, ((zone.y + j) * photo.width + zone.x + width) * 4), j * width * 4);
  if (!width || !height || largeur < 1) return { zone, data };

  const inverse = inverser(versPhoto(coins));
  const dedans = new Float32Array(width * height);
  const couleur = new Float32Array(width * height * 4);
  // Neuf points par pixel : des bords nets sans escalier.
  const N = 3;
  for (let j = 0; j < height; j += 1)
    for (let i = 0; i < width; i += 1) {
      const p = j * width + i;
      let [r, g, b, a, plein] = [0, 0, 0, 0, 0];
      for (let sy = 0; sy < N; sy += 1)
        for (let sx = 0; sx < N; sx += 1) {
          const plat = appliquerMatrice(inverse, zone.x + i + (sx + 0.5) / N, zone.y + j + (sy + 0.5) / N);
          const u = plat.x;
          const v = plat.y + bombe(borner(u, 0, 1), courbure);
          if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) continue;
          plein += 1;
          const tx = borner(u * dessin.width - 0.5, 0, dessin.width - 1);
          const ty = borner(v * dessin.height - 0.5, 0, dessin.height - 1);
          const [x0, y0] = [Math.floor(tx), Math.floor(ty)];
          const [fx, fy] = [tx - x0, ty - y0];
          for (const [x, y, poids] of [[x0, y0, (1 - fx) * (1 - fy)], [x0 + 1, y0, fx * (1 - fy)], [x0, y0 + 1, (1 - fx) * fy], [x0 + 1, y0 + 1, fx * fy]] as const) {
            if (!poids) continue;
            const q = (Math.min(y, dessin.height - 1) * dessin.width + Math.min(x, dessin.width - 1)) * 4;
            const alpha = (dessin.data[q + 3]! / 255) * poids;
            r += lineaire[dessin.data[q]!]! * alpha;
            g += lineaire[dessin.data[q + 1]!]! * alpha;
            b += lineaire[dessin.data[q + 2]!]! * alpha;
            a += alpha;
          }
        }
      dedans[p] = plein / (N * N);
      if (a) couleur.set([r / a, g / a, b / a, a / (N * N)], p * 4);
    }

  const lum = luminances(photo, zone);
  const places: number[] = [];
  for (let p = 0; p < dedans.length; p += 1) if (dedans[p]! > 0.9) places.push(lum[p]!);
  places.sort((x, y) => x - y);
  const part = (q: number): number => places[Math.floor((places.length - 1) * q)] ?? 0;
  /** Le fond de la vitre : l'intérieur sombre, sans rien qui s'y reflète. */
  const fond = part(0.2);
  const doux = flouter(lum, width, height, Math.max(1, Math.round(hauteur * 0.03)));
  const jour = lumiereDuJour(photo);

  for (let p = 0; p < dedans.length; p += 1) {
    if (!dedans[p]) continue;
    const alpha = couleur[p * 4 + 3]!;
    const x = zone.x + (p % width);
    const y = zone.y + (p - (p % width)) / width;
    const cache = devant ? lireDevant(devant, ((x + 0.5) * devant.width) / photo.width, ((y + 0.5) * devant.height) / photo.height) : 0;
    const reste = alpha * (1 - cache);
    if (reste <= 0) continue;
    const reflet = reglages.reflets * Math.min(0.55, Math.max(0, doux[p]! - fond) * 0.6);
    for (let c = 0; c < 3; c += 1) {
      const dessus = couleur[p * 4 + c]! * jour * (1 - reflet) + reflet;
      const dessous = lineaire[data[p * 4 + c]!]!;
      data[p * 4 + c] = versOctet(dessous * (1 - reste) + dessus * reste);
    }
  }
  return { zone, data };
}

/** Une photo de nuit n'a pas de blanc éclatant : le bandeau suit la lumière de la photo. */
function lumiereDuJour(photo: ImageRgba): number {
  const pas = Math.max(1, Math.floor((photo.width * photo.height) / 20_000));
  const lus: number[] = [];
  for (let p = 0; p < photo.width * photo.height; p += pas) lus.push(lineaire[photo.data[p * 4 + 1]!]!);
  lus.sort((a, b) => a - b);
  return borner(0.12 + 0.9 * (lus[Math.floor(lus.length * 0.95)] ?? 1), 0.14, 0.92);
}

/**
 * Cache un rectangle (plaque, visage) sous une couleur unie. Un flou se relit : on essaie chaque lettre jusqu'à retrouver le
 * même. Ici la couleur vient du tour du rectangle, rien de ce qu'il contient ne sert.
 */
export function masquerZone(photo: ImageRgba, voulue: Zone): { zone: Zone; data: Uint8ClampedArray } {
  const x = Math.floor(borner(voulue.x, 0, photo.width));
  const y = Math.floor(borner(voulue.y, 0, photo.height));
  const zone: Zone = { x, y, width: Math.ceil(borner(voulue.x + voulue.width, x, photo.width)) - x, height: Math.ceil(borner(voulue.y + voulue.height, y, photo.height)) - y };
  const { width, height } = zone;
  const data = new Uint8ClampedArray(width * height * 4);
  const somme = [0, 0, 0];
  let nombre = 0;
  const lire = (i: number, j: number): void => {
    if (i < 0 || j < 0 || i >= photo.width || j >= photo.height) return;
    for (let c = 0; c < 3; c += 1) somme[c]! += photo.data[(j * photo.width + i) * 4 + c]!;
    nombre += 1;
  };
  for (let i = x - 1; i <= x + width; i += 1) {
    lire(i, y - 1);
    lire(i, y + height);
  }
  for (let j = y; j < y + height; j += 1) {
    lire(x - 1, j);
    lire(x + width, j);
  }
  const couleur = somme.map((one) => (nombre ? Math.round(one / nombre) : 128));
  for (let p = 0; p < width * height; p += 1) data.set([couleur[0]!, couleur[1]!, couleur[2]!, 255], p * 4);
  return { zone, data };
}
