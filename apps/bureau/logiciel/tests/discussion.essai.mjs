/**
 * Dans le vrai logiciel : ajouter quelqu'un, lui parler, lire sa fiche et dire oui, répondre à une demande d'accord, fermer
 * et rouvrir le bureau pendant qu'il attend, puis le retirer.   node tests/discussion.essai.mjs [programme]
 * Il faut Playwright. Sous Linux sans écran : xvfb-run -a. IMAGES=<dossier> : garde des images.
 */
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preparer } from './faux-depot.mjs';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const programme = process.argv[2];
const m = await preparer();
const options = ['--no-sandbox', `--user-data-dir=${m.donnees}`, ...(process.env.ESSAI_LOGICIEL ?? '').split(' ').filter(Boolean)];
const erreurs = [];

async function ouvrir() {
  const appli = await _electron.launch({
    executablePath: programme || require('electron'), args: programme ? options : [fileURLToPath(new URL('..', import.meta.url)), ...options],
    env: { ...process.env, FAUX_CLAUDE: m.racine, BUREAU_BATTEMENT: '1000' }, timeout: 120_000,
  });
  // Un faux GitHub : une seule carte, et le rapport.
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
  await page.waitForFunction(() => window.images > 2, null, { timeout: 300_000 });
  return { appli, page };
}
async function fermer(appli) {
  const fini = new Promise((r) => appli.process().once('exit', r));
  await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await fini;
}
let { appli, page } = await ouvrir();
const image = async (nom) => process.env.IMAGES && page.screenshot({ path: join(process.env.IMAGES, `${nom}.png`), timeout: 200_000 });
const presser = (texte, ou = 'body') => page.evaluate(([t, o]) => [...document.querySelectorAll(`${o} button`)].findLast((b) => b.textContent.includes(t)).click(), [texte, ou]);
const lire = (motif, ou = '#discussion', ms = 60_000) => page.waitForFunction(([x, o]) => new RegExp(x).test(document.querySelector(o).textContent), [motif, ou], { timeout: ms, polling: 200 });
const ecrire = async (texte) => {
  await page.evaluate((t) => {
    const c = document.querySelector('#discussion textarea');
    c.value = t;
    c.dispatchEvent(new Event('input'));
    c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
  }, texte);
};

process.on('uncaughtException', async (e) => {
  console.error(e.message, erreurs);
  await image('rate').catch(() => {});
  process.exit(1);
});

const places = await page.locator('.nom').count();
await presser('Place libre');
await lire('Sonnet 9.*Use moyennement.*Zephyr 1.*Consommation inconnue', '#embauche');
await page.fill('#embauche input[type=text]', 'Nora');
await image('embaucher');
await presser('L’installer', '#embauche');
await page.waitForFunction(() => document.querySelector('#titre-discussion')?.textContent.startsWith('Nora'), null, { timeout: 60_000 });
await lire('Qu’est-ce que tu aimerais');
assert.ok((await page.locator('.nom').count()) >= places, 'il reste des places libres');
await page.waitForFunction(() => window.images > 2, null, { timeout: 200_000 });
await image('nouveau-assis');

await ecrire('Relire nos textes et signaler les fautes, sans rien corriger. Écris ta fiche.');
await lire('Oui, c’est ton poste');
await lire('Lu · ');
await image('sa-fiche');
await presser('Oui, c’est ton poste');
await lire('première petite tâche');
await ecrire('Corrige le mot « adresse » dans l’accueil, puis envoie ton travail.');
await lire('git push origin HEAD:essai.*Accepter cette fois');
await image('accord');

// Le bureau se ferme pendant qu'il attend ; rouvert, la demande est toujours là.
await fermer(appli);
({ appli, page } = await ouvrir());
await page.waitForFunction(() => [...document.querySelectorAll('.nom')].some((e) => /Nora.*attend/.test(e.textContent)), null, { timeout: 60_000 });
assert.match(await page.textContent('#attente'), /Nora.*Attend ta réponse/);
await page.evaluate(() => [...document.querySelectorAll('.nom')].find((e) => e.textContent.includes('Nora')).click());
await lire('Accepter cette fois');
await presser('Accepter cette fois');
await lire('C’est envoyé');
await page.evaluate(() => { const c = document.querySelector('#discussion textarea'); c.value = 'pas fini'; c.dispatchEvent(new Event('input')); });

await presser('Sa fiche', '#discussion');
await lire('Lire sa fiche', '#fiche');
await presser('Le retirer', '#fiche');
await lire('pas enregistré', '#fiche');
await image('retirer');
await presser('Le retirer quand même', '#fiche');
await page.waitForFunction(() => window.images > 2 && ![...document.querySelectorAll('.nom')].some((e) => e.textContent.includes('Nora')), null, { timeout: 200_000 });
await access(join(m.racine, 'copie-agent-1', 'equipe', 'ROLE-RELECTEUR-DES-TEXTES.md'));

const pid = Number(/prêt \((\d+)\)/.exec(await readFile(join(m.donnees, 'agents', 'gardien.txt'), 'utf8'))[1]);
await fermer(appli);
await new Promise((r) => setTimeout(r, 2500));
assert.throws(() => process.kill(pid, 0), 'personne ne travaille : plus rien ne reste');
assert.deepEqual(erreurs, []);
console.log('Bon : embauché, écouté, accepté, retrouvé après une fermeture, retiré ; plus rien ne tourne.');
process.exit(0);
