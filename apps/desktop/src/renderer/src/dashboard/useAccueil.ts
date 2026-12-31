/** Ce que fait la grande fenêtre hors de la discussion : les mêmes règles dans les deux aspects (carte 18). */
import { useEffect, useMemo, useState } from 'react';
import { activePersona, looksLikeQuestionnaireIntent, personaGreeting, userFirstName, type Settings } from '@jarvis/core';
import { openSettingsOnTab } from '@/components/SettingsPanel';
import type { SettingsTabId } from '@/components/SettingsTabs';
import { FUNCTIONS, presenceOf, QUICK } from '@/dashboard/cartes';
import { formatModelTemperature } from '@/dashboard/format';
import { filterQuickActionsForQuestionnaire } from '@/dashboard/quickActions';
import { useMachineSnapshot } from '@/dashboard/useMachine';
import type { useChat } from '@/hooks/useChat';
import { needsCompletion, requestComposerDraft } from '@/lib/composerDraft';
import type { RuntimeStatus } from '../../../shared/ipc';

export type View = 'chat' | 'bandeau' | 'developer' | 'imager' | 'quotidien' | 'history' | 'settings' | 'audit' | 'setup-guide';

export function useAccueil({
  view,
  setView,
  settings,
  status,
  booting,
  bootError,
  chat,
  onOpenQuestionnaire,
}: {
  view: View;
  setView: (view: View) => void;
  settings: Settings | null;
  status: RuntimeStatus | null;
  booting: boolean;
  bootError: string | null;
  chat: { send: ReturnType<typeof useChat>['send'] };
  onOpenQuestionnaire?: () => void;
}) {
  const machine = useMachineSnapshot();
  const [profileInitial, setProfileInitial] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void window.jarvis.settings
      .personalizationGet()
      .then((profile) => {
        if (cancelled) return;
        const name = userFirstName(profile.user);
        setUserName(name);
        setProfileInitial(name ? name.slice(0, 1).toLocaleUpperCase('fr-FR') : null);
      })
      .catch(() => {
        if (!cancelled) setProfileInitial(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [googleReady, setGoogleReady] = useState(false);
  const [settingsTab, setSettingsTab] = useState<{ tab: SettingsTabId; at: number } | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    void window.jarvis.settings
      .googleStatus()
      .then((google) => {
        if (!cancelled) setGoogleReady(google.connected && !google.needsReconsent);
      })
      .catch(() => {
        if (!cancelled) setGoogleReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, settings]);

  useEffect(() => {
    if (view !== 'settings') setSettingsTab(undefined);
  }, [view]);

  const [preferredServices, setPreferredServices] = useState<string[] | null>(null);
  const [questionnaireCompletedAt, setQuestionnaireCompletedAt] = useState<number | null>(null);
  const [questionnairePrompt, setQuestionnairePrompt] = useState(false);

  const visibleQuick = useMemo(
    () =>
      filterQuickActionsForQuestionnaire(QUICK, {
        completedAt: questionnaireCompletedAt,
        preferredServices,
      }),
    [questionnaireCompletedAt, preferredServices],
  );

  const visibleFunctions = useMemo(() => {
    const base = FUNCTIONS.filter((card) => card.id !== 'video' || settings?.videoAnalysis !== false);
    if (!preferredServices?.length) return base;
    const rank = (cardId: string): number => {
      const map: Record<string, string> = {
        music: 'music',
        google: 'google',
        search: 'web',
        system: 'pc',
        memory: 'web',
      };
      const service = map[cardId];
      if (!service) return 50;
      const index = preferredServices.indexOf(service);
      return index === -1 ? 40 : index;
    };
    return [...base].sort((a, b) => rank(a.id) - rank(b.id));
  }, [preferredServices, settings?.videoAnalysis]);

  const navigate = (next: View): void => {
    setView(next);
  };

  // Holo desk : entrée cachée tant qu'il n'est pas activé. Il s'ouvre dans sa fenêtre.
  const [holoActif, setHoloActif] = useState(false);
  useEffect(() => {
    void window.jarvis.holo?.disponible().then((etat) => setHoloActif(etat.actif), () => setHoloActif(false));
  }, [view]);

  useEffect(() => {
    void window.jarvis.questionnaire.get().then((state) => {
      setPreferredServices(state.preferredServices);
      setQuestionnaireCompletedAt(state.completedAt);
      setQuestionnairePrompt(!state.completedAt && !state.dismissed);
    });
  }, [view]);

  // Même signature que `chat.send` : la photo et la vidéo jointes doivent passer avec la phrase.
  const sendText: typeof chat.send = (text, source = 'text', extra) => {
    if (looksLikeQuestionnaireIntent(text)) {
      onOpenQuestionnaire?.();
      return;
    }
    chat.send(text, source, extra);
  };

  const ask = (prompt: string): void => {
    navigate('chat');
    if (needsCompletion(prompt)) requestComposerDraft(prompt);
    else sendText(prompt, 'text');
  };

  const openSettingsTab = (tab: SettingsTabId): void => {
    openSettingsOnTab(tab);
    setSettingsTab({ tab, at: Date.now() });
    navigate('settings');
  };
  const openGoogleSettings = (): void => openSettingsTab('google');

  const runGoogle = (prompt: string | null): void => {
    if (!googleReady) openGoogleSettings();
    else if (prompt) ask(prompt);
  };

  const presence = presenceOf(status, booting, bootError);
  // Caractère de Jarvis : l'accueil prend sa voix (heure du PC, prénom connu).
  const persona = activePersona(settings);
  if (persona && presence.tone === 'online') {
    presence.hint = personaGreeting(persona, { now: new Date(), userName });
  }
  const temperature = settings ? formatModelTemperature(settings.temperature) : booting ? 'chargement' : 'indisponible';
  const temperatureRatio =
    typeof settings?.temperature === 'number' ? Math.max(0, Math.min(1, settings.temperature / 2)) : 0;

  return { machine, profileInitial, googleReady, settingsTab, visibleQuick, visibleFunctions, holoActif, questionnairePrompt, setQuestionnairePrompt, navigate, sendText, ask, openSettingsTab, runGoogle, presence, temperature, temperatureRatio };
}
