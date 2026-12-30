import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DESIGN_MARKER, DIAGNOSE_MARKER, EDIT_MARKER, FIX_MARKER, GOAL_MARKER, PLAN_MARKER, REVIEW_MARKER } from '@jarvis/core';
import { createHarness, fakeOutcome } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { createFixtureRepo } from './taskWorkflow.testkit.js';

/**
 * Carte 03y : une mission juste, dont l'essai ajouté porte une faute de style. Faux modèle, vrais dépôts Git, vrais
 * essais, et un faux eslint (un petit script du dépôt d'essai, lancé pour de vrai par le lanceur de Jarvis).
 */
const base = mkdtempSync(join(tmpdir(), 'jarvis-style-mission-'));
const CODE = 'scripte:style';
const fake = new FakeOllama();
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

const ANCIEN = 'export const double = (n) => n + n;\n';
const NOUVEAU = 'export const double = (n) => n * 2;\n';
const FAUTE = "  ['zéro', () => { const inutile = 1; return double(0) === 0; }],\n";
const PROPRE = "  ['zéro', () => double(0) === 0],\n";
/** Un eslint d'essai : une faute par ligne qui déclare « inutile », au format d'eslint, code 1. */
const FAUX_ESLINT = `import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
let fautes = 0;
for (const fichier of process.argv.slice(2)) {
  const lignes = readFileSync(fichier, 'utf8').split('\\n');
  const vues = lignes.map((texte, i) => (texte.includes('const inutile') ? i + 1 : 0)).filter(Boolean);
  if (!vues.length) continue;
  console.log('\\n' + resolve(fichier));
  for (const n of vues) console.log('  ' + n + ":20  error  'inutile' is assigned a value but never used  no-unused-vars");
  fautes += vues.length;
}
if (fautes) console.log('\\n✖ ' + fautes + ' problems (' + fautes + ' errors, 0 warnings)');
process.exit(fautes ? 1 : 0);
`;

let consignes: string[] = [];
let corrige = true;
let accent = false;

function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const done = body.messages.filter((m) => m.role === 'tool').length;
  const edit = (path: string, search: string, replace: string) => ({ call: { name: 'dev_edit_file', arguments: { path, search, replace } } });
  if (system.includes(GOAL_MARKER)) return { content: JSON.stringify({ goal: 'Doubler par une multiplication.', questions: [], criteria: ['double(0) vaut 0'] }) };
  if (system.includes(DESIGN_MARKER)) return { content: JSON.stringify({ architecture: 'src/double.mjs.', modules: [{ name: 'double', files: ['src/double.mjs'] }] }) };
  if (system.includes(DIAGNOSE_MARKER)) return { content: JSON.stringify({ hypotheses: [{ cause: 'variable inutile', file: 'src/double.test.mjs', fix: 'la retirer' }], chosen: 0 }) };
  if (system.includes(REVIEW_MARKER)) return { content: '{"verdict": "ok", "issues": []}' };
  if (system.includes(PLAN_MARKER)) {
    if (done === 0) return { call: { name: 'dev_read_file', arguments: { path: 'src/double.mjs' } } };
    return {
      content: JSON.stringify({
        resume: 'Multiplier par deux.',
        criteres: ['double(0) vaut 0'],
        fichiers: [...['src/double.mjs', 'src/double.test.mjs'].map((chemin) => ({ chemin, action: 'modifier', pourquoi: 'double' })), ...(accent ? [{ chemin: 'src/zz-écran.mjs', action: 'creer', pourquoi: 'écran' }] : [])],
        tests: ['test'],
      }),
    };
  }
  if (system.includes(EDIT_MARKER))
    return (
      [
        edit('src/double.mjs', ANCIEN.trim(), NOUVEAU.trim()),
        edit('src/double.test.mjs', '];', `${FAUTE}];`),
        ...(accent ? [{ call: { name: 'dev_create_file', arguments: { path: 'src/zz-écran.mjs', content: 'export const ecran = 1;\n' } } }] : []),
      ][done] ?? { content: 'Fait.' }
    );
  if (system.includes(FIX_MARKER)) {
    if (done === 0) consignes.push(body.messages.find((m) => m.role === 'user')?.content ?? '');
    return (corrige ? [edit('src/double.test.mjs', FAUTE.trim(), PROPRE.trim())] : [])[done] ?? { content: 'Fait.' };
  }
  return { content: 'Je ne sais pas.' };
}

