import { useEffect, useState } from 'react';
import { MessageSquare, Mic, MicOff, PhoneOff } from 'lucide-react';
import { ConfirmationCard } from '@/components/ConfirmationCard';
import type { ChatItem, useChat } from '@/hooks/useChat';
import type { UseVoiceResult } from '@/voice/useVoice';
import type { Moment } from './reglages';

/** « 2:14 » */
export function duree(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Le chronomètre de l'appel, une fois par seconde et tout seul : le reste de la fenêtre n'est pas redessiné. */
export function Chrono({ depuis }: { depuis: number }) {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const minuteur = window.setInterval(() => setMaintenant(Date.now()), 1000);
    return () => window.clearInterval(minuteur);
  }, []);
  return <>{duree(maintenant - depuis)}</>;
}

/** Depuis sa dernière phrase : ce que Jarvis fait. Rien n'est inventé, tout vient de la discussion. */
function depuisSaPhrase(items: readonly ChatItem[]): ChatItem[] {
  return items.slice(items.findLastIndex((item) => item.kind === 'user') + 1);
}

/** La vraie équipe qui a la demande, tant qu'elle travaille. Sans chef d'orchestre, personne ne s'allume. */
export function equipeAuTravail(items: readonly ChatItem[], busy: boolean): string | null {
  if (!busy) return null;
  const route = depuisSaPhrase(items).findLast((item): item is Extract<ChatItem, { kind: 'route' }> => item.kind === 'route');
  return route?.label ?? null;
}

export function ceQuIlFait(items: readonly ChatItem[], attente: string | null): string {
  const outil = depuisSaPhrase(items).findLast((item): item is Extract<ChatItem, { kind: 'tool' }> => item.kind === 'tool' && item.status === 'running');
  return outil?.progress ?? outil?.summary ?? attente ?? 'Un instant.';
}

/** Une mission proposée depuis sa dernière phrase, ou qui lui pose une question. */
export function missionAttend(items: readonly ChatItem[]): boolean {
  const derniere = items.findLast((item): item is Extract<ChatItem, { kind: 'chat_mission' }> => item.kind === 'chat_mission')?.envelope;
  if (derniere?.kind === 'track') return derniere.data.waitingQuestions.length > 0;
  return depuisSaPhrase(items).some((item) => item.kind === 'chat_mission' && item.envelope.kind === 'proposal');
}

const DIT: Record<Moment, string> = { attend: 'Il attend', ecoute: 'Il t’écoute', reflechit: 'Il réfléchit', parle: 'Il parle' };

/** L'appel en plein écran (carte 18b) : la sphère, ce qui se dit, trois boutons. Une carte à valider passe devant. */
export function Appel({ moment, voice, chat, parole, equipe, accordAilleurs, onVoirAccord, onDiscussion, onRaccrocher, enAttente = null, note = null }: {
  moment: Moment;
  voice: UseVoiceResult;
  chat: ReturnType<typeof useChat>;
  /** La réponse parlée est allumée dans les réglages. */
  parole: boolean;
  equipe: string | null;
  /** Le côté développement attend un accord : il est à un clic, l'appel continue. */
  accordAilleurs: boolean;
  onVoirAccord: () => void;
  onDiscussion: () => void;
  onRaccrocher: () => void;
  /** Dite pendant qu'il travaillait : elle part dès qu'il a fini. */
  enAttente?: string | null;
  /** Dite trop tôt : elle ne part pas, et ça se dit. */
  note?: string | null;
}) {
  const appel = voice.appel!;
  const souci = voice.micError ?? voice.voiceError;
  const derniere = depuisSaPhrase(chat.items).findLast((item): item is Extract<ChatItem, { kind: 'assistant' }> => item.kind === 'assistant');
  const phrase = moment === 'parle'
    ? voice.speakingText
    : appel.coupe
      ? 'Il ne t’entend plus.'
      : moment === 'reflechit'
        ? ceQuIlFait(chat.items, chat.waiting)
        : moment === 'ecoute'
          ? voice.liveTranscript || 'Je t’écoute.'
          : !voice.inVoiceConversation
            ? 'Dis « Jarvis » pour reprendre.'
            : !parole && derniere
              ? derniere.text
              : 'Parle quand tu veux.';
  return (
    <section className="nuee-appel" aria-label="Appel avec Jarvis" data-nuee-appel={moment}>
      {equipe ? (
        <p className="nuee-appel-equipe" data-equipe>
          <b>{equipe}</b> <small>travaille</small>
        </p>
      ) : null}
      {chat.confirmation ? (
        <div className="nuee-appel-carte">
          <ConfirmationCard confirmation={chat.confirmation} onRespond={chat.respond} />
          {note ? <p className="nuee-appel-note" aria-live="polite">{note}</p> : null}
        </div>
      ) : (
        <div className="nuee-appel-dit" aria-live="polite">
          <small>{appel.coupe && moment !== 'parle' ? 'Micro coupé' : DIT[moment]}</small>
          <p>{phrase}</p>
          {enAttente ? <p className="nuee-appel-note">Juste après : « {enAttente} »</p> : null}
          {note ? <p className="nuee-appel-note">{note}</p> : null}
          {souci ? <p role="alert">{souci}</p> : null}
          {!parole && !souci ? <p className="nuee-appel-note">Sa voix est coupée (Réglages, Voix) : il répond par écrit.</p> : null}
        </div>
      )}
      {accordAilleurs && !chat.confirmation ? (
        <button type="button" className="nuee-appel-accord" onClick={onVoirAccord}>Le code attend ton accord : voir la carte</button>
      ) : missionAttend(chat.items) && !chat.confirmation ? (
        <button type="button" className="nuee-appel-accord" onClick={onDiscussion}>Une mission attend ta réponse : la voir</button>
      ) : null}
      <div className="nuee-appel-boutons no-drag">
        <button type="button" aria-pressed={appel.coupe} data-appel-micro onClick={() => voice.couperMicro(!appel.coupe)}>
          {appel.coupe ? <MicOff /> : <Mic />} {appel.coupe ? 'Remettre le micro' : 'Micro'}
        </button>
        <button type="button" data-appel-discussion onClick={onDiscussion}>
          <MessageSquare /> Discussion
        </button>
        <button type="button" className="nuee-raccrocher" data-appel-raccrocher onClick={onRaccrocher}>
          <PhoneOff /> Raccrocher
        </button>
      </div>
    </section>
  );
}
