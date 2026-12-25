import { activeOrchestra } from '../agent/orchestra.js';
import { hiddenStep } from '../agent/plan.js';
import type { Settings } from '../settings.js';
import type { ChatDevice, ChatMessage } from '../types.js';

/**
 * La discussion commune au PC, au téléphone et aux enceintes (outils manquants, lot 5a). Allumée tant que
 * le réglage `orchestra.discussionCommune` ne vaut pas `false`, et seulement avec le chef d'orchestre :
 * sans lui, le chat envoie toute la discussion au modèle, sans résumé, et reste celui d'avant.
 */
export function sharedDiscussionOn(settings: Settings): boolean {
  return activeOrchestra(settings) !== null && settings.orchestra?.discussionCommune !== false;
}

/** « PC », « Téléphone », « Siri », « Salon » : la petite étiquette d'un message venu d'ailleurs. */
export function deviceLabel(device: ChatDevice | undefined): string {
  if (!device) return '';
  if (device.kind === 'enceinte') return device.name?.trim() || 'Enceinte';
  return device.kind === 'fenetre' ? 'PC' : device.kind === 'siri' ? 'Siri' : 'Téléphone';
}

/** Ce qu'une discussion montre au téléphone : les phrases et les réponses, pas les appels d'outils ni les étapes d'un plan. */
export function shownMessages(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.filter((message) => (message.role === 'user' || message.role === 'assistant') && message.content.trim() && !hiddenStep(message));
}

/** Repère d'une discussion telle qu'elle est montrée : s'il change, un autre appareil y a parlé. */
export function discussionMark(messages: readonly ChatMessage[]): string {
  const shown = shownMessages(messages);
  const plan = shown.findLast((message) => message.plan)?.plan;
  return `${shown.length}:${shown.at(-1)?.id ?? ''}${plan ? `:${plan.steps.map((step) => step.state[0]).join('')}` : ''}`;
}
