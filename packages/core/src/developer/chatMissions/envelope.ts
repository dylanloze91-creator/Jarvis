import type { MissionState, MissionStep } from '../engine/mission.js';
import type { MissionGate } from '../engine/difficulty.js';
import type { MissionKind } from '../engine/router.js';
import type { ProposerMissionType } from './proposerMission.js';

export type ChatMissionProposalStatus = 'pending' | 'declined' | 'launched';

/** Carte « Mission proposée » (5.0.68). */
export interface ChatMissionProposalPayload {
  proposalId: string;
  missionType: ProposerMissionType;
  objectif: string;
  /** Indice du modèle Code (projet? dans l'outil) — jamais utilisé seul pour choisir le projet. */
  projetHint?: string;
  /** Choix explicite de l'utilisateur avant « Lancer ». */
  projectId: string | null;
  kind: MissionKind;
  codeModel: string | null;
  /** Le modèle choisi n'écrira pas (absent, trop gros) : dit sur la carte, avant « Lancer » (tâche 03h). */
  coderNotice?: string;
  /** Modèle Codeur absent ou non configuré. */
  codeModelMissing: boolean;
  gate: MissionGate;
  status: ChatMissionProposalStatus;
  missionId?: string;
  /** Pourquoi le lancement n'a pas eu lieu, ou n'aurait pas lieu maintenant. « Lancer » reste possible. */
  blockedMessage?: string;
  /** Langage nommé par l'utilisateur (Python, Rust…). */
  requestedLanguage?: string;
  /** Avertissement affiché sur la carte si le langage n'est pas pris en charge. */
  languageNotice?: string;
  /** Objectif transmis à la mission (mention Node si langage non pris en charge). */
  launchObjectif: string;
  /** Filet : l'objectif vient de la demande, pas du modèle. */
  objectifReprise?: boolean;
}

export interface ChatMissionTrackPayload {
  missionId: string;
  projectId: string;
  kind: MissionKind;
  request: string;
  status: MissionState['status'];
  steps: MissionStep[];
  /** Questions REASONER en attente de réponse dans la discussion. */
  waitingQuestions: string[];
  collapsed?: boolean;
}

export interface ChatMissionReportPayload {
  missionId: string;
  projectId: string;
  markdown: string;
  worktreePath: string | null;
  taskClosed: null | 'kept' | 'discarded';
  applied: boolean;
  /** « Annuler l'application » a été fait. */
  reverted?: boolean;
  /** Une fusion est à annuler. */
  canRevert?: boolean;
}

export type ChatMissionEnvelope =
  | { kind: 'proposal'; data: ChatMissionProposalPayload }
  | { kind: 'track'; data: ChatMissionTrackPayload }
  | { kind: 'report'; data: ChatMissionReportPayload }
  | { kind: 'notice'; text: string };

export function trackFromMission(mission: MissionState): ChatMissionTrackPayload {
  const waitingQuestions = mission.status === 'waiting-answers' ? (mission.goal?.questions ?? []) : [];
  return {
    missionId: mission.id,
    projectId: mission.projectId,
    kind: mission.kind,
    request: mission.request,
    status: mission.status,
    steps: mission.steps,
    waitingQuestions,
  };
}
