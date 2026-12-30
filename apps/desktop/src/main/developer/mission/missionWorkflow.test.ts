import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ASK_MARKER,
  DESIGN_MARKER,
  DIAGNOSE_MARKER,
  FIX_MARKER,
  GOAL_MARKER,
  REVIEW_MARKER,
} from '@jarvis/core';
import type { DeveloperState } from '../../../shared/developerIpc.js';
import { createHarness } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { createFixtureRepo, taskScript } from '../task/taskWorkflow.testkit.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-mission-'));
const repo = join(base, 'Jarvis');
const CODE = 'scripte:code';
const REV = 'scripte:relecteur';
const fake = new FakeOllama();
let reviews = 0;
let askQuestions = true;
let reviewContradicts = false;

const loop = taskScript();
function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const done = body.messages.filter((m) => m.role === 'tool').length;
  if (system.includes(GOAL_MARKER))
    return {
      content: JSON.stringify({
        goal: 'Une constante VERSION exportée par src/index.ts.',
        questions: askQuestions ? ['Quelle valeur pour VERSION ?'] : [],
        criteria: ['les tests ne montrent aucun nouvel échec'],
      }),
    };
  if (system.includes(DESIGN_MARKER)) {
    if (done === 0) return { call: { name: 'dev_read_file', arguments: { path: 'src/index.ts' } } };
    return {
      content: JSON.stringify({
        architecture: 'Un fichier src/version.ts, réexporté par src/index.ts.',
        modules: [{ name: 'version', responsibility: 'constante', files: ['src/version.ts'] }],
        technologies: [{ name: 'TypeScript', reason: 'déjà utilisé', local: true }],
        risks: [],
      }),
    };
  }
  if (system.includes(DIAGNOSE_MARKER)) {
    if (done === 0)
      return { call: { name: 'dev_read_file', arguments: { path: 'src/version.ts' } } };
    return {
      content: JSON.stringify({
        hypotheses: [
          { cause: 'marqueur TYPE_ERROR laissé', file: 'src/version.ts', fix: 'le retirer' },
        ],
      }),
    };
  }
  if (system.includes(REVIEW_MARKER)) {
    if (reviewContradicts)
      return {
        content: '{"verdict": "ok", "issues": [{"severity": "avertissement", "file": "src/version.ts", "message": "la version renvoyée n’est pas celle demandée", "contredit_la_demande": "oui"}]}',
      };
    reviews += 1;
    return {
      content:
        reviews === 1
          ? '{"verdict": "à revoir", "issues": [{"severity": "bloquant", "file": "src/version.ts", "message": "appel réseau non demandé"}]}'
          : '{"verdict": "ok", "issues": [{"severity": "info", "message": "rien à signaler"}]}',
    };
  }
  if (system.includes(ASK_MARKER)) {
    if (done === 0) return { call: { name: 'dev_read_file', arguments: { path: 'src/index.ts' } } };
    return {
      content: JSON.stringify({
        reponse: 'src/index.ts exporte un module vide.',
        fichiers: ['src/index.ts'],
        citations: [{ chemin: 'src/index.ts', extrait: 'export {};' }],
      }),
    };
  }
  // La revue reproche l'appel réseau : la seconde correction le retire.
  if (system.includes(FIX_MARKER) && reviews === 1 && done === 0)
    return {
      call: {
        name: 'dev_edit_file',
        arguments: { path: 'src/version.ts', search: 'export const ping = () => fetch("https://example.com");\n', replace: '' },
      },
    };
  return loop(body);
}

beforeAll(async () => {
  mkdirSync(join(base, 'home'), { recursive: true });
  createFixtureRepo(repo);
  await fake.start();
  fake.installed.set(CODE, 3e9);
  fake.installed.set(REV, 3e9);
  fake.scripts.set(CODE, script);
  fake.scripts.set(REV, script);
});
afterAll(async () => {
  await fake.stop();
  rmSync(base, { recursive: true, force: true });
});

