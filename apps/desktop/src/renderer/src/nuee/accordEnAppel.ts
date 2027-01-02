import { useEffect, useRef, useState } from 'react';
import type { PendingConfirmation } from '@/hooks/useChat';
import type { UseVoiceResult } from '@/voice/useVoice';
import { phraseAccord } from '../../../shared/accordEnAppel';

type Carte = Pick<PendingConfirmation, 'requestId' | 'toolName'>;

/**
 * Pendant un appel, une carte qui attend son accord se dit à voix haute (décision de Dylan, 2 janvier). Une fois par carte ;
 * s'il parle, ou si Jarvis parle, la phrase attend. Répondue entre-temps, elle ne se dit plus. Accepter reste un clic.
 */
export function useAccordEnAppel(voice: Pick<UseVoiceResult, 'appel' | 'entend' | 'speakingText' | 'direAccord'>, carte: Carte | null): void {
  const [carteCode, setCarteCode] = useState<Carte | null>(null);
  useEffect(
    () =>
      window.jarvis.developer.onEvent(({ confirmation }) =>
        setCarteCode((avant) => (avant?.requestId === confirmation?.requestId ? avant : confirmation && { requestId: confirmation.requestId, toolName: confirmation.toolName })),
      ),
    [],
  );
  const dites = useRef(new Set<string>());
  const enAppel = voice.appel !== null;
  const libre = enAppel && !voice.entend && voice.speakingText === null;
  const aDire = [carte, carteCode].find((une) => une && !dites.current.has(une.requestId)) ?? null;
  useEffect(() => {
    if (libre && aDire && voice.direAccord(phraseAccord(aDire.toolName))) dites.current.add(aDire.requestId);
  }, [libre, aDire?.requestId]);
}
