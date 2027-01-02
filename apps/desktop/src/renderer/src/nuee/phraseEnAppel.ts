import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatItem, useChat } from '@/hooks/useChat';

/**
 * Pendant un appel (carte 18b), ce qui est dit alors que Jarvis travaille.
 * - « Stop », « annule » : arrête tout de suite, comme le bouton.
 * - « Oui vas-y », « la deuxième » : une réponse ne vaut que pour une question déjà entendue. Elle n'est jamais gardée.
 * - Une carte attend son accord : on n'y répond qu'en cliquant, rien n'est gardé derrière.
 * - Le reste part dès qu'il a fini, sauf s'il vient de poser une question : ce serait pris pour la réponse.
 */
export type Suite = { fait: 'arreter' } | { fait: 'garder' } | { fait: 'laisser'; note: string };

const FIN = String.raw`(?:[\s,]+(?:jarvis|merci|s['’]il te pla[iî]t|stp|tout|ça|ca|là|tout de suite|maintenant|stop|arr[êe]te|annule|euh))*[\s.!…]*$`;
const ARRET = new RegExp(String.raw`^(?:(?:non|oh|jarvis|attends|euh|ok|bon)[\s,]+)*(?:stop|arr[êe]te(?:[- ]toi)?|annule|laisse tomber|laisse|tais[- ]toi|c['’]est bon arr[êe]te)${FIN}`, 'iu');
const REPONSE = /^(?:(?:euh|ben|bah|bon|ah|et|jarvis|alors)[\s,]+)*(?:oui|ouais|ouai|non|nan|ok|okay|si|yes|d['’]accord|vas[- ]y|allez|go|c['’]est (?:ça|ca|bon)|exact\p{L}*|voilà|parfait|je veux bien|confirme|je confirme|fais[- ](?:le|la)|lance[- ](?:le|la)|envoie[- ](?:le|la)|(?:celui|celle|ceux|celles)[- ](?:là|ci)|(?:la|le) (?:premi[eè]re?|deuxi[eè]me|seconde?|troisi[eè]me|derni[eè]re?)|(?:les|tous les) deux|aucune?|plus tard|pas maintenant)(?![\p{L}])/iu;

const CARTE_ATTEND = 'Une carte attend ton accord : réponds dessus, puis redis-moi le reste.';

export const demandeArret = (dit: string): boolean => ARRET.test(dit.trim());

export function pendantQuIlTravaille(dit: string, carte: boolean): Suite {
  if (demandeArret(dit)) return { fait: 'arreter' };
  if (carte) return { fait: 'laisser', note: CARTE_ATTEND };
  if (REPONSE.test(dit.trim())) return { fait: 'laisser', note: `« ${dit} » : dit avant la fin, je n’en tiens pas compte.` };
  return { fait: 'garder' };
}

/** Il vient de demander quelque chose : une phrase dite avant ne doit pas lui servir de réponse. */
export function vientDeDemander(items: readonly ChatItem[]): boolean {
  const depuis = items.slice(items.findLastIndex((item) => item.kind === 'user') + 1);
  const dite = depuis.findLast((item): item is Extract<ChatItem, { kind: 'assistant' }> => item.kind === 'assistant')?.text ?? '';
  return /\?["»”)\s]*$/u.test(dite.split(/\n\n+Sources/u)[0]!.trimEnd()) || depuis.some((item) => item.kind === 'chat_mission' && (item.envelope.kind === 'proposal' || (item.envelope.kind === 'track' && item.envelope.data.waitingQuestions.length > 0)));
}

/** `true` : la phrase est prise ici, elle ne part pas tout de suite. */
export function usePhraseEnAppel({ enAppel, chat, envoyer, arrete, accordCode = null }: {
  enAppel: boolean;
  chat: Pick<ReturnType<typeof useChat>, 'busy' | 'confirmation' | 'items' | 'cancel'>;
  envoyer: (dit: string) => void;
  /** Le tour est arrêté : le micro réécoute. */
  arrete: () => void;
  /** Jarvis vient de dire qu'une carte du côté développement attend (`useAccordEnAppel`). */
  accordCode?: { refuser: () => void } | null;
}): { prendre: (dit: string) => boolean; stop: () => void; apres: string | null; note: string | null } {
  const [apres, setApres] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const vu = useRef({ enAppel, chat, envoyer, arrete, accordCode });
  vu.current = { enAppel, chat, envoyer, arrete, accordCode };
  const arreter = useCallback((): void => {
    setApres(null);
    vu.current.chat.cancel();
    vu.current.arrete();
  }, []);
  /** « Stop », « tais-toi » reconnus par la voix elle-même : même effet que le bouton, quels que soient les mots dits. */
  const stop = useCallback((): void => {
    setNote(null);
    if (!vu.current.enAppel) return;
    vu.current.accordCode?.refuser();
    if (vu.current.chat.busy) arreter();
  }, []);
  const prendre = useCallback((dit: string): boolean => {
    const { enAppel: ouvert, chat: ici, accordCode: code } = vu.current;
    setNote(null);
    if (ouvert && code && demandeArret(dit)) code.refuser();
    if (ouvert && code && !ici.busy && (demandeArret(dit) || REPONSE.test(dit.trim()))) {
      if (!demandeArret(dit)) setNote(CARTE_ATTEND);
      vu.current.arrete();
      return true;
    }
    if (!ouvert || !ici.busy) return false;
    const suite = pendantQuIlTravaille(dit, ici.confirmation !== null);
    if (suite.fait === 'garder') setApres((avant) => (avant ? `${avant} ${dit}` : dit));
    else if (suite.fait === 'laisser') setNote(suite.note);
    else arreter();
    return true;
  }, []);
  useEffect(() => {
    if (!enAppel) {
      setApres(null);
      setNote(null);
      return;
    }
    if (!apres || chat.busy) return;
    setApres(null);
    if (vientDeDemander(chat.items)) setNote(`Je t’ai posé une question entre-temps : redis-moi après « ${apres} ».`);
    else vu.current.envoyer(apres);
  }, [enAppel, apres, chat.busy, chat.items]);
  return { prendre, stop, apres, note };
}
