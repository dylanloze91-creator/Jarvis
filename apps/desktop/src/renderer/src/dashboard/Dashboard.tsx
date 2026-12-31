import {
  Brain,
  Cable,
  Camera,
  Clapperboard,
  Globe2,
  History,
  Home,
  Mail,
  Monitor,
  Music,
  Settings as SettingsIcon,
  Shrink,
  StickyNote,
  UserRound,
  Workflow,
  AppWindow,
  Car,
  Code2,
  ImagePlus,
  ListTodo,
  type LucideIcon,
  Hand,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { activePersona, formatSeconds, looksLikeQuestionnaireIntent, personaGreeting, userFirstName, type Conversation, type Settings } from '@jarvis/core';
import { AuditPanel } from '@/components/AuditPanel';
import { HistoryPanel } from '@/components/HistoryPanel';
import { UnifiedJarvisChat } from '@/components/UnifiedJarvisChat';
import { DeveloperSimpleView } from '@/components/developer/DeveloperSimpleView';
import { ImagerDirectPanel } from '@/components/ImagerDirectPanel';
import { PenseBetePanel } from '@/components/PenseBetePanel';
import { BandeauPanel } from '@/bandeau/BandeauPanel';
import { SetupGuideView } from '@/components/SetupGuideView';
import { HealthBanner } from '@/components/HealthBanner';
import { SettingsPanel, openSettingsAt, openSettingsOnTab } from '@/components/SettingsPanel';
import { SETTINGS_SPECIAL_LINKS } from '@/components/settings/settingsDeepLinks';
import type { SettingsTabId } from '@/components/SettingsTabs';
import { filterQuickActionsForQuestionnaire } from '@/dashboard/quickActions';
import { formatBytes, formatModelTemperature, formatPercent } from '@/dashboard/format';
import { useMachineSnapshot } from '@/dashboard/useMachine';
import { isDemoRuntime } from '@/lib/runtimeStatus';
import { needsCompletion, requestComposerDraft } from '@/lib/composerDraft';
import { cn } from '@/lib/utils';
import type { UseVoiceResult } from '@/voice/useVoice';
import type { RuntimeStatus, ToolInfo } from '../../../shared/ipc';
import type { ChatItem, PendingConfirmation, useChat } from '@/hooks/useChat';
import { JarvisOrb } from '@/components/JarvisOrb';
import './dashboard.css';

type View = 'chat' | 'bandeau' | 'developer' | 'imager' | 'quotidien' | 'history' | 'settings' | 'audit' | 'setup-guide';

interface FunctionCard {
  id: string;
  label: string;
  hint: string;
  prompt: string | null;
  icon: LucideIcon;
  soon: boolean;
  /** Demande un compte Google : sans connexion, ouvre Réglages → Google. */
  google?: boolean;
}

const FUNCTIONS: FunctionCard[] = [
  {
    id: 'search',
    label: 'Recherche web',
    hint: 'Actualités et sources',
    prompt: 'Cherche les dernières infos importantes',
    icon: Globe2,
    soon: false,
  },
  {
    id: 'system',
    label: 'Système',
    hint: 'État de la machine',
    prompt: 'Que se passe-t-il sur mon PC ?',
    icon: Monitor,
    soon: false,
  },
  {
    id: 'memory',
    label: 'Mémoire',
    hint: 'Ce que Jarvis a retenu',
    prompt: 'Rappelle-moi ce que tu sais de mes projets',
    icon: Brain,
    soon: false,
  },
  {
    id: 'music',
    label: 'Musique',
    hint: 'Lecture Spotify',
    prompt: 'Que joue Spotify en ce moment ?',
    icon: Music,
    soon: false,
  },
  {
    id: 'video',
    label: 'Analyse vidéo',
    hint: 'Résumé et mémoire',
    prompt: 'Analyse cette vidéo YouTube : ',
    icon: Clapperboard,
    soon: false,
  },
  {
    id: 'google',
    label: 'Google',
    hint: 'Agenda, Gmail, Drive',
    prompt: "Qu'est-ce que j'ai à l'agenda aujourd'hui ?",
    icon: Mail,
    soon: false,
    google: true,
  },
  {
    id: 'auto',
    label: 'Automatisation',
    hint: 'Scénarios',
    prompt: null,
    icon: Workflow,
    soon: true,
  },
];

interface QuickAction {
  id: string;
  label: string;
  prompt: string | null;
  icon: LucideIcon;
  soon: boolean;
  google?: boolean;
}

const QUICK: QuickAction[] = [
  { id: 'chrome', label: 'Ouvrir Chrome', prompt: 'Ouvre Google Chrome.', icon: AppWindow, soon: false },
  { id: 'note', label: 'Nouvelle note', prompt: 'Ouvre le Bloc-notes.', icon: StickyNote, soon: false },
  { id: 'mail', label: 'Lire mes emails', prompt: 'Lis mes derniers emails non lus.', icon: Mail, soon: false, google: true },
  { id: 'shot', label: 'Capture d’écran', prompt: 'Prends une capture de l’écran.', icon: Camera, soon: false },
];

export interface DashboardProps {
  view: View;
  setView: (view: View) => void;
  settings: Settings | null;
  status: RuntimeStatus | null;
  tools: ToolInfo[];
  booting: boolean;
  bootError: string | null;
  chat: {
    items: ChatItem[];
    busy: boolean;
    confirmation: PendingConfirmation | null;
    send: ReturnType<typeof useChat>['send'];
    cancel: () => void;
    respond: (requestId: string, approved: boolean) => void;
  };
  voice: UseVoiceResult;
  onSaved: (payload: { settings: Settings; status: RuntimeStatus }) => void;
  onOpenConversation: (conversation: Conversation) => void;
  onNew: () => void;
  onAnalyzeMachine?: () => void;
  onOpenDeveloper: (initialMessage?: string) => void;
  onOpenQuestionnaire?: () => void;
  pendingDevVoice: string | null;
  onPendingDevVoiceConsumed: () => void;
}

export function Dashboard({
  view,
  setView,
  settings,
  status,
  tools,
  booting,
  bootError,
  chat,
  voice,
  onSaved,
  onOpenConversation,
  onNew,
  onAnalyzeMachine,
  onOpenDeveloper,
  onOpenQuestionnaire,
  pendingDevVoice,
  onPendingDevVoiceConsumed,
}: DashboardProps) {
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

  return (
    <div
      className="dashboard"
      data-ui-ready={booting ? 'no' : 'yes'}
      data-ui-view={view}
      data-ui-layout="dashboard"
    >
      <aside className="dash-side">
        <div className="side-logo" aria-hidden>
          J
        </div>
        <nav className="side-nav" aria-label="Navigation">
          <SideButton label="Accueil" icon={Home} active={view === 'chat'} onClick={() => navigate('chat')} />
          <SideButton
            label="Listes, rappels, notes"
            icon={ListTodo}
            active={view === 'quotidien'}
            onClick={() => navigate(view === 'quotidien' ? 'chat' : 'quotidien')}
          />
          <SideButton label="Historique" icon={History} active={view === 'history'} onClick={() => navigate(view === 'history' ? 'chat' : 'history')} />
          {settings?.developer.enabled ? (
            <SideButton
              label="Code et projets"
              icon={Code2}
              active={view === 'developer'}
              onClick={() => navigate(view === 'developer' ? 'chat' : 'developer')}
            />
          ) : null}
          {settings?.images?.enabled ? (
            <SideButton
              label="Imager direct"
              icon={ImagePlus}
              active={view === 'imager'}
              onClick={() => navigate(view === 'imager' ? 'chat' : 'imager')}
            />
          ) : null}
          <SideButton label="Aperçu bandeau" icon={Car} active={view === 'bandeau'} onClick={() => navigate(view === 'bandeau' ? 'chat' : 'bandeau')} />
          {holoActif ? <SideButton label="Holo desk" icon={Hand} active={false} onClick={() => void window.jarvis.holo?.ouvrir(null)} /> : null}
          <SideButton label="Réglages" icon={SettingsIcon} active={view === 'settings'} onClick={() => navigate(view === 'settings' ? 'chat' : 'settings')} />
          <SideButton
            label="Comment tout brancher"
            icon={Cable}
            active={view === 'setup-guide'}
            onClick={() => navigate(view === 'setup-guide' ? 'chat' : 'setup-guide')}
          />
          <SideButton label="Automatisation" icon={Workflow} soon />
        </nav>
        <div className="side-spacer" />
        <div className="side-profile" title={profileInitial ? 'Profil local' : 'Profil'} aria-label={profileInitial ? 'Profil local' : 'Profil'}>
          {profileInitial ?? <UserRound className="size-4" />}
        </div>
      </aside>

      <main className={cn('dash-main', view === 'chat' && (chat.items.length > 0 || chat.confirmation) && 'is-talking')}>
        <header className="dash-top drag-region">
            <div className="dash-title">
              <h1>JARVIS</h1>
              <p>{presence.hint}</p>
            </div>
            <div className={cn('presence no-drag', presence.tone)}>
              <i />
              {presence.label}
            </div>
            <button
              type="button"
              className="icon-btn no-drag"
              onClick={() => void window.jarvis.window.setChrome('compact')}
            >
              <Shrink className="size-4" /> Réduire
            </button>
          </header>

        {view === 'chat' ? (
          <>
            <HealthBanner
              onOpen={() => {
                openSettingsAt(SETTINGS_SPECIAL_LINKS.health);
                navigate('settings');
              }}
            />
            <section className="dash-stage" aria-label="Assistant">
              <JarvisOrb listening={voice.state === 'listening'} level={voice.level} />
              <div className="temp-readout">
                <svg className="temp-ring" viewBox="0 0 64 64" aria-hidden>
                  <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="#67e8ff"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={`${(2 * Math.PI * 26 * temperatureRatio).toFixed(2)} ${(2 * Math.PI * 26).toFixed(2)}`}
                    transform="rotate(-90 32 32)"
                  />
                </svg>
                <span>Température du modèle</span>
                <strong>{temperature}</strong>
              </div>
            </section>

            <div className="fn-row">
              {questionnairePrompt ? (
                <div className="fn-welcome rounded-xl border border-cyan-400/20 bg-cyan-400/10 px-4 py-3 text-sm text-slate-100">
                  <p className="font-medium">Nouveau : adapte Jarvis à toi en 2 minutes</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="quick-btn" onClick={() => onOpenQuestionnaire?.()}>
                      C&apos;est parti
                    </button>
                    <button
                      type="button"
                      className="quick-btn opacity-80"
                      onClick={() => void window.jarvis.questionnaire.set({ dismissed: true }).then(() => setQuestionnairePrompt(false))}
                    >
                      Plus tard
                    </button>
                    <button
                      type="button"
                      className="quick-btn opacity-70"
                      onClick={() =>
                        void window.jarvis.questionnaire.set({ dismissed: true }).then(() => setQuestionnairePrompt(false))
                      }
                    >
                      Ne plus me le proposer
                    </button>
                  </div>
                </div>
              ) : null}
              {visibleFunctions.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className="fn-card"
                  disabled={card.soon || chat.busy}
                  title={card.soon ? 'Bientôt' : card.google && !googleReady ? 'À connecter dans Réglages → Google' : card.hint}
                  onClick={() => {
                    if (card.google) runGoogle(card.prompt);
                    else if (card.prompt) ask(card.prompt);
                  }}
                >
                  <card.icon className="size-4 text-cyan-200" />
                  <b>{card.label}</b>
                  <small>{card.google && !googleReady ? 'À connecter' : card.hint}</small>
                  {card.soon ? <span className="soon-tag">Bientôt</span> : null}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 px-3 pb-1">
              <button type="button" className="icon-btn text-xs" onClick={onNew}>
                Nouvelle conversation
              </button>
            </div>
            <UnifiedJarvisChat
              settings={settings}
              voice={voice}
              onSaved={onSaved}
              chat={{ ...chat, send: sendText }}
              booting={booting}
              bootError={bootError}
              onOpenDeveloper={onOpenDeveloper}
              onOpenVoiceSettings={() => openSettingsTab('voice')}
              onOpenPersonaSettings={() => openSettingsTab('model')}
            />
          </>
        ) : view === 'quotidien' ? (
          <section className="dash-panel flex min-h-0 flex-1 flex-col overflow-hidden">
            <button type="button" className="panel-back" onClick={() => setView('chat')}>
              Retour à l’accueil
            </button>
            <PenseBetePanel />
          </section>
        ) : view === 'bandeau' ? (
          <section className="dash-panel flex min-h-0 flex-1 flex-col overflow-hidden">
            <button type="button" className="panel-back" onClick={() => setView('chat')}>
              Retour à l’accueil
            </button>
            <BandeauPanel />
          </section>
        ) : view === 'imager' ? (
          <section className="dash-panel flex min-h-0 flex-1 flex-col overflow-hidden">
            <button type="button" className="panel-back" onClick={() => setView('chat')}>
              Retour à l’accueil
            </button>
            <ImagerDirectPanel />
          </section>
        ) : view === 'developer' ? (
          <section className="dash-panel flex min-h-0 flex-1 flex-col overflow-hidden">
            {booting ? (
              <div className="dash-loading">Chargement du développeur…</div>
            ) : (
              <DeveloperSimpleView
                embedded
                settings={settings}
                status={status}
                voice={voice}
                onAssistantReply={(text) => voice.noteAssistantReply(text)}
                onSaved={onSaved}
                pendingVoice={pendingDevVoice}
                onPendingVoiceConsumed={onPendingDevVoiceConsumed}
              />
            )}
          </section>
        ) : (
          <section className="dash-panel">
            <button type="button" className="panel-back" onClick={() => setView('chat')}>
              Retour à l’accueil
            </button>
            {view === 'history' ? <HistoryPanel onOpen={onOpenConversation} /> : null}
            {view === 'audit' ? <AuditPanel /> : null}
            {view === 'settings' ? (
              booting ? (
                <div className="dash-loading">Chargement des réglages…</div>
              ) : bootError ? (
                <div className="error-card m-4">Impossible de charger les réglages : {bootError}</div>
              ) : settings && status ? (
                <SettingsPanel
                  settings={settings}
                  status={status}
                  onSaved={onSaved}
                  requestedTab={settingsTab}
                  onAnalyzeMachine={onAnalyzeMachine}
                />
              ) : (
                <div className="error-card m-4">Réglages indisponibles pour le moment.</div>
              )
            ) : null}
            {view === 'setup-guide' ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <SetupGuideView onClose={() => setView('chat')} />
              </div>
            ) : null}
          </section>
        )}
        {tools.length === 0 && !booting && !bootError ? (
          <p className="sr-only">Aucun outil annoncé pour le moment.</p>
        ) : null}
      </main>

      <aside className="dash-rail">
        <section className="rail-card" aria-label="Système">
          <h2>Système</h2>
          <Metric
            label="CPU"
            value={machineValue(machine.loading, machine.error, formatPercent(machine.snapshot?.cpuPercent ?? null))}
            ratio={machine.snapshot?.cpuPercent ?? null}
            detail={
              machine.snapshot?.logicalCores
                ? `${machine.snapshot.logicalCores.toLocaleString('fr-FR')} cœurs logiques`
                : null
            }
          />
          <Metric
            label="RAM"
            value={ramValue(machine.loading, machine.error, machine.snapshot?.ramUsedBytes ?? null, machine.snapshot?.ramTotalBytes ?? null)}
            ratio={ramRatio(machine.snapshot?.ramUsedBytes ?? null, machine.snapshot?.ramTotalBytes ?? null)}
          />
          <Metric
            label="Modèle"
            value={status?.model ?? (booting ? 'chargement' : 'indisponible')}
            detail={status?.providerLabel ?? null}
          />
          <Metric
            label="Version"
            value={versionValue(machine.loading, machine.error, machine.snapshot?.version ?? null)}
          />
        </section>

        <section className="rail-card" aria-label="Micro">
          <h2>Micro</h2>
          <p className="mic-live">{micTitle(settings, voice, booting)}</p>
          <p className="metric-sub">{micDetail(settings, voice, booting)}</p>
          <p className="metric-sub">{micDevice(settings, voice)}</p>
          {settings?.voice.enabled && (voice.mic.phase === 'error' || voice.mic.phase === 'recovering') ? (
            <button type="button" className="quick-btn" onClick={voice.retryMicrophone}>
              Réessayer le micro
            </button>
          ) : null}
          {settings && !settings.voice.enabled ? (
            <button type="button" className="quick-btn" onClick={() => openSettingsTab('voice')}>
              Activer l’écoute
            </button>
          ) : null}
          {voice.state === 'listening' ? (
            <div className="meter" aria-hidden>
              <span style={{ width: `${Math.round(Math.max(0, Math.min(1, voice.level)) * 100)}%` }} />
            </div>
          ) : null}
        </section>

        <section className="rail-card" aria-label="Outils rapides">
          <h2>Outils rapides</h2>
          <div className="quick-list">
            {visibleQuick.map((action) => (
              <button
                key={action.id}
                type="button"
                className="quick-btn"
                disabled={action.soon || chat.busy}
                title={action.soon ? 'Bientôt' : action.google && !googleReady ? 'À connecter dans Réglages → Google' : action.label}
                onClick={() => {
                  if (action.google) runGoogle(action.prompt);
                  else if (action.prompt) ask(action.prompt);
                }}
              >
                <span className="flex items-center gap-2">
                  <action.icon className="size-3.5" />
                  {action.label}
                </span>
                {action.soon ? <span className="soon-tag">Bientôt</span> : null}
              </button>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}

function SideButton({
  label,
  icon: Icon,
  active = false,
  soon = false,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  soon?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={cn('side-btn no-drag', active && 'is-active', soon && 'is-soon')}
      aria-label={soon ? `${label}, bientôt` : label}
      title={soon ? 'Bientôt' : label}
      disabled={soon}
      onClick={onClick}
    >
      <Icon className="size-4" />
      {soon ? <span className="side-soon">Bientôt</span> : null}
    </button>
  );
}

function Metric({
  label,
  value,
  detail,
  ratio = null,
}: {
  label: string;
  value: string;
  detail?: string | null;
  ratio?: number | null;
}) {
  return (
    <div className="metric">
      <div className="metric-label">
        <span>{label}</span>
        <b>{value}</b>
      </div>
      {ratio !== null && Number.isFinite(ratio) ? (
        <div className="meter" aria-hidden>
          <span style={{ width: `${Math.max(0, Math.min(100, ratio))}%` }} />
        </div>
      ) : null}
      {detail ? <div className="metric-sub">{detail}</div> : null}
    </div>
  );
}

function machineValue(loading: boolean, error: string | null, formatted: string): string {
  if (loading) return 'chargement';
  if (error) return 'indisponible';
  return formatted;
}

function ramValue(
  loading: boolean,
  error: string | null,
  used: number | null,
  total: number | null,
): string {
  if (loading) return 'chargement';
  if (error || used === null || total === null) return 'indisponible';
  return `${formatBytes(used)} / ${formatBytes(total)}`;
}

function ramRatio(used: number | null, total: number | null): number | null {
  if (used === null || total === null || total <= 0) return null;
  return (used / total) * 100;
}

function versionValue(loading: boolean, error: string | null, version: string | null): string {
  if (loading) return 'chargement';
  if (error || !version) return 'indisponible';
  return version.startsWith('v') ? version : `v${version}`;
}

function presenceOf(
  status: RuntimeStatus | null,
  booting: boolean,
  bootError: string | null,
): { label: string; tone: string; hint: string } {
  if (bootError) {
    return { label: 'Erreur', tone: 'error', hint: 'Impossible de joindre Jarvis.' };
  }
  if (booting || !status) {
    return { label: 'Chargement', tone: 'loading', hint: 'Initialisation…' };
  }
  if (isDemoRuntime(status)) {
    return {
      label: 'Démonstration',
      tone: 'demo',
      hint: 'Mode démonstration — aucun modèle connecté.',
    };
  }
  return { label: 'En ligne', tone: 'online', hint: 'Prêt à t’aider' };
}

function micTitle(
  settings: Settings | null,
  voice: UseVoiceResult,
  booting: boolean,
): string {
  if (booting || !settings) return 'Chargement du micro…';
  if (!settings.voice.enabled) return 'Micro désactivé';
  if (voice.mic.phase === 'error') return voice.mic.failure?.title ?? 'Micro en erreur';
  if (voice.mic.phase === 'recovering') return 'Micro perdu — reprise automatique…';
  if (voice.mic.phase === 'opening') return 'Ouverture du micro…';
  if (voice.state === 'listening') return 'Micro actif';
  if (voice.state === 'speaking') return 'Jarvis parle';
  if (voice.state === 'sleeping') return 'En veille';
  return 'Micro inactif';
}

function micDetail(
  settings: Settings | null,
  voice: UseVoiceResult,
  booting: boolean,
): string {
  if (booting || !settings) return 'Lecture des réglages…';
  if (!settings.voice.enabled) return 'Active l’écoute dans les réglages pour dire « Jarvis ».';
  if (voice.micError) return voice.micError;
  if (voice.micNotice) return voice.micNotice;
  if (voice.inVoiceConversation) {
    return voice.liveTranscript || 'Micro ouvert — enchaîne sans redire « Jarvis ». « Stop » ou Terminer pour fermer.';
  }
  if (voice.state === 'listening') return voice.liveTranscript || 'À l’écoute…';
  if (voice.state === 'sleeping') {
    return voice.voiceError ? `Dis « Jarvis ». Hors micro : ${voice.voiceError}` : 'Dis « Jarvis »';
  }
  return 'La commande vocale est prête.';
}

/** Le périphérique réellement ouvert, pas celui qu'on croit avoir choisi. */
function micDevice(settings: Settings | null, voice: UseVoiceResult): string {
  if (!settings?.voice.enabled) return 'Périphérique : non ouvert (écoute coupée)';
  const { mic } = voice;
  if (mic.phase === 'open') {
    const opened = mic.timings.getUserMediaMs;
    return `Périphérique ouvert : ${mic.label || 'sans nom'}${opened !== undefined ? ` · ${formatSeconds(opened)}` : ''}`;
  }
  if (mic.phase === 'opening') return 'Périphérique : ouverture…';
  return `Périphérique : ${mic.preferredId ? 'micro choisi' : 'entrée par défaut de Windows'} (non ouvert)`;
}
