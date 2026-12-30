/**
 * Dans le vrai logiciel (13c, 13h) : « J'ai répondu » sur une demande et sur une carte, rouvrir ; écrire à un agent retire son
 * attente tout de suite ; « Le vérificateur a terminé », une fois, et son clic ; une réponse que Jarvis ne reçoit pas.   node tests/repondu.essai.mjs [programme]
 * Fausses IA, faux GitHub. Il faut Playwright. Sous Linux sans écran : xvfb-run -a. IMAGES=<dossier> : garde des images.
 */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preparer } from './faux-depot.mjs';
import { fauxJarvis } from './faux-ias.mjs';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const programme = process.argv[2];
const jarvis = await fauxJarvis();
const m = await preparer();
const chemin = join(m.donnees, 'reglages.json');
await writeFile(chemin, JSON.stringify({
  ...JSON.parse(await readFile(chemin, 'utf8')), nuit: null, ias: { jarvis: { adresse: jarvis.adresse } },
  equipe: [{ cle: 'senior', traces: { conversations: join(m.racine, 'rien') }, pilote: { dossier: m.depot, modele: 'opus', verrou: null, consigne: 'Tu es le poste senior.' } }],
}));
const options = ['--no-sandbox', `--user-data-dir=${m.donnees}`, ...(process.env.ESSAI_LOGICIEL ?? '').split(' ').filter(Boolean)];
const erreurs = [];
const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(Date.now() - 6 * 60_000).map((x) => [x.type, x.value]));
const quand = `${p.day}/${p.month}, ${Number(p.hour)} h ${p.minute}`;
const VOIX = 'Un quart d’heure de ta voix, pour essayer de couper Jarvis en parlant. Sans elle, la carte de la voix attend.';
const rapport = (voix) => `# Rapport

## Senior

Écrit le ${quand}.

- **Fait** : le minuteur s’arrête quand on le dit.
- **À demander à Camille** : préfères-tu que Jarvis demande avant d’arrêter un minuteur, ou qu’il l’arrête tout de suite ?

## Testeur

Écrit le ${quand}.

- **Fait** : trente essais, tous bons.
- **À demander à Camille** : ${voix}

## Vérificateur

- **État** : ${verif}, ${quand.replace(',', '')}

- **Fait** : quatre cartes contrôlées.
- **À demander à Camille** : rien.

## Correcteur

- **État** : arrêté par l’abonnement, ${quand.replace(',', '')}
`;
let voix = VOIX;
let verif = 'au travail';
let tour = 1;

