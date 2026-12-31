// node suite/photos.mjs [style] [écran] : une photo par écran dans .fait/suite (NODE_PATH doit mener à playwright).
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.env.NODE_PATH}/`)('playwright');
const sortie = path.join(path.dirname(fileURLToPath(import.meta.url)), '../.fait/suite'); const [, , style, ecran] = process.argv;
const VUES = [['grand', 'attend'], ['grand', 'attend', { volet: true }, 'grand-volet'], ['petit', 'attend'], ['dev', 'attend'], ['appel', 'attend'], ['appel', 'ecoute'], ['appel', 'reflechit'], ['appel', 'parle'], ['tel', 'attend'], ['tel-appel', 'reflechit'], ['tel-appel', 'parle']];
// [seconde, images d'avant] : l'essaim a besoin de temps pour prendre sa forme.
const T = { attend: [7, 24], ecoute: [8.17, 14], reflechit: [5.7, 74], parle: [8.17, 50] };
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const s of style && style !== 'tous' ? [style] : ['nuee', 'projection', 'iris', 'essaim']) {
  const p = await nav.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', (e) => console.log('ERREUR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); }); await p.goto(`file://${sortie}/photo.html`); await p.evaluate(() => document.fonts.ready);
  for (const [e, m, o = {}, nom] of VUES.filter((v) => !ecran || v[0] === ecran || `${v[0]}-${v[1]}` === ecran || v[3] === ecran)) {
    const [l, h] = await p.evaluate((k) => window.ECRANS[k].slice(1), e); await p.setViewportSize({ width: l, height: h });
    await p.evaluate(([style, ecran, moment, o]) => window.ouvrir({ style, ecran, moment, ...o }), [s, e, m, o]); await p.evaluate(() => document.fonts.ready);
    await p.evaluate(([m, t]) => window.poser(m, ...t), [m, T[m]]); await p.waitForTimeout(600);
    const deb = await p.evaluate(() => { const f = document.querySelector('.fil'); return (f && f.scrollHeight > f.clientHeight + 2 ? `fil ${f.scrollHeight}/${f.clientHeight} ` : '') + [...document.querySelectorAll('.ecran button,.ecran p,.ecran h3,.ecran .champ')].filter((x) => { const r = x.getBoundingClientRect(); return getComputedStyle(x).visibility !== 'hidden' && r.width && (r.right > innerWidth + 1 || r.left < -1 || x.scrollWidth > x.clientWidth + 2); }).map((x) => x.className || x.textContent.slice(0, 20)).join('|'); });
    const f = `${s}-${nom ?? e}${e.endsWith('appel') ? `-${m}` : ''}.png`; await p.screenshot({ path: path.join(sortie, f) }); console.log(f, deb);
  }
  await p.close();
}
await nav.close();
