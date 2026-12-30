/**
 * Dans le vrai logiciel : brancher une IA à clé, embaucher avec elle, être prévenu qu'elle ne sait pas tenir un poste, lui
 * donner Claude Code sous le même nom, puis brancher Jarvis avec un code et lui parler.   node tests/ias.essai.mjs [programme]
 * Fausses IA, vrai dépôt git, aucun compte. Il faut Playwright. Sous Linux sans écran : xvfb-run -a. IMAGES=<dossier> : garde des images.
 */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preparer } from './faux-depot.mjs';
import { fauxJarvis, fausseCle } from './faux-ias.mjs';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const programme = process.argv[2];
const [cle, jarvis] = [await fausseCle(['mistral-small-latest', 'mistral-large-latest']), await fauxJarvis()];
// Les vrais noms à l'écran, les fausses adresses derrière.
const m = await preparer({ reglages: { ias: { mistral: { adresse: cle.adresse }, jarvis: { adresse: jarvis.adresse } } } });
const options = ['--no-sandbox', `--user-data-dir=${m.donnees}`, ...(process.env.ESSAI_LOGICIEL ?? '').split(' ').filter(Boolean)];
const erreurs = [];
const appli = await _electron.launch({
  executablePath: programme || require('electron'), args: programme ? options : [fileURLToPath(new URL('..', import.meta.url)), ...options],
  env: { ...process.env, FAUX_CLAUDE: m.racine, BUREAU_BATTEMENT: '1000' }, timeout: 120_000,
});
await appli.context().route(/^https:\/\/(api\.github|raw\.githubusercontent)\.com\//, (r) => {
  const url = r.request().url();
  const repondre = (x) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: typeof x === 'string' ? x : JSON.stringify(x) });
  if (url.includes('/activity')) return repondre([{ ref: 'refs/heads/commune', after: 'a'.repeat(40), timestamp: new Date().toISOString(), activity_type: 'push' }]);
  if (url.includes('/git/ref/')) return repondre({ object: { sha: 'a'.repeat(40) } });
  if (url.includes('/commits')) return repondre([]);
  if (url.includes('/git/trees')) return repondre({ tree: ['RAPPORT.md', 'taches/10-essai.md'].map((path) => ({ path, sha: `${path}1`, type: 'blob', size: 10 })) });
  return repondre(url.endsWith('RAPPORT.md') ? '# R\n' : '---\nstatut: en-cours\npour: senior\n---\n\n# 10 — Une tâche d’essai\n');
});
const page = await appli.firstWindow({ timeout: 120_000 });
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (x) => x.type() === 'error' && !x.text().startsWith('Failed to load') && erreurs.push(x.text()));
const dessinee = () => page.waitForFunction(() => window.images > 2, null, { timeout: 300_000 });
await dessinee();

const image = async (nom) => process.env.IMAGES && page.screenshot({ path: join(process.env.IMAGES, `${nom}.png`), timeout: 200_000 });
const presser = (texte, ou = 'body') => page.evaluate(([t, o]) => [...document.querySelectorAll(`${o} button`)].findLast((b) => b.textContent.includes(t)).click(), [texte, ou]);
const lire = (motif, ou = '#discussion', ms = 60_000) => page.waitForFunction(([x, o]) => new RegExp(x).test(document.querySelector(o).textContent), [motif, ou], { timeout: ms, polling: 200 });
const choisir = (ia) => page.evaluate((x) => document.querySelector(`#embauche input[name=ia][value=${x}]`).click(), ia);
const ecrire = (texte) => page.evaluate((t) => {
  const c = document.querySelector('#discussion textarea');
  c.value = t;
  c.dispatchEvent(new Event('input'));
  c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
}, texte);
const taper = async (texte) => {
  await page.fill('#embauche form input', texte);
  await presser('Brancher', '#embauche form');
};
process.on('uncaughtException', async (e) => {
  console.error(e.message, erreurs);
  await image('rate').catch(() => {});
  process.exit(1);
});

