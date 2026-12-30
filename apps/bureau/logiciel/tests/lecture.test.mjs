import assert from 'node:assert/strict';
import test from 'node:test';
import { auteurDeBranche, calculer, court, duree, genre, instant, lireCarte, lireRapport, phraseDeNouvelle } from '../src/etat/lecture.js';

const fuseau = 'Europe/Paris';
const maintenant = Date.parse('2026-12-29T12:00:00Z'); // 13 h
const contexte = { fuseau, maintenant };
const a = (h, m = 0) => Date.parse(`2026-12-29T${String(h - 1).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);

const reglages = {
  fuseau, minutesSansNouvelles: 75,
  equipe: [
    { cle: 'dev', nom: 'Ada', poste: 'senior', signatures: ['senior'], branches: ['equipe-*'] },
    { cle: 'essai', nom: 'Bob', poste: 'testeur', signatures: ['testeur'] },
    { cle: 'verif', nom: 'Cléo', poste: 'vérificateur', signatures: ['vérificateur'] },
    { cle: 'robot', nom: 'Robo', poste: 'apprenti', signatures: ['apprenti'], modele: 'Modèle 9' },
    { cle: 'chef', nom: 'Chef', poste: 'place libre', allure: 'vide', signatures: [] },
    { cle: 'autre', nom: 'Dan', poste: 'bureau 3D', signatures: ['bureau'], branches: ['equipe-13*'] },
  ],
};
const carte = (fichier, statut, pour, journal = '', tete = '') =>
  lireCarte(fichier, `---\nstatut: ${statut}\npour: ${pour}\n${tete}---\n\n# ${fichier.split('-')[0]} — Une tâche (essai)\n\n## Journal\n${journal}`, contexte);
const vide = { patron: null, rubriques: [] };
const qui = (etat, cle) => etat.personnes.find((p) => p.cle === cle);

test('les heures : été, hiver, et la bonne année', () => {
  assert.equal(instant(29, 12, 12, 48, fuseau, maintenant), a(12, 48));
  assert.equal(instant(1, 7, 12, 0, fuseau, maintenant), Date.parse('2026-07-01T10:00:00Z'));
  assert.equal(instant(31, 12, 23, 0, fuseau, Date.parse('2027-01-01T08:00:00Z')), Date.parse('2026-12-31T22:00:00Z'));
});

test('toutes les façons d’écrire une ligne de journal', () => {
  const c = carte('10c-x.md', 'en-cours', 'senior', [
    '- 29/12, 11 h 35 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `07e4da78`. Tout passe.',
    '- 29/12 12 h 50 (bureau, cloud) : pris. Branche `equipe-13-bureau`.',
    '- 28/12, senior. **À vérifier** (`e1c6fd2`).',
    '- 28/12, testeur : **validée**. Vrai modèle.',
    '- 29/12, 11 h (testeur) : **à corriger.** Trois ratés.',
    '- une idée sans date',
    '- 45/12, 11 h (testeur) : impossible',
  ].join('\n'));
  assert.deepEqual(c.journal.map((l) => [l.qui, l.genre, l.precis]), [
    ['vérificateur', 'bonne', true], ['bureau', 'prise', true], ['senior', 'rendue', false], ['testeur', 'validee', false], ['testeur', 'renvoyee', true],
  ]);
  assert.equal(c.journal[0].texte, 'Tout passe.');
  assert.equal(c.journal[4].t, a(11));
});

test('un fichier qui n’est pas une carte est ignoré', () => {
  assert.equal(lireCarte('README.md', 'x', contexte), null);
  assert.equal(lireCarte('10-x.md', 'pas d’en-tête', contexte), null);
});

test('raconter n’est pas annoncer', () => {
  assert.equal(genre('relecture : un point à vérifier et corriger'), 'note');
  assert.equal(genre('la branche ne démarrait pas, corrigée depuis'), 'note');
  assert.equal(genre('**avis avant le troisième examen**'), 'note');
});

test('un refus montre sa raison, pas la méthode d’essai', () => {
  const texte = (j) => carte('10-x.md', 'a-corriger', 'senior', j).journal[0].texte;
  assert.equal(texte('- 29/12, 11 h (testeur) : **à corriger.** Essayé avec un faux modèle.\n  - Fait : ceci.\n  - Obtenu : la fenêtre se ferme.'), 'La fenêtre se ferme.');
  assert.equal(texte('- 29/12, 11 h (testeur) : à corriger. Essayé.\n\n  | Fait | Obtenu | Attendu |\n  | --- | --- | --- |\n  | clic | rien ne part | ça part |'), 'Rien ne part');
  assert.equal(texte('- 29/12, 11 h (testeur) : à corriger. Essayé.\n\n  | Tapé | Sorti |\n  | --- | --- |\n  | clic | tout part |'), 'Tout part');
  assert.equal(texte('- 29/12, 11 h (testeur) : **à corriger**, bien mieux. Banc, dix rapports.\n  - **Réglé** : ceci.\n  - **Inventé, trois sur dix** :'), 'Inventé, trois sur dix');
  assert.equal(texte('- 29/12, 11 h (testeur) : à corriger. Essayé hier.'), 'La raison est détaillée sur la carte.');
  assert.equal(texte('- 29/12, 11 h (testeur) : **à corriger.** Deuxième examen, vingt questions. **11 bonnes sur 20.**\n- 29/12, 12 h (senior) : pris\n  - Obtenu : autre ligne'), '11 bonnes sur 20.');
});

test('le rapport : questions au patron, « rien » n’en est pas une', () => {
  const r = lireRapport('# R\n\n## Senior\n\nÉcrit le 29/12, 12 h 06.\n\n- **Rendu** : le topo.\n- **À demander à Zoé** : rien. Elle cochera la case.\n\n## Testeur\n\nÉcrit le 29/12, 12 h 28.\n\n- **À demander à Zoé** : 1. Une photo ? 2. Le son ?\n', contexte);
  assert.equal(r.patron, 'Zoé');
  assert.equal(r.rubriques[0].ecrit, a(12, 6));
  assert.deepEqual(r.rubriques.map((x) => x.questions.length), [0, 2], '« rien. Elle cochera la case. » n’attend personne');
  assert.deepEqual(r.rubriques[0].points.find((x) => x.etiquette === 'À savoir'), { etiquette: 'À savoir', texte: 'Elle cochera la case.' }, 'et se lit quand même');
});

test('sans nouvelles, il ne « travaille » jamais', () => {
  const c = [carte('10-x.md', 'en-cours', 'senior', '- 29/12, 9 h (senior) : je prends la carte.')];
  const p = qui(calculer({ cartes: c, rapport: vide }, reglages, maintenant), 'dev');
  assert.equal(p.tache.id, '10');
  assert.equal(p.frais, false);
  assert.equal(phraseDeNouvelle(p, maintenant), 'pas de nouvelles depuis 4 h');
  const muet = qui(calculer({ cartes: c, rapport: vide }, reglages, maintenant), 'essai');
  assert.equal(phraseDeNouvelle(muet, maintenant), 'aucune nouvelle');
  assert.equal(muet.frais, false);
});

test('plusieurs cartes en cours : celle qui a bougé en dernier, par le journal, un envoi ou une branche', () => {
  const cartes = [
    carte('08a-x.md', 'en-cours', 'senior', '- 29/12, 11 h (senior) : je prends.'),
    carte('08b-y.md', 'en-cours', 'senior'),
    carte('10c-z.md', 'en-cours', 'senior', '- 29/12, 10 h (senior) : je prends.'),
  ];
  const tache = (plus) => qui(calculer({ cartes, rapport: vide, ...plus }, reglages, maintenant), 'dev').tache.id;
  assert.equal(tache({}), '08a');
  assert.equal(tache({ commits: [{ t: a(12), titre: '10c : reprise' }] }), '10c');
  assert.equal(tache({ envois: [{ t: a(12, 30), branche: 'equipe-08b-couleurs' }] }), '08b');
});

test('le vérificateur : sa tâche est la dernière prise, et finie elle disparaît', () => {
  const pris = '- 29/12, 12 h 09 (vérificateur) : je prends la carte.';
  const etat = (j) => qui(calculer({ cartes: [carte('11c-x.md', 'a-verifier', 'testeur', j)], rapport: vide }, reglages, maintenant), 'verif');
  assert.equal(etat(pris).tache.id, '11c');
  assert.equal(etat(`${pris}\n- 29/12, 12 h 23 (vérificateur) : bon.`).tache, null);
  assert.equal(etat(`${pris}\n- 29/12, 12 h 23 (testeur) : bon.`).tache.id, '11c', 'l’avis d’un autre ne la lui retire pas');
  assert.equal(etat(`${pris}\n- 29/12, 12 h 23 (testeur) : à corriger. Raté.`).tache, null, 'elle a changé de mains');
  const autre = carte('03g-y.md', 'validee', 'senior', '- 29/12, 12 h 20 (vérificateur) : validée.');
  const p = qui(calculer({ cartes: [carte('11c-x.md', 'a-verifier', 'testeur', pris), carte('03r-z.md', 'a-verifier', 'testeur', pris), autre], rapport: vide }, reglages, maintenant), 'verif');
  assert.deepEqual([p.tache.id, ...p.autres.map((x) => x.id)], ['11c', '03r'], 'écrire sur une autre carte non plus');
});

test('l’apprenti : ce que le rapport dit de lui, sous son nom, jamais celui du modèle', () => {
  const rapport = lireRapport("# R\n\n## Testeur\n\nÉcrit le 29/12, 12 h 28.\n\n- **Modèle 9, l'apprenti** : 2 missions. Modèle 9 recommence.\n", contexte);
  const etat = calculer({ cartes: [carte('03c-x.md', 'en-cours', 'testeur', '', 'missions: 2/8\n')], rapport }, reglages, maintenant);
  const p = qui(etat, 'robot');
  assert.equal(p.derniere.t, a(12, 28));
  assert.deepEqual(p.missions, { faites: 2, prevues: 8 });
  assert.equal(p.points[0].texte, '2 missions. Robo recommence.');
  assert.equal(p.rapportePar, 'Testeur');
});

test('les échanges : dans l’ordre, une seule fois, sans les simples notes', () => {
  const j = '- 29/12, 12 h 28 (testeur) : **validée**, fusionnée.\n- 29/12, 12 h 30 (testeur) : une remarque.';
  const etat = calculer({
    cartes: [carte('03e-x.md', 'validee', 'testeur', j), carte('03f-y.md', 'validee', 'testeur', j), carte('10-z.md', 'attend-zoe', 'senior', '- 29/12, 12 h 40 (senior) : à vérifier.')],
    rapport: vide,
  }, reglages, maintenant);
  assert.deepEqual(etat.echanges.map((x) => [x.cle, x.genre, x.cartes.join()]), [['dev', 'rendue', '10'], ['essai', 'validee', '03e,03f']]);
  assert.deepEqual(etat.enAttente.map((c) => c.id), ['10']);
});

test('une branche revient au motif le plus précis', () => {
  assert.equal(auteurDeBranche('equipe-13-bureau', reglages.equipe), 'autre');
  assert.equal(auteurDeBranche('equipe-10c-x', reglages.equipe), 'dev');
  assert.equal(auteurDeBranche('main', reglages.equipe), null);
});

test('textes courts et durées', () => {
  assert.ok(court('mot '.repeat(200)).length <= 171);
  assert.equal(court('**Bon** : voir [la carte](https://x.y) (`5cc660cc`).'), 'Bon\u00a0: voir la carte.');
  assert.equal(court('Contrôles sur `6f54c674`. Prends plutôt `c677766a`.'), 'Contrôles. Prends plutôt c677766a.');
  assert.deepEqual([12, 60, 130, 1440, 4000].map((m) => duree(m * 60_000)), ['12 min', '1 h', '2 h 10', '1 jour', '2 jours']);
});

test('entre deux réveils il dort ; deux réveils manqués avec une carte qui l’attend se signalent', () => {
  const r = { ...reglages, equipe: [...reglages.equipe, { cle: 'corr', nom: 'Max', poste: 'correcteur', signatures: ['correcteur'], reveil: { minute: 32 } }] };
  const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { timeZone: fuseau, hour: 'numeric', minute: '2-digit' }).replace(':', ' h ');
  const phrase = (...cartes) => {
    const p = qui(calculer({ cartes, rapport: vide }, r, maintenant), 'corr');
    return phraseDeNouvelle(p, maintenant, heure);
  };
  const fini = '- 29/12, 9 h 40 (correcteur) : à vérifier.';
  assert.equal(phrase(carte('10-x.md', 'validee', 'testeur', fini)), 'dort, revient vers 13 h 32');
  assert.equal(phrase(), 'dort, revient vers 13 h 32', 'jamais rien écrit, rien ne l’attend');
  const attend = (h) => carte('11-y.md', 'a-corriger', 'correcteur', `- 29/12, ${h} (testeur) : à corriger. Raté.`);
  assert.equal(phrase(attend('12 h 40')), 'dort, revient vers 13 h 32');
  assert.equal(phrase(attend('10 h 40')), 'attendu depuis 11 h 32');
  assert.equal(phrase(attend('10 h 40'), carte('12-z.md', 'validee', 'testeur', '- 29/12, 11 h 40 (correcteur) : une note.')), 'dort, revient vers 13 h 32', 'un seul réveil passé');
  assert.equal(phrase(carte('13-w.md', 'en-cours', 'correcteur', '- 29/12, 9 h 40 (correcteur) : je prends.')), 'pas de nouvelles depuis 3 h 20', 'au milieu d’une tâche, ce n’est pas du sommeil');
});

test('un renvoi va à celui que la carte nomme ; un poste inconnu se voit', () => {
  const j = '- 29/12, 11 h (senior) : à vérifier.\n- 29/12, 12 h (testeur) : à corriger. Raté.';
  const vers = (pour) => calculer({ cartes: [carte('10-x.md', 'a-corriger', pour, j, 'auteur: senior\n')], rapport: vide }, reglages, maintenant).passages[0].a;
  assert.equal(vers('bureau'), 'autre');
  assert.equal(vers('senior'), 'dev');
  const rapport = lireRapport('# R\n\n## Dessinateur\n\nÉcrit le 29/12, 12 h 06.\n\n- **À demander à Zoé** : une photo.\n\n## Senior\n\n', contexte);
  const etat = calculer({ cartes: [carte('10-x.md', 'a-faire', 'dessinateur'), carte('11-x.md', 'a-faire', 'senior')], rapport }, reglages, maintenant);
  assert.deepEqual(etat.inconnus, [{ nom: 'Dessinateur', ecrit: a(12, 6), cartes: ['10'] }]);
  assert.equal(etat.questions[0].texte, 'Une photo.');
});