function depot(nom: string, avecStyle: boolean): string {
  const path = join(base, nom);
  createFixtureRepo(path);
  const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as object;
  writeFileSync(join(path, 'package.json'), `${JSON.stringify({ ...pkg, name: nom }, null, 2)}\n`);
  writeFileSync(join(path, 'src/double.mjs'), ANCIEN);
  writeFileSync(join(path, 'src/double.test.mjs'), `import { double } from './double.mjs';\nexport default [\n  ['deux', () => double(2) === 4],\n];\n`);
  writeFileSync(
    join(path, 'scripts/test.mjs'),
    `import cas from '../src/double.test.mjs';
const rates = cas.filter(([, f]) => !f());
for (const [nom] of rates) console.log(' FAIL  src/double.test.mjs > ' + nom);
console.log('      Tests  ' + (rates.length ? rates.length + ' failed | ' : '') + (cas.length - rates.length) + ' passed (' + cas.length + ')');
process.exit(rates.length ? 1 : 0);
`,
  );
  if (avecStyle) {
    mkdirSync(join(path, 'node_modules/eslint/bin'), { recursive: true });
    writeFileSync(join(path, 'node_modules/eslint/bin/eslint.js'), FAUX_ESLINT);
    writeFileSync(join(path, 'node_modules/eslint/package.json'), '{"name":"eslint","type":"module"}\n');
    writeFileSync(join(path, 'eslint.config.js'), 'export default [];\n');
  }
  git(path, 'add', '-A');
  // Le faux eslint doit arriver dans la copie isolée : `node_modules` est ignoré par le dépôt d'essai.
  if (avecStyle) git(path, 'add', '-f', 'node_modules/eslint');
  git(path, 'commit', '-qm', 'double');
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

async function mission(nom: string, options: { style: boolean; corrige: boolean; accent?: boolean }) {
  corrige = options.corrige;
  accent = options.accent === true;
  consignes = [];
  const h = createHarness({ base, repo: join(base, 'Jarvis'), fake, developer: { codeModel: CODE }, answer: (request) => request.toolName !== 'dev_review_diff',
    // `npm ci` viderait `node_modules`, donc le faux eslint du dépôt d'essai : il n'y a rien à installer ici.
    intercept: (_spec, display) => (/^npm ci(?: |$)/.test(display) ? fakeOutcome(display) : null),
  });
  await h.instance.validate(join(base, 'Jarvis'));
  await h.instance.importProject(depot(nom, options.style));
  const done = await h.instance.startMission('modify', 'Fais doubler par une multiplication, avec un essai pour zéro.', true, nom);
  return { h, mission: done.mission!, task: done.codeTask! };
}

describe('une mission contrôle le style des fichiers qu’elle a modifiés (carte 03y)', () => {
  it('une faute de style dans l’essai ajouté : elle revient au codeur avec la ligne et la règle, il la corrige, « Réussie »', async () => {
    const { h, mission: m, task } = await mission('styleun', { style: true, corrige: true });
    expect(consignes).toHaveLength(1);
    expect(consignes[0]).toContain('style : src/double.test.mjs, ligne 4, règle no-unused-vars');
    expect(m.verdict).toBe('success');
    expect(readFileSync(join(task.worktreePath, 'src/double.test.mjs'), 'utf8')).not.toContain('inutile');
    // Seuls les deux fichiers modifiés sont partis à eslint, sans option.
    expect(h.ran.filter((one) => one.display.startsWith('eslint ')).map((one) => one.display)).toEqual(Array(2).fill('eslint src/double.mjs src/double.test.mjs'));
    expect(h.ran.filter((one) => one.display.startsWith('eslint ')).every((one) => one.level !== 'denied')).toBe(true);
    await h.instance.discardTask();
  }, 180_000);

  it('la faute reste après les corrections : jamais « Réussie », et la faute est dans le rapport', async () => {
    const { h, mission: m, task } = await mission('styledeux', { style: true, corrige: false });
    expect(consignes.length).toBeGreaterThan(0);
    expect(m.verdict).not.toBe('success');
    expect(`${m.summary ?? ''}\n${task.report?.markdown ?? ''}`).toContain('style :');
    await h.instance.discardTask();
  }, 180_000);

  it('un fichier que le contrôle ne sait pas passer (nom accentué) est dit au journal, même quand un autre fichier a une faute', async () => {
    const { h, mission: m } = await mission('stylequatre', { style: true, corrige: true, accent: true });
    expect(m.verdict).toBe('success');
    const journal = JSON.stringify(h.states.at(-1));
    expect(journal).toContain('Style non contrôlé : 1 fichier(s)');
    expect(journal).toContain('zz-écran.mjs');
    expect(h.ran.filter((one) => one.display.startsWith('eslint ')).every((one) => !one.display.includes('zz-'))).toBe(true);
    await h.instance.discardTask();
  }, 180_000);

  it('un projet sans contrôle de style : rien n’est lancé, la mission est celle d’avant', async () => {
    const { h, mission: m } = await mission('styletrois', { style: false, corrige: true });
    expect(consignes).toHaveLength(0);
    expect(m.verdict).toBe('success');
    expect(h.ran.some((one) => one.display.startsWith('eslint'))).toBe(false);
    await h.instance.discardTask();
  }, 180_000);
});
