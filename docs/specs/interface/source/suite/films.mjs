// node suite/films.mjs style : le film d'un appel sur le téléphone, image par image, les quatre moments à la suite.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.env.NODE_PATH}/`)('playwright');
const ici = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), style = process.argv[2];
const SUITE = [['attend', 2.6], ['ecoute', 4], ['reflechit', 6.3], ['parle', 4.6]], IPS = 24;
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await nav.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 }); p.on('pageerror', (e) => console.log('ERREUR', e.message));
await p.goto(`file://${ici}/.fait/suite/photo.html`);
await p.evaluate((style) => window.ouvrir({ style, ecran: 'tel-appel', moment: 'attend', densite: 1.5 }), style); await p.evaluate(() => document.fonts.ready);
const f = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(IPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=576:1248:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(ici, `../furtif-suite/appel-${style}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
let t = 5;
for (const [m, d] of SUITE) for (let i = 0; i < Math.round(d * IPS); i++) { t += 1 / IPS; await p.evaluate(([t, dt, m]) => window.image(t, dt, m), [t, 1 / IPS, i === 0 ? m : null]); if (!f.stdin.write(await p.screenshot({ type: 'jpeg', quality: 95 }))) await once(f.stdin, 'drain'); }
f.stdin.end(); await once(f, 'close'); await nav.close(); console.log(style, 'fini');
