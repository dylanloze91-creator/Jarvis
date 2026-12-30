import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SourceGitHub, verifierReglages } from '../src/etat/github.js';
import { attente } from '../src/etat/rythme.js';
import { calculer } from '../src/etat/lecture.js';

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
      if (url.includes('/compare/')) {
        const [, avant] = /compare\/([0-9a-f]{40})\.\.\.claude\/equipe\?/.exec(url);
        if (avant === f.sha) return json({ status: 'identical', total_commits: 0, commits: [], files: [] });
        return json(f.compare ?? { status: 'diverged' });
      }
      if (url.includes('/git/ref/')) return json({ object: { sha: f.sha } });
      if (url.includes('/commits')) return json([{ sha: f.sha, commit: { message: 'Un envoi\n\nsuite', committer: { date: '2026-12-29T11:00:00Z' } } }]);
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
  assert.ok(g.demandes.at(-1).includes('/compare/'));
  // La branche a avancé : une demande aussi, et le fichier changé.
  g.sha = B;
  g.fichiers['taches/10-x.md'] = ['c2', '---\nstatut: validee\npour: senior\n---\n# 10 — X'];
  g.compare = { status: 'ahead', total_commits: 1, commits: [{ sha: B, parents: [{ sha: A }], commit: { message: '10 : validée', committer: { date: '2026-12-29T11:50:00Z' } } }], files: [{ filename: 'equipe/taches/10-x.md', sha: 'c2', status: 'modified' }, { filename: 'apps/x.js', sha: 'z', status: 'added' }] };
  g.demandes.length = 0;
  const e = await s.lire();
  assert.equal(e.cartes[0].statut, 'validee');
  assert.equal(e.commits[0].titre, '10 : validée');
  assert.equal(g.demandes.filter((u) => u.includes('api.')).length, 1);
  // la carte neuve, et son ancienne version
  assert.ok(g.demandes.filter((u) => u.includes('raw.')).every((u) => u.includes('10-x.md')));
});

test('une carte supprimée s’en va ; une branche réécrite se relit en entier', async () => {
  const g = faux();
  let h = H;
  const s = new SourceGitHub(reglages, { aller: g.aller, horloge: () => h });
  await s.lire();
  g.sha = B;
  const rapport = g.fichiers['taches/10-x.md'];
  delete g.fichiers['taches/10-x.md'];
  g.compare = { status: 'ahead', total_commits: 1, commits: [{ sha: B, parents: [{ sha: A }], commit: { message: 'x', committer: { date: '2026-12-29T11:50:00Z' } } }], files: [{ filename: 'equipe/taches/10-x.md', sha: 'c1', status: 'removed' }] };
  assert.equal((await s.lire()).cartes.length, 0);
  g.sha = 'c'.repeat(40);
  g.fichiers['taches/10-x.md'] = rapport;
  g.compare = null;
  h += 6 * 60_000; // les autres branches aussi
  assert.equal((await s.lire()).cartes.length, 1);
});

