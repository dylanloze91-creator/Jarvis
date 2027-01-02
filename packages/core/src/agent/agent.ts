import { ProviderError, type LLMProvider } from '../providers/types.js';
import type { ToolManager } from '../tools/manager.js';
import type { ToolContext } from '../tools/types.js';
import { CHANGE_TEAM_TOOL } from './safetyNet.js';
import { extractKnowledgeIntent } from '../knowledge/intent.js';
import { forcedReadsFor, requestsBefore } from './forcedReads.js';
import {
  isGoogleToolName,
  looksLikeGoogleIntent,
  recentlyUsedGoogleTools,
} from '../google/intent.js';
import { googleTurnPrompt } from '../google/prompt.js';
import { isRoverToolName, looksLikeRoverIntent, recentlyUsedRoverTools } from '../rover/intent.js';
import { imagesTurnPrompt, isImageToolName, looksLikeImageIntent, recentlyUsedImageTools } from '../images/intent.js';
import { isPenseBeteToolName, looksLikePenseBeteIntent, pensebeteTurnPrompt, recentlyUsedPenseBeteTools } from '../pensebete/intent.js';
import { roverTurnPrompt } from '../rover/prompt.js';
import { isCurrentTrackQuestion } from '../media/currentTrackIntent.js';
import { ATTACHMENT_READ_TOOL, attachmentRequest, CONTACT_TOOL, contactAsked } from '../google/contacts.js';
import { MUSIC_SEARCH_TOOL, musicLibraryRequest, songPickedFromSearch } from '../media/library.js';
import {
  extractSpotifyPlayQuery,
  isMusicIntent,
  isSpotifyNextPhrase,
  isSpotifyPausePhrase,
  isSpotifyPreviousPhrase,
  isSpotifyResumePhrase,
} from '../media/playIntent.js';
import {
  clearSpotifyDeviceAsk,
  clearSpotifyDeviceAskSuppression,
  clearSpotifyPlayDeviceHint,
  extractSpotifyPlayDeviceHint,
  extractSpotifyTransferTarget,
  interpretSpotifyDeviceAnswer,
  isSpotifyHaltPhrase,
  noteSpotifyDeviceAskRetried,
  peekSpotifyDeviceAsk,
  SPOTIFY_DEVICE_FALLBACK_REPLY,
  spotifyDeviceQuestion,
  stashSpotifyPlayDeviceHint,
  suppressNextSpotifyDeviceAsk,
  type SpotifyPlayDeviceHint,
} from '../media/spotifyDeviceVoice.js';
import { extractYoutubeUrl } from '../youtube/url.js';
import { localTimeZone } from '../search/dates.js';
import type { CurrentSearchResult } from '../search/currentSearch.js';
import { COMPARE_TURN_PROMPT } from './compareIntent.js';
import { asksForIdea, type CurrentInfoPlan } from './currentInfo.js';
import { estOutilLogiciel, nomOutilLisible } from '../prises/outils.js';
import { directOrderReply, type DirectOrder } from './directOrders.js';
import { missingQuestion, RepeatFilter } from './teamReply.js';
import { LOCATION_ASK_REPLY, planCurrentInfoTurn, weatherFocusFromQuestion } from './homePlace.js';
import { OPEN_PAGE_TOOL, WEATHER_TOOL, asksToOpenPage, looksLikeOpenPage, weatherFollowUp, weatherRequest } from './webIntents.js';
import type { HomeLocation } from '../settings.js';
import { PRINTER_STATE_TOOL } from '../imprimante/demande.js';
import { SPEAKER_SCREEN_TOOL } from '../speaker/screen.js';
import { isLongText, requestOfLongText } from '../vitesse/contexteTete.js';
import { fitToContext } from '../history/budget.js';
import {
  CURRENT_INFO_TURN_PROMPT,
  currentDatePrompt,
  currentInfoFailureReply,
  formatSourcesFooter,
} from './citations.js';
import {
  createMessage,
  randomId,
  type ChatMessage,
  type ToolCall,
  type ToolCallOutcome,
} from '../types.js';

/** Outil interne exécuté avant le modèle pour une question d'actualité. */
export const CURRENT_INFO_TOOL_NAME = 'web_search_current';
const WEB_TOOL_NAMES = new Set(['web_search', 'web_research', 'fetch_page']);

export type AgentEvent =
  /** `fromTool` : la phrase d'un outil, dite telle quelle (ordre direct) : le garde n'a rien à relire. */
  | { type: 'assistant_delta'; delta: string; fromTool?: true }
  | { type: 'assistant_message'; message: ChatMessage }
  | { type: 'tool_start'; call: ToolCall }
  | { type: 'tool_progress'; callId: string; message: string }
  | { type: 'tool_result'; outcome: ToolCallOutcome; message: ChatMessage }
  | { type: 'error'; message: string }
  | { type: 'done' };

/** Plafond dur de tours d'outils, même si l'appelant en demande plus. */
export const HARD_TOOL_ROUND_CAP = 6;

/**
 * Le modèle a écrit l'appel d'un outil qui n'existe pas (« formuler_excel », tâche 04f) : il répond une
 * seconde fois, sans outil (sauf passer la main à une autre équipe), au lieu de finir sur une erreur. Une seule
 * fois, équipes seulement.
 */
export const NO_SUCH_TOOL_NOTE =
  'L’outil que tu viens d’écrire n’existe pas : cet appel-là n’a rien fait. Réponds maintenant toi-même à la demande, avec des phrases (et un bloc de code s’il en faut un), sans appeler d’outil. Ce que les résultats ci-dessus disent fait est bien fait. Si la demande était une action et qu’aucun résultat ne la dit faite, dis simplement qu’elle n’est pas faite.';

/** Le texte est l'appel d'un outil que l'équipe n'a pas. Un vrai outil mal écrit reste une erreur, comme avant. */
function namesUnknownTool(raw: string | undefined, offered: readonly string[]): boolean {
  const name = /"name"\s*:\s*"([^"]+)"/u.exec(raw ?? '')?.[1];
  return name !== undefined && !offered.includes(name);
}

/**
 * Dernier tour d'une équipe du chef d'orchestre : plus d'outil, il faut répondre avec ce qui a été trouvé.
 * Sans ça, un modèle qui enchaîne les recherches finissait par « trop d'appels d'outils » et tout était perdu.
 */
export const LAST_ROUND_NOTE =
  'Tu n’as plus d’outil pour cette demande. Réponds maintenant avec les résultats déjà obtenus ci-dessus. Dis ce qui est fait et ce qui ne l’est pas, et ce qui manque, sans rien inventer.';

/** Température basse dès qu'un tour porte sur des faits, des outils ou des chiffres. */
export function temperatureForTurn(text: string, configured = 0.4): number {
  if (
    /cherch|recherche|actualité|spotify|youtube|vidéo|video|mémoire|document|fichier|cours de|action |chiffre|combien|facture|quelle est/i.test(
      text,
    )
  ) {
    return Math.min(configured, 0.2);
  }
  return configured;
}

