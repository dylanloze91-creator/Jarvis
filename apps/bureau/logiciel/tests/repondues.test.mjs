/** « J'ai répondu » : la demande part de l'écran, et ne revient que si elle change vraiment. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { calculer, lireCarte, lireRapport } from '../src/etat/lecture.js';
import { Repondues } from '../src/etat/repondues.js';

const maintenant = Date.UTC(2026, 11, 29, 12);
const fuseau = 'UTC';
const reglages = { fuseau, minutesSansNouvelles: 75, equipe: [{ cle: 'dev', nom: 'A', poste: 'senior', signatures: ['senior'] }, { cle: 'essai', nom: 'B', poste: 'testeur', signatures: ['testeur'] }] };
const memoire = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};
const lu = (demandes, cartes = []) => calculer({
  rapport: lireRapport(Object.entries(demandes).map(([qui, x]) => `## ${qui}\n\nÉcrit le 29/12, 11 h 00.\n\n- **À demander à Camille** : ${x}\n`).join('\n'), { fuseau, maintenant }), cartes,
}, reglages, maintenant);
const textes = (e) => e.questions.map((q) => q.texte);
const UN = 'Ton oui pour publier la version 5.0.86.';

test('répondue, elle quitte la liste, l’étiquette et la fiche, et le bureau rouvert s’en souvient', () => {
  const s = memoire();
  const r = new Repondues(s, 'x');
  const e = lu({ Senior: `1. ${UN} 2. Une photo de la carte.`, Testeur: 'Un quart d’heure de voix.' });
  assert.equal(e.questions.length, 3);
  r.repondre(e.questions[0]);
  for (const x of [r, new Repondues(s, 'x')]) {
    const apres = x.retirer(e);
    assert.deepEqual(textes(apres), ['Une photo de la carte.', 'Un quart d’heure de voix.']);
    assert.deepEqual(apres.personnes.map((p) => p.questions.length), [1, 1]);
  }
  assert.equal(e.questions.length, 3, 'l’état lu n’est pas abîmé');
  r.remettre(r.liste[0]);
  assert.equal(r.retirer(e).questions.length, 3, 'un clic de trop se rattrape');
});

test('le rapport réécrit sans rien changer ne la ramène pas ; un mot nouveau, si', () => {
  const revient = (avant, puis) => {
    const r = new Repondues(null, 'x');
    for (const q of lu({ Senior: avant }).questions) r.repondre(q);
    const e = lu({ Senior: puis });
    r.suivre(e);
    return r.retirer(e).questions.length > 0;
  };
  for (const [a, b] of [
    [UN, UN], [UN, '**Ton oui**, pour publier la version 5.0.86 !'], [`${UN} Une photo de la carte.`, `Une photo de la carte. ${UN}`], [`${UN} Une photo de la carte.`, UN],
    [`1. ${UN} 2. Une photo de la carte.`, `${UN} Une photo de la carte.`],
  ]) assert.equal(revient(a, b), false, b);
  for (const [a, b] of [
    [UN, 'Ton oui pour publier la version 5.0.87.'], [UN, 'Publier ?'], [UN, `${UN} Et ta clé.`], ['Ne publie pas la version 5.', 'Publie la version 5.'],
    ['Brancher la webcam du bureau.', 'Brancher la webcam du salon.'],
  ]) assert.equal(revient(a, b), true, b);
});

test('chez un autre, la même phrase est une autre demande', () => {
  const r = new Repondues(null, 'x');
  const e = lu({ Senior: UN, Testeur: UN });
  r.repondre(e.questions[0]);
  assert.deepEqual(r.retirer(e).questions.map((q) => q.qui), ['Testeur']);
});

test('enlevée du rapport puis reposée, elle revient ; un rapport mal lu n’oublie rien', () => {
  const r = new Repondues(null, 'x');
  const e = lu({ Senior: UN });
  r.repondre(e.questions[0]);
  r.suivre(lu({ Testeur: 'rien.' }));
  assert.equal(r.retirer(e).questions.length, 0, 'sa rubrique manque : on ne sait pas');
  r.suivre(lu({ Senior: 'rien.' }));
  assert.equal(r.liste.length, 0);
  assert.equal(r.retirer(e).questions.length, 1);
});

test('une carte qui attend un oui : pareil, jusqu’à une nouvelle question', () => {
  const carte = (heure, statut = 'attend-dylan') => lireCarte('10-essai.md', `---\nstatut: ${statut}\npour: senior\n---\n\n# 10 — Essai\n\n- 29/12, ${heure} (senior) : attend Camille. Ton oui.\n`, { fuseau, maintenant });
  const r = new Repondues(null, 'x');
  const e = lu({ Senior: 'rien.' }, [carte('9 h')]);
  assert.equal(e.enAttente.length, 1);
  r.repondre(e.enAttente[0]);
  r.suivre(e);
  assert.equal(r.retirer(e).enAttente.length, 0);
  assert.equal(r.retirer(lu({ Senior: 'rien.' }, [carte('10 h')])).enAttente.length, 1, 'elle demande autre chose');
  r.suivre(lu({ Senior: 'rien.' }, [carte('9 h', 'en-cours')]));
  assert.equal(r.liste.length, 0);
});

test('une mémoire abîmée ne casse rien', () => {
  for (const x of ['{', '{}', '[null,3,{"qui":1}]']) assert.deepEqual(new Repondues({ getItem: () => x, setItem() {} }, 'x').liste, []);
});
