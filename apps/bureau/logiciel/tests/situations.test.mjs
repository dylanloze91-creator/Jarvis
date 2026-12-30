/**
 * Dix situations sur un faux dépôt, du fichier à l'étiquette et à la notification (carte 13h) : au travail, fini, fini à
 * plusieurs, réveil sans rien, attente répondue ici, répondue ailleurs, plus tard, annulée, abonnement épuisé, jeu.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Fins } from '../src/etat/fins.js';
import { calculer, lireCarte, lireRapport } from '../src/etat/lecture.js';
import { Repondues } from '../src/etat/repondues.js';
import { appeler, designer, finDe, phraseFin, premierePhrase, situation } from '../src/etat/situation.js';

const fuseau = 'UTC';
const a = (h, m = 0) => Date.UTC(2026, 11, 30, h, m);
const equipe = [
  { cle: 'dev', nom: 'Claude', poste: 'senior', signatures: ['senior'] },
  { cle: 'essai', nom: 'Claude', poste: 'testeur', signatures: ['testeur'], juge: true },
  { cle: 'verif', cloud: true, nom: 'Claude', poste: 'vérificateur', signatures: ['vérificateur'], juge: true, reveil: { minute: 2 } },
  { cle: 'robot', nom: 'Robo', poste: 'apprenti', signatures: ['apprenti'] },
];
const reglages = { fuseau, minutesSansNouvelles: 75, equipe };
const heure = (t) => `${new Date(t).getUTCHours()} h ${String(new Date(t).getUTCMinutes()).padStart(2, '0')}`;
const memoire = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

/** Le bureau sans sa fenêtre : ce qu'il lit, ce qu'il montre, ce qu'il annonce. */
class Bureau {
  constructor(stockage = memoire()) {
    Object.assign(this, { stockage, cartes: {}, rapport: {}, gens: {}, dites: [], jeu: false, lu: 0 });
    this.ouvrir();
  }
  ouvrir() {
    this.fins = new Fins(this.stockage, 'x');
    this.repondues = new Repondues(this.stockage, 'x');
    this.lu = 0;
  }
  carte(id, statut, pour, ...journal) {
    this.cartes[id] = `---\nstatut: ${statut}\npour: ${pour}\n---\n\n# ${id} — Une tâche\n\n${journal.join('\n')}\n`;
  }
  /** `lire` : les cartes viennent d'être relues. */
  regarder(maintenant, lire = true) {
    if (lire) {
      const contexte = { fuseau, maintenant };
      this.lues = {
        cartes: Object.entries(this.cartes).map(([id, t]) => lireCarte(`${id}-x.md`, t, contexte)),
        rapport: lireRapport(Object.entries(this.rapport).map(([qui, l]) => `## ${qui}\n\n${l.join('\n')}\n`).join('\n'), contexte),
      };
      this.lu = maintenant;
      this.repondues.suivre(calculer(this.lues, reglages, maintenant));
    }
    const e = this.etat = this.repondues.retirer(calculer(this.lues, reglages, maintenant));
    const s = this.s = Object.fromEntries(e.personnes.map((p) => [p.cle, situation({
      p, ici: this.gens[p.cle], maintenant, heure, attendu: e.questions.some((q) => q.cle === p.cle) || e.enAttente.some((c) => c.cle === p.cle),
    })]));
    this.fins.suivre(e.personnes.map((p) => finDe({ p, s: s[p.cle], ici: this.gens[p.cle], lu: this.lu, maintenant })), maintenant, { muet: this.jeu });
    const qui = this.fins.prendre(maintenant);
    if (qui.length) this.dites.push(phraseFin(qui.map((cle) => equipe.find((m) => m.cle === cle)), equipe));
    return s;
  }
  ici(cle, genre, depuis, plus = {}) {
    this.gens[cle] = { etape: 'poste', pause: false, demande: false, nonLu: false, prochain: null, ...plus, maintenant: { genre, depuis } };
  }
}
const ETAT = (mot, t) => `- **État** : ${mot}, 30/12 ${heure(t)}`;
const montre = (b, cle) => [b.s[cle].genre, b.s[cle].texte];

