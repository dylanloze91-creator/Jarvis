import { describe, expect, it } from 'vitest';
import { tournerPixels } from './tourner.js';

const image = (...pixels: number[]): Uint8Array => new Uint8Array(new Uint32Array(pixels).buffer);
const lus = (tournee: Buffer): number[] => [...new Uint32Array(new Uint8Array(tournee).buffer)];

describe('tourner une photo', () => {
  // 1 2 3
  // 4 5 6
  const depart = image(1, 2, 3, 4, 5, 6);
  it('un quart de tour à droite, puis à gauche', () => {
    expect(lus(tournerPixels(depart, 3, 2, 1))).toEqual([4, 1, 5, 2, 6, 3]);
    expect(lus(tournerPixels(depart, 3, 2, 3))).toEqual([3, 6, 2, 5, 1, 4]);
    expect(lus(tournerPixels(tournerPixels(depart, 3, 2, 1), 2, 3, 3))).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
