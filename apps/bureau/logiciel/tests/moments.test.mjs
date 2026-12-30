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

const simple = (t) => t.replace(/\u00a0/g, ' ');
test('ce qui est demandé : tout se voit, en entier', () => {
  for (const d of ['Aucune urgence, mais il me faut ton oui pour la clé.', 'Non bloquant : peux-tu brancher la webcam ?', 'Rien d’urgent. Il manque ton accord.', 'Rien pour l’instant, sauf ta voix.',
    'Rien. Juste brancher la webcam.', 'Rien, sauf brancher la webcam.', 'Non, mais regarde la photo.', 'Rien. Brancher la webcam du salon.', 'Rien d’urgent : tu peux ouvrir la porte ?', 'Rien (à part la photo)'])
    assert.deepEqual(demandes(d).map(simple), [d.charAt(0).toUpperCase() + d.slice(1)], d);
  for (const d of ['rien.', 'Rien', 'Aucune question.', 'Rien pour l’instant.', 'Rien d’urgent.', 'aucune', 'Rien. Aucune question.', '**Rien** de nouveau.', '—', '',
    // une remarque n'attend personne
    'rien. Pour le topo, il cochera lui-même la case.', 'rien. (Responsable, 30/12, 9 h 05 : il a répondu, 1 mm.)', 'rien. (Holo desk : tu as choisi, la pièce tournera plus que ta main.)'])
    assert.deepEqual(demandes(d), [], d);
  const long = `Regarder le compte${' et encore ceci'.repeat(40)}. Et : ta voix ; et une photo.`;
  assert.equal(simple(demandes(long)[0]), long);
  assert.equal(simple(lireRapport(`# R\n\n## Testeur\n\n- **À demander à Zoé** : ${long}\n`, { fuseau, maintenant: a(12) }).rubriques[0].questions[0]), long);
});

test('ni un numéro, ni la mise en forme ne font disparaître une demande', () => {
  assert.deepEqual(demandes('Ton oui pour la version 5. Et pour fusionner (1a2b3c4d).').map(simple), ['Ton oui pour la version 5. Et pour fusionner (1a2b3c4d).']);
  assert.deepEqual(demandes('1. Une photo du lot 2 ? 2. Le son ? 3. La clé'), ['Une photo du lot 2\u00a0?', 'Le son\u00a0?', 'La clé']);
  for (const l of ['- **À demander à Zoé** : la photo.', '- **À demander à Zoé :** la photo.', '- À demander à Zoé : la photo.', '**À demander à Zoé** : la photo.', '* **À demander à Zoé** (15 h) : la photo.', '- **À demander à Zoé** :\n  - la photo.', '### À demander à Zoé\n\nLa photo.']) {
    const r = lireRapport(`# R\n\n## Testeur\n\n- **Bon** : ceci.\n${l}\n- **À savoir** : cela.\n`, { fuseau, maintenant: a(12) });
    assert.equal(r.patron, 'Zoé', l);
    assert.equal(r.rubriques[0].questions.length, 1, l);
    assert.match(r.rubriques[0].questions[0], /la photo/i, l);
    assert.equal(r.rubriques[0].points[0].etiquette, 'Bon');
  }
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

test('le petit son : un seul mot nouveau fait une autre demande', () => {
  const de = (...textes) => ({ rubriques: ['Testeur'], questions: textes.map((texte) => ({ qui: 'Testeur', texte })), enAttente: [] });
  const apres = (avant, ...suite) => {
    const s = new Sonnette(null, 'x');
    s.retenir(de(...[avant].flat()));
    return s.nouvelle(de(...suite));
  };
  for (const [avant, puis] of [
    ['Ton oui pour publier la version 5.0.86.', 'Ton oui pour publier la version 5.0.87.'],
    ['Brancher la webcam du bureau.', 'Brancher la webcam du salon.'],
    ['Fusionner la carte 11c.', 'Fusionner la carte 13.'],
    ['Ton oui pour le lot A.', 'Ton oui pour le lot B.'],
    ['Ton oui pour fusionner 1a2b3c4d.', 'Ton oui pour fusionner 5e6f7a8b.'],
    ['Ton avis sur la voix.', 'Ton avis sur le son.'],
    ['Ne publie pas la version 5.', 'Publie la version 5.'],
    [['Fusionner la carte 11c.', 'Publier la carte 13.'], 'Fusionner la carte 13.'],
    ['Regarder sur ton compte si le quota est épuisé. Une photo.', 'Inutile de regarder ton compte. Un oui écrit pour reprendre ta clé. Une photo.'],
  ]) assert.equal(apres(avant, puis), true, puis);
  for (const [avant, puis] of [
    ['Ton oui pour publier la version 5.0.86.', 'ton oui, pour publier la version 5.0.86'],
    ['Brancher la webcam du bureau et du salon.', 'Brancher la webcam du salon.'],
    [['Une photo.', 'Ta voix.'], 'Ta voix. Une photo.'],
  ]) assert.equal(apres(avant, puis), false, puis);
});

test('le petit son : une demande réglée puis reposée sonne de nouveau ; un rapport mal lu n’oublie rien', () => {
  const s = new Sonnette(null, 'x');
  const oui = { rubriques: ['Testeur'], questions: [{ qui: 'Testeur', texte: 'Ton oui pour fusionner.' }], enAttente: [] };
  s.retenir(oui);
  s.retenir({ rubriques: [], questions: [], enAttente: [] });
  assert.equal(s.nouvelle(oui), false);
  s.retenir({ rubriques: ['Testeur'], questions: [], enAttente: [] });
  assert.equal(s.nouvelle(oui), true);
  const carte = (depuis) => ({ questions: [], enAttente: [{ id: '10', depuis }] });
  s.retenir(carte(1));
  assert.equal(s.nouvelle(carte(1)), false);
  assert.equal(s.nouvelle(carte(2)), true, 'une seconde question sur la même carte');
});
