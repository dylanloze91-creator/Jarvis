/**
 * La vie du bureau dans un vrai navigateur, sur un faux GitHub : une carte est renvoyée pendant qu'on regarde, ils se
 * lèvent, se réunissent, rentrent ; une demande sonne une seule fois.   node tests/vie.essai.mjs   (il faut Playwright)
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../serveur.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const livres = JSON.parse(readFileSync(new URL('../reglages.json', import.meta.url)));
const ecrire = (t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: livres.fuseau, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}, ${p.hour} h ${p.minute}`;
};
const MIN = 60_000;
const debut = Date.now();
let sha = 'a'.repeat(40);
let demande = 'rien.';
const journal = [`- ${ecrire(debut - 30 * MIN)} (senior) : à vérifier. La fenêtre s’ouvre.`];
const carte = () => `---\nstatut: a-verifier\npour: senior\n---\n\n# 10 — Une tâche d’essai\n\n## Journal\n${journal.join('\n')}\n`;
const rapport = () => `# R\n\n## Testeur\n\nÉcrit le ${ecrire(debut - 10 * MIN)}.\n\n- **À demander à Zoé** : ${demande}\n`;

const serveur = await servir();
const navigateur = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await navigateur.newPage({ viewport: { width: 640, height: 400 } });
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
await page.addInitScript(() => {
  window.notes = 0;
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) { window.notes++; return start.apply(this, a); };
});
await page.route('**/reglages.json', (r) => r.fulfill({ json: { ...livres, heuresDuTopo: [], nuit: null } }));
await page.route(/api\.github\.com|raw\.githubusercontent\.com/, (r) => {
  const url = r.request().url();
  const repondre = (x) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: typeof x === 'string' ? x : JSON.stringify(x) });
  if (url.includes('/activity')) return repondre([{ ref: `refs/heads/${livres.depot.branche}`, after: sha, timestamp: new Date().toISOString(), activity_type: 'push' }]);
  if (url.includes('/git/ref/')) return repondre({ object: { sha: sha } });
  if (url.includes('/commits')) return repondre([]);
  if (url.includes('/git/trees')) return repondre({ tree: [['RAPPORT.md'], ['taches/10-essai.md']].map(([path]) => ({ path, sha: `${path}${sha}`, type: 'blob', size: 10 })) });
  return repondre(url.endsWith('RAPPORT.md') ? rapport() : carte());
});
const etape = async (nom, f, ms = 240_000) => {
  await page.waitForFunction(f, null, { timeout: ms, polling: 250 });
  console.log(`${Math.round((Date.now() - debut) / 1000)} s : ${nom}`);
};
await page.goto(`http://127.0.0.1:${serveur.address().port}/`);
await etape('ouvert, cartes lues', () => window.images > 2 && /lues à/.test(document.getElementById('source').textContent));
assert.equal(await page.isVisible('#reunion'), false, 'rien ne se rejoue à l’ouverture');
assert.equal(await page.evaluate(() => window.notes), 0);

journal.push(`- ${ecrire(Date.now())} (testeur) : à corriger. La fenêtre se ferme toute seule au bout d’une minute.`);
demande = 'Aucune urgence, mais il me faut ton oui pour la clé.';
sha = 'b'.repeat(40);
await page.waitForTimeout(21_000);
await page.evaluate(() => document.getElementById('actualiser').click());
await etape('la réunion est annoncée', () => !document.getElementById('reunion').hidden);
const annonce = await page.textContent('#reunion');
assert.match(annonce, /Testeur.*renvoie la 10 à Senior/);
assert.match(await page.textContent('#liste-echanges'), /Testeur.*renvoie la 10.*se ferme toute seule/, 'la raison est dans leurs échanges');
assert.equal(await page.locator('.nom.ailleurs').count(), 2);
await etape('la note a sonné', () => window.notes === 4, 20_000);
const places = () => page.evaluate(() => [...document.querySelectorAll('.nom')].map((e) => e.style.left + e.style.top).join());
const avant = await places();
await page.waitForTimeout(4000);
assert.notEqual(await places(), avant, 'les noms suivent ceux qui marchent');
await etape('chacun est rentré à son bureau', () => document.getElementById('reunion').hidden && !document.querySelector('.nom.ailleurs'), 420_000);

sha = 'c'.repeat(40);
await page.evaluate(() => document.getElementById('actualiser').click());
await page.waitForTimeout(5000);
assert.equal(await page.isVisible('#reunion'), false, 'une réunion ne se rejoue pas');
await page.reload();
await etape('rouvert', () => window.images > 2 && /lues à/.test(document.getElementById('source').textContent));
await page.waitForTimeout(2000);
assert.equal(await page.evaluate(() => window.notes), 0, 'la même demande ne sonne pas deux fois');
await navigateur.close();
serveur.close();
assert.deepEqual(erreurs, []);
console.log('Bon.');
