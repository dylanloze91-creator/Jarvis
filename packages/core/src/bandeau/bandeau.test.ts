import { describe, expect, it } from 'vitest';
import { appliquerMatrice, bordDuBandeau, coinsImpossibles, inverser, rangerCoins, versPhoto, type Coins } from './geometrie.js';
import { masquerZone, poserBandeau, type ImageRgba, type ReglagesBandeau } from './poser.js';

/** Carte 15e. Photos dessinées ici : une vitre sombre, un reflet, un essuie-glace. */
const [L, H] = [240, 120];
const COINS: Coins = [{ x: 40, y: 30 }, { x: 200, y: 36 }, { x: 206, y: 66 }, { x: 34, y: 60 }];
type Couleur = readonly [number, number, number];
function photo(couleur: (x: number, y: number) => Couleur): ImageRgba {
  const data = new Uint8Array(L * H * 4);
  for (let p = 0; p < L * H; p += 1) data.set([...couleur(p % L, Math.floor(p / L)), 255], p * 4);
  return { width: L, height: H, data };
}
const uni = (couleur: Couleur, alpha = 255): ImageRgba => ({ width: 2, height: 2, data: new Uint8Array(Array(4).fill([...couleur, alpha]).flat()) });
const VITRE: Couleur = [30, 34, 40];
const REGLAGES: ReglagesBandeau = { coins: COINS, courbure: 0, reflets: 0.6, essuieGlaces: true };
/** La photo une fois le bandeau posé. */
function resultat(image: ImageRgba, dessin: ImageRgba, change: Partial<ReglagesBandeau> = {}, peint: Uint8Array | null = null): (x: number, y: number) => number[] {
  const { zone, data } = poserBandeau(image, dessin, { ...REGLAGES, ...change }, peint);
  return (x, y) => (x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height ? [...data.slice(((y - zone.y) * zone.width + x - zone.x) * 4, ((y - zone.y) * zone.width + x - zone.x) * 4 + 3)] : [...image.data.slice((y * L + x) * 4, (y * L + x) * 4 + 3)]);
}
const ROUGE: Couleur = [200, 20, 20];

describe('les coins et la perspective', () => {
  it('chaque coin du bandeau tombe sur le coin placé, aller et retour', () => {
    const m = versPhoto(COINS);
    const plats = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
    plats.forEach(([u, v], index) => {
      const point = appliquerMatrice(m, u, v);
      expect(point.x).toBeCloseTo(COINS[index]!.x, 6);
      expect(point.y).toBeCloseTo(COINS[index]!.y, 6);
      const retour = appliquerMatrice(inverser(m), point.x, point.y);
      expect([retour.x, retour.y]).toEqual([expect.closeTo(u, 6), expect.closeTo(v, 6)]);
    });
  });

  it('des coins croisés sont remis dans l’ordre ; un creux ou un bandeau minuscule est refusé', () => {
    const croises: Coins = [COINS[1], COINS[0], COINS[2], COINS[3]];
    expect(coinsImpossibles(croises)).not.toBeNull();
    expect(rangerCoins(croises)).toEqual(COINS);
    expect(coinsImpossibles(COINS)).toBeNull();
    expect(coinsImpossibles([COINS[0], COINS[1], { x: 60, y: 40 }, COINS[3]])).toContain('sans creux');
    expect(coinsImpossibles([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 2 }, { x: 0, y: 2 }])).toContain('trop petit');
  });

  it('l’arrondi fait monter le milieu, pas les bouts', () => {
    const [droit, bombe] = [bordDuBandeau(COINS, 0), bordDuBandeau(COINS, 0.5)];
    expect(bombe[0]).toEqual(droit[0]);
    expect(bombe[12]!.y).toBeLessThan(droit[12]!.y - 10);
  });
});