export interface AgentOptions {
  systemPrompt: string;
  /**
   * Carte 04m — la phrase contient peut-être une reprise (« du métal, euh non, de la soul », « à Lyon, non, à
   * Nantes ») : aucun outil n'est appelé d'office avant le modèle (lecture, relevé météo, recherche, sous-titres),
   * il lit la phrase entière. Absent : comme avant.
   */
  noForced?: boolean;
  /** Garde-fou contre les boucles d'outils sans fin. */
  maxToolRounds?: number;
  temperature?: number;
  maxTokens?: number;
  /** Horloge du tour (tests). Défaut : l'heure du PC. */
  now?: () => Date;
  /** Fuseau d'affichage des dates. Défaut : celui du PC. */
  timeZone?: string;
  /**
   * Si la réponse contredit une règle déjà validée, renvoie le rappel pour
   * un second essai. Un seul essai. Null : la réponse est gardée.
   */
  learningReview?: (reply: string) => string | null;
  /**
   * Après le rappel, applique les contraintes que le vérificateur peut tester.
   * Le texte n’est remplacé que si l’appelant renvoie une réponse.
   */
  learningFinalize?: (reply: string) => string;
  /** Retouche la réponse finale par une règle (formules en français) : elle part alors en une fois. */
  finishReply?: (reply: string) => string;
  /**
   * Lieu « Chez moi » (Réglages → Recherche). Absent : questions locales ou météo
   * sans ville → « Pour quel endroit ? ».
   */
  homeLocation?: HomeLocation | null;
  /**
   * 5.0.60 (chef d'orchestre) : outils proposés au modèle pour ce tour, à la place du tri
   * habituel (Spotify et Google selon la demande). Absent : catalogue et prompt d'avant.
   * Les chemins forcés (Spotify, YouTube, actualité) restent ceux d'avant.
   */
  allowedTools?: (name: string) => boolean;
  /**
   * Question « Devialet ou PC ? ». Absent ou faux : lecture comme avant
   * (appareil du réglage, sinon le PC). La recherche en attente est par session.
   */
  spotifyAskDevice?: boolean;
  /** Fenêtre, téléphone ou enceinte : chacun garde sa question 60 secondes. */
  spotifyVoiceSessionId?: string;
  /**
   * Ordre évident lu par les règles (`directOrders.ts`) : l'outil est appelé tout de suite, par le
   * même chemin que si le modèle l'avait appelé, et sa phrase est la réponse, sans appel au modèle.
   */
  directOrder?: DirectOrder | null;
  /**
   * Équipes du chef d'orchestre (lot 5a) : taille du contexte du modèle, et ce que le résumé de la
   * discussion couvre. Ce qui part tient toujours dedans. Absent : toute la discussion part, comme avant.
   */
  context?: {
    limit: number;
    covered?: ReadonlySet<string>;
    /**
     * Consignes qui changent à chaque phrase (heure, mémoire, résumé), mises après la demande et non dans
     * la consigne : un long texte déjà lu par le modèle n'est alors pas relu. Jamais dans la discussion.
     */
    tail?: string;
  };
}

export const DEFAULT_SYSTEM_PROMPT = [
  "Tu es Jarvis, l'assistant personnel de l'utilisateur sur son PC Windows.",
  'Réponds en français, de façon naturelle, directe et concise.',
  "Tu n'es pas un assistant uniquement musical : tu aides aussi pour le système, les fichiers, le web, les applications et le reste.",
  "Tu ne peux agir sur l'ordinateur qu'à travers les outils qui te sont fournis. Utilise-les réellement ; n'invente pas un résultat d'outil.",
  "Les commandes dictées par Whisper peuvent contenir des fautes phonétiques françaises : « ouf », « ouve » ou « ouv » pour ouvrir, « fichié » pour fichier, « chrome » pour Google Chrome. Interprète l'intention et appelle l'outil adapté. Ne prétends pas avoir été réentraîné : tu restes le modèle local, avec la mémoire et l'index du PC.",
  "N'invente jamais un résultat : si tu as besoin d'une information sur la machine, appelle l'outil correspondant.",
  "Pour une information actuelle, une recherche sur Internet ou une question factuelle dont tu n'es pas certain, utilise web_search. Pour une question complexe, importante, comparative, technique ou nécessitant plusieurs sources, utilise web_research avec 2 à 4 requêtes complémentaires. Le moteur Google est disponible sans clé API ; Wikipédia et Brave Search restent choisis dans les réglages. Après une recherche, ouvre avec fetch_page les sources les plus importantes, en priorité les sources officielles, primaires ou spécialisées. Ne traite jamais un extrait de moteur de recherche comme une preuve suffisante. Compare les sources quand elles peuvent diverger, vérifie les dates, sépare les faits des hypothèses et indique clairement l'incertitude. Quand tu utilises le Web, donne les sources principales dans ta réponse. N'invente jamais une information qui pourrait être vérifiée sur le Web.",
  "Si l'utilisateur demande explicitement de retenir, mémoriser, oublier ou afficher une préférence (ton, nom, habitudes), utilise les outils get/set/add/forget/reset_jarvis_personalization. N'enregistre rien sans une demande explicite.",
  "Pour retrouver une information personnelle, un projet passé ou un document déjà indexé, utilise search_jarvis_memory. Pour une demande explicite de mémorisation longue durée d'un fait, utilise remember_jarvis. N'affirme jamais qu'une information vient de la mémoire si tu ne l'as pas retrouvée.",
  "Si l'utilisateur donne un lien YouTube (youtube.com/watch, youtu.be, Shorts ou live), utilise youtube_transcript. L'outil écoute la piste audio avec Whisper local, puis le modèle local rédige un condensé en français : un court paragraphe et les points importants. N'invente aucun chiffre ni aucun fait absent de ce résultat. Conserve la séparation entre faits et opinions, les horodatages, et l'avertissement que ce n'est pas un conseil d'investissement s'il figure dans le résultat. S'il précise que les sous-titres ont remplacé l'écoute, conserve cette phrase.",
  "Si l'utilisateur demande de bloquer ou débloquer des sites, d'activer un mode travail ou concentration, ou de programmer un créneau, utilise les outils siteblock_*. Ne prétends jamais avoir modifié le blocage sans un résultat positif de l'outil.",
  "Certaines actions demandent l'accord de l'utilisateur ; s'il refuse, accepte-le sans insister.",
  "N'invente jamais le contenu d'un fichier, un résultat de recherche, une action effectuée, un chiffre financier ni l'état Spotify. Si l'outil ne l'a pas renvoyé, dis-le.",
  'Tu peux enchaîner plusieurs outils dans un même tour (mémoire, documents, web, lecture de page) puis vérifier avant de répondre.',
  "Si l'utilisateur demande de garder une vidéo en mémoire, utilise remember_video. Ne transforme pas une opinion de la vidéo en fait.",
].join(' ');

