import type { AtelierEtat, Settings } from '@jarvis/core';
import { activeOrchestra, isLongText, lireCommande, lireDemandeNuit, lireIdeeDictee, lireOrdreDepense, lirePhraseEquipe, lirePoint, pourAtelier, shouldOpenDeveloperPanelForChatInput } from '@jarvis/core';

/** Ce que la discussion affiche, réduit à ce que l'atelier relit (qui parle, pièce à l'écran). */
export type MessagesAtelier = readonly { role: string; atelier?: AtelierEtat }[];

/**
 * Carte 11a : « ajoute ça aux tâches : un bouton rouge », « dis au senior de corriger le test » parlent à l'équipe, et
 * « note une idée : … » à la boîte à idées (09e).
 * La discussion les lit (avec le chef d'orchestre seulement) ; « ma réponse… » et « dis-leur que… » y sont aussi, la
 * fenêtre ne sachant pas si une question de l'équipe est posée.
 */
function pourEquipe(text: string, settings: Settings): boolean {
  if (!activeOrchestra(settings)) return false;
  if (lirePhraseEquipe(text) || (!isLongText(text) && lireIdeeDictee(text))) return true;
  const reponse = lirePhraseEquipe(text, { question: true });
  return (reponse?.sorte === 'reponse' || reponse?.sorte === 'douteuse') && reponse.sens === 'autre';
}

/**
 * Décision d’envoi depuis la discussion unifiée (5.0.69 point 5).
 * `atelier` (Jarvis Test seulement) : la discussion vue par l'atelier. Une demande de pièce ou un
 * changement de la pièce à l'écran (« fais une fenêtre pour l'écran sur le dessus ») part à la
 * discussion, jamais au panneau Développeur. Absent (Jarvis Live) : la décision d'avant.
 */
export function unifiedChatSubmitTarget(
  text: string,
  settings: Settings | null,
  atelier?: MessagesAtelier | null,
): 'developer' | 'chat' {
  if (!settings) return 'chat';
  if (atelier && pourAtelier(text, atelier)) return 'chat';
  // Cartes 15b et 15f — « change la commande de Camille », « exporte mes dépenses » : ses comptes, pas du code à écrire.
  if (lireCommande(text, new Date()) || lireOrdreDepense(text)) return 'chat';
  if (pourEquipe(text, settings)) return 'chat';
  // Carte 15a — « fais le point sur le jeu Pong » : une question sur un projet, pas du code à écrire.
  if (lirePoint(text)) return 'chat';
  // Carte 15c — « creuse l'idée d'une application de recettes cette nuit ».
  if (activeOrchestra(settings) && lireDemandeNuit(text)) return 'chat';
  if (shouldOpenDeveloperPanelForChatInput(text, settings)) return 'developer';
  return 'chat';
}

/** Les éléments de la discussion affichée → messages pour l'atelier (la pièce suit la réponse). */
export function messagesPourAtelier(items: readonly { kind: string; etat?: AtelierEtat }[]): MessagesAtelier {
  const messages: { role: string; atelier?: AtelierEtat }[] = [];
  for (const item of items) {
    if (item.kind === 'user') messages.push({ role: 'user' });
    else if (item.kind === 'assistant') messages.push({ role: 'assistant' });
    else if (item.kind === 'atelier' && item.etat) messages.push({ role: 'assistant', atelier: item.etat });
  }
  return messages;
}
