import { describe, expect, it } from 'vitest';
import { BONS_LOGOS, envoye, propre, type Degats, type LogoInvente } from './logos.testkit.js';
import { redessinerLogo } from './redessiner.js';
import type { Forme } from './rendu.js';
import type { Couleur, Point } from './types.js';

const NOIR: Couleur = [20, 20, 20, 255];
const BLANC: Couleur = [255, 255, 255, 255];
const ROUGE: Couleur = [200, 35, 45, 255];
const BLEU: Couleur = [25, 70, 160, 255];
const VERT: Couleur = [30, 130, 80, 255];
const JAUNE: Couleur = [245, 195, 30, 255];

const rect = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const rond = (cx: number, cy: number, r: number): Point[] =>
  Array.from({ length: 48 }, (_, i) => [cx + r * Math.cos((i * Math.PI) / 24), cy + r * Math.sin((i * Math.PI) / 24)] as Point);
const forme = (couleur: Couleur, ...contours: Point[][]): Forme => ({ couleur, contours });

const ZOKI = BONS_LOGOS[1]!;
const NET: Degats = { px: 180, flou: 0.8, grain: 3, blocs: 12 };
const FORT: Degats = { px: 180, flou: 1.1, grain: 5, blocs: 24 };

/**
 * Soit refusé avec ce qu'il faut demander, soit l'élément ajouté est là, à sa couleur.
 * Jamais « prêt » avec un dessin qui l'a perdu ou repeint.
 */
function laOuRefuse(base: LogoInvente, ajout: Forme, degats: Degats): void {
  const logo = { ...base, formes: [...base.formes, ajout] };
  const resultat = redessinerLogo(envoye(logo, degats), { largeurMm: 100 });
  if (!resultat.pret) {
    expect(resultat.aDemander).toMatch(/client/i);
    return;
  }
  const { width } = resultat.image;
  const avec = propre(logo, width);
  const sans = propre(base, width);
  const sortie = resultat.image.data;
  const ecart = (a: Uint8Array, b: Uint8Array, i: number): number =>
    Math.hypot(...[0, 1, 2, 3].map((c) => a[i + c]! - b[i + c]!));
  let attendus = 0;
  let justes = 0;
  for (let i = 0; i < Math.min(sortie.length, avec.data.length); i += 4) {
    if (ecart(avec.data, sans.data, i) <= 35) continue;
    attendus += 1;
    if (ecart(sortie, avec.data, i) <= 35) justes += 1;
  }
  expect(attendus).toBeGreaterThan(0);
  expect(justes / attendus, 'part de l’élément à sa couleur').toBeGreaterThan(0.5);
}

describe('rien ne disparaît ni ne change de couleur sans le dire', () => {
  const marine: LogoInvente = {
    nom: 'marine',
    largeur: 1000,
    hauteur: 400,
    formes: [forme(NOIR, rect(0, 0, 1000, 400)), forme(BLANC, rect(100, 80, 300, 220))],
  };
  const lettres = forme(NOIR, ...Array.from({ length: 12 }, (_, i) => rect(100 + i * 60, 340, 22, 34)));
  // Les mêmes en traits fins (des L de 22 × 34, trait de 6).
  const fines = forme(
    NOIR,
    ...Array.from({ length: 12 }, (_, i): Point[] => {
      const x = 100 + i * 68;
      return [[x, 340], [x + 6, 340], [x + 6, 368], [x + 22, 368], [x + 22, 374], [x, 374]];
    }),
  );
  const cas: [string, LogoInvente, Forme, Degats][] = [
    ['un point rouge', ZOKI, forme(ROUGE, rond(960, 40, 14)), NET],
    ['un point rouge, image de 600 px', ZOKI, forme(ROUGE, rond(950, 40, 26)), { ...NET, px: 600 }],
    ['un carré bleu', ZOKI, forme(BLEU, rect(940, 20, 40, 40)), NET],
    ['une bande crème', ZOKI, forme([255, 245, 205, 255], rect(70, 325, 860, 50)), NET],
    ['une bande gris clair', ZOKI, forme([228, 228, 228, 255], rect(70, 325, 860, 50)), NET],
    ['un aplat marine sur noir', marine, forme([10, 25, 65, 255], rect(550, 80, 300, 220)), NET],
    ['un filet rouge de 6', ZOKI, forme(ROUGE, rect(70, 345, 860, 6)), NET],
    ['un filet noir de 7', ZOKI, forme(NOIR, rect(70, 345, 860, 7)), NET],
    ['douze petites lettres', ZOKI, lettres, NET],
    ['douze petites lettres à traits fins', ZOKI, fines, NET],
    ['un point vert', ZOKI, forme(VERT, rond(940, 340, 20)), NET],
    ['un point jaune', ZOKI, forme(JAUNE, rond(940, 40, 20)), NET],
    ['une barre rouge dans le O', ZOKI, forme(ROUGE, rect(345, 185, 40, 30)), NET],
    ['une bande crème, image abîmée', ZOKI, forme([255, 245, 205, 255], rect(70, 325, 860, 50)), FORT],
    ['un carré bleu, image abîmée', ZOKI, forme(BLEU, rect(940, 20, 40, 40)), FORT],
    ['un point bleu sur fond transparent', BONS_LOGOS[6]!, forme(BLEU, rond(800, 120, 22)), NET],
  ];
  for (const [nom, base, ajout, degats] of cas) {
    it(nom, () => laOuRefuse(base, ajout, degats), 60_000);
  }
});