describe('missions sur Jarvis (0.5.2)', () => {
  it('modifier : questions → réponses → conception → plan → tests → diagnostic → correction → revue bloquante → correction → revue ok', async () => {
    const h = createHarness({
      base,
      repo,
      fake,
      developer: { codeModel: CODE, roleModels: { REVIEWER: REV } },
    });
    await h.instance.validate(repo);
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();

    const asked = await h.instance.startMission(
      'modify',
      'Ajoute une constante VERSION et exporte-la.',
      false,
    );
    const waiting = asked.mission!;
    expect(waiting.status).toBe('waiting-answers');
    expect(waiting.goal?.questions).toEqual(['Quelle valeur pour VERSION ?']);
    expect(waiting.steps.find((s) => s.id === 'goal')).toMatchObject({
      status: 'waiting',
      model: CODE,
    });

    const done = await h.instance.answerMission(['1.0.0']);
    const mission = done.mission!;
    expect(done.codeTask?.report?.verdict).toBe('success');
    // Choix du responsable, 30/12, 7 h 12 (carte 03t) : cet attendu était l'inverse depuis octobre (0d89a981). Il visait un
    // succès déclaré sans preuve. Ici l'essai était rouge avant la mission, du même échec, dans un fichier qu'elle n'a pas
    // touché : l'ancien code prouve qu'elle n'y est pour rien. La mission est réussie, et l'essai est nommé.
    expect(mission.evidence?.status).toBe('success_verified');
    expect(mission.verdict).toBe('success');
    expect(mission.status, mission.summary ?? '').toBe('finished');
    expect(mission.summary).toContain('déjà rouge avant la mission');
    expect(mission.evidence?.declaredSuccess).toBe(true);
    expect(mission.answers).toEqual([
      { question: 'Quelle valeur pour VERSION ?', answer: '1.0.0' },
    ]);

    const steps = mission.steps.map((s) => `${s.id}:${s.actor}:${s.status}`);
    expect(steps).toEqual([
      'goal:REASONER:done',
      'design:ARCHITECT:done',
      'plan-1:CODER:done',
      'test-1:TESTER:done',
      'edit-1:CODER:done',
      'test-2:TESTER:done',
      'diagnose-1:DEBUGGER:done',
      'fix-1:CODER:done',
      'test-3:TESTER:done',
      'review-1:REVIEWER:failed',
      'diagnose-2:DEBUGGER:done',
      'fix-2:CODER:done',
      'test-4:TESTER:done',
      'review-2:REVIEWER:done',
    ]);
    const byId = Object.fromEntries(mission.steps.map((s) => [s.id, s]));
    expect(byId['design']!.output).toMatchObject({
      architecture: expect.stringContaining('src/version.ts'),
    });
    expect(byId['design']!.files).toEqual(['src/index.ts']);
    expect(byId['review-2']!.model).toBe(REV);
    expect(byId['fix-1']!.model).toBe(CODE);
    expect(byId['test-1']!.model).toBeUndefined();
    expect(byId['diagnose-1']!.files).toEqual(['src/version.ts']);

    const task = done.codeTask!;
    expect(task.model).toBe(CODE);
    expect(task.attempts).toBe(2);
    expect(task.review).toMatchObject({
      model: REV,
      blocking: [],
      separateCall: true,
      sameModelAsCoder: false,
    });
    expect(task.review?.independenceNote).toContain('appel distinct');
    // Carte 03w : la relecture n'est jamais annoncée comme un contrôle.
    expect(mission.summary).not.toMatch(/revue|relect/i);
    expect(mission.summary).toContain('ce n’est pas une garantie');
    expect(task.report?.markdown).not.toMatch(/verdict « ok »|0 remarque/);
    expect(task.report?.markdown).toContain('### Revue (REVIEWER, appel séparé)');

    expect(fake.unloaded).toEqual(expect.arrayContaining([CODE, REV]));

    const audited = await h.audit.list();
    const mine = audited.filter((e) => e.missionId === mission.id);
    expect(mine.every((e) => e.projectId === 'jarvis')).toBe(true);
    const roleOf = (tool: string) =>
      new Set(mine.filter((e) => e.toolName === tool).map((e) => e.role));
    expect(roleOf('dev_run_tests')).toEqual(new Set(['TESTER']));
    expect(roleOf('dev_create_file')).toEqual(new Set(['CODER']));
    expect([...roleOf('dev_read_file')]).toEqual(expect.arrayContaining(['ARCHITECT', 'DEBUGGER']));

    expect(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim()).toBe(
      head,
    );
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' })).toBe(
      '',
    );

    const restarted = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    const listed = await restarted.instance.listMissions();
    expect(listed.missions?.[0]).toMatchObject({
      id: mission.id,
      verdict: 'success',
      status: 'finished',
      evidenceStatus: mission.evidence?.status,
    });
    const reopened = await restarted.instance.openMission(mission.id);
    expect(reopened.mission?.steps).toHaveLength(14);
    await h.instance.discardTask();
  }, 180_000);

  it('le relecteur dit que le code contredit la demande : à relire, jamais « Réussie » (carte 03w)', async () => {
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE, roleModels: { REVIEWER: REV } } });
    await h.instance.validate(repo);
    askQuestions = false;
    reviewContradicts = true;
    try {
      const done = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', true);
      const mission = done.mission!;
      expect(mission.verdict, mission.summary ?? '').toBeNull();
      expect(mission.status).toBe('finished');
      expect(mission.evidence?.status).toBe('unverified');
      expect(mission.summary).toMatch(/^À relire : d’après le relecteur, le code contredit la demande : « src\/version\.ts : la version renvoyée/);
      expect(mission.summary).not.toContain('Réussie');
      expect(done.codeTask!.report?.markdown).toContain('**Verdict :** À relire : d’après le relecteur');
      expect(done.codeTask!.report?.markdown).not.toContain('Réussie :');
      await h.instance.discardTask();
    } finally {
      reviewContradicts = false;
      askQuestions = true;
    }
  }, 180_000);

  it('Codeur choisi mais absent d’Ollama : la mission dit qui écrit à sa place (tâche 03b)', async () => {
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE, roleModels: { CODER: 'gros-code:latest' } } });
    await h.instance.validate(repo);
    askQuestions = true;
    const state = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', false);
    expect(state.mission?.status).toBe('waiting-answers');
    expect(state.mission?.coderOverride).toEqual({ model: CODE, reason: `Codeur : tu as choisi « gros-code:latest », qui n’est pas dans Ollama. C’est « ${CODE} » qui écrit le code.` });
    const question = await h.instance.startMission('question', 'Que contient src/index.ts ?', false);
    expect(question.mission?.coderOverride).toBeUndefined();
  });

  it('modèle choisi pour coder, même s’il sert aussi à discuter : affiché = enregistré (tâche 03h)', async () => {
    const h = createHarness({ base: join(base, 'h'), repo, fake, developer: { codeModel: CODE, chatModel: CODE, roleModels: { CODER: CODE } } });
    await h.instance.validate(repo);
    askQuestions = true;
    const shown = await h.instance.plannedCoder('modify');
    const state = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', false);
    expect(shown?.model).toBe(CODE);
    expect(state.mission?.coderOverride?.model ?? CODE).toBe(CODE);
    await h.instance.cancelMission();
  }, 60_000);

  it('annuler : pendant une question, après un redémarrage, pendant une étape ; une autre part juste après (tâche 03i)', async () => {
    const options = { base: join(base, 'annuler'), repo, fake, developer: { codeModel: CODE, repoPath: repo } };
    const ask = 'Ajoute une constante VERSION et exporte-la.';
    const h = createHarness(options);
    await h.instance.validate(repo);
    askQuestions = true;
    const waiting = await h.instance.startMission('modify', ask, false);
    expect(waiting.mission?.status).toBe('waiting-answers');
    // Jarvis fermé puis rouvert : la mission attend toujours, et s'annule.
    const again = createHarness(options);
    await again.instance.openMission(waiting.mission!.id);
    const cancelled = await again.instance.cancelMission();
    expect(cancelled.mission).toMatchObject({ status: 'cancelled', summary: 'Annulée à ta demande.' });
    expect(cancelled.notice).toBe('Mission annulée.');
    expect((await again.instance.cancelMission()).notice).toBe('Aucune mission n’est en cours.');

    // En plein travail.
    const second = await again.instance.startMission('modify', ask, false);
    expect(second.mission?.status).toBe('waiting-answers');
    const running = again.instance.answerMission(['1.0']);
    const until = Date.now() + 60_000;
    while (again.instance.state().mission?.status !== 'task' && Date.now() < until) await new Promise((r) => setTimeout(r, 5));
    expect(again.instance.state().mission?.status).toBe('task');
    const stopped = await again.instance.cancelMission();
    await running;
    expect(stopped.mission?.status).toBe('cancelled');
    expect(stopped.busy).toBe(false);
    const third = await again.instance.startMission('modify', ask, false);
    expect(third.mission?.status).toBe('waiting-answers');
    expect(third.mission?.id).not.toBe(second.mission?.id);
    await again.instance.cancelMission();
  }, 180_000);

  it('une mission qui n’a pas pu écrire ne prend pas le travail d’avant (tâche 03j)', async () => {
    const h = createHarness({ base: join(base, 'suite'), repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    askQuestions = false;
    const first = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', true);
    expect(first.mission?.taskId).toBe(first.codeTask?.id);
    // La tâche de la deuxième est refusée avant de commencer.
    const tasks = (h.instance as unknown as { tasks: { start: unknown; host: { notice(m: string): unknown } } }).tasks;
    tasks.start = async () => tasks.host.notice('Dossier des copies isolées introuvable.');
    const second = await h.instance.startMission('modify', 'Ajoute une constante AUTRE et exporte-la.', true);
    expect(second.mission).toMatchObject({ status: 'failed', taskId: null, summary: 'Pas commencée : Dossier des copies isolées introuvable.' });
    // Et ses boutons ne touchent pas au travail de la première.
    expect((await h.instance.discardTask(second.mission!.id)).notice).toMatch(/^Cette mission n’a pas écrit de code/);
    expect(h.instance.state().codeTask?.closed).toBeNull();
    await h.instance.discardTask();
  }, 120_000);

  it('annuler quand les tests sont déjà verts : annulée pour de vrai, rien n’est appliqué (tâche 03j)', async () => {
    let cancelled: Promise<DeveloperState> | null = null;
    const h = createHarness({
      base: join(base, 'tard'), repo, fake, developer: { codeModel: CODE },
      onState: (state) => {
        if (!cancelled && state.codeTask?.report && (state.mission?.status === 'task' || state.mission?.status === 'running')) cancelled = h.instance.cancelMission();
      },
    });
    await h.instance.validate(repo);
    askQuestions = false;
    const done = await h.instance.startMission('modify', 'Ajoute une constante VERSION et exporte-la.', true);
    expect(cancelled).not.toBeNull();
    expect((await cancelled!).notice).toBe('Mission annulée.');
    expect(h.instance.state().mission).toMatchObject({ id: done.mission!.id, status: 'cancelled' });
    expect(done.codeTask?.applied ?? null).toBeNull();
    await h.instance.discardTask();
  }, 120_000);

  it('une mission finie qui écrit encore sa fin garde sa place : ni une ancienne ni une neuve ne la prend (tâche 03j)', async () => {
    let old = '';
    const seen: string[] = [];
    const h = createHarness({
      base: join(base, 'place'), repo, fake, developer: { codeModel: CODE },
      onState: (state) => {
        if (!old || seen.length || state.mission?.id === old || state.mission?.status !== 'finished' || !h.instance.missionWorking()) return;
        seen.push(state.mission.id);
        void h.instance.openMission(old);
        void h.instance.startMission('question', 'Que contient src/index.ts ?', false);
      },
    });
    await h.instance.validate(repo);
    old = (await h.instance.startMission('question', 'Que contient src/index.ts ?', false)).mission!.id;
    const last = await h.instance.startMission('question', 'Que contient encore src/index.ts ?', false);
    expect(seen).toEqual([last.mission!.id]);
    await new Promise((r) => setTimeout(r, 300));
    expect(h.instance.state().mission?.id).toBe(last.mission!.id);
  }, 60_000);

  it('« annule » pendant qu’Ollama répond : la mission ne part pas, celle d’avant n’est pas touchée', async () => {
    const h = createHarness({ base: join(base, 'attente'), repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    const before = (await h.instance.startMission('question', 'Que contient src/index.ts ?', false)).mission!;
    const starting = h.instance.startMission('question', 'Que contient encore src/index.ts ?', false);
    expect(h.instance.missionWorking()).toBe(true);
    expect((await h.instance.cancelMission()).notice).toBe('Mission annulée.');
    await starting;
    expect(h.instance.state().mission).toMatchObject({ id: before.id, status: before.status });
    // Le « annule » ne vaut que pour celle-là.
    expect((await h.instance.startMission('question', 'Que contient encore src/index.ts ?', false)).mission!.id).not.toBe(before.id);
  }, 60_000);

  it('question : réponse du REASONER, citation relue, sans copie isolée', async () => {
    const h = createHarness({ base, repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    const state = await h.instance.startMission('question', 'Que contient src/index.ts ?', false);
    expect(state.mission).toMatchObject({
      status: 'finished',
      verdict: 'success',
      kind: 'question',
    });
    expect(state.mission?.steps[0]).toMatchObject({
      actor: 'REASONER',
      model: CODE,
      status: 'done',
    });
    expect(state.codeTask).toBeNull();
  }, 60_000);

  it('sans modèle de complétion installé : mission refusée', async () => {
    askQuestions = true;
    const embedOnly = new FakeOllama();
    await embedOnly.start();
    embedOnly.installed.clear();
    embedOnly.installed.set('nomic-embed-text', 1e8);
    embedOnly.scripts.set(CODE, script);
    const none = createHarness({ base, repo, fake: embedOnly, developer: { codeModel: '' } });
    await none.instance.validate(repo);
    const refused = await none.instance.startMission(
      'modify',
      'Ajoute une constante VERSION.',
      true,
    );
    expect(refused.notice).toMatch(/Aucun modèle Ollama utilisable/);
    expect(refused.mission).toBeNull();
    await embedOnly.stop();
  });
});
