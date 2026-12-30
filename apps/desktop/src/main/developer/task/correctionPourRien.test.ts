import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DIAGNOSE_MARKER, DESIGN_MARKER, EDIT_MARKER, FIX_MARKER, GOAL_MARKER, PLAN_MARKER, REVIEW_MARKER } from '@jarvis/core';
import { createHarness } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { createFixtureRepo } from './taskWorkflow.testkit.js';

/**
 * Tâche 03k : la correction de la 09d-2 (29 décembre 2026) rejouée avec un faux modèle, de vrais dépôts
 * Git et de vrais essais. L'accent est des deux côtés de l'essai : il passait déjà avec l'ancien code.
 */
/**
 * Tâche 03l : la mission 09d-3 (29 décembre 2026) rejouée avec un faux modèle, de vrais dépôts Git et de vrais
 * essais. Un essai sans rapport dépasse son délai, une revue invente une contrainte, une correction n'écrit rien.
 */
const base = mkdtempSync(join(tmpdir(), 'jarvis-pour-rien-'));
const CODE = 'scripte:pour-rien';
const fake = new FakeOllama();
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

const ANCIEN = 'export const total = (a) => a.length;';
const JUSTE = 'export const total = (a) => a.reduce((s, n) => s + n, 0);';
const FAUX = 'export const total = (a) => a.length + 1;';
const REMARQUE_INVENTEE = 'Garde une somme en mémoire, ce qui viole la contrainte « pas de réduction de tableau ».';
const REMARQUE_VRAIE = 'Le calcul est faux pour une liste vide.';

let ecrit = JUSTE;
let corrige: string | null = null;
let remarque: string | null = null;
let passage: string | null = null;
let corrections: string[] = [];
/** Demandes d'écriture reçues, et combien de passages n'écrivent rien (tâche 03p). */
let ecritures: string[] = [];
let vides = 0;
let refus = false;
let diagnostics: string[] = [];

function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const demande = body.messages.find((m) => m.role === 'user')?.content ?? '';
  const done = body.messages.filter((m) => m.role === 'tool').length;
  const edit = (search: string, replace: string): Reply => ({ call: { name: 'dev_edit_file', arguments: { path: 'src/total.mjs', search, replace } } });
  if (system.includes(GOAL_MARKER)) return { content: JSON.stringify({ goal: 'Une vraie somme.', questions: [], criteria: ['total([1, 2]) vaut 3'] }) };
  if (system.includes(DESIGN_MARKER)) return { content: JSON.stringify({ architecture: 'src/total.mjs.', modules: [{ name: 'total', files: ['src/total.mjs'] }] }) };
  if (system.includes(DIAGNOSE_MARKER)) {
    diagnostics.push(demande);
    return { content: JSON.stringify({ hypotheses: [{ cause: 'mauvais calcul', file: 'src/total.mjs', fix: 'additionner' }], chosen: 0 }) };
  }
  if (system.includes(REVIEW_MARKER) && demande.includes('recopie mot pour mot')) return { content: JSON.stringify({ passages: [{ contrainte: 'pas de réduction de tableau', passage }] }) };
  if (system.includes(REVIEW_MARKER)) {
    const issues = remarque ? [{ severity: 'bloquant', file: 'src/total.mjs', line: 1, message: remarque }] : [];
    return { content: JSON.stringify({ verdict: issues.length ? 'à revoir' : 'ok', issues }) };
  }
  if (system.includes(PLAN_MARKER)) {
    if (done === 0) return { call: { name: 'dev_read_file', arguments: { path: 'src/total.mjs' } } };
    return { content: JSON.stringify({ resume: 'Additionner.', criteres: ['somme juste'], fichiers: [{ chemin: 'src/total.mjs', action: 'modifier', pourquoi: 'somme' }], tests: ['test'] }) };
  }
  if (system.includes(EDIT_MARKER)) {
    // Les relances dans un même passage ajoutent un message, pas un passage.
    if (done === 0 && body.messages.filter((m) => m.role === 'user').length === 1) ecritures.push(demande);
    if (refus && done === 0) return { call: { name: 'dev_create_file', arguments: { path: 'src/hors-plan.mjs', content: 'export const x = 1;\n' } } };
    if (refus) return { content: 'Tant pis.' };
    if (ecritures.length <= vides) return { content: 'Je vais d’abord réfléchir à la somme.' };
    return done === 0 ? edit(ANCIEN, ecrit) : { content: 'Fait.' };
  }
  if (system.includes(FIX_MARKER)) {
    if (!corrections.includes(demande)) corrections.push(demande);
    return done === 0 && corrige ? edit(ecrit, corrige) : { content: 'Je ne vois rien à changer.' };
  }
  return { content: 'Je ne sais pas.' };
}