async function ouvrir() {
  const appli = await _electron.launch({
    executablePath: programme || require('electron'), args: programme ? options : [fileURLToPath(new URL('..', import.meta.url)), ...options],
    env: { ...process.env, FAUX_CLAUDE: m.racine, BUREAU_BATTEMENT: '1000' }, timeout: 120_000,
  });
  await appli.context().route(/^https:\/\/(api\.github|raw\.githubusercontent)\.com\//, (r) => {
    const url = r.request().url();
    const repondre = (x) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: typeof x === 'string' ? x : JSON.stringify(x) });
    if (url.includes('/activity')) return repondre([{ ref: 'refs/heads/commune', after: String(tour).repeat(40), timestamp: new Date().toISOString(), activity_type: 'push' }]);
    if (url.includes('/git/ref/')) return repondre({ object: { sha: String(tour).repeat(40) } });
    if (url.includes('/commits')) return repondre([]);
    if (url.includes('/git/trees')) return repondre({ tree: ['RAPPORT.md', 'taches/10-essai.md', 'taches/12-webcam.md'].map((path) => ({ path, sha: `${path}${tour}`, type: 'blob', size: 10 })) });
    if (url.endsWith('RAPPORT.md')) return repondre(rapport(voix));
    if (url.endsWith('12-webcam.md')) return repondre(`---\nstatut: attend-camille\npour: testeur\n---\n\n# 12 — Brancher la webcam du bureau\n\n- ${quand} (testeur) : attend Camille. Son oui pour la webcam.\n`);
    return repondre('---\nstatut: en-cours\npour: senior\n---\n\n# 10 — Arrêter un minuteur à la voix\n');
  });
  const page = await appli.firstWindow({ timeout: 120_000 });
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (x) => x.type() === 'error' && !x.text().startsWith('Failed to load') && erreurs.push(x.text()));
  await page.waitForFunction(() => window.images > 2, null, { timeout: 300_000 });
  return { appli, page };
}
async function fermer() {
  const fini = new Promise((r) => appli.process().once('exit', r));
  await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await fini;
}
let { appli, page } = await ouvrir();
const image = async (nom) => process.env.IMAGES && page.screenshot({ path: join(process.env.IMAGES, `${nom}.png`), timeout: 200_000 });
const presser = (texte, ou = 'body') => page.evaluate(([t, o]) => [...document.querySelectorAll(`${o} button`)].findLast((b) => b.textContent.includes(t)).click(), [texte, ou]);
const lire = (motif, ou = '#discussion', ms = 60_000) => page.waitForFunction(([x, o]) => new RegExp(x).test(document.querySelector(o).textContent), [motif, ou], { timeout: ms, polling: 200 });
const texte = (ou) => page.evaluate((o) => document.querySelector(o).textContent, ou);
const visible = (ou) => page.evaluate((o) => document.querySelector(o).checkVisibility(), ou);
const personne = (nom) => page.evaluate((x) => [...document.querySelectorAll('.nom')].find((e) => e.textContent.toLowerCase().includes(x.toLowerCase())).click(), nom);
const etiquette = (nom) => page.evaluate((x) => [...document.querySelectorAll('.nom')].find((e) => e.textContent.includes(x)).querySelector('.ligne').textContent, nom);
const resume = () => texte('#resume');
const relire = async () => {
  tour++;
  await page.waitForTimeout(21_000); // deux lectures de suite ne partent pas
  await presser('Relire');
};
const repondu = (dans) => page.evaluate((x) => [...[...document.querySelectorAll('#liste-attente li')].find((e) => e.textContent.includes(x)).querySelectorAll('button')].find((b) => b.textContent === 'J’ai répondu').click(), dans);
const echap = () => page.keyboard.press('Escape');
const ecrire = (t) => page.evaluate((x) => {
  const c = document.querySelector('#discussion textarea');
  c.value = x;
  c.dispatchEvent(new Event('input'));
  c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
}, t);
process.on('uncaughtException', async (e) => {
  console.error(e.message, erreurs);
  await image('rate').catch(() => {});
  process.exit(1);
});

// Trois demandes : deux du rapport, une carte.
await lire('minuteur.*quart d’heure.*carte 12.*webcam', '#liste-attente');
assert.equal(await etiquette('Testeur'), 'Attend ta réponse');
assert.match(await resume(), /^Le senior et le testeur t’attendent1 au travail/);
await image('jai-repondu');
await repondu('quart d’heure');
assert.doesNotMatch(await texte('#liste-attente'), /quart d’heure/, 'tout de suite');
assert.equal(await etiquette('Testeur'), 'Attend ta réponse', 'sa carte aussi attend');
await repondu('carte 12');
assert.doesNotMatch(await texte('#liste-attente'), /carte 12/);
assert.notEqual(await etiquette('Testeur'), 'Attend ta réponse');
await presser('La remettre', '#deja-repondu');
await lire('carte 12', '#liste-attente');
await repondu('carte 12');

