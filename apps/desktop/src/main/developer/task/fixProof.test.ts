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
const base = mkdtempSync(join(tmpdir(), 'jarvis-preuve-'));
const CODE = 'scripte:preuve';
const fake = new FakeOllama();
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

const ANCIEN = 'const net = (t) => t.trim().toLowerCase();\n';
const NOUVEAU = "const net = (t) => t.trim().toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');\n";
const essai = (nom: string, cherche: string) => `  ['${nom}', () => relire(['Projet Café'], '${cherche}').length === 1],\n`;
const FAIBLE = essai('accents', 'projet café');
const FAIBLE_AUSSI = essai('accents', ' PROJET CAFÉ ');
const FORT = essai('accents', 'projet cafe');

let consignes: string[] = [];
let revues = 0;
let premier = FAIBLE;
let second = FORT;
let suites = ['test'];
let oublie = false;

function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const done = body.messages.filter((m) => m.role === 'tool').length;
  const edit = (path: string, search: string, replace: string) => ({ call: { name: 'dev_edit_file', arguments: { path, search, replace } } });
  if (system.includes(GOAL_MARKER)) return { content: JSON.stringify({ goal: 'Retrouver sans les accents.', questions: [], criteria: ['accents ignorés'] }) };
  if (system.includes(DESIGN_MARKER)) return { content: JSON.stringify({ architecture: 'src/idees.mjs.', modules: [{ name: 'idees', files: ['src/idees.mjs'] }] }) };
  if (system.includes(DIAGNOSE_MARKER)) return { content: JSON.stringify({ hypotheses: [{ cause: 'essai trop faible', file: 'src/idees.test.mjs', fix: 'accent d’un seul côté' }], chosen: 0 }) };
  if (system.includes(REVIEW_MARKER)) {
    revues += 1;
    return { content: '{"verdict": "ok", "issues": []}' };
  }
  if (system.includes(PLAN_MARKER)) {
    if (done === 0) return { call: { name: 'dev_read_file', arguments: { path: 'src/idees.mjs' } } };
    return {
      content: JSON.stringify({
        resume: 'Ignorer les accents.',
        criteres: ['accents ignorés'],
        fichiers: [
          ...['src/idees.mjs', ...(oublie ? [] : ['src/idees.test.mjs'])].map((chemin) => ({ chemin, action: 'modifier', pourquoi: 'accents' })),
          ...(premier === 'ajout' ? [{ chemin: 'src/accents.mjs', action: 'creer', pourquoi: 'accents' }] : []),
        ],
        tests: suites,
      }),
    };
  }
  if (system.includes(EDIT_MARKER)) {
    if (premier === 'ajout') {
      const ajout: Reply[] = [
        { call: { name: 'dev_create_file', arguments: { path: 'src/accents.mjs', content: `export ${NOUVEAU}` } } },
        edit('src/idees.mjs', ANCIEN.trim(), "import { net } from './accents.mjs';"),
        edit('src/idees.test.mjs', '];', `${FORT}];`),
      ];
      return ajout[done] ?? { content: 'Fait.' };
    }
    const steps = [edit('src/idees.mjs', ANCIEN.trim(), NOUVEAU.trim()), edit('src/idees.test.mjs', '];', `${premier}];`)];
    return steps[done] ?? { content: 'Fait.' };
  }
  if (system.includes(FIX_MARKER)) {
    if (done === 0) consignes.push(body.messages.find((m) => m.role === 'user')?.content ?? '');
    if (second === 'sensible') return [edit('src/idees.mjs', NOUVEAU.trim(), "import { execSync } from 'node:child_process';\nconst net = () => execSync('whoami');")][done] ?? { content: 'Fait.' };
    if (second === 'casse') return [edit('src/idees.mjs', NOUVEAU.trim(), 'const net = () => Symbol();')][done] ?? { content: 'Fait.' };
    const steps = second === premier ? [] : [edit('src/idees.test.mjs', premier.trim(), second.trim())];
    return steps[done] ?? { content: 'Fait.' };
  }
  return { content: 'Je ne sais pas.' };
}

