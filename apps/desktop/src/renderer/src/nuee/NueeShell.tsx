/**
 * L'aspect « Nuée » des fenêtres du PC (carte 18) : la discussion en grand, une sphère de points bleus à côté, les outils
 * rangés en bas. Un habillage : la discussion, l'envoi, les cartes de confirmation et les panneaux sont ceux d'avant, et ce
 * fichier ne fait que les placer. Absent du réglage « Aspect », rien d'ici ne s'affiche.
 */
import { Maximize2, Menu, MessageSquare, Minimize2, Phone, PhoneOff, Pin, PinOff, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Conversation, Settings } from '@jarvis/core';
import { BandeauPanel } from '@/bandeau/BandeauPanel';
import { AuditPanel } from '@/components/AuditPanel';
import { Appel, Chrono, equipeAuTravail } from './Appel';
import { Developpement } from './dev/Developpement';
import { HealthBanner } from '@/components/HealthBanner';
import { HistoryPanel } from '@/components/HistoryPanel';
import { ImagerDirectPanel } from '@/components/ImagerDirectPanel';
import { normalizedLevel } from '@/components/JarvisOrb';
import { PenseBetePanel } from '@/components/PenseBetePanel';
import { openSettingsAt, SettingsPanel } from '@/components/SettingsPanel';
import { SETTINGS_SPECIAL_LINKS } from '@/components/settings/settingsDeepLinks';
import { SetupGuideView } from '@/components/SetupGuideView';
import { UnifiedJarvisChat } from '@/components/UnifiedJarvisChat';
import { UpdateBadge } from '@/components/UpdateBadge';
import { useAccueil, type View } from '@/dashboard/useAccueil';
import type { useChat } from '@/hooks/useChat';
import { cn } from '@/lib/utils';
import type { UseVoiceResult } from '@/voice/useVoice';
import type { RuntimeStatus, UpdateState } from '../../../shared/ipc';
import type { Situation } from './cadence';
import { outils, TITRES, type Outil, type Volet } from './outils';
import { Machine } from './Machine';
import type { Moment } from './reglages';
import { derniere, SphereNuee, type MesureSphere } from './SphereNuee';
import { Tout } from './Tout';
import './nuee.css';
import './dev/developpement.css';
import './appel.css';

export interface NueeShellProps {
  /** La grande fenêtre ; sinon la petite, 720 × 520. */
  grand: boolean;
  view: View;
  setView: (view: View) => void;
  settings: Settings | null;
  status: RuntimeStatus | null;
  booting: boolean;
  bootError: string | null;
  chat: ReturnType<typeof useChat>;
  voice: UseVoiceResult;
  update: UpdateState | null;
  onInstallUpdate: () => void;
  onSaved: (payload: { settings: Settings; status: RuntimeStatus }) => void;
  onOpenConversation: (conversation: Conversation) => void;
  onNew: () => void;
  onAnalyzeMachine: () => void;
  onOpenDeveloper: (initialMessage?: string) => void;
  /** Phrase dite pendant l'appel alors qu'il travaillait. */
  enAttente?: string | null;
  /** Une phrase dite trop tôt, dont il ne tient pas compte. */
  noteAppel?: string | null;
  onOpenQuestionnaire: () => void;
  onToggleStayVisible: () => void;
  onAssistantReply: (text: string) => void;
  pendingDevVoice: string | null;
  onPendingDevVoiceConsumed: () => void;
  /** Le questionnaire, posé par-dessus. */
  children?: ReactNode;
}

/** Ce que Jarvis fait vraiment, rien d'autre. */
export function momentDe(voice: Pick<UseVoiceResult, 'state' | 'speakingText' | 'entend' | 'appel'>, busy: boolean): Moment {
  if (voice.state === 'speaking' || voice.speakingText) return 'parle';
  if (voice.entend) return 'ecoute';
  if (busy) return 'reflechit';
  // Le micro reste ouvert après une réponse : en temps normal ça se dit « il écoute » ; pendant un appel, il attend.
  return voice.state === 'listening' && !voice.appel ? 'ecoute' : 'attend';
}
const DIT: Record<Moment, string> = { attend: 'Prêt', ecoute: 'Il écoute', reflechit: 'Il réfléchit', parle: 'Il parle' };

