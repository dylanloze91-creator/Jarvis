import { describe, expect, it, vi } from 'vitest';
import { parseSettings } from '@jarvis/core';
import type { DeveloperController } from '../developer/controller.js';
import { ChatMissionHub } from './hub.js';

function settingsWithCodeModel() {
  const base = parseSettings({});
  return { ...base, developer: { ...base.developer, enabled: true, codeModel: 'qwen2.5-coder:7b' } };
}

function fakeDeveloper(options: { busy?: () => boolean } = {}) {
  let next = 1;
  const startMission = vi.fn(async () => ({ mission: { id: `m${next++}`, status: 'running' } }));
  const developer = {
    startMission,
    state: () => ({ mission: options.busy?.() ? { id: 'autre', status: 'running' } : null }),
  } as unknown as DeveloperController;
  return { developer, startMission };
}

describe('ChatMissionHub.launchProposal', () => {
  it('un double clic ne lance qu’une seule mission', async () => {
    const { developer, startMission } = fakeDeveloper();
    const hub = new ChatMissionHub({ getSettings: settingsWithCodeModel, developer: () => developer });
    const { payload } = hub.recordProposal({ type: 'modifier', objectif: 'Ajouter un bouton Exporter' });

    const [first, second] = await Promise.all([
      hub.launchProposal(payload.proposalId, 'jarvis'),
      hub.launchProposal(payload.proposalId, 'jarvis'),
    ]);

    expect(startMission).toHaveBeenCalledTimes(1);
    expect([first.ok, second.ok].sort()).toEqual([false, true]);
    const refused = first.ok ? second : first;
    expect(refused.ok ? '' : refused.notice).toMatch(/déjà lancée/);
  });

  it('deux « Lancer » presque en même temps sur deux cartes : une seule part, l’autre reste', async () => {
    const { developer, startMission } = fakeDeveloper();
    (developer as unknown as Record<string, unknown>).plannedCoder = () => new Promise((done) => setTimeout(() => done(null), 10));
    const hub = new ChatMissionHub({ getSettings: settingsWithCodeModel, developer: () => developer });
    const a = hub.recordProposal({ type: 'modifier', objectif: 'Ajouter un bouton Exporter' }).payload.proposalId;
    const b = hub.recordProposal({ type: 'modifier', objectif: 'Ajouter un bouton Importer' }).payload.proposalId;
    const [first, second] = await Promise.all([hub.launchProposal(a, 'jarvis', undefined, 'ma'), hub.launchProposal(b, 'jarvis', undefined, 'mb')]);
    expect([first.ok, second.ok, startMission.mock.calls.length]).toEqual([true, false, 1]);
    expect(hub.getProposal(b)?.status).toBe('pending');
  });

  it('« annule » juste après « Lancer » : la mission ne part pas', async () => {
    const { developer, startMission } = fakeDeveloper();
    (developer as unknown as Record<string, unknown>).plannedCoder = () => new Promise((done) => setTimeout(() => done(null), 10));
    const hub = new ChatMissionHub({ getSettings: settingsWithCodeModel, developer: () => developer });
    const { proposalId } = hub.recordProposal({ type: 'modifier', objectif: 'Ajouter un bouton Exporter' }).payload;
    const launched = hub.launchProposal(proposalId, 'jarvis');
    expect(await hub.cancelMission()).toMatch(/^C’est fait/);
    expect(await launched).toMatchObject({ ok: false, notice: 'Mission annulée avant de commencer.' });
    expect(startMission).not.toHaveBeenCalled();
    expect(hub.getProposal(proposalId)?.status).toBe('pending');
  });

  it('refuse si une autre mission a démarré entre la proposition et le clic', async () => {
    let busy = false;
    const { developer, startMission } = fakeDeveloper({ busy: () => busy });
    const hub = new ChatMissionHub({ getSettings: settingsWithCodeModel, developer: () => developer });
    const { payload } = hub.recordProposal({ type: 'corriger', objectif: 'Corriger le calcul du total' });

    busy = true;
    const result = await hub.launchProposal(payload.proposalId, 'jarvis');

    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.notice).toMatch(/déjà en cours/);
    expect(startMission).not.toHaveBeenCalled();
    // La carte reste lançable une fois l'autre mission finie.
    busy = false;
    expect((await hub.launchProposal(payload.proposalId, 'jarvis')).ok).toBe(true);
  });

  it('la carte montre le modèle qui écrira, et un autre ne part pas sans un second clic (tâche 03h)', async () => {
    const { developer, startMission } = fakeDeveloper();
    let planned = { model: 'autre:code', reason: 'Codeur : trop gros. C’est « autre:code » qui écrit le code.' };
    (developer as unknown as Record<string, unknown>).plannedCoder = async () => planned;
    const settings = settingsWithCodeModel();
    settings.developer.chatMissions = true;
    const hub = new ChatMissionHub({ getSettings: () => settings, developer: () => developer });
    await hub.prepareCoders();
    const { payload } = hub.recordProposal({ type: 'modifier', objectif: 'Ajouter un bouton Exporter' });
    expect(payload.codeModel).toBe('autre:code');
    expect(payload.coderNotice).toMatch(/trop gros/);

    planned = { model: 'encore:un', reason: '' };
    const first = await hub.launchProposal(payload.proposalId, 'jarvis');
    expect(first).toMatchObject({ ok: false, changed: true });
    expect(startMission).not.toHaveBeenCalled();
    expect(hub.getProposal(payload.proposalId)?.codeModel).toBe('encore:un');
    expect((await hub.launchProposal(payload.proposalId, 'jarvis')).ok).toBe(true);
  });

  it('une proposition refusée ne se lance plus', async () => {
    const { developer, startMission } = fakeDeveloper();
    const hub = new ChatMissionHub({ getSettings: settingsWithCodeModel, developer: () => developer });
    const { payload } = hub.recordProposal({ type: 'documenter', objectif: 'Documenter la voix Piper' });

    hub.declineProposal(payload.proposalId);
    const result = await hub.launchProposal(payload.proposalId, 'jarvis');

    expect(result.ok).toBe(false);
    expect(startMission).not.toHaveBeenCalled();
  });
});
