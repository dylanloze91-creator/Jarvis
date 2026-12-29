import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { canResume, DESIGN_MARKER, GOAL_MARKER, keptWork, REVIEW_MARKER, type MissionState } from '@jarvis/core';
import { createHarness } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { createFixtureRepo, taskScript } from '../task/taskWorkflow.testkit.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-reprise-'));
const repo = join(base, 'Jarvis');
const CODE = 'scripte:reprise';
const fake = new FakeOllama();
const loop = taskScript();
/** Ce que l'ARCHITECTE a reçu, mission après mission. */
const designs: string[] = [];
const goals: string[] = [];
let asking = false;

function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const prompt = body.messages.find((m) => m.role === 'user')?.content ?? '';
  if (system.includes(GOAL_MARKER)) {
    goals.push(prompt);
    return { content: JSON.stringify({ goal: 'g', questions: asking ? ['Quel nom ?'] : [], criteria: ['tests verts'] }) };
  }
  if (system.includes(DESIGN_MARKER)) {
    designs.push(prompt);
    return {
      content: JSON.stringify({
        architecture: 'src/version.ts réexporté par src/index.ts.',
        modules: [{ name: 'version', responsibility: 'constante', files: ['src/version.ts'] }],
        technologies: [{ name: 'TypeScript', reason: 'déjà là', local: true }],
        risks: [],
      }),
    };
  }
  if (system.includes(REVIEW_MARKER)) return { content: '{"verdict": "ok", "issues": []}' };
  return loop(body);
}

beforeAll(async () => {
  mkdirSync(join(base, 'home'), { recursive: true });
  createFixtureRepo(repo);
  await fake.start();
  fake.installed.set(CODE, 3e9);
  fake.scripts.set(CODE, script);
});
afterAll(async () => {
  await fake.stop();
  rmSync(base, { recursive: true, force: true });
});

/** Les fichiers de missions écrits sous `base`. */
function missionFiles(dir = base): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.json') && /missions$/u.test(e.parentPath))
    .map((e) => join(e.parentPath, e.name));
}

describe('reprendre une mission arrêtée en route', () => {
  it('PC éteint pendant le code : objectif et conception gardés, travail fini', async () => {
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    const done = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', true);
    expect(done.codeTask?.report?.verdict).toBe('success');
    await h.instance.discardTask();
    const id = done.mission!.id;

    // Ce que le disque garde quand le PC s'éteint pendant l'écriture du code.
    const file = missionFiles().find((f) => f.endsWith(`${id}.json`))!;
    const cut = JSON.parse(readFileSync(file, 'utf8')) as MissionState;
    cut.status = 'task';
    cut.verdict = null;
    delete cut.changed;
    delete cut.applied;
    writeFileSync(file, JSON.stringify(cut));

    const later = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await later.instance.validate(repo);
    const listed = (await later.instance.listMissions()).missions!.find((m) => m.id === id)!;
    expect(canResume(listed)).toBe(true);
    const before = { goals: goals.length, designs: designs.length };
    const resumed = await later.instance.resumeMission(id);
    expect(resumed.mission?.resumedFrom).toBe(id);
    expect(resumed.codeTask?.report?.verdict).toBe('success');
    expect({ goals: goals.length, designs: designs.length }).toEqual(before);
    expect(resumed.mission?.steps.find((s) => s.id === 'design')?.status).toBe('done');
    expect((JSON.parse(readFileSync(file, 'utf8')) as MissionState).status).toBe('cancelled');
    await later.instance.discardTask();
  }, 240_000);

  it('des questions restaient sans réponse : elles sont reposées, pas sautées', async () => {
    asking = true;
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    const waiting = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', false);
    expect(waiting.mission?.status).toBe('waiting-answers');
    const later = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await later.instance.validate(repo);
    const count = goals.length;
    const again = await later.instance.resumeMission(waiting.mission!.id);
    expect(goals.length).toBe(count);
    expect(again.mission?.status).toBe('waiting-answers');
    expect(again.mission?.goal?.questions).toEqual(['Quel nom ?']);
    const end = await later.instance.answerMission(['VERSION']);
    expect(end.codeTask?.report?.verdict).toBe('success');
    await later.instance.discardTask();
    asking = false;
  }, 240_000);

  it('une mission interrompue, seulement ouverte, ne bloque plus les suivantes', async () => {
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    const file = missionFiles()[0]!;
    const cut = JSON.parse(readFileSync(file, 'utf8')) as MissionState;
    writeFileSync(file, JSON.stringify({ ...cut, status: 'running' }));
    const opened = await h.instance.openMission(cut.id);
    expect(opened.mission?.status).toBe('cancelled');
    expect(opened.mission?.summary).toContain('Interrompue');
  }, 60_000);

  it('Jarvis fermé pendant une mission : au retour c’est dit, et une autre peut partir', async () => {
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    const file = missionFiles()[0]!;
    const cut = JSON.parse(readFileSync(file, 'utf8')) as MissionState;
    writeFileSync(file, JSON.stringify({ ...cut, status: 'task' }));
    const back = await h.instance.listProjects();
    expect(back.notice).toContain('a été coupée quand Jarvis s’est fermé');
    expect(back.mission).toMatchObject({ id: cut.id, status: 'cancelled' });
    expect((JSON.parse(readFileSync(file, 'utf8')) as MissionState).status).toBe('cancelled');
    expect(h.instance.workInProgress()).toBe(false);
  }, 60_000);

  it('réussie, appliquée ou d’un autre type : pas de reprise ; conception abîmée : refaite', () => {
    const base = { kind: 'modify', status: 'failed', verdict: null } as const;
    expect(canResume(base)).toBe(true);
    expect(canResume({ ...base, status: 'finished' })).toBe(false);
    expect(canResume({ ...base, applied: false })).toBe(false);
    expect(canResume({ ...base, kind: 'new-project' })).toBe(false);
    const broken = {
      status: 'failed',
      goal: { goal: 'g', questions: [], criteria: [] },
      answers: [],
      steps: [{ id: 'design', actor: 'ARCHITECT', status: 'done', output: 'abîmé' }],
    } as unknown as MissionState;
    expect(keptWork(broken).design).toBeNull();
    expect(keptWork(broken).goal?.goal).toBe('g');
  });
});
