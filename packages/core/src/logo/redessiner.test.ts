import { describe, expect, it } from 'vitest';
import { BONS_LOGOS, DEGATS, envoye, mauvaisLogos, propre, ressemblance } from './logos.testkit.js';
import { redessinerLogo } from './redessiner.js';
import type { Image } from './types.js';

/** Pixels de couleur franche à plus de `marge` d'un endroit où cette couleur est attendue. */
function pixelsFaux(sortie: Image, origine: Image, marge: number): number {
  const meme = (a: Image, p: number, b: Image, q: number): boolean =>
    Math.abs(a.data[p]! - b.data[q]!) + Math.abs(a.data[p + 1]! - b.data[q + 1]!) + Math.abs(a.data[p + 2]! - b.data[q + 2]!) < 90;
  const { width, height } = sortie;
  const teintes = new Map<number, number>();
  for (let p = 0; p < origine.data.length; p += 4) {
    const cle = (origine.data[p]! << 16) | (origine.data[p + 1]! << 8) | origine.data[p + 2]!;
    teintes.set(cle, (teintes.get(cle) ?? 0) + 1);
  }
  const aplats = [...teintes].filter(([, n]) => n > origine.data.length / 400).map(([c]) => c);
  const franc = (a: Image, p: number): boolean =>
    aplats.some((c) => Math.abs(a.data[p]! - (c >> 16)) + Math.abs(a.data[p + 1]! - ((c >> 8) & 255)) + Math.abs(a.data[p + 2]! - (c & 255)) < 20);
  let faux = 0;
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const p = (y * width + x) * 4;
      // Les pixels lissés d'un bord ne sont d'aucune couleur franche : ils ne comptent pas.
      if (meme(sortie, p, origine, p) || !franc(sortie, p)) continue;
      const r = Math.ceil(marge);
      let proche = false;
      for (let dy = -r; dy <= r && !proche; dy += 1)
        for (let dx = -r; dx <= r && !proche; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          proche = Math.hypot(dx, dy) <= marge && xx >= 0 && yy >= 0 && xx < width && yy < height && meme(sortie, p, origine, (yy * width + xx) * 4);
        }
      if (!proche) faux += 1;
    }
  return faux;
}

