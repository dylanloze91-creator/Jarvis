/** Ce que la fenêtre dit d'un projet et de sa mission (carte 18c). Pur : tout vient de l'état de Jarvis Développeur. */
import type { MissionState } from '@jarvis/core';
import type { DeveloperState, ProjectView } from '../../../../shared/developerIpc';

export type Ton = 'pret' | 'travail' | 'toi' | 'souci';

const EN_COURS: ReadonlySet<string> = new Set(['running', 'task', 'waiting-answers']);
export const missionEnCours = (mission: MissionState | null | undefined): boolean => Boolean(mission && EN_COURS.has(mission.status));

/** Le travail de cette mission est fini, relu, et pas encore dans le projet. */
export function aGarder(state: DeveloperState, projetId: string): boolean {
  const { codeTask: tache, mission } = state;
  return Boolean(
    tache?.report?.verdict === 'success' && mission?.taskId === tache.id && (tache.projectId ?? 'jarvis') === projetId &&
      tache.closed !== 'discarded' && tache.worktreePath && !tache.applied && !tache.review?.blocking?.length,
  );
}

const minutes = (depuis: number, maintenant: number): string => {
  const m = Math.floor((maintenant - depuis) / 60_000);
  return m < 1 ? '' : m < 60 ? `, ${m} min` : `, ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

/** Jarvis attend un mot de l'utilisateur, sur ce projet. */
export function attendToi(state: DeveloperState, projetId: string): string | null {
  if (state.mission?.projectId === projetId && missionEnCours(state.mission)) {
    if (state.confirmation) return 'Attend ton accord';
    if (state.codeTask?.status === 'awaiting-approval') return 'Plan à valider';
    if (state.mission.status === 'waiting-answers') return 'Te pose une question';
  }
  return aGarder(state, projetId) ? 'À valider' : null;
}

export function etatProjet(state: DeveloperState, projet: ProjectView, maintenant: number): { ton: Ton; dit: string } {
  const toi = attendToi(state, projet.id);
  if (toi) return { ton: 'toi', dit: toi };
  if (state.mission?.projectId === projet.id && missionEnCours(state.mission)) return { ton: 'travail', dit: `Au travail${minutes(state.mission.createdAt, maintenant)}` };
  if (projet.ok) return { ton: 'pret', dit: projet.origin === 'workspace' ? 'Vide' : 'Prêt' };
  const rate = projet.checks.find((one) => one.status === 'fail');
  return { ton: 'souci', dit: rate ? `${rate.label} : ${rate.detail}` : 'À vérifier' };
}

export const ETAPES = ['Comprendre', 'Écrire', 'Essayer', 'Relire'] as const;

/** Où en est la mission, d'après sa dernière étape commencée. Une correction revient à « Écrire » : c'est vrai aussi. */
export function etapeMission(mission: MissionState): { rang: number; dit: string } {
  const etape = mission.steps.findLast((one) => one.status === 'running') ?? mission.steps.findLast((one) => one.status === 'done');
  const id = etape?.id ?? '';
  const rang = /^(create|edit|fix)/.test(id) ? 1 : /^(test|diagnos)/.test(id) || etape?.actor === 'TESTER' ? 2 : /^review/.test(id) || etape?.actor === 'REVIEWER' ? 3 : 0;
  return { rang, dit: ['Je lis et je prépare', 'J’écris', 'J’essaie', 'Je relis'][rang]! };
}

/** Ce qui a été vérifié, et seulement ça. */
export function verifie({ codeTask: tache }: DeveloperState): string[] {
  const passage = tache?.runs.at(-1);
  return [
    ...(passage?.ok ? ['Les essais passent'] : []),
    ...(passage && tache?.baseline && passage.newFailures.length === 0 ? ['Rien d’autre n’a cassé'] : []),
    ...(tache?.review && !tache.review.skipped && tache.review.blocking.length === 0 ? ['Relu, sans point bloquant'] : []),
  ];
}