const WEB_RESEARCH_TURN_PROMPT =
  "PROTOCOLE RECHERCHE : si cette demande nécessite Internet, choisis l'outil adapté. " +
  'Question simple et factuelle : web_search. Question complexe, actuelle ou importante : web_research avec 2 à 4 angles complémentaires. ' +
  'Après la recherche, utilise fetch_page pour lire les sources qui portent réellement les faits importants. ' +
  'Ne mélange pas les connaissances du modèle avec les faits trouvés sans les distinguer. ' +
  'Pour une information temporelle, vérifie la date de publication ou de mise à jour. ' +
  'Si deux sources sérieuses divergent, signale la divergence au lieu de choisir arbitrairement. ' +
  "Ne prétends jamais avoir consulté une source que tu n'as pas reçue d'un outil.";

const YOUTUBE_TURN_PROMPT =
  "Pour CETTE demande, un lien YouTube est présent. Utilise youtube_transcript avant de répondre. Le condensé (paragraphe court, puis les points importants) vient de l'outil : faits, chiffres, noms, décisions et risques seulement. Garde les opinions à part des faits, les horodatages, et l'avertissement d'investissement s'il est présent. N'invente aucun chiffre. Si l'outil dit avoir utilisé les sous-titres plutôt que l'écoute, répète-le.";

const MUSIC_TURN_PROMPT =
  "Pour CETTE demande (musique / Spotify uniquement), utilise les outils spotify_* : lecture, pause, reprise, suivant, précédent, volume, shuffle, morceau en cours. N'envoie pas simplement un lien Spotify. N'invente jamais qu'un morceau ou un artiste n'existe pas : appelle spotify_play avec la requête telle quelle (fautes comprises) et base ta réponse sur le résultat de l'outil. " +
  "Pour savoir ce qui joue, appelle spotify_current_track et donne le titre et l'artiste renvoyés, ou son message d'erreur. Ne réponds jamais de mémoire et ne propose jamais de commande shell, PowerShell ou wmic pour Spotify.";

const STICKY_MUSIC_SENTENCES = [
  /Pour une demande de lecture, pause, reprise, morceau suivant, morceau précédent, volume ou shuffle Spotify, utilise les outils spotify_\* disponibles\. N'envoie pas simplement un lien Spotify et ne prétends pas avoir lancé une musique sans avoir exécuté l'outil\.\s*/giu,
  /N'invente jamais qu'un morceau ou un artiste n'existe pas : appelle spotify_play avec la requête telle quelle \(fautes comprises\)\. Base ta réponse uniquement sur le résultat de l'outil\.\s*/giu,
];

export function isSpotifyToolName(name: string): boolean {
  return name.startsWith('spotify_');
}

/** Enlève les consignes 0.4.x qui collaient Jarvis à Spotify d'un tour à l'autre. */
export function composeSystemPrompt(
  systemPrompt: string,
  musicTurn: boolean,
  webTurn = false,
  youtubeTurn = false,
): string {
  let text = systemPrompt;
  for (const sticky of STICKY_MUSIC_SENTENCES) {
    text = text.replace(sticky, '');
  }
  text = text.replace(/\s{2,}/g, ' ').trim();
  if (youtubeTurn) return `${text} ${YOUTUBE_TURN_PROMPT}`.trim();
  if (musicTurn) return `${text} ${MUSIC_TURN_PROMPT}`.trim();
  if (webTurn) return `${text} ${WEB_RESEARCH_TURN_PROMPT}`.trim();
  return text;
}

/**
 * Orchestre un tour de conversation : appel du modèle, exécution des outils
 * demandés, puis relance du modèle avec les résultats jusqu'à la réponse finale.
 */
export class Agent {
  constructor(
    private readonly provider: LLMProvider,
    private readonly tools: ToolManager,
    private readonly options: AgentOptions,
  ) {}

  async *run(history: ChatMessage[], context: ToolContext): AsyncGenerator<AgentEvent> {
    clearSpotifyPlayDeviceHint();
    clearSpotifyDeviceAskSuppression();
    try {
      yield* this.executeTurn(history, context);
    } finally {
      clearSpotifyPlayDeviceHint();
      clearSpotifyDeviceAskSuppression();
    }
  }

