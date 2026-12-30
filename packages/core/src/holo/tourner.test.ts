/** Holo desk — faire tourner la pièce avec la main, une fois et demie plus qu'elle (choix de Dylan). */
import { describe, expect, it } from 'vitest';
import { commencerTour, JEU_ROTATION, tournerTenue } from './tourner.js';
import { angleEntre, IDENTITE3, produit3, rotationX, rotationY, rotationZ, type Mat3 } from './vecteurs.js';

const suivre = (mains: readonly Mat3[], piece: Mat3 = IDENTITE3): Mat3[] => {
  let prise = commencerTour(IDENTITE3, piece);
  return mains.map((main) => {
    const suite = tournerTenue(prise, main);
    prise = suite.prise;
    return suite.rotation;
  });
};
const pas = (de: number, a: number, n = 30) => Array.from({ length: n }, (_, i) => de + ((a - de) * (i + 1)) / n);

describe('Holo desk — la pièce tourne avec la main', () => {
  it.each([rotationX, rotationY, rotationZ])('même axe, même sens, une fois et demie (%#)', (rotation) => {
    const fin = suivre(pas(0, 60).map(rotation)).at(-1)!;
    expect(angleEntre(fin, rotation(90))).toBeLessThan(JEU_ROTATION * 1.5 + 0.01);
  });

  it('une main qui tremble dans son jeu : la pièce ne bouge pas du tout', () => {
    for (const piece of suivre(Array.from({ length: 60 }, (_, i) => rotationX(1.4 * Math.sin(i))))) expect(angleEntre(IDENTITE3, piece)).toBeLessThan(1e-6);
  });

  it('au-delà du jeu, un tremblement n’est jamais agrandi', () => {
    for (const force of [2, 3, 4]) {
      const angles = suivre(Array.from({ length: 90 }, (_, i) => rotationX(force * Math.sin(i / 2)))).map((m) => Math.atan2(m[7]!, m[8]!) * (180 / Math.PI));
      expect(Math.max(...angles) - Math.min(...angles)).toBeLessThan(2 * force);
    }
  });

  it('des images mal lues : la pièce revient à sa place dès que la main est relue', () => {
    for (const faux of [90, 120, 150, 179]) {
      const fin = suivre([rotationY(faux / 2), rotationY(faux), rotationY(faux), rotationY(faux / 3), IDENTITE3]).at(-1)!;
      expect(angleEntre(IDENTITE3, fin), String(faux)).toBeLessThan(JEU_ROTATION * 1.5 + 0.01);
    }
  });

  it('la main a déjà beaucoup tourné, une ou deux images sont mal lues : la pièce ne bouge pas', () => {
    for (const deja of [60, 120, 150, 170])
      for (const faux of [produit3(rotationZ(-40), rotationX(40)), rotationX(180), rotationY(90)]) {
        const avant = pas(0, deja, 40).map(rotationZ);
        const rotations = suivre([...avant, faux, faux, rotationZ(deja), rotationZ(deja)]);
        for (const m of rotations.slice(40)) expect(angleEntre(rotations[39]!, m), String(deja)).toBeLessThan(1);
      }
  });

  it('plusieurs images lues n’importe comment : la pièce ne les suit pas, et reste comme avant', () => {
    const fouillis = [produit3(rotationZ(-70), rotationX(80)), rotationY(120), produit3(rotationX(-100), rotationZ(30)), rotationZ(170), rotationX(110)];
    const rotations = suivre([...pas(0, 40, 20).map(rotationZ), ...fouillis, rotationZ(40), rotationZ(40)]);
    for (const m of rotations.slice(20)) expect(angleEntre(rotations[19]!, m)).toBeLessThan(1);
  });

  it('la lecture reste ailleurs : ce n’était pas une erreur, la pièce y va', () => {
    const fin = suivre(Array.from({ length: 6 }, () => rotationZ(80))).at(-1)!;
    expect(angleEntre(fin, rotationZ(120))).toBeLessThan(JEU_ROTATION * 1.5 + 0.01);
  });

  it('la main revient par un autre chemin : la pièce est comme avant', () => {
    const chemin = [...pas(0, 40).map(rotationX), ...pas(0, 40).map((a) => produit3(rotationY(a), rotationX(40))), ...pas(40, 0).map((a) => produit3(rotationY(40), rotationX(a))), ...pas(40, 0).map(rotationY)];
    expect(angleEntre(IDENTITE3, suivre(chemin).at(-1)!)).toBeLessThan(JEU_ROTATION * 1.5 + 0.01);
  });

  it('au-delà du demi-tour : jamais de saut', () => {
    const rotations = suivre(pas(0, 230, 115).map(rotationZ));
    rotations.slice(1).forEach((m, i) => expect(angleEntre(rotations[i]!, m), `image ${i}`).toBeLessThan(4));
    expect(angleEntre(rotations.at(-1)!, rotationZ(345))).toBeLessThan(JEU_ROTATION * 1.5 + 0.01);
  });

  it('la pièce repart d’où elle en était, et reste une vraie rotation', () => {
    const fin = suivre(pas(0, 30).map(rotationX), rotationZ(50)).at(-1)!;
    expect(angleEntre(fin, produit3(rotationX(45), rotationZ(50)))).toBeLessThan(JEU_ROTATION * 1.5 + 0.01);
    expect(angleEntre(produit3(fin, [fin[0], fin[3], fin[6], fin[1], fin[4], fin[7], fin[2], fin[5], fin[8]] as unknown as Mat3), IDENTITE3)).toBeLessThan(1e-3);
  });
});