// Fermé, rouvert : toujours réglée, même si le rapport la répète ; changée, elle revient.
await fermer();
tour++;
({ appli, page } = await ouvrir());
await lire('minuteur', '#liste-attente');
await lire('Déjà répondu : 2', '#deja-repondu');
assert.doesNotMatch(await texte('#liste-attente'), /quart d’heure|carte 12/);
await presser('Plus', '#haut');
await page.evaluate(() => document.querySelector('#deja-repondu summary').click());
await image('plus');
await presser('Moins', '#haut');
voix = 'Dix minutes de ta voix, au casque cette fois.';
await relire();
await lire('au casque cette fois', '#liste-attente');
await lire('Déjà répondu : 1', '#deja-repondu');

// Un agent du cloud : un seul bouton, vers l'endroit où lui parler.
await personne('vérificateur');
await lire('^×Vérificateur.*Au travail.*Lui écrire sur claude\\.ai', '#fiche');
await image('fiche-cloud');
await echap();

// Un agent piloté d'ici : sa demande est sous les yeux ; un message, et il n'attend plus, sans relire GitHub.
await personne('senior');
await presser('Le faire travailler dans le bureau', '#fiche');
await lire('Bien reçu');
await lire('Il attend ta réponse.*minuteur', '#discussion .rappel');
await image('repondre');
await echap();
await lire('minuteur.*Répondre', '#liste-attente');
await personne('senior');
await ecrire('Qu’il demande avant de l’arrêter.');
await page.waitForFunction(() => !document.querySelector('#discussion .rappel').checkVisibility(), null, { timeout: 5000 });
await echap();
assert.doesNotMatch(await texte('#liste-attente'), /minuteur/);
assert.notEqual(await etiquette('Senior'), 'Attend ta réponse');
await relire(); // le rapport la répète encore
await page.waitForTimeout(3000);
assert.doesNotMatch(await texte('#liste-attente'), /minuteur/);

// Il a terminé : une notification une minute après, une seule ; un clic le montre.
await appli.evaluate(({ Notification }) => {
  globalThis.montrees = [];
  Notification.isSupported = () => true;
  Notification.prototype.show = function () { globalThis.montrees.push(this); };
});
const montrees = () => appli.evaluate(() => globalThis.montrees.map((n) => n.title));
verif = 'terminé';
await relire();
await page.waitForFunction(() => [...document.querySelectorAll('.nom[data-etat="fini"]')].some((e) => /Vérificateur.*Terminé à/.test(e.textContent)), null, { timeout: 60_000 });
assert.deepEqual(await montrees(), []);
await page.waitForFunction(() => window.prevenus?.length, null, { timeout: 200_000 });
await page.waitForTimeout(35_000);
assert.deepEqual(await montrees(), ['Le vérificateur a terminé']);
await image('termine');
await appli.evaluate(() => globalThis.montrees[0].emit('click'));
await lire('^×Vérificateur.*Terminé à', '#fiche');
await echap();

// Jarvis ne reconnaît plus le bureau au moment du oui.
await personne('Jarvis');
await presser('Brancher Jarvis', '#fiche');
await lire('Relier un téléphone', '#embauche');
await page.fill('#embauche form input', jarvis.code);
await presser('Brancher', '#embauche form');
await page.waitForFunction(() => document.querySelector('#titre-discussion')?.textContent.startsWith('Jarvis'), null, { timeout: 60_000 });
await ecrire('Crée un dossier Vacances dans mes documents');
await lire('Accepter cette fois');
jarvis.confirme = () => 401;
await presser('Accepter cette fois', '#discussion');
await lire('n’est pas arrivée à Jarvis. Rien n’a été accepté');
assert.doesNotMatch(await texte('#discussion'), /Tu as accepté/);
await image('accord-pas-arrive');
jarvis.confirme = null;
await presser('Accepter cette fois', '#discussion');
await lire('Tu as accepté.*le dossier est créé');

await fermer();
assert.deepEqual(erreurs, []);
console.log('Bon : demandes réglées d’un clic, retenues, revenues si elles changent, parties après un message ; « a terminé » une seule fois, clic compris ; accord perdu dit.');
process.exit(0);
