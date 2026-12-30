import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { longueur, planPour } from '../src/plan.js';
import { completer, occupants } from '../src/etat/reglages.js';
import { poseDe } from '../src/pose.js';
import { Table, trajet } from '../src/reunion.js';

test('de chaque bureau à chaque chaise, un chemin qui ne traverse aucun meuble, quelle que soit la taille de l’équipe', () => {
  for (const n of [9, 12, 14]) {
    const plan = planPour(n);
    assert.ok(plan.PLACES.length >= n && plan.SIEGES.length >= plan.PLACES.length, 'tout le monde tient à table');
    for (const [i, p] of plan.PLACES.entries())
      for (const s of plan.SIEGES) {
        const c = trajet(plan, p, s);
        assert.ok(c, `${n} places, bureau ${i} : aucun passage`);
        assert.ok(longueur(c) < 1.3 * (plan.L + plan.P), `bureau ${i} : un trop grand détour`);
        for (let j = 1; j < c.length; j++)
          for (let k = 0.05; k < 1; k += 0.05)
            assert.ok(plan.libre({ x: c[j - 1].x + (c[j].x - c[j - 1].x) * k, z: c[j - 1].z + (c[j].z - c[j - 1].z) * k }, 0.23), `bureau ${i} traverse un meuble`);
      }
  }
});

test('un poste ajouté dans les réglages trouve sa place, et il reste toujours des places libres', () => {
  const livres = JSON.parse(readFileSync(new URL('../reglages.json', import.meta.url)));
  assert.equal(planPour(3).PLACES.length, 10);
  for (let n = 0; n < 6; n++) {
    const r = completer(livres, { equipe: Array.from({ length: n }, (_, i) => ({ cle: `neuf${i}`, nom: 'Eve', poste: `essai ${i}` })) });
    const gens = occupants(r);
    assert.equal(gens.length, livres.equipe.length + n + 2);
    assert.deepEqual(gens.slice(-2).map((p) => p.libre), [true, true]);
    assert.ok(planPour(gens.length).PLACES.length >= gens.length);
  }
});

const mesures = {
  assis: { hanche: 0.58, genou: [0.14, 0.58, 0.42], pied: [0.15, 0.1, 0.46], coude: [0.24, 0.2, 0.1], main: [0.12, 0.23, 0.37] },
  debout: { hanche: 0.94, genou: [0.11, 0.52, 0.015], pied: [0.125, 0.1, 0], coude: [0.23, 0.17, 0], main: [0.25, -0.08, 0.05] },
  hancheX: 0.1,
};
test('en marchant, les pieds ne s’enfoncent pas, les jambes ne s’étirent pas', () => {
  for (let pas = 0; pas < 6.3; pas += 0.1)
    for (const j of poseDe(mesures, { debout: 1, allure: 1, pas }).jambes) {
      assert.ok(j.pied[1] >= 0.0999);
      const mollet = Math.hypot(j.genou[1] - j.pied[1], j.genou[2] - j.pied[2]);
      assert.ok(mollet > 0.38 && mollet < 0.46, `mollet ${mollet}`);
    }
  assert.deepEqual(poseDe(mesures, {}).jambes[1].genou, mesures.assis.genou, 'assis : la pose validée');
});

const { PLACES, SIEGES } = planPour(9);
function table() {
  const place = (cle) => {
    const p = PLACES[cle];
    return { ...p, perso: { position: { x: p.x, z: p.z }, rotation: { y: p.ry }, userData: { vie: { taille: 1, poser() {} } } } };
  };
  const postes = { un: place(0), deux: place(2), trois: place(5), vide: { x: 0, z: 0 } };
  const vus = [];
  return { postes, vus, t: new Table(planPour(9), postes, (cle, chezLui) => vus.push(`${cle}:${chezLui}`)) };
}
test('ils vont à table, chacun sa chaise, puis reviennent exactement à leur bureau', () => {
  const { postes, vus, t } = table();
  assert.ok(t.libre);
  assert.ok(t.reunir(['un', 'deux', 'trois', 'vide', 'inconnu'], 10));
  assert.equal(t.libre, false);
  let s = 0;
  while (!t.tousAssis && s++ < 1000) t.maj(0.05);
  const ici = ['un', 'deux', 'trois'].map((c) => SIEGES.findIndex((x) => Math.hypot(x.x - postes[c].perso.position.x, x.z - postes[c].perso.position.z) < 1e-6));
  assert.equal(new Set(ici).size, 3);
  assert.ok(!ici.includes(-1));
  while (!t.libre && s++ < 4000) t.maj(0.05);
  assert.ok(t.libre);
  for (const c of ['un', 'deux', 'trois']) {
    const { position, rotation } = postes[c].perso;
    assert.ok(Math.hypot(position.x - postes[c].x, position.z - postes[c].z) < 1e-6);
    assert.ok(Math.abs(Math.sin(rotation.y - postes[c].ry)) < 1e-6);
  }
  assert.deepEqual(vus.sort(), ['deux:false', 'deux:true', 'trois:false', 'trois:true', 'un:false', 'un:true']);
});