describe('redessiner un logo flou', () => {
  for (const logo of BONS_LOGOS) {
    it(`${logo.nom} : sort prêt à découper, fidèle au dessin d'origine`, () => {
      const resultat = redessinerLogo(envoye(logo), { largeurMm: 80 });
      expect(resultat).toMatchObject({ pret: true });
      if (!resultat.pret) return;
      // 80 mm à 300 points par pouce.
      expect(resultat.image.width).toBe(945);
      expect(Math.abs(resultat.image.height - (945 * logo.hauteur) / logo.largeur)).toBeLessThan(8);
      expect(ressemblance(resultat.image, propre(logo, 945))).toBeGreaterThan(0.95);
      expect(resultat.couleurs.length).toBe(new Set(logo.formes.map((f) => f.couleur.join()).concat(logo.nom === 'goutte' ? ['0'] : [])).size);
      expect(resultat.svg).toContain('<path');
    }, 60_000);
  }

  for (const mauvais of mauvaisLogos()) {
    it(`${mauvais.nom} : annoncé, avec ce qu'il faut demander au client`, () => {
      const resultat = redessinerLogo(mauvais.image, { largeurMm: 80 });
      expect(resultat.pret).toBe(false);
      if (resultat.pret) return;
      expect(resultat.raison).toMatch(mauvais.attendu);
      expect(resultat.aDemander).toMatch(/client/i);
    }, 60_000);
  }

  it('garde les angles : ni rognés ni gonflés', () => {
    // Des angles droits, aigus et rentrants : le mot, l'écusson, l'étoile. Sans la
    // reprise des angles : 168, 57 et 139 pixels faux ; avec : 95, 17 et 66.
    for (const [rang, limite] of [[1, 120], [2, 35], [3, 90]] as const) {
      const logo = BONS_LOGOS[rang]!;
      const resultat = redessinerLogo(envoye(logo), { largeurMm: 80 });
      if (!resultat.pret) throw new Error(resultat.raison);
      // Marge : trois quarts d'un pixel reçu (945 / 180 pixels rendus).
      expect(pixelsFaux(resultat.image, propre(logo, 945), 0.75 * (945 / 180)), logo.nom).toBeLessThan(limite);
    }
  }, 60_000);

  it('un logo envoyé trop petit est dit trop petit ou flou, pas « photo »', () => {
    // Les lettres blanches n'ont plus un seul pixel franchement blanc.
    for (const px of [90, 120]) {
      const resultat = redessinerLogo(envoye(BONS_LOGOS[5]!, { ...DEGATS, px }), { largeurMm: 80 });
      expect(resultat).toMatchObject({ pret: false });
      if (resultat.pret) continue;
      expect(resultat.raison).toMatch(/flou/i);
      expect(resultat.raison).not.toMatch(/photo|dégradé/i);
      expect(resultat.aDemander).toMatch(/plus grande/);
    }
  }, 60_000);

  it('prévient quand l’image reçue est si petite que les bords ondulent', () => {
    // La pastille : à 100 px, le mot « zoki » a le creux de ses lettres bouché, il est refusé (`fidelite.test.ts`).
    const petit = redessinerLogo(envoye(BONS_LOGOS[0]!, { ...DEGATS, px: 100 }), { largeurMm: 80 });
    const normal = redessinerLogo(envoye(BONS_LOGOS[0]!), { largeurMm: 80 });
    if (!petit.pret || !normal.pret) throw new Error('refusé');
    expect(petit.remarques.join(' ')).toMatch(/irréguliers/);
    expect(normal.remarques.join(' ')).not.toMatch(/irréguliers/);
  }, 60_000);

  it('les traits se jugent en millimètres, même si la largeur en pixels est aussi donnée', () => {
    expect(redessinerLogo(envoye(BONS_LOGOS[1]!), { largeurMm: 10, largeurPx: 1200 })).toMatchObject({ pret: false });
    expect(redessinerLogo(envoye(BONS_LOGOS[1]!), { largeurMm: 60, largeurPx: 200 }).pret).toBe(true);
  }, 60_000);

  it('une grande taille (50 cm) reste rapide', () => {
    const debut = Date.now();
    const resultat = redessinerLogo(envoye(BONS_LOGOS[3]!), { largeurMm: 500 });
    expect(resultat).toMatchObject({ pret: true });
    console.log('50 cm en', Date.now() - debut, 'ms');
    expect(Date.now() - debut).toBeLessThan(30_000);
  }, 120_000);

  it('ne devine jamais la taille', () => {
    const resultat = redessinerLogo(envoye(BONS_LOGOS[0]!), {});
    expect(resultat).toMatchObject({ pret: false });
    if (!resultat.pret) expect(resultat.raison).toMatch(/largeur/i);
  });

  it('refuse des traits trop fins pour la lame à cette taille, et les accepte en plus grand', () => {
    // Le mot ZOKI : ses traits font 55/1000 de la largeur, soit 0,55 mm sur 1 cm.
    const petit = redessinerLogo(envoye(BONS_LOGOS[1]!), { largeurMm: 10 });
    expect(petit).toMatchObject({ pret: false });
    if (!petit.pret) expect(petit.raison).toMatch(/fins/i);
    expect(redessinerLogo(envoye(BONS_LOGOS[1]!), { largeurMm: 60 }).pret).toBe(true);
  }, 60_000);

  it('une largeur en pixels marche aussi, et dit que les traits ne sont pas vérifiés', () => {
    const resultat = redessinerLogo(envoye(BONS_LOGOS[0]!), { largeurPx: 512 });
    expect(resultat).toMatchObject({ pret: true });
    if (!resultat.pret) return;
    expect(resultat.image.width).toBe(512);
    expect(resultat.remarques.join(' ')).toMatch(/traits/i);
  }, 60_000);

  it("ne touche pas à l'image reçue", () => {
    const entree = envoye(BONS_LOGOS[2]!);
    const avant = Uint8Array.from(entree.data);
    redessinerLogo(entree, { largeurMm: 80 });
    expect(entree.data).toEqual(avant);
  }, 60_000);

  it('refuse une image minuscule ou d’une taille folle, sans calculer', () => {
    expect(redessinerLogo({ width: 8, height: 8, data: new Uint8Array(256) }, { largeurMm: 80 }).pret).toBe(false);
    expect(redessinerLogo(envoye(BONS_LOGOS[0]!), { largeurMm: 5000 }).pret).toBe(false);
  });
});
