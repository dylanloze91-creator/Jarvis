import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  FACTORY_MARKER,
  GOAL_MARKER,
  PLAN_MARKER,
  REVIEW_MARKER,
} from '@jarvis/core';
import { createHarness, fakeOutcome } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import {
  createFixtureRepo,
  replyForPlannedFileWrite,
  writeRequest,
} from '../task/taskWorkflow.testkit.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-secours-'));
const repo = join(base, 'Jarvis');
const projectsRoot = join(base, 'Projets');
const MODEL = 'petit:bavard';
const fake = new FakeOllama();
const system = (body: ChatBody) => body.messages.find((m) => m.role === 'system')?.content ?? '';
const RAMBLE = 'Pour bien faire, je vais d’abord réfléchir à chaque détail de la demande. '.repeat(
  30,
);

const GAME = `export interface GameState { width: number; height: number; ballX: number; ballY: number; vx: number; vy: number; left: number; right: number; }
export interface Input { keys: ReadonlySet<string> }
export function createGame(width: number, height: number): GameState {
  return { width, height, ballX: width / 2, ballY: height / 2, vx: 200, vy: 120, left: 0, right: 0 };
}
export function update(s: GameState, _input: Input, dt: number): GameState {
  let { ballX, ballY, vx, vy, left, right } = s;
  ballX += vx * dt;
  ballY += vy * dt;
  if (ballY < 0 || ballY > s.height) vy = -vy;
  if (ballX < 0) { right += 1; ballX = s.width / 2; }
  if (ballX > s.width) { left += 1; ballX = s.width / 2; }
  return { ...s, ballX, ballY, vx, vy, left, right };
}
export function render(ctx: CanvasRenderingContext2D, s: GameState): void {
  ctx.fillRect(s.ballX, s.ballY, 8, 8);
}
`;

/** Modèle qui ne rend jamais de JSON : objectif, gabarit, plan et revue partent en secours. */
function chatty(body: ChatBody): Reply {
  const text = system(body);
  const file = replyForPlannedFileWrite(body, { 'src/game.ts': GAME });
  if (file) return file;
  if (
    text.includes(GOAL_MARKER) ||
    text.includes(FACTORY_MARKER) ||
    text.includes(PLAN_MARKER) ||
    text.includes(REVIEW_MARKER)
  )
    return { content: RAMBLE };
  return { content: RAMBLE };
}

function offlineNpm(spec: { cwd: string }, display: string) {
  if (!existsSync(join(spec.cwd, 'src', 'main.ts'))) return null;
  if (display.startsWith('npm install')) {
    writeFileSync(join(spec.cwd, 'package-lock.json'), '{"lockfileVersion": 3, "packages": {}}\n');
    return fakeOutcome(display);
  }
  if (display.startsWith('npm ci') || display === 'npm run typecheck') return fakeOutcome(display);
  if (display === 'npm test') return fakeOutcome(display, '      Tests  2 passed (2)\n');
  return null;
}

