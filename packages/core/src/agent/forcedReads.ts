/**
 * Lectures faites avant le modèle (21 décembre 2026, banc du cerveau `tests/banc-cerveau`).
 *
 * Avec n'importe quel cerveau, « t'as regardé mes mails ? » recevait « Oui, j'ai vérifié vos
 * derniers mails » sans aucun outil, et « qu'est-ce que tu sais sur moi ? » une question en retour.
 * Pour ces demandes de lecture claires, Jarvis appelle lui-même l'outil de lecture, puis le modèle
 * répond avec le résultat sous les yeux. Seulement des outils de lecture (jamais une écriture,
 * jamais une confirmation), et seulement s'ils sont proposés au modèle pour ce tour.
 */
import { extractKnowledgeIntent } from '../knowledge/intent.js';

export interface ForcedRead {
  name: string;
  arguments: Record<string, unknown>;
}

function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const INBOX = /\b(?:mes (?:e-?)?mails?|mes courriels?|mes messages gmail|ma boite (?:mail|gmail|de reception|aux lettres)|(?:des |de )?nouveaux? (?:e-?)?mails?|mon gmail)\b/;
/** Une écriture, une recherche précise ou un autre service : le modèle décide seul. */
const NOT_INBOX_ONLY =
  /\b(?:envoie|envoyer|ecris|ecrire|redige|rediger|reponds?|repondre|brouillon|transfere|supprime|efface|archive|marque|de|du|d'|des? la part|sur|concernant|a propos|avec|pour|agenda|calendrier|rendez-vous|drive|docs?|sheets?|et|puis)\b/;

/** « t'as regardé mes mails ? », « j'ai des nouveaux mails ? », « lis mes mails » : la boîte de réception. */
export function isInboxCheck(prompt: string): boolean {
  const text = fold(prompt);
  if (!text || !INBOX.test(text)) return false;
  // « des nouveaux mails » : le « des » de l'article n'est pas une précision.
  const rest = text.replace(/\b(?:des|de) nouveaux? (?:e-?)?mails?\b/g, 'nouveaux mails');
  return !NOT_INBOX_ONLY.test(rest);
}

const ABOUT_ME = /\b(?:qu'est-ce que|qu'est ce que|que|ce que|quoi) (?:tu (?:sais|connais)|sais-tu|connais-tu)(?: deja)? (?:de|sur) moi\b|\btu sais quoi (?:de|sur) moi\b/;

/** Lectures à faire avant le modèle pour ce message, dans l'ordre (liste vide : aucune). */
export function forcedReadsFor(prompt: string): ForcedRead[] {
  const text = prompt.trim();
  if (!text) return [];
  if (isInboxCheck(text)) return [{ name: 'google_gmail_search', arguments: { maxResults: 5 } }];
  const folded = fold(text);
  if (ABOUT_ME.test(folded)) {
    return [
      { name: 'get_jarvis_personalization', arguments: {} },
      { name: 'search_jarvis_memory', arguments: { query: 'préférences et informations sur l’utilisateur', limit: 6 } },
    ];
  }
  const knowledge = extractKnowledgeIntent(text);
  if (knowledge && (knowledge.tool === 'search_jarvis_memory' || knowledge.tool === 'get_jarvis_memory_stats')) {
    return [{ name: knowledge.tool, arguments: knowledge.args }];
  }
  return [];
}