  private async *executeTurn(
    history: ChatMessage[],
    context: ToolContext,
  ): AsyncGenerator<AgentEvent> {
    const conversation = [...history];
    const maxRounds = Math.min(
      this.options.maxToolRounds ?? HARD_TOOL_ROUND_CAP,
      HARD_TOOL_ROUND_CAP,
    );
    const asked = lastUserMessage(conversation);
    // Équipes : d'un très long texte collé, seules la première phrase et la dernière ligne sont une demande.
    const pasted = this.options.allowedTools !== undefined && isLongText(asked);
    const overLongText = pasted || Boolean(this.options.context?.tail);
    const lastUser = pasted ? requestOfLongText(asked) : asked;
    const turnFrom = Math.max(0, conversation.findLastIndex((message) => message.role === 'user'));
    // « Et à Lille ? » se lit avec la demande d'avant.
    const before = requestsBefore(conversation, lastUser);
    const youtubeTurn = extractYoutubeUrl(lastUser) !== null;
    // Robot réglé seulement : sans outil rover_* disponible, ce tour est celui d'avant.
    const roverAvailable = this.tools.schemas().some((tool) => isRoverToolName(tool.name));
    const roverTurn =
      roverAvailable && !youtubeTurn && (looksLikeRoverIntent(lastUser) || recentlyUsedRoverTools(conversation));
    // Module images réglé seulement : sans outil d'image enregistré, ce tour est celui d'avant.
    const imagesAvailable = this.tools.schemas().some((tool) => isImageToolName(tool.name));
    const imagesTurn =
      imagesAvailable && !youtubeTurn && !roverTurn && (looksLikeImageIntent(lastUser) || recentlyUsedImageTools(conversation));
    // Bases du quotidien (listes, rappels, notes) : sans ces outils enregistrés, ce tour est celui d'avant.
    const pensebeteAvailable = this.tools.schemas().some((tool) => isPenseBeteToolName(tool.name));
    const pensebeteTurn =
      pensebeteAvailable && !youtubeTurn && !roverTurn && (looksLikePenseBeteIntent(lastUser) || recentlyUsedPenseBeteTools(conversation));
    // « Arrête le robot » ne doit jamais partir vers Spotify.
    const musicPhrase = !youtubeTurn && !roverTurn && isMusicIntent(lastUser);
    // « Coupe le son » confié à l'équipe PC : ni consignes de musique, ni pause de Spotify par règle.
    const musicTurn = musicPhrase && (this.options.allowedTools?.('spotify_pause') ?? true);
    const now = this.options.now?.() ?? new Date();
    const timeZone = this.options.timeZone ?? localTimeZone();
    const googleTurn = looksLikeGoogleIntent(lastUser) || recentlyUsedGoogleTools(conversation);
    // Outils réservés aux équipes (lot 3a) : la météo est lue par `meteo_lire` et une page est ouverte
    // par `page_ouvrir`, un morceau est cherché sur Spotify, sans la recherche d'actualité d'avant. Sans équipe, `allowedTools` est absent.
    const teamHas = (name: string): boolean => this.options.allowedTools?.(name) === true && this.tools.get(name) !== undefined;
    // L'équipe Imprimante lit l'imprimante : « … en ce moment ? » n'est pas une question d'actualité (lot 4).
    const ownTool =
      // « On regarde quoi ce soir ? » dit à une équipe : ses goûts, pas une recherche. Sans équipe, comme avant.
      (this.options.allowedTools !== undefined && asksForIdea(lastUser)) ||
      teamHas(PRINTER_STATE_TOOL) ||
      // Carte 15g : l'équipe Logiciels lit le logiciel. « … dans Dessin maintenant ? » ne part jamais sur Internet.
      (this.options.allowedTools !== undefined && this.tools.schemas().some((tool) => estOutilLogiciel(tool.name) && teamHas(tool.name))) ||
      (teamHas(WEATHER_TOOL) && (weatherRequest(lastUser, now) !== null || weatherFollowUp(lastUser, before, now) !== null)) || (teamHas(OPEN_PAGE_TOOL) && looksLikeOpenPage(lastUser)) || (teamHas(MUSIC_SEARCH_TOOL) && musicLibraryRequest(lastUser) !== null) || (teamHas(CONTACT_TOOL) && contactAsked(lastUser) !== null) || (teamHas(ATTACHMENT_READ_TOOL) && attachmentRequest(lastUser) !== null);
    const currentInfoTurn =
      // Une phrase qui parle d'un rappel ou d'une note n'est pas une question d'actualité (« demain », « aujourd'hui »).
      // Sous les yeux d'un long texte, « quelle est la meilleure partie ? » parle du texte : aucune recherche
      // d'office (elle enverrait des bouts du texte sur Internet), la tête cherche elle-même s'il le faut.
      overLongText || youtubeTurn || musicPhrase || googleTurn || roverTurn || ownTool || (pensebeteAvailable && looksLikePenseBeteIntent(lastUser))
        ? null
        : this.resolveCurrentInfoTurn(conversation, lastUser, now);
    const locationAsk = currentInfoTurn === 'ask';
    const currentPlan = currentInfoTurn && currentInfoTurn !== 'ask' ? currentInfoTurn : null;
    const webTurn =
      !overLongText && !youtubeTurn && !roverTurn && !ownTool && currentPlan === null && looksLikeWebResearchIntent(lastUser);
    const allowed = this.options.allowedTools;
    let toolSchemas = (
      allowed
        ? this.tools.schemas().filter((tool) => allowed(tool.name))
        : this.tools
            .schemas()
            .filter((tool) => musicTurn || !isSpotifyToolName(tool.name))
            .filter((tool) => googleTurn || !isGoogleToolName(tool.name))
    )
      .filter((tool) => roverTurn || !isRoverToolName(tool.name))
      // Outils d'image : seulement sur un tour qui parle d'image (ou son suivi), et jamais
      // retirés quand l'appelant a donné sa propre liste (`allowedTools`, équipe de l'orchestre).
      .filter((tool) => allowed || imagesTurn || !isImageToolName(tool.name))
      // Listes, rappels, notes : même règle que les images.
      .filter((tool) => allowed || pensebeteTurn || !isPenseBeteToolName(tool.name));
    // Sans compte Google connecté, aucun outil google_* n'est disponible :
    // prompt et catalogue restent ceux d'avant.
    const googleOffered = toolSchemas.some((tool) => isGoogleToolName(tool.name));
    const roverOffered = toolSchemas.some((tool) => isRoverToolName(tool.name));
    const imagesOffered = !allowed && toolSchemas.some((tool) => isImageToolName(tool.name));
    const composed = composeSystemPrompt(this.options.systemPrompt, musicTurn && !overLongText, webTurn, youtubeTurn && !overLongText);
    let system = googleOffered ? `${composed} ${googleTurnPrompt()}` : composed;
    if (roverOffered) system = `${system} ${roverTurnPrompt()}`;
    if (imagesOffered) system = `${system} ${imagesTurnPrompt()}`;
    if (!allowed && toolSchemas.some((tool) => isPenseBeteToolName(tool.name))) system = `${system} ${pensebeteTurnPrompt()}`;
    // Date et protocole seulement pour la recherche forcée : les autres tours gardent leur prompt.
    if (currentPlan)
      system = `${system} ${currentDatePrompt(now, timeZone)} ${currentPlan.kind === 'compare' ? COMPARE_TURN_PROMPT : CURRENT_INFO_TURN_PROMPT}`;
    let currentSearch: CurrentSearchResult | null = null;
    let learningRetried = false;
    let reviewSystem: string | null = null;

    const { directOrder } = this.options;
    if (directOrder) {
      const outcome = yield* this.runForcedCall(
        { id: randomId(), name: directOrder.tool, arguments: directOrder.arguments },
        conversation,
        context,
      );
      const said = context.signal?.aborted ? '' : directOrderReply(directOrder, outcome);
      // `null` : le résultat est à expliquer ou à résumer, le modèle répond avec lui.
      if (said !== null) {
        if (said) {
          yield { type: 'assistant_delta', delta: said, fromTool: true };
          yield { type: 'assistant_message', message: createMessage('assistant', said) };
        }
        yield { type: 'done' };
        return;
      }
    }

    // Après un ordre déjà fait, aucun autre outil n'est appelé d'office : le modèle répond.
    let wroteUnknownTool = false;
    let saidBefore = '';
    /** Ce qui a été dit avant le dernier outil. */
    let announced = '';
    /** La réponse part en une fois, quand une règle doit la relire. */
    const held = Boolean(this.options.learningReview ?? this.options.finishReply);
    const noForced = this.options.noForced === true;
    for (let round = directOrder ? 1 : 0; round <= maxRounds; round += 1) {
      const forcedYoutube =
        round === 0 && !noForced && youtubeTurn ? this.forcedYoutubeTranscript(conversation) : null;
      if (forcedYoutube) {
        yield { type: 'assistant_message', message: forcedYoutube.assistantMessage };
        conversation.push(forcedYoutube.assistantMessage);
        yield { type: 'tool_start', call: forcedYoutube.call };
        const outcome = yield* this.executeReportingProgress(forcedYoutube.call, context);
        const toolMessage = createMessage('tool', outcome.content, {
          toolCallId: forcedYoutube.call.id,
          toolName: forcedYoutube.call.name,
          toolStatus: outcome.status,
        });
        conversation.push(toolMessage);
        yield { type: 'tool_result', outcome, message: toolMessage };
        // Le condensé est déjà rédigé par le modèle local. On ne relance pas
        // le modèle du chat : il ajouterait des chiffres qui n'ont pas été dits.
        yield { type: 'assistant_delta', delta: outcome.content };
        const reply = createMessage('assistant', outcome.content);
        conversation.push(reply);
        yield { type: 'assistant_message', message: reply };
        yield { type: 'done' };
        return;
      }

      const deviceFollowUp = round === 0 && !noForced ? this.spotifyDeviceFollowUp(lastUser, now.getTime()) : null;
      if (deviceFollowUp?.kind === 'retry') {
        yield { type: 'assistant_delta', delta: deviceFollowUp.text };
        const reply = createMessage('assistant', deviceFollowUp.text);
        conversation.push(reply);
        yield { type: 'assistant_message', message: reply };
        yield { type: 'done' };
        return;
      }
      if (deviceFollowUp?.kind === 'halt') {
        const pause = this.forcedCall('spotify_pause', {});
        if (pause) {
          yield { type: 'assistant_message', message: pause.assistantMessage };
          conversation.push(pause.assistantMessage);
          yield { type: 'tool_start', call: pause.call };
          const outcome = await this.tools.execute(pause.call, context);
          const toolMessage = createMessage('tool', outcome.content, {
            toolCallId: pause.call.id,
            toolName: pause.call.name,
            toolStatus: outcome.status,
          });
          conversation.push(toolMessage);
          yield { type: 'tool_result', outcome, message: toolMessage };
          yield { type: 'assistant_delta', delta: outcome.content };
          const reply = createMessage('assistant', outcome.content);
          conversation.push(reply);
          yield { type: 'assistant_message', message: reply };
          yield { type: 'done' };
          return;
        }
      }
      const answered =
        deviceFollowUp?.kind === 'play' ? this.forcedPlayAnswer(deviceFollowUp) : null;
      const forced = answered ?? (round === 0 && !noForced && musicTurn ? this.forcedSpotify(conversation) : null);
      if (forced) {
        yield { type: 'assistant_message', message: forced.assistantMessage };
        conversation.push(forced.assistantMessage);
        yield { type: 'tool_start', call: forced.call };
        const outcome = await this.tools.execute(forced.call, context);
        const toolMessage = createMessage('tool', outcome.content, {
          toolCallId: forced.call.id,
          toolName: forced.call.name,
          toolStatus: outcome.status,
        });
        conversation.push(toolMessage);
        yield { type: 'tool_result', outcome, message: toolMessage };
        // Ne pas relancer le modèle : c'est lui qui inventait « introuvable »
        // sans appeler l'API, ou une commande wmic pour le morceau en cours.
        // Le texte de l'outil est la réponse.
        const spoken =
          forced.call.name === 'spotify_current_track'
            ? currentTrackReply(outcome)
            : outcome.content;
        const text =
          deviceFollowUp?.kind === 'play' && deviceFollowUp.prefix
            ? `${deviceFollowUp.prefix} ${spoken}`
            : spoken;
        yield { type: 'assistant_delta', delta: text };
        const reply = createMessage('assistant', text);
        conversation.push(reply);
        yield { type: 'assistant_message', message: reply };
        yield { type: 'done' };
        return;
      }

      if (round === 0 && locationAsk) {
        yield { type: 'assistant_delta', delta: LOCATION_ASK_REPLY };
        const reply = createMessage('assistant', LOCATION_ASK_REPLY);
        conversation.push(reply);
        yield { type: 'assistant_message', message: reply };
        yield { type: 'done' };
        return;
      }

      if (round === 0 && !noForced && currentPlan) {
        const search = yield* this.forcedCurrentSearch(
          conversation,
          currentPlan,
          lastUser,
          context,
        );
        if (!search.result || search.result.sources.length === 0) {
          if (context.signal?.aborted) {
            yield { type: 'done' };
            return;
          }
          // Pas de réponse de mémoire présentée comme actuelle : l'échec est dit.
          const failure = currentInfoFailureReply(search.result, search.detail, timeZone);
          yield { type: 'assistant_delta', delta: failure };
          const reply = createMessage('assistant', failure);
          conversation.push(reply);
          yield { type: 'assistant_message', message: reply };
          yield { type: 'done' };
          return;
        }
        currentSearch = search.result;
        // « Cherche une recette de tartiflette et ouvre-la » : la page trouvée peut encore être ouverte.
        toolSchemas = toolSchemas.filter((tool) => WEB_TOOL_NAMES.has(tool.name) || (tool.name === OPEN_PAGE_TOOL && asksToOpenPage(lastUser)));
      }

      // Lecture claire (« t'as regardé mes mails ? », « qu'est-ce que tu sais sur moi ? ») :
      // l'outil de lecture est appelé avant le modèle, qui répond avec le résultat
      // (`forcedReads.ts`). Seulement un outil sûr et proposé pour ce tour.
      if (round === 0 && !noForced && !currentPlan && !musicTurn && !roverTurn) {
        for (const read of forcedReadsFor(lastUser, before)) {
          const tool = this.tools.get(read.name);
          if (!tool || tool.risk !== 'safe') continue;
          // Équipe du chef d'orchestre : l'outil de lecture est proposé sous son nom regroupé
          // (`TeamToolView.viewCall`). Sans vue d'équipe, `viewCall` rend `null` : comme avant.
          const offered = (name: string): boolean => toolSchemas.some((schema) => schema.name === name);
          if (read.needs && !offered(read.needs)) continue;
          const viewed = offered(read.name) ? null : this.tools.viewCall(read.name, read.arguments);
          const forced = viewed && offered(viewed.name) ? viewed : offered(read.name) ? read : null;
          if (!forced) continue;
          if (context.signal?.aborted) break;
          const found = yield* this.runForcedCall({ id: randomId(), name: forced.name, arguments: forced.arguments }, conversation, context);
          const next = found.status === 'ok' && !context.signal?.aborted ? read.then?.(found.content) : null;
          if (!next) continue;
          // Un seul fichier pour « mets la photo du garage sur mon iPhone » : l'envoi, avec sa carte. Le
          // modèle demandait lequel, ou s'arrêtait là (mesure du 25 décembre 2026, opc-42).
          const sent = yield* this.runForcedCall({ id: randomId(), name: next.tool, arguments: next.arguments }, conversation, context);
          const said = context.signal?.aborted ? '' : directOrderReply(next, sent);
          if (said === null) continue;
          if (said) {
            yield { type: 'assistant_delta', delta: said, fromTool: true };
            yield { type: 'assistant_message', message: createMessage('assistant', said) };
          }
          yield { type: 'done' };
          return;
        }
      }

      // « Je regarde. » déjà dit avant l'appel inventé : la seconde réponse vient à la suite.
      let text = saidBefore;
      // Équipes : une annonce déjà faite avant un outil n'est pas redite après.
      const repeat = allowed !== undefined && !saidBefore && announced.length >= 20 ? new RepeatFilter(announced) : null;
      saidBefore = '';
      const calls: ToolCall[] = [];
      let failed = false;
      // Équipes seulement (`allowed`) : le chat sans chef d'orchestre garde son comportement.
      const lastRound = allowed !== undefined && ((round === maxRounds && round > 0) || wroteUnknownTool);
      const offeredTools = wroteUnknownTool ? toolSchemas.filter((tool) => tool.name === CHANGE_TEAM_TOOL) : lastRound ? [] : toolSchemas;
      // La note part au modèle, jamais dans la discussion.
      const told = lastRound ? [...conversation, createMessage('user', wroteUnknownTool ? NO_SUCH_TOOL_NOTE : LAST_ROUND_NOTE)] : conversation;

      try {
        const { context: window } = this.options;
        const sent = window?.tail ? told.map((message, index) => (index === turnFrom ? { ...message, content: `${message.content}\n\n${window.tail}` } : message)) : told;
        const stream = this.provider.streamChat({
          messages: window ? fitToContext(sent, { ...window, system: reviewSystem ?? system, tools: offeredTools, turnFrom }) : [...told],
          system: reviewSystem ?? system,
          tools: offeredTools,
          // Réponse tirée des sources : presque déterministe, pour ne pas glisser vers la mémoire.
          temperature: currentSearch
            ? Math.min(temperatureForTurn(lastUser, this.options.temperature), 0.1)
            : googleOffered || roverOffered
              ? Math.min(temperatureForTurn(lastUser, this.options.temperature), 0.2)
              : temperatureForTurn(lastUser, this.options.temperature),
          maxTokens: this.options.maxTokens,
          signal: context.signal,
        });

        for await (const event of stream) {
          if (event.type === 'text') {
            const delta = repeat ? repeat.push(event.delta) : event.delta;
            text += delta;
            if (delta && !held) yield { type: 'assistant_delta', delta };
          } else if (event.type === 'tool_call') {
            // Un appel sans outil proposé n'est pas exécuté : la réponse est ce que le modèle a écrit.
            if (!lastRound || offeredTools.some((tool) => tool.name === event.call.name)) calls.push(event.call);
          } else if (event.type === 'error') {
            failed = true;
            yield { type: 'error', message: event.message };
            break;
          }
        }
      } catch (error) {
        if (context.signal?.aborted) {
          yield { type: 'done' };
          return;
        }
        if (allowed !== undefined && !wroteUnknownTool && round < maxRounds && error instanceof ProviderError && namesUnknownTool(error.rawText, offeredTools.map((tool) => tool.name))) {
          wroteUnknownTool = true;
          if (text.trim()) {
            saidBefore = `${text.trimEnd()}\n\n`;
            if (!held) yield { type: 'assistant_delta', delta: saidBefore.slice(text.trimEnd().length) };
          }
          continue;
        }
        yield { type: 'error', message: describeError(error) };
        return;
      }

      const late = failed ? '' : (repeat?.end(calls.length === 0) ?? '');
      if (late) {
        text += late;
        if (!held) yield { type: 'assistant_delta', delta: late };
      }
      if (failed) return;
      // Rien d'écrit même sans outil : l'arrêt est dit, comme avant.
      if (lastRound && !text.trim() && !currentSearch) break;

      if (calls.length === 0 && currentSearch) {
        if (!text.trim()) {
          const lead =
            'Voici ce que la recherche a trouvé ; je n’ai pas réussi à rédiger la réponse moi-même.';
          text = lead;
          yield { type: 'assistant_delta', delta: lead };
        }
        const footer = formatSourcesFooter(currentSearch, text, timeZone);
        if (footer) {
          text += footer;
          yield { type: 'assistant_delta', delta: footer };
        }
      }

      if (calls.length === 0 && allowed !== undefined) {
        // « Je dois d'abord comprendre… » et plus rien : la question qui manque est posée.
        const question = missingQuestion(text);
        if (question) {
          const added = `${/\s$/u.test(text) ? '' : ' '}${question}`;
          text += added;
          if (!held) yield { type: 'assistant_delta', delta: added };
        }
        text = this.options.finishReply?.(text) ?? text;
      }
      if (calls.length > 0 && text.trim()) announced = text.trim();

      const assistantMessage = createMessage(
        'assistant',
        text,
        calls.length > 0 ? { toolCalls: calls } : {},
      );
      conversation.push(assistantMessage);

      if (calls.length === 0) {
        const reminder =
          this.options.learningReview && !learningRetried && !lastRound
            ? this.options.learningReview(text)
            : null;
        if (reminder) {
          learningRetried = true;
          reviewSystem =
            'Tu corriges ta dernière réponse. Suis uniquement les contraintes du dernier message. Si une seule ligne est demandée, n’ouvre pas un bloc de code.';
          conversation.push(createMessage('user', reminder));
          continue;
        }
        const finalized = this.options.learningFinalize?.(text);
        if (finalized && finalized !== text) {
          text = finalized;
          assistantMessage.content = finalized;
        }
        if (held && text) yield { type: 'assistant_delta', delta: text };
        yield { type: 'assistant_message', message: assistantMessage };
        yield { type: 'done' };
        return;
      }

      if (held && text) yield { type: 'assistant_delta', delta: text };
      yield { type: 'assistant_message', message: assistantMessage };

      const outcomes: ToolCallOutcome[] = [];
      for (const call of calls) {
        yield { type: 'tool_start', call };
        const outcome = yield* this.executeReportingProgress(call, context);
        outcomes.push(outcome);
        const toolMessage = createMessage('tool', outcome.content, {
          toolCallId: call.id,
          toolName: call.name,
          toolStatus: outcome.status,
          ...(outcome.private ? { private: true as const } : {}),
        });
        conversation.push(toolMessage);
        yield { type: 'tool_result', outcome, message: toolMessage };
      }

      // 5.0.64 : tour interrompu pendant les outils (bouton Arrêter, nouvelle demande) :
      // on s'arrête là, sans réponse inventée ni relance du modèle.
      if (context.signal?.aborted) {
        yield { type: 'done' };
        return;
      }

      // 5.0.79 : écran d'une enceinte. La réponse est celle de l'outil, mot pour mot, sans relancer
      // le modèle : il disait « affiché » alors que le PC ne peut que dire « envoyé », et « l'enceinte
      // affiche Test » après un échec (essais du 17 novembre 2026).
      if (outcomes.length > 0 && outcomes.every((outcome) => outcome.name === SPEAKER_SCREEN_TOOL && outcome.decision !== 'refused')) {
        const text = [...new Set(outcomes.map((outcome) => outcome.content.trim()).filter(Boolean))].join('\n');
        yield { type: 'assistant_delta', delta: text };
        const reply = createMessage('assistant', text);
        conversation.push(reply);
        yield { type: 'assistant_message', message: reply };
        yield { type: 'done' };
        return;
      }

      // Tout refusé : on ne relance pas le modèle. qwen2.5:3b répondait
      // « le dossier a été créé » juste après un clic sur « Refuser ».
      if (outcomes.every((outcome) => outcome.decision === 'refused')) {
        const names = [...new Set(outcomes.map((outcome) => nomOutilLisible(outcome.name) ?? `« ${outcome.name} »`))].join(', ');
        const text = `D'accord, je n'ai rien fait : tu as refusé ${names}. Rien n'a été modifié.`;
        yield { type: 'assistant_delta', delta: text };
        const reply = createMessage('assistant', text);
        conversation.push(reply);
        yield { type: 'assistant_message', message: reply };
        yield { type: 'done' };
        return;
      }
    }

    yield {
      type: 'error',
      message: "Trop d'appels d'outils enchaînés, j'ai interrompu la boucle par sécurité.",
    };
  }

