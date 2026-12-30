import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DESIGN_MARKER, DIAGNOSE_MARKER, EDIT_MARKER, FIX_MARKER, GOAL_MARKER, PLAN_MARKER, REVIEW_MARKER } from '@jarvis/core';
import { createHarness } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { createFixtureRepo } from './taskWorkflow.testkit.js';

/** Tâche 03o : la mission 3 en petit, avec un faux modèle, de vrais dépôts Git et de vrais essais. */
const base = mkdtempSync(join(tmpdir(), 'jarvis-methode-'));
const CODE = 'scripte:methode';
const fake = new FakeOllama();
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

const DEMANDE = 'Écarter puis reprendre une idée rend son état, même écartée deux fois de suite.';
const CAS = [
  { demande: 'écarter puis reprendre une idée rend son état', essai: 'écarter, reprendre → gardee', exemples: [{ depart: 'gardee, écarter, reprendre', attendu: 'gardee' }, { depart: 'neuve, écarter, reprendre', attendu: 'neuve' }] },
  { demande: 'écartée deux fois de suite', essai: 'écarter, écarter, reprendre → gardee', exemples: [{ depart: 'gardee, écarter, écarter, reprendre', attendu: 'gardee' }, { depart: 'neuve, écarter, écarter, reprendre', attendu: 'neuve' }] },
];
const ANCIEN = "export const ecarter = (i) => ({ ...i, etat: 'ecartee' });";
const NAIF = "export const ecarter = (i) => ({ ...i, etat: 'ecartee', avant: i.etat });";
const RETOUCHE = "export const ecarter = (i) => ({ ...i, etat: 'ecartee', avant: String(i.etat) });";
const JUSTE = "export const ecarter = (i) => (i.etat === 'ecartee' ? i : { ...i, etat: 'ecartee', avant: i.etat });";
const OUBLI_ASYNC = "export const ecarter = async (i) => ({ ...i, etat: 'ecartee', vu: true });";
const OUBLI = "export const ecarter = (i) => ({ ...i, etat: 'ecartee', vu: true });";
/** L'essai de la mission 3 : il part de « neuve », que le code rend de toute façon. */
const UNE_NEUVE = "it('écarter puis reprendre une idée rend son état, neuve', () => expect(reprendre(ecarter({ etat: 'neuve' })).etat).toBe('neuve'));\n";
const DEUX_NEUVE = "it('écartée deux fois de suite, neuve', () => expect(reprendre(ecarter(ecarter({ etat: 'neuve' }))).etat).toBe('neuve'));\n";
const UNE = UNE_NEUVE + "it('écarter puis reprendre une idée rend son état', () => expect(reprendre(ecarter({ etat: 'gardee' })).etat).toBe('gardee'));\n";
const DEUX = DEUX_NEUVE + "it('écartée deux fois de suite', () => expect(reprendre(ecarter(ecarter({ etat: 'gardee' }))).etat).toBe('gardee'));\n";

let cas: unknown = CAS;
let premiers = UNE + DEUX;
let corrections: string[] = [JUSTE];
let ecrit = NAIF;
/** Écrit après l'essai immédiat, dans la même correction. */
let apres: string | null = null;
let encore: string | null = null;
let immediats: string[] = [];
let ajout: string | null = DEUX;
let preuve: string | undefined;
let rappels: string[] = [];
let modifie: string[] = [];
let corrige: string[] = [];
let debogue: string[] = [];

