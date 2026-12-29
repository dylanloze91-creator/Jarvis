/** Prend les trois images de la carte 13a. Il faut Playwright (et Chromium) sur la machine. */
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { servir } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SORTIE = fileURLToPath(new URL('../../../docs/specs/bureau/', import.meta.url));
const demandees = process.argv.slice(2);
const VUES = demandees.length ? demandees : ['ensemble', 'jarvis', 'equipe'];

await mkdir(SORTIE, { recursive: true });
const serveur = await servir();
const navigateur = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const erreurs = [];
for (const vue of VUES) {
  const page = await navigateur.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await page.goto(`http://127.0.0.1:${serveur.address().port}/?photo&vue=${vue}`);
  await page.waitForFunction(() => window.prete === true, null, { timeout: 420_000 });
  await page.screenshot({ path: `${SORTIE}${vue}.png`, timeout: 420_000 });
  console.log(`${vue}.png`);
  await page.close();
}
await navigateur.close();
serveur.close();
if (erreurs.length) {
  console.error(erreurs.join('\n'));
  process.exitCode = 1;
}
