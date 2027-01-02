/**
 * Ce qu'une équipe du chef d'orchestre reçoit pour un tour (24 décembre 2026, mission « outils
 * manquants ») : ses outils regroupés (`teamFacades.ts`), le filet de sécurité (`safetyNet.ts`) et
 * les consignes qui vont avec. Un seul endroit, pour que la session de Jarvis et le banc du cerveau
 * (`tests/banc-cerveau/equipe.mjs`) montent exactement le même tour. Pur.
 *
 * Le chat sans chef d'orchestre ne passe jamais par ici.
 */
import type { ToolManager } from '../tools/manager.js';
import type { TeamToolViewOptions } from '../tools/teamView.js';
import type { RegisteredTool, ToolTurn } from '../tools/types.js';
import type { ChatMessage } from '../types.js';
import { readTelling } from '../learning/saidFacts.js';
import { looksLikePreferenceIntent } from '../personalization/intent.js';
import { leadingOrder } from '../speech/addressee.js';
import { CONTACT_TOOL } from '../google/contacts.js';
import { detectStockRequest } from '../market/stockIntent.js';
import { clockReply, expressTeam, NO_TEAM_NOTE, solveArithmetic } from './orchestra.js';
import { TEAM_SPECS, teamHasTool, type OrchestraTeam } from './orchestraTeams.js';
import { CLAIM_RETRY_NOTE } from './claimGuard.js';
import { discussionWork } from './discussionWork.js';
import { directOrder, type DirectOrder, type DirectOrderFacts } from './directOrders.js';
import { CANCEL_POWER_TOOL, powerAction } from './pcIntents.js';
import { requestsBefore } from './forcedReads.js';
import { createSafetyNetTools, isSafetyNetTool, SAFETY_NET_NOTE, type SafetyNetHop, type TeamRule } from './safetyNet.js';
import { frenchFormulas, wantsFrenchFormulas } from './excelFrancais.js';
import { asksWrittenCode } from './writtenCode.js';
import { teamToolView, teamViewToolNames } from './teamFacades.js';
import { outilsDuTour } from '../prises/intention.js';
import { direLePiege } from '../prises/resultat.js';
import { estOutilLogiciel, prisesBranchees } from '../prises/outils.js';
import { mentionsSpeakers, SPEAKER_VOICE_TOOLS, SPEAKER_VOLUME_TOOL } from '../speaker/voiceControl.js';

/** Dit à la seconde équipe d'où vient la demande, et de ne pas prétendre agir si elle ne peut pas non plus. */
export function passedRequestNote(from: OrchestraTeam, reason?: string): string {
  const why = reason?.trim() ? ` (${reason.trim()})` : '';
  return `DEMANDE PASSÉE PAR L’ÉQUIPE ${TEAM_SPECS[from].label.toUpperCase()}${why} : elle n’avait pas l’outil qu’il faut. Fais la demande avec tes outils. Si tu ne peux pas non plus, dis-le simplement, sans prétendre agir.`;
}

/**
 * La consigne propre à cette étape du tour : rien pour l'équipe de départ, « demande passée par… »
 * pour la seconde, et la fin honnête (`NO_TEAM_NOTE`) pour la dernière.
 */
export function hopNote(hop: SafetyNetHop, startTeam: OrchestraTeam): string {
  if (hop.index === 0) return '';
  if (hop.last) return NO_TEAM_NOTE;
  return passedRequestNote(hop.from ?? startTeam, hop.reason);
}

/**
 * « Mon fils a neuf ans », « le concert était génial » : il raconte, il ne demande rien. L'équipe
 * Conversation, sans tri et sans outil (lot 5b bis, 25 décembre 2026) : le tri envoyait ces phrases à
 * l'agenda, à la musique ou aux fichiers. Dans le doute, le chemin d'avant.
 */
export const onlyTells = (text: string): boolean => readTelling(text).plain && !looksLikePreferenceIntent(text);

/** « C'est noté » : le petit signe « Retenu » le dit quand c'est vrai, le modèle n'a pas à le promettre. */
export const TELLING_NOTE =
  'L’UTILISATEUR TE RACONTE QUELQUE CHOSE : il ne demande rien. Réponds en une seule phrase, naturelle. Ne propose aucune action, et n’annonce pas que tu notes ou que tu retiens.';

/** Carte 04o — il raconte ce que fait ou dit quelqu'un d'autre : ni action, ni refus. */
export const TOLD_OF_OTHERS_NOTE =
  'L’UTILISATEUR RACONTE CE QUE FAIT OU DIT QUELQU’UN D’AUTRE : il ne te demande rien, et un ordre qu’il rapporte ne s’adresse pas à toi. Réponds en une seule phrase, naturelle, comme dans une conversation. Ne propose aucune action, ne refuse rien et ne dis pas ce que tu ne peux pas faire.';

