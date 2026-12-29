import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ChatMissionReportPayload } from '@jarvis/core';
import type { CodeTaskState, DeveloperState, ProjectView } from '../../../../../shared/developerIpc';
import { ChatMissionReportCard } from '../../chat/ChatMissionReportCard';
import { followKey, messagesSince, ProjectChatPanel } from './ProjectChatPanel';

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

const panel = (missionTask: string, codeTask: CodeTaskState, activity: string[] = []): string =>
  renderToStaticMarkup(
    <ProjectChatPanel
      project={{ id: 'jarvis', name: 'Jarvis', kind: 'jarvis', ok: true } as unknown as ProjectView}
      state={{ busy: false, codeTask, projectChat: activity.length ? { projectId: 'jarvis', messages: [], decisions: [], activity } : null, mission: { id: 'm', projectId: 'jarvis', taskId: missionTask, agents: [] } } as unknown as DeveloperState}
      act={() => undefined}
      codeModel="m"
      installedModels={[]}
      simple
    />,
  );

describe('la discussion suit le dernier message (tâche 03q)', () => {
  const thread = (first: number, extra: object = {}) =>
    ({ projectChat: { projectId: 'jarvis', messages: Array.from({ length: 80 }, (_, i) => ({ id: `m${first + i}`, role: 'user', content: 'x', at: 1 })) }, missionOffer: null, ...extra }) as unknown as DeveloperState;
  it('un fil plein garde 80 messages : un nouveau message le fait quand même descendre', () => {
    expect(followKey(thread(1), 'jarvis')).not.toBe(followKey(thread(0), 'jarvis'));
    expect(followKey(thread(0), 'jarvis')).toBe(followKey(thread(0), 'jarvis'));
  });
  it('la lecture à voix haute prend les messages arrivés depuis, fil plein ou non', () => {
    const ids = (first: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${first + i}` }));
    expect(messagesSince(ids(2, 80), 'm79').map((m) => m.id)).toEqual(['m80', 'm81']);
    expect(messagesSince(ids(0, 80), 'm79')).toEqual([]);
    expect(messagesSince(ids(0, 2), undefined)).toHaveLength(2);
  });
  it('la carte d’une mission proposée aussi, jamais celle d’un autre projet', () => {
    expect(followKey(thread(0, { missionOffer: { projectId: 'jarvis', request: 'a' } }), 'jarvis')).not.toBe(followKey(thread(0), 'jarvis'));
    expect(followKey(thread(0, { missionOffer: { projectId: 'autre', request: 'a' } }), 'jarvis')).toBe(followKey(thread(0), 'jarvis'));
  });
});

describe('la fin d’une mission, avec ses boutons (tâche 03j)', () => {
  it('dans la discussion : « Appliquer », puis « Annuler l’application »', () => {
    expect(report({})).toContain('Appliquer à mon projet');
    const applied = report({ applied: true, canRevert: true });
    expect(applied).toContain('Annuler l’application');
    expect(applied).not.toContain('Appliquer à mon projet');
    // Rien n'a été fusionné : rien à annuler.
    expect(report({ applied: true })).not.toContain('Annuler l’application');
  });

  it('le suivi reste court : trois étapes, une seule avec le rapport, le reste replié', () => {
    const steps = Array.from({ length: 20 }, (_, i) => `Étape ${i + 1}.`);
    const seen = (html: string) => html.split('<details')[0]!.match(/Étape \d+\./g);
    expect(seen(panel('autre', task, steps))).toEqual(['Étape 18.', 'Étape 19.', 'Étape 20.']);
    expect(seen(panel('t1', task, steps))).toEqual(['Étape 20.']);
    expect(panel('t1', task, steps)).toContain('Tout le suivi (20 étapes)');
    expect(panel('t1', task, steps.slice(0, 1))).not.toContain('Tout le suivi');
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