function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const users = body.messages.filter((m) => m.role === 'user').map((m) => m.content ?? '');
  const done = body.messages.filter((m) => m.role === 'tool').length;
  const edit = (path: string, search: string, replace: string): Reply => ({ call: { name: 'dev_edit_file', arguments: { path, search, replace } } });
  if (system.includes(GOAL_MARKER)) return { content: JSON.stringify({ goal: 'Rendre son état.', questions: [], criteria: ['état rendu'] }) };
  if (system.includes(DESIGN_MARKER)) return { content: JSON.stringify({ architecture: 'src/idees.mjs.', modules: [{ name: 'idees', files: ['src/idees.mjs'] }] }) };
  if (system.includes(DIAGNOSE_MARKER)) {
    debogue.push(users[0]!);
    return { content: JSON.stringify({ hypotheses: [{ cause: 'mauvaise piste', file: 'src/idees.mjs', fix: 'changer reprendre', ...(preuve ? { preuve } : {}) }], chosen: 0 }) };
  }
  if (system.includes(REVIEW_MARKER)) return { content: '{"verdict": "ok", "issues": []}' };
  if (system.includes(PLAN_MARKER)) {
    return {
      content: JSON.stringify({
        resume: 'Retenir l’état.',
        criteres: [],
        ...(cas === undefined ? {} : { cas }),
        fichiers: ['src/idees.mjs', 'src/idees.test.mjs'].map((chemin) => ({ chemin, action: 'modifier', pourquoi: 'état' })),
        tests: ['test'],
      }),
    };
  }
  if (system.includes(EDIT_MARKER)) {
    if (done === 0 && users.length === 1) modifie.push(users[0]!);
    if (users.length > 1 && done === 2) {
      rappels.push(users.at(-1)!);
      return ajout === null ? { content: 'Fait.' } : edit('src/idees.test.mjs', 'void ecarter;', `${ajout}void ecarter;`);
    }
    return [edit('src/idees.test.mjs', 'void ecarter;', `${premiers}void ecarter;`), edit('src/idees.mjs', ANCIEN, ecrit)][done] ?? { content: 'Fait.' };
  }
  if (system.includes(FIX_MARKER)) {
    if (done === 0) corrige.push(users[0]!);
    const n = corrige.length - 1;
    if (users.length > 1 && !immediats.includes(users.at(-1)!)) {
      immediats.push(users.at(-1)!);
      if (apres) {
        const [avant, nouveau] = [corrections[n]!, apres];
        [apres, encore] = [encore, null];
        return edit('src/idees.mjs', avant, nouveau);
      }
    }
    return done === 0 && corrections[n] ? edit('src/idees.mjs', n ? corrections[n - 1]! : ecrit, corrections[n]!) : { content: 'Fait.' };
  }
  return { content: 'Je ne sais pas.' };
}

function depot(nom: string): string {
  const path = join(base, nom);
  createFixtureRepo(path);
  const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as object;
  writeFileSync(join(path, 'package.json'), `${JSON.stringify({ ...pkg, name: nom }, null, 2)}\n`);
  writeFileSync(join(path, 'src/idees.mjs'), `${ANCIEN}\nexport const reprendre = (i) => ({ ...i, etat: i.avant ?? 'neuve' });\n`);
  writeFileSync(join(path, 'src/autre.mjs'), 'export const total = (l) => l.reduce((a, b) => a + b, 0);\n');
  writeFileSync(join(path, 'src/idees.test.mjs'), `import { ecarter, reprendre } from './idees.mjs';\nit('sans avant', () => expect(reprendre({ etat: 'ecartee' }).etat).toBe('neuve'));\nvoid ecarter;\n`);
  writeFileSync(
    join(path, 'scripts/test.mjs'),
    `const rates = [];
let total = 0;
globalThis.expect = (obtenu) => ({ toBe: (attendu) => { if (obtenu !== attendu) throw new Error('obtenu ' + obtenu + ', attendu ' + attendu); } });
globalThis.it = (nom, essai) => { total++; try { essai(); } catch (erreur) { rates.push([nom, erreur.message]); } };
globalThis.it.skip = () => {};
await import('../src/idees.test.mjs');
for (const [nom, message] of rates) console.log(' FAIL  src/idees.test.mjs > ' + nom + '\\nAssertionError: ' + message);
console.log('      Tests  ' + (rates.length ? rates.length + ' failed | ' : '') + (total - rates.length) + ' passed (' + total + ')');
process.exit(rates.length ? 1 : 0);
`,
  );
  git(path, 'add', '-A');
  git(path, 'commit', '-qm', 'idées');
  return path;
}

