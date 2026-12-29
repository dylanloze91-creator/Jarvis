import { shell } from 'electron';
import {
  NEW_PROJECT_SCOPE,
  patchMessage,
  type ChatMissionEnvelope,
  type ConversationStore,
} from '@jarvis/core';
import { IpcChannel, type ChatEvent } from '../../shared/ipc.js';
import type { IpcMain } from 'electron';
import type { ChatMissionHub } from './hub.js';
import type { ChatMissionSync } from './sync.js';

export interface ChatMissionIpcDeps {
  hub: () => ChatMissionHub | null;
  sync: () => ChatMissionSync | null;
  store: ConversationStore;
  pushEvent: (event: ChatEvent) => void;
  openMission: (missionId: string, projectId?: string) => Promise<void>;
}

function projectScope(id: string): string {
  return id === 'new-project' ? NEW_PROJECT_SCOPE : id;
}

export function registerChatMissionIpc(ipcMain: IpcMain, deps: ChatMissionIpcDeps): void {
  ipcMain.handle(
    IpcChannel.chatMissionLaunch,
    async (_event, input: unknown) => {
      const hub = deps.hub();
      if (!hub) return;
      const payload = input as {
        messageId?: string;
        proposalId?: string;
        projectId?: string;
        request?: string;
      };
      const proposalId = typeof payload.proposalId === 'string' ? payload.proposalId : '';
      const projectId = projectScope(typeof payload.projectId === 'string' ? payload.projectId : '');
      const messageId = typeof payload.messageId === 'string' ? payload.messageId : '';
      const request = typeof payload.request === 'string' ? payload.request : undefined;
      const result = await hub
        .launchProposal(proposalId, projectId, request, messageId)
        .catch((error: unknown) => ({ ok: false as const, changed: false, notice: error instanceof Error ? error.message : String(error) }));
      if (result.ok) return;
      const proposal = hub.getProposal(proposalId);
      // Déjà lancée (double clic) : la carte montre le suivi, elle ne se remplace pas.
      if (proposal?.status === 'launched') return;
      // Refusée : la carte reste, avec la raison, et se relance (tâche 03j).
      const shown = proposal && !result.changed && proposal.status === 'pending' ? hub.patchProposal(proposalId, { blockedMessage: result.notice }) : proposal;
      await patchEnvelope(deps, messageId, shown ? { kind: 'proposal', data: shown } : { kind: 'notice', text: result.notice });
    },
  );

  ipcMain.handle(IpcChannel.chatMissionDecline, async (_event, input: unknown) => {
    const hub = deps.hub();
    if (!hub) return;
    const payload = input as { messageId?: string; proposalId?: string };
    const proposalId = typeof payload.proposalId === 'string' ? payload.proposalId : '';
    hub.declineProposal(proposalId);
    const proposal = hub.getProposal(proposalId);
    if (proposal && payload.messageId) {
      await patchEnvelope(deps, payload.messageId, { kind: 'proposal', data: proposal });
    }
  });

  ipcMain.handle(IpcChannel.chatMissionSetProject, async (_event, input: unknown) => {
    const hub = deps.hub();
    if (!hub) return;
    const payload = input as { messageId?: string; proposalId?: string; projectId?: string };
    const proposalId = typeof payload.proposalId === 'string' ? payload.proposalId : '';
    const projectId = typeof payload.projectId === 'string' ? payload.projectId : null;
    const next = hub.patchProposal(proposalId, { projectId });
    if (next && payload.messageId) {
      await patchEnvelope(deps, payload.messageId, { kind: 'proposal', data: next });
    }
  });

  ipcMain.handle(IpcChannel.chatMissionPatchProposal, async (_event, input: unknown) => {
    const hub = deps.hub();
    if (!hub) return;
    const payload = input as { messageId?: string; proposalId?: string; objectif?: string };
    const proposalId = typeof payload.proposalId === 'string' ? payload.proposalId : '';
    const objectif = typeof payload.objectif === 'string' ? payload.objectif.trim() : '';
    if (!objectif) return;
    const next = hub.patchProposal(proposalId, { objectif });
    if (next && payload.messageId) {
      await patchEnvelope(deps, payload.messageId, { kind: 'proposal', data: next });
    }
  });

  ipcMain.handle(IpcChannel.chatMissionOpenFolder, async (_event, input: unknown) => {
    // Le dossier écrit par Jarvis sur cette carte, jamais un chemin venu de la fenêtre.
    const messageId = (input as { messageId?: unknown } | null)?.messageId;
    const conversationId = typeof messageId === 'string' ? deps.hub()?.conversationOf(messageId) : null;
    const conversation = conversationId ? await deps.store.get(conversationId) : null;
    const card = conversation?.messages.find((message) => message.id === messageId)?.chatMission;
    if (card?.kind === 'report' && card.data.worktreePath) await shell.openPath(card.data.worktreePath);
  });

  ipcMain.handle(IpcChannel.chatMissionReload, async (_event, conversationId: unknown) => {
    const id = typeof conversationId === 'string' ? conversationId : '';
    if (!id) return;
    const conversation = await deps.store.get(id);
    if (!conversation) return;
    const hub = deps.hub();
    if (!hub) return;
    const followed: Array<{ missionId: string; projectId: string; active: boolean }> = [];
    for (const message of conversation.messages) {
      const card = message.chatMission;
      if (card?.kind === 'proposal') hub.restoreProposal(id, message.id, card.data);
      if (!message.missionId || (card?.kind !== 'track' && card?.kind !== 'report')) continue;
      hub.follow(id, message.id, message.missionId);
      const active = card.kind === 'track' && ['running', 'task', 'waiting-answers'].includes(card.data.status);
      followed.push({ missionId: message.missionId, projectId: card.data.projectId, active });
    }
    // La dernière mission de la discussion, et celles restées « en cours » sur leur carte. Relire une vieille
    // discussion ne remplace jamais la mission en cours.
    for (const [index, item] of followed.entries()) {
      if (hub.missionBusy()) return;
      if (item.active || index === followed.length - 1) await deps.openMission(item.missionId, item.projectId);
    }
  });
}

async function patchEnvelope(
  deps: ChatMissionIpcDeps,
  messageId: string,
  envelope: ChatMissionEnvelope,
): Promise<void> {
  if (!messageId) return;
  const conversationId = deps.hub()?.conversationOf(messageId);
  if (!conversationId) return;
  const updated = await deps.store.update(conversationId, (stored) =>
    stored ? patchMessage(stored, messageId, (message) => ({ ...message, chatMission: envelope })) : null,
  );
  if (!updated) return;
  deps.pushEvent({ type: 'mission_update', conversationId, messageId, envelope });
}
