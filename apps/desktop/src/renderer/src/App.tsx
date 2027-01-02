import {
  Cable,
  Car,
  Code2,
  ImagePlus,
  ListTodo,
  History,
  Maximize2,
  Plus,
  ScrollText,
  Settings as SettingsIcon,
  X,
  Pin,
  PinOff,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { windowSpeechText, looksLikeQuestionnaireIntent, type Conversation, type QuestionnaireAnswers, type Settings } from '@jarvis/core';
import { AuditPanel } from '@/components/AuditPanel';
import { Dashboard } from '@/dashboard/Dashboard';
import { useWideLayout } from '@/dashboard/useWideLayout';
import type { View } from '@/dashboard/useAccueil';
import { NueeShell } from '@/nuee/NueeShell';
import { useAccordEnAppel } from '@/nuee/accordEnAppel';
import { usePhraseEnAppel } from '@/nuee/phraseEnAppel';
import { HistoryPanel } from '@/components/HistoryPanel';
import { HealthBanner } from '@/components/HealthBanner';
import { SettingsPanel, openSettingsAt, openSettingsOnTab } from '@/components/SettingsPanel';
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';
import { OnboardingSummary } from '@/components/onboarding/OnboardingSummary';
import { SETTINGS_SPECIAL_LINKS } from '@/components/settings/settingsDeepLinks';
import { UpdateBadge } from '@/components/UpdateBadge';
import { Button } from '@/components/ui/button';
import { apercuAppel } from '@/preview/appelSample';
import { useChat } from '@/hooks/useChat';
import { useSharedDiscussion } from '@/hooks/useSharedDiscussion';
import { useUpdate } from '@/hooks/useUpdate';
import { createReminderAnnouncer } from '@/lib/reminderAnnounce';
import { isDemoRuntime } from '@/lib/runtimeStatus';
import { cn } from '@/lib/utils';
import { SAMPLE_CONVERSATION, SAMPLE_PIECE } from '@/preview/sampleConversation';
import {
  SAMPLE_CHAT_MISSION_PROPOSAL,
  SAMPLE_CHAT_MISSION_QUESTIONS,
  SAMPLE_CHAT_MISSION_REPORT,
  SAMPLE_CHAT_MISSION_TRACK,
} from '@/preview/sampleChatMission';
import { playReminderChime, stopReminderChime } from '@/voice/reminderChime';
import { useVoice } from '@/voice/useVoice';
import { deliverVoiceTranscript } from '@/voice/voiceTranscriptRouter';
import { SetupGuideView } from '@/components/SetupGuideView';
import { UnifiedJarvisChat } from '@/components/UnifiedJarvisChat';
import { DeveloperSimpleView } from '@/components/developer/DeveloperSimpleView';
import { ImagerDirectPanel } from '@/components/ImagerDirectPanel';
import { PenseBetePanel } from '@/components/PenseBetePanel';
import { BandeauPanel } from '@/bandeau/BandeauPanel';
import { BrandMark, JarvisOrb } from '@/components/JarvisOrb';
import { MachineSetupFlow } from '@/components/MachineSetupFlow';
import { MachineSetupScreen, previewMachineDecision } from '@/components/MachineSetupScreen';
import type { RuntimeStatus, ToolInfo } from '../../shared/ipc';

const HEADER_HEIGHT = 52;
const VIEW_KICKER_HEIGHT = 46;
const MIN_COMPACT_HEIGHT = 400;
const MAX_COMPACT_HEIGHT = 700;

function sceneFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('scene');
}

function initialViewFromScene(): View {
  const scene = sceneFromLocation();
  if (scene === 'settings' || scene === 'settings-v2' || scene === 'settings-search') {
    return 'settings';
  }
  if (scene === 'developer') return 'developer';
  if (scene === 'quotidien') return 'quotidien';
  if (scene === 'bandeau') return 'bandeau';
  return 'chat';
}

