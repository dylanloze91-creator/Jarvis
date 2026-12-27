import type { z } from 'zod';
import type { MissionState, MissionSummary } from './mission.js';
import {
  architectSchema,
  debuggerSchema,
  documentationSchema,
  type ArchitectOutput,
  type DebuggerOutput,
  type DocumentationOutput,
} from './specialistSchemas.js';

/**
 * Reprendre une mission arrêtée en route (PC éteint, Jarvis fermé, annulation, échec) sans tout redemander.
 * Ce qui est gardé : l'objectif, les réponses de l'utilisateur, la conception. Le code, lui, est refait dans
 * une copie isolée neuve : une écriture coupée au milieu n'est pas un point de départ sûr.
 */

const RESUMABLE_KINDS: readonly MissionState['kind'][] = ['modify', 'fix', 'document'];

/** Écrite « en cours » sur le disque, alors qu'aucune mission ne tourne : Jarvis s'est arrêté pendant qu'elle travaillait. */
export function wasInterrupted(mission: Pick<MissionState, 'status'>): boolean {
  return mission.status === 'running' || mission.status === 'task';
}

export function canResume(mission: Pick<MissionSummary, 'kind' | 'status' | 'verdict' | 'applied'>): boolean {
  if (!RESUMABLE_KINDS.includes(mission.kind) || mission.applied !== undefined) return false;
  return (
    wasInterrupted(mission) ||
    mission.status === 'waiting-answers' ||
    mission.status === 'failed' ||
    mission.status === 'cancelled'
  );
}

type Design = ArchitectOutput | DebuggerOutput | DocumentationOutput;

export interface KeptWork {
  goal: MissionState['goal'];
  answers: MissionState['answers'];
  design: Design | null;
  /** Des questions restaient sans réponse : on les repose, on ne les saute pas. */
  asks: boolean;
}

/** Ce qui se garde d'une mission, relu et validé : un fichier abîmé ne fait que rallonger la reprise. */
export function keptWork(mission: MissionState): KeptWork {
  const goal = mission.goal ?? null;
  const asks = mission.status === 'waiting-answers' && (goal?.questions.length ?? 0) > 0;
  const step = mission.steps.find((item) => item.id === 'design');
  const schema = (
    step?.actor === 'ARCHITECT'
      ? architectSchema
      : step?.actor === 'DEBUGGER'
        ? debuggerSchema
        : documentationSchema
  ) as unknown as z.ZodType<Design>;
  const parsed = step?.status === 'done' ? schema.safeParse(step.output) : null;
  return {
    goal,
    answers: asks ? [] : mission.answers,
    // Sans objectif, une conception seule ne veut rien dire ; avec des questions ouvertes, elle n'a pas pu être faite.
    design: goal && !asks && parsed?.success ? parsed.data : null,
    asks,
  };
}