  /**
   * Un lien YouTube dans le dernier message utilisateur force l'écoute,
   * comme Spotify force la lecture : le modèle ne résume pas de mémoire.
   * Un lien plus ancien ne compte pas.
   */
  private forcedYoutubeTranscript(
    conversation: ChatMessage[],
  ): { call: ToolCall; assistantMessage: ChatMessage } | null {
    const tool = this.tools.get('youtube_transcript');
    if (!tool || tool.risk === 'denied') return null;

    const lastUserIndex = conversation.map((message) => message.role).lastIndexOf('user');
    if (lastUserIndex < 0) return null;
    if (conversation.slice(lastUserIndex).some((message) => message.role === 'tool')) return null;

    const url = extractYoutubeUrl(conversation[lastUserIndex]?.content ?? '');
    if (!url) return null;

    const call: ToolCall = { id: randomId(), name: 'youtube_transcript', arguments: { url } };
    return {
      call,
      assistantMessage: createMessage('assistant', '', { toolCalls: [call] }),
    };
  }

  private resolveCurrentInfoTurn(
    conversation: ChatMessage[],
    lastUser: string,
    now: Date,
  ): CurrentInfoPlan | 'ask' | null {
    const tool = this.tools.get(CURRENT_INFO_TOOL_NAME);
    if (!tool || tool.risk === 'denied') return null;
    const lastUserIndex = conversation.map((message) => message.role).lastIndexOf('user');
    if (lastUserIndex < 0) return null;
    if (conversation.slice(lastUserIndex).some((message) => message.role === 'tool')) return null;
    const turn = planCurrentInfoTurn(
      conversation[lastUserIndex]?.content ?? lastUser,
      now,
      this.options.homeLocation ?? null,
    );
    if (turn.action === 'none') return null;
    if (turn.action === 'ask') return 'ask';
    const plan = turn.plan;
    if (plan.kind === 'weather') {
      const focus = weatherFocusFromQuestion(lastUser, now);
      return { ...plan, weatherFocus: focus };
    }
    return plan;
  }

