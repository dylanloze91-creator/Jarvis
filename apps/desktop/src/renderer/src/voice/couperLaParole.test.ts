import { describe, expect, it } from 'vitest';
import { CouperLaParole } from './couperLaParole';

const RATE = 16_000;
/** Une voix : des syllabes d'un cinquième de seconde, et son volume qui change avec le temps. */
const voix = (secondes: number, fort: (t: number) => number): Float32Array =>
  new Float32Array(Math.round(secondes * RATE)).map((_, i) => (i % 3840 < 2880 ? fort(i / RATE) * Math.sin(i / 5) : 0));
/** « 12 × 14 = 168 » : doux au début, puis deux à trois fois plus fort. */
const monte = (haut: number, bas = 0.4) => (t: number) => haut * (t < 0.45 ? bas : t < 0.85 ? bas + ((1 - bas) * (t - 0.45)) / 0.4 : 1);
const avec = (son: Float32Array, a: number, ajout: Float32Array): Float32Array => {
  const tout = son.slice();
  ajout.forEach((x, i) => (tout[Math.round(a * RATE) + i]! += x));
  return tout;
};
const coupe = (lui: CouperLaParole, son: Float32Array, trame = 1024): boolean => {
  for (let i = 0; i < son.length; i += trame) if (lui.entendre(son.slice(i, i + trame), RATE)) return true;
  return false;
};
const stop = (fort: number) => new Float32Array(Math.round(0.14 * RATE)).map((_, i) => fort * Math.sin(i * 1.3));

describe('il parle sur des haut-parleurs, le micro reste ouvert (18b)', () => {
  // Renvoi du 2 janvier : sa propre voix, plus forte qu'au début de la phrase, passait pour quelqu'un.
  it.each([0.02, 0.05, 0.15, 0.3])('une réponse courte qui commence doucement ne le coupe pas (volume %f)', (haut) => {
    for (const trame of [512, 700, 1024, 1360]) expect(coupe(new CouperLaParole(), voix(2.2, monte(haut)), trame)).toBe(false);
  });

  /** Elle vient de lui parler, à ce volume. */
  const apresElle = (fort: number): CouperLaParole => {
    const lui = new CouperLaParole();
    lui.ouvrir();
    lui.suivre(voix(1, () => fort), RATE);
    lui.cetaitElle();
    return lui;
  };

  it('dix fois plus bas qu’elle, il ne se coupe jamais, même s’il commence presque muet', () => {
    for (const bas of [0.4, 0.15, 0.05]) expect(coupe(apresElle(0.15), voix(3, monte(0.015, bas)))).toBe(false);
  });

  it('elle parle dès le début de sa réponse : elle le coupe, comme d’habitude', () => {
    for (const debut of [0.5, 1]) expect(coupe(apresElle(0.1), avec(voix(4, () => 0.03), debut, voix(3, () => 0.1)))).toBe(true);
    expect(coupe(apresElle(0.1), avec(voix(3, () => 0.03), 1, stop(0.1)))).toBe(true);
  });

  // Trouvé en relisant : un mot dit au début d'une réponse le rendait sourd aux « stop » suivants.
  it.each([0.001, 0.03])('un mot dit au début d’une réponse ne le rend pas sourd ensuite (il s’entend à %f)', (sonVolume) => {
    const lui = apresElle(0.1);
    coupe(lui, avec(voix(1.5, () => sonVolume), 0.3, voix(0.3, () => 0.1)).slice(0, RATE * 0.85));
    lui.oublier();
    for (let fois = 0; fois < 4; fois += 1) {
      expect(coupe(lui, avec(voix(4, () => sonVolume), 2.5, stop(0.1)))).toBe(true);
      lui.ouvrir();
    }
  });

  it('coupé, il se tait : une voix qui continue est celle de quelqu’un, un écho qui s’éteint est le sien', () => {
    const lui = apresElle(0.1);
    coupe(lui, voix(1.5, () => 0.03));
    lui.ouvrir();
    lui.suivre(voix(0.8, (t) => (t < 0.2 ? 0.03 * (1 - 5 * t) : 0)), RATE);
    expect([lui.continue, lui.commeElle]).toEqual([false, false]);
    lui.ouvrir();
    lui.suivre(voix(0.8, () => 0.1), RATE);
    expect(lui.continue).toBe(true);
  });

  it('« stop » l’arrête : au casque dès la première seconde, sur haut-parleurs ensuite, après des touches de clavier aussi', () => {
    expect(coupe(new CouperLaParole(), avec(voix(2, () => 0.001), 1, stop(0.08)))).toBe(true);
    expect(coupe(new CouperLaParole(), avec(voix(4, () => 0.03), 2.8, stop(0.12)))).toBe(true);
    let tape = voix(4, () => 0.03);
    for (let t = 0.3; t < 2.6; t += 0.14) tape = avec(tape, t, new Float32Array(300).fill(0.3));
    expect(coupe(new CouperLaParole(), tape)).toBe(false);
    expect(coupe(new CouperLaParole(), avec(tape, 2.9, stop(0.15)))).toBe(true);
  });
});
