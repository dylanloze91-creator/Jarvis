import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Sonnettes } from '../electron/sonnettes.mjs';
import { Guetteur } from '../src/etat/guetteur.js';

const MIN = 60_000;
const JETON = 'sk-ant-oat01-essai_ABCDEFGH-0123';
const URL_ = 'https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGH/fire';
const { equipe } = JSON.parse(readFileSync(new URL('../reglages.json', import.meta.url)));
const carte = (id, statut, pour = 'senior') => ({ id, statut, pour });
const coffre = { chiffrer: (t) => Buffer.from([...t].reverse().join('')).toString('base64'), dechiffrer: (b) => [...Buffer.from(b, 'base64').toString()].reverse().join('') };
const reponse = (status, entetes = {}) => new Response(status === 200 ? '{}' : JSON.stringify({ error: { message: JETON } }), { status, headers: entetes });

async function monter(repondre = () => reponse(200), options = {}) {
  const fichier = options.fichier ?? join(await mkdtemp(join(tmpdir(), 'sonnettes-')), 's.json');
  const m = { t: 1_800_000_000_000, appels: [], fichier };
  m.s = new Sonnettes({ fichier, coffre, horloge: () => m.t, aller: async (...a) => { m.appels.push(a); return repondre(); }, ...options });
  m.etat = async () => (await m.s.etat(['verificateur'])).verificateur;
  return m;
}
const memoire = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};
const PRETES = { verificateur: { branchee: true }, correcteur: { branchee: true } };

test('l’état de la carte réveille le bon agent, une seule fois', () => {
  const g = new Guetteur(equipe, memoire(), 'x');
  const lire = (t, ...c) => { g.suivre(c, t); return g.aReveiller(PRETES, t); };
  assert.deepEqual(lire(0, carte('10', 'a-verifier'), carte('11', 'en-cours')), [], 'la première lecture ne sonne pas');
  assert.deepEqual(lire(4 * MIN, carte('10', 'a-verifier'), carte('11', 'a-verifier')), ['verificateur']);
  assert.deepEqual(lire(8 * MIN, carte('10', 'a-verifier'), carte('11', 'a-verifier', 'testeur')), []);
  assert.deepEqual(lire(12 * MIN, carte('10', 'a-corriger', 'senior'), carte('11', 'a-corriger', 'Correcteur')), ['correcteur'], 'un renvoi à l’auteur ne réveille personne');
  assert.deepEqual(lire(16 * MIN, carte('10', 'a-corriger', 'correcteur'), carte('11', 'a-verifier', 'correcteur')), ['verificateur', 'correcteur']);
  assert.deepEqual(lire(20 * MIN, carte('10', 'validee'), carte('11', 'validee'), carte('12', 'a-verifier')), ['verificateur'], 'une carte neuve aussi');
});

test('rouvert : ni les vieux changements, ni ceux que le réveil de l’heure a déjà pris', () => {
  const m = memoire();
  const lire = (t, ...c) => { const g = new Guetteur(equipe, m, 'x'); g.suivre(c, t); return g.aReveiller(PRETES, t); };
  lire(0, carte('10', 'en-cours'));
  assert.deepEqual(lire(20 * MIN, carte('10', 'a-verifier')), ['verificateur'], 'rendue pendant une courte fermeture');
  assert.deepEqual(lire(24 * MIN, carte('10', 'a-verifier')), []);
  assert.deepEqual(lire(300 * MIN, carte('10', 'a-verifier'), carte('11', 'a-verifier')), []);
  m.setItem('sonnettes:x', '{"t":1,"cartes":null}');
  assert.deepEqual(lire(301 * MIN, carte('12', 'a-verifier')), []);
});

test('moins de dix minutes : elle attend, sauf si la carte a été reprise ; pas branchée : oubliée', () => {
  const g = new Guetteur(equipe, null, 'x');
  g.suivre([], 0);
  const occupe = { verificateur: { branchee: true, pasAvant: 10 * MIN } };
  g.suivre([carte('10', 'a-verifier')], MIN);
  assert.deepEqual(g.aReveiller(occupe, MIN), []);
  assert.deepEqual(g.aReveiller(occupe, 10 * MIN), ['verificateur']);
  g.suivre([carte('10', 'a-verifier'), carte('11', 'a-verifier')], 11 * MIN);
  g.suivre([carte('10', 'a-verifier'), carte('11', 'en-cours')], 12 * MIN);
  assert.deepEqual(g.aReveiller(PRETES, 20 * MIN), []);
  g.suivre([carte('12', 'a-verifier')], 21 * MIN);
  assert.deepEqual(g.aReveiller({}, 21 * MIN), []);
  assert.deepEqual(g.aReveiller(PRETES, 22 * MIN), [], 'branchée après : rien de vieux');
});