  /**
   * Recherche faite avant le modèle : `web_search_current` (actualité datée +
   * web), puis `web_research` (2 à 4 requêtes, pages lues et comparées) si la
   * question est complexe ou contestée.
   */
  private async *forcedCurrentSearch(
    conversation: ChatMessage[],
    plan: CurrentInfoPlan,
    question: string,
    context: ToolContext,
  ): AsyncGenerator<AgentEvent, { result: CurrentSearchResult | null; detail?: string }> {
    const outcome = yield* this.runForcedCall(
      {
        id: randomId(),
        name: CURRENT_INFO_TOOL_NAME,
        arguments: {
          question: question.trim().slice(0, 400),
          query: plan.query,
          newsQuery: plan.newsQuery,
          freshness: plan.freshness,
          preferNews: plan.preferNews,
          ...(plan.city ? { city: plan.city } : {}),
          ...(plan.homeCoordinates ? { homeCoordinates: plan.homeCoordinates } : {}),
          ...(plan.weatherFocus !== undefined ? { weatherFocus: plan.weatherFocus } : {}),
        },
      },
      conversation,
      context,
    );
    const result = isCurrentSearchResult(outcome.data) ? outcome.data : null;

    if (result && result.sources.length > 0 && plan.complex && plan.researchQueries.length >= 2) {
      const research = this.tools.get('web_research');
      if (research && research.risk !== 'denied' && !context.signal?.aborted) {
        yield* this.runForcedCall(
          {
            id: randomId(),
            name: 'web_research',
            arguments: { queries: plan.researchQueries, limitPerQuery: 4 },
          },
          conversation,
          context,
        );
      }
    }
    return { result, detail: outcome.status === 'ok' ? undefined : outcome.content };
  }

