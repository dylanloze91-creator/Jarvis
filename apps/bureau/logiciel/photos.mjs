/**
 * Les images de docs/specs/bureau : `vivant` et `fiche` montrent l'état réel lu sur GitHub à cet instant ;
 * `ensemble`, `jarvis` et `equipe` refont les cadrages de la carte 13a. Il faut Playwright (et Chromium).
 */
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { servir } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SORTIE = process.env.SORTIE ?? fileURLToPath(new URL('../../../docs/specs/bureau/', import.meta.url));
const demandees = process.argv.slice(2);
const ENSEMBLE = { reunion: '&reunion=table', marche: '&reunion=marche', table: '&reunion=table', 'table-marche': '&reunion=marche', 'table-topo': '&reunion=table&topo', 'ensemble-topo': '&reunion=marche&topo&t=7' };
const VUES = demandees.length ? demandees : ['vivant', 'fiche', 'reunion'];

await mkdir(SORTIE, { recursive: true });
const serveur = await servir();
const navigateur = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const erreurs = [];
for (const vue of VUES) {
  const page = await navigateur.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && erreurs.push(m.text()));
  await page.goto(`http://127.0.0.1:${serveur.address().port}/?photo&vue=${vue.replace(/^(reunion|marche)$|-(marche|topo)$/, '')}${ENSEMBLE[vue] ?? ''}`);
  await page.waitForFunction(() => window.prete === true, null, { timeout: 420_000 });
  if (vue === 'fiche') await page.evaluate(() => document.querySelector('.nom.attend, .nom').click());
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
