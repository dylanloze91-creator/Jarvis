/**
 * Les images avant / après des dix logos inventés, dans `docs/specs/logo/`.
 * Seulement avec `JARVIS_LOGO_IMAGES=1`. Avant : l'image abîmée, agrandie telle
 * quelle. Après : ce que le moteur rend (ou un cadre barré quand il refuse).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { redessinerLogo, type ImageLogo } from '@jarvis/core';
import { BONS_LOGOS, envoye, mauvaisLogos } from '../../../../../packages/core/src/logo/logos.testkit';
import { encodeRgbaPng } from '../images/png';

const DOSSIER = join(__dirname, '../../../../../docs/specs/logo');
const L = 480;

function planche(avant: ImageLogo, apres: ImageLogo | null): Buffer {
  const h = Math.round((L * avant.height) / avant.width);
  const w = L * 2 + 30;
  const out = Buffer.alloc(w * (h + 20) * 3, 128);
  const poser = (image: ImageLogo, x0: number): void => {
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < L; x += 1) {
        const sx = Math.min(image.width - 1, Math.floor((x * image.width) / L));
        const sy = Math.min(image.height - 1, Math.floor((y * image.height) / h));
        const s = (sy * image.width + sx) * 4;
        const a = image.data[s + 3]! / 255;
        // Damier sous le transparent.
        const fond = ((x >> 4) + (y >> 4)) % 2 ? 190 : 230;
        const d = ((y + 10) * w + x0 + x) * 3;
        for (let c = 0; c < 3; c += 1) out[d + c] = Math.round(image.data[s + c]! * a + fond * (1 - a));
      }
  };
  poser(avant, 10);
  if (apres) poser(apres, L + 20);
  else
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < L; x += 1)
        if (Math.abs(x / L - y / h) < 0.01 || Math.abs(1 - x / L - y / h) < 0.01) out.set([180, 0, 0], ((y + 10) * w + L + 20 + x) * 3);
  return encodeRgbaPng(w, h + 20, out, 3);
}

describe.skipIf(!process.env.JARVIS_LOGO_IMAGES)('images des dix logos inventés', () => {
  it('écrit les planches et le relevé', () => {
    mkdirSync(DOSSIER, { recursive: true });
    const tous = [
      ...BONS_LOGOS.map((logo) => ({ nom: logo.nom, image: envoye(logo) })),
      ...mauvaisLogos().map(({ nom, image }) => ({ nom, image })),
    ];
    const lignes = tous.map(({ nom, image }, i) => {
      const resultat = redessinerLogo(image, { largeurMm: 80 });
      writeFileSync(join(DOSSIER, `${String(i + 1).padStart(2, '0')}-${nom}.png`), planche(image, resultat.pret ? resultat.image : null));
      return `${nom} : ${resultat.pret ? `prêt, ${resultat.couleurs.join(' ')}` : `refusé — ${resultat.raison} ${resultat.aDemander}`}`;
    });
    console.log(lignes.join('\n'));
    expect(lignes).toHaveLength(10);
  }, 300_000);
});