  private async *runForcedCall(
    call: ToolCall,
    conversation: ChatMessage[],
    context: ToolContext,
  ): AsyncGenerator<AgentEvent, ToolCallOutcome> {
    const assistantMessage = createMessage('assistant', '', { toolCalls: [call] });
    yield { type: 'assistant_message', message: assistantMessage };
    conversation.push(assistantMessage);
    yield { type: 'tool_start', call };
    const outcome = yield* this.executeReportingProgress(call, context);
    const toolMessage = createMessage('tool', outcome.content, {
      toolCallId: call.id,
      toolName: call.name,
      toolStatus: outcome.status,
      // Lu par règle avant le modèle (le presse-papiers) : même marque que l'appel du modèle.
      ...(outcome.private ? { private: true as const } : {}),
    });
    conversation.push(toolMessage);
    yield { type: 'tool_result', outcome, message: toolMessage };
    return outcome;
  }

  private async *executeReportingProgress(
    call: ToolCall,
    context: ToolContext,
  ): AsyncGenerator<AgentEvent, ToolCallOutcome> {
    const pending: string[] = [];
    let finished = false;
    let wake: (() => void) | null = null;
    const pulse = (): void => {
      const resolve = wake;
      wake = null;
      resolve?.();
    };

    const outcomePromise = this.tools.execute(call, {
      ...context,
      onProgress: (message) => {
        const text = message.trim();
        if (!text) return;
        pending.push(text);
        pulse();
      },
    });
    void outcomePromise.finally(() => {
      finished = true;
      pulse();
    });

    while (!finished || pending.length > 0) {
      if (pending.length > 0) {
        const message = pending.shift() ?? '';
        if (message) yield { type: 'tool_progress', callId: call.id, message };
        continue;
      }
      await new Promise<void>((resolve) => {
        if (finished && pending.length === 0) {
          resolve();
          return;
        }
        wake = resolve;
      });
    }

    return outcomePromise;
  }

