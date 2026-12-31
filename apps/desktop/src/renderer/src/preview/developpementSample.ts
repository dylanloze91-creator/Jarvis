import { createMission } from '@jarvis/core';
import type { CodeTaskState, DeveloperState, FicheSuppression, ProjectView } from '../../../shared/developerIpc';

/** Le côté développement de la Nuée (carte 18c), pour l'aperçu : projets, clients et recettes inventés. */
const projet = (id: string, name: string, plus: Partial<ProjectView> = {}): ProjectView => ({
  kind: 'node', origin: 'created', template: null, description: '', ok: true, checks: [], branch: 'main', memory: '', memoryDefault: true, build: null,
  id, name, path: `C:\\dev\\Projets\\${id}`,
  ...plus,
});

const PROJETS: ProjectView[] = [
  { ...projet('jarvis', 'Jarvis'), kind: 'jarvis', origin: 'jarvis', path: 'C:\\dev\\Jarvis' },
  projet('carnet-de-recettes', 'Carnet de recettes', { template: 'web-game', essai: 'page' }),
  projet('devis-rapide', 'Devis rapide', { kind: 'dotnet', essai: 'construire' }),
  projet('stock-atelier', 'Stock atelier', { ok: false, checks: [{ id: 'lock', label: 'package-lock.json', status: 'fail', detail: 'absent' }] }),
  projet('minuteur', 'Minuteur', { fermeLe: 1 }),
  projet('convertisseur', 'Convertisseur', { fermeLe: 1 }),
];

const FICHE: FicheSuppression = {
  id: 'apercu', projetId: 'devis-rapide', nom: 'Devis rapide', chemin: 'C:\\dev\\Projets\\devis-rapide', fichiers: 48, modifieLe: new Date(2026, 11, 12).getTime(),
  aSavoir: ['3 fichiers changés, pas encore enregistrés.', 'Ce projet n’est que sur ce PC : aucune copie n’a été envoyée ailleurs.'], refus: null, absent: false,
};

/** Scènes `developer-nuee-*` : accueil, travail, question, pret, supprimer, refus. */
export function sceneDeveloppement(scene: string | null, tache: CodeTaskState | null, page: string | null): Partial<DeveloperState> | null {
  const vue = scene?.startsWith('developer-nuee-') ? scene.slice(15) : null;
  if (!vue) return null;
  const base: Partial<DeveloperState> = { projects: PROJETS };
  if (vue === 'accueil') return base;
  if (vue === 'supprimer') return { ...base, focusProjectId: 'devis-rapide', suppression: FICHE };
  if (vue === 'refus') return { ...base, focusProjectId: 'devis-rapide', suppression: { ...FICHE, chemin: 'C:\\dev', fichiers: 0, aSavoir: [], refus: 'Ce dossier contient Jarvis.' } };
  const id = 'carnet-de-recettes';
  const mission = createMission({ id: 'apercu-nuee', projectId: id, kind: 'modify', request: 'Ajoute un minuteur à chaque étape.', skipQuestions: false, now: Date.now() - 6 * 60_000 });
  mission.steps = [{ id: 'goal', actor: 'REASONER', label: '', status: 'done' }, { id: 'edit-1', actor: 'CODER', label: '', status: 'done' }, { id: 'test-1', actor: 'TESTER', label: '', status: 'running' }];
  mission.status = 'task';
  const messages = [
    { id: 'm1', role: 'user' as const, content: 'Ajoute un minuteur à chaque étape.', at: 1 },
    { id: 'm2', role: 'assistant' as const, content: 'D’accord. Je le mets sous la consigne, sans toucher au reste.', at: 2 },
  ];
  const projectChat = { projectId: id, projectName: 'Carnet de recettes', messages, decisions: [], codingPick: null, webSearchUsed: false, compareOffer: null, previewOpen: false, run: null, activity: ['Je lis le projet.', 'J’écris le minuteur.', 'Je lance les essais.'] };
  const commun = { ...base, focusProjectId: id, projectChat, mission, page: page ? { projetId: id, url: page, travail: vue === 'pret' } : null };
  if (vue === 'question') {
    mission.status = 'waiting-answers';
    mission.goal = { goal: '', questions: ['Il doit sonner même si la page est fermée ?'], criteria: [], constraints: [] };
    return commun;
  }
  if (vue === 'pret' && tache) {
    mission.status = 'finished';
    mission.taskId = tache.id;
    mission.summary = 'C’est prêt. Chaque étape a son minuteur, et il sonne même page fermée.';
    return { ...commun, codeTask: { ...tache, projectId: id } };
  }
  return { ...commun, busy: true };
}
