import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { activePersona, personaGreeting, userFirstName, type Settings, type VideoJointe } from '@jarvis/core';
import { messagesPourAtelier, unifiedChatSubmitTarget } from '@/components/unifiedChatSubmit';
import { cn } from '@/lib/utils';
import { Composer } from '@/components/Composer';
import { ConfirmationCard } from '@/components/ConfirmationCard';
import { RecapNote } from '@/components/RecapNote';
import { Messages } from '@/components/Messages';
import { VoiceBar } from '@/components/VoiceBar';
import type { ChatItem, PendingConfirmation } from '@/hooks/useChat';
import { DeveloperConfirmationCard } from '@/components/developer/DeveloperConfirmationCard';
import type { DevConfirmation } from '../../../shared/developerIpc.js';
import type { ChatAttachmentInput, RuntimeStatus } from '../../../shared/ipc.js';
import type { UseVoiceResult } from '@/voice/useVoice';
import { setVoiceTranscriptTarget } from '@/voice/voiceTranscriptRouter';
import '@/dashboard/dashboard.css';

export function UnifiedJarvisChat({
  settings,
  voice,
  onSaved: _onSaved,
  chat,
  compact = false,
  booting,
  bootError,
  onOpenDeveloper,
  onOpenVoiceSettings,
  onOpenPersonaSettings,
}: {
  settings: Settings | null;
  voice: UseVoiceResult;
  onSaved: (payload: { settings: Settings; status: RuntimeStatus }) => void;
  chat: {
    items: ChatItem[];
    busy: boolean;
  conversationId?: string | null;
    waiting?: string | null;
    confirmation: PendingConfirmation | null;
    send: (text: string, source?: 'voice' | 'text', extra?: { attachments?: ChatAttachmentInput[]; video?: VideoJointe }) => void;
    cancel: () => void;
    respond: (requestId: string, approved: boolean) => void;
  };
  compact?: boolean;
  booting: boolean;
  bootError: string | null;
  /** Ouvre l’onglet Développeur (missions appli, plateforme, .exe). */
  onOpenDeveloper?: (initialMessage?: string) => void;
  /** 5.0.64 : « Activer » de la barre vocale ouvre Réglages → Voix. */
  onOpenVoiceSettings?: () => void;
  /** « Donner un caractère à Jarvis » (état vide, tant que rien n'a été choisi) → Réglages → Modèle IA. */
  onOpenPersonaSettings?: () => void;
}) {
  const [learningLine, setLearningLine] = useState<string | null>(null);
  const [devConfirmation, setDevConfirmation] = useState<DevConfirmation | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const persona = activePersona(settings);
  useEffect(() => {
    if (!persona) return;
    let cancelled = false;
    void window.jarvis.settings
      .personalizationGet()
      .then((profile) => {
        if (!cancelled) setUserName(userFirstName(profile.user));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [persona !== null]);
  // Atelier 3D (5.0.81) : il passe avant le panneau Développeur (« fais une fenêtre pour l'écran »).
  const editionTest = true;
  const scrollRef = useRef<HTMLDivElement>(null);
  const busy = chat.busy;

  const submit = useCallback(
    (text: string, source?: 'voice' | 'text', attachments?: ChatAttachmentInput[], video?: VideoJointe) => {
      const trimmed = text.trim();
      // Une transcription d'une lettre est du bruit ; un texte tapé, même court, est voulu.
      if (trimmed.length === 0 || (source === 'voice' && trimmed.length < 2) || busy) return;
      const atelier = editionTest ? messagesPourAtelier(chat.items) : null;
      if (!attachments?.length && !video && onOpenDeveloper && unifiedChatSubmitTarget(trimmed, settings, atelier) === 'developer') {
        onOpenDeveloper(trimmed);
        return;
      }
      chat.send(trimmed, source, { ...(attachments?.length ? { attachments } : {}), ...(video ? { video } : {}) });
    },
    [busy, chat, onOpenDeveloper, settings, editionTest],
  );

  useEffect(() => {
    setVoiceTranscriptTarget((text) => submit(text, 'voice'));
    return () => setVoiceTranscriptTarget(null);
  }, [submit]);

  useEffect(() => {
    void window.jarvis.localLearning.status().then((s) => setLearningLine(s.line));
    return window.jarvis.localLearning.onEvent((s) => setLearningLine(s.line));
  }, []);

  useEffect(() => {
    return window.jarvis.developer.onEvent((state) => {
      setDevConfirmation(state.confirmation);
    });
  }, []);

  useEffect(() => {
    if (scrollRef.current && chat.items.length) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [chat.items.length]);

  return (
    <section
      className={cn('dash-chat min-h-0 flex-1', compact && 'dash-chat-compact')}
      aria-label="Discussion"
      data-unified-chat
      data-channel="assistant"
    >
      <div className="dash-chat-head">
        <MessageSquare className="size-4" />
        Discussion
      </div>
      <div className="dash-unified-body">
        <div
          ref={scrollRef}
          className="dash-unified-messages dash-unified-scroll"
          data-scroll-surface="yes"
        >
          {bootError ? (
            <div className="error-card m-4">{bootError}</div>
          ) : booting && chat.items.length === 0 ? (
            <div className="dash-loading">Démarrage de Jarvis…</div>
          ) : chat.items.length === 0 ? (
            <div className="dash-empty">
              <p>
                {persona ? personaGreeting(persona, { now: new Date(), userName }) : 'Aucune conversation.'}
                <br />
                Dis « Jarvis », puis pose une question. Pour coder une appli, un jeu de plateforme ou
                un .exe Windows, ouvre l’onglet <strong>Développeur</strong>.
                {settings && settings.persona === undefined && onOpenPersonaSettings ? (
                  <>
                    <br />
                    <button type="button" className="no-drag mt-2 text-cyan-200/80 underline-offset-2 hover:underline" onClick={onOpenPersonaSettings}>
                      Donner un caractère à Jarvis
                    </button>
                  </>
                ) : null}
              </p>
            </div>
          ) : (
            <>
              <RecapNote conversationId={chat.conversationId ?? null} turn={busy} />
              <Messages items={chat.items} scrollParentRef={scrollRef} onSend={(text) => submit(text, 'text')} busy={chat.busy} {...(chat.conversationId ? { onFalse: (answer: string, rank: number) => window.jarvis.rates.faux(chat.conversationId!, answer, rank) } : {})} />
            </>
          )}
        </div>
      </div>
      {chat.confirmation ? (
        <ConfirmationCard confirmation={chat.confirmation} onRespond={chat.respond} />
      ) : null}
      {devConfirmation ? (
        <DeveloperConfirmationCard
          confirmation={devConfirmation}
          onRespond={(requestId, approved) => {
            void window.jarvis.developer.respondConfirmation(requestId, approved);
          }}
        />
      ) : null}
      {learningLine ? <p className="dash-learning-hint no-drag">{learningLine}</p> : null}
      <Composer busy={busy} waiting={chat.waiting ?? null} onSend={(text, attachments, video) => submit(text, 'text', attachments, video)} onCancel={chat.cancel} />
      <VoiceBar
        voice={voice}
        voiceEnabled={settings?.voice.enabled ?? false}
        onEnable={onOpenVoiceSettings}
      />
    </section>
  );
}
