import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Camera, MessageCircle, MonitorPlay, Rocket, Scale } from 'lucide-react';
import { JARVIS_PROJECT_ID } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import type { DeveloperApi, DeveloperState, ProjectView } from '../../../../../shared/developerIpc';
import { DiffView } from '../task/DiffView';
import { TaskReport } from '../task/TaskReport';
import { TestResults } from '../task/TestResults';
import { MissionOfferCard } from '../mission/MissionOfferCard';
import { SupervisorAgentList } from '../mission/SupervisorAgentList';

type Act = (action: (api: DeveloperApi) => Promise<DeveloperState | void>) => void;

/** Discussion avec le modèle de code sur ce projet. */
/**
 * Ce qui fait descendre la discussion (tâche 03q). Le dernier message, jamais leur nombre : le fil n'en garde
 * que 80, et une fois plein son nombre ne change plus. La carte proposée compte aussi : elle réduit la place.
 */
export function followKey(state: DeveloperState, projectId: string): string {
  const chat = state.projectChat?.projectId === projectId ? state.projectChat : null;
  const offer = state.missionOffer?.projectId === projectId ? state.missionOffer.request : '';
  return JSON.stringify([chat?.messages.at(-1)?.id, chat?.run?.phase, offer]);
}

/** Les messages arrivés après celui-ci, même quand un fil plein a perdu ses plus anciens (tâche 03q). */
export function messagesSince<T extends { id: string }>(messages: readonly T[], lastId: string | undefined): T[] {
  return messages.slice(messages.findIndex((message) => message.id === lastId) + 1);
}

