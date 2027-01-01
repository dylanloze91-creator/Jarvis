import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createMessage,
  DESIGN_MARKER,
  EDIT_MARKER,
  GOAL_MARKER,
  InMemoryConversationStore,
  PLAN_MARKER,
  REVIEW_MARKER,
  type ChatMissionEnvelope,
} from '@jarvis/core';
import { IpcChannel } from '../../shared/ipc.js';
import type { DeveloperState } from '../../shared/developerIpc.js';
import { createHarness, fakeOutcome } from '../developer/controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../developer/models/fakeOllama.testkit.js';
import { createFixtureRepo } from '../developer/task/taskWorkflow.testkit.js';
import { ChatMissionHub } from './hub.js';
import { registerChatMissionIpc } from './ipc.js';
import { ChatMissionSync } from './sync.js';

vi.mock('electron', () => ({ shell: { openPath: async () => '' } }));

const base = mkdtempSync(join(tmpdir(), 'jarvis-suite-'));
const repo = join(base, 'Jarvis');
const CODE = 'scripte:suite';
const fake = new FakeOllama();
let ask = false;

/** Chaque mission crée le fichier nommé dans la demande. */
function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  const text = body.messages.map((m) => m.content).join('\n');
  const name = [...text.matchAll(/Ajoute la constante (\w+)/g)].at(-1)?.[1] ?? 'inconnue';
  const done = body.messages.filter((m) => m.role === 'tool').length;
  if (system.includes(GOAL_MARKER)) return { content: JSON.stringify({ goal: 'g', questions: ask ? ['Quelle valeur ?'] : [], criteria: ['tests verts'] }) };
  if (system.includes(DESIGN_MARKER))
    return { content: JSON.stringify({ architecture: 'un fichier', modules: [{ name, responsibility: 'constante', files: [`src/${name}.ts`] }], technologies: [], risks: [] }) };
  if (system.includes(REVIEW_MARKER)) return { content: '{"verdict": "ok", "issues": []}' };
  if (system.includes(PLAN_MARKER)) {
    if (done === 0) return { call: { name: 'dev_search_files', arguments: { query: 'src' } } };
    const plan = { resume: `Ajouter ${name}.`, criteres: ['ok'], fichiers: [{ chemin: `src/${name}.ts`, action: 'creer', pourquoi: 'constante' }], tests: ['test'] };
    return { content: `\`\`\`json\n${JSON.stringify(plan)}\n\`\`\`` };
  }
  if (system.includes(EDIT_MARKER) && done === 0)
    return { call: { name: 'dev_create_file', arguments: { path: `src/${name}.ts`, content: `export const ${name} = 1;\n` } } };
  return { content: 'Fait.' };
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