test('un réveil : la bonne adresse, le jeton en tête, aucun texte ; puis dix minutes', async () => {
  const m = await monter();
  assert.equal(await m.s.brancher('verificateur', ` ${URL_} `, `${JETON}\n`), null);
  assert.deepEqual(await Promise.all([m.s.sonner('verificateur'), m.s.sonner('verificateur')]), [true, false]);
  const [url, o] = m.appels[0];
  assert.equal(url, URL_);
  assert.equal(o.method, 'POST');
  assert.equal(o.headers.authorization, `Bearer ${JETON}`);
  assert.equal(o.redirect, 'error');
  assert.equal('body' in o, false);
  m.t += 10 * MIN - 1;
  assert.equal(await m.s.sonner('verificateur'), false);
  m.t += 1;
  const rouvert = await monter(undefined, { fichier: m.fichier });
  rouvert.t = m.t;
  assert.equal(await rouvert.s.sonner('verificateur'), true, 'retrouvée après une fermeture');
  assert.equal(await m.s.sonner('correcteur'), false, 'pas branchée');
});

test('le jeton ne se lit nulle part : ni fichier, ni état, ni message, ni journal', async (t) => {
  const dit = [];
  for (const f of ['log', 'error', 'warn', 'info']) t.mock.method(console, f, (...a) => dit.push(a.join(' ')));
  for (const rate of [() => reponse(500), () => reponse(401), () => { throw new Error(`échec ${JETON}`); }, () => reponse(200)]) {
    const m = await monter(rate);
    await m.s.brancher('verificateur', URL_, JETON);
    await m.s.sonner('verificateur');
    assert.doesNotMatch(await readFile(m.fichier, 'utf8') + JSON.stringify(await m.etat()), /sk-ant|essai_/);
  }
  assert.deepEqual(dit, []);
  const sans = await monter(undefined, { coffre: null });
  await sans.s.brancher('verificateur', URL_, JETON);
  assert.equal(await readFile(sans.fichier, 'utf8'), '{}', 'sans chiffrement, rien sur le disque');
  assert.equal((await sans.etat()).passagere, true);
  assert.equal(await sans.s.sonner('verificateur'), true);
});

test('chaque raté : une phrase simple, un seul essai', async () => {
  for (const [status, phrase, aRebrancher] of [[400, /en pause/, false], [401, /jeton est refusé/, true], [403, /pas le droit/, false], [404, /n’existe plus/, true], [429, /Trop de réveils/, false], [503, /erreur/, false]]) {
    const m = await monter(() => reponse(status, { 'retry-after': '1800' }));
    await m.s.brancher('verificateur', URL_, JETON);
    assert.equal(await m.s.sonner('verificateur'), false);
    await m.s.sonner('verificateur');
    assert.equal(m.appels.length, 1);
    const e = await m.etat();
    assert.match(e.ennui, phrase);
    assert.equal(e.aRebrancher, aRebrancher, String(status));
    assert.equal(e.dernier, null);
    m.t += 11 * MIN;
    await m.s.sonner('verificateur');
    assert.equal(m.appels.length, aRebrancher || status === 429 ? 1 : 2, String(status));
  }
});

test('un jeton neuf répare, sans perdre les dix minutes ; une autre adresse est refusée', async () => {
  const m = await monter(() => reponse(401));
  await m.s.brancher('verificateur', URL_, JETON);
  await m.s.sonner('verificateur');
  await m.s.brancher('verificateur', URL_, JETON);
  const e = await m.etat();
  assert.deepEqual([e.aRebrancher, e.ennui], [false, null]);
  assert.equal(await m.s.sonner('verificateur'), false);
  assert.equal(m.appels.length, 2, 'réessayée tout de suite : le refus n’avait rien lancé');
  const juste = await monter();
  await juste.s.brancher('verificateur', URL_, JETON);
  await juste.s.sonner('verificateur');
  await juste.s.brancher('verificateur', URL_, JETON);
  assert.equal(await juste.s.sonner('verificateur'), false, 'rebranchée juste après un réveil : dix minutes quand même');
  for (const mauvaise of ['', null, 'https://exemple.fr/v1/claude_code/routines/trig_01ABCDEFGH/fire', URL_.replace('https', 'http'), `${URL_}?a=1`, URL_.replace('/fire', ''), URL_.replace('trig_01ABCDEFGH', '..')])
    assert.match(await m.s.brancher('verificateur', mauvaise, JETON), /adresse/);
  assert.match(await m.s.brancher('verificateur', URL_, 'sk-ant-api03-une-vraie-cle'), /jeton/);
  await m.s.debrancher('verificateur');
  assert.equal((await m.etat()).branchee, false);
  assert.equal(await readFile(m.fichier, 'utf8'), '{}');
});