test('1. au travail : sa carte, et rien à annoncer', () => {
  const b = new Bureau();
  b.carte('10', 'en-cours', 'senior', '- 30/12, 9 h 50 (senior) : je prends.');
  b.rapport.Vérificateur = [ETAT('au travail', a(9, 55))];
  b.regarder(a(10));
  assert.deepEqual(montre(b, 'dev'), ['travaille', 'Au travail · carte 10']);
  assert.deepEqual(montre(b, 'verif'), ['travaille', 'Au travail']);
  b.ici('essai', 'travaille', a(9, 58));
  b.regarder(a(10, 1));
  assert.deepEqual(montre(b, 'essai'), ['travaille', 'Au travail']);
  assert.deepEqual(b.dites, []);
});

test('2. fini : une notification, une seule, une minute après ; bureau relancé, rien', () => {
  const b = new Bureau();
  b.carte('10', 'en-cours', 'vérificateur', '- 30/12, 9 h 50 (vérificateur) : je prends.');
  b.rapport.Vérificateur = [ETAT('au travail', a(9, 50))];
  b.regarder(a(10));
  b.carte('10', 'validee', 'vérificateur', '- 30/12, 9 h 50 (vérificateur) : je prends.', '- 30/12, 10 h 08 (vérificateur) : validée.');
  b.rapport.Vérificateur = [ETAT('terminé', a(10, 10))];
  b.regarder(a(10, 11));
  assert.deepEqual(montre(b, 'verif'), ['fini', 'Terminé à 10 h 10']);
  assert.deepEqual(b.dites, [], 'une minute, au cas où il reprend');
  for (let m = 12; m < 40; m += 3) b.regarder(a(10, m));
  assert.deepEqual(b.dites, ['Le vérificateur a terminé']);
  b.ouvrir();
  b.regarder(a(11));
  b.regarder(a(11, 5));
  assert.equal(b.dites.length, 1);
  assert.equal(b.s.verif.genre, 'fini', 'le signe reste');
});

test('2 bis. fini, lancé d’ici : sa session s’arrête et les cartes relues ne lui laissent rien', () => {
  const b = new Bureau();
  b.carte('10', 'en-cours', 'senior', '- 30/12, 9 h 50 (senior) : je prends.');
  b.ici('dev', 'travaille', a(9, 50));
  b.regarder(a(10));
  b.ici('dev', 'repos', a(10, 20));
  b.regarder(a(10, 20), false);
  b.regarder(a(10, 22), false);
  assert.equal(b.s.dev.genre, 'arret', 'sa carte est encore à son nom');
  assert.deepEqual(b.dites, []);
  b.carte('10', 'a-verifier', 'testeur', '- 30/12, 10 h 19 (senior) : à vérifier.');
  b.regarder(a(10, 23));
  b.regarder(a(10, 24), false);
  assert.deepEqual(montre(b, 'dev'), ['fini', 'Terminé']);
  assert.deepEqual(b.dites, ['Le senior a terminé']);
  // une carte prête l'attend encore : il s'est arrêté, il n'a pas terminé
  b.ici('dev', 'travaille', a(10, 30));
  b.carte('11', 'a-faire', 'senior');
  b.regarder(a(10, 45));
  b.ici('dev', 'repos', a(10, 46));
  b.regarder(a(10, 47));
  b.regarder(a(10, 49));
  assert.deepEqual(montre(b, 'dev'), ['arret', 'Arrêté, une carte l’attend']);
  assert.equal(b.dites.length, 1);
});

test('une pause entre deux étapes n’est pas une fin', () => {
  const b = new Bureau();
  b.ici('dev', 'travaille', a(9));
  b.regarder(a(10));
  b.ici('dev', 'repos', a(10, 1));
  b.regarder(a(10, 1) + 20_000);
  b.ici('dev', 'travaille', a(10, 1) + 40_000);
  b.regarder(a(10, 1) + 50_000);
  b.regarder(a(10, 5));
  assert.deepEqual(b.dites, []);
});

test('3. finis à plusieurs : une seule notification', () => {
  const b = new Bureau();
  b.rapport = { Testeur: [ETAT('au travail', a(9, 50))], Vérificateur: [ETAT('au travail', a(9, 50))] };
  b.regarder(a(10));
  b.rapport.Testeur = [ETAT('terminé', a(10, 10))];
  b.regarder(a(10, 11));
  b.rapport.Vérificateur = [ETAT('terminé', a(10, 11))];
  b.regarder(a(10, 11) + 40_000);
  b.regarder(a(10, 13));
  b.regarder(a(10, 20));
  assert.deepEqual(b.dites, ['Le testeur et le vérificateur ont terminé']);
});

