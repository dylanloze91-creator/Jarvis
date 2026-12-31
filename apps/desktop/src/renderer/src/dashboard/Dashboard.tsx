import {
  Cable,
  History,
  Home,
  Settings as SettingsIcon,
  Shrink,
  UserRound,
  Workflow,
  Car,
  Code2,
  ImagePlus,
  ListTodo,
  type LucideIcon,
  Hand,
} from 'lucide-react';
import type { Conversation, Settings } from '@jarvis/core';
import { AuditPanel } from '@/components/AuditPanel';
import { HistoryPanel } from '@/components/HistoryPanel';
import { UnifiedJarvisChat } from '@/components/UnifiedJarvisChat';
import { DeveloperSimpleView } from '@/components/developer/DeveloperSimpleView';
import { ImagerDirectPanel } from '@/components/ImagerDirectPanel';
import { PenseBetePanel } from '@/components/PenseBetePanel';
import { BandeauPanel } from '@/bandeau/BandeauPanel';
import { SetupGuideView } from '@/components/SetupGuideView';
import { HealthBanner } from '@/components/HealthBanner';
import { SettingsPanel, openSettingsAt } from '@/components/SettingsPanel';
import { SETTINGS_SPECIAL_LINKS } from '@/components/settings/settingsDeepLinks';
import { machineValue, Metric, micDetail, micDevice, micTitle, ramRatio, ramValue, versionValue } from '@/dashboard/cartes';
import { formatPercent } from '@/dashboard/format';
import { useAccueil, type View } from '@/dashboard/useAccueil';
import { cn } from '@/lib/utils';
import type { UseVoiceResult } from '@/voice/useVoice';
import type { RuntimeStatus, ToolInfo } from '../../../shared/ipc';
import type { ChatItem, PendingConfirmation, useChat } from '@/hooks/useChat';
import { JarvisOrb } from '@/components/JarvisOrb';
import './dashboard.css';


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
  const { machine, profileInitial, googleReady, settingsTab, visibleQuick, visibleFunctions, holoActif, questionnairePrompt, setQuestionnairePrompt, navigate, sendText, ask, openSettingsTab, runGoogle, presence, temperature, temperatureRatio } =
    useAccueil({ view, setView, settings, status, booting, bootError, chat, onOpenQuestionnaire });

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