test('la lecture ralentit avant d’épuiser GitHub', () => {
  const min = 60_000;
  const t = (x) => attente({ minutes: 5, maintenant: H, regardee: true, ...x }) / min;
  assert.equal(t({}), 1.5);
  assert.equal(t({ regardee: false }), 5);
  assert.equal(t({ reste: 55, remise: H + 60 * min }), 60 / (45 / 1.3), 'une heure entière sans la dépasser');
  assert.equal(t({ reste: 40, remise: H + 20 * min }), 1.5);
  assert.equal(t({ reste: 5, remise: H + 20 * min }), 20, 'le reste est pour les autres programmes');
  assert.equal(t({ reste: 0, remise: H - 1 }), 1.5);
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

/** Un faux dépôt avec son histoire : chaque envoi est [heure, titre, carte]. */
function histoire(envois) {
  const f = { brutes: [], refuser: null };
  const sha = (i) => String(i + 1).padStart(40, 'c');
  const tete = envois.length - 1;
  f.aller = async (url) => {
    const json = (x) => new Response(JSON.stringify(x));
    if (url.includes('/activity')) return json([{ ref: 'refs/heads/claude/equipe', after: sha(tete), timestamp: new Date(H).toISOString(), activity_type: 'push' }]);
    if (url.includes('/commits?')) return json(envois.map(([t, titre], i) => ({ sha: sha(i), parents: [{ sha: sha(i - 1) }], commit: { message: titre, committer: { date: new Date(t).toISOString() } } })).reverse());
    if (url.includes('/git/trees')) return json({ tree: [{ path: 'taches/10c-x.md', sha: `c${tete}`, type: 'blob', size: 10 }] });
    const i = envois.findIndex((_, k) => url.includes(`/${sha(k)}/`));
    f.brutes.push(i);
    if (f.refuser && i !== tete) return new Response('', { status: f.refuser });
    return envois[i][2] === null ? new Response('', { status: 404 }) : new Response(envois[i][2]);
  };
  return f;
}
const h = (heure, m = 0) => Date.parse(`2026-12-29T${String(heure - 1).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
const carteA = (statut, ...lignes) => `---\nstatut: ${statut}\npour: senior\n---\n# 10c — X\n\n${lignes.join('\n')}\n`;
const lireEtat = async (f, options = {}) => {
  const s = new SourceGitHub(reglages, { aller: f.aller, horloge: () => H, ...options });
  return calculer(await s.lire(), reglages, H);
};

test('une carte renvoyée se voit, quels que soient les mots de la ligne', async () => {
  const rendue = '- 29/12, 11 h 00 (senior) : tout est prêt de mon côté.';
  for (const dit of ['**examen fait : 11 sur 20, il en fallait 16. À corriger.**', 'réunie, vraie fenêtre, fausse webcam : **à corriger**.', 'zut, la fenêtre se ferme.', 'bon, sauf le bouton.']) {
    const f = histoire([
      [h(10), 'début', carteA('en-cours')], [h(11), '10c prête', carteA('a-verifier', rendue)],
      [h(12, 1), 'essai', carteA('a-corriger', rendue, `- 29/12, 12 h 00 (testeur) : ${dit}`)],
    ]);
    const e = await lireEtat(f);
    assert.deepEqual(e.echanges.map((x) => [x.cle, x.genre, x.t]), [['testeur', 'renvoyee', h(12)], ['senior', 'rendue', h(11)]], dit);
    assert.deepEqual(e.passages.map((p) => `${p.de}>${p.a}`), ['testeur>senior', 'senior>testeur'], dit);
  }
});

test('un changement de statut sans un mot se voit aussi ; une heure écrite en avance ne le cache pas', async () => {
  const muet = await lireEtat(histoire([[h(10), 'début', carteA('a-verifier')], [h(12), '10c', carteA('a-corriger')]]));
  assert.deepEqual(muet.echanges.map((x) => [x.cle, x.genre, x.t]), [[null, 'renvoyee', h(12)]]);
  const avance = await lireEtat(histoire([[h(10), 'début', carteA('a-verifier')], [h(11, 55), 'essai', carteA('a-corriger', '- 29/12, 11 h 58 (testeur) : zut.')], [h(11, 57), 'autre', carteA('a-corriger', '- 29/12, 11 h 58 (testeur) : zut.')]]));
  assert.deepEqual(avance.echanges.map((x) => [x.cle, x.genre]), [['testeur', 'renvoyee']]);
});

test('les anciennes versions se lisent une fois, et leur refus n’empêche rien', async () => {
  const l = '- 29/12, 12 h 00 (testeur) : à corriger. Raté.';
  const f = histoire([[h(9), 'rien', null], [h(10), 'début', carteA('a-verifier')], [h(12, 1), 'essai', carteA('a-corriger', l)]]);
  const stockage = memoire();
  await lireEtat(f, { stockage });
  const n = f.brutes.length;
  assert.equal((await lireEtat(f, { stockage })).echanges.length, 1);
  assert.equal(f.brutes.length, n);
  for (const refuser of [429, 500]) assert.equal((await lireEtat({ ...f, aller: ((g) => ((g.refuser = refuser), g.aller))(f) })).echanges[0].genre, 'renvoyee');
});