test('4. un réveil qui ne trouve rien ne s’annonce pas, dans le cloud comme ici', () => {
  const b = new Bureau();
  b.rapport.Vérificateur = [ETAT('terminé', a(9))];
  b.ici('dev', 'repos', a(9), { prochain: a(10, 17) });
  b.regarder(a(10));
  b.ici('dev', 'travaille', a(10, 17), { prochain: a(11, 17) });
  b.regarder(a(10, 18));
  b.ici('dev', 'repos', a(10, 19), { prochain: a(11, 17) });
  b.rapport.Vérificateur = [ETAT('terminé', a(10, 3))]; // l'heure récrite, sans rien avoir fait
  for (const m of [20, 22, 40]) b.regarder(a(10, m));
  assert.deepEqual(montre(b, 'dev'), ['fini', 'Rien à faire']);
  assert.equal(b.s.verif.genre, 'fini');
  assert.deepEqual(b.dites, []);
});

test('5. attente répondue ici : partie tout de suite, sans relire GitHub ; revient seulement s’il redemande', () => {
  const b = new Bureau();
  const demande = (h, texte) => [`Écrit le 30/12, ${h}.`, '', `- **À demander à Zoé** : ${texte}`];
  b.rapport.Senior = demande('9 h 50', 'Ton oui pour fusionner la carte. Sans lui, elle attend.');
  b.carte('12', 'attend-zoe', 'senior', '- 30/12, 9 h 40 (senior) : attend Zoé. Son avis sur la couleur.');
  b.ici('dev', 'repos', a(9, 51));
  b.regarder(a(10));
  assert.deepEqual(montre(b, 'dev'), ['attend', 'Attend ta réponse']);
  b.repondues.repondreA('dev', b.etat, a(10, 2));
  b.regarder(a(10, 2), false);
  assert.notEqual(b.s.dev.genre, 'attend');
  assert.equal(b.etat.questions.length + b.etat.enAttente.length, 0);
  // le rapport répète la même demande, avec une heure neuve
  b.rapport.Senior = demande('10 h 20', 'Ton oui pour fusionner la carte. Sans lui, elle attend.');
  b.regarder(a(10, 25));
  assert.notEqual(b.s.dev.genre, 'attend');
  b.rapport.Senior = demande('10 h 40', 'Ton oui pour supprimer la vieille branche.');
  b.regarder(a(10, 45));
  assert.equal(b.s.dev.genre, 'attend');
});

test('5 bis. une demande écrite avant sa réponse, mais lue après, ne le rappelle pas', () => {
  const b = new Bureau();
  b.ici('dev', 'attend', a(10), { demande: true });
  b.regarder(a(10));
  assert.equal(b.s.dev.genre, 'attend');
  b.repondues.repondreA('dev', b.etat, a(10, 6));
  b.ici('dev', 'travaille', a(10, 6));
  for (const h of ['10 h 04', '10 h 30']) {
    b.rapport.Senior = [`Écrit le 30/12, ${h}.`, '', '- **À demander à Zoé** : la couleur du bouton ?'];
    b.regarder(a(10, 31));
    assert.equal(b.s.dev.genre, 'travaille', h);
  }
  b.repondues.remettre(b.repondues.liste[0]);
  b.regarder(a(10, 32), false);
  assert.equal(b.s.dev.genre, 'attend', 'un clic la remet');
});

test('6. attente répondue ailleurs : « J’ai répondu » suffit', () => {
  const b = new Bureau();
  b.rapport.Vérificateur = ['Écrit le 30/12, 9 h 50.', '', '- **À demander à Zoé** : ton oui pour la webcam.', '', ];
  b.carte('10', 'en-cours', 'vérificateur', '- 30/12, 9 h 45 (vérificateur) : je prends.');
  b.regarder(a(10));
  assert.equal(b.s.verif.genre, 'attend');
  b.repondues.repondre(b.etat.questions[0]);
  b.regarder(a(10), false);
  assert.deepEqual(montre(b, 'verif'), ['travaille', 'Au travail · carte 10']);
});