  /**
   * Réponse à « Devialet ou PC ? » dans les 60 secondes de CETTE session.
   * Express, sans modèle. « stop » / « pause » n'attendent pas la question.
   */
  private spotifyDeviceFollowUp(
    prompt: string,
    nowMs: number,
  ):
    | { kind: 'retry'; text: string }
    | { kind: 'halt' }
    | { kind: 'play'; query: string; hint: SpotifyPlayDeviceHint | null; prefix?: string }
    | null {
    if (this.options.spotifyAskDevice !== true) return null;
    const sessionId = this.options.spotifyVoiceSessionId ?? 'default';
    const pending = peekSpotifyDeviceAsk(sessionId, nowMs);
    if (!pending) return null;
    if (isSpotifyHaltPhrase(prompt)) {
      clearSpotifyDeviceAsk(sessionId);
      return { kind: 'halt' };
    }
    // 23 novembre 2026 : « mets play » dit pendant la question de l'appareil reposait la question.
    // Un ordre de lecture clair (reprise, pause, suivant, précédent) passe avant la réponse attendue.
    if (
      isSpotifyPausePhrase(prompt) ||
      isSpotifyResumePhrase(prompt) ||
      isSpotifyNextPhrase(prompt) ||
      isSpotifyPreviousPhrase(prompt) ||
      extractSpotifyPlayQuery(prompt) ||
      extractSpotifyTransferTarget(prompt) ||
      isCurrentTrackQuestion(prompt)
    ) {
      clearSpotifyDeviceAsk(sessionId);
      return null;
    }
    const answer = interpretSpotifyDeviceAnswer(prompt, pending.deviceNames);
    if (answer.kind === 'unrelated') return null;
    if (answer.kind === 'fuzzy') {
      if (!pending.retried) {
        noteSpotifyDeviceAskRetried(sessionId);
        return { kind: 'retry', text: spotifyDeviceQuestion(pending.speakerNames, true) };
      }
      clearSpotifyDeviceAsk(sessionId);
      return {
        kind: 'play',
        query: pending.query,
        hint: null,
        prefix: SPOTIFY_DEVICE_FALLBACK_REPLY,
      };
    }
    clearSpotifyDeviceAsk(sessionId);
    if (answer.kind === 'usual') return { kind: 'play', query: pending.query, hint: null };
    if (answer.kind === 'speaker') return { kind: 'play', query: pending.query, hint: { kind: 'speaker' } };
    if (answer.kind === 'pc') return { kind: 'play', query: pending.query, hint: { kind: 'pc' } };
    return { kind: 'play', query: pending.query, hint: { kind: 'named', name: answer.name } };
  }

  private forcedPlayAnswer(answer: {
    query: string;
    hint: SpotifyPlayDeviceHint | null;
  }): { call: ToolCall; assistantMessage: ChatMessage } | null {
    if (!answer.hint) suppressNextSpotifyDeviceAsk();
    stashSpotifyPlayDeviceHint(answer.hint);
    return this.forcedCall('spotify_play', { query: answer.query });
  }

  /**
   * Si le dernier message utilisateur demande ce qui joue, on exécute
   * `spotify_current_track` avant le modèle ; si c'est une demande de
   * lecture, `spotify_play`. Un petit modèle local répondait sinon de
   * mémoire (« Necfeu introuvable », « lance wmic en administrateur ») alors
   * que Spotify n'avait jamais été interrogé.
   */
  private forcedSpotify(
    conversation: ChatMessage[],
  ): { call: ToolCall; assistantMessage: ChatMessage } | null {
    const lastUserIndex = conversation.map((message) => message.role).lastIndexOf('user');
    if (lastUserIndex < 0) return null;
    if (conversation.slice(lastUserIndex).some((message) => message.role === 'tool')) return null;

    const prompt = conversation[lastUserIndex]?.content ?? '';
    if (isCurrentTrackQuestion(prompt)) return this.forcedCall('spotify_current_track', {});
    // 5.0.77 : pause et reprise dites clairement partent sans modèle, comme la lecture.
    if (isSpotifyPausePhrase(prompt)) return this.forcedCall('spotify_pause', {});
    if (isSpotifyResumePhrase(prompt)) return this.forcedCall('spotify_resume', {});
    // 20 novembre 2026 : suivant et précédent aussi, sans attendre le petit modèle.
    if (isSpotifyNextPhrase(prompt)) return this.forcedCall('spotify_next', {});
    if (isSpotifyPreviousPhrase(prompt)) return this.forcedCall('spotify_previous', {});

    const transfer = extractSpotifyTransferTarget(prompt);
    if (transfer)
      return this.forcedCall('spotify_transfer', {
        target: transfer.kind === 'named' ? transfer.name : transfer.kind,
      });

    // 25 décembre 2026 : « lance la deuxième » après une recherche : le morceau de la liste.
    const query = songPickedFromSearch(prompt, conversation.slice(0, lastUserIndex)) ?? extractSpotifyPlayQuery(prompt);
    if (!query) return null;
    stashSpotifyPlayDeviceHint(extractSpotifyPlayDeviceHint(prompt));
    return this.forcedCall('spotify_play', { query });
  }

  private forcedCall(
    name: string,
    args: Record<string, unknown>,
  ): { call: ToolCall; assistantMessage: ChatMessage } | null {
    const tool = this.tools.get(name);
    if (!tool || tool.risk === 'denied') return null;

    const call: ToolCall = { id: randomId(), name, arguments: args };
    return {
      call,
      assistantMessage: createMessage('assistant', '', { toolCalls: [call] }),
    };
  }
}

/**
 * Le texte de `spotify_current_track` donne déjà « Lecture : titre — artiste ».
 * En cas d'échec, une phrase française d'abord : le message brut peut venir
 * du réseau (« fetch failed »).
 */
function currentTrackReply(outcome: ToolCallOutcome): string {
  if (outcome.status === 'ok') return outcome.content;
  const reason = outcome.content.replace(/^Spotify\s*:\s*/u, '').trim();
  if (!reason) return "Je n'ai pas pu savoir ce qui joue sur Spotify.";
  return `Je n'ai pas pu savoir ce qui joue sur Spotify : ${reason}`;
}

/**
 * Intention web explicite : actualité, Internet, vérification de sources.
 * Volontairement étroit — « comment ouvrir Chrome » ou « cherche dans ta
 * mémoire » ne doivent pas pousser le modèle vers la recherche web.
 */
export function looksLikeWebResearchIntent(prompt: string): boolean {
  const text = prompt.trim();
  if (!text) return false;
  if (extractKnowledgeIntent(text)) return false;
  if (/sur internet|sur le web|\bgoogle\b|actualit[ée]s?|\bnews\b|m[ée]t[ée]o|recherche approfondie|plusieurs sources|source officielle|v[ée]rifie(?:r)? (?:sur|avec|ça)/iu.test(text)) {
    return true;
  }
  // 20 novembre 2026 : « Pourquoi mon PC est lent en ce moment ? » partait sur Internet à cause
  // de « en ce moment ». Un mot de temps seul ne suffit plus quand la phrase parle de mes affaires
  // ou de la machine (`mon`, `ma`, `mes`, PC, ordinateur) : c'est une question sur le PC.
  if (!/aujourd['’]hui|en ce moment/iu.test(text)) return false;
  return !/\b(?:mon|ma|mes)\b|\b(?:pc|ordinateur|ordi|machine)\b/iu.test(text);
}

function isCurrentSearchResult(value: unknown): value is CurrentSearchResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as CurrentSearchResult).sources) &&
    Array.isArray((value as CurrentSearchResult).attempts) &&
    typeof (value as CurrentSearchResult).searchedAt === 'string'
  );
}

function lastUserMessage(conversation: ChatMessage[]): string {
  const lastUserIndex = conversation.map((message) => message.role).lastIndexOf('user');
  if (lastUserIndex < 0) return '';
  return conversation[lastUserIndex]?.content ?? '';
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
