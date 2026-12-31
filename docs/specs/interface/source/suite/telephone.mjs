// node suite/telephone.mjs : la Nuée sur le téléphone, en haute définition, et une planche des six écrans.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.env.NODE_PATH}/`)('playwright');
const ici = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sortie = path.join(ici, '../furtif-suite/nuee-bleue/telephone'); fs.mkdirSync(sortie, { recursive: true });
const VUES = [['discussion', 'La discussion', 'tel', 'attend', {}, [7, 24]], ['outil-ouvert', 'Un outil ouvert', 'tel', 'attend', { volet: true }, [7, 24]], ['appel-attend', 'Il attend', 'tel-appel', 'attend', {}, [7, 24]], ['appel-ecoute', 'Il écoute', 'tel-appel', 'ecoute', {}, [8.17, 14]], ['appel-reflechit', 'Il réfléchit', 'tel-appel', 'reflechit', {}, [5.7, 74]], ['appel-parle', 'Il parle', 'tel-appel', 'parle', {}, [8.17, 50]]];
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await nav.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }); p.on('pageerror', (e) => console.log('ERREUR', e.message));
await p.goto(`file://${ici}/.fait/suite/photo.html`);
for (const [f, , ecran, moment, o, t] of VUES) {
  await p.evaluate((x) => window.ouvrir(x), { style: 'nuee', ecran, moment, densite: 3, ...o }); await p.evaluate(() => document.fonts.ready);
  await p.evaluate(([m, t]) => window.poser(m, ...t), [moment, t]); await p.waitForTimeout(700); await p.screenshot({ path: path.join(sortie, `${f}.jpg`), type: 'jpeg', quality: 90, timeout: 240000 });
}
const css = fs.readFileSync(path.join(ici, '.fait/suite/photo.html'), 'utf8').match(/@font-face[\s\S]*?(?=\n\*\{)/)[0];
const q = await nav.newPage({ viewport: { width: 1200, height: 900 } }); const h = path.join(ici, '.fait/suite/telephone.html');
fs.writeFileSync(h, `<!doctype html><meta charset="utf-8"><style>${css} *{box-sizing:border-box;margin:0}body{background:#04070b;color:#eaf2f5;font:34px/1.3 "Hanken Grotesk Variable";padding:56px 44px}h1{font:600 84px/1 "Chakra Petch";color:#6db4ff;margin-bottom:44px}.d{display:grid;grid-template-columns:1fr 1fr;gap:44px 36px}img{width:100%;display:block;border-radius:44px;border:2px solid #24364d}figcaption{margin-top:14px;text-align:center}</style><h1>Sur le téléphone</h1><div class="d">${VUES.map(([f, n]) => `<figure><img src="file://${sortie}/${f}.jpg"><figcaption>${n}</figcaption></figure>`).join('')}</div>`);
await q.goto(`file://${h}`); await q.evaluate(() => document.fonts.ready); await q.waitForTimeout(500); await q.screenshot({ path: path.join(sortie, '../sur-le-telephone.jpg'), type: 'jpeg', quality: 88, fullPage: true });
await nav.close();
