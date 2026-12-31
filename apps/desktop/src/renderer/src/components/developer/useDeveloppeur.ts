import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chosenCodeModel, type Settings } from '@jarvis/core';
import { useDeveloper } from '@/hooks/useDeveloper';
import { setVoiceTranscriptTarget } from '@/voice/voiceTranscriptRouter';
import type { RuntimeStatus } from '../../../../shared/ipc';
import { messagesSince } from './project/ProjectChatPanel';

type Enregistre = (payload: { settings: Settings; status: RuntimeStatus }) => void;

/**
 * Ce que fait le côté développement quel que soit son aspect (carte 18c) : l'ouvrir, suivre le projet choisi, envoyer la
 * voix à sa discussion, lire ses réponses. `accueil` : aucun projet n'est choisi à la place de l'utilisateur.
 */
export function useDeveloppeur({
  settings,
  status,
  onAssistantReply,
  onSaved,
  pendingVoice,
  onPendingVoiceConsumed,
  accueil = false,
  onVoixSansProjet,
}: {
  settings: Settings | null;
  status: RuntimeStatus | null;
  onAssistantReply: (text: string) => void;
  onSaved: Enregistre;
  pendingVoice: string | null;
  onPendingVoiceConsumed?: () => void;
  accueil?: boolean;
  /** Une phrase dite à l'accueil : elle va dans le champ, rien ne part tout seul. */
  onVoixSansProjet?: (text: string) => void;
}) {
  const { state, error, act } = useDeveloper(settings?.developer.enabled);
  const devBootedRef = useRef(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const projects = useMemo(() => state?.projects ?? [], [state?.projects]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const suivi = useRef<string | null>(null);
  const activeId = useMemo(() => {
    if (selectedId && projects.some((p) => p.id === selectedId)) return selectedId;
    if (accueil) return null;
    return projects.find((p) => p.kind !== 'jarvis' && p.ok)?.id ?? projects.find((p) => p.kind !== 'jarvis')?.id ?? projects[0]?.id ?? null;
  }, [projects, selectedId, accueil]);
  const project = projects.find((p) => p.id === activeId) ?? null;
  const codeModel = settings ? chosenCodeModel(settings.developer) : '';

  const saveDeveloper = useCallback(
    (developer: Settings['developer']): void => {
      void window.jarvis.settings.set({ developer }).then(onSaved);
    },
    [onSaved],
  );
  const chooseChatModel = useCallback(
    async (modelId: string) => {
      if (!settings || settings.developer.chatModel === modelId) return;
      onSaved(await window.jarvis.settings.set({ developer: { ...settings.developer, chatModel: modelId } }));
    },
    [onSaved, settings],
  );

  useEffect(() => {
    if (!settings || devBootedRef.current) return;
    devBootedRef.current = true;
    let cancelled = false;
    void (async () => {
      if (!settings.developer.enabled) {
        const payload = await window.jarvis.settings.set({ developer: { ...settings.developer, enabled: true } });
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
    const id = state?.focusProjectId ?? null;
    if (!id) suivi.current = null;
    // La Nuée laisse choisir un autre projet, ou aucun : une même consigne ne ramène pas au premier à chaque état reçu.
    if (!id || (accueil && suivi.current === id) || !projects.some((p) => p.id === id)) return;
    suivi.current = id;
    setSelectedId(id);
  }, [state?.focusProjectId, projects]);

  useEffect(() => {
    const notice = state?.notice?.trim() ?? '';
    if (!notice || !settings || !status) return;
    // Copie déjà choisie mais refusée : la phrase dit quoi faire, les réglages n'y changeraient rien (tâche 03f).
    if (notice.startsWith('Ta copie de travail est choisie')) return;
    if (/réglages|mode développeur|onglet développeur/i.test(notice)) setSettingsOpen(true);
  }, [state?.notice, settings, status]);

  useEffect(() => {
    const mission = state?.mission;
    if (!mission || mission.kind !== 'new-project') return;
    if (mission.status === 'finished' || mission.status === 'task') act((api) => api.listProjects());
  }, [state?.mission?.id, state?.mission?.status, state?.mission?.kind, act]);

  useEffect(() => {
    const text = pendingVoice?.trim() ?? '';
    if (!text || !activeId || state?.busy) return;
    const canSend = project && (project.ok || project.kind === 'jarvis');
    if (!canSend) return;
    act((api) => api.sendProjectChat(activeId, text));
    onPendingVoiceConsumed?.();
  }, [pendingVoice, activeId, state?.busy, project?.ok, project?.kind]);

  const projectChat = activeId && state?.projectChat?.projectId === activeId ? state.projectChat : null;
  const spokenUpToRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    spokenUpToRef.current = projectChat?.messages.at(-1)?.id;
  }, [activeId, projectChat?.projectId]);

  const sansProjet = useRef(onVoixSansProjet);
  sansProjet.current = onVoixSansProjet;
  useEffect(() => {
    const canSend = project && (project.ok || project.kind === 'jarvis');
    if (!activeId || !canSend) {
      setVoiceTranscriptTarget(accueil && !activeId && sansProjet.current ? (text) => sansProjet.current?.(text.trim()) : null);
      return () => setVoiceTranscriptTarget(null);
    }
    setVoiceTranscriptTarget((text) => {
      const trimmed = text.trim();
      if (trimmed.length < 2 || state?.busy) return;
      act((api) => api.sendProjectChat(activeId, trimmed));
    });
    return () => setVoiceTranscriptTarget(null);
  }, [activeId, project?.id, project?.ok, project?.kind, state?.busy, accueil]);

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

  return { state, error, act, projects, project, activeId, setSelectedId, projectChat, codeModel, settingsOpen, setSettingsOpen, saveDeveloper, chooseChatModel };
}
