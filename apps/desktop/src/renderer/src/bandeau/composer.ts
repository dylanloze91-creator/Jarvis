/**
 * Du dessin de l'écran au fichier enregistré : le même chemin, à deux tailles (carte 15e). La photo ne quitte pas la
 * fenêtre avant l'enregistrement ; la photo d'origine n'est jamais modifiée.
 */
import { masquerZone, poserBandeau, tailleDuBandeau, type Coins, type Devant, type PhotoRgba, type PointPhoto, type ZonePhoto } from '@jarvis/core';

export const MENTION = 'Aperçu, sans cotes';
/** Au-delà, l'image est réduite : une photo de téléphone de 48 millions de points prendrait 200 Mo. */
export const POINTS_MAX = 24_000_000;

export interface Lettrage {
  texte: string;
  police: string;
  couleurTexte: string;
  couleurFond: string;
  /** Les lettres seules, sans bande derrière. */
  sansFond: boolean;
  /** Part de la hauteur, 0,3 à 0,95. */
  taille: number;
  /** Largeur des lettres, 0,6 à 1,6. */
  etirement: number;
}

/** Tout est en parts de la photo (0 à 1) : l'aperçu et l'image finale se règlent une seule fois. */
export interface Montage {
  coins: Coins;
  courbure: number;
  reflets: number;
  essuieGlaces: boolean;
  lettrage: Lettrage;
  /** Zones rendues illisibles. */
  flous: ZonePhoto[];
}

export const POLICES = [
  { nom: 'Épaisse', famille: 'Impact, "Arial Narrow Bold", "Liberation Sans Narrow", sans-serif' },
  { nom: 'Droite', famille: '"Arial Black", "Segoe UI Black", "Liberation Sans", sans-serif' },
  { nom: 'Fine', famille: '"Segoe UI", Arial, "Liberation Sans", sans-serif' },
  { nom: 'Machine', famille: 'Consolas, "Courier New", "Liberation Mono", monospace' },
  { nom: 'Élégante', famille: 'Georgia, "Times New Roman", "Liberation Serif", serif' },
] as const;

export const MONTAGE_DEPART: Montage = {
  coins: [{ x: 0.3, y: 0.3 }, { x: 0.7, y: 0.3 }, { x: 0.72, y: 0.36 }, { x: 0.28, y: 0.36 }],
  courbure: 0.15,
  reflets: 0.6,
  essuieGlaces: true,
  lettrage: { texte: 'TON TEXTE', police: POLICES[1].famille, couleurTexte: '#ffffff', couleurFond: '#111111', sansFond: false, taille: 0.62, etirement: 1 },
  flous: [],
};

export const enPixels = (coins: Coins, width: number, height: number): Coins => coins.map((one) => ({ x: one.x * width, y: one.y * height })) as unknown as Coins;

function toile(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('dessin impossible sur ce PC');
  return { canvas, ctx };
}

