// node photos.mjs [style] [écran] : une photo par écran dans .fait/photos (NODE_PATH doit mener à playwright).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.env.NODE_PATH}/`)('playwright');
const ici = path.dirname(fileURLToPath(import.meta.url));
const [, , style, ecran] = process.argv; const sortie = path.join(ici, '.fait/photos'); fs.mkdirSync(sortie, { recursive: true });
const VUES = [['petit', 'attend'], ['grand', 'attend'], ['grand', 'attend', { volet: true }, 'grand-volet'], ['dev', 'attend'], ['appel', 'attend'], ['appel', 'ecoute'], ['appel', 'reflechit'], ['appel', 'parle'], ['tel', 'attend'], ['tel-appel', 'reflechit'], ['tel-appel', 'parle']];
const T = { attend: 7, ecoute: 8.17, reflechit: 9.1, parle: 8.17 };
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const s of style && style !== 'tous' ? [style] : ['furtif', 'abysse', 'encre', 'systeme', 'atelier']) {
  const p = await nav.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', (e) => console.log('ERREUR', e.message)); await p.goto(`file://${ici}/.fait/photo.html`); await p.evaluate(() => document.fonts.ready);
  for (const [e, m, o = {}, nom] of VUES.filter((v) => !ecran || v[0] === ecran || v[3] === ecran)) {
    const [l, h] = await p.evaluate((k) => window.ECRANS[k].slice(1), e); await p.setViewportSize({ width: l, height: h });
    await p.evaluate(([style, ecran, moment, o]) => window.ouvrir({ style, ecran, moment, ...o }), [s, e, m, o]); await p.evaluate(() => document.fonts.ready);
    const t = m === 'reflechit' ? 5.4 : T[m]; await p.evaluate(([m, t]) => window.poser(m, t), [m, t]); await p.waitForTimeout(500);
    const deb = await p.evaluate(() => { const f = document.querySelector('.fil'); const mau = [...document.querySelectorAll('.ecran button,.ecran p,.ecran h3,.ecran .champ,.ecran .etat')].filter((x) => { const r = x.getBoundingClientRect(); return getComputedStyle(x).visibility !== 'hidden' && r.width && (r.right > innerWidth + 1 || r.left < -1 || x.scrollWidth > x.clientWidth + 2); }).map((x) => x.className || x.textContent.slice(0, 20)); return (f && f.scrollHeight > f.clientHeight + 2 ? `fil ${f.scrollHeight}/${f.clientHeight} ` : '') + mau.join('|'); });
    const f = `${s}-${nom ?? e}${e.endsWith('appel') ? `-${m}` : ''}.png`; await p.screenshot({ path: path.join(sortie, f) }); console.log(f, deb);
  }
  await p.close();
}
await nav.close();
