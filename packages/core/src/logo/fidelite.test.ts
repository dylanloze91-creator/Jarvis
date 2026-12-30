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

// Façon (b), choix de Dylan le 30/12 : un doute se montre sur l'image, au lieu de « prêt » tout seul.
describe('un doute : les endroits à vérifier sont montrés', () => {
  const LEGER: Degats = { px: 180, flou: 0.8, grain: 3, blocs: 12 };
  // Une sortie petite : l'essai porte sur l'image reçue, pas sur le PNG final.
  const PETIT = { largeurPx: 400 };
  const fond = [forme(BLANC, rect(0, 0, 1000, 600)), forme(VERT, rond(280, 240, 140)), forme(NOIR, rect(500, 160, 400, 100))];
  const avec = (...ajouts: Forme[]): LogoInvente => ({ nom: 'rond et bande', largeur: 1000, hauteur: 600, formes: [...fond, ...ajouts] });
  const rangee = (couleur: Couleur, l: number, h: number, n = 10): Forme => forme(couleur, ...Array.from({ length: n }, (_, i) => rect(120 + i * 75, 470, l, h)));
  const PALES: [string, Couleur, number][] = [
    ['gris 205', [205, 205, 205, 255], 12],
    ['gris 215', [215, 215, 215, 255], 12],
    ['gris 225', [225, 225, 225, 255], 14],
    ['gris 170 très fins', [170, 170, 170, 255], 7],
    ['vert d’eau', [195, 235, 215, 255], 12],
    ['crème', [250, 238, 200, 255], 13],
  ];
  it.each(PALES.flatMap(([nom, couleur, l]) => [150, 180, 220, 320].map((px) => [nom, couleur, l, px] as const)))('dix petits traits %s (%o, %i de large), image de %i px : jamais « prêt »', (_nom, couleur, l, px) => {
    const resultat = redessinerLogo(envoye(avec(rangee(couleur, l, 42)), { ...LEGER, px }), PETIT);
    expect(resultat.pret).toBe(false);
    if (resultat.pret || !resultat.aVerifier) return;
    // La rangée, et elle seule, est dans un cadre.
    const k = px / 1000;
    for (const { x, y, largeur, hauteur } of resultat.aVerifier) {
      expect(y).toBeGreaterThan(470 * k - 3);
      expect(y + hauteur).toBeLessThan(512 * k + 3);
      expect(x).toBeGreaterThan(120 * k - 3);
      expect(x + largeur).toBeLessThan(820 * k + 3);
    }
    expect(resultat.aDemander).toMatch(/client/);
    expect(resultat.image.width).toBe(400);
  }, 120_000);

  // Relecture, 30/12 : collé à une forme, le trait pâle était pris pour le bord flou de cette forme.
  it.each([[205, 16, 200], [205, 14, 230], [215, 13, 230], [195, 11, 230]])('un filet gris %i de %i collé sous la bande, image de %i px : montré, là où il est', (gris, epais, px) => {
    const resultat = redessinerLogo(envoye(avec(forme([gris, gris, gris, 255], rect(500, 260, 400, epais))), { ...LEGER, px }), PETIT);
    expect(resultat.pret).toBe(false);
    if (resultat.pret || !resultat.aVerifier) return;
    const k = px / 1000;
    expect(resultat.aVerifier.some((e) => e.x > 480 * k && e.y > 240 * k && e.y < 280 * k && e.largeur > 100 * k), JSON.stringify(resultat.aVerifier)).toBe(true);
  }, 60_000);

  // Vérificateur, 30/12 : un contour fin tout autour d'un rond était pris pour le bord flou du rond, et dit « prêt ».
  it.each([['noir', 20, 4, 180], ['noir', 20, 3, 300], ['gris 90', 90, 5, 240], ['gris 110', 110, 5, 300], ['gris 110', 110, 5, 180], ['gris 205', 205, 7, 300], ['gris 160', 160, 8, 180], ['gris 160', 160, 7, 300]])('un contour %s (%i) de %i autour d’un rond, image de %i px : jamais « prêt »', (_nom, gris, epais, px) => {
    const logo = { nom: 'rond cerclé', largeur: 1000, hauteur: 600, formes: [forme(BLANC, rect(0, 0, 1000, 600)), forme([gris, gris, gris, 255], rond(280, 300, 170 + epais)), forme([25, 70, 160, 255], rond(280, 300, 170)), forme([200, 35, 45, 255], rect(560, 240, 340, 110))] };
    expect(redessinerLogo(envoye(logo, { ...LEGER, px }), PETIT).pret).toBe(false);
  }, 60_000);

  it('un seul petit trait pâle : un seul endroit, encadré sur une copie agrandie ; l’image reçue ne change pas', () => {
    const recue = envoye(avec(rangee([215, 215, 215, 255], 14, 42, 1)), LEGER);
    const copie = Uint8Array.from(recue.data);
    const resultat = redessinerLogo(recue, PETIT);
    if (resultat.pret || !resultat.aVerifier) throw new Error('attendu : un doute');
    expect(resultat.aVerifier).toHaveLength(1);
    expect(resultat.raison).toContain('un endroit');
    expect(resultat.montre.width).toBeGreaterThanOrEqual(600);
    expect(recue.data).toEqual(copie);
    let cadre = 0;
    for (let i = 0; i < resultat.montre.data.length; i += 4) if (resultat.montre.data[i] === 255 && resultat.montre.data[i + 1] === 0 && resultat.montre.data[i + 2] === 200) cadre += 1;
    expect(cadre).toBeGreaterThan(50);
  }, 60_000);

  it.each(BONS_LOGOS.map((logo) => [logo.nom, logo] as const))('%s, sans rien de perdu : « prêt » comme avant', (_nom, logo) => {
    for (const degats of [LEGER, { ...LEGER, px: 300 }, { px: 180, flou: 1.1, grain: 5, blocs: 24 }]) expect(redessinerLogo(envoye(logo, degats), PETIT).pret, `${degats.px} ${degats.flou}`).toBe(true);
  }, 120_000);
});
