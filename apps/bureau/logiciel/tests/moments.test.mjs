import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Agenda, Sonnette, faitNuit, topo } from '../src/etat/moments.js';
import { completer } from '../src/etat/reglages.js';
import { verifierReglages } from '../src/etat/github.js';
import { calculer, demandes, lireCarte, lireRapport } from '../src/etat/lecture.js';

const fuseau = 'Europe/Paris';
const a = (h, m = 0) => Date.parse(`2026-12-29T${String(h - 1).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
const reglages = {
  fuseau, minutesSansNouvelles: 75, heuresDuTopo: [13],
  equipe: [
    { cle: 'dev', nom: 'Ada', poste: 'senior', signatures: ['senior'] },
    { cle: 'essai', nom: 'Bob', poste: 'testeur', signatures: ['testeur'], juge: true },
    { cle: 'verif', nom: 'Cléo', poste: 'vérificateur', signatures: ['vérificateur'], juge: true },
  ],
};
const etat = (maintenant, ...lignes) => calculer({
  cartes: [lireCarte('10-x.md', `---\nstatut: a-verifier\npour: senior\n---\n# 10 — Une tâche\n\n${lignes.join('\n')}`, { fuseau, maintenant })],
  rapport: { patron: 'Zoé', rubriques: [] },
}, reglages, maintenant);

test('ce qui est demandé : tout se voit, en entier', () => {
  for (const d of ['Aucune urgence, mais il me faut ton oui pour la clé.', 'Non bloquant : peux-tu brancher la webcam ?', 'Rien d’urgent. Il manque ton accord.', 'Rien pour l’instant, sauf ta voix.'])
    assert.equal(demandes(d).length, 1, d);
  for (const d of ['rien.', 'Rien', 'Aucune question.', 'Rien pour l’instant.', 'Rien d’urgent.', 'aucune', 'rien. Pour le topo, il cochera lui-même la case.', ''])
    assert.deepEqual(demandes(d), [], d);
  const long = `Regarder le compte${' et encore ceci'.repeat(40)}. Et : ta voix ; et une photo.`;
  const simple = (t) => t.replace(/\u00a0/g, ' ');
  assert.equal(simple(demandes(long)[0]), long);
  assert.equal(simple(lireRapport(`# R\n\n## Testeur\n\n- **À demander à Zoé** : ${long}\n`, { fuseau, maintenant: a(12) }).rubriques[0].questions[0]), long);
});

test('un fichier de réglages n’écrit que ce qui change', () => {
  const livres = JSON.parse(readFileSync(new URL('../reglages.json', import.meta.url)));
  const r = verifierReglages(completer(livres, { depot: { branche: 'autre' }, equipe: [{ cle: 'senior', nom: 'Ada' }] }));
  assert.deepEqual(r.depot, { ...livres.depot, branche: 'autre' });
  assert.equal(r.equipe.length, livres.equipe.length);
  assert.deepEqual(r.equipe[0], { ...livres.equipe[0], nom: 'Ada' });
  assert.equal(completer(livres, { equipe: [{ cle: 'neuf', nom: 'Eve', poste: 'essai' }] }).equipe.at(-1).nom, 'Eve');
  assert.deepEqual(completer(livres, { equipeSeule: true, equipe: [{ cle: 'jarvis', nom: 'Robo' }] }).equipe.map((p) => [p.nom, p.poste]), [['Robo', 'apprenti']]);
  for (const x of [null, [], 'x', 3]) assert.equal(completer(livres, x), livres);
  assert.throws(() => verifierReglages(completer(livres, { depot: 'x' })), /réglages/);
});

test('une carte change de mains : de qui à qui', () => {
  const p = (...l) => etat(a(12), ...l).passages.map((x) => `${x.de}>${x.a}`);
  assert.deepEqual(p('- 29/12, 11 h (senior) : à vérifier.'), ['dev>essai']);
  assert.deepEqual(p('- 29/12, 10 h (vérificateur) : à corriger. Raté.', '- 29/12, 11 h (senior) : à vérifier.'), ['dev>verif', 'verif>dev']);
  assert.deepEqual(p('- 29/12, 10 h (testeur) : à vérifier.', '- 29/12, 11 h (vérificateur) : à corriger. Raté.'), ['verif>essai', 'essai>verif']);
  assert.deepEqual(p('- 29/12, 11 h (senior) : je prends.', '- 29/12, 11 h 30 (testeur) : validée.'), []);
});

