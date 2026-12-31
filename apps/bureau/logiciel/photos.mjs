/**
 * Les images de docs/specs/bureau : `vivant` et `fiche` montrent l'état réel lu sur GitHub à cet instant ;
 * `topo` est un exemple ; `chef` montre une situation inventée (le senior arrêté), lue sur un faux dépôt ; la clé de quelqu'un (`jarvis`, `bureau`…) : lui, de près. Il faut Playwright (et Chromium).
 */
import { createRequire } from 'node:module';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { servir } from './serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SORTIE = process.env.SORTIE ?? fileURLToPath(new URL('../../../docs/specs/bureau/', import.meta.url));
const demandees = process.argv.slice(2);
const ENSEMBLE = { topo: '&reunion=table&topo', reunion: '&reunion=table', marche: '&reunion=marche', table: '&reunion=table', 'table-marche': '&reunion=marche', 'table-topo': '&reunion=table&topo', 'ensemble-topo': '&reunion=marche&topo&t=7' };
const VUES = demandees.length ? demandees : ['vivant', 'fiche', 'reunion', 'topo', 'correcteur', 'bureau'];

await mkdir(SORTIE, { recursive: true });
const serveur = await servir();
const navigateur = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const erreurs = [];
/** Une des situations d'essai de la carte 11d, servie à la place de GitHub, comme si on était à cette heure-là. */
async function fauxDepot(page, rang) {
  const s = JSON.parse(await readFile(new URL('../../../packages/core/src/equipe/situations.json', import.meta.url), 'utf8'))[rang];
  const t = (dit) => { const [j, m, h, n] = dit.match(/\d+/g).map(Number); return new Date(Date.UTC(2026, m - 1, j, h - 1, n)); };
  await page.clock.install({ time: t(s.maintenant) });
  const sha = 'a'.repeat(40);
  const commit = { sha, parents: [], commit: { message: 'un envoi', committer: { date: t(s.envois[0][1]).toISOString() } } };
  const fichiers = { 'RAPPORT.md': s.rapport, ...Object.fromEntries(Object.entries(s.cartes).map(([f, x]) => [`taches/${f}`, x])) };
  const json = (route, x) => route.fulfill({ json: x, headers: { 'access-control-allow-origin': '*' } });
  await page.route('https://api.github.com/**', (route) => {
    const u = route.request().url();
    if (u.includes('/activity')) return json(route, s.envois.map(([b, d]) => ({ activity_type: 'push', ref: `refs/heads/${b}`, after: sha, timestamp: t(d).toISOString() })));
    if (u.includes('/git/trees/')) return json(route, { tree: Object.keys(fichiers).map((path, i) => ({ path, type: 'blob', size: 10, sha: String(i) })) });
    if (u.includes('/commits')) return json(route, [commit]);
    return json(route, { object: { sha } });
  });
  await page.route('https://raw.githubusercontent.com/**', (route) => route.fulfill({ body: fichiers[route.request().url().split(`${sha}/equipe/`)[1]] ?? '', headers: { 'access-control-allow-origin': '*' } }));
}
for (const vue of VUES) {
  const page = await navigateur.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && erreurs.push(m.text()));
  if (vue.startsWith('chef')) await fauxDepot(page, vue === 'chef-rien' ? 2 : 0);
  await page.goto(`http://127.0.0.1:${serveur.address().port}/?photo&vue=${vue.replace(/^(reunion|marche|topo)$|^chef(-rien|-fiche)?$|-(marche|topo)$/, '')}${ENSEMBLE[vue] ?? ''}`);
  await page.waitForFunction(() => window.prete === true, null, { timeout: 420_000 });
  if (vue === 'fiche') await page.evaluate(() => document.querySelector('.nom[data-etat=attend], .nom').click());
  if (vue === 'chef-fiche') await page.evaluate(() => document.querySelector('.nom.chef').click());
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
