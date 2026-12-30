/**
 * « Leur temps » dans le vrai logiciel, sur des traces inventées et un faux GitHub : qui travaille, combien, ce qui l'arrête.
 *   node tests/temps.essai.mjs [programme]      IMAGES=<dossier> : garde des images. Il faut Playwright (Linux : xvfb-run -a).
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, utimes, writeFile } from 'node:fs/promises';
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
const MIN = 60_000;
const maintenant = Date.now();
// Un fuseau où l'après-midi est bien avancé, quelle que soit l'heure de l'essai : une vraie journée à dessiner.
const h = new Date(maintenant).getUTCHours();
const decalage = ((17 - h + 36) % 24) - 12;
const fuseau = decalage === 0 ? 'UTC' : `Etc/GMT${decalage > 0 ? '-' : '+'}${Math.abs(decalage)}`;
const il = (min) => maintenant - min * MIN;
const iso = (t) => new Date(t).toISOString();
const SECRET = 'texte-de-conversation-introuvable';

// Des conversations inventées : du travail, un essai de quarante minutes, un quota.
const conversation = (blocs) => blocs.flatMap(([debut, travail, commande], i) => [
  { type: 'user', timestamp: iso(il(debut)), message: { content: SECRET } },
  ...Array.from({ length: Math.floor(travail / 8) }, (_, k) => [
    { type: 'assistant', timestamp: iso(il(debut - k * 8 - 7.6)), message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: `t${i}-${k}`, name: 'Bash', input: { command: SECRET } }] } },
    { type: 'user', timestamp: iso(il(debut - k * 8 - 8)), message: { content: [{ type: 'tool_result', tool_use_id: `t${i}-${k}`, content: SECRET }] } },
  ]).flat(),
  ...(commande ? [
    { type: 'assistant', timestamp: iso(il(debut - travail)), message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: `l${i}`, name: 'Bash', input: {} }] } },
    ...(debut - travail - commande > 0 ? [{ type: 'user', timestamp: iso(il(debut - travail - commande)), message: { content: [{ type: 'tool_result', tool_use_id: `l${i}` }] } }] : []),
  ] : []),
  ...(debut - travail - (commande ?? 0) > 5 ? [{ type: 'assistant', timestamp: iso(il(debut - travail - (commande ?? 0) - 0.3)), message: { stop_reason: 'end_turn', content: [{ type: 'text', text: SECRET }] } }] : []),
]);
const veille = (n, travail) => Array.from({ length: n }, (_, j) => [(j + 1) * 1440 + 300, travail - (j % 3) * 40, 30]).reverse();
const ecrireConversation = async (nom, blocs, fin = []) => {
  await mkdir(join(donnees, nom), { recursive: true });
  await writeFile(join(donnees, nom, 's.jsonl'), [...conversation(blocs), ...fin].map((x) => JSON.stringify(x)).join('\n') + '\n');
};
await ecrireConversation('senior', [...veille(6, 320), [900, 120, 0], [700, 160, 42], [430, 96, 25], [230, 200, 0]], [{ type: 'user', timestamp: iso(il(4)), message: { content: SECRET } }]);
await ecrireConversation('testeur', [...veille(6, 200), [820, 64, 90], [500, 80, 45], [260, 40, 30], [60, 24, 40]]);

// Les missions : une réussie, une ratée, une coupée par un jeu plus tôt, une en cours.
const missions = join(donnees, 'essai', 'code', 'missions');
await mkdir(missions, { recursive: true });
const etape = (id, label, de, a, plus = {}) => ({ id, label, actor: 'CODER', model: 'qwen4:35b', status: a === null ? 'running' : 'done', startedAt: il(de), ...(a === null ? {} : { finishedAt: il(a) }), ...plus });
const essais = (id, de, a) => etape(id, 'Tests', de, a, { actor: 'TESTER', model: undefined });
const mission = async (id, request, steps, plus, ecrit) => {
  await writeFile(join(missions, `${id}.json`), JSON.stringify({ id, projectId: 'jarvis', kind: 'modify', request, status: 'finished', verdict: 'success', summary: null, answers: [], createdAt: steps[0].startedAt, updatedAt: ecrit, steps, ...plus }));
  await utimes(join(missions, `${id}.json`), ecrit / 1000, ecrit / 1000);
};
for (let j = 1; j < 7; j++) await mission(`vieille-${j}`, 'Une mission d’un autre jour', [etape('plan-1', 'Plan', j * 1440 + 400, j * 1440 + 380), etape('edit-1', 'Modification', j * 1440 + 380, j * 1440 + 300 - j * 12), essais('test-1', j * 1440 + 220, j * 1440 + 212)], j % 3 ? {} : { status: 'failed', verdict: 'failed', summary: 'Deux essais restent rouges.' }, il(j * 1440 + 200));
await mission('a', 'Trier les idées par date, la plus récente en haut', [etape('goal', 'Objectif', 760, 756), etape('plan-1', 'Plan', 756, 748), etape('edit-1', 'Modification', 748, 722), essais('test-1', 722, 712), etape('review-1', 'Relecture', 712, 708, { model: 'relecteur:9b' })], {}, il(708));
await mission('b', 'Compter les pièces d’un plateau sans oublier les doublons', [etape('goal', 'Objectif', 470, 466), etape('plan-1', 'Plan', 466, 455), etape('edit-1', 'Modification', 455, 421), essais('test-1', 421, 412), etape('fix-1', 'Correction', 412, 396), essais('test-2', 396, 388)], { status: 'failed', verdict: 'failed', summary: 'Un essai reste rouge : deux pièces au même endroit sont comptées une fois. Détail plus bas.' }, il(388));
await mission('c', 'Dire combien de temps il reste avant la fin d’une pièce', [etape('goal', 'Objectif', 47, 44), etape('plan-1', 'Plan', 44, 33), etape('edit-1', 'Modification', 33, null)], { status: 'task', verdict: null }, il(6));
const jeux = [{ de: il(300), a: il(236) }];
await mission('d', 'Une mission que le jeu a mise en pause', [etape('edit-1', 'Modification', 318, 215), essais('test-1', 215, 206)], {}, il(206));
await writeFile(join(donnees, 'temps.json'), JSON.stringify({ version: 1, jeux, sessions: {} }));

const traces = {
  senior: { conversations: join(donnees, 'senior') }, testeur: { conversations: join(donnees, 'testeur') },
  jarvis: { modele: 'qwen4', missions: join(donnees, 'essai', '*', 'missions'), commandes: join(donnees, 'rien') },
};
await writeFile(join(donnees, 'reglages.json'), JSON.stringify({ titre: 'Un exemple, avec des chiffres inventés', fuseau, heuresDuTopo: [], equipe: Object.entries(traces).map(([cle, t]) => ({ cle, traces: t })) }));

const dire = (t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: fuseau, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}, ${p.hour} h ${p.minute}`;
};
const cartes = {
  '20-la-page-d-accueil': ['validee', 'senior', `- ${dire(il(600))} (senior) : à vérifier.`, `- ${dire(il(500))} (testeur) : validée.`],
  '21-le-bouton-qui-saute': ['a-verifier', 'senior', `- ${dire(il(420))} (senior) : à vérifier.`, `- ${dire(il(380))} (testeur) : à corriger. Le bouton saute encore.`, `- ${dire(il(300))} (senior) : à vérifier.`, `- ${dire(il(240))} (vérificateur) : à corriger. Il saute en petite fenêtre.`, `- ${dire(il(150))} (senior) : à vérifier.`],
  '22-la-liste-des-idees': ['en-cours', 'senior', `- ${dire(il(12))} (senior) : je prends.`],
};
const options = ['--no-sandbox', `--user-data-dir=${donnees}`, ...(process.env.ESSAI_LOGICIEL ?? '').split(' ').filter(Boolean)];
const appli = await _electron.launch({ executablePath: programme || require('electron'), args: programme ? options : [fileURLToPath(new URL('..', import.meta.url)), ...options], timeout: 120_000 });
const sha = 'a'.repeat(40);
await appli.context().route(/^https:\/\/(api\.github|raw\.githubusercontent)\.com\//, (r) => {
  const url = r.request().url();
  const repondre = (x) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: typeof x === 'string' ? x : JSON.stringify(x) });
  if (url.includes('/activity')) return repondre([{ ref: `refs/heads/${livres.depot.branche}`, after: sha, timestamp: iso(maintenant), activity_type: 'push' }]);
  if (url.includes('/git/ref/')) return repondre({ object: { sha: sha } });
  if (url.includes('/commits')) return repondre([]);
  if (url.includes('/git/trees')) return repondre({ tree: ['RAPPORT.md', ...Object.keys(cartes).map((c) => `taches/${c}.md`)].map((path) => ({ path, sha: path, type: 'blob', size: 10 })) });
  const c = Object.entries(cartes).find(([nom]) => url.includes(nom));
  if (!c) return repondre(`# R\n\n## Testeur\n\nÉcrit le ${dire(il(30))}.\n\n- **À demander à Zoé** : une photo de la pièce.\n`);
  const [statut, pour, ...journal] = c[1];
  return repondre(`---\nstatut: ${statut}\npour: ${pour}\n---\n\n# ${c[0].slice(0, 2)} — ${c[0].slice(3).replaceAll('-', ' ')}\n\n## Journal\n${journal.join('\n')}\n`);
});
const page = await appli.firstWindow({ timeout: 120_000 });
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load') && erreurs.push(m.text()));
await page.reload();
const image = async (nom) => process.env.IMAGES && page.screenshot({ path: join(process.env.IMAGES, `${nom}.png`), timeout: 200_000 });
const texte = (s) => page.evaluate((x) => document.querySelector(x).textContent.replace(/\u00a0/g, ' '), s);
await page.waitForFunction(() => /lues à/.test(document.getElementById('source').textContent) && [...document.querySelectorAll('.nom')].some((e) => e.dataset.etat === 'travaille'), null, { timeout: 200_000, polling: 250 });
const etiquette = (poste) => page.evaluate((x) => [...document.querySelectorAll('.nom')].find((e) => e.textContent.toLowerCase().includes(x)).textContent.replace(/\u00a0/g, ' '), poste);
assert.match(await etiquette('apprenti'), /Au travail/);
assert.match(await etiquette('testeur'), /Attend ta réponse/); // son rapport demande quelque chose

await page.evaluate(() => [...document.querySelectorAll('.nom')].find((e) => e.textContent.includes('apprenti')).click());
const fiche = await texte('#fiche');
assert.match(fiche, /Travaille depuis 3[34] min/);
assert.match(fiche, /En ce moment : Modification · « Dire combien/);
// 34+4+11+26+4+… : la journée de Jarvis, au départ de minuit dans ce fuseau, à cinq minutes près
const attendu = (4 + 8 + 26) + (4 + 11 + 34 + 16) + (3 + 11 + 33) + (103 - 64);
const [, heures, min] = /Aujourd’hui : (?:(\d+) h)? ?(\d+)?(?: min)? de travail/.exec(fiche);
const lu = Number(heures ?? 0) * 60 + Number(min ?? 0);
assert.ok(Math.abs(lu - attendu) <= 5, `${lu} min affichées, ${attendu} dans les traces`);
assert.match(fiche, /un jeu \(1 h 04\)/);
assert.match(fiche, /ratée · Compter les pièces.*comptées une fois\./);
await page.evaluate(() => [...document.querySelectorAll('#fiche summary')].find((x) => x.textContent === 'Son temps').click());
await image('temps-fiche');
await page.evaluate(() => document.getElementById('temps').click());
await page.waitForFunction(() => document.querySelectorAll('#horaires tbody tr').length === 6);
const table = await texte('#horaires');
assert.match(table, /apprenti.*testeur|apprenti.*senior/s);
assert.match(table, /Inconnu\. Il tourne chez Anthropic/);
assert.match(table, /2 renvois.*Revient souvent en correction/);
await image('temps-equipe');
const p = await page.locator('#horaires .piste i.travail').first().boundingBox();
await page.evaluate(({ x, y }) => document.querySelector('#horaires .piste').dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true })), { x: p.x + p.width / 2, y: p.y + 5 });
assert.match(await texte('#bulle'), /–.*travail/);
await image('temps-survol');
await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1000, 620));
await page.waitForFunction(() => innerWidth <= 1010, null, { timeout: 60_000 });
assert.ok(await page.evaluate(() => { const b = document.querySelector('#horaires .boite'); return b.scrollWidth <= b.clientWidth + 1; }), 'le tableau tient en largeur');
await image('temps-petite');
assert.ok(!(await page.evaluate(async () => (await (await fetch('./temps')).text()) + document.documentElement.outerHTML)).includes(SECRET));
await page.keyboard.press('Escape');
assert.equal(await page.isVisible('#horaires'), false);
const fini = new Promise((r) => appli.process().once('exit', r));
await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
await fini;
assert.ok(!(await readFile(join(donnees, 'temps.json'), 'utf8')).includes(SECRET));
assert.deepEqual(erreurs, []);
console.log(`Bon : ${lu} min affichées pour ${attendu} dans les traces ; aucun texte de conversation ne sort.`);
process.exit(0);