/** « C'est quoi un SSD ? », « raconte-moi une blague », « merci » : ce n'est pas la réponse à une question. */
const ASKS_SOMETHING_ELSE =
  /^(?:jarvis[, ]+)?(?:quels? |quelles? |pourquoi|comment |combien |qu'est-ce|c'est quoi|est-ce que|raconte|explique|merci|bonjour|bonsoir|salut)/u;
/** « Où est mon fichier ? », « qui a gagné ? » : seulement avec le point d'interrogation (« quand je rentre » répond). */
const ASKS_WITH_MARK = /^(?:jarvis[, ]+)?(?:où|quand|qui|que|tu|il|elle|on|ça|y a) .{4,}\?$/u;
/** « Comme tu veux », « combien tu veux », « quel que soit le nom » : c'est bien une réponse. */
const LEAVES_THE_CHOICE = /(?:tu veux|vous voulez|tu préfères|n'importe|que soit|que soient)/u;

/** Une nouvelle question, à la place de la réponse attendue : l'heure, un calcul, un cours de bourse, autre chose. */
function isNewQuestion(said: string, now: Date): boolean {
  const text = said.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  if (clockReply(text, now) !== null || solveArithmetic(text) !== null || detectStockRequest(said) !== null) return true;
  if (LEAVES_THE_CHOICE.test(text)) return false;
  return ASKS_SOMETHING_ELSE.test(text) || ASKS_WITH_MARK.test(text);
}

/**
 * Une équipe attend la réponse à sa question, et l'utilisateur donne un ordre qui n'a rien à voir
 * (« mets un minuteur de dix minutes », « mets du jazz ») : une nouvelle demande, pas une précision.
 * Seulement si une règle sûre (`expressTeam`) la donne à une **autre** équipe, si c'est un ordre
 * complet à lui seul (« ouvre Discord »), ou une question (« quelle heure est-il ? ») ; tout le reste
 * (« dans Documents », « mets-le sur le Bureau ») complète la demande en attente.
 */
export function isFreshOrder(said: string, askedBy: string, available: ReadonlySet<OrchestraTeam>, now?: Date): boolean {
  if (isNewQuestion(said, now ?? new Date()) || directOrder(said, { speakerVoice: true }) !== null) return true;
  const order = leadingOrder(said);
  if (!order) return false;
  const team = expressTeam({ text: order, history: [], available, ...(now ? { now } : {}) });
  return team !== null && team !== askedBy;
}

/** Échanges relus pour retrouver une adresse déjà donnée (« ouvre le premier résultat »). */
const READ_TURNS = 3;

/**
 * Ce que les outils réservés aux équipes doivent savoir des échanges d'avant : la dernière réponse de
 * Jarvis (« copie ça »), et ce que les outils ont lu dans les derniers échanges (l'adresse d'une page
 * à ouvrir doit en venir, jamais de la tête du modèle). `history` : sans la phrase du tour.
 */
export function turnFacts(history: readonly ChatMessage[]): Pick<ToolTurn, 'lastReply' | 'read' | 'before' | 'history'> {
  const read: string[] = [];
  let lastReply = '';
  let users = 0;
  for (let index = history.length - 1; index >= 0 && users < READ_TURNS; index -= 1) {
    const message = history[index]!;
    if (message.role === 'user') users += 1;
    if (typeof message.content !== 'string' || !message.content.trim() || message.private) continue;
    if (message.role === 'assistant' && !lastReply) lastReply = message.content.trim();
    // Carte 15g — ce qu'un logiciel branché a écrit ne donne ni adresse à ouvrir, ni nombre à recopier ailleurs.
    if (message.role === 'tool' && message.toolStatus === 'ok' && !estOutilLogiciel(message.toolName ?? '')) read.unshift(message.content);
  }
  return { lastReply, read, before: requestsBefore(history, ''), history };
}

/**
 * L'ordre évident de la phrase (`directOrders.ts`), s'il peut être fait ce tour-ci : son équipe est
 * disponible et a l'outil. `toolNames` : les outils enregistrés (`ToolManager.teamSchemas`). `forced` :
 * l'équipe déjà décidée (la réponse à sa question) ; un ordre pour une autre équipe ne passe pas devant.
 */
export function orderForTurn(
  text: string,
  turn: {
    history: readonly ChatMessage[];
    teams: readonly OrchestraTeam[];
    toolNames: readonly string[];
    place?: DirectOrderFacts['place'];
    forced?: OrchestraTeam | null;
    /** Le dossier du projet des réglages (« exécute git status dans le dossier du projet »). */
    projectFolder?: string;
  },
): DirectOrder | null {
  const { history, teams, toolNames, place, forced, projectFolder } = turn;
  const before = history.at(-1)?.role === 'user' ? history.slice(0, -1) : history;
  const order = directOrder(text, {
    history: before,
    read: turnFacts(before).read ?? [],
    speakerVoice: toolNames.includes(SPEAKER_VOLUME_TOOL),
    ...(place ? { place } : {}),
    ...(projectFolder ? { projectFolder } : {}),
  });
  if (!order || !teams.includes(order.team) || !teamHasTool(order.team, order.tool)) return null;
  if (forced && teams.includes(forced) && forced !== order.team) return null;
  return teamViewToolNames(toolNames).includes(order.tool) ? order : null;
}

/**
 * L'équipe que les règles donnent à la phrase (ordre direct, puis règle express), pour le filet de
 * sécurité : quand une équipe veut passer la demande, la règle décide si elle sait. `null` : personne ne
 * sait, le modèle choisit.
 */
export function ruleForTurn(text: string, turn: Omit<Parameters<typeof orderForTurn>[1], 'forced'>): TeamRule | null {
  const order = orderForTurn(text, turn);
  if (order) return { team: order.team, order };
  const names = teamViewToolNames(turn.toolNames);
  const team = expressTeam({
    text,
    history: [],
    available: new Set(turn.teams),
    speakerVoice: names.includes(SPEAKER_VOLUME_TOOL),
    contacts: names.includes(CONTACT_TOOL),
    logiciels: prisesBranchees(names),
  });
  return team && team !== 'conversation' ? { team } : null;
}

export interface TeamTurnSetup {
  /** Le catalogue du tour : outils réels, outils regroupés de l'équipe, filet, outils en plus. */
  tools: ToolManager;
  /** Les outils proposés au modèle (à passer à `allowedTools` de l'agent). */
  allowed: (name: string) => boolean;
  /** Les noms proposés, dans l'ordre du catalogue. */
  names: string[];
  /** Le filet de sécurité est proposé à ce tour (jamais à la dernière étape). */
  safetyNet: boolean;
  /** À ajouter à la consigne de l'équipe : la fiche de travail, la consigne du filet, le reproche d'une relance. */
  safetyNetNote: string;
  /** Retouche de la réponse finale, à passer à l'agent (`finishReply`) : les formules en français. */
  finishReply?: (reply: string) => string;
}

/**
 * Monte le tour d'une équipe.
 * @param base   le catalogue enregistré (noms réels) : il n'est jamais modifié
 * @param hop    l'étape du tour (`runWithSafetyNet`)
 * @param teams  les équipes disponibles ce tour (pour `changer_de_famille`)
 * @param extra  outils en plus pour ce tour (par exemple `proposer_mission` de l'équipe Code)
 * @param options.request  la phrase de l'utilisateur : elle seule permet d'écraser un fichier
 * @param options.turn     d'où vient la phrase, et les échanges d'avant (`turnFacts`)
 * @param options.net      `false` : sans le filet (il raconte, il n'y a rien à passer à une autre équipe)
 */
export function teamTurnSetup(
  base: ToolManager,
  hop: SafetyNetHop,
  teams: readonly OrchestraTeam[],
  extra: readonly RegisteredTool[] = [],
  options: TeamToolViewOptions & { net?: boolean } = {},
): TeamTurnSetup {
  const team = hop.team;
  // Une formule ou du code à écrire : avec un outil sous les yeux, le modèle de code écrit du charabia (04f).
  const writes = team === 'code' && extra.length === 0 && asksWrittenCode(options.request ?? '', options.turn?.before);
  const french = writes && wantsFrenchFormulas(options.request ?? '', options.turn?.before);
  const net = hop.last || writes || options.net === false ? [] : createSafetyNetTools({ team, teams });
  const tools = teamToolView(base, team, options).compose(...extra, ...net);
  const extraNames = new Set(extra.map((tool) => tool.name));
  // « Mets le PC en veille » : le modèle l'annulait aussitôt lui-même (mesure du 24 décembre 2026).
  const hidden = powerAction(options.request ?? '') !== null ? CANCEL_POWER_TOOL : null;
  // Les outils des enceintes : seulement si l'échange en parle (l'équipe PC a déjà beaucoup d'outils).
  const said = [options.request ?? '', ...(options.turn?.before ?? []).slice(-1)];
  const speakers = said.some((text) => mentionsSpeakers(text));
  const branches = team === 'logiciels' ? new Set(outilsDuTour(tools.schemas().map((schema) => schema.name), options.request ?? '', options.turn ?? {})) : null;
  const allowed = (name: string): boolean =>
    (teamHasTool(team, name) && (branches === null || branches.has(name)) && name !== hidden && (speakers || !SPEAKER_VOICE_TOOLS.includes(name))) || (net.length > 0 && isSafetyNetTool(name)) || extraNames.has(name);
  return {
    tools,
    allowed,
    names: tools
      .schemas()
      .map((schema) => schema.name)
      .filter(allowed),
    safetyNet: net.length > 0,
    safetyNetNote: [hop.last ? '' : discussionWork(options.turn?.history ?? [], team), net.length > 0 ? SAFETY_NET_NOTE : '', hop.retry ? (hop.retryNote ?? CLAIM_RETRY_NOTE) : ''].filter(Boolean).join('\n\n'),
    ...(french ? { finishReply: frenchFormulas } : {}),
    ...(team === 'logiciels' && options.lus ? { finishReply: (reply: string) => direLePiege(reply, options.lus!) } : {}),
  };
}
