import {
  patchMessage,
  trackFromMission,
  type ChatMissionEnvelope,
  type ConversationStore,
} from '@jarvis/core';
import type { ChatEvent } from '../../shared/ipc.js';
import { canRevertApply, type CodeTaskState, type DeveloperState } from '../../shared/developerIpc.js';
import type { ChatMissionHub } from './hub.js';

export interface ChatMissionSyncDeps {
  hub: ChatMissionHub;
  store: ConversationStore;
  pushEvent: (event: ChatEvent) => void;
}

/** Met à jour les messages de discussion quand l'état Développeur avance (5.0.68). */
export class ChatMissionSync {
  constructor(private readonly deps: ChatMissionSyncDeps) {}

  async onDeveloperState(state: DeveloperState): Promise<void> {
    await this.syncTaskOwner(state);
    const mission = state.mission;
    const card = mission ? this.deps.hub.cardOf(mission.id) : null;
    if (!mission || !card) return;
    // Le rapport d'une tâche d'avant n'est pas celui de cette mission.
    const task = mission?.taskId && state.codeTask?.id === mission.taskId ? state.codeTask : null;
    let envelope: ChatMissionEnvelope | null = null;
    if (mission && (mission.status === 'running' || mission.status === 'task' || mission.status === 'waiting-answers')) {
      envelope = { kind: 'track', data: trackFromMission(mission) };
    } else if (mission && (mission.status === 'finished' || mission.status === 'failed' || mission.status === 'cancelled')) {
      const report = task?.report?.markdown ?? (mission.status === 'cancelled' ? '' : mission.summary) ?? '';
      if (report || task) {
        envelope = {
          kind: 'report',
          data: reportEnvelope(mission.id, mission.projectId, task, report),
        };
      } else {
        envelope = { kind: 'track', data: trackFromMission(mission) };
      }
    }

    if (!envelope) return;
    await this.patchMessage(card.conversationId, card.messageId, envelope, mission.id, task !== null);
  }

  /** « Appliquer » sur le rapport d'avant, alors qu'une mission plus récente n'a rien écrit : sa carte suit aussi. */
  private async syncTaskOwner({ mission, taskMission: owner, codeTask: task }: DeveloperState): Promise<void> {
    if (!owner || owner.id === mission?.id || !task?.report) return;
    const card = this.deps.hub.cardOf(owner.id);
    if (!card) return;
    await this.patchMessage(card.conversationId, card.messageId, { kind: 'report', data: reportEnvelope(owner.id, owner.projectId, task, task.report.markdown) }, owner.id, true);
  }

  private async patchMessage(
    conversationId: string,
    messageId: string,
    envelope: ChatMissionEnvelope,
    missionId: string,
    fresh: boolean,
  ): Promise<void> {
    let kept = false;
    // Un tour (sur n'importe quel appareil) peut écrire en même temps : seule la carte change.
    const updated = await this.deps.store.update(conversationId, (stored) => {
      const before = stored?.messages.find((message) => message.id === messageId)?.chatMission;
      // Mission relue du disque, sans sa tâche : le vrai rapport déjà écrit reste.
      kept = (!fresh && before?.kind === 'report' && before.data.missionId === missionId) || JSON.stringify(before) === JSON.stringify(envelope);
      return stored && !kept ? patchMessage(stored, messageId, (message) => ({ ...message, chatMission: envelope, missionId })) : null;
    });
    if (!updated || kept) return;
    this.deps.pushEvent({ type: 'mission_update', conversationId, messageId, envelope });
  }
}

function reportEnvelope(
  missionId: string,
  projectId: string,
  task: CodeTaskState | null,
  markdown: string,
): Extract<ChatMissionEnvelope, { kind: 'report' }>['data'] {
  return {
    missionId,
    projectId,
    markdown,
    worktreePath: task?.worktreePath ?? null,
    taskClosed: task?.closed ?? null,
    applied: Boolean(task?.applied && !task.applied.revertedAt),
    ...(task?.applied?.revertedAt ? { reverted: true } : {}),
    ...(task && canRevertApply(task.applied) ? { canRevert: true } : {}),
  };
}
