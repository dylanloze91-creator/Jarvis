import { describe, expect, it } from 'vitest';
import { facesASupport } from './supports.js';

/** Le fond de la pièce, posé sur le plateau : ses coins donnent le point le plus bas (z = 0). */
const FOND: number[] = [0, 0, 0, 10, 10, 0, 10, 0, 0];

/** Mur droit : la normale est horizontale, la face fait 0° depuis la verticale. */
const MUR: number[] = [0, 0, 0, 10, 0, 0, 0, 0, 10];

/** Le même mur à 45° pile, en nombres entiers pour que l’angle tombe juste. */
const QUARANTE_CINQ: number[] = [0, 0, 0, 10, 0, 0, 0, -10, 10];

/** Face couchée à `degres` de la verticale, normale vers le bas ; elle part du plateau (z = 0). */
function incline(degres: number): number[] {
  const a = (degres * Math.PI) / 180;
  return [0, 0, 0, 10, 0, 0, 0, -10 * Math.sin(a), 10 * Math.cos(a)];
}

/** Plafond horizontal regardant vers le bas, `mm` au-dessus du point le plus bas de la pièce. */
function plafond(mm: number): number[] {
  return [0, 0, mm, 10, 10, mm, 10, 0, mm];
}

/** Pièce des essais : le fond posé sur le plateau, puis les faces à regarder. */
function pieceAvec(...faces: number[][]): Float32Array {
  return new Float32Array([...FOND, ...faces.flat()]);
}

describe('Holo desk — quelles faces auront besoin d’un support', () => {
  it('« une face a besoin d’un support si elle regarde vers le bas et qu’elle est plus couchée que angleMax »', () => {
    // Le même appel, depuis deux départs : la face couchée vers le bas en aura besoin, le mur droit non.
    // Le fond pose la pièce sur le plateau ; sans lui, le plafond serait lui-même le point le plus bas
    // et donc entièrement posé sur le plateau, dispensé de support.
    expect(facesASupport(pieceAvec(plafond(10)), { angleMax: 45 })).toEqual([false, true]);
    expect(facesASupport(pieceAvec(MUR), { angleMax: 45 })).toEqual([false, false]);
  });

  it('« angleMax vaut 45 si je ne le donne pas ; pile à cet angle, pas besoin de support »', () => {
    // Le même appel sans option, depuis deux départs : 45° pile, aucun support ; 60°, il en faut un.
    expect(facesASupport(new Float32Array(QUARANTE_CINQ))).toEqual([false]);
    expect(facesASupport(new Float32Array(incline(60)))).toEqual([true]);
  });

  it('« angleMax personnalisable »', () => {
    // 30° passe le seuil abaissé à 20, 60° ne passe pas le seuil levé à 70.
    expect(facesASupport(pieceAvec(incline(30)), { angleMax: 20 })).toEqual([false, true]);
    expect(facesASupport(pieceAvec(incline(60)), { angleMax: 70 })).toEqual([false, false]);
  });

  it('« une face entièrement posée sur le plateau n’en a pas besoin, écart de 0,2 mm accepté »', () => {
    expect(facesASupport(pieceAvec(plafond(0.2)))).toEqual([false, false]);
    expect(facesASupport(pieceAvec(plafond(0.3)))).toEqual([false, true]);
  });

  it('« un triangle écrasé, sans surface, n’en a jamais besoin »', () => {
    const ecrase = new Float32Array([0, 0, 5, 0, 0, 5, 10, 0, 5]);
    expect(facesASupport(ecrase)).toEqual([false]);
    // Le même triangle, un coin déplacé : il a maintenant une surface descendante à 90°. Le fond
    // de la pièce est là pour que ce plafond ne soit pas posé sur le plateau.
    const bouge = pieceAvec([0, 0, 5, 10, 10, 5, 10, 0, 5]);
    expect(facesASupport(bouge)).toEqual([false, true]);
  });

  it('« s’il manque des nombres pour finir un triangle, une erreur en français »', () => {
    expect(() => facesASupport(new Float32Array([0, 0, 0, 1, 1, 1, 2]))).toThrow(/Il manque des nombres pour finir un triangle/);
    expect(facesASupport(new Float32Array([...MUR]))).toEqual([false]);
  });

  it('« une pièce vide rend une liste vide »', () => {
    expect(facesASupport(new Float32Array(0))).toEqual([]);
    expect(facesASupport(new Float32Array(incline(60)))).toEqual([true]);
  });

  it('« les positions reçues ne sont jamais modifiées »', () => {
    const descendant = new Float32Array([...FOND, ...incline(60)]);
    const avant = Float32Array.from(descendant);
    facesASupport(descendant);
    expect(Float32Array.from(descendant)).toEqual(avant);

    // Un tableau figé : toute écriture dedans lèverait, donc aucune mutation n’est possible ici.
    const ascendant = Object.freeze([0, 0, 10, 10, 0, 10, 10, 10, 10]);
    const copieAvant = Float32Array.from(ascendant);
    expect(facesASupport(ascendant as unknown as Float32Array)).toEqual([false]);
    expect(Float32Array.from(ascendant)).toEqual(copieAvant);
  });
});