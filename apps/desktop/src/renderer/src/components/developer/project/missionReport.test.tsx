import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ChatMissionReportPayload } from '@jarvis/core';
import type { CodeTaskState, DeveloperState, ProjectView } from '../../../../../shared/developerIpc';
import { ChatMissionReportCard } from '../../chat/ChatMissionReportCard';
import { ProjectChatPanel } from './ProjectChatPanel';

const done = async () => null;
const report = (extra: Partial<ChatMissionReportPayload>): string =>
  renderToStaticMarkup(
    <ChatMissionReportCard
      data={{ missionId: 'm', projectId: 'jarvis', markdown: 'rapport', worktreePath: 'C:/copie', taskClosed: null, applied: false, ...extra }}
      busy={false}
      onApply={done}
      onRevert={done}
      onOpenFolder={() => undefined}
      onKeep={done}
      onDiscard={done}
    />,
  );

const task = {
  id: 't1', request: 'x', model: 'm', status: 'finished', branch: 'jarvis-dev/x', worktreePath: 'C:/copie',
  checkpoints: [], diff: [], runs: [], findings: [], pauses: [], planApproved: [], closed: null,
  report: { markdown: 'Tout est vert', verdict: 'success' },
} as unknown as CodeTaskState;

const panel = (missionTask: string, codeTask: CodeTaskState): string =>
  renderToStaticMarkup(
    <ProjectChatPanel
      project={{ id: 'jarvis', name: 'Jarvis', kind: 'jarvis', ok: true } as unknown as ProjectView}
      state={{ busy: false, codeTask, projectChat: null, mission: { id: 'm', projectId: 'jarvis', taskId: missionTask, agents: [] } } as unknown as DeveloperState}
      act={() => undefined}
      codeModel="m"
      installedModels={[]}
      simple
    />,
  );

describe('la fin d’une mission, avec ses boutons (tâche 03j)', () => {
  it('dans la discussion : « Appliquer », puis « Annuler l’application »', () => {
    expect(report({})).toContain('Appliquer à mon projet');
    const applied = report({ applied: true, canRevert: true });
    expect(applied).toContain('Annuler l’application');
    expect(applied).not.toContain('Appliquer à mon projet');
    // Rien n'a été fusionné : rien à annuler.
    expect(report({ applied: true })).not.toContain('Annuler l’application');
  });

  it('dans Développeur : le rapport et les mêmes choix, jamais ceux d’une autre tâche', () => {
    const html = panel('t1', task);
    expect(html).toContain('Tout est vert');
    expect(html).toContain('Appliquer à ta copie');
    expect(html).toContain('Jeter la tâche');
    expect(panel('autre', task)).not.toContain('Tout est vert');
    const applied = { ...task, applied: { at: 1, root: 'r', branch: 'main', preHead: 'aaa', merge: 'bbb', revertedAt: null, revert: null } };
    expect(panel('t1', applied)).toContain('Annuler l’application');
  });
});