describe('trois missions de suite depuis la discussion (tâche 03j)', () => {
  it('chacune a sa carte, part et s’applique ; un vieux rapport ne touche pas à la dernière', async () => {
    const store = new InMemoryConversationStore();
    let sync: ChatMissionSync | null = null;
    let writing: Promise<unknown> = Promise.resolve();
    const h = createHarness({
      base,
      repo,
      fake,
      developer: { codeModel: CODE, chatMissions: true },
      onState: (state: DeveloperState) => {
        const frozen = structuredClone(state);
        writing = writing.then(() => sync?.onDeveloperState(frozen));
      },
    });
    const hub = new ChatMissionHub({ getSettings: () => h.settings, developer: () => h.instance });
    sync = new ChatMissionSync({ hub, store, pushEvent: () => undefined });
    const handlers = new Map<string, (event: unknown, input: unknown) => Promise<void>>();
    registerChatMissionIpc({ handle: (name: string, fn: never) => handlers.set(name, fn) } as never, {
      hub: () => hub,
      sync: () => sync,
      store,
      pushEvent: () => undefined,
      openMission: async (id, projectId) => void (await h.instance.openMission(id, projectId)),
    });
    await h.instance.validate(repo);
    await h.instance.openProjectChat('jarvis');

    const card = async (conversationId: string, messageId: string): Promise<ChatMissionEnvelope> => {
      await writing;
      return (await store.get(conversationId))!.messages.find((m) => m.id === messageId)!.chatMission!;
    };
    /** Ce que fait la session quand une demande de code arrive. */
    const propose = async (conversationId: string, name: string) => {
      const { payload } = hub.recordProposal({ type: 'modifier', objectif: `Ajoute la constante ${name} dans src/${name}.ts` });
      const message = createMessage('assistant', '', { chatMission: { kind: 'proposal', data: payload }, missionId: payload.proposalId });
      const before = await store.get(conversationId);
      await store.save({ ...(before ?? { id: conversationId, title: 't', createdAt: 1, updatedAt: 1, messages: [] }), messages: [...(before?.messages ?? []), message] });
      hub.setConversationContext(conversationId);
      hub.bindMissionMessage(message.id);
      return { proposalId: payload.proposalId, messageId: message.id };
    };
    const launch = (at: { proposalId: string; messageId: string }) =>
      handlers.get(IpcChannel.chatMissionLaunch)!(null, { ...at, projectId: 'jarvis' });
    const missionOf = (envelope: ChatMissionEnvelope): string => {
      if (envelope.kind !== 'report') throw new Error(`carte « ${envelope.kind} » : ${JSON.stringify(envelope).slice(0, 400)}`);
      return envelope.data.missionId;
    };

    const first = await propose('a', 'alpha');
    await launch(first);
    const one = missionOf(await card('a', first.messageId));
    await h.instance.applyTask(one);
    expect(await card('a', first.messageId)).toMatchObject({ kind: 'report', data: { applied: true, canRevert: true } });

    // Une discussion neuve : la carte reste une proposition, l'ancien rapport ne vient pas dessus.
    const second = await propose('b', 'beta');
    await h.instance.keepTask(one);
    expect((await card('b', second.messageId)).kind).toBe('proposal');
    expect(await card('a', first.messageId)).toMatchObject({ kind: 'report', data: { taskClosed: 'kept' } });

    // Un lancement refusé garde la carte, avec la raison, et sans le rapport d'avant.
    const model = h.settings.developer.codeModel;
    h.settings.developer.enabled = false;
    await launch(second);
    expect(await card('b', second.messageId)).toMatchObject({ kind: 'proposal', data: { status: 'pending', blockedMessage: expect.any(String) } });
    h.settings.developer.enabled = true;
    h.settings.developer.codeModel = model;
    await launch(second);
    const two = missionOf(await card('b', second.messageId));
    expect(two).not.toBe(one);

    // Le vieux rapport n'applique pas le travail de la nouvelle mission.
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' });
    expect((await h.instance.applyTask(one)).notice).toMatch(/plus celui de la dernière mission/);
    expect(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' })).toBe(head);
    await h.instance.applyTask(two);

    const third = await propose('b', 'gamma');
    await launch(third);
    const three = missionOf(await card('b', third.messageId));
    // Une mission plus récente, annulée avant d'écrire : la carte de celle d'avant dit quand même « appliquée ».
    ask = true;
    const fourth = await propose('c', 'delta');
    await launch(fourth);
    ask = false;
    expect(h.instance.state().mission?.status).toBe('waiting-answers');
    await h.instance.cancelMission();
    await h.instance.applyTask(three);
    expect(await card('b', third.messageId)).toMatchObject({ kind: 'report', data: { missionId: three, applied: true, canRevert: true } });
    const nothing = await card('c', fourth.messageId);
    expect(nothing.kind === 'report' ? nothing.data.worktreePath : null).toBeNull();
    expect((await h.instance.applyTask(h.instance.state().mission!.id)).notice).toMatch(/n’a pas écrit de code/);
    for (const name of ['alpha', 'beta', 'gamma']) expect(existsSync(join(repo, `src/${name}.ts`)), name).toBe(true);

    // Rouvrir la première discussion garde son vrai rapport.
    const kept = await card('a', first.messageId);
    await handlers.get(IpcChannel.chatMissionReload)!(null, 'a');
    expect(await card('a', first.messageId)).toEqual(kept);

    // Le suivi ne dit jamais « écriture » pendant une autre étape.
    const lines = h.states.flatMap((state) => state.projectChat?.activity ?? []);
    expect([...new Set(lines)]).toEqual(expect.arrayContaining([expect.stringMatching(/^Dépendances de la copie isolée/)]));
    expect(lines.filter((line) => /Écriture du code et tests/.test(line))).toEqual([]);
  }, 180_000);

  it('une proposition gardée dans la discussion se lance encore après un redémarrage', () => {
    const settings = createHarness({ base, repo, fake, developer: { codeModel: CODE } }).settings;
    const before = new ChatMissionHub({ getSettings: () => settings, developer: () => null });
    const { payload } = before.recordProposal({ type: 'modifier', objectif: 'Ajoute la constante delta' });
    const after = new ChatMissionHub({ getSettings: () => settings, developer: () => null });
    after.restoreProposal('c', 'm', { ...payload, blockedMessage: 'ancienne raison' });
    expect(after.getProposal(payload.proposalId)).toMatchObject({ status: 'pending' });
    expect(after.getProposal(payload.proposalId)?.blockedMessage).toBeUndefined();
    expect(after.conversationOf('m')).toBe('c');
  });
});

describe('« Nouveau projet » choisi sur la carte de la discussion', () => {
  const offline = (spec: { cwd: string }, display: string) => {
    if (!spec.cwd.includes('Projets')) return null;
    if (display.startsWith('npm install')) writeFileSync(join(spec.cwd, 'package-lock.json'), '{"lockfileVersion": 3, "packages": {}}\n');
    if (/^npm (?:install|ci)|typecheck/.test(display)) return fakeOutcome(display);
    return display === 'npm test' ? fakeOutcome(display, '      Tests  2 passed (2)\n') : null;
  };
  it.each(['nouveau-projet', 'modifier'] as const)('carte « %s » : le projet est créé, jamais « Projet introuvable »', async (type) => {
    const store = new InMemoryConversationStore();
    mkdirSync(join(base, type, 'home'), { recursive: true });
    const projectsRoot = join(base, `Projets-${type}`);
    const h = createHarness({ base: join(base, type), repo, fake, developer: { codeModel: CODE, chatMissions: true, projectsRoot }, intercept: offline });
    const hub = new ChatMissionHub({ getSettings: () => h.settings, developer: () => h.instance });
    const handlers = new Map<string, (event: unknown, input: unknown) => Promise<void>>();
    registerChatMissionIpc({ handle: (name: string, fn: never) => handlers.set(name, fn) } as never, { hub: () => hub, sync: () => null, store, pushEvent: () => undefined, openMission: async () => undefined });
    await h.instance.validate(repo);
    const { payload } = hub.recordProposal({ type: type as never, objectif: 'Fais une petite application en ligne de commande qui compte des heures' });
    const message = createMessage('assistant', '', { chatMission: { kind: 'proposal', data: payload }, missionId: payload.proposalId });
    await store.save({ id: 'n', title: 't', createdAt: 1, updatedAt: 1, messages: [message] });
    hub.setConversationContext('n');
    hub.bindMissionMessage(message.id);
    // La valeur exacte de la liste de la carte (`ChatMissionProposalCard`).
    await handlers.get(IpcChannel.chatMissionLaunch)!(null, { proposalId: payload.proposalId, messageId: message.id, projectId: 'new-project' });
    expect(hub.getProposal(payload.proposalId)).toMatchObject({ status: 'launched' });
    expect(hub.getProposal(payload.proposalId)?.blockedMessage).toBeUndefined();
    const mission = h.instance.state().mission!;
    expect(mission.kind).toBe('new-project');
    expect(mission.steps.find((step) => step.id === 'create')).toMatchObject({ status: 'done' });
    expect(existsSync(join(projectsRoot, mission.projectId))).toBe(true);
  }, 120_000);

  it('le modèle qui code ne peut pas se charger après la conception : la mission finit, avec la raison, et n’en bloque pas une autre', async () => {
    mkdirSync(join(base, 'bloque', 'home'), { recursive: true });
    const h = createHarness({ base: join(base, 'bloque'), repo, fake, developer: { codeModel: CODE } });
    await h.instance.validate(repo);
    const modeles = (h.instance as unknown as { missions: { modelSwitch: { switchTo: (input: unknown) => Promise<void> } } }).missions.modelSwitch;
    const vrai = modeles.switchTo.bind(modeles);
    const panne = vi.spyOn(modeles, 'switchTo').mockImplementation(async (input) => {
      const concu = h.instance.state().mission?.steps.some((step) => step.id === 'design' && step.status === 'done');
      if (concu) throw new Error('Modèle encore chargé : autre');
      return vrai(input);
    });
    const { mission } = await h.instance.startMission('modify', 'Ajoute la constante zeta dans src/zeta.ts', true, 'jarvis');
    expect(panne).toHaveBeenCalled();
    expect(mission).toMatchObject({ status: 'failed' });
    expect(mission?.summary).toContain('Modèle encore chargé : autre');
    panne.mockRestore();
    expect((await h.instance.startMission('modify', 'Ajoute la constante eta dans src/eta.ts', true, 'jarvis')).mission?.id).not.toBe(mission?.id);
  }, 120_000);
});
