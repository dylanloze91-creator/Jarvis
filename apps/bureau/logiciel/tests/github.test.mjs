import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SourceGitHub, verifierReglages } from '../src/etat/github.js';

const livres = JSON.parse(readFileSync(new URL('../reglages.json', import.meta.url)));
const reglages = verifierReglages(livres);
const H = Date.parse('2026-12-29T12:00:00Z');
const A = 'a'.repeat(40);
const B = 'b'.repeat(40);

/** Un faux GitHub : une branche, deux fichiers. */
function faux() {
  const f = {
    sha: A, panne: null, demandes: [],
    fichiers: { 'RAPPORT.md': ['r1', '# R'], 'taches/10-x.md': ['c1', '---\nstatut: a-faire\npour: senior\n---\n# 10 — X'], '../../secret': ['s', 'non'], 'taches/photo.png': ['p', ''] },
    aller: async (url, options) => {
      f.demandes.push(url);
      assert.equal(options.credentials, 'omit');
      assert.equal(options.headers, undefined);
      if (f.panne) return f.panne();
      const json = (x) => new Response(JSON.stringify(x));
      if (url.includes('/activity')) return json([
        { ref: 'refs/heads/claude/equipe', after: f.sha, timestamp: '2026-12-29T11:00:00Z', activity_type: 'push' },
        { ref: 'refs/heads/claude/equipe-10-x', after: B, timestamp: '2026-12-29T11:30:00Z', activity_type: 'push' },
        { ref: 'refs/heads/claude/equipe-10-x', after: A, timestamp: '2026-12-29T10:30:00Z', activity_type: 'push' },
      ]);
      if (url.includes('/commits')) return json([{ commit: { message: 'Un envoi\n\nsuite', committer: { date: '2026-12-29T11:00:00Z' } } }]);
      if (url.includes('/git/trees')) return json({ tree: Object.entries(f.fichiers).map(([path, [sha]]) => ({ path, sha, type: 'blob', size: 10 })) });
      const chemin = url.split(`/${f.sha}/equipe/`)[1];
      return new Response(f.fichiers[chemin][1]);
    },
  };
  return f;
}
const memoire = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m };
};

test('ne relit que ce qui a changé, et une seule demande quand rien ne bouge', async () => {
  const g = faux();
  const s = new SourceGitHub(reglages, { aller: g.aller, horloge: () => H });
  const d = await s.lire();
  assert.equal(d.cartes.length, 1);
  assert.deepEqual(d.envois, [{ t: H - 30 * 60_000, branche: 'claude/equipe-10-x' }]);
  assert.equal(g.demandes.length, 5);
  assert.ok(g.demandes.every((u) => !u.includes('secret') && !u.includes('photo')));
  await s.lire();
  assert.equal(g.demandes.length, 6);
  g.sha = B;
  g.fichiers['taches/10-x.md'] = ['c2', '---\nstatut: validee\npour: senior\n---\n# 10 — X'];
  g.demandes.length = 0;
  assert.equal((await s.lire()).cartes[0].statut, 'validee');
  assert.equal(g.demandes.filter((u) => u.includes('raw.')).length, 1);
});

test('rouvert sans Internet : le dernier état connu, avec son heure', async () => {
  const g = faux();
  const stockage = memoire();
  await new SourceGitHub(reglages, { aller: g.aller, stockage, horloge: () => H }).lire();
  g.panne = () => { throw new TypeError('coupé'); };
  const s = new SourceGitHub(reglages, { aller: g.aller, stockage, horloge: () => H + 1 });
  await assert.rejects(s.lire(), /Internet coupé/);
  assert.equal(s.donnees().luA, H);
  assert.equal(s.donnees().cartes.length, 1);
});

test('une lecture coupée au milieu ne change rien', async () => {
  const g = faux();
  const s = new SourceGitHub(reglages, { aller: g.aller, horloge: () => H });
  await s.lire();
  g.sha = B;
  g.fichiers['taches/10-x.md'] = ['c2', 'x'];
  const normal = g.aller;
  s.aller = (u, o) => (u.includes('raw.') ? Promise.resolve(new Response('', { status: 500 })) : normal(u, o));
  await assert.rejects(s.lire(), /erreur \(500\)/);
  assert.equal(s.memoire.sha, A);
  assert.equal(s.donnees().cartes[0].statut, 'a-faire');
});

test('la limite de GitHub donne l’heure de reprise, une mémoire abîmée se relit', async () => {
  const g = faux();
  const stockage = { getItem: () => '{abîmé', setItem() {} };
  const s = new SourceGitHub(reglages, { aller: g.aller, stockage, horloge: () => H });
  assert.equal(s.donnees(), null);
  g.panne = () => new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String((H + 600_000) / 1000) } });
  await assert.rejects(s.lire(), (e) => e.reprise === H + 600_000);
});

test('sans la liste des envois, les cartes se lisent quand même', async () => {
  const g = faux();
  const aller = async (u, o) => {
    if (u.includes('/activity')) return new Response('', { status: 403 });
    if (u.includes('/git/ref/')) return new Response(JSON.stringify({ object: { sha: A } }));
    return g.aller(u, o);
  };
  const d = await new SourceGitHub(reglages, { aller, horloge: () => H }).lire();
  assert.equal(d.cartes.length, 1);
  assert.deepEqual(d.envois, []);
});

test('des réglages faux sont refusés avec une phrase', () => {
  for (const depot of [{}, { ...livres.depot, nom: '../x' }, { ...livres.depot, branche: 'a/../../b' }, { ...livres.depot, proprietaire: 'x?y' }])
    assert.throws(() => verifierReglages({ ...livres, depot }), /réglages/);
  assert.throws(() => verifierReglages({ ...livres, fuseau: 'Lune/Mer' }), /fuseau/);
  assert.equal(verifierReglages({ ...livres, minutesEntreLectures: 0.01 }).minutesEntreLectures, 3);
});