test('7 et 8. remis à plus tard, ou annulé : nulle part une attente, ni une carte prête', () => {
  for (const quand of ['plus-tard', 'annulee'])
    for (const statut of ['a-faire', 'attend-zoe']) {
      const b = new Bureau();
      b.carte('10', `${statut}\nquand: ${quand}`, 'senior', '- 30/12, 9 h (senior) : attend Zoé. Son oui.');
      b.regarder(a(12));
      assert.equal(b.etat.enAttente.length, 0);
      assert.deepEqual(b.s.dev.genre, 'fini', `${quand}, ${statut}`);
      assert.deepEqual(b.dites, []);
    }
});

test('9. abonnement épuisé, accord, panne, pause : arrêté, jamais « terminé »', () => {
  const b = new Bureau();
  b.ici('dev', 'travaille', a(9));
  b.regarder(a(10));
  for (const [genre, plus, etat, texte] of [['quota', {}, 'arret', 'Limite de l’abonnement atteinte'], ['panne', {}, 'arret', 'En panne'], ['arrete', { pause: true }, 'arret', 'En pause'], ['attend', { demande: true }, 'attend', 'Attend ta réponse']]) {
    b.ici('dev', genre, a(10, 5), plus);
    b.regarder(a(10, 6));
    b.regarder(a(10, 9));
    assert.deepEqual(montre(b, 'dev'), [etat, texte]);
  }
  b.rapport.Testeur = [ETAT('arrêté par l’abonnement', a(10))];
  b.regarder(a(10, 10));
  assert.deepEqual(montre(b, 'essai'), ['arret', 'Arrêté par l’abonnement']);
  assert.deepEqual(b.dites, []);
});

test('10. pendant un jeu : pas de notification, même après ; le signe reste', () => {
  const b = new Bureau();
  b.rapport.Testeur = [ETAT('au travail', a(9, 50))];
  b.regarder(a(10));
  b.jeu = true;
  b.rapport.Testeur = [ETAT('terminé', a(10, 10))];
  b.regarder(a(10, 11));
  b.jeu = false;
  b.regarder(a(10, 15));
  b.regarder(a(10, 20));
  assert.deepEqual(b.dites, []);
  assert.deepEqual(montre(b, 'essai'), ['fini', 'Terminé à 10 h 10']);
});

test('« terminé » est vieux quand il a repris une carte sans le récrire', () => {
  const b = new Bureau();
  b.rapport.Vérificateur = [ETAT('terminé', a(9))];
  b.carte('10', 'en-cours', 'vérificateur', '- 30/12, 9 h 50 (vérificateur) : je prends.');
  b.regarder(a(10));
  assert.equal(b.s.verif.genre, 'travaille');
});

test('jamais plus de cinq mots, et des noms qu’on reconnaît', () => {
  const b = new Bureau();
  b.carte('10', 'a-corriger', 'vérificateur', '- 30/12, 6 h (testeur) : à corriger. Raté.');
  b.carte('11', 'en-cours', 'senior', '- 30/12, 6 h (senior) : je prends.');
  const s = b.regarder(a(10));
  assert.equal(s.verif.texte, 'Attendu depuis 6 h 02');
  assert.equal(s.dev.texte, 'Sans nouvelles depuis 4 h');
  for (const x of Object.values(s)) assert.ok(x.texte.replace(/\d+ h( \d+)?/g, 'x').split(' ').length <= 5, x.texte);
  assert.deepEqual(equipe.map((m) => appeler(m, equipe).titre), ['Senior', 'Testeur', 'Vérificateur', 'Robo']);
  assert.equal(designer({ nom: 'Claude', poste: 'apprenti' }, equipe), 'l’apprenti');
  assert.equal(phraseFin([equipe[3]], equipe), 'Robo a terminé');
});

test('une demande se résume à sa première phrase, entière', () => {
  assert.deepEqual(premierePhrase('Un quart d’heure de ta voix, pour essayer. Sans elle, la carte attend.'), { phrase: 'Un quart d’heure de ta voix, pour essayer.', reste: true });
  assert.deepEqual(premierePhrase('Ton oui pour publier la version 5.0.86.'), { phrase: 'Ton oui pour publier la version 5.0.86.', reste: false });
});