describe('le bandeau posé', () => {
  it('la voiture ne change pas : hors du bandeau, chaque point est celui de la photo, et la photo reçue est intacte', () => {
    const image = photo((x, y) => [(x * 7 + y * 3) % 256, (x * y) % 256, (x + y * 5) % 256]);
    const copie = image.data.slice();
    const lire = resultat(image, uni(ROUGE), { essuieGlaces: false });
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < L; x += 1) {
        if (x > 30 && x < 210 && y > 26 && y < 70) continue;
        expect(lire(x, y)).toEqual([...copie.slice((y * L + x) * 4, (y * L + x) * 4 + 3)]);
      }
    expect(image.data).toEqual(copie);
    expect(lire(120, 48)[0]!).toBeGreaterThan(lire(120, 48)[1]! + 60);
  });

  it('un reflet de la vitre se voit par-dessus ; sans reflets, la couleur est égale partout', () => {
    const image = photo((x) => (x > 100 && x < 150 ? [150, 160, 170] : VITRE));
    const brillant = resultat(image, uni([20, 20, 20]));
    expect(brillant(125, 48)[1]!).toBeGreaterThan(brillant(60, 45)[1]! + 40);
    const mat = resultat(image, uni([20, 20, 20]), { reflets: 0 });
    expect(mat(125, 48)).toEqual(mat(60, 45));
  });

  it('des lettres seules laissent voir la vitre', () => {
    const lire = resultat(photo(() => VITRE), uni(ROUGE, 0));
    expect(lire(120, 48)).toEqual([...VITRE]);
  });

  const balai = (x: number, y: number): boolean => Math.abs(x - 90 - (y - 10) * 0.4) < 2.5 && y > 10;
  it('un essuie-glace qui traverse reste devant ; coupé, ou peint « derrière », le bandeau le recouvre', () => {
    const image = photo((x, y) => (balai(x, y) ? [6, 6, 7] : y < 20 ? [240, 244, 250] : [70, 80, 92]));
    const place = [105, 48] as const;
    expect(resultat(image, uni(ROUGE))(...place)[0]!).toBeLessThan(40);
    expect(resultat(image, uni(ROUGE))(150, 48)[0]!).toBeGreaterThan(120);
    expect(resultat(image, uni(ROUGE), { essuieGlaces: false })(...place)[0]!).toBeGreaterThan(120);
    expect(resultat(image, uni(ROUGE), {}, new Uint8Array(L * H).fill(2))(...place)[0]!).toBeGreaterThan(120);
  });

  it('une tache sombre au milieu de la vitre n’est pas un essuie-glace ; peinte « devant », elle passe devant', () => {
    const image = photo((x, y) => (Math.abs(x - 120) < 3 && Math.abs(y - 48) < 3 ? [6, 6, 7] : y < 20 ? [240, 244, 250] : [70, 80, 92]));
    expect(resultat(image, uni(ROUGE))(120, 48)[0]!).toBeGreaterThan(120);
    const peint = new Uint8Array(L * H);
    for (let y = 40; y < 56; y += 1) peint.fill(1, y * L + 112, y * L + 128);
    expect(resultat(image, uni(ROUGE), {}, peint)(120, 48)).toEqual([6, 6, 7]);
  });

  it('la nuit, le bandeau est plus sombre que le jour', () => {
    const jour = resultat(photo((_, y) => (y < 20 ? [240, 244, 250] : VITRE)), uni([255, 255, 255]))(120, 48)[1]!;
    const nuit = resultat(photo(() => [8, 9, 14]), uni([255, 255, 255]))(120, 48)[1]!;
    expect(nuit).toBeLessThan(jour - 80);
  });

  it('un bandeau qui sort de la photo est coupé au bord, sans erreur', () => {
    const { zone } = poserBandeau(photo(() => VITRE), uni(ROUGE), { ...REGLAGES, coins: [{ x: -30, y: -10 }, { x: 300, y: -10 }, { x: 300, y: 20 }, { x: -30, y: 20 }] });
    expect(zone).toMatchObject({ x: 0, y: 0, width: L });
  });
});

describe('flouter une plaque', () => {
  it('deux plaques différentes donnent presque la même image : rien ne se relit', () => {
    // Des barres fines, comme des lettres, de même encre.
    const plaque = (decalage: number) => photo((x) => ((x + decalage) % 8 < 3 ? [10, 10, 10] : [240, 240, 240]));
    const [a, b] = [0, 4].map((decalage) => masquerZone(plaque(decalage), { x: 60, y: 40, width: 96, height: 24 }).data);
    let ecart = 0;
    for (let p = 0; p < a!.length; p += 1) ecart = Math.max(ecart, Math.abs(a![p]! - b![p]!));
    expect(ecart).toBeLessThan(40);
    const valeurs = [...a!].filter((_, index) => index % 4 === 0);
    expect(Math.max(...valeurs) - Math.min(...valeurs)).toBeLessThan(60);
  });
  it('une zone hors de la photo ne casse rien', () => expect(masquerZone(photo(() => VITRE), { x: 500, y: 500, width: 10, height: 10 }).zone).toMatchObject({ width: 0, height: 0 }));
});
