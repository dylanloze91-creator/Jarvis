/**
 * Le bandeau sur la photo (carte 15e) : les quatre coins posés à la main, et la perspective. Pur.
 */
export interface Point {
  x: number;
  y: number;
}
/** En haut à gauche, en haut à droite, en bas à droite, en bas à gauche, vus sur la photo. */
export type Coins = readonly [Point, Point, Point, Point];
/** Trois lignes de trois. */
export type Matrice = readonly [number, number, number, number, number, number, number, number, number];

const vecteur = (a: Point, b: Point, c: Point): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Remet les coins dans l'ordre : ils peuvent avoir été croisés en les déplaçant. */
export function rangerCoins(coins: Coins): Coins {
  const cx = coins.reduce((somme, one) => somme + one.x, 0) / 4;
  const cy = coins.reduce((somme, one) => somme + one.y, 0) / 4;
  const tour = [...coins].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  // Dans le sens des aiguilles d'une montre ; le premier est celui d'où le haut et le bas du bandeau partent le plus vers la
  // droite. « Le plus en haut à gauche » couchait le texte d'un bandeau penché, à droite de la photo.
  const versLaDroite = (index: number): number => tour[(index + 1) % 4]!.x - tour[index]!.x + tour[(index + 2) % 4]!.x - tour[(index + 3) % 4]!.x;
  const debut = [0, 1, 2, 3].reduce((mieux, index) => (versLaDroite(index) > versLaDroite(mieux) ? index : mieux), 0);
  return [0, 1, 2, 3].map((index) => tour[(debut + index) % 4]!) as unknown as Coins;
}

/** `null` : on peut poser le bandeau ; sinon, ce qui ne va pas. Des coins à l'envers donneraient un texte en miroir. */
export function coinsImpossibles(coins: Coins): string | null {
  const tours = [0, 1, 2, 3].map((index) => vecteur(coins[index]!, coins[(index + 1) % 4]!, coins[(index + 2) % 4]!));
  if (tours.some((one) => !Number.isFinite(one)) || !tours.every((one) => one > 0)) return 'Les quatre coins doivent former un quadrilatère sans creux.';
  const { largeur, hauteur } = tailleDe(coins);
  return largeur < 20 || hauteur < 4 ? 'Écarte les coins : le bandeau est trop petit pour être dessiné.' : null;
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** La taille moyenne du bandeau sur la photo, en pixels. */
export function tailleDe([hg, hd, bd, bg]: Coins): { largeur: number; hauteur: number } {
  return { largeur: (distance(hg, hd) + distance(bg, bd)) / 2, hauteur: (distance(hg, bg) + distance(hd, bd)) / 2 };
}

/** Du carré (0 à 1) vers les quatre coins : la perspective d'un rectangle photographié de biais. */
export function versPhoto([a, b, c, d]: Coins): Matrice {
  const [dx1, dx2, dx3] = [b.x - c.x, d.x - c.x, a.x - b.x + c.x - d.x];
  const [dy1, dy2, dy3] = [b.y - c.y, d.y - c.y, a.y - b.y + c.y - d.y];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x, b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h, 1];
}

export function inverser([a, b, c, d, e, f, g, h, i]: Matrice): Matrice {
  const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g];
  const det = a * A + b * B + c * C;
  return [A / det, (c * h - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * h) / det, (a * e - b * d) / det];
}

export function appliquerMatrice(m: Matrice, x: number, y: number): Point {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

/**
 * Le haut d'un pare-brise est bombé. `courbure` : de combien le milieu monte, en part de la hauteur du bandeau. Rend le
 * bord du bandeau sur la photo, pour le dessiner pendant le réglage.
 */
export function bordDuBandeau(coins: Coins, courbure: number, pas = 24): Point[] {
  const m = versPhoto(coins);
  const ligne = (v: number): Point[] => Array.from({ length: pas + 1 }, (_, index) => appliquerMatrice(m, index / pas, v - bombe(index / pas, courbure)));
  return [...ligne(0), ...ligne(1).reverse()];
}

export const bombe = (u: number, courbure: number): number => courbure * 4 * u * (1 - u);
