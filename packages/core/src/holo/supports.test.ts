import { describe, expect, it } from 'vitest';
import { facesASupport } from './supports.js';

/**
 * Triangle penché de `theta` degrés depuis la verticale, orienté vers le bas, entièrement au-dessus
 * du plateau : deux coins à z = 10, un troisième qui monte en z. θ = 0 est un mur droit, 90 un
 * plafond bien plat. Les coins sont dans le sens inverse des aiguilles d'une montre vus de dehors.
 */
function facePenchee(theta: number): Float32Array {
  const hauteur = 10 * Math.tan(((90 - theta) * Math.PI) / 180);
  return new Float32Array([0, 0, 10, 10, 10, 10 + hauteur, 10, 0, 10]);
}

describe('Holo desk — quelles faces auront besoin d’un support', () => {
  it('« une face a besoin d’un support si elle regarde vers le bas et qu’elle est plus couchée que angleMax »', () => {
    // Triangle posé à z = 0 qui tient le plateau, puis un plafond horizontal orienté vers le bas, au-dessus du plateau.
    const plafondVersLeBas = new Float32Array([
      0, 0, 0, 10, 0, 0, 10, 10, 0, // face posée sur le plateau → pas de support
      0, 0, 10, 10, 10, 10, 10, 0, 10, // plafond horizontal orienté vers le bas → support
    ]);
    expect(facesASupport(plafondVersLeBas)).toEqual([false, true]);
    // Les mêmes triangles, mais le plafond orienté vers le haut : pas de support.
    const plafondVersLeHaut = new Float32Array([
      0, 0, 0, 10, 0, 0, 10, 10, 0,
      0, 0, 10, 10, 0, 10, 10, 10, 10,
    ]);
    expect(facesASupport(plafondVersLeHaut)).toEqual([false, false]);
  });

  it('« angleMax vaut 45 si je ne le donne pas »', () => {
    // Face penchée à 60° depuis la verticale, orientée vers le bas, sans options : plus couchée que 45° → support.
    expect(facesASupport(facePenchee(60))).toEqual([true]);
    // Face penchée à 30° depuis la verticale, orientée vers le bas, sans options : pas de support.
    expect(facesASupport(facePenchee(30))).toEqual([false]);
  });

  it('« mur vertical (nz ≈ 0) : jamais de support »', () => {
    // Mur droit : normale à composante z nulle, la face ne regarde pas vers le bas → pas de support.
    const mur = new Float32Array([0, 0, 0, 0, 0, 10, 10, 0, 10]);
    expect(facesASupport(mur)).toEqual([false]);
    // Autre mur, dans le plan x = 0 : normale [100, 0, 0], nz encore nul → pas de support.
    const murDeux = new Float32Array([0, 0, 0, 0, 10, 0, 0, 0, 10]);
    expect(facesASupport(murDeux)).toEqual([false]);
  });

  it('« pile à cet angle, pas besoin de support »', () => {
    // Face penchée exactement à 45°, orientée vers le bas : pile à l’angle → pas de support.
    expect(facesASupport(facePenchee(45))).toEqual([false]);
    // Face penchée à 46°, orientée vers le bas : juste au-delà → support.
    expect(facesASupport(facePenchee(46))).toEqual([true]);
  });

  it('« une face entièrement posée sur le plateau n’en a pas besoin »', () => {
    // Triangle penché à 63° qui ne touche le plateau que par un seul bord, plus un triangle plat posé sur le plateau.
    const piece = new Float32Array([
      0, 0, 0, 5, 10, 5, 10, 0, 0, // penché (> 45°), un seul bord sur le plateau → support
      0, 0, 0, 10, 0, 0, 10, 10, 0, // plat, entièrement posé sur le plateau → pas de support
    ]);
    expect(facesASupport(piece)).toEqual([true, false]);
    // Triangle penché (89°) dont les trois coins sont à z ≤ minZ + 0,2 : entièrement sur le plateau.
    const surLePlateau = new Float32Array([0, 0, 0, 5, 10, 0.2, 10, 0, 0]);
    expect(facesASupport(surLePlateau)).toEqual([false]);
  });

  it('« un triangle écrasé, sans surface, n’en a jamais besoin »', () => {
    // Triangle dégénéré (aire nulle, coins alignés) orienté vers le bas : jamais de support.
    const ecrase = new Float32Array([0, 0, 5, 5, 0, 5, 10, 0, 5]);
    expect(facesASupport(ecrase)).toEqual([false]);
    // Triangle de surface non nulle, orienté vers le bas à 90°, au-dessus du plateau : support.
    const piece = new Float32Array([
      0, 0, 0, 10, 0, 0, 10, 10, 0, // face posée sur le plateau → pas de support
      0, 0, 10, 10, 10, 10, 10, 0, 10, // plafond à 90°, orienté vers le bas → support
    ]);
    expect(facesASupport(piece)).toEqual([false, true]);
  });

  it('« s’il manque des nombres pour finir un triangle, une erreur en français »', () => {
    // Dix nombres : pas un multiple de neuf → erreur en français.
    expect(() => facesASupport(new Float32Array(10))).toThrow(/multiple de 9/);
    // Neuf nombres : un booléen rendu, sans erreur.
    expect(facesASupport(new Float32Array([0, 0, 0, 0, 0, 10, 10, 0, 10]))).toHaveLength(1);
  });

  it('« une pièce vide rend une liste vide »', () => {
    expect(facesASupport(new Float32Array(0))).toEqual([]);
    expect(facesASupport(new Float32Array([0, 0, 0, 0, 0, 10, 10, 0, 10]))).toHaveLength(1);
  });

  it('« les positions reçues ne sont jamais modifiées »', () => {
    // Face penchée à 60° depuis la verticale, orientée vers le bas.
    const positions = facePenchee(60);
    const copie = Float32Array.from(positions);
    expect(facesASupport(positions)).toEqual([true]);
    expect(Array.from(positions)).toEqual(Array.from(copie));
    // Avec angleMax à 80 : 60° ne dépasse plus 80 → pas de support, et toujours pas de mutation.
    expect(facesASupport(positions, { angleMax: 80 })).toEqual([false]);
    expect(Array.from(positions)).toEqual(Array.from(copie));
  });
});