/**
 * `lent` : l'essai sans rapport dépasse son délai dans la série complète ; `toujours` : rejoué seul aussi, à cause du code
 * de la mission ; `sans elle` : partout dès la référence passée, même avec l'ancien code (un PC chargé).
 */
function depot(nom: string, lent: 'non' | 'une fois' | 'toujours' | 'sans elle' | 'un des deux' | 'déjà avant' | 'déjà faux avant' | 'faux autrement' | 'lent avant'): string {
  const path = join(base, nom);
  createFixtureRepo(path);
  const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as object;
  writeFileSync(join(path, 'package.json'), `${JSON.stringify({ ...pkg, name: nom }, null, 2)}\n`);
  writeFileSync(join(path, 'src/total.mjs'), `${ANCIEN}\n`);
  writeFileSync(
    join(path, 'scripts/test.mjs'),
    `import { existsSync, writeFileSync } from 'node:fs';
import { total } from '../src/total.mjs';
const seul = process.argv[2];
const change = total([5, 5]) !== 2;
const passe = ${JSON.stringify(join(base, `${nom}.passe`).replace(/\\/g, '/'))};
const charge = ${JSON.stringify(lent === 'sans elle' || lent === 'un des deux' || lent === 'déjà avant' || lent === 'déjà faux avant')} && existsSync(passe);
const casse = ${JSON.stringify(lent === 'déjà faux avant')};
const deja = ${JSON.stringify(lent === 'déjà avant')};
const bloque = ${JSON.stringify(lent === 'un des deux')} && change;
const autrement = ${JSON.stringify(lent === 'faux autrement')};
const avant = ${JSON.stringify(lent === 'lent avant')} && !existsSync(passe);
writeFileSync(passe, '');
const lent = charge || change && (${JSON.stringify(lent)} === 'toujours' || (${JSON.stringify(lent)} === 'une fois' && !seul));
const faux = !seul && total([1, 1]) !== 2;
if (lent) console.log(' FAIL  src/lent.test.mjs > sans rapport\\nError: Test timed out in 5000ms.');
if (deja) console.log(' FAIL  src/lent.test.mjs > déjà lent\\nError: Test timed out in 5000ms.');
if (casse) console.log(' FAIL  src/lent.test.mjs > déjà faux\\nAssertionError: faux depuis toujours');
if (autrement) console.log(' FAIL  src/lent.test.mjs > déjà faux\\nAssertionError: obtenu ' + total([5, 5]));
if (avant) console.log(' FAIL  src/lent.test.mjs > lent au départ\\nError: Test timed out in 5000ms.');
if (bloque) console.log(' FAIL  src/lent.test.mjs > bloqué par la mission\\nError: Test timed out in 5000ms.');
if (faux) console.log(' FAIL  src/total.test.mjs > somme\\nAssertionError: faux');
const rates = Number(lent) + Number(faux) + Number(bloque) + Number(deja) + Number(casse) + Number(autrement) + Number(avant);
console.log('      Tests  ' + (rates ? rates + ' failed | ' : '') + (4 - rates) + ' passed (4)');
process.exit(rates ? 1 : 0);
`,
  );
  git(path, 'add', '-A');
  git(path, 'commit', '-qm', 'total');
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

async function mission(nom: string, cas: { ecrit?: string; corrige?: string; remarque?: string; lent?: 'une fois' | 'toujours' | 'sans elle' | 'un des deux' | 'déjà avant' | 'déjà faux avant' | 'faux autrement' | 'lent avant'; vides?: number; refus?: boolean }) {
  ecrit = cas.ecrit ?? JUSTE;
  corrige = cas.corrige ?? null;
  remarque = cas.remarque ?? null;
  corrections = [];
  ecritures = [];
  vides = cas.vides ?? 0;
  refus = cas.refus ?? false;
  diagnostics = [];
  const h = createHarness({ base, repo: join(base, 'Jarvis'), fake, developer: { codeModel: CODE }, answer: () => !refus });
  await h.instance.validate(join(base, 'Jarvis'));
  await h.instance.importProject(depot(nom, cas.lent ?? 'non'));
  const done = await h.instance.startMission('modify', 'Le total doit additionner les nombres de la liste.', true, nom);
  const series = h.ran.filter((item) => item.display.startsWith('npm test')).map((item) => item.display);
  await h.instance.discardTask();
  return { mission: done.mission!, task: done.codeTask!, series };
}

describe('une mission ne corrige pas ce qui n’est pas en panne (tâche 03l)', () => {
  it('un essai sans rapport dépasse son délai : rejoué seul, vert, la mission continue sans correction', async () => {
    const { mission: m, task, series } = await mission('retard', { lent: 'une fois' });
    expect(series.at(-1)).toBe('npm test -- src/lent.test.mjs');
    expect(corrections).toHaveLength(0);
    expect(task.attempts).toBe(0);
    expect(task.runs[0]!.results.at(-1)!.summary).toContain('rejoué seul');
    expect(m.verdict).toBe('success');
  }, 180_000);

  it('encore rouge rejoué seul : c’est un vrai échec, il se corrige', async () => {
    const { mission: m } = await mission('bloque', { lent: 'toujours' });
    expect(corrections.length).toBeGreaterThan(0);
    expect(m.verdict).toBe('failed');
  }, 180_000);

  it('trop lent aussi avec l’ancien code : pas à corriger, et le rapport le dit (tâche 03t)', async () => {
    const { mission: m, task } = await mission('charge', { lent: 'sans elle' });
    expect(existsSync(join(base, 'charge.passe'))).toBe(true);
    expect(corrections).toHaveLength(0);
    expect(m.verdict).toBe('success');
    expect(task.report?.markdown).toContain('src/lent.test.mjs : toujours rouge');
    expect(m.summary).toContain('src/lent.test.mjs : toujours rouge');
    // La vraie sortie reste écrite : la commande n'a pas rendu 0.
    expect(task.runs.at(-1)!.results.at(-1)!.exitCode).toBe(1);
    expect(m.evidence?.commands.at(-1)?.exitCode).toBe(1);
    // La mission est bien livrée avec son code, pas avec l'ancien.
    expect(JSON.stringify(task.diff)).toContain('reduce');
  }, 180_000);

  it('deux essais trop lents dans le même fichier, un seul vient de la mission : elle n’est pas « Réussie » (tâche 03t)', async () => {
    const { mission: m, task } = await mission('melange', { lent: 'un des deux' });
    expect(task.runs[0]!.newFailures.join()).toContain('bloqué par la mission');
    expect(m.verdict).toBe('failed');
  }, 180_000);

  it('un essai déjà trop lent au départ n’est pas dit « corrigé » (tâche 03t)', async () => {
    const { task } = await mission('deja', { lent: 'déjà avant' });
    expect(corrections).toHaveLength(0);
    expect(task.runs[0]!.newFailures).toEqual([]);
    expect(task.runs[0]!.fixed).toEqual([]);
    // Trop lent au départ aussi : rejoué avec l'ancien code comme l'autre, donc mis à part (30/12, carte 03t).
    expect(task.runs[0]!.results.at(-1)!.setAside).toEqual(['test src/lent.test.mjs > déjà lent', 'test src/lent.test.mjs > sans rapport']);
  }, 180_000);

  it('le fichier lent a aussi un essai déjà rouge : il ne compte ni pour ni contre (tâche 03t)', async () => {
    const { mission: m, task } = await mission('casse', { lent: 'déjà faux avant' });
    expect(corrections).toHaveLength(0);
    expect(task.runs[0]!.newFailures).toEqual([]);
    expect(task.runs[0]!.fixed).toEqual([]);
    // Testeur, 30/12, 3 h 34 (décision écrite sur la carte) : l'essai rouge dès la mesure de départ ne fait plus échouer
    // la mission. Avant, l'attendu était « failures: [déjà faux] » et un verdict rouge, pendant que le rapport disait « Réussie ».
    expect(task.runs[0]!.results.at(-1)!.setAside).toEqual(['test src/lent.test.mjs > sans rapport', 'test src/lent.test.mjs > déjà faux']);
    expect(task.runs[0]!.results.at(-1)!.failures).toEqual([]);
    expect(task.runs[0]!.results.at(-1)!.exitCode).toBe(1);
    expect(task.runs[0]!.aside?.join(' ')).toContain('déjà faux : déjà rouge avant la mission');
    expect(m.verdict).toBe('success');
    // Vu dans le résultat, pas seulement dans le journal.
    expect(m.summary).toContain('déjà faux : déjà rouge avant la mission');
    expect(task.report?.markdown).toContain('déjà faux : déjà rouge avant la mission');
    expect((m.summary ?? '').split('À savoir')[0]).not.toContain('sans rapport');
    expect((m.summary ?? '').split('À savoir')[0]).not.toContain('déjà faux');
  }, 180_000);

  it('déjà rouge au départ, mais plus du même échec : la mission y est pour quelque chose, jamais « Réussie » (tâche 03t)', async () => {
    const { mission: m, task } = await mission('autrement', { lent: 'faux autrement' });
    expect(corrections).toHaveLength(0);
    expect(task.runs[0]!.unsure).toEqual(['src/lent.test.mjs > déjà faux : déjà rouge avant la mission, mais son échec a changé']);
    // La tâche et la mission disent la même chose.
    expect(m.summary).toContain('Pas « Réussie »');
    expect(m.summary).toContain('son échec a changé');
    expect(task.report?.markdown).toContain('Pas « Réussie »');
    expect(task.report?.markdown).toContain('son échec a changé');
    expect(task.runs[0]!.results.at(-1)!.setAside).toBeUndefined();
    expect(m.verdict).toBe('failed');
  }, 180_000);

  it('trop lent au départ, vert ensuite : ni un tort, ni une réparation (tâche 03t, carte 16)', async () => {
    const { mission: m, task } = await mission('avant', { lent: 'lent avant' });
    expect(task.baseline!.at(-1)!.failures).toEqual(['test src/lent.test.mjs > lent au départ']);
    expect(task.runs[0]!.fixed).toEqual([]);
    expect(m.verdict).toBe('success');
  }, 180_000);

  it('son essai est rouge, avec un essai déjà rouge dans le fichier lent : il ne voit que le sien (tâche 03t)', async () => {
    const { task } = await mission('casse-deux', { ecrit: FAUX, corrige: JUSTE, lent: 'déjà faux avant' });
    expect(corrections).toHaveLength(1);
    for (const vu of [...corrections, ...diagnostics]) expect(vu).not.toContain('lent.test.mjs > sans rapport');
    expect(task.runs[0]!.newFailures).toEqual(['test: test src/total.test.mjs > somme']);
    expect(task.runs.at(-1)!.newFailures).toEqual([]);
  }, 180_000);

  it('son essai et un essai trop lent sont rouges : il ne voit que le sien (tâche 03t)', async () => {
    const { mission: m, task } = await mission('deux', { ecrit: FAUX, corrige: JUSTE, lent: 'sans elle' });
    expect(task.runs[0]!.newFailures).toEqual(['test: test src/total.test.mjs > somme']);
    expect(corrections).toHaveLength(1);
    for (const vu of [...corrections, ...diagnostics]) {
      expect(vu).toContain('src/total.test.mjs');
      expect(vu).not.toContain('lent.test');
    }
    expect(m.verdict).toBe('success');
    expect(task.runs[0]!.aside).toHaveLength(1);
    expect(task.runs.at(-1)!.aside?.[0]).toContain('avec ou sans le code de la mission');
  }, 180_000);

  it('une contrainte que personne n’a écrite ne bloque pas, et la remarque reste lisible', async () => {
    const { mission: m, task } = await mission('inventee', { remarque: REMARQUE_INVENTEE });
    expect(corrections).toHaveLength(0);
    expect(task.review?.blocking).toEqual([]);
    expect(task.review?.findings[0]?.message).toContain('Ne bloque pas');
    expect(m.verdict).toBe('success');
  }, 180_000);

  it('la même, dont le relecteur montre le passage : elle bloque', async () => {
    passage = 'additionner les nombres de la liste';
    try {
      const { mission: m, task } = await mission('prouvee', { remarque: REMARQUE_INVENTEE });
      expect(task.review?.blocking).toHaveLength(1);
      expect(m.verdict).toBe('failed');
    } finally {
      passage = null;
    }
  }, 180_000);

  it('une vraie remarque bloque ; la demande est sous les yeux de celui qui diagnostique et corrige ; rien d’écrit = tests pas relancés', async () => {
    const { mission: m, task, series } = await mission('vraie', { remarque: REMARQUE_VRAIE });
    expect(task.review?.blocking).toHaveLength(1);
    expect(diagnostics[0]).toContain('Le total doit additionner les nombres de la liste.');
    expect(corrections).toHaveLength(2);
    expect(corrections[0]).toContain('Le total doit additionner les nombres de la liste.');
    expect(corrections[0]).not.toContain('tu n’as modifié aucun fichier');
    expect(corrections[1]).toContain('tu n’as modifié aucun fichier');
    // La référence et un seul essai : aucune série sur un code identique.
    expect(series).toEqual(['npm test', 'npm test']);
    expect(m.verdict).toBe('failed');
    expect(task.report?.markdown).toContain('n’a changé aucun fichier');
  }, 180_000);

  it('rien d’écrit une fois : une seconde chance, et la mission va au bout (tâche 03p)', async () => {
    const { mission: m } = await mission('videun', { vides: 1 });
    expect(ecritures).toHaveLength(2);
    expect(ecritures[1]).toContain('src/total.mjs (pas encore modifié)');
    expect(m.verdict).toBe('success');
  }, 180_000);

  it('rien d’écrit deux fois : une phrase claire, et ce que le modèle a répondu reste avec la mission (tâche 03p)', async () => {
    const { mission: m, task } = await mission('videdeux', { vides: 9 });
    expect(ecritures).toHaveLength(2);
    expect(m.summary).toBe(`Échec : Le modèle ${CODE} n’a écrit aucun fichier, même relancé. Ta copie n’a pas changé.`);
    expect(m.status).toBe('failed');
    expect(JSON.stringify(m.steps)).toContain('Je vais d’abord réfléchir à la somme.');
    expect(task.report?.markdown).toContain('Passage 2 : 0 action(s), il s’est arrêté de lui-même.');
  }, 180_000);

  it('une écriture refusée n’est pas « rien d’écrit » : pas de seconde chance, et le refus est dit (tâche 03p)', async () => {
    const { mission: m } = await mission('refusee', { refus: true });
    expect(ecritures).toHaveLength(1);
    expect(m.summary).toBe('Échec : rien n’est écrit, la carte de confirmation n’a pas été acceptée. Ta copie n’a pas changé.');
  }, 180_000);

  it('un vrai échec est corrigé comme avant', async () => {
    const { mission: m, task } = await mission('echec', { ecrit: FAUX, corrige: JUSTE });
    expect(task.runs.map((run) => run.ok)).toEqual([false, true]);
    expect(m.verdict).toBe('success');
  }, 180_000);
});
