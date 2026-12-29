/**
 * Ouvre le vrai logiciel, le regarde vivre, le ferme, et vérifie que plus rien ne tourne.
 *   node tests/fenetre.essai.mjs [chemin du programme construit] [image.png]
 * ESSAI_RELAIS=1 : les lectures de GitHub passent par Node (quand l'adresse du PC a épuisé ses 60 lectures).
 * Il faut Playwright. Sous Linux sans écran : xvfb-run -a.
 */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const [, , programme, image] = process.argv;
const dossier = fileURLToPath(new URL('..', import.meta.url));
const donnees = await mkdtemp(join(tmpdir(), 'bureau-'));
const jeu = join(donnees, 'jeu.json');
await writeFile(join(donnees, 'reglages.json'), JSON.stringify({ titre: 'Bureau d’essai', fichierJeu: '%ESSAI_JEU%', depot: { dossier: 'equipe' } }));

const options = ['--no-sandbox', `--user-data-dir=${donnees}`, ...(process.env.ESSAI_LOGICIEL ?? '').split(' ').filter(Boolean)];
const appli = await _electron.launch({
  executablePath: programme || require('electron'),
  args: programme ? options : [dossier, ...options],
  env: { ...process.env, ESSAI_JEU: jeu },
  timeout: 120_000,
});
const erreurs = [];
if (process.env.ESSAI_RELAIS)
  await appli.context().route(/^https:\/\/(api\.github|raw\.githubusercontent)\.com\//, async (route) => {
    const r = await fetch(route.request().url());
    await route.fulfill({ status: r.status, headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(await r.arrayBuffer()) });
  });
const page = await appli.firstWindow({ timeout: 120_000 });
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && erreurs.push(m.text()));
await page.waitForFunction(() => window.images > 2, null, { timeout: 300_000 });
assert.equal(await page.title(), 'Bureau d’essai', 'les réglages de l’utilisateur passent devant');
await page.waitForFunction(() => /lues à|GitHub/.test(document.getElementById('source').textContent), null, { timeout: 90_000 });
if (process.env.ESSAI_RELAIS) await page.reload();
await page.waitForFunction(() => window.images > 2 && !/Première|Ouverture/.test(document.getElementById('source').textContent), null, { timeout: 200_000 });
console.log('État :', await page.textContent('#source'));
console.log('Lu :', await page.evaluate(() => { const m = JSON.parse(Object.entries(localStorage).find(([c]) => c.startsWith('bureau:') && c.includes('/') && !c.endsWith(':sonne') && !c.endsWith(':entendu'))?.[1] ?? '{}'); return `${Object.keys(m.fichiers ?? {}).length} fichiers, ${m.envois?.length} branches`; }));
assert.equal(await appli.evaluate(({ app }) => app.getName()), 'Le Bureau', 'le dossier des réglages porte ce nom');
assert.equal(await page.evaluate(() => typeof require + typeof process), 'undefinedundefined');
for (const chemin of ['/package.json', '/../../../etc/hostname', '/%2e%2e/%2e%2e/a.json'])
  console.log(chemin, await page.evaluate((c) => fetch(c).then((r) => r.status), chemin));

// Un jeu : le dessin s'arrête, puis reprend.
await writeFile(jeu, JSON.stringify({ version: 1, pid: process.pid, jusqua: new Date(Date.now() + 45_000).toISOString() }));
await page.waitForFunction(() => document.getElementById('source').textContent.includes('un jeu tourne'), null, { timeout: 60_000 });
const compter = async (ms) => {
  const avant = await page.evaluate(() => window.images);
  await page.waitForTimeout(ms);
  return (await page.evaluate(() => window.images)) - avant;
};
await page.waitForTimeout(1500);
assert.equal(await compter(4000), 0, 'plus aucune image pendant un jeu');
await page.waitForFunction(() => !document.getElementById('source').textContent.includes('un jeu tourne'), null, { timeout: 90_000 });
assert.ok((await compter(6000)) > 0, 'le dessin reprend après le jeu');
if (image) await page.screenshot({ path: image, timeout: 120_000 });

const pid = appli.process().pid;
const fini = new Promise((r) => appli.process().once('exit', r));
await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
await Promise.race([fini, new Promise((_, non) => setTimeout(() => non(new Error('le programme tourne encore')), 20_000))]);
assert.throws(() => process.kill(pid, 0), 'le programme est bien arrêté');
assert.deepEqual(erreurs, []);
console.log('Bon : ouvert, lu, en pause pendant un jeu, fermé sans rien laisser.');
process.exit(0);