export function ProjectChatPanel({
  project,
  state,
  act,
  codeModel,
  installedModels,
  simple = false,
  previewable = false,
  hideComposer = false,
  unifiedSurface = false,
}: {
  project: ProjectView;
  state: DeveloperState;
  act: Act;
  codeModel: string;
  installedModels: string[];
  /** Vue simplifiée (5.0.6) : une boîte, pas de mission ni jargon. */
  simple?: boolean;
  /** Aperçu séparé (jeu / page) : bouton seulement si vrai (5.0.8). */
  previewable?: boolean;
  /** Composer géré par le chat unifié (5.0.13). */
  hideComposer?: boolean;
  /** Un seul défilement dans UnifiedJarvisChat (5.0.14). */
  unifiedSurface?: boolean;
}) {
  const [open, setOpen] = useState(simple);
  const [draft, setDraft] = useState('');
  const bottom = useRef<HTMLDivElement>(null);
  const chat =
    state.projectChat?.projectId === project.id ? state.projectChat : null;
  const task = state.codeTask;
  /** La mission finie de ce projet : le même résultat et les mêmes boutons que dans la discussion (tâche 03j). */
  const missionReport =
    task?.report && task.id === state.mission?.taskId && (task.projectId ?? JARVIS_PROJECT_ID) === project.id ? task : null;
  useEffect(() => {
    if ((open || simple) && !chat) act((api) => api.openProjectChat(project.id));
  }, [open, simple, project.id, chat]);
  useEffect(() => {
    if (unifiedSurface) return;
    bottom.current?.scrollIntoView({ behavior: 'smooth' });
  }, [followKey(state, project.id), missionReport?.id, unifiedSurface]);
  const canSend =
    (open || simple) &&
    !state.busy &&
    draft.trim().length >= 2 &&
    (project.ok || project.kind === 'jarvis');
  const hasUserMessage = (chat?.messages ?? []).some((m) => m.role === 'user');
  const compareAlt = chat?.compareOffer?.alternateModel;
  const otherModels = installedModels.filter((m) => m && m !== codeModel);
  const run = chat?.run;
  const activity = chat?.activity ?? [];
  const shownSteps = missionReport ? 1 : 3;

  if (simple) {
    return (
      <div
        className={
          unifiedSurface
            ? 'flex flex-col gap-3'
            : 'flex min-h-0 flex-1 flex-col gap-3 overflow-hidden'
        }
        data-project-chat-simple={project.id}
        data-unified-surface={unifiedSurface ? 'yes' : undefined}
      >
        {state.mission?.projectId === project.id ? (
          <SupervisorAgentList agents={state.mission.agents ?? []} />
        ) : null}
        {activity.length > 0 ? (
          <div
            className="shrink-0 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-[12px] text-slate-300"
            data-project-chat-activity
          >
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Jarvis</p>
            {/* Trois lignes au plus, une seule quand le rapport est là : le rapport et le champ restent visibles (tâche 03j). */}
            <ul className="mt-1 flex flex-col gap-0.5" aria-live="polite">
              {activity.slice(-shownSteps).map((line, index) => (
                <li key={`${index}-${line.slice(0, 24)}`} className="line-clamp-2 text-slate-200">
                  {line}
                </li>
              ))}
            </ul>
            {activity.length > shownSteps ? (
              <details className="mt-1 text-slate-400" data-project-chat-steps>
                <summary className="no-drag cursor-pointer text-[11px]">Tout le suivi ({activity.length} étapes)</summary>
                <ol className="mt-1 flex max-h-40 flex-col gap-0.5 overflow-y-auto pr-1">
                  {activity.map((line, index) => (
                    <li key={`${index}-${line.slice(0, 24)}`}>{line}</li>
                  ))}
                </ol>
              </details>
            ) : null}
          </div>
        ) : null}
        {run && run.phase !== 'idle' ? (
          <div
            className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 px-3.5 py-3 text-sm text-slate-100"
            data-simple-run={run.phase}
          >
            <p className="text-[11px] uppercase tracking-wide text-cyan-200/80">Ta demande</p>
            <p className="mt-1">{run.request}</p>
            <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-400">Ce que Jarvis fait</p>
            <p className="mt-0.5 text-slate-200">{run.intent}</p>
            {run.result ? (
              <>
                <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-400">Résultat</p>
                <p className="mt-0.5">{run.result}</p>
              </>
            ) : null}
            {run.diff?.length ? (
              <div className="mt-3 rounded-lg border border-white/10 bg-black/30 p-2">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Fichiers modifiés</p>
                <DiffView files={run.diff} />
                {run.canRevert ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="mt-2"
                    disabled={state.busy}
                    onClick={() => act((api) => api.revertTask())}
                  >
                    Annuler (revenir au commit précédent)
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {previewable ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="subtle"
              disabled={state.busy}
              onClick={() =>
                act((api) => api.setProjectChatPreview(project.id, !chat?.previewOpen))
              }
            >
              <MonitorPlay className="size-3.5" />
              {chat?.previewOpen ? 'Fermer l’aperçu' : 'Ouvrir l’aperçu'}
            </Button>
            {chat?.previewOpen ? (
              <span className="text-[11px] text-slate-500">
                Fenêtre à côté — utile après une modification du jeu ou de la page.
              </span>
            ) : null}
          </div>
        ) : null}
        <div
          className={
            unifiedSurface
              ? 'flex flex-col gap-2 pr-1 developer-cursor-messages'
              : 'min-h-0 flex-1 overflow-y-auto flex flex-col gap-2 pr-1 developer-cursor-messages'
          }
        >
          {(chat?.messages ?? []).map((message) => (
            <div
              key={message.id}
              className={
                message.role === 'user'
                  ? 'rounded-md bg-cyan-400/10 px-2 py-1.5 text-[13px] text-slate-100'
                  : 'markdown rounded-md bg-white/[0.04] px-2 py-1.5 text-[13px] text-slate-200'
              }
            >
              {message.role === 'user' ? (
                <>
                  {message.hasScreenshot ? (
                    <span className="mb-1 block text-[10px] text-cyan-300/80">Capture jointe</span>
                  ) : null}
                  {message.content}
                </>
              ) : (
                <Markdown remarkPlugins={[remarkGfm]}>{message.content}</Markdown>
              )}
            </div>
          ))}
          {missionReport ? (
            <TaskReport
              task={missionReport}
              busy={state.busy}
              onKeep={() => act((api) => api.keepTask())}
              onRollback={(sha) => act((api) => api.rollbackTask(sha))}
              onDiscard={() => act((api) => api.discardTask())}
              onApply={() => act((api) => api.applyTask())}
              onRevert={() => act((api) => api.revertTask())}
            />
          ) : null}
          <div ref={bottom} />
        </div>
        {state.missionOffer?.projectId === project.id && !state.busy ? (
          <MissionOfferCard offer={state.missionOffer} codeModel={codeModel} act={act} />
        ) : null}
        {hideComposer ? null : (
        <div className="developer-cursor-composer no-drag shrink-0">
          <textarea
            className="developer-cursor-input no-drag"
            placeholder="Décris ce que tu veux…"
            maxLength={4_000}
            value={draft}
            disabled={state.busy}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && canSend) {
                event.preventDefault();
                const text = draft.trim();
                setDraft('');
                act((api) => api.sendProjectChat(project.id, text));
              }
            }}
          />
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button
              size="sm"
              disabled={!canSend}
              onClick={() => {
                const text = draft.trim();
                setDraft('');
                act((api) => api.sendProjectChat(project.id, text));
              }}
            >
              Envoyer
            </Button>
            {previewable && chat?.previewOpen ? (
              <Button
                size="sm"
                variant="subtle"
                disabled={!canSend}
                onClick={() => {
                  const text = draft.trim();
                  setDraft('');
                  act((api) => api.sendProjectChat(project.id, text, true));
                }}
              >
                <Camera className="size-3.5" /> Avec capture
              </Button>
            ) : null}
          </div>
        </div>
        )}
        {state.codeTask && (state.busy || state.codeTask.diff.length || state.codeTask.runs.length) ? (
          <details className="shrink-0 rounded-lg border border-white/8 bg-black/20 px-3 py-2 text-xs text-slate-400">
            <summary className="cursor-pointer text-slate-300">Détail technique (optionnel)</summary>
            <div className="mt-2 flex max-h-48 flex-col gap-2 overflow-y-auto">
              {state.codeTask.diff.length ? (
                <DiffView files={state.codeTask.diff} tags={{}} />
              ) : null}
              {state.codeTask.runs.length ? (
                <TestResults task={state.codeTask} />
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-2 border-t border-white/5 pt-2" data-project-chat={project.id}>
      <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>
        <MessageCircle className="size-3.5" /> Discussion sur ce projet
      </Button>
      {open ? (
        <div className="mt-2 flex flex-col gap-2 rounded-lg border border-white/8 bg-black/25 px-3 py-2.5">
          <p className="text-[11px] leading-snug text-slate-400">
            Tu parles au <strong className="font-normal text-slate-200">modèle de code</strong>{' '}
            ({codeModel || 'pas encore choisi'}) sur « {project.name} ». Jarvis lit le dépôt mais{' '}
            <strong className="font-normal text-slate-200">n’écrit rien</strong> ici : pour changer
            le code, lance une mission Modifier (plan + confirmations) — le{' '}
            <strong className="font-normal text-slate-200">fil complet</strong> de la discussion
            est transmis.
          </p>
          {(chat?.decisions?.length ?? 0) > 0 ? (
            <div className="rounded-md border border-amber-400/15 bg-amber-400/5 px-2 py-1.5">
              <p className="text-[10px] font-medium uppercase tracking-wide text-amber-200/80">
                Décisions mémorisées
              </p>
              <ul className="mt-1 list-disc pl-4 text-[11px] text-amber-50/90">
                {chat!.decisions.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {chat?.codingPick ? (
            <p className="text-[11px] text-cyan-200/90">
              Modèle suggéré pour le code : <strong className="font-normal">{chat.codingPick.model}</strong>{' '}
              — {chat.codingPick.reason}
            </p>
          ) : null}
          {chat?.compareOffer ? (
            <p className="text-[11px] text-violet-200/90">
              Comparaison proposée avec {chat.compareOffer.alternateModel} :{' '}
              {chat.compareOffer.reason}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="subtle"
              disabled={state.busy}
              onClick={() =>
                act((api) => api.setProjectChatPreview(project.id, !chat?.previewOpen))
              }
            >
              <MonitorPlay className="size-3.5" />
              {chat?.previewOpen ? 'Fermer l’aperçu' : 'Ouvrir l’aperçu jeu / page'}
            </Button>
            {chat?.previewOpen ? (
              <span className="text-[10px] text-slate-500">
                Fenêtre à côté : commente (« plus rapide », « plus grand ») puis envoie avec capture.
              </span>
            ) : null}
          </div>
          <div className="max-h-56 overflow-y-auto flex flex-col gap-2 pr-1">
            {(chat?.messages ?? []).map((message) => (
              <div
                key={message.id}
                className={
                  message.role === 'user'
                    ? 'rounded-md bg-cyan-400/10 px-2 py-1.5 text-[12px] text-slate-100'
                    : 'markdown rounded-md bg-white/[0.04] px-2 py-1.5 text-[12px] text-slate-200'
                }
              >
                {message.role === 'user' ? (
                  <>
                    {message.hasScreenshot ? (
                      <span className="mb-1 block text-[10px] text-cyan-300/80">📷 capture jointe</span>
                    ) : null}
                    {message.content}
                  </>
                ) : (
                  <Markdown remarkPlugins={[remarkGfm]}>{message.content}</Markdown>
                )}
              </div>
            ))}
            <div ref={bottom} />
          </div>
          <textarea
            className="no-drag min-h-14 rounded-md border border-white/10 bg-black/30 px-2 py-1.5 text-[12px] text-slate-100"
            placeholder="Question, idée, ou ce que tu voudrais modifier…"
            maxLength={4_000}
            value={draft}
            disabled={state.busy}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={!canSend}
              onClick={() => {
                const text = draft.trim();
                setDraft('');
                act((api) => api.sendProjectChat(project.id, text));
              }}
            >
              Envoyer
            </Button>
            <Button
              size="sm"
              variant="subtle"
              disabled={!canSend || !chat?.previewOpen}
              title="Envoie ta remarque avec une capture de l’aperçu"
              onClick={() => {
                const text = draft.trim();
                setDraft('');
                act((api) => api.sendProjectChat(project.id, text, true));
              }}
            >
              <Camera className="size-3.5" /> Envoyer avec capture
            </Button>
            <Button
              size="sm"
              variant="subtle"
              disabled={state.busy || !hasUserMessage}
              title="Mission Modifier avec tout le fil de discussion"
              onClick={() => act((api) => api.startMissionFromChat(project.id))}
            >
              <Rocket className="size-3.5" /> Lancer mission Modifier
            </Button>
            <Button
              size="sm"
              variant="subtle"
              disabled={state.busy || !hasUserMessage || otherModels.length === 0}
              title="Compare le modèle actuel avec un autre installé (une validation de plan)"
              onClick={() =>
                act((api) =>
                  api.compareProjectChatModels(
                    project.id,
                    compareAlt && otherModels.includes(compareAlt)
                      ? compareAlt
                      : otherModels[0]!,
                  ),
                )
              }
            >
              <Scale className="size-3.5" /> Comparer les modèles
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
