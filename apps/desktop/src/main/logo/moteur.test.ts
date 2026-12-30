import { describe, expect, it } from 'vitest';
import { decodePng, encodeRgbaPng } from '../images/png';
import { redessinerLogoPng } from './moteur';

/** Un carré bleu inventé sur fond blanc, petit et aux bords mous. */
function carreFlou(channels: 3 | 4): Buffer {
  const rgba = Buffer.alloc(80 * 60 * channels, 255);
  for (let y = 0; y < 60; y += 1)
    for (let x = 0; x < 80; x += 1) {
      const dedans = Math.min(1, Math.max(0, Math.min(x - 14, 65 - x, y - 10, 49 - y) / 2 + 0.5));
      const p = (y * 80 + x) * channels;
      rgba[p] = 255 - 230 * dedans;
      rgba[p + 1] = 255 - 185 * dedans;
      rgba[p + 2] = 255 - 95 * dedans;
    }
  return encodeRgbaPng(80, 60, rgba, channels);
}

describe('redessiner un logo : un PNG entre, un PNG et un SVG sortent', () => {
  for (const channels of [3, 4] as const) {
    it(`PNG à ${channels} canaux`, () => {
      const resultat = redessinerLogoPng(carreFlou(channels), { largeurPx: 400 });
      expect(resultat.pret).toBe(true);
      if (!resultat.pret) return;
      const sortie = decodePng(resultat.png);
      expect([sortie.width, sortie.height]).toEqual([400, 300]);
      expect(resultat.svg).toContain('</svg>');
    });
  }

  it("un fichier qu'il ne sait pas lire est refusé avec une phrase, sans planter", () => {
    const resultat = redessinerLogoPng(Buffer.from('pas une image'), { largeurMm: 50 });
    expect(resultat).toMatchObject({ pret: false });
    if (!resultat.pret) expect(resultat.aDemander).toMatch(/PNG/);
  });

  it("n'ouvre pas une image géante avant de la refuser", () => {
    const geant = Buffer.from(carreFlou(4));
    geant.writeUInt32BE(100_000, 16);
    expect(redessinerLogoPng(geant, { largeurMm: 50 })).toMatchObject({ pret: false });
  });
});