export function NueeShell(props: NueeShellProps) {
  const { grand, view, setView, settings, status, booting, bootError, chat, voice } = props;
  const accueil = useAccueil({ view, setView, settings, status, booting, bootError, chat, onOpenQuestionnaire: props.onOpenQuestionnaire });
  const { machine, presence, sendText, openSettingsTab, holoActif } = accueil;
  const [propre, setPropre] = useState<'machine' | 'tout' | null>(null);
  const volet: Volet | null = propre ?? (view === 'chat' ? null : view);
  const developpeur = volet === 'developer';
  /** Un panneau étalé sur toute la fenêtre, le temps d'un travail large (la photo d'un bandeau, une image). */
  const [large, setLarge] = useState<Volet | null>(null);
  const ouvrir = (vers: Volet | null): void => {
    setLarge(null);
    const deja = vers === volet;
    setPropre(!deja && (vers === 'machine' || vers === 'tout') ? vers : null);
    setView(deja || vers === null || vers === 'machine' || vers === 'tout' ? 'chat' : vers);
  };

  // Échap ferme d'abord le panneau ; App.tsx masque la fenêtre quand il n'y en a plus.
  useEffect(() => {
    if (!propre) return;
    const fermer = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      setPropre(null);
    };
    window.addEventListener('keydown', fermer, true);
    return () => window.removeEventListener('keydown', fermer, true);
  }, [propre]);
  // Une vue ouverte d'ailleurs (réglages, enceinte qui montre une réponse) passe devant.
  useEffect(() => {
    if (view !== 'chat') setPropre(null);
  }, [view]);

  // Une carte à valider passe devant : le panneau étalé se range à côté, et dans la petite fenêtre il se ferme.
  const [accordCode, setAccordCode] = useState(false);
  useEffect(() => window.jarvis.developer.onEvent((etat) => setAccordCode(etat.confirmation !== null)), []);
  const accord = chat.confirmation !== null || accordCode;
  useEffect(() => {
    if (!accord) return;
    setLarge(null);
    if (grand) return;
    setPropre(null);
    if (view !== 'developer') setView('chat');
    // À l'arrivée de la carte seulement : ensuite, il ouvre ce qu'il veut.
  }, [accord]);
  useEffect(() => {
    if (volet === null) setLarge(null);
  }, [volet]);
  // L'enceinte montre une réponse : elle se lit, quel que soit le panneau ouvert.
  useEffect(() => window.jarvis.speaker.onShow(() => setPropre(null)), []);

  const moment = momentDe(voice, chat.busy);
  // Le panneau « Machine » dit ce que la sphère coûte : elle continue dessous.
  /** L'appel est en plein écran, ou réduit pendant qu'il lit la discussion ; il continue dans les deux cas. */
  const [reduit, setReduit] = useState(false);
  const enAppel = voice.appel !== null;
  const plein = enAppel && !reduit;
  useEffect(() => {
    if (!enAppel) setReduit(false);
    // Un panneau resté ouvert dessous prendrait le premier Échap sans que rien ne se voie.
    else setPropre(null);
  }, [enAppel]);
  // Échap : de l'appel à la discussion. Il ne raccroche pas, et ne cache pas la fenêtre.
  useEffect(() => {
    if (!plein) return;
    const touche = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      // Une carte attend : elle reste là, la fenêtre aussi.
      if (!chat.confirmation) setReduit(true);
    };
    window.addEventListener('keydown', touche, true);
    return () => window.removeEventListener('keydown', touche, true);
  }, [plein, chat.confirmation !== null]);
  const raccrocher = (): void => voice.raccrocher({ reponseEnRoute: chat.busy });
  // Sa phrase a ouvert le côté développement : elle l'y attend, l'appel continue.
  useEffect(() => {
    if (enAppel && developpeur) setReduit(true);
  }, [developpeur]);
  const equipe = plein ? equipeAuTravail(chat.items, chat.busy) : null;
  const couverte = !plein && volet !== null && volet !== 'machine' && !developpeur;
  const situation = useSituation(moment, machine.snapshot?.jeu === true, machine.snapshot?.cachee === true, couverte);
  const mesure = useRef<MesureSphere>({ imagesParSeconde: 0, coutMs: null, largeur: 0, hauteur: 0, absente: false });
  const piece = useMemo(() => derniere(chat.items), [chat.items]);

  const liste = outils({ developpeur: settings?.developer.enabled === true || !grand, images: settings?.images?.enabled === true, holo: holoActif });
  const agir = (outil: Outil): void => {
    if (outil.id === 'nouvelle') {
      setPropre(null);
      props.onNew();
    } else if (outil.id === 'holo') void window.jarvis.holo?.ouvrir(null);
    else if (outil.id !== 'automatisation') ouvrir(outil.id);
  };

  const contenu = (): ReactNode => {
    switch (volet) {
      case 'machine':
        return <Machine accueil={accueil} settings={settings} status={status} booting={booting} voice={voice} mesure={mesure} situation={situation.vue} onArreter={situation.arreter} />;
      case 'tout':
        return <Tout outils={liste.filter((one) => !one.enBas || !grand).filter((one) => one.id !== 'tout')} accueil={accueil} busy={chat.busy} onOutil={agir} onFait={() => setPropre(null)} />;
      case 'quotidien':
        return <PenseBetePanel compact />;
      case 'imager':
        return <ImagerDirectPanel compact />;
      case 'bandeau':
        return <BandeauPanel />;
      case 'history':
        return <HistoryPanel onOpen={props.onOpenConversation} />;
      case 'audit':
        return <AuditPanel />;
      case 'setup-guide':
        return <SetupGuideView onClose={() => ouvrir(null)} />;
      case 'settings':
        if (booting) return <div className="dash-loading">Chargement des réglages…</div>;
        if (bootError) return <div className="error-card m-4">Impossible de charger les réglages : {bootError}</div>;
        return settings && status ? (
          <SettingsPanel settings={settings} status={status} onSaved={props.onSaved} requestedTab={accueil.settingsTab} onAnalyzeMachine={props.onAnalyzeMachine} onRestartOnboarding={props.onOpenQuestionnaire} />
        ) : (
          <div className="error-card m-4">Réglages indisponibles pour le moment.</div>
        );
      default:
        return null;
    }
  };

  /** Petite fenêtre, rien encore à lire ni à valider : la sphère a la place. */
  const vide = !grand && !volet && chat.items.length === 0 && !chat.confirmation;
  const agrandir = (): void => void window.jarvis.window.setChrome(grand ? 'compact' : 'dashboard');
  const epingle = settings?.stayVisibleOnBlur === true;

  return (
    <div className={cn('nuee', grand ? 'nuee-grand' : 'nuee-petit', developpeur && 'nuee-dev')} data-ui-ready={booting ? 'no' : 'yes'} data-ui-view={view} data-ui-layout={grand ? 'dashboard' : 'compact'} data-ui-aspect="nuee" data-moment={moment} data-vide={vide || undefined} data-appel={plein ? 'plein' : enAppel ? 'reduit' : undefined}>
      <SphereNuee className="nuee-sphere" situation={situation.vue} voix={moment === 'ecoute' || moment === 'parle' ? normalizedLevel(voice.level) : 0} piece={piece} code={developpeur && !plein} equipe={equipe !== null} mesure={mesure} />
      <div className="nuee-ombre" aria-hidden />

      <header className="nuee-tete drag-region">
        <h1>Jarvis</h1>
        {/* L'état de Jarvis et du modèle : « En ligne » ne se dit pas, tout le reste se voit. */}
        <p className={cn('nuee-etat', presence.tone !== 'online' && 'nuee-alerte')} role="status" title={status ? `${status.providerLabel} · ${status.model}` : undefined}>
          {presence.tone === 'online' ? DIT[moment] : presence.label}
          {status && presence.tone !== 'loading' ? <span> · {status.model}</span> : null}
        </p>
        <UpdateBadge state={props.update} onInstall={props.onInstallUpdate} />
        <nav className="no-drag" aria-label="Fenêtre">
          {developpeur ? (
            <button type="button" className="nuee-taille" onClick={() => ouvrir(null)}>
              <MessageSquare /> Discussion
            </button>
          ) : null}
          <button type="button" title="Nouvelle discussion" aria-label="Nouvelle discussion" onClick={() => { setPropre(null); props.onNew(); }}>
            <Plus />
          </button>
          {voice.appel ? (
            <span className="nuee-en-appel" role="timer">
              En appel <Chrono depuis={voice.appel.depuis} />
            </span>
          ) : null}
          {enAppel && !plein ? (
            <>
              <button type="button" className="nuee-appeler" data-nuee-reprendre onClick={() => setReduit(false)}>
                <Phone /> <span>Voir l’appel</span>
              </button>
              <button type="button" className="nuee-raccrocher" title="Raccrocher" aria-label="Raccrocher" onClick={raccrocher}>
                <PhoneOff />
              </button>
            </>
          ) : enAppel || !settings ? null : (
            <button type="button" className="nuee-appeler" title="Parler à Jarvis, sans dire « Jarvis »" data-nuee-appeler onClick={voice.appeler}>
              <Phone /> <span>Appeler</span>
            </button>
          )}
          {grand ? null : (
            <>
              <button type="button" title={epingle ? 'Rester ouverte (activé)' : 'Rester ouverte (désactivé : se masque au clic ailleurs)'} aria-label="Rester ouverte" aria-pressed={epingle} onClick={props.onToggleStayVisible}>
                {epingle ? <Pin /> : <PinOff />}
              </button>
              <button type="button" title="Tous les outils" aria-label="Tous les outils" aria-expanded={volet !== null} onClick={() => (volet && volet !== 'tout' ? ouvrir(null) : ouvrir('tout'))}>
                <Menu />
              </button>
            </>
          )}
          <button type="button" className="nuee-taille" onClick={agrandir}>
            {grand ? <Minimize2 /> : <Maximize2 />}
            {grand ? 'Réduire' : 'Agrandir'}
          </button>
          {grand ? null : (
            <button type="button" title="Masquer (Échap)" aria-label="Fermer" onClick={() => void window.jarvis.window.hide()}>
              <X />
            </button>
          )}
        </nav>
      </header>

      <main className="nuee-fil">
        {developpeur ? (
          booting ? (
            <div className="dash-loading">Chargement du développeur…</div>
          ) : (
            <Developpement
              grand={grand}
              settings={settings}
              status={status}
              voice={voice}
              onAssistantReply={props.onAssistantReply}
              onSaved={props.onSaved}
              pendingVoice={props.pendingDevVoice}
              onPendingVoiceConsumed={props.onPendingDevVoiceConsumed}
            />
          )
        ) : grand || !volet ? (
          <>
            <HealthBanner
              onOpen={() => {
                openSettingsAt(SETTINGS_SPECIAL_LINKS.health);
                // Déjà ouverts à côté, les réglages y vont aussi.
                window.dispatchEvent(new CustomEvent('jarvis-settings-navigate', { detail: SETTINGS_SPECIAL_LINKS.health }));
                setPropre(null);
                setView('settings');
              }}
            />
            {accueil.questionnairePrompt && chat.items.length === 0 ? (
              <div className="nuee-invite">
                <p>Nouveau : adapte Jarvis à toi en 2 minutes</p>
                <button type="button" onClick={props.onOpenQuestionnaire}>C’est parti</button>
                <button type="button" onClick={() => void window.jarvis.questionnaire.set({ dismissed: true }).then(() => accueil.setQuestionnairePrompt(false))}>Ne plus me le proposer</button>
              </div>
            ) : null}
            <UnifiedJarvisChat
              settings={settings}
              voice={voice}
              onSaved={props.onSaved}
              chat={{ ...chat, send: sendText }}
              compact={!grand}
              booting={booting}
              bootError={bootError}
              onOpenDeveloper={props.onOpenDeveloper}
              onOpenVoiceSettings={() => openSettingsTab('voice')}
              onOpenPersonaSettings={() => openSettingsTab('model')}
            />
          </>
        ) : null}
      </main>

      {volet && !developpeur ? (
        <aside className={cn('nuee-volet no-drag', `nuee-volet-${volet}`, grand && large === volet && 'nuee-volet-large')} data-nuee-volet={volet} aria-label={TITRES[volet]}>
          <div className="nuee-volet-tete">
            <h2>{TITRES[volet]}</h2>
            {grand ? (
              <button type="button" title={large === volet ? 'Revenir à côté de la discussion' : 'Toute la fenêtre'} aria-label="Toute la fenêtre" aria-pressed={large === volet} onClick={() => setLarge(large === volet ? null : volet)}>
                {large === volet ? <Minimize2 /> : <Maximize2 />}
              </button>
            ) : null}
            <button type="button" title="Fermer (Échap)" aria-label="Fermer ce panneau" onClick={() => ouvrir(null)}>
              <X />
            </button>
          </div>
          <div className="nuee-volet-corps">{contenu()}</div>
        </aside>
      ) : null}

      {grand && !developpeur ? (
        <nav className="nuee-outils" aria-label="Outils">
          {liste.filter((one) => one.enBas).map((one) => (
            <button key={one.id} type="button" title={one.detail} aria-pressed={volet === one.id} onClick={() => agir(one)}>
              <one.icone />
              {one.nom}
            </button>
          ))}
        </nav>
      ) : null}
      {plein ? (
        <Appel
          moment={moment}
          voice={voice}
          chat={chat}
          parole={settings?.voice.ttsEnabled === true}
          equipe={equipe}
          onRaccrocher={raccrocher}
          enAttente={props.enAttente ?? null}
          note={props.noteAppel ?? null}
          accordAilleurs={accordCode}
          onVoirAccord={() => {
            setReduit(true);
            if (!developpeur) ouvrir('developer');
          }}
          onDiscussion={() => {
            setReduit(true);
            if (volet !== null) ouvrir(null);
          }}
        />
      ) : null}
      {props.children}
    </div>
  );
}

/** Ce qui décide si la sphère bouge. « Moins d'animations » et l'avant-plan viennent de la page ; le reste, du PC. */
function useSituation(moment: Moment, jeu: boolean, cachee: boolean, couverte: boolean): { vue: Situation; arreter: (arretee: boolean) => void } {
  const [devant, setDevant] = useState(() => document.hasFocus());
  const [arretee, setArretee] = useState(false);
  const [sansAnimation, setSansAnimation] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const regler = (): void => setSansAnimation(media.matches);
    const voir = (): void => setDevant(document.hasFocus());
    media.addEventListener('change', regler);
    window.addEventListener('focus', voir);
    window.addEventListener('blur', voir);
    return () => {
      media.removeEventListener('change', regler);
      window.removeEventListener('focus', voir);
      window.removeEventListener('blur', voir);
    };
  }, []);
  // Devant, elle n'est pas cachée : le relevé du PC a quelques secondes de retard.
  const vue = useMemo(() => ({ devant, cachee: cachee && !devant, jeu, couverte, sansAnimation, arretee, moment }), [devant, cachee, jeu, couverte, sansAnimation, arretee, moment]);
  return { vue, arreter: setArretee };
}