beforeAll(async () => {
  mkdirSync(join(base, 'home'), { recursive: true });
  createFixtureRepo(repo);
  await fake.start();
  fake.installed.set(MODEL, 2e9);
  fake.scripts.set(MODEL, chatty);
});
afterAll(async () => {
  await fake.stop();
  // Windows garde parfois le dossier du dernier projet un instant (antivirus) : on réessaie.
  rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const bodies = () =>
  fake.requests
    .filter((r) => r.path === '/api/chat')
    .map((r) => r.body as ChatBody & { options?: { num_predict?: number } });

describe('mission avec un petit modèle bavard (5.0.1)', () => {
  it('« crée un Pong » : objectif, gabarit et plan de secours, création, code écrit, tests, revue non bloquante', async () => {
    const h = createHarness({
      base,
      repo,
      fake,
      developer: { codeModel: MODEL, projectsRoot },
      intercept: offlineNpm,
    });
    await h.instance.validate(repo);
    const done = await h.instance.startMission(
      'new-project',
      'Crée un Pong jouable dans le navigateur : deux raquettes, une balle, le score.',
      true,
    );
    const mission = done.mission!;
    expect(mission.status, mission.summary ?? '').toBe('finished');
    const byId = Object.fromEntries(mission.steps.map((s) => [s.id, s]));
    expect(byId['goal']).toMatchObject({ status: 'done' });
    expect(byId['goal']!.detail).toMatch(/objectif direct, sans questionnaire/);
    expect(mission.goal?.goal).toMatch(/^Crée un Pong jouable/);
    expect(byId['design']!.detail).toMatch(/Jeu dans le navigateur/);
    expect(byId['create']).toMatchObject({ status: 'done' });
    expect(mission.projectId).toMatch(/^pong(-\d+)?$/);
    expect(h.cards.some((c) => c.toolName === 'dev_create_project')).toBe(false);

    const task = done.codeTask!;
    expect(task.planFallback).toMatch(/^plan de secours/);
    expect(task.plan?.files.map((f) => f.path)).toEqual([
      'src/level.ts',
      'src/game.ts',
      'src/rules.ts',
      'src/game.test.ts',
    ]);
    expect(task.diff.map((f) => f.path)).toEqual(['src/game.ts']);
    expect(task.report?.verdict).toBe('success');
    expect(task.report?.markdown).toContain('plan de secours');
    expect(task.review?.summary).toMatch(/^revue non faite/);
    expect(task.review?.blocking).toEqual([]);
    // 5.0.78 : tests verts sans revue : la mission n'est pas « réussie », c'est dit partout.
    expect(task.review?.skipped).toBe(true);
    expect(mission.verdict).toBeNull();
    expect(mission.evidence?.status).toBe('unverified');
    expect(mission.summary).toMatch(/^Tests verts, revue non faite : à vérifier toi-même/);
    expect(task.report?.markdown).toContain('**Verdict :** Tests verts, revue non faite : à vérifier toi-même');
    expect(task.report?.markdown).toContain('### Revue non faite');
    const after = Object.fromEntries(mission.steps.map((s) => [s.id, s]));
    expect(after['goal']!.error).toBeUndefined();
    expect(after['design']!.error).toBeUndefined();
    const review = mission.steps.find((s) => s.actor === 'REVIEWER');
    expect(review?.status).not.toBe('failed');
    expect(review?.error).toBeUndefined();
    const sandboxGame = readFileSync(join(task.worktreePath, 'src', 'game.ts'), 'utf8');
    expect(sandboxGame).toBe(GAME);

    const goalCalls = bodies().filter((b) => system(b).includes(GOAL_MARKER));
    expect(goalCalls).toHaveLength(0);
    const factoryCalls = bodies().filter((b) => system(b).includes(FACTORY_MARKER));
    expect(factoryCalls).toHaveLength(0);
    const writeCalls = bodies().filter((b) => writeRequest(b));
    expect(writeCalls.length).toBeGreaterThanOrEqual(1);
    expect(writeCalls[0]?.tools?.length ?? 0).toBeGreaterThan(0);
    expect(h.audit.list).toBeDefined();
    const audited = (await h.audit.list()).filter((e) => e.toolName === 'dev_write_file');
    expect(audited.map((e) => e.decision)).toEqual(['approved']);
    expect(bodies().every((b) => typeof b.options?.num_predict === 'number')).toBe(true);
    await h.instance.discardTask();
  }, 180_000);

  it('jeu ambitieux pour un petit modèle : mission lancée (avertissement), pas de refus par difficulté', async () => {
    const h = createHarness({
      base,
      repo,
      fake,
      developer: { codeModel: MODEL, projectsRoot },
      intercept: offlineNpm,
    });
    await h.instance.validate(repo);
    const before = bodies().length;
    const started = await h.instance.startMission(
      'new-project',
      'Crée un Tetris complet dans le navigateur avec niveaux, score, sauvegarde des meilleurs scores et musique.',
      true,
    );
    expect(started.mission).not.toBeNull();
    expect(bodies().length).toBeGreaterThan(before);
    expect(String(started.notice ?? '')).not.toMatch(/^Mission non lancée/);
    expect(started.missionGate).toBeNull();
    expect(started.mission?.gate).toMatchObject({
      ok: true,
      difficulty: { level: 3, template: 'web-game' },
    });
    await h.instance.discardTask();
  }, 180_000);

  it('appel d’outil en texte brut au PLAN : plan local puis livraison réelle', async () => {
    const LEAK = 'petit:outil-texte';
    fake.installed.set(LEAK, 2e9);
    fake.scripts.set(LEAK, (body) => {
      const file = replyForPlannedFileWrite(body, { 'src/game.ts': GAME });
      if (file) return file;
      if (system(body).includes(PLAN_MARKER)) {
        return {
          content:
            '<tool_call>{"name":"dev_read_file","arguments":{"path":"src/game.ts"}}</tool_call>',
        };
      }
      return { content: RAMBLE };
    });
    const h = createHarness({
      base,
      repo,
      fake,
      developer: { codeModel: LEAK, projectsRoot },
      intercept: offlineNpm,
    });
    await h.instance.validate(repo);
    const done = await h.instance.startMission(
      'new-project',
      'Crée un Pong jouable dans le navigateur avec score.',
      true,
    );
    expect(done.mission?.status, done.mission?.summary ?? '').toBe('finished');
    expect(done.codeTask?.model).toBe(LEAK);
    // 5.0.54 : l'appel écrit en texte est relu et exécuté (recoverToolCalls) ; ce modèle
    // le répète sans jamais rendre de plan, le plan de secours prend donc le relais.
    expect(done.codeTask?.planFallback).toMatch(/plan de secours/);
    expect(done.codeTask?.diff.map((file) => file.path)).toContain('src/game.ts');
    await h.instance.discardTask();
  }, 180_000);

  it('un modèle au format qui vise Jarvis : objectif sans le dépôt de Jarvis, gabarit jeu, plan du gabarit', async () => {
    const LOST = 'petit:egare';
    mkdirSync(join(base, 'userData', 'developer'), { recursive: true });
    writeFileSync(
      join(base, 'userData', 'developer', 'code-model.json'),
      JSON.stringify({
        calibration: null,
        validation: null,
        expertsConfirmedAt: null,
        benches: [],
        realBenches: [],
        modelRuns: [],
      }),
    );
    fake.installed.set(LOST, 2e9);
    fake.scripts.set(LOST, (body) => {
      const text = system(body);
      const file = replyForPlannedFileWrite(body, { 'src/game.ts': GAME });
      if (file) return file;
      if (text.includes(GOAL_MARKER))
        return {
          content: JSON.stringify({
            goal: 'Un Pong jouable au clavier.',
            questions: [],
            criteria: ['les tests passent'],
            constraints: [],
          }),
        };
      if (text.includes(FACTORY_MARKER))
        return {
          content: JSON.stringify({
            template: 'vite-react',
            name: 'Pong Electron',
            description: 'Pong en React.',
          }),
        };
      if (text.includes(PLAN_MARKER))
        return {
          content: JSON.stringify({
            resume: 'Pong dans le renderer.',
            criteres: ['le jeu s’affiche'],
            fichiers: [
              { chemin: 'apps/desktop/src/renderer/main.tsx', action: 'modifier', pourquoi: 'jeu' },
              {
                chemin: 'apps/desktop/src/__tests__/pong.test.ts',
                action: 'creer',
                pourquoi: 'tests',
              },
            ],
            tests: ['typecheck', 'test'],
          }),
        };
      return { content: RAMBLE };
    });
    const h = createHarness({
      base,
      repo,
      fake,
      developer: { codeModel: LOST, projectsRoot },
      intercept: offlineNpm,
    });
    await h.instance.validate(repo);
    const from = fake.requests.length;
    const done = await h.instance.startMission(
      'new-project',
      'Crée un Pong jouable dans le navigateur : deux raquettes, une balle, le score.',
      true,
    );
    const mission = done.mission!;
    expect(mission.status, mission.summary ?? '').toBe('finished');
    const goalCalls = fake.requests
      .slice(from)
      .filter((r) => r.path === '/api/chat')
      .map((r) => system(r.body as ChatBody))
      .filter((s) => s.includes(GOAL_MARKER));
    expect(goalCalls).toHaveLength(0);
    const design = mission.steps.find((s) => s.id === 'design')!;
    expect(design.detail).toMatch(/Jeu dans le navigateur/);
    expect(design.detail).toMatch(/règles rapides/);
    expect(
      existsSync(join(projectsRoot, mission.projectId, 'src', 'game.test.ts')),
    ).toBe(true);

    const task = done.codeTask!;
    expect(task.planFallback).toMatch(
      /ne touchait aucun fichier d’entrée du gabarit \(src\/level\.ts, src\/game\.ts, src\/rules\.ts, src\/game\.test\.ts\)/,
    );
    expect(task.plan?.files.map((f) => f.path)).toEqual([
      'src/level.ts',
      'src/game.ts',
      'src/rules.ts',
      'src/game.test.ts',
    ]);
    expect(task.diff.map((f) => f.path)).toEqual(['src/game.ts']);
    expect(task.report?.verdict).toBe('success');
    await h.instance.discardTask();
  }, 180_000);

  it('thedexios : longue demande plateforme 2D → Architecte puis Codeur (sans carte création)', async () => {
    const REQUEST =
      'Je voudrais que tu crées un jeu pour tester tes possibilités en plateforme 2D. Si tu veux des inspirations, tu peux aller voir des jeux classiques.';
    const LEVEL = `import type { LevelData } from './types.js';
export const PLAY_LEVEL: LevelData = {
  platforms: [{ x: 0, y: 400, w: 640, h: 32 }, { x: 220, y: 300, w: 120, h: 16 }],
  collectible: { x: 250, y: 268, w: 16, h: 16 },
  hazard: { x: 340, y: 376, w: 40, h: 24 },
  goal: { x: 560, y: 320, w: 28, h: 80 },
  spawn: { x: 24, y: 200 },
};
`;
    fake.scripts.set(MODEL, (body) => {
      const file = replyForPlannedFileWrite(body, { 'src/game.ts': GAME, 'src/level.ts': LEVEL });
      if (file) return file;
      return { content: RAMBLE };
    });
    const h = createHarness({
      base,
      repo,
      fake,
      developer: { codeModel: MODEL, projectsRoot },
      intercept: offlineNpm,
    });
    try {
      await h.instance.validate(repo);
      const done = await h.instance.startMission('new-project', REQUEST, true);
      const mission = done.mission!;
      expect(mission.status, mission.summary ?? '').toBe('finished');
      expect(mission.summary ?? '').not.toMatch(/^Jeu écrit/);
      expect(mission.steps.find((s) => s.id === 'design')?.detail).toMatch(/Jeu de plateforme 2D|plateforme/i);
      expect(h.cards.some((c) => c.toolName === 'dev_create_project')).toBe(false);
      expect(done.codeTask?.report?.verdict).toBe('success');
      await h.instance.discardTask();
    } finally {
      fake.scripts.set(MODEL, chatty);
    }
  }, 180_000);
});