// Une IA à clé : le prix et ce qu'elle ne sait pas se lisent avant.
await presser('Place libre');
await lire('Sonnet 9', '#embauche');
await page.fill('#embauche input[type=text]', 'Iris');
await choisir('mistral');
await lire('Mistral n’est pas encore branché.*crédit', '#embauche');
assert.ok(await page.evaluate(() => document.querySelector('#embauche .principal').disabled), 'rien ne s’installe sans la brancher');
await image('choisir-ia');
await presser('Voir comment brancher', '#embauche');
await lire('Payant.*Sans crédit', '#embauche');
await image('brancher-mistral');
await taper('pas-la-bonne-cle-000000');
await lire('refuse la clé', '#embauche');
await taper(cle.cle);
await lire('Son modèle', '#embauche');
assert.equal(await page.inputValue('#embauche input[type=text]'), 'Iris', 'le nom tapé est resté');
await presser('L’installer', '#embauche');
await page.waitForFunction(() => document.querySelector('#titre-discussion')?.textContent.startsWith('Iris'), null, { timeout: 60_000 });
await dessinee();
await lire('De quoi veux-tu');

// Un poste trop difficile pour elle : annoncé avant, pas après.
await ecrire('Écris ta fiche pour coder');
await lire('Mistral ne sait pas le faire.*Changer d’IA');
await image('trop-difficile');
await presser('Changer d’IA', '#discussion');
await lire('L’IA d’Iris', '#embauche');
await choisir('claude');
await lire('Sonnet 9.*garde son nom', '#embauche');
await image('changer-ia');
await presser('Changer d’IA', '#embauche');
await lire('Claude Code · Sonnet 9');
await lire('Bien reçu|Bonjour !');
await lire('Oui, c’est ton poste');

// Jarvis : un code à six chiffres, puis on lui parle.
await page.evaluate(() => [...document.querySelectorAll('.nom')].find((e) => /Jarvis/.test(e.textContent)).click());
await lire('Pas encore branché', '#fiche');
await presser('Brancher Jarvis', '#fiche');
await lire('Relier un téléphone', '#embauche');
await image('brancher-jarvis');
await taper('000000');
await lire('Code faux', '#embauche');
await taper(jarvis.code);
await page.waitForFunction(() => document.querySelector('#titre-discussion')?.textContent.startsWith('Jarvis'), null, { timeout: 60_000 });
assert.equal(jarvis.recus.length, 0);
await ecrire('Quelle heure est-il ?');
await lire('Il est 9 h 30');
await ecrire('Crée un dossier Vacances dans mes documents');
await lire('Créer le dossier « Vacances ».*Accepter cette fois');
await image('parler-a-jarvis');
await presser('Accepter cette fois', '#discussion');
await lire('le dossier est créé');
await presser('Sa fiche', '#discussion');
await lire('Débrancher', '#fiche');
await image('jarvis-branche');
await presser('Débrancher', '#fiche');
await lire('Pas encore branché', '#fiche');

const fini = new Promise((r) => appli.process().once('exit', r));
await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
await fini;
await new Promise((r) => setTimeout(r, 2500));
const pid = Number(/prêt \((\d+)\)/.exec(await readFile(join(m.donnees, 'agents', 'gardien.txt'), 'utf8'))[1]);
assert.throws(() => process.kill(pid, 0), 'personne ne travaille : plus rien ne reste');
// Sous Linux sans trousseau, rien n'est chiffré, donc rien n'est écrit ; ailleurs, chiffré. En clair, jamais.
for (const x of await readdir(m.donnees, { recursive: true, withFileTypes: true })) {
  if (!x.isFile()) continue;
  const t = await readFile(join(x.parentPath, x.name), 'latin1');
  assert.ok(!t.includes(cle.cle) && !t.includes(jarvis.jeton), x.name);
}
assert.deepEqual(erreurs, []);
console.log('Bon : une IA à clé branchée et embauchée, prévenu avant, Claude Code sous le même nom, Jarvis branché, écouté, débranché.');
process.exit(0);
