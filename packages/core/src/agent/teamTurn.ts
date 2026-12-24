/**
 * Ce qu'une équipe du chef d'orchestre reçoit pour un tour (24 décembre 2026, mission « outils
 * manquants ») : ses outils regroupés (`teamFacades.ts`), le filet de sécurité (`safetyNet.ts`) et
 * les consignes qui vont avec. Un seul endroit, pour que la session de Jarvis et le banc du cerveau
 * (`tests/banc-cerveau/equipe.mjs`) montent exactement le même tour. Pur.
 *
 * Le chat sans chef d'orchestre ne passe jamais par ici.
 */
import type { ToolManager } from '../tools/manager.js';
import type { RegisteredTool } from '../tools/types.js';
import { leadingOrder } from '../speech/addressee.js';
import { expressTeam, NO_TEAM_NOTE } from './orchestra.js';
import { TEAM_SPECS, teamHasTool, type OrchestraTeam } from './orchestraTeams.js';
import { CLAIM_RETRY_NOTE } from './claimGuard.js';
import { createSafetyNetTools, isSafetyNetTool, SAFETY_NET_NOTE, type SafetyNetHop } from './safetyNet.js';
import { teamToolView } from './teamFacades.js';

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
 * Une équipe attend la réponse à sa question, et l'utilisateur donne un ordre qui n'a rien à voir
 * (« mets un minuteur de dix minutes », « mets du jazz ») : une nouvelle demande, pas une précision.
 * Seulement si une règle sûre (`expressTeam`) la donne à une **autre** équipe ; tout le reste
 * (« dans Documents », « mets-le sur le Bureau ») complète la demande en attente.
 */
export function isFreshOrder(said: string, askedBy: string, available: ReadonlySet<OrchestraTeam>, now?: Date): boolean {
  const order = leadingOrder(said);
  if (!order) return false;
  const team = expressTeam({ text: order, history: [], available, ...(now ? { now } : {}) });
  return team !== null && team !== askedBy;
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
  /** La consigne du filet à ajouter à celle de l'équipe (vide sans filet), et le reproche d'une relance. */
  safetyNetNote: string;
}

/**
 * Monte le tour d'une équipe.
 * @param base   le catalogue enregistré (noms réels) : il n'est jamais modifié
 * @param hop    l'étape du tour (`runWithSafetyNet`)
 * @param teams  les équipes disponibles ce tour (pour `changer_de_famille`)
 * @param extra  outils en plus pour ce tour (par exemple `proposer_mission` de l'équipe Code)
 */
export function teamTurnSetup(
  base: ToolManager,
  hop: SafetyNetHop,
  teams: readonly OrchestraTeam[],
  extra: readonly RegisteredTool[] = [],
): TeamTurnSetup {
  const team = hop.team;
  const net = hop.last ? [] : createSafetyNetTools({ team, teams });
  const tools = teamToolView(base, team).compose(...extra, ...net);
  const extraNames = new Set(extra.map((tool) => tool.name));
  const allowed = (name: string): boolean =>
    teamHasTool(team, name) || (net.length > 0 && isSafetyNetTool(name)) || extraNames.has(name);
  return {
    tools,
    allowed,
    names: tools
      .schemas()
      .map((schema) => schema.name)
      .filter(allowed),
    safetyNet: net.length > 0,
    safetyNetNote: [net.length > 0 ? SAFETY_NET_NOTE : '', hop.retry ? CLAIM_RETRY_NOTE : ''].filter(Boolean).join('\n\n'),
  };
}
