/**
 * Bases du quotidien — ce qui relie les outils (`taches_*`, `rappels_*`, `carnet_*`) au reste :
 * reconnaître un tour qui parle de listes, de rappels ou de notes (pour ne proposer ces outils que
 * là, sans chef d'orchestre), et la consigne donnée au modèle ce tour-là.
 */
import type { ChatMessage } from '../types.js';
import { toPhrase, trimRequest } from './phrase.js';

export const PENSEBETE_TOOL_PREFIXES = ['taches_', 'rappels_', 'carnet_'] as const;

export function isPenseBeteToolName(name: string): boolean {
  return PENSEBETE_TOOL_PREFIXES.some((prefix) => name.startsWith(prefix));
}

const VOCABULARY = [
  /\b(?:ma|sur ma|a ma|dans ma) (?:liste|todo|to do list)\b/,
  /\bmes (?:taches|listes|choses a faire|trucs a faire)\b/,
  /\b(?:liste de courses|liste de choses a faire|(?:des |de |plein de |tas de )?(?:choses|trucs) a faire)\b/,
  /\bpense bete\b/,
  /\b(?:rap+el+e[sz]?|rap+el) (?:moi|nous|le moi)\b/,
  /\bme (?:le )?rap+el+er\b/,
  /\bfai[st] (?:moi|nous) (?:y )?penser\b/,
  /\bme (?:faire|fai[st]) penser\b/,
  /\bpreviens moi (?:dans|a|vers|demain)\b/,
  /\b(?:un|mon|mes|des) rappels?\b/,
  /\b(?:minuteurs?|minuteries?|compte a rebours)\b/,
  /\b(?:un|mon|le) (?:timer|chrono|chronometre)\b/,
  /\b(?:reveille moi|reveil moi|me reveiller)\b/,
  /\b(?:un|mon|mes) reveils?\b/,
  /\b(?:une|mon) alarme\b/,
  /\b(?:ma|mon|la|le) prochaine? (?:alarme|reveil|rappel|minuteur|minuterie)\b/,
  /\b(?:mes|dans mes) notes\b/,
  /\bma note\b/,
  /\bmon carnet\b/,
  /^(?:me |m )?note[rsz]?\b/,
  /\b(?:prends?|prendre) (?:en |des |une |bonne )?notes?\b/,
  /\b(?:a|me|te faire) noter\b/,
  /\bque tu (?:me |m )?(?:notes?|rap+el+es?)\b/,
  /\bnoter (?:un truc|quelque chose|ca|cela|une idee|un mot)\b/,
  /\b(?:j ai|t as|tu as|on a) note\b/,
  /\b(?:ecri[st]?|ecrire|fai[st]|faire|cree[rsz]?) (?:moi )?une note\b/,
  /\b(?:il )?(?:faut|faudrait|faudra) (?:pas |vraiment )?que j(?:e)? (?:n )?(?:pense|oublie pas|me rappelle)\b/,
  /\bje (?:dois|devrais) (?:pas oublier|penser a|me rappeler)\b/,
];

const NOT_OURS =
  /\bplaylists?\b|\bbloc notes?\b|\bnotepad\b|\b(?:ta|la) memoire\b|\bnotes? de (?:frais|musique)\b|\bliste des? (?:processus|fichiers?|dossiers?|applications?)\b|\b(?:python|javascript|typescript|fonction|script|programme|code)\b|^(?:c est quoi|qu est ce qu un|qu est ce qu une|comment marche|comment fonctionne)\b/;

/** « Rappelle-moi le nom de… », « rappelle-moi ce que tu sais… » : une question, pas un rappel à poser. */
const RECALL =
  /^(?:rap+el+e[sz]?|rap+el|redis|redit) (?:moi|nous) (?:ce que|ce qu|ce qui|qui|quel|quelle|quels|quelles|comment|ou|pourquoi|combien|le nom|la date|l adresse|le numero|le mot de passe|si|un peu|deja|mes|mon|ma|tes|ton|ta|notre|nos)\b/;
const OURS_AFTER_RECALL = /\b(?:listes?|todo|taches|choses a faire|trucs a faire|notes?|carnet|pense bete|rappels?|minuteurs?|minuteries?|reveils?|alarmes?)\b/;
const MOMENT = /\b(?:dans \d|dans (?:un|une|deux|trois|quatre|cinq|six|dix|quinze|vingt|trente)\b|a \d{1,2} ?h|a midi|a minuit)/;

/** La phrase parle-t-elle de listes de choses à faire, de rappels, de minuteurs, de réveils ou de notes ? */
export function looksLikePenseBeteIntent(text: string): boolean {
  const plain = trimRequest(toPhrase(text)).text;
  if (!plain || NOT_OURS.test(plain)) return false;
  if (RECALL.test(plain) && !OURS_AFTER_RECALL.test(plain) && !MOMENT.test(plain)) return false;
  return VOCABULARY.some((pattern) => pattern.test(plain));
}

/** Un outil du quotidien a servi dans les deux derniers échanges : le tour suivant peut en être la suite. */
export function recentlyUsedPenseBeteTools(history: readonly ChatMessage[]): boolean {
  let turns = 0;
  for (let i = history.length - 2; i >= 0 && turns < 2; i -= 1) {
    const message = history[i];
    if (!message) continue;
    if (message.role === 'user') turns += 1;
    if (message.role === 'tool' && message.toolName && isPenseBeteToolName(message.toolName)) return true;
  }
  return false;
}

/** Consigne du tour quand ces outils sont proposés (chat sans chef d'orchestre). */
export function pensebeteTurnPrompt(): string {
  return [
    "Pour CETTE demande, tu tiens les listes de choses à faire (taches_*), les rappels, minuteurs et réveils (rappels_*) et le carnet de notes (carnet_*).",
    "Tu peux toujours le faire : ne dis jamais que tu ne peux pas noter, rappeler, minuter ou ajouter à une liste. Appelle l'outil le plus proche de la demande.",
    "Pour un rappel, donne le moment dans « quand », tel que l'utilisateur l'a dit (« dans une heure », « demain à 8 h »). S'il manque le moment ou le texte, pose une seule question courte.",
    "Réponds avec le résultat de l'outil, en une phrase. Ne dis jamais « c'est noté » sans avoir appelé l'outil.",
  ].join(' ');
}
