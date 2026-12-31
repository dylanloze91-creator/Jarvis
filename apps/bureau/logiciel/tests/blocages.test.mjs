/** Le chef d'atelier (carte 11d) : les dix situations de Jarvis, relues par le bureau, et sa marche. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Chef, placeDevant } from '../src/chef.js';
import { blocages, devantQui } from '../src/etat/blocages.js';
import { calculer, genre, instant, lireCarte, lireRapport } from '../src/etat/lecture.js';
import { situation } from '../src/etat/situation.js';
import { aCote, longueur, planPour } from '../src/plan.js';

const SITUATIONS = JSON.parse(readFileSync(new URL('../../../../packages/core/src/equipe/situations.json', import.meta.url)));
const livres = JSON.parse(readFileSync(new URL('../reglages.json', import.meta.url)));
const fuseau = livres.fuseau;
const { equipe } = livres;
const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { timeZone: fuseau, hour: 'numeric', minute: '2-digit' }).replace(':', ' h ');
const CLE = { senior: 'senior', testeur: 'testeur', apprenti: 'jarvis' };

export function voir(s, plus = {}) {
  const lire = (dit, avant) => { const [j, m, h, n] = dit.match(/\d+/g).map(Number); return instant(j, m, h, n, fuseau, avant); };
  const maintenant = lire(s.maintenant, Date.UTC(2026, 11, 31, 12));
  const contexte = { fuseau, maintenant };
  const envois = s.envois.map(([branche, t]) => ({ branche, t: lire(t, maintenant) }));
  const etat = calculer({
    cartes: Object.entries(s.cartes).map(([f, t]) => lireCarte(f, t, contexte)), rapport: lireRapport(s.rapport, contexte), envois,
    commits: [{ t: Math.max(...envois.map((e) => e.t)), titre: 'un envoi', sha: 'a' }],
  }, livres, maintenant);
  const etats = Object.fromEntries(etat.personnes.filter((p) => !p.vide).map((p) => [p.cle, situation({ p, maintenant, heure, attendu: etat.enAttente.some((c) => c.cle === p.cle) })]));
  for (const cle of plus.mesures ?? []) etat.personnes.find((p) => p.cle === cle).mesure = 'travaille';
  return { etat, liste: blocages(etat, { etats, equipe, maintenant, heure, carteLibre: s.carteLibre ?? null }) };
}

for (const s of SITUATIONS)
  test(`situation : ${s.nom}`, () => {
    const { liste } = voir(s);
    if (!s.attendu.length) return assert.deepEqual(liste, []);
    const [sorte, poste] = s.attendu[0];
    assert.equal(liste[0].sorte, sorte);
    if (poste) assert.equal(liste[0].cle, CLE[poste]);
  });

test('ce que ce PC voit travailler n’est jamais dit arrêté', () => {
  assert.equal(voir(SITUATIONS[0]).liste[0].cle, 'senior');
  assert.deepEqual(voir(SITUATIONS[0], { mesures: ['senior'] }).liste, []);
});

test('le chef n’a pas de carte à lui, et ne compte pas dans l’équipe', () => {
  const { etat } = voir(SITUATIONS[0]);
  assert.equal(etat.personnes.find((p) => p.cle === 'chef').vide, true);
  assert.equal(devantQui([{ cle: null }, { cle: 'absent' }, { cle: 'senior' }], (cle) => cle === 'senior').cle, 'senior');
  assert.equal(devantQui([{ cle: null }], () => true), null);
});

test('il atteint la place devant chacun, sans traverser un meuble, et le regarde ; puis il rentre', () => {
  for (const n of [9, 12, 14]) {
    const plan = planPour(n);
    const maison = plan.PLACES[6];
    for (const [i, p] of plan.PLACES.entries()) {
      if (i === 6) continue;
      const place = placeDevant(plan, aCote(maison), p);
      assert.ok(place, `${n} places : rien devant le bureau ${i}`);
      const la = place.route.at(-1);
      assert.ok(Math.hypot(la.x - p.x, la.z - p.z) < 1.7, 'il est devant lui, pas à côté d’un autre');
      assert.ok(longueur(place.route) < 1.6 * (plan.L + plan.P));
    }
    const bouge = [];
    const g = { position: { x: maison.x, z: maison.z }, rotation: { y: maison.ry }, userData: { vie: { taille: 1, poser() {} } } };
    const chef = new Chef(plan, 'chef', { ...maison, perso: g }, (chezLui) => bouge.push(chezLui));
    const finir = () => { for (let t = 0; chef.enRoute && t < 4000; t++) chef.maj(0.05); assert.equal(chef.enRoute, false); };
    const cible = (i) => ({ cle: `p${i}`, ...plan.PLACES[i] });
    chef.aller(cible(0));
    chef.aller(cible(2)); // en route : il ne change pas d'avis
    assert.equal(chef.devant, 'p0');
    finir();
    const vers = Math.atan2(plan.PLACES[0].x - g.position.x, plan.PLACES[0].z - g.position.z);
    assert.ok(Math.abs(Math.sin(vers - g.rotation.y)) < 1e-6 && Math.cos(vers - g.rotation.y) > 0, 'il le regarde');
    chef.aller(cible(2)); // d'un bureau à l'autre, sans se rasseoir
    finir();
    assert.equal(chef.devant, 'p2');
    chef.aller(null);
    finir();
    assert.ok(Math.hypot(g.position.x - maison.x, g.position.z - maison.z) < 1e-6);
    assert.deepEqual(bouge, [false, true]);
  }
});

test('les renvois écrits comme le testeur les écrit comptent aussi', () => {
  const genres = (lignes) => lignes.map((l) => genre(l));
  assert.deepEqual(genres([
    '**essai en vrai : à corriger, un seul point**.',
    '**essai en vrai de `abc1234` : la méthode marche, un point à corriger**.',
    'relecture de `abc1234`, à corriger.',
    '`abc1234`, sous Windows : **à corriger**, un point.',
    '**contrôle de l’étape 1 : pas validée, à corriger (senior)**.',
    '**Contrôles d’avance : à corriger**, commit `abc1234`.',
  ]), Array(6).fill('renvoyee'));
  for (const autre of [
    'rien à contrôler ici : le code est dans les 10b (validée), 10c (à corriger) et 10d.',
    'la cause : les cartes à corriger n’étaient pas nommées.',
    'je prends les deux cartes à corriger (21 puis 22).',
    'bon sans Windows : rien à corriger.',
  ]) assert.notEqual(genre(autre), 'renvoyee', autre);
});