/** Le bandeau à plat, deux fois plus fin que la photo : les lettres restent nettes une fois en perspective. */
export function dessinerBandeau(lettrage: Lettrage, coins: Coins): PhotoRgba {
  const { largeur, hauteur } = tailleDuBandeau(coins);
  const echelle = Math.min(2, 4096 / largeur);
  const { canvas, ctx } = toile(largeur * echelle, Math.max(8, hauteur * echelle));
  const { width, height } = canvas;
  if (!lettrage.sansFond) {
    ctx.fillStyle = lettrage.couleurFond;
    ctx.fillRect(0, 0, width, height);
  }
  const texte = lettrage.texte.trim();
  if (texte) {
    let corps = height * lettrage.taille * 1.35;
    ctx.font = `700 ${corps}px ${lettrage.police}`;
    const place = width * 0.94;
    const mesure = ctx.measureText(texte).width * lettrage.etirement;
    // Un texte trop long rapetisse : aucune lettre n'est coupée ni écrasée.
    if (mesure > place) corps *= place / mesure;
    ctx.font = `700 ${corps}px ${lettrage.police}`;
    ctx.fillStyle = lettrage.couleurTexte;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const taille = ctx.measureText(texte);
    ctx.translate(width / 2, height / 2 + (taille.actualBoundingBoxAscent - taille.actualBoundingBoxDescent) / 2);
    ctx.scale(lettrage.etirement, 1);
    ctx.fillText(texte, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  return ctx.getImageData(0, 0, width, height);
}

/** Ce qui est peint « devant » ou « derrière », agrandi à la taille de la photo. */
export function agrandirDevant(peint: Devant, de: { width: number; height: number }, vers: { width: number; height: number }): Devant {
  if (de.width === vers.width && de.height === vers.height) return peint;
  const grand = new Uint8Array(vers.width * vers.height);
  for (let y = 0; y < vers.height; y += 1) {
    const ligne = Math.min(de.height - 1, Math.floor((y * de.height) / vers.height)) * de.width;
    for (let x = 0; x < vers.width; x += 1) grand[y * vers.width + x] = peint[ligne + Math.min(de.width - 1, Math.floor((x * de.width) / vers.width))]!;
  }
  return grand;
}

function mention(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const corps = Math.max(11, Math.round(Math.min(width, height) * 0.018));
  ctx.font = `600 ${corps}px "Segoe UI", Arial, "Liberation Sans", sans-serif`;
  const large = ctx.measureText(MENTION).width;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.fillRect(width - large - corps * 1.6, height - corps * 2, large + corps * 1.6, corps * 2);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(MENTION, width - large - corps * 0.8, height - corps * 0.98);
}

/** La photo avec son bandeau, à la taille demandée. La mention « Aperçu, sans cotes » est toujours écrite. */
export function composer(photo: CanvasImageSource, taille: { width: number; height: number }, montage: Montage, peint: { image: Devant; width: number; height: number } | null): HTMLCanvasElement {
  const { canvas, ctx } = toile(taille.width, taille.height);
  const { width, height } = canvas;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, width, height);
  for (const flou of montage.flous) {
    const cache = masquerZone(ctx.getImageData(0, 0, width, height), { x: flou.x * width, y: flou.y * height, width: flou.width * width, height: flou.height * height });
    poser(ctx, cache.zone, cache.data);
  }
  const coins = enPixels(montage.coins, width, height);
  const pose = poserBandeau(ctx.getImageData(0, 0, width, height), dessinerBandeau(montage.lettrage, coins), { coins, courbure: montage.courbure, reflets: montage.reflets, essuieGlaces: montage.essuieGlaces }, peint && agrandirDevant(peint.image, peint, { width, height }));
  poser(ctx, pose.zone, pose.data);
  mention(ctx, width, height);
  return canvas;
}

function poser(ctx: CanvasRenderingContext2D, zone: ZonePhoto, data: Uint8ClampedArray): void {
  if (zone.width && zone.height) ctx.putImageData(new ImageData(new Uint8ClampedArray(data), zone.width, zone.height), zone.x, zone.y);
}

/** La taille de l'image finale : celle de la photo, sauf si elle est énorme. */
export function tailleFinale(width: number, height: number): { width: number; height: number; reduite: boolean } {
  const trop = (width * height) / POINTS_MAX;
  if (trop <= 1) return { width, height, reduite: false };
  const part = 1 / Math.sqrt(trop);
  return { width: Math.floor(width * part), height: Math.floor(height * part), reduite: true };
}

/** Peint un trait rond dans la carte « devant » : 1 devant, 2 derrière. */
export function peindre(carte: { image: Devant; width: number; height: number }, de: PointPhoto, a: PointPhoto, rayon: number, valeur: 0 | 1 | 2): void {
  const pas = Math.max(1, Math.ceil(Math.hypot(a.x - de.x, a.y - de.y)));
  for (let k = 0; k <= pas; k += 1) {
    const [cx, cy] = [de.x + ((a.x - de.x) * k) / pas, de.y + ((a.y - de.y) * k) / pas];
    for (let y = Math.max(0, Math.floor(cy - rayon)); y <= Math.min(carte.height - 1, Math.ceil(cy + rayon)); y += 1)
      for (let x = Math.max(0, Math.floor(cx - rayon)); x <= Math.min(carte.width - 1, Math.ceil(cx + rayon)); x += 1) if ((x - cx) ** 2 + (y - cy) ** 2 <= rayon * rayon) carte.image[y * carte.width + x] = valeur;
  }
}
