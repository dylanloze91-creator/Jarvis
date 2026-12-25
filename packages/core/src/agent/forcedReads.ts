/**
 * Lectures faites avant le modèle (21 décembre 2026, banc du cerveau `tests/banc-cerveau`).
 *
 * Avec n'importe quel cerveau, « t'as regardé mes mails ? » recevait « Oui, j'ai vérifié vos
 * derniers mails » sans aucun outil, et « qu'est-ce que tu sais sur moi ? » une question en retour.
 * Pour ces demandes de lecture claires, Jarvis appelle lui-même l'outil de lecture, puis le modèle
 * répond avec le résultat sous les yeux. Seulement des outils de lecture (jamais une écriture,
 * jamais une confirmation), et seulement s'ils sont proposés au modèle pour ce tour.
 */
import { CONTACT_TOOL, contactAsked } from '../google/contacts.js';
import { asksPrinterState, PRINTER_STATE_TOOL } from '../imprimante/demande.js';
import { asksLightState, LIGHT_STATE_TOOL } from '../maison/demande.js';
import { extractKnowledgeIntent } from '../knowledge/intent.js';
import type { DirectOrder } from './directOrders.js';
import { SEND_TO_PHONE_TOOL } from './fileOrders.js';
import { asksClipboardRead } from './pcIntents.js';
import { pathsIn } from './plan.js';
import { asOriginallySaid } from '../pensebete/phrase.js';
import type { ChatMessage } from '../types.js';
import { phoneFileWanted } from './teamIntents.js';
import { NEWS_TOOL, WEATHER_TOOL, newsRequest, weatherFollowUp, weatherRequest } from './webIntents.js';

export interface ForcedRead {
  name: string;
  arguments: Record<string, unknown>;
  /** Seulement si cet outil est proposé aussi : la lecture le prépare (jamais dans le chat sans chef d'orchestre). */
  needs?: string;
  /** Un seul fichier trouvé : ce geste suit tout de suite, avec sa carte, sans repasser par le modèle. */
  then?(content: string): DirectOrder | null;
}

