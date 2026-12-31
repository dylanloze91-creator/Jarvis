import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  AppWindow,
  ChevronDown,
  FolderInput,
  FolderPlus,
  Gamepad2,
  Monitor,
  RefreshCw,
  Settings as SettingsIcon,
  Trash2,
} from 'lucide-react';
import {
  chosenCodeModel,
  codeModelWarning,
  MISSION_LABELS,
  REPO_PLACE,
  summarizeOllamaModelForDeveloper,
  type OllamaModelInfo,
  type Settings,
} from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { VoiceBar } from '@/components/VoiceBar';
import { cn } from '@/lib/utils';
import { useDeveloper } from '@/hooks/useDeveloper';
import type { RuntimeStatus } from '../../../../shared/ipc';
import type { DeveloperState, ProjectView } from '../../../../shared/developerIpc';
import type { UseVoiceResult } from '@/voice/useVoice';
import { setVoiceTranscriptTarget } from '@/voice/voiceTranscriptRouter';
import { DeveloperCollapsible } from './DeveloperCollapsible';
import { DeveloperConfirmationDock } from './DeveloperConfirmationDock';
import { DeveloperTabSettingsSheet } from './DeveloperTabSettingsSheet';
import { DeveloperInlineMissionPrompts } from './DeveloperInlineMissionPrompts';
import { CodeModelPicker } from './model/CodeModelPicker';
import { MissionGateCard } from './mission/MissionGateCard';
import { DiffView } from './task/DiffView';
import { messagesSince, ProjectChatPanel } from './project/ProjectChatPanel';

function projectPreviewable(project: ProjectView): boolean {
  return project.template === 'web-game';
}

const DEV_HINTS = [
  {
    icon: Gamepad2,
    label: 'Plateforme 2D',
    prompt:
      'Crée un jeu de plateforme vue de côté : compose un niveau jouable sur le gabarit (saut, collectable, piège, victoire).',
  },
  {
    icon: Monitor,
    label: 'Appli Windows (.exe)',
    prompt:
      'Crée une petite appli Windows livrée en .exe WinForms : une fonction testée dans Core et une interface simple.',
  },
  {
    icon: AppWindow,
    label: 'Appli ou outil',
    prompt: 'Crée un nouveau projet (appli web, outil en ligne de commande, ou bibliothèque) pour cette idée : ',
  },
] as const;

const MISSION_STATUS_FR: Record<string, string> = {
  running: 'En cours',
  'waiting-answers': 'Questions en attente',
  task: 'Modification du code',
  finished: 'Terminée',
  failed: 'Échec',
  cancelled: 'Annulée',
};

function ollamaEntriesForPicker(model: DeveloperState['model']): OllamaModelInfo[] {
  const rich = model.ollamaModels ?? [];
  if (rich.length > 0) return rich;
  return (model.installedModels ?? []).map((name) => ({
    name,
    sizeBytes: 0,
    parameterSize: '?',
    quantizationLevel: '?',
    supportsTools: true,
  }));
}