function initialOnboardingPhase(): 'flow' | 'summary' | null {
  const scene = sceneFromLocation();
  if (scene === 'onboarding') return 'flow';
  if (scene === 'onboarding-summary') return 'summary';
  return null;
}

function initialOnboardingAnswers(): QuestionnaireAnswers {
  if (sceneFromLocation() === 'onboarding-summary') {
    return { talkMode: 'voice', character: 'complice', confirmBefore: 'risky' };
  }
  return {};
}

export default function App() {
  const [view, setView] = useState<View>(() => initialViewFromScene());
  const [settings, setSettings] = useState<Settings | null>(null);
  const [status, setStatus] = useState<RuntimeStatus | null>(null);
  const [tools, setTools] = useState<ToolInfo[]>([]);
  const [bootError, setBootError] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [showSetup, setShowSetup] = useState(false);
  const [pendingDevVoice, setPendingDevVoice] = useState<string | null>(null);
  const [onboardingPhase, setOnboardingPhase] = useState<'flow' | 'summary' | null>(() =>
    initialOnboardingPhase(),
  );
  const [onboardingAnswers, setOnboardingAnswers] = useState<QuestionnaireAnswers>(() =>
    initialOnboardingAnswers(),
  );
  const mainPaneRef = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);

  const voiceRef = useRef<ReturnType<typeof useVoice> | null>(null);
  const handleAssistantFinal = useCallback(
    (text: string, news = '') => voiceRef.current?.noteAssistantReply([windowSpeechText(text), news].filter(Boolean).join('\n')),
    [],
  );
  // 5.0.62 : la phrase de suivi était pour quelqu'un d'autre → fin de la discussion vocale.
  const handleNotAddressed = useCallback(() => voiceRef.current?.endConversation(), []);
  const handleSay = useCallback((text: string) => voiceRef.current?.sayWhileWorking(text), []);
  const chat = useChat({ onAssistantFinal: handleAssistantFinal, onNotAddressed: handleNotAddressed, onSay: handleSay });
  const sharedDiscussion = useSharedDiscussion(chat, sceneFromLocation() === null);
  const loadSpeakerConversation = useRef(chat.load);
  loadSpeakerConversation.current = chat.load;
  // Bases du quotidien : un rappel, un minuteur ou un réveil sonne (ligne, sonnerie, phrase dite).
  const chatNotice = useRef(chat.notice);
  chatNotice.current = chat.notice;
  // Lot 5b : « Retenu : … · Oublie ça ».
  const { retained } = chat;
  useEffect(() => window.jarvis.memory.onRetained(retained), [retained]);
  useEffect(() => {
    const announcer = createReminderAnnouncer({
      chime: playReminderChime,
      stopChime: stopReminderChime,
      speak: (text) => voiceRef.current?.speak(text),
      stopSpeaking: () => voiceRef.current?.stopSpeaking(),
      speakingText: () => voiceRef.current?.speakingText ?? null,
      notice: (announcement) =>
        chatNotice.current({
          reminderId: announcement.id,
          title: announcement.title,
          text: announcement.text,
          missed: announcement.missed,
          ...(announcement.news ? { news: announcement.asks ? ('question' as const) : ('dite' as const) } : {}),
        }),
    });
    return window.jarvis.pensebete.onAnnounce((announcement) => announcer.handle(announcement));
  }, []);
  useEffect(() => {
    return window.jarvis.speaker.onShow((event) => {
      void window.jarvis.history.get(event.conversationId).then((conversation) => {
        if (!conversation) return;
        loadSpeakerConversation.current(conversation);
        setView('chat');
      });
    });
  }, []);
  const update = useUpdate();
  // Marque explicitement l'origine vocale : le modèle en est averti côté
  // prompt système (voir `withVoiceOriginNotice`), jamais dans le texte
  // affiché ou enregistré, qui reste la transcription telle quelle.
  const enAppelRef = useRef<Pick<ReturnType<typeof usePhraseEnAppel>, 'prendre' | 'stop'> | null>(null);
  const onVoiceTranscript = useCallback(
    (text: string, meta?: { followUp?: boolean }) => {
      if (looksLikeQuestionnaireIntent(text)) {
        setOnboardingPhase('flow');
        voiceRef.current?.noteAssistantReply('');
        return;
      }
      // Pendant un appel, une phrase dite pendant qu'il travaille : arrêtée, gardée ou laissée (`phraseEnAppel.ts`).
      if (enAppelRef.current?.prendre(text)) return;
      deliverVoiceTranscript(text, (t) => chat.send(t, 'voice', { followUp: meta?.followUp === true }));
    },
    [chat.send],
  );
  const voice = useVoice({
    settings,
    voiceKeyConfigured: status?.voiceKeyConfigured ?? false,
    onTranscript: onVoiceTranscript,
    onStop: () => enAppelRef.current?.stop(),
  });
  const accordCode = useAccordEnAppel(voice, chat.confirmation);
  const enAppel = usePhraseEnAppel({
    accordCode,
    enAppel: voice.appel !== null,
    chat,
    envoyer: (dit) => deliverVoiceTranscript(dit, (t) => chat.send(t, 'voice')),
    arrete: () => voice.noteAssistantReply(''),
  });
  enAppelRef.current = enAppel;
  // L'aspect change pendant un appel : sans la Nuée, plus de bouton « Raccrocher ». L'appel finit, le micro avec lui.
  const nueeAllumee = settings?.aspect === 'nuee';
  useEffect(() => {
    if (!nueeAllumee && voice.appel) voice.raccrocher({ reponseEnRoute: chat.busy });
  }, [nueeAllumee]);
  useEffect(() => {
    if (!chat.busy) voice.tourFini();
  }, [chat.busy]);
  const nuee = apercuAppel(sceneFromLocation(), voice, chat);
  voiceRef.current = voice;
  // Lot 6 : pendant une dictée ou une lecture à voix haute, une nouvelle attend.
  const voiceBusy = voice.state === 'listening' || voice.state === 'speaking';
  useEffect(() => window.jarvis.initiative.voice(voiceBusy), [voiceBusy]);
  const wide = useWideLayout();

  useEffect(() => {
    if (window.jarvisNativeCaption === true) {
      document.documentElement.dataset.nativeWinCaption = 'yes';
    }
  }, []);

  // Réglages changés depuis le téléphone : la fenêtre les reprend sans redémarrer.
  useEffect(
    () =>
      window.jarvis.settings.onChanged((payload) => {
        setSettings(payload.settings);
        setStatus(payload.status);
      }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      window.jarvis.settings.get(),
      window.jarvis.tools.list(),
      window.jarvis.machine.status(),
    ])
      .then(([payload, listed, machine]) => {
        if (cancelled) return;
        setSettings(payload.settings);
        setStatus(payload.status);
        setTools(listed);
        if (machine.setupRequired) setShowSetup(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setBootError(
          error instanceof Error ? error.message : "Impossible de charger l'interface Jarvis.",
        );
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    void window.jarvis.questionnaire.get().then((state) => {
      if (sceneFromLocation()) return;
      if (!state.completedAt && !state.dismissed) setOnboardingPhase('flow');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const scene = sceneFromLocation();
    if (scene === 'onboarding') {
      setOnboardingPhase('flow');
      return;
    }
    if (scene === 'onboarding-summary') {
      setOnboardingAnswers({ talkMode: 'voice', character: 'complice', confirmBefore: 'risky' });
      setOnboardingPhase('summary');
      return;
    }
    if (scene === 'settings-v2' || scene === 'settings-search') {
      setView('settings');
      return;
    }
    if (scene === 'health' || scene === 'backup' || scene === 'know') {
      openSettingsAt(
        scene === 'health'
          ? SETTINGS_SPECIAL_LINKS.health
          : scene === 'backup'
            ? SETTINGS_SPECIAL_LINKS.backup
            : SETTINGS_SPECIAL_LINKS.know,
      );
      setView('settings');
      return;
    }
    if (scene === 'modeles') {
      openSettingsAt({ category: 'brain', subcategory: 'modeles' });
      setView('settings');
      return;
    }
    if (scene === 'dashboard-v2') {
      setView('chat');
      return;
    }
    if (seeded.current) return;
    if (scene === 'chat') {
      seeded.current = true;
      chat.load(SAMPLE_CONVERSATION);
    } else if (scene === 'piece' || (scene?.startsWith('appel-') && scene !== 'appel-attend')) {
      seeded.current = true;
      chat.load(SAMPLE_PIECE);
    } else if (scene === 'chat-mission-questions') {
      seeded.current = true;
      chat.load(SAMPLE_CHAT_MISSION_QUESTIONS);
    } else if (scene === 'chat-mission-proposal') {
      seeded.current = true;
      chat.load(SAMPLE_CHAT_MISSION_PROPOSAL);
    } else if (scene === 'chat-mission-track') {
      seeded.current = true;
      chat.load(SAMPLE_CHAT_MISSION_TRACK);
    } else if (scene === 'chat-mission-report') {
      seeded.current = true;
      chat.load(SAMPLE_CHAT_MISSION_REPORT);
    } else if (scene === 'settings') {
      seeded.current = true;
      setView('settings');
    } else if (scene === 'google') {
      seeded.current = true;
      openSettingsOnTab('google');
      setView('settings');
    } else if (scene === 'developer') {
      seeded.current = true;
      setView('developer');
    } else if (scene === 'google-confirm' && !booting) {
      seeded.current = true;
      chat.send('Envoie à Marie un mail pour confirmer la réunion de jeudi à 10 h.');
    }
  }, [chat.load, chat.send, booting]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (view !== 'chat') setView('chat');
      else void window.jarvis.window.hide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  useLayoutEffect(() => {
    if (wide || window.innerWidth >= 1100 || window.jarvisNativeCaption === true) return;
    const pane = mainPaneRef.current;
    if (!pane) return;
    const sync = (): void => {
      const kicker = view !== 'chat' ? VIEW_KICKER_HEIGHT : 0;
      const paneH = pane.getBoundingClientRect().height;
      const contentH = paneH > 64 ? paneH : 360;
      const total = Math.min(
        Math.max(HEADER_HEIGHT + kicker + contentH, MIN_COMPACT_HEIGHT),
        MAX_COMPACT_HEIGHT,
      );
      void window.jarvis.window.resize(Math.ceil(total));
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [view, chat.items.length, booting, bootError, wide]);

  const startNew = (): void => {
    sharedDiscussion.startNew();
    setView('chat');
  };

  const toggleStayVisible = (): void => {
    if (!settings) return;
    void window.jarvis.settings
      .set({ stayVisibleOnBlur: !settings.stayVisibleOnBlur })
      .then((payload) => {
        setSettings(payload.settings);
        setStatus(payload.status);
      });
  };

  const openConversation = (conversation: Conversation): void => {
    chat.load(conversation);
    setView('chat');
  };

  const openDeveloper = useCallback((initialMessage?: string) => {
    if (initialMessage?.trim()) setPendingDevVoice(initialMessage.trim());
    setView('developer');
  }, []);

  const viewLabel =
    view === 'history'
      ? 'Historique'
      : view === 'settings'
        ? 'Réglages'
        : view === 'setup-guide'
          ? 'Comment tout brancher'
          : view === 'audit'
            ? 'Journal'
            : view === 'developer'
              ? 'Développeur'
              : view === 'imager'
                ? 'Imager direct'
                : view === 'quotidien'
                  ? 'Listes, rappels, notes'
                  : view === 'bandeau'
                    ? 'Aperçu d’un bandeau'
                : 'Assistant';

  const fallback = status ? isDemoRuntime(status) : false;
  const previewKind =
    sceneFromLocation() === 'profil-modeste'
      ? 'modest'
      : sceneFromLocation() === 'profil-complet'
        ? 'full'
        : null;

  const finishSetup = (payload: { settings: Settings; status: RuntimeStatus }): void => {
    setSettings(payload.settings);
    setStatus(payload.status);
    setShowSetup(false);
    void window.jarvis.tools.list().then(setTools);
  };

  if (previewKind || showSetup) {
    const decision = previewKind ? previewMachineDecision(previewKind) : null;
    return (
      <div
        className="jarvis-shell flex h-screen flex-col overflow-hidden rounded-[22px] border border-white/[0.09] shadow-2xl"
        data-ui-ready="yes"
        data-machine-profile={decision?.profile ?? 'live'}
      >
        <div className="ambient ambient-a" />
        <div className="ambient ambient-b" />
        {decision ? (
          <MachineSetupScreen
            measuring={false}
            detected={decision.detected}
            chosen={decision.chosen}
            model={decision.chatModel}
            percent={previewKind === 'modest' ? 42 : 18}
            downloadLabel="Téléchargement du modèle de discussion. Tu peux l’annuler."
            cancellable
            continueEnabled
            note=""
          />
        ) : (
          <MachineSetupFlow onDone={finishSetup} />
        )}
      </div>
    );
  }

  // Le questionnaire, posé par-dessus la petite fenêtre et la Nuée.
  const questionnaire = onboardingPhase ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[min(90vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#070b14] shadow-2xl">
        {onboardingPhase === 'flow' ? (
          <OnboardingFlow
            initialAnswers={onboardingAnswers}
            onDismiss={() => {
              void window.jarvis.questionnaire.set({ dismissed: true });
              setOnboardingPhase(null);
            }}
            onDone={(answers) => {
              setOnboardingAnswers(answers);
              setOnboardingPhase('summary');
            }}
          />
        ) : settings ? (
          <OnboardingSummary
            answers={onboardingAnswers}
            settings={settings}
            onBack={() => setOnboardingPhase('flow')}
            onCancel={() => setOnboardingPhase(null)}
            onConfirm={() => {
              void window.jarvis.questionnaire
                .set({ answers: onboardingAnswers, dismissed: false })
                .then(() => window.jarvis.questionnaire.apply())
                .then((result) => {
                  setSettings(result.settings);
                  setStatus(result.status);
                  if (result.state.windowPreference === 'dashboard') {
                    void window.jarvis.window.setChrome('dashboard');
                  }
                  setOnboardingPhase(null);
                });
            }}
          />
        ) : null}
      </div>
    </div>
  ) : null;

  // Carte 18 : le réglage « Aspect ». Absent ou « avant » : les fenêtres d'avant, à l'identique.
  if (settings?.aspect === 'nuee') {
    const enregistrer = (payload: { settings: Settings; status: RuntimeStatus }): void => {
      setSettings(payload.settings);
      setStatus(payload.status);
    };
    return (
      <NueeShell
        grand={wide}
        view={view}
        setView={setView}
        settings={settings}
        status={status}
        booting={booting}
        bootError={bootError}
        chat={nuee.chat}
        voice={nuee.voice}
        enAttente={enAppel.apres}
        noteAppel={enAppel.note}
        update={update.state}
        onInstallUpdate={update.install}
        onSaved={enregistrer}
        onOpenConversation={openConversation}
        onNew={startNew}
        onAnalyzeMachine={() => setShowSetup(true)}
        onOpenDeveloper={openDeveloper}
        onOpenQuestionnaire={() => setOnboardingPhase('flow')}
        onToggleStayVisible={toggleStayVisible}
        onAssistantReply={handleAssistantFinal}
        pendingDevVoice={pendingDevVoice}
        onPendingDevVoiceConsumed={() => setPendingDevVoice(null)}
      >
        {questionnaire}
      </NueeShell>
    );
  }

  if (wide) {
    return (
      <Dashboard
        view={view}
        setView={setView}
        settings={settings}
        status={status}
        tools={tools}
        booting={booting}
        bootError={bootError}
        chat={chat}
        voice={voice}
        onSaved={(payload) => {
          setSettings(payload.settings);
          setStatus(payload.status);
        }}
        onOpenConversation={openConversation}
        onNew={startNew}
        onAnalyzeMachine={() => setShowSetup(true)}
        onOpenDeveloper={openDeveloper}
        onOpenQuestionnaire={() => setOnboardingPhase('flow')}
        pendingDevVoice={pendingDevVoice}
        onPendingDevVoiceConsumed={() => setPendingDevVoice(null)}
      />
    );
  }

  return (
    <div
      className="jarvis-shell flex h-screen flex-col overflow-hidden rounded-[22px] border border-white/[0.09] shadow-2xl"
      data-ui-ready={booting ? 'no' : 'yes'}
      data-ui-view={view}
      data-ui-layout="compact"
    >
      <div className="ambient ambient-a" />
      <div className="ambient ambient-b" />
      <header className="drag-region relative z-10 flex h-[52px] shrink-0 items-center gap-3 border-b border-white/[0.07] px-4">
        <BrandMark listening={voice.state === 'listening'} level={voice.level} />
        {/* Le nom et la pastille ne rétrécissent jamais : c'est le libellé du modèle qui se tronque. */}
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[12px] font-bold tracking-[0.24em] text-white">JARVIS</span>
          {status ? (
            <span className={cn('status-pill', fallback && 'offline')}>
              <i />
              {fallback ? 'démonstration' : 'en ligne'}
            </span>
          ) : (
            <span className="status-pill">
              <i />
              chargement
            </span>
          )}
        </div>
        <div className="ml-1 hidden min-w-0 items-center gap-1.5 text-[10px] tracking-wide text-slate-500 sm:flex">
          <span className="truncate" title={status ? `Détail : ${status.model}` : undefined}>
            {status ? status.providerLabel : 'Initialisation…'}
          </span>
        </div>
        <UpdateBadge state={update.state} onInstall={update.install} />
        <div className="ml-auto flex items-center gap-1">
          <IconButton label="Nouvelle conversation" active={false} onClick={startNew}>
            <Plus className="size-4" />
          </IconButton>
          <IconButton
            label="Développeur"
            active={view === 'developer'}
            onClick={() => setView(view === 'developer' ? 'chat' : 'developer')}
          >
            <Code2 className="size-4" />
          </IconButton>
          <IconButton
            label="Listes, rappels, notes"
            active={view === 'quotidien'}
            onClick={() => setView(view === 'quotidien' ? 'chat' : 'quotidien')}
          >
            <ListTodo className="size-4" />
          </IconButton>
          <IconButton label="Aperçu bandeau" active={view === 'bandeau'} onClick={() => setView(view === 'bandeau' ? 'chat' : 'bandeau')}>
            <Car className="size-4" />
          </IconButton>
          {settings?.images?.enabled ? (
            <IconButton label="Imager direct" active={view === 'imager'} onClick={() => setView(view === 'imager' ? 'chat' : 'imager')}>
              <ImagePlus className="size-4" />
            </IconButton>
          ) : null}
          <IconButton
            label="Historique"
            active={view === 'history'}
            onClick={() => setView(view === 'history' ? 'chat' : 'history')}
          >
            <History className="size-4" />
          </IconButton>
          <IconButton
            label="Journal d'audit"
            active={view === 'audit'}
            onClick={() => setView(view === 'audit' ? 'chat' : 'audit')}
          >
            <ScrollText className="size-4" />
          </IconButton>
          <IconButton
            label="Réglages"
            active={view === 'settings'}
            onClick={() => setView(view === 'settings' ? 'chat' : 'settings')}
          >
            <SettingsIcon className="size-4" />
          </IconButton>
          <IconButton
            label="Comment tout brancher"
            active={view === 'setup-guide'}
            onClick={() => setView(view === 'setup-guide' ? 'chat' : 'setup-guide')}
          >
            <Cable className="size-4" />
          </IconButton>
          <IconButton
            label={
              settings?.stayVisibleOnBlur
                ? 'Rester ouverte (activé)'
                : 'Rester ouverte (désactivé — se masque au clic ailleurs)'
            }
            active={settings?.stayVisibleOnBlur === true}
            onClick={toggleStayVisible}
          >
            {settings?.stayVisibleOnBlur ? <Pin className="size-4" /> : <PinOff className="size-4" />}
          </IconButton>
          <IconButton
            label="Ouvrir le tableau de bord"
            active={false}
            onClick={() => void window.jarvis.window.setChrome('dashboard')}
          >
            <Maximize2 className="size-4" />
          </IconButton>
          <IconButton label="Fermer" active={false} onClick={() => void window.jarvis.window.hide()}>
            <X className="size-4" />
          </IconButton>
        </div>
      </header>

      {view !== 'chat' ? (
        <div className="relative z-10 border-b border-white/[0.06] px-5 py-3">
          <span className="section-kicker">{viewLabel}</span>
        </div>
      ) : null}

      <div ref={mainPaneRef} className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
        {view === 'chat' ? (
          booting && chat.items.length === 0 && !bootError ? (
            <BootStage label="Démarrage de Jarvis…" />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <HealthBanner
                onOpen={() => {
                  openSettingsAt(SETTINGS_SPECIAL_LINKS.health);
                  setView('settings');
                }}
              />
              <UnifiedJarvisChat
                settings={settings}
                voice={voice}
                compact
                booting={booting}
                bootError={bootError}
                onSaved={(payload) => {
                  setSettings(payload.settings);
                  setStatus(payload.status);
                }}
                chat={chat}
                onOpenDeveloper={openDeveloper}
                onOpenVoiceSettings={() => {
                  openSettingsOnTab('voice');
                  setView('settings');
                }}
                onOpenPersonaSettings={() => {
                  openSettingsAt(SETTINGS_SPECIAL_LINKS.persona);
                  setView('settings');
                }}
              />
            </div>
          )
        ) : view === 'imager' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <ImagerDirectPanel compact />
          </div>
        ) : view === 'bandeau' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <BandeauPanel />
          </div>
        ) : view === 'quotidien' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <PenseBetePanel compact />
          </div>
        ) : view === 'developer' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {booting ? (
              <BootStage label="Chargement du développeur…" />
            ) : (
              <DeveloperSimpleView
                embedded
                compactChrome
                settings={settings}
                status={status}
                voice={voice}
                onAssistantReply={handleAssistantFinal}
                onSaved={(payload) => {
                  setSettings(payload.settings);
                  setStatus(payload.status);
                }}
                pendingVoice={pendingDevVoice}
                onPendingVoiceConsumed={() => setPendingDevVoice(null)}
              />
            )}
          </div>
        ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {view === 'history' ? <HistoryPanel onOpen={openConversation} /> : null}
          {view === 'audit' ? <AuditPanel /> : null}
          {view === 'settings' ? (
            booting ? (
              <BootStage label="Chargement des réglages…" />
            ) : bootError ? (
              <div className="error-card m-5">
                Impossible de charger les réglages : {bootError}
              </div>
            ) : settings && status ? (
              <SettingsPanel
                settings={settings}
                status={status}
                onAnalyzeMachine={() => setShowSetup(true)}
                onRestartOnboarding={() => setOnboardingPhase('flow')}
                onSaved={(payload) => {
                  setSettings(payload.settings);
                  setStatus(payload.status);
                }}
              />
            ) : (
              <div className="error-card m-5">Réglages indisponibles pour le moment.</div>
            )
          ) : null}
          {view === 'setup-guide' ? <SetupGuideView onClose={() => setView('chat')} /> : null}
        </div>
        )}
      </div>

      {questionnaire}
    </div>
  );
}

function BootStage({ label }: { label: string }) {
  return (
    <div className="boot-stage">
      <JarvisOrb />
      <p className="relative z-10 text-[13px] text-slate-400">{label}</p>
    </div>
  );
}

function IconButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn('top-action', active && 'top-action-active')}
    >
      {children}
    </Button>
  );
}