/** « Balance le PDF du devis sur mon tel » : le fichier trouvé, s'il n'y en a qu'un ; sinon au modèle de demander. */
function sendOnlyFile(content: string, request: string): DirectOrder | null {
  // Recherche coupée par son délai : il y en a peut-être d'autres.
  if (/arrêt anticipé/u.test(content)) return null;
  // La première ligne dit combien de résultats, et le dossier de départ : ce n'en est pas un.
  const [path, ...others] = pathsIn(content.replace(/^\d+ résultats? pour .*$/mu, ''));
  // Sans extension : un dossier, l'outil d'envoi ne le prendrait pas.
  if (!path || others.length || !/\.[a-z0-9]{2,5}$/iu.test(path)) return null;
  // « La photo du garage » n'est pas « garage.txt ».
  const said = fold(request);
  if (/\b(?:photos?|foto|images?)\b/u.test(said) && !/\.(?:png|jpe?g|webp|heic|gif|bmp|tiff?)$/iu.test(path)) return null;
  if (/\b(?:pdf|pede ?h?e?f+e?)\b/u.test(said) && !/\.pdf$/iu.test(path)) return null;
  return { team: 'fichiers', tool: SEND_TO_PHONE_TOOL, arguments: { chemin: path }, subject: path.split(/[\\/]/u).at(-1)! };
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

const PROCESS_LIST =
  /\b(?:liste|listes|montre|affiche|donne|dis|regarde|voir|quels?|quelles?|c'est quoi)\b.{0,20}\b(?:progr?am\w*|processus|process|applis?|applications?|logiciels?)\b.{0,12}\b(?:qui )?(?:tourn\w*|sont (?:ouverts?|ouvertes?|lances?|lancees?|actifs?)|en (?:cours|marche|route|execution))\b/;
const WHAT_RUNS =
  /\b(?:qu'est-ce qui|qu'est ce qui|ce qui|c'est quoi qui) (?:tourne sur (?:mon|le|ce) (?:pc|ordi|ordinateur)|(?:bouffe|mange|prend|utilise|consomme|pompe|occupe) (?:toute? |autant de |tant de |le plus de )?(?:ma |la |mon |le |de )?(?:memoire|ram|processeur|cpu|proc))\b/;
/** « Ça rame, qu'est-ce qui bouffe tout ? » : le PC n'est pas nommé, le ralentissement le dit. */
const SLOW_WHY =
  /\b(?:ca|il|le pc|mon pc|l'ordi|mon ordi|l'ordinateur) (?:rame|lag\w*|freeze|est (?:tres |trop |super )?lent)\b.{0,30}\b(?:qu'est-ce qui|qu'est ce qui|c'est quoi qui|quoi) (?:\w+ )?(?:bouffe|mange|prend|consomme|pompe|tourne|ralentit|fait ramer)\b|\b(?:qu'est-ce qui|qu'est ce qui|c'est quoi qui) (?:fait ramer|ralentit) (?:tout|le pc|mon pc|l'ordi|mon ordi|l'ordinateur)\b/;
/** Une action (« ferme les programmes qui tournent »), un fichier ou une question de savoir : le modèle décide. */
const NOT_A_LIST = /\b(?:ferme|fermer|arrete|arreter|tue|coupe|quitte|lance|ouvre|installe|desinstalle|pourquoi|comment|imprimante|imprime|lave|musique|chanson|morceau|video|film|tele|television|cinema|internet|enceinte|minuteurs?|rappels?|missions?)\b/;

/**
 * « Liste-moi les programmes qui tournent », « qu'est-ce qui bouffe ma mémoire ? ». Mesuré le
 * 24 décembre 2026 : `qwen3.5:4b` inventait la liste, pourcentages compris, deux fois sur trois.
 */
export function isProcessListRequest(prompt: string): boolean {
  const text = fold(prompt);
  return Boolean(text) && !NOT_A_LIST.test(text) && (PROCESS_LIST.test(text) || WHAT_RUNS.test(text) || SLOW_WHY.test(text));
}

/**
 * Les trois demandes d'avant `text`, la plus récente en dernier (`weatherFollowUp`). `history` peut
 * finir par `text` lui-même (le message du tour) : il n'est pas compté.
 */
export function requestsBefore(history: readonly ChatMessage[], text: string): string[] {
  const said = history.filter((message) => message.role === 'user').map((message) => message.content);
  if (said.at(-1)?.trim() === text.trim()) said.pop();
  return said.slice(-3);
}

/**
 * Lectures à faire avant le modèle pour ce message, dans l'ordre (liste vide : aucune).
 * `before` : les demandes d'avant (« et à Lille ? » après une question de météo).
 */
export function forcedReadsFor(prompt: string, before: readonly string[] = []): ForcedRead[] {
  const text = prompt.trim();
  if (!text) return [];
  if (isInboxCheck(text)) return [{ name: 'google_gmail_search', arguments: { maxResults: 5 } }];
  const folded = fold(text);
  if (isProcessListRequest(text)) {
    const sortBy = /\b(?:memoire|ram)\b/.test(folded) ? 'memory' : /\b(?:processeur|cpu|proc)\b/.test(folded) ? 'cpu' : null;
    return [{ name: 'list_processes', arguments: sortBy ? { sortBy } : {} }];
  }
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
  // Le presse-papiers, seulement demandé par la phrase. Outil réservé aux équipes du chef d'orchestre : en
  // dernier, le chat sans lui garde ses lectures d'avant.
  if (asksClipboardRead(text)) return [{ name: 'presse_papiers_lire', arguments: {} }];
  // « C'est quoi le numéro de Paul ? » : ses contacts Google, si l'accès est donné. Même règle.
  const contact = contactAsked(text);
  if (contact) return [{ name: CONTACT_TOOL, arguments: { nom: contact } }];
  // « L'imprimante 3D, elle chauffe à combien ? » : son état est lu, le modèle répond avec (lot 4).
  if (asksPrinterState(text)) return [{ name: PRINTER_STATE_TOOL, arguments: {} }];
  // « Dis, les leds elles sont encore allumées ? » : pareil pour les lumières du bureau.
  if (asksLightState(text)) return [{ name: LIGHT_STATE_TOOL, arguments: {} }];
  // « Mets la photo du garage sur mon iPhone » : le fichier est cherché d'abord. Mesure du 25 décembre
  // 2026 : le modèle demandait son nom exact, deux fois sur trois. Peu profond : une seconde, pas quinze.
  const file = phoneFileWanted(text);
  if (file) return [{ name: 'search_files', arguments: { query: asOriginallySaid(text, file), maxDepth: 3, maxResults: 10 }, needs: SEND_TO_PHONE_TOOL, then: (content) => sendOnlyFile(content, text) }];
  // « Cherche mon fichier budget et lis-le » (lot 5a) : l'étape « lis-le » porte le chemin trouvé. Le modèle
  // l'ouvrait à l'écran, à chaque passage. Un PDF reste au modèle, qui lit ceux que Jarvis a indexés.
  const read = /^lis(?:[- ]moi)? « ([a-z]:\\[^»]+?) »(?: s['’]il te pla[iî]t| stp)?[ .!]*$/iu.exec(text)?.[1];
  if (read && !/\.pdf$/iu.test(read)) return [{ name: 'read_file', arguments: { path: read }, needs: 'fichier_ouvrir' }];
  // La météo : même règle. L'outil relit le jour et le lieu dans la phrase ; la ville est rappelée pour la carte.
  const weather = weatherRequest(text);
  if (weather) return [{ name: WEATHER_TOOL, arguments: weather.city ? { ville: weather.city } : {} }];
  const followUp = weatherFollowUp(text, before);
  if (followUp) {
    return [{ name: WEATHER_TOOL, arguments: { ...(followUp.city ? { ville: followUp.city } : {}), ...(followUp.day ? { jour: followUp.day } : {}) } }];
  }
  // Les titres dits autrement que ce que connaît la recherche d'actualité, qui garde la main (`agent.ts`).
  const news = newsRequest(text);
  if (news) return [{ name: NEWS_TOOL, arguments: news.subject ? { sujet: news.subject } : {} }];
  return [];
}