export function DeveloperSimpleView({
  settings,
  voice,
  onAssistantReply,
  onSaved,
  status,
  onBack,
  pendingVoice = null,
  onPendingVoiceConsumed,
  embedded = false,
  compactChrome = false,
  nuee = false,
}: {
  settings: Settings | null;
  status: RuntimeStatus | null;
  voice: UseVoiceResult;
  onAssistantReply: (text: string) => void;
  onSaved: (payload: { settings: Settings; status: RuntimeStatus }) => void;
  /** Absent en mode onglet intégré (fenêtre Jarvis). */
  onBack?: () => void;
  pendingVoice?: string | null;
  onPendingVoiceConsumed?: () => void;
  /** Onglet « Dev » de la fenêtre principale : pas de « Changer de mode ». */
  embedded?: boolean;
  /** Fenêtre compacte (overlay) : layout resserré pour garder le chat visible. */
  compactChrome?: boolean;
  /** Aspect « Nuée » (carte 18) : la discussion en grand, les projets et les modèles dans un tiroir à côté. */
  nuee?: boolean;
}) {
  const { state, error, act } = useDeveloper(settings?.developer.enabled);
  const devBootedRef = useRef(false);
  const [importPath, setImportPath] = useState('');
  const [newFolderPath, setNewFolderPath] = useState('');
  const [newProjectBrief, setNewProjectBrief] = useState('');
  // Fermée d'abord : avec vingt modèles, elle cachait la discussion et les projets.
  const [modelsOpen, setModelsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Petite fenêtre (520 à 700 de haut) : la liste des projets se déplie, pour que le champ reste visible.
  const [projectsOpen, setProjectsOpen] = useState(!compactChrome || nuee);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Nuée : le tiroir s'ouvre de lui-même tant qu'il manque un projet ou un modèle pour travailler. */
  const [tiroirChoisi, setTiroir] = useState<boolean | null>(null);
  const projects = useMemo(() => state?.projects ?? [], [state?.projects]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeId = useMemo(() => {
    if (selectedId && projects.some((p) => p.id === selectedId)) return selectedId;
    return (
      projects.find((p) => p.kind !== 'jarvis' && p.ok)?.id ??
      projects.find((p) => p.kind !== 'jarvis')?.id ??
      projects[0]?.id ??
      null
    );
  }, [projects, selectedId]);
  const project = projects.find((p) => p.id === activeId) ?? null;
  const codeModel = settings ? chosenCodeModel(settings.developer) : '';
  const chatModel = settings?.developer.chatModel ?? '';
  // Petite fenêtre : le tiroir couvre la discussion, donc jamais une carte à valider ni les réglages.
  const tiroir = compactChrome && (state?.confirmation || settingsOpen) ? false : tiroirChoisi ?? (!compactChrome && state !== null && (!codeModel || projects.length === 0));

  const activeProject = projects.find((p) => p.id === activeId) ?? null;
  const workspaceActive = activeProject?.origin === 'workspace';

  const launchNewProjectMission = useCallback(
    (prompt: string, forceNewFolder = false) => {
      if (state?.busy) return;
      const text = prompt.trim();
      if (text.length < 8) return;
      const projectId =
        forceNewFolder || !workspaceActive ? undefined : activeId ?? undefined;
      act((api) => api.startMission('new-project', text, true, projectId));
    },
    [act, state?.busy, activeId, workspaceActive],
  );

  const runNouveau = useCallback(() => {
    if (state?.busy) return;
    const folder = newFolderPath.trim();
    const brief = newProjectBrief.trim();
    void (async () => {
      const next = await window.jarvis.developer.prepareWorkspace(folder || undefined);
      const id = next.focusProjectId;
      if (id) setSelectedId(id);
      if (brief.length >= 8) {
        act((api) => api.startMission('new-project', brief, true, id ?? undefined));
      }
    })().catch(() => undefined);
  }, [act, newFolderPath, newProjectBrief, state?.busy]);

  const ollamaInstalled = useMemo(() => {
    if (!state?.model) return [];
    const list = ollamaEntriesForPicker(state.model);
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [state?.model]);

  const chooseChatModel = useCallback(
    async (modelId: string) => {
      if (!settings || settings.developer.chatModel === modelId) return;
      const payload = await window.jarvis.settings.set({
        developer: { ...settings.developer, chatModel: modelId },
      });
      onSaved(payload);
    },
    [onSaved, settings],
  );

  const saveDeveloper = useCallback(
    (developer: Settings['developer']): void => {
      void window.jarvis.settings.set({ developer }).then(onSaved);
    },
    [onSaved],
  );

  const modelsPanelBody =
    ollamaInstalled.length === 0 ? (
      <p className="text-xs leading-relaxed text-amber-200/95">
        {state?.model.ollamaListMessage ??
          'Ollama ne répond pas ou aucun modèle n’est installé : démarre Ollama, installe un modèle (`ollama pull …`), puis rouvre cet onglet.'}
      </p>
    ) : (
      <div className="flex flex-wrap gap-2">
        {ollamaInstalled.map((entry) => {
          const active = chatModel === entry.name;
          return (
            <button
              key={entry.name}
              type="button"
              className={cn(
                'developer-cursor-project-btn max-w-[14rem] text-left',
                active && 'is-active',
              )}
              disabled={state?.busy}
              aria-pressed={active}
              data-dev-chat-model={entry.name}
              onClick={() => void chooseChatModel(entry.name)}
            >
              <span className="font-mono text-[13px] font-medium text-slate-100">{entry.name}</span>
              <span className="text-[11px] leading-snug text-slate-500">
                {summarizeOllamaModelForDeveloper(entry.name, entry)}
              </span>
            </button>
          );
        })}
      </div>
    );

  const missionStarters = (
    <div className="flex flex-wrap gap-2" data-dev-mission-starters>
      {DEV_HINTS.map((hint) => (
        <button
          key={hint.label}
          type="button"
          className="developer-cursor-project-btn max-w-full text-left"
          disabled={state?.busy}
          onClick={() =>
            launchNewProjectMission(
              hint.prompt,
              hint.label === 'Plateforme 2D' || hint.label === 'Appli Windows (.exe)',
            )
          }
        >
          <hint.icon className="mb-1 size-4 text-cyan-300" />
          <span className="font-medium text-slate-100">{hint.label}</span>
        </button>
      ))}
    </div>
  );

  const embeddedToolsStrip = embedded ? (
    <div className="no-drag flex shrink-0 flex-col gap-2 border-b border-white/[0.06] px-3 py-2">
      {settings && state ? (
        <CodeModelPicker
          developer={settings.developer}
          model={state.model}
          onSave={saveDeveloper}
          onRefresh={() => act((api) => api.refreshOllamaModels())}
        />
      ) : null}
      <div className={compactChrome ? 'grid grid-cols-2 items-start gap-2' : 'flex flex-col gap-2'}>
      <DeveloperCollapsible
        title={compactChrome ? 'Modèle du chat' : 'Modèle du chat — le codeur de mission ne change pas'}
        open={modelsOpen}
        onToggle={() => setModelsOpen((v) => !v)}
        dataAttr="models"
        headerExtra={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-[11px]"
            disabled={state?.busy}
            data-refresh-ollama-models
            onClick={(event) => {
              event.stopPropagation();
              act((api) => api.refreshOllamaModels());
            }}
          >
            <RefreshCw className="size-3" /> Rafraîchir
          </Button>
        }
      >
        <div data-dev-code-model-quick>{modelsPanelBody}</div>
      </DeveloperCollapsible>
      <DeveloperCollapsible
        title="Raccourcis mission"
        open={shortcutsOpen}
        onToggle={() => setShortcutsOpen((v) => !v)}
        dataAttr="shortcuts"
      >
        {missionStarters}
      </DeveloperCollapsible>
      </div>
    </div>
  ) : null;

  useEffect(() => {
    if (!settings || devBootedRef.current) return;
    devBootedRef.current = true;
    let cancelled = false;
    void (async () => {
      if (!settings.developer.enabled) {
        const payload = await window.jarvis.settings.set({
          developer: { ...settings.developer, enabled: true },
        });
        if (cancelled) return;
        onSaved(payload);
      }
      if (cancelled) return;
      act((api) => api.refreshOllamaModels());
      act((api) => api.listProjects());
      act((api) => api.detect());
      act((api) => api.checkEnvironment());
    })();
    return () => {
      cancelled = true;
    };
  }, [settings, act, onSaved]);

  useEffect(() => {
    if (activeId) act((api) => api.openProjectChat(activeId));
  }, [activeId]);

  useEffect(() => {
    const id = state?.focusProjectId;
    if (id && projects.some((p) => p.id === id)) setSelectedId(id);
  }, [state?.focusProjectId, projects]);

  useEffect(() => {
    const notice = state?.notice?.trim() ?? '';
    if (!notice || !settings || !status) return;
    // Copie déjà choisie mais refusée : la phrase dit quoi faire, les réglages n'y changeraient rien (tâche 03f).
    if (notice.startsWith('Ta copie de travail est choisie')) return;
    if (/réglages|mode développeur|onglet développeur/i.test(notice)) {
      setSettingsOpen(true);
    }
  }, [state?.notice, settings, status]);

  useEffect(() => {
    const mission = state?.mission;
    if (!mission || mission.kind !== 'new-project') return;
    if (mission.status === 'finished' || mission.status === 'task') {
      act((api) => api.listProjects());
    }
  }, [state?.mission?.id, state?.mission?.status, state?.mission?.kind, act]);

  useEffect(() => {
    const text = pendingVoice?.trim() ?? '';
    if (!text || !activeId || state?.busy) return;
    const canSend = project && (project.ok || project.kind === 'jarvis');
    if (!canSend) return;
    act((api) => api.sendProjectChat(activeId, text));
    onPendingVoiceConsumed?.();
  }, [pendingVoice, activeId, state?.busy, project?.ok, project?.kind]);

  const projectChat =
    activeId && state?.projectChat?.projectId === activeId ? state.projectChat : null;
  const spokenUpToRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    spokenUpToRef.current = projectChat?.messages.at(-1)?.id;
  }, [activeId, projectChat?.projectId]);

  useEffect(() => {
    const canSend = project && (project.ok || project.kind === 'jarvis');
    if (!activeId || !canSend) {
      setVoiceTranscriptTarget(null);
      return;
    }
    setVoiceTranscriptTarget((text) => {
      const trimmed = text.trim();
      if (trimmed.length < 2 || state?.busy) return;
      act((api) => api.sendProjectChat(activeId, trimmed));
    });
    return () => setVoiceTranscriptTarget(null);
  }, [activeId, project?.id, project?.ok, project?.kind, state?.busy]);

  useEffect(() => {
    if (!projectChat || !state || state.busy) return;
    const messages = projectChat.messages;
    const newSlice = messagesSince(messages, spokenUpToRef.current);
    if (!newSlice.length) return;
    spokenUpToRef.current = messages.at(-1)?.id;
    const lastAssistant = [...newSlice].reverse().find((m) => m.role === 'assistant');
    const content = lastAssistant?.content?.trim() ?? '';
    if (!content) return;
    onAssistantReply(content);
  }, [projectChat?.messages, state?.busy, onAssistantReply]);

  if (!state) {
    return <div className="dash-loading">Chargement…</div>;
  }

  const projets = (
    <aside className="developer-cursor-projects no-drag" aria-label="Projets">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        {compactChrome ? (
          <button
            type="button"
            className="no-drag flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs text-slate-300"
            aria-expanded={projectsOpen}
            data-dev-projects-toggle
            onClick={() => setProjectsOpen((open) => !open)}
          >
            <ChevronDown className={cn('size-3.5 shrink-0 text-slate-400', !projectsOpen && '-rotate-90')} />
            <span className="truncate">Projet : {project?.name ?? 'aucun'}</span>
          </button>
        ) : (
          <p className="developer-cursor-projects-title mb-0">Projets</p>
        )}
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-[11px]"
            disabled={state.busy}
            data-dev-new-project
            onClick={() => runNouveau()}
          >
            <FolderPlus className="size-3.5" /> Nouveau
          </Button>
        </div>
      </div>
      {projectsOpen ? (
      <>
      <div className="mt-2 flex flex-col gap-1.5 px-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 text-[11px]"
          disabled={state?.busy}
          onClick={() =>
            void window.jarvis.developer.pickProjectFolder().then((picked) => {
              if (picked.path) setNewFolderPath(picked.path);
            })
          }
        >
          Choisir un dossier…
        </Button>
        <input
          className="rounded-md border border-white/10 bg-black/30 px-2 py-1 font-mono text-[11px] text-slate-100"
          placeholder="Dossier vide (optionnel, chemin complet)"
          value={newFolderPath}
          maxLength={400}
          disabled={state.busy}
          aria-label="Dossier pour le nouvel espace de travail"
          onChange={(e) => setNewFolderPath(e.target.value)}
        />
        <input
          className="rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-slate-100"
          placeholder="Idée du nouveau projet (optionnel)"
          value={newProjectBrief}
          maxLength={500}
          disabled={state.busy}
          aria-label="Brève description du nouveau projet"
          onChange={(e) => setNewProjectBrief(e.target.value)}
        />
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 shrink-0 text-[11px]"
            disabled={state?.busy}
            onClick={() =>
              void window.jarvis.developer.pickProjectFolder().then((picked) => {
                if (picked.path) setImportPath(picked.path);
              })
            }
          >
            Parcourir…
          </Button>
          <input
            className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/30 px-2 py-1 font-mono text-[11px] text-slate-100"
            placeholder="Chemin d’un projet existant à importer"
            value={importPath}
            maxLength={400}
            disabled={state.busy}
            aria-label="Dossier du projet à importer"
            onChange={(e) => setImportPath(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 shrink-0 text-[11px]"
            disabled={state.busy}
            data-dev-import-project
            onClick={() => {
              const path = importPath.trim();
              act((api) => api.importProject(path));
              if (path.length >= 3) setImportPath('');
            }}
          >
            <FolderInput className="size-3.5" /> Importer
          </Button>
        </div>
      </div>
      <ul className="developer-cursor-project-list">
        {projects.length === 0 ? (
          <li className="text-xs text-slate-500 px-2 py-3">
            Aucun projet : décris ton idée dans le chat à droite pour lancer une mission.
          </li>
        ) : (
          projects.map((p) => (
            <li key={p.id} className="developer-cursor-project-row">
              <button
                type="button"
                className={cn(
                  'developer-cursor-project-btn',
                  p.id === activeId && 'is-active',
                )}
                onClick={() => {
                  setSelectedId(p.id);
                  if (nuee && compactChrome) setTiroir(false);
                      else if (compactChrome) setProjectsOpen(false);
                }}
              >
                <span className="font-medium text-slate-100">{p.name}</span>
                <span className="text-[11px] text-slate-500">
                  {p.ok ? 'prêt' : 'à vérifier'}
                </span>
              </button>
              {p.kind !== 'jarvis' ? (
                <button
                  type="button"
                  className="developer-project-forget no-drag"
                  disabled={state.busy}
                  title="Retirer de la liste (le dossier reste sur le disque)"
                  aria-label={`Retirer ${p.name} de la liste`}
                  data-dev-forget-project={p.id}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (p.id === activeId) setSelectedId(null);
                    act((api) => api.forgetProject(p.id));
                  }}
                >
                  <Trash2 className="size-3.5" />
                </button>
              ) : null}
            </li>
          ))
        )}
      </ul>
      </>
      ) : null}
    </aside>
  );
  const change = state.codeTask?.diff ?? [];

  return (
    <div
      className="developer-cursor flex min-h-0 flex-1 flex-col overflow-hidden"
      data-nuee-tiroir={nuee ? (tiroir ? 'ouvert' : 'ferme') : undefined}
      data-developer-cursor
      data-developer-compact={compactChrome ? 'yes' : undefined}
    >
      <div className="developer-cursor-toolbar no-drag flex flex-wrap items-center gap-2 px-3 py-2">
        {nuee && onBack ? (
          <>
            <Button type="button" size="sm" variant="ghost" onClick={onBack}>
              <ArrowLeft className="size-3.5" /> Discussion
            </Button>
            <Button type="button" size="sm" variant="subtle" aria-expanded={tiroir} data-dev-tiroir onClick={() => setTiroir(!tiroir)}>
              <ChevronDown className={cn('size-3.5', !tiroir && '-rotate-90')} /> {project?.name ?? 'Choisir un projet'}
            </Button>
          </>
        ) : null}
        {!embedded && onBack ? (
          <Button type="button" size="sm" variant="ghost" onClick={onBack}>
            <ArrowLeft className="size-3.5" /> Changer de mode
          </Button>
        ) : null}
        <span className="text-xs font-medium text-slate-300">
          {embedded ? 'Développeur' : 'Jarvis développeur'}
        </span>
        {embedded ? (
          <span className="hidden text-[11px] text-slate-500 sm:inline">
            Appli, plateforme 2D ou .exe Windows — un modèle à la fois, mémoire des runs.
          </span>
        ) : null}
        {embedded && settings && status ? (
          <Button
            type="button"
            size="sm"
            variant="subtle"
            className="ml-auto h-7 text-[11px]"
            data-dev-open-settings
            onClick={() => setSettingsOpen(true)}
          >
            <SettingsIcon className="size-3.5" /> Réglages
          </Button>
        ) : null}
      </div>
      {nuee ? (
        <div className="nuee-dev-cote no-drag" hidden={!tiroir && change.length === 0}>
          {change.length ? (
            <details className="nuee-dev-code" open={!compactChrome}>
              <summary>Ce qui change · {change.length > 1 ? `${change.length} fichiers` : '1 fichier'}</summary>
              <DiffView files={change} />
            </details>
          ) : null}
          {tiroir ? (
            <>
              {projets}
              {embeddedToolsStrip}
            </>
          ) : null}
        </div>
      ) : (
        embeddedToolsStrip
      )}
      {nuee && !tiroir && settings && state.model.ollamaModelsAt && (!codeModel || codeModelWarning(settings.developer, state.model.ollamaModels)) ? (
        <p className="no-drag" role="alert" data-dev-notice>
          {(codeModel && codeModelWarning(settings.developer, state.model.ollamaModels)) || 'Aucun modèle choisi pour écrire le code : une mission ne partira pas.'}
          <Button type="button" size="sm" variant="subtle" className="ml-2 h-6 text-[11px]" onClick={() => setTiroir(true)}>
            Choisir
          </Button>
        </p>
      ) : null}
      {state.notice ? (
        <p className="no-drag px-3 py-1.5 text-xs text-amber-200" data-dev-notice>
          {state.notice}
          {state.notice.includes(REPO_PLACE) && settings && status ? (
            <Button type="button" size="sm" variant="subtle" className="ml-2 h-6 text-[11px]" onClick={() => setSettingsOpen(true)}>
              Choisir la copie de travail
            </Button>
          ) : null}
        </p>
      ) : null}
      {error ? <p className="no-drag px-4 text-xs text-rose-200">{error}</p> : null}
      {state.mission?.gate && !state.mission.gate.ok ? (
        <div className="no-drag px-3 pb-2">
          <MissionGateCard
            gate={state.mission.gate}
            busy={state.busy}
            onLaunch={(request) => launchNewProjectMission(request)}
            onEdit={(request) => launchNewProjectMission(request)}
          />
        </div>
      ) : null}
      {state.mission ? (
        <p className="no-drag border-b border-white/[0.06] px-3 py-1.5 text-[11px] text-slate-400" data-dev-mission-status>
          <span className="text-slate-200">
            {MISSION_LABELS[state.mission.kind] ?? state.mission.kind}
          </span>
          {' · '}
          {/^Annulée/.test(state.mission.summary ?? '') && state.mission.status === 'cancelled' ? '' : `${MISSION_STATUS_FR[state.mission.status] ?? state.mission.status} — `}
          <span className="text-slate-500">
            {state.mission.status === 'failed' ||
            state.mission.status === 'cancelled' ||
            state.mission.status === 'finished'
              ? (state.mission.summary?.trim() || state.mission.request).slice(0, 160)
              : state.mission.request.slice(0, 120)}
          </span>
          {state.codeTask && state.mission.taskId === state.codeTask.id ? (
            <span data-dev-mission-coder> · code écrit par {state.codeTask.model}</span>
          ) : null}
          {['running', 'task', 'waiting-answers'].includes(state.mission.status) ? (
            <Button type="button" size="sm" variant="subtle" className="ml-2 h-6 text-[11px]" data-dev-mission-cancel onClick={() => act((api) => api.cancelMission())}>
              Annuler la mission
            </Button>
          ) : null}
        </p>
      ) : null}
      <div className="developer-cursor-body no-drag relative min-h-0 flex-1 overflow-hidden">
        {state.confirmation ? (
          <DeveloperConfirmationDock
            confirmation={state.confirmation}
            onRespond={(id, ok) => act((api) => api.respondConfirmation(id, ok))}
          />
        ) : null}
        {settingsOpen && settings && status ? (
          <DeveloperTabSettingsSheet
            settings={settings}
            status={status}
            onSaved={onSaved}
            onClose={() => setSettingsOpen(false)}
          />
        ) : null}
        {nuee ? null : projets}
        <section
          className="developer-cursor-chat flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          aria-label="Discussion projet"
        >
          <DeveloperInlineMissionPrompts state={state} act={act} />
          {!project ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4 p-6">
              {state.developerBulletin ? (
                <p className="text-sm text-cyan-100/95" data-dev-bulletin>{state.developerBulletin}</p>
              ) : null}
              <p className="text-sm text-slate-300">
                Décris ce que tu veux construire : Jarvis choisit le gabarit (plateforme 2D, appli
                Windows .exe, web, CLI…) et enchaîne plan, code, tests et livraison.
              </p>
              {missionStarters}
            </div>
          ) : (
            <>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <ProjectChatPanel
                  project={project}
                  state={state}
                  act={act}
                  codeModel={codeModel}
                  installedModels={state.model.installedModels}
                  simple
                  previewable={projectPreviewable(project)}
                />
              </div>
              <VoiceBar voice={voice} voiceEnabled={settings?.voice.enabled ?? false} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