beforeAll(async () => {
  mkdirSync(join(base, 'home'), { recursive: true });
  createFixtureRepo(join(base, 'Jarvis'));
  await fake.start();
  fake.installed.set(CODE, 3e9);
  fake.scripts.set(CODE, script);
});
afterAll(async () => {
  await fake.stop();
  rmSync(base, { recursive: true, force: true });
});

async function mission(nom: string, with_: { cas?: unknown; premiers?: string; corrections?: string[]; preuve?: string; ecrit?: string; ajout?: string | null; apres?: string; encore?: string } = {}) {
  encore = with_.encore ?? null;
  apres = with_.apres ?? null;
  immediats = [];
  ecrit = with_.ecrit ?? NAIF;
  ajout = with_.ajout === undefined ? DEUX : with_.ajout;
  cas = 'cas' in with_ ? with_.cas : CAS;
  premiers = with_.premiers ?? UNE + DEUX;
  corrections = with_.corrections ?? [JUSTE];
  preuve = with_.preuve;
  rappels = [];
  modifie = [];
  corrige = [];
  debogue = [];
  const h = createHarness({ base, repo: join(base, 'Jarvis'), fake, developer: { codeModel: CODE }, unattended: false, answer: () => true });
  await h.instance.validate(join(base, 'Jarvis'));
  await h.instance.importProject(depot(nom));
  const done = await h.instance.startMission('modify', DEMANDE, true, nom);
  return { mission: done.mission!, task: done.codeTask! };
}

