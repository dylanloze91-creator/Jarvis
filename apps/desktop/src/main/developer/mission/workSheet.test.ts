import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DESIGN_MARKER, GOAL_MARKER, REVIEW_MARKER } from '@jarvis/core';
import { createHarness } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { createFixtureRepo, taskScript } from '../task/taskWorkflow.testkit.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-fiche-'));
const repo = join(base, 'Jarvis');
const CODE = 'scripte:fiche';
const fake = new FakeOllama();
const loop = taskScript();
/** Ce que l'ARCHITECTE a reçu, mission après mission. */
const designs: string[] = [];
const goals: string[] = [];

function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const prompt = body.messages.find((m) => m.role === 'user')?.content ?? '';
  if (system.includes(GOAL_MARKER)) {
    goals.push(prompt);
    return { content: JSON.stringify({ goal: 'g', questions: [], criteria: ['tests verts'] }) };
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

describe('fiche de travail : la mission suivante sait ce qui vient d’être fait', () => {
  it('fichiers du dernier travail, appliqué puis annulé, même après un redémarrage', async () => {
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    const first = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', true);
    expect(first.codeTask?.report?.verdict).toBe('success');
    expect(designs[0]).not.toContain('Fiche de travail');
    expect(first.mission?.changed?.files).toEqual(expect.arrayContaining(['src/version.ts', 'src/index.ts']));
    expect(first.mission?.applied).toBeUndefined();

    await h.instance.applyTask();
    const applied = await h.instance.listMissions();
    expect(applied.missions?.[0]?.applied).toBe(true);

    await h.instance.revertTask();
    expect((await h.instance.listMissions()).missions?.[0]?.applied).toBe(false);
    await h.instance.discardTask();

    // Un autre Jarvis, relancé : la fiche vient du disque.
    const later = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await later.instance.validate(repo);
    await later.instance.startMission('modify', 'Non, mets-la plutôt en minuscules.', true);
    const seen = designs[1]!;
    expect(seen).toContain('Demande : Non, mets-la plutôt en minuscules.');
    expect(seen).toContain('Dernier travail : « Ajoute une constante VERSION et exporte-la. »');
    expect(seen).toContain('annulée par l’utilisateur : le projet ne la contient plus');
    expect(seen).toContain('src/version.ts');
    expect(goals[1]).toContain('Fiche de travail');
    await later.instance.discardTask();
  }, 240_000);
});
