import type { OllamaCodeOptions } from '../providers/types.js';
import { ficheDe } from './fiches.js';
import { saitReflechir } from './savoirFaire.js';

/**
 * Ce que la notice de chaque modèle demande (tâche 03v). Un réglage écrit pour un modèle ne vaut pas pour un autre : un
 * modèle sans fiche (`fiches.ts`) garde exactement les réglages d'avant.
 *
 * C'est l'usage qui décide, jamais la phrase : « code » (planifier, écrire, corriger, relire), réflexion allumée ;
 * « parler » (Dylan attend la réponse), réflexion coupée.
 */
export type ModelUsage = 'code' | 'parler';

/** Place gardée pour réfléchir, à chaque réponse, en plus de la réponse elle-même. La notice n'en conseille aucune : à mesurer. */
export const THINK_TOKENS = 16_384;

/** Réglages de requête à ajouter pour ce modèle et cet usage ; vide : rien ne change. */
export function modelManual(model: string, usage: ModelUsage, numCtx = 0): Partial<OllamaCodeOptions> {
  const notice = ficheDe(model)?.notice;
  // Sans notice : seule la réflexion est coupée pour parler, si le modèle en a une.
  if (!notice) return usage === 'parler' && saitReflechir(model) ? { think: false } : {};
  if (usage === 'parler') return { think: false, sampling: notice.parler };
  return {
    think: 'high',
    sampling: notice.reflechir,
    // Un secours sans réflexion écrit du code ou du JSON : rien n'y décourage de reprendre un mot déjà écrit.
    plainSampling: { ...notice.parler, presencePenalty: 0 },
    thinkTokens: numCtx > 0 ? Math.min(THINK_TOKENS, Math.floor(numCtx / 4)) : THINK_TOKENS,
    keepThinking: true,
  };
}