describe('la méthode donnée par Jarvis (tâche 03o)', () => {
  it('un cas sans essai est rappelé une fois avant les tests, et son essai trouve l’erreur', async () => {
    const { mission: m, task } = await mission('methodeun', { premiers: UNE });
    expect(modifie[0]).toContain('2. « écartée deux fois de suite » : écarter, écarter, reprendre');
    expect(rappels).toHaveLength(1);
    expect(rappels[0]).toContain('écartée deux fois de suite');
    expect(rappels[0]).not.toContain('rend son état');
    expect(corrige).toHaveLength(1);
    expect(corrige[0]).toContain('obtenu ecartee, attendu gardee');
    expect(corrige[0]).toContain('Suis cette valeur à chaque étape');
    expect(corrige[0]).toContain('Tous les cas de la demande doivent marcher');
    expect(task.cases?.map((c) => c.tested)).toEqual([true, true]);
    expect(task.report?.markdown).toContain('- a un essai, qui rougit quand le code est cassé exprès : écartée deux fois de suite');
    expect(m.status).toBe('finished');
  }, 90_000);

  it('une piste qui cite une valeur absente de la sortie est écartée, et c’est écrit', async () => {
    const { mission: m } = await mission('methodedeux', { preuve: 'obtenu neuve' });
    expect(corrige[0]).toContain('Piste écartée : mauvaise piste');
    expect(corrige[0]).not.toContain('changer reprendre');
    expect(JSON.stringify(m.steps)).toContain('Aucune piste gardée');
    expect(m.steps.find((s) => s.id === 'diagnose-1')?.detail).toContain('Piste écartée : mauvaise piste');
  }, 90_000);

  it('le même échec deux fois : une autre cause est demandée, avec ce qui avait été changé', async () => {
    const { task } = await mission('methodetrois', { corrections: [RETOUCHE, JUSTE], preuve: 'obtenu ecartee' });
    expect(corrige).toHaveLength(2);
    expect(corrige[0]).toContain('changer reprendre');
    expect(corrige[0]).not.toContain('La cause est donc ailleurs');
    expect(corrige[1]).toContain('La cause est donc ailleurs');
    expect(corrige[1]).toContain('String(i.etat)');
    expect(debogue[1]).toContain('La cause est donc ailleurs');
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it('trois fois le même échec : arrêt net, comme avant', async () => {
    const { task } = await mission('methodequatre', { corrections: [RETOUCHE, NAIF, RETOUCHE] });
    expect(corrige).toHaveLength(2);
    expect(task.repeatedFailure?.unused).toBe(1);
    // L'arrêt net dit vrai : les deux essais sont écrits.
    expect(task.report?.markdown).not.toContain('**sans essai**');
  }, 90_000);

  it('une correction qui ne change rien est vue tout de suite, et reprise dans la même correction (mission 7)', async () => {
    const { mission: m, task } = await mission('methodehuit', { corrections: [RETOUCHE], apres: JUSTE });
    expect(immediats).toHaveLength(1);
    expect(immediats[0]).toContain('Aucun résultat n’a changé');
    expect(immediats[0]).toContain('obtenu ecartee, attendu gardee');
    expect(immediats[0]).toContain('dev_calcul');
    expect(corrige).toHaveLength(1);
    expect(task.runs).toHaveLength(2);
    expect(m.verdict).toBe('success');
  }, 90_000);

  it('les valeurs demandées pendant la correction sont montrées, puis retirées du code', async () => {
    const SONDE = `console.log('VOIR', 'essai', 1);\n${RETOUCHE}`;
    const { mission: m, task } = await mission('methodedix', { corrections: [RETOUCHE], apres: SONDE, encore: JUSTE });
    expect(immediats[1]).toContain('VOIR essai 1');
    expect(readFileSync(join(task.worktreePath, 'src/idees.mjs'), 'utf8')).not.toContain('VOIR');
    expect(m.verdict).toBe('success');
  }, 90_000);

  it('un point sensible dans la correction : aucun essai immédiat, la revue du diff passe avant', async () => {
    const { task } = await mission('methodeonze', { corrections: [`${RETOUCHE}\nexport const lancer = () => import('node:child_process');`, JUSTE] });
    expect(task.findings.length).toBeGreaterThan(0);
    expect(immediats).toEqual([]);
  }, 90_000);

  it('deux corrections qui ne changent rien : arrêt, sans rejouer la série complète', async () => {
    const { task } = await mission('methodeneuf', { corrections: [RETOUCHE, NAIF, RETOUCHE] });
    expect(task.runs).toHaveLength(1);
    expect(task.report?.markdown).toContain('n’a changé aucun résultat');
  }, 90_000);

  it('un essai qui attend la valeur par défaut est renvoyé, et le bon essai trouve l’erreur', async () => {
    const { mission: m, task } = await mission('methodesix', { cas: [CAS[0]], premiers: UNE_NEUVE, ecrit: OUBLI, ajout: UNE.replace(UNE_NEUVE, '') });
    expect(rappels).toHaveLength(1);
    expect(rappels[0]).toMatch(/À relire une fois[\s\S]*il n’attend qu’un seul résultat \('neuve'\)/);
    expect(corrige[0]).toContain('obtenu neuve, attendu gardee');
    expect(m.verdict).toBe('success');
    expect(task.report?.markdown).toContain('Réussie');
  }, 90_000);

  // Choix du 30 décembre : « un seul résultat » n'est plus jugé (il refusait des essais justes). Le conseil est donné une
  // fois ; le verdict ne change pas, et le rapport dit ce qui n'a pas été contrôlé.
  it.each([
    ['un seul résultat', 'methodesept', "it('écarter puis reprendre une idée rend son état', () => { const r = reprendre(ecarter({ etat: 'neuve' })).etat; expect(r).toBe('neuve'); });\n"],
    ['une erreur attendue', 'methodedouze', "it('écarter puis reprendre une idée rend son état', () => { let dit = ''; try { ecarter(null).etat.x.y; } catch { dit = 'non'; } expect(dit).toBe('non'); expect(reprendre({ avant: 'gardee' }).etat).toBe('gardee'); });\n"],
  ])('%s : « Réussie », sans dire « sans faute »', async (_nom, depotNom, essai) => {
    const { mission: m, task } = await mission(depotNom, { cas: [CAS[0]], premiers: essai, ecrit: OUBLI, ajout: null });
    expect(m.verdict).toBe('success');
    expect(m.summary).toContain('ce n’est pas une garantie « sans faute »');
    expect(task.report?.markdown).toContain('Ce qui n’a pas été contrôlé : que chaque essai attend le bon résultat');
    expect(task.report?.markdown).toContain('rougit quand le code est cassé exprès');
  }, 90_000);

  it.each([
    ['aucune vérification', 'methodetreize', OUBLI, "it('écarter puis reprendre une idée rend son état', () => { reprendre(ecarter({ etat: 'gardee' })); });\n", 'il ne vérifie aucun résultat'],
    ['vert quand le code plante', 'methodequatorze', OUBLI, "it('écarter puis reprendre une idée rend son état', () => { expect('neuve').toBe('neuve'); });\n", 'il reste vert quand le code plante'],
    ['asynchrone, aucune vérification', 'methodequinze', OUBLI_ASYNC, "it('écarter puis reprendre une idée rend son état', async () => { reprendre(await ecarter({ etat: 'neuve' })); });\n", 'il ne vérifie aucun résultat'],
  ])('%s : rappelé une fois, puis jamais « Réussie »', async (_nom, depotNom, ecrit_, essai, why) => {
    const { mission: m, task } = await mission(depotNom, { cas: [CAS[0]], premiers: essai, ecrit: ecrit_, ajout: null });
    expect(rappels).toHaveLength(1);
    expect(rappels[0]).toContain(why);
    expect(m.verdict).toBeNull();
    expect(m.summary).toContain(why);
    expect(m.summary).not.toContain('Réussie');
    expect(task.report?.markdown).toContain('**essai vide**');
    const code = readFileSync(join(task.worktreePath, 'src/idees.mjs'), 'utf8') + readFileSync(join(task.worktreePath, 'src/idees.test.mjs'), 'utf8');
    expect(code).not.toMatch(/__vrai|casse par Jarvis|\.skip/);
  }, 90_000);

  it('le code exporte aussi une valeur que Jarvis ne casse pas : pas contrôlé, dit, jamais reproché', async () => {
    const { mission: m, task } = await mission('methodedixsept', { cas: [CAS[0]], premiers: "it('écarter puis reprendre une idée rend son état', () => { expect('neuve').toBe('neuve'); });\n", ecrit: `${OUBLI}\nexport const MAX = 3;`, ajout: null });
    expect(m.verdict).toBe('success');
    expect(task.report?.markdown).toContain('a un essai (pas contrôlé : Jarvis n’a pas pu vérifier qu’il se sert du code)');
  }, 90_000);

  it('un essai juste sur un code que la mission n’a pas changé : « Réussie », pas contrôlé', async () => {
    const { mission: m, task } = await mission('methodedixhuit', { cas: [CAS[0]], premiers: "import { total } from './autre.mjs';\nit('écarter puis reprendre une idée rend son état', () => { expect(total([1, 2])).toBe(3); });\n", ecrit: OUBLI, ajout: null });
    expect(m.verdict).toBe('success');
    expect(task.report?.markdown).toContain('pas contrôlé');
  }, 90_000);

  it('un cas sans essai, malgré le rappel : jamais « Réussie »', async () => {
    const { mission: m, task } = await mission('methodeseize', { premiers: UNE, ecrit: JUSTE, ajout: null });
    expect(rappels).toHaveLength(1);
    expect(m.verdict).toBeNull();
    expect(m.summary).toContain('sans essai');
    expect(task.report?.markdown).toContain('- **sans essai** : écartée deux fois de suite');
  }, 90_000);

  it('pas de cas rendus : la mission se déroule sans eux, sans appel de plus', async () => {
    const { task } = await mission('methodecinq', { cas: undefined });
    expect(task.cases).toBeUndefined();
    expect(rappels).toHaveLength(0);
    expect(task.report?.verdict).toBe('success');
  }, 90_000);
});