test('une réunion par passage, jamais rejouée ; à l’ouverture, seulement la toute dernière', () => {
  const un = '- 29/12, 10 h (senior) : à vérifier.';
  const deux = '- 29/12, 11 h 50 (testeur) : à corriger. La fenêtre se ferme.';
  const trois = '- 29/12, 12 h (senior) : à vérifier.';
  const g = new Agenda(reglages);
  assert.equal(g.prochaine(a(12)), null);
  g.suivre(etat(a(11, 55), un, deux), a(11, 55));
  assert.deepEqual(g.prochaine(a(11, 55)).qui, ['essai', 'dev'].slice(0, 1), 'le senior, sans nouvelles depuis deux heures, ne se lève pas');
  assert.equal(g.prochaine(a(11, 56)), null);
  g.suivre(etat(a(12, 2), un, deux, trois), a(12, 2));
  assert.deepEqual(g.prochaine(a(12, 2)).qui, ['dev', 'essai']);
  g.suivre(etat(a(12, 3), un, deux, trois), a(12, 3));
  assert.equal(g.prochaine(a(12, 3)), null);
  const tard = new Agenda(reglages);
  tard.suivre(etat(a(15), un, deux, trois), a(15));
  assert.equal(tard.prochaine(a(15)), null);
});

test('le topo : à son heure, une fois, avec ceux dont on a des nouvelles', () => {
  const l = ['- 29/12, 12 h 30 (senior) : une note.', '- 29/12, 12 h 40 (testeur) : une note.', '- 29/12, 9 h (vérificateur) : une note.'];
  assert.deepEqual(topo(etat(a(13, 2), ...l), reglages, a(13, 2)).qui, ['dev', 'essai']);
  assert.equal(topo(etat(a(13, 6), ...l), reglages, a(13, 6)), null);
  assert.equal(topo(etat(a(12, 59), ...l), reglages, a(12, 59)), null);
  assert.equal(topo(etat(a(13, 2), l[0]), reglages, a(13, 2)), null, 'pas de réunion tout seul');
  const g = new Agenda(reglages);
  g.suivre(etat(a(13, 1), ...l), a(13, 1));
  assert.equal(g.prochaine(a(13, 1)).genre, 'topo');
  assert.equal(g.prochaine(a(13, 2)), null);
});

test('la nuit', () => {
  const r = { fuseau, nuit: { de: 22, a: 7 } };
  assert.deepEqual([a(6, 59), a(7), a(21, 59), a(22)].map((t) => faitNuit(t, r)), [true, false, false, true]);
  assert.equal(faitNuit(a(23), { fuseau }), false);
});

test('le petit son : une fois par demande, même si le rapport est réécrit ou le bureau rouvert', () => {
  const m = new Map();
  const stockage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const de = (...textes) => ({ questions: textes.map((texte) => ({ qui: 'Testeur', texte })), enAttente: [] });
  const s = new Sonnette(stockage, 'x');
  const un = 'Regarder sur ton compte si le quota est épuisé, et quand il repart.';
  assert.equal(s.nouvelle(de()), false);
  assert.equal(s.nouvelle(de(un)), true);
  assert.equal(s.nouvelle(de(un)), true, 'pas encore entendue : pendant un jeu, elle attend');
  s.retenir(de(un));
  const rouvert = new Sonnette(stockage, 'x');
  assert.equal(rouvert.nouvelle(de('Regarder si le quota de ton compte est épuisé et quand il repart.')), false);
  assert.equal(rouvert.nouvelle(de(`${un} Prête aussi un quart d’heure de vraie voix.`)), true);
  const carte = { questions: [], enAttente: [{ id: '10a' }] };
  assert.equal(rouvert.nouvelle(carte), true);
  rouvert.retenir(carte);
  assert.equal(rouvert.nouvelle(carte), false);
});