// Deuxième renvoi du vérificateur : des détails bien visibles sur l'image reçue, trop petits pour avoir un intérieur.
describe('un petit détail mangé par le flou : refusé, jamais « prêt » sans lui', () => {
  const LEGER: Degats = { px: 180, flou: 0.8, grain: 3, blocs: 12 };
  // Un « E » : une barre et trois branches, dans une boîte l × h.
  const lettreE = (x: number, y: number, l: number, h: number): Point[][] => {
    const t = l / 4;
    return [rect(x, y, t, h), rect(x, y, l, t), rect(x, y + h / 2 - t / 2, l * 0.8, t), rect(x, y + h - t, l, t)];
  };
  const douzeE = (l: number) => forme(NOIR, ...Array.from({ length: 12 }, (_, i) => lettreE(100 + i * 60, 340, l, 40)).flat());
  const cas: [string, Forme, Degats][] = [
    ['douze petites lettres, image de 300 px', douzeE(33), { ...LEGER, px: 300 }],
    ['douze petites lettres, image de 400 px', douzeE(33), { ...LEGER, px: 400 }],
    ['douze lettres plus étroites, image de 300 px', douzeE(27), { ...LEGER, px: 300 }],
    ['quatorze tirets, image de 180 px', forme(NOIR, ...Array.from({ length: 14 }, (_, i) => rect(100 + i * 50, 350, 30, 8))), LEGER],
    ['un point rouge de 1,4 px de rayon', forme(ROUGE, rond(960, 40, 8)), LEGER],
    ['un point rouge de 2,2 px de rayon', forme(ROUGE, rond(960, 40, 12)), LEGER],
    ['un point rouge de 3,2 px, image de 400 px', forme(ROUGE, rond(960, 40, 8)), { ...LEGER, px: 400 }],
  ];
  for (const [nom, ajout, degats] of cas) {
    it(nom, () => {
      const resultat = redessinerLogo(envoye({ ...ZOKI, formes: [...ZOKI.formes, ajout] }, degats), { largeurMm: 200 });
      expect(resultat.pret, 'refusé').toBe(false);
      if (!resultat.pret) expect(resultat.aDemander).toMatch(/client/i);
    }, 120_000);
  }
  // Vérificateur, 30/12 : des traits gris clair sur du blanc, bien visibles, disparaissaient avec « prêt ».
  it.each([[175, 180], [175, 150], [190, 180]])('douze petits traits gris %i sur fond blanc, image de %i px : refusé', (gris, px) => {
    const logo: LogoInvente = {
      nom: 'disque et barre',
      largeur: 1000,
      hauteur: 600,
      formes: [forme(BLANC, rect(0, 0, 1000, 600)), forme(BLEU, rond(300, 250, 150)), forme(ROUGE, rect(520, 200, 380, 90)), forme([gris, gris, gris, 255], ...Array.from({ length: 12 }, (_, i) => rect(100 + i * 60, 480, 12, 40)))],
    };
    const resultat = redessinerLogo(envoye(logo, { ...LEGER, px }), { largeurMm: 200 });
    expect(resultat.pret, 'refusé').toBe(false);
    if (!resultat.pret) expect(resultat.aDemander).toMatch(/client/i);
  }, 120_000);
  it('le même logo sans les traits reste « prêt »', () => {
    const logo: LogoInvente = { nom: 'disque et barre', largeur: 1000, hauteur: 600, formes: [forme(BLANC, rect(0, 0, 1000, 600)), forme(BLEU, rond(300, 250, 150)), forme(ROUGE, rect(520, 200, 380, 90))] };
    expect(redessinerLogo(envoye(logo, LEGER), { largeurMm: 200 }).pret).toBe(true);
  }, 120_000);
  it('le mot seul, à 100 px et abîmé : le creux des lettres est bouché, refusé aussi', () => {
    expect(redessinerLogo(envoye(ZOKI, { px: 100, flou: 1.1, grain: 5, blocs: 24 }), { largeurMm: 80 }).pret).toBe(false);
  }, 60_000);
});
