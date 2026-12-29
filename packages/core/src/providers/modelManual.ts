import type { OllamaCodeOptions, OllamaSampling } from './types.js';

/**
 * Ce que la notice de chaque modèle demande (tâche 03v). Un réglage écrit pour un modèle ne vaut pas pour un autre : un
 * modèle absent d'ici garde exactement les réglages d'avant.
 *
 * C'est l'usage qui décide, jamais la phrase : « code » (planifier, écrire, corriger, relire), réflexion allumée ;
 * « parler » (Dylan attend la réponse), réflexion coupée.
 */
export type ModelUsage = 'code' | 'parler';

/** Qwen 4, sous toutes ses étiquettes (« qwen4:35b-a3b », « qwen4-code:latest », « hf.co/unsloth/Qwen4-35B… »). */
export function isQwen4(model: string): boolean {
  return /(?:^|\/)qwen-?4(?![\d.])/i.test(model.trim());
}

/** https://huggingface.co/Qwen/Qwen4-35B-A3B, lue le 29 décembre 2026 ; « high » y est le niveau normal. */
const QWEN4_THINKING: OllamaSampling = { temperature: 1, topP: 0.95, topK: 20, minP: 0, presencePenalty: 0 };
const QWEN4_TALKING: OllamaSampling = { temperature: 0.7, topP: 0.8, topK: 20, minP: 0, presencePenalty: 1.5 };

/** Place gardée pour réfléchir, à chaque réponse, en plus de la réponse elle-même. La notice n'en conseille aucune : à mesurer. */
export const THINK_TOKENS = 16_384;

/** Réglages de requête à ajouter pour ce modèle et cet usage ; vide : rien ne change. */
export function modelManual(model: string, usage: ModelUsage, numCtx = 0): Partial<OllamaCodeOptions> {
  if (!isQwen4(model)) return {};
  if (usage === 'parler') return { think: false, sampling: QWEN4_TALKING };
  return {
    think: 'high',
    sampling: QWEN4_THINKING,
    // Un secours sans réflexion écrit du code ou du JSON : rien n'y décourage de reprendre un mot déjà écrit.
    plainSampling: { ...QWEN4_TALKING, presencePenalty: 0 },
    thinkTokens: numCtx > 0 ? Math.min(THINK_TOKENS, Math.floor(numCtx / 4)) : THINK_TOKENS,
    keepThinking: true,
  };
}
