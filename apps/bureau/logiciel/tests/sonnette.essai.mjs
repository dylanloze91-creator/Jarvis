/**
 * La sonnette dans le vrai logiciel, avec un faux GitHub et un faux Anthropic : brancher, une carte rendue réveille une
 * fois, un raté se dit, et le jeton ne se trouve nulle part.   node tests/sonnette.essai.mjs [programme]
 * Il faut Playwright. Sous Linux sans écran : xvfb-run -a. IMAGES=<dossier> : garde des images.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const programme = process.argv[2];
const livres = JSON.parse(readFileSync(new URL('../reglages.json', import.meta.url)));
const donnees = await mkdtemp(join(tmpdir(), 'bureau-'));
const JETON = 'sk-ant-oat01-ESSAI_introuvable_0123456789';
const URL_ = 'https://api.anthropic.com/v1/claude_code/routines/trig_01ESSAIESSAI/fire';
const options = ['--no-sandbox', `--user-data-dir=${donnees}`, ...(process.env.ESSAI_LOGICIEL ?? '').split(' ').filter(Boolean)];
const appli = await _electron.launch({ executablePath: programme || require('electron'), args: programme ? options : [fileURLToPath(new URL('..', import.meta.url)), ...options], timeout: 120_000 });
let journal = '';
for (const f of ['stdout', 'stderr']) appli.process()[f].on('data', (x) => (journal += x));

let statut = 'en-cours';
let sha = 'a'.repeat(40);
await appli.context().route(/^https:\/\/(api\.github|raw\.githubusercontent)\.com\//, (r) => {
  const url = r.request().url();
  const repondre = (x) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: typeof x === 'string' ? x : JSON.stringify(x) });
  if (url.includes('/activity')) return repondre([{ ref: `refs/heads/${livres.depot.branche}`, after: sha, timestamp: new Date().toISOString(), activity_type: 'push' }]);
  if (url.includes('/git/ref/')) return repondre({ object: { sha: sha } });
  if (url.includes('/commits')) return repondre([]);
  if (url.includes('/git/trees')) return repondre({ tree: ['RAPPORT.md', 'taches/10-essai.md'].map((path) => ({ path, sha: path + sha, type: 'blob', size: 10 })) });
  return repondre(url.endsWith('RAPPORT.md') ? '# R\n' : `---\nstatut: ${statut}\npour: senior\n---\n\n# 10 — Une tâche d’essai\n`);
});
await appli.evaluate(({ net }) => {
  globalThis.appels = [];
  globalThis.reponse = 200;
  const vrai = net.fetch.bind(net);
  net.fetch = async (url, o) => {
    if (!String(url).startsWith('https://api.anthropic.com/')) return vrai(url, o);
    globalThis.appels.push({ url, corps: o.body ?? null, jeton: o.headers.authorization.length });
    return new Response('{}', { status: globalThis.reponse });
  };
});
const appels = () => appli.evaluate(() => globalThis.appels);
const page = await appli.firstWindow({ timeout: 120_000 });
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (m) => { journal += m.text(); if (m.type() === 'error' && !m.text().startsWith('Failed to load')) erreurs.push(m.text()); });
await page.reload();
// Sur les images, ce que montre un PC qui sait chiffrer (Windows). L'essai, lui, tourne sans.
if (process.env.IMAGES)
  await page.evaluate(() => {
    const vrai = window.fetch;
    window.fetch = async (u, o) => {
      const r = await vrai(u, o);
      return u === './sonnettes' ? new Response((await r.text()).replaceAll('"passagere":true', '"passagere":false')) : r;
    };
  });
const cliquer = (selecteur) => page.evaluate((s) => document.querySelector(s).click(), selecteur);
const bouton = (texte) => page.evaluate((t) => [...document.querySelectorAll('.gestes button')].find((b) => b.textContent === t).click(), texte);
const fiche = (motif, ms = 60_000) => page.waitForFunction((m) => new RegExp(m).test(document.getElementById('fiche').textContent), motif, { timeout: ms, polling: 250 });
const lue = () => page.waitForFunction(() => /lues à/.test(document.getElementById('source').textContent) && !document.getElementById('actualiser').disabled, null, { timeout: 200_000, polling: 250 });
const image = async (nom) => process.env.IMAGES && page.screenshot({ path: join(process.env.IMAGES, `${nom}.png`), timeout: 200_000 });
await lue();
const nom = await page.evaluate(() => [...document.querySelectorAll('.nom')].findIndex((e) => /vérificateur/i.test(e.textContent)));
await page.evaluate((i) => document.querySelectorAll('.nom')[i].click(), nom);
await fiche('Pas encore branchée');

await bouton('Brancher la sonnette');
await image('sonnette-guide');
await page.fill('#brancher input[type=text]', 'https://exemple.fr/fire');
await page.fill('#brancher input[type=password]', JETON);
await cliquer('#brancher form .principal');
await page.waitForFunction(() => document.querySelector('#brancher .alerte').textContent.includes('bonne adresse'));
await page.fill('#brancher input[type=text]', URL_);
await cliquer('#brancher form .principal');
await fiche('Branchée\\.');
assert.equal(await page.locator('#brancher input').count(), 0, 'le jeton tapé ne reste pas dans la page');
assert.equal((await appels()).length, 0, 'brancher ne sonne pas');

// La carte est rendue : la lecture suivante réveille.
statut = 'a-verifier';
sha = 'b'.repeat(40);
await page.waitForTimeout(21_000);
await cliquer('#actualiser');
await fiche('Dernier réveil à .*Prochain possible à');
assert.deepEqual((await appels()).map((a) => [a.url, a.corps]), [[URL_, null]]);
assert.match(await page.evaluate((i) => document.querySelectorAll('.nom')[i].textContent, nom), /Réveil envoyé à/);
await image('sonnette-branchee');
sha = 'c'.repeat(40);
await page.waitForTimeout(21_000);
await cliquer('#actualiser');
await page.waitForTimeout(3000);
assert.equal((await appels()).length, 1, 'une seule fois');

// L'autre agent, réveillé à la main, avec un jeton refusé.
await page.evaluate(() => [...document.querySelectorAll('.nom')].find((e) => /correcteur/i.test(e.textContent)).click());
await fiche('Pas encore branchée');
await bouton('Brancher la sonnette');
await page.fill('#brancher input[type=text]', URL_);
await page.fill('#brancher input[type=password]', JETON);
await cliquer('#brancher form .principal');
await fiche('Branchée\\.');
await appli.evaluate(() => (globalThis.reponse = 401));
await bouton('Réveiller maintenant');
await fiche('Le jeton est refusé.*Rebrancher');
await image('sonnette-refusee');
assert.equal((await appels()).length, 2);

const rendu = await page.evaluate(async () => JSON.stringify([await (await fetch('./sonnettes')).json(), { ...localStorage }, document.documentElement.outerHTML]));
const fini = new Promise((r) => appli.process().once('exit', r));
await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
await fini;
assert.ok(!rendu.includes('introuvable') && !journal.includes('introuvable'));
let fichiers = 0;
for (const f of await readdir(donnees, { recursive: true, withFileTypes: true }))
  if (f.isFile()) {
    fichiers++;
    assert.ok(!(await readFile(join(f.parentPath, f.name))).includes('introuvable'), f.name);
  }
assert.deepEqual(erreurs, []);
console.log(`Bon : branchée, réveillé une fois, refus dit ; le jeton est absent du journal, de la page et des ${fichiers} fichiers écrits.`);
process.exit(0);
