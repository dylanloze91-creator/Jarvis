/** Les cartes, les raccourcis et les relevés du grand écran : les mêmes dans les deux aspects (carte 18). */
import { Brain, Camera, Clapperboard, Globe2, Mail, Monitor, Music, StickyNote, Workflow, AppWindow, type LucideIcon } from 'lucide-react';
import { formatSeconds, type Settings } from '@jarvis/core';
import { formatBytes } from '@/dashboard/format';
import { isDemoRuntime } from '@/lib/runtimeStatus';
import type { UseVoiceResult } from '@/voice/useVoice';
import type { RuntimeStatus } from '../../../shared/ipc';

export interface FunctionCard {
  id: string;
  label: string;
  hint: string;
  prompt: string | null;
  icon: LucideIcon;
  soon: boolean;
  /** Demande un compte Google : sans connexion, ouvre Réglages → Google. */
  google?: boolean;
}

export const FUNCTIONS: FunctionCard[] = [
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

export interface QuickAction {
  id: string;
  label: string;
  prompt: string | null;
  icon: LucideIcon;
  soon: boolean;
  google?: boolean;
}

export const QUICK: QuickAction[] = [
  { id: 'chrome', label: 'Ouvrir Chrome', prompt: 'Ouvre Google Chrome.', icon: AppWindow, soon: false },
  { id: 'note', label: 'Nouvelle note', prompt: 'Ouvre le Bloc-notes.', icon: StickyNote, soon: false },
  { id: 'mail', label: 'Lire mes emails', prompt: 'Lis mes derniers emails non lus.', icon: Mail, soon: false, google: true },
  { id: 'shot', label: 'Capture d’écran', prompt: 'Prends une capture de l’écran.', icon: Camera, soon: false },
];

export function Metric({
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

export function machineValue(loading: boolean, error: string | null, formatted: string): string {
  if (loading) return 'chargement';
  if (error) return 'indisponible';
  return formatted;
}

export function ramValue(
  loading: boolean,
  error: string | null,
  used: number | null,
  total: number | null,
): string {
  if (loading) return 'chargement';
  if (error || used === null || total === null) return 'indisponible';
  return `${formatBytes(used)} / ${formatBytes(total)}`;
}

export function ramRatio(used: number | null, total: number | null): number | null {
  if (used === null || total === null || total <= 0) return null;
  return (used / total) * 100;
}

export function versionValue(loading: boolean, error: string | null, version: string | null): string {
  if (loading) return 'chargement';
  if (error || !version) return 'indisponible';
  return version.startsWith('v') ? version : `v${version}`;
}

export function presenceOf(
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

export function micTitle(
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

export function micDetail(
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
export function micDevice(settings: Settings | null, voice: UseVoiceResult): string {
  if (!settings?.voice.enabled) return 'Périphérique : non ouvert (écoute coupée)';
  const { mic } = voice;
  if (mic.phase === 'open') {
    const opened = mic.timings.getUserMediaMs;
    return `Périphérique ouvert : ${mic.label || 'sans nom'}${opened !== undefined ? ` · ${formatSeconds(opened)}` : ''}`;
  }
  if (mic.phase === 'opening') return 'Périphérique : ouverture…';
  return `Périphérique : ${mic.preferredId ? 'micro choisi' : 'entrée par défaut de Windows'} (non ouvert)`;
}