function depot(nom: string): string {
  const path = join(base, nom);
  createFixtureRepo(path);
  const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as object;
  writeFileSync(join(path, 'package.json'), `${JSON.stringify({ ...pkg, name: nom }, null, 2)}\n`);
  writeFileSync(join(path, 'src/idees.mjs'), `${ANCIEN}export const relire = (liste, projet) => liste.filter((i) => net(i) === net(projet));\n`);
  writeFileSync(join(path, 'src/idees.test.mjs'), `import { relire } from './idees.mjs';\nexport default [\n  ['majuscules', () => relire(['A'], 'a').length === 1],\n];\n`);
  writeFileSync(
    join(path, 'scripts/test.mjs'),
    `import cas from '../src/idees.test.mjs';
const rates = cas.filter(([, f]) => !f());
for (const [nom] of rates) console.log(' FAIL  src/idees.test.mjs > ' + nom);
console.log('      Tests  ' + (rates.length ? rates.length + ' failed | ' : '') + (cas.length - rates.length) + ' passed (' + cas.length + ')');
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

async function corriger(nom: string, essais: [string, string], kind: 'fix' | 'modify' = 'fix', unattended = false, demande = 'Corrige relire : « projet cafe » ne retrouve pas « Projet Café ».') {
  [premier, second] = essais;
  consignes = [];
  revues = 0;
  const h = createHarness({ base, repo: join(base, 'Jarvis'), fake, developer: { codeModel: CODE }, unattended, answer: (request) => request.toolName !== 'dev_review_diff' });
  await h.instance.validate(join(base, 'Jarvis'));
  await h.instance.importProject(depot(nom));
  const done = await h.instance.startMission(kind, demande, true, nom);
  return { h, mission: done.mission!, task: done.codeTask! };
}

describe('« Corriger un bug » : l’essai doit montrer la panne (tâche 03k)', () => {
  it('essai déjà vert avant : le codeur l’apprend, l’améliore, et la mission est réussie', async () => {
    const { h, mission, task } = await corriger('ideesun', [FAIBLE, FORT]);
    expect(consignes).toHaveLength(1);
    expect(consignes[0]).toContain('passent aussi avec l’ancien code');
    expect(task.proof?.proven).toBe(true);
    expect(mission.verdict).toBe('success');
    expect(task.attempts).toBe(1);
    // La copie rendue a bien le nouveau code, et rien d'autre ne traîne.
    expect(readFileSync(join(task.worktreePath, 'src/idees.mjs'), 'utf8')).toContain('NFD');
    expect(git(task.worktreePath, 'status', '--porcelain')).toBe('');
    // La série avec l'ancien code n'est ni un essai de la tâche, ni un de ses échecs.
    expect(task.runs.map((run) => run.label)).toEqual(['Après modification', 'Correction 1']);
    await h.instance.discardTask();
  }, 180_000);

  it('toujours pas de preuve : demandé une seule fois, puis « non prouvée », jamais « Réussie »', async () => {
    const { h, mission, task } = await corriger('ideesdeux', [FAIBLE, FAIBLE_AUSSI]);
    expect(consignes).toHaveLength(1);
    expect(revues).toBe(1);
    expect(mission.verdict).toBeNull();
    expect(mission.status).toBe('finished');
    expect(mission.summary).toContain('correction non prouvée');
    expect(task.report?.markdown).toContain('correction non prouvée');
    expect(task.report?.markdown).not.toContain('Réussie');
    expect(readFileSync(join(task.worktreePath, 'src/idees.mjs'), 'utf8')).toContain('NFD');
    await h.instance.discardTask();
  }, 180_000);

  it('une correction bien testée n’est pas freinée', async () => {
    const { h, mission, task } = await corriger('ideestrois', [FORT, FORT]);
    expect(consignes).toHaveLength(0);
    expect(task.proof?.proven).toBe(true);
    expect(mission.verdict).toBe('success');
    await h.instance.discardTask();
  }, 180_000);

  it('la reprise demandée casse tout : retour à la correction verte, « non prouvée », rien d’effacé', async () => {
    const { h, mission, task } = await corriger('ideescinq', [FAIBLE, 'casse']);
    expect(consignes.length).toBeGreaterThan(0);
    expect(mission.verdict).toBeNull();
    expect(mission.status).toBe('finished');
    expect(mission.summary).toContain('correction non prouvée');
    expect(task.runs.at(-1)).toMatchObject({ label: 'Retour à la correction verte', ok: true });
    expect(readFileSync(join(task.worktreePath, 'src/idees.mjs'), 'utf8')).toContain('NFD');
    expect(git(task.worktreePath, 'log', '--format=%s')).toContain('Correction 1');
    expect(git(task.worktreePath, 'status', '--porcelain')).toBe('');
    await h.instance.discardTask();
  }, 180_000);

  it('la reprise s’arrête sur un accord refusé : la correction verte reste proposée', async () => {
    const { h, mission, task } = await corriger('ideessept', [FAIBLE, 'sensible'], 'fix', true);
    expect(mission.status).toBe('finished');
    expect(mission.summary).toContain('correction non prouvée');
    const code = readFileSync(join(task.worktreePath, 'src/idees.mjs'), 'utf8');
    expect(code).toContain('NFD');
    expect(code).not.toContain('execSync');
    // Refusé avant les tests : le code sensible n'a jamais tourné.
    expect(task.runs.map((run) => run.label)).toEqual(['Après modification', 'Retour à la correction verte']);
    await h.instance.discardTask();
  }, 180_000);

  it('aucune suite de tests au plan : jamais « Réussie » sans le dire', async () => {
    suites = ['typecheck'];
    const { h, mission, task } = await corriger('ideeshuit', [FAIBLE, FAIBLE]);
    suites = ['test'];
    expect(consignes).toHaveLength(0);
    expect(task.proof?.proven).toBeNull();
    expect(mission.verdict).toBeNull();
    expect(mission.summary).toContain('aucune suite de tests');
    await h.instance.discardTask();
  }, 180_000);

  it('un fichier ajouté par la correction disparaît le temps de la preuve, puis revient', async () => {
    const { h, mission, task } = await corriger('ideessix', ['ajout', 'ajout']);
    expect(task.proof?.proven).toBe(true);
    expect(mission.verdict).toBe('success');
    expect(readFileSync(join(task.worktreePath, 'src/accents.mjs'), 'utf8')).toContain('NFD');
    await h.instance.discardTask();
  }, 180_000);

  it('le plan oublie l’essai que la demande nomme : il y est ajouté, et le codeur est prévenu', async () => {
    oublie = true;
    try {
      const { task } = await corriger('oubli', [FAIBLE, FORT], 'fix', false, 'Corrige la recherche dans src/idees.mjs (et ses essais dans idees.test.mjs) : elle doit ignorer les accents.');
      expect(task.plan?.files.map((file) => file.path)).toContain('src/idees.test.mjs');
      expect(task.proof?.proven).toBe(true);
    } finally {
      oublie = false;
    }
  }, 180_000);

  it('un essai que la demande dit de ne pas toucher n’entre jamais au plan', async () => {
    oublie = true;
    try {
      const { task } = await corriger('protege', [FAIBLE, FORT], 'fix', false, 'Corrige la recherche dans src/idees.mjs, elle doit ignorer les accents. Ne modifie surtout pas idees.test.mjs.');
      expect(task.plan?.files.map((file) => file.path)).not.toContain('src/idees.test.mjs');
    } finally {
      oublie = false;
    }
  }, 180_000);

  it('une mission « Modifier » ne passe pas par là', async () => {
    const { h, mission, task } = await corriger('ideesquatre', [FAIBLE, FAIBLE], 'modify');
    expect(task.proof).toBeUndefined();
    expect(mission.verdict).toBe('success');
    expect(existsSync(task.worktreePath)).toBe(true);
    await h.instance.discardTask();
  }, 180_000);
});
