import type { ChatMissionEnvelope } from '@jarvis/core';
import type { DeveloperState } from '../../../../shared/developerIpc';
import { ChatMissionProposalCard } from './ChatMissionProposalCard';
import { ChatMissionReportCard } from './ChatMissionReportCard';
import { ChatMissionTrackCard } from './ChatMissionTrackCard';

/** Ce que Jarvis répond à un bouton du rapport : fait, refusé, ou pourquoi pas. */
const outcome = (state: DeveloperState): string | null => state.notice ?? state.task?.message ?? null;

export function ChatMissionBlock({
  messageId,
  envelope,
  busy,
}: {
  messageId: string;
  envelope: ChatMissionEnvelope;
  busy: boolean;
}) {
  if (envelope.kind === 'notice') {
    return <p className="text-[12px] text-slate-400">{envelope.text}</p>;
  }
  if (envelope.kind === 'proposal') {
    return (
      <ChatMissionProposalCard
        data={envelope.data}
        busy={busy}
        onLaunch={(projectId, request) => {
          void window.jarvis.chat.launchMissionProposal({
            messageId,
            proposalId: envelope.data.proposalId,
            projectId,
            request,
          });
        }}
        onModify={(objectif) => {
          void window.jarvis.chat.patchMissionProposal({ messageId, proposalId: envelope.data.proposalId, objectif });
          const composer = document.querySelector<HTMLTextAreaElement>('[data-composer-input]');
          if (composer) {
            composer.value = objectif;
            composer.focus();
          }
        }}
        onDecline={() => {
          void window.jarvis.chat.declineMissionProposal({ messageId, proposalId: envelope.data.proposalId });
        }}
        onProjectChange={(projectId) => {
          void window.jarvis.chat.setMissionProposalProject({
            messageId,
            proposalId: envelope.data.proposalId,
            projectId,
          });
        }}
      />
    );
  }
  if (envelope.kind === 'track') {
    return (
      <ChatMissionTrackCard
        data={envelope.data}
        onAnswer={
          envelope.data.waitingQuestions.length
            ? async (answers) => (await window.jarvis.developer.answerMission(answers, envelope.data.missionId)).notice
            : undefined
        }
        onCancel={async () => (await window.jarvis.developer.cancelMission(envelope.data.missionId)).notice}
      />
    );
  }
  return (
    <ChatMissionReportCard
      data={envelope.data}
      busy={busy}
      onApply={() => window.jarvis.developer.applyTask(envelope.data.missionId).then(outcome)}
      onRevert={() => window.jarvis.developer.revertTask(envelope.data.missionId).then(outcome)}
      onOpenFolder={() =>
        void window.jarvis.chat.openMissionFolder({ messageId, missionId: envelope.data.missionId })
      }
      onKeep={() => window.jarvis.developer.keepTask(envelope.data.missionId).then(outcome)}
      onDiscard={() => window.jarvis.developer.discardTask(envelope.data.missionId).then(outcome)}
    />
  );
}
