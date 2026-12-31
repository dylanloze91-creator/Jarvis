import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMission } from '@jarvis/core';
import type { CodeTaskState, DeveloperState, ProjectView } from '../../../../shared/developerIpc';
import { sceneDeveloppement } from '../../preview/developpementSample';
import { maillageCode, pointsPiece } from '../points';
import { aGarder, etapeMission, etatProjet, verifie } from './etat';
import { CarteSuppression, Projets } from './Projets';

const etat = (plus: Partial<DeveloperState> = {}): DeveloperState => ({ mission: null, codeTask: null, confirmation: null, busy: false, projects: [], ...plus }) as DeveloperState;
const projet = sceneDeveloppement('developer-nuee-accueil', null, null)!.projects!.find((one) => one.id === 'carnet-de-recettes') as ProjectView;
const tache = (plus: Partial<CodeTaskState> = {}): CodeTaskState =>
  ({ id: 't', projectId: projet.id, status: 'finished', worktreePath: '/x', closed: null, report: { markdown: '', verdict: 'success' }, runs: [], baseline: null, diff: [], ...plus }) as CodeTaskState;
const mission = (statut: 'task' | 'waiting-answers' | 'finished') => {
  const une = createMission({ id: 'm', projectId: projet.id, kind: 'modify', request: 'Ajoute un minuteur.', skipQuestions: false, now: 0 });
  return { ...une, status: statut, taskId: 't' } as typeof une;
};

describe('ce que la fenêtre dit d’un projet (18c)', () => {
  it('prêt, au travail, une question, un plan, à valider, à vérifier', () => {
    const dit = (state: DeveloperState, un = projet) => etatProjet(state, un, 6 * 60_000).dit;
    expect(dit(etat())).toBe('Prêt');
    expect(dit(etat({ mission: mission('task') }))).toBe('Au travail, 6 min');
    expect(dit(etat({ mission: mission('waiting-answers') }))).toBe('Te pose une question');
    expect(dit(etat({ mission: mission('task'), codeTask: tache({ status: 'awaiting-approval', report: null }) }))).toBe('Plan à valider');
    expect(dit(etat({ mission: mission('finished'), codeTask: tache() }))).toBe('À valider');
    expect(dit(etat({ mission: mission('task') }), { ...projet, id: 'autre' })).toBe('Prêt');
    expect(dit(etat(), { ...projet, ok: false, checks: [{ id: 'l', label: 'package-lock.json', status: 'fail', detail: 'absent' }] })).toBe('package-lock.json : absent');
  });

  it('« Je le garde ? » seulement pour un travail réussi, relu, et pas encore gardé', () => {
    const garder = (plus: Partial<CodeTaskState>) => aGarder(etat({ mission: mission('finished'), codeTask: tache(plus) }), projet.id);
    expect(garder({})).toBe(true);
    expect(garder({ report: { markdown: '', verdict: 'failed' } })).toBe(false);
    expect(garder({ closed: 'discarded' })).toBe(false);
    expect(garder({ review: { blocking: ['x'] } as never })).toBe(false);
    expect(garder({ applied: { at: 1, root: '', branch: '', preHead: '', merge: 'a', revertedAt: null, revert: null } })).toBe(false);
    expect(aGarder(etat({ mission: { ...mission('finished'), taskId: 'autre' }, codeTask: tache() }), projet.id)).toBe(false);
  });

  it('ne dit vérifié que ce qui l’a été', () => {
    expect(verifie(etat({ codeTask: tache() }))).toEqual([]);
    const run = { label: '', at: 0, results: [], newFailures: [], fixed: [], ok: true };
    expect(verifie(etat({ codeTask: tache({ runs: [run] }) }))).toEqual(['Les essais passent']);
    expect(verifie(etat({ codeTask: tache({ runs: [{ ...run, ok: false, newFailures: ['x'] }], baseline: [], review: { blocking: [], skipped: true } as never }) }))).toEqual([]);
  });

  it('range les étapes d’une mission dans les quatre de la barre', () => {
    const rang = (id: string) => etapeMission({ ...mission('task'), steps: [{ id: 'goal', actor: 'REASONER', label: '', status: 'done' }, { id, actor: 'CODER', label: '', status: 'running' }] }).rang;
    expect(['design', 'plan-1', 'edit-1', 'fix-1', 'test-1', 'diagnose-1', 'review-1'].map(rang)).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });
});

describe('les gestes sur un projet (18c)', () => {
  const rien = () => undefined;
  const rendre = (state: DeveloperState, actif: string | null) => renderToStaticMarkup(<Projets state={state} act={rien} actif={actif} onChoisir={rien} onNouveau={rien} onReglages={rien} onEssayer={rien} reglages={false} />);
  const projects = sceneDeveloppement('developer-nuee-accueil', null, null)!.projects!;

  it('Jarvis ne se ferme ni ne se supprime ; un projet fermé est rangé ; pas de « Logiciels branchés »', () => {
    expect(rendre(etat({ projects }), projet.id)).toContain('Supprimer');
    const jarvis = rendre(etat({ projects }), 'jarvis');
    expect(jarvis).not.toContain('Supprimer');
    expect(jarvis).toContain('Projets fermés <span>2</span>');
    expect(jarvis).not.toContain('Minuteur');
    expect(jarvis).not.toMatch(/branchés/);
  });

  it('la carte montre le nom, le chemin et le nombre ; un refus ou un compte en cours n’a pas de bouton « Supprimer »', () => {
    const { suppression } = sceneDeveloppement('developer-nuee-supprimer', null, null)!;
    const carte = (plus: object) => renderToStaticMarkup(<CarteSuppression state={etat({ suppression: { ...suppression!, ...plus } })} act={rien} />);
    for (const mot of ['Devis rapide', 'C:\\dev\\Projets\\devis-rapide', '48 fichiers', '12 décembre 2026', 'corbeille de Windows', 'Supprimer du PC', 'Seulement fermer', 'Annuler']) expect(carte({})).toContain(mot);
    expect(carte({ refus: 'Ce dossier contient Jarvis.' })).not.toContain('Supprimer du PC');
    expect(carte({ lecture: true })).not.toContain('Supprimer du PC');
    expect(carte({ absent: true })).toContain('Retirer de la liste');
    expect(carte({ change: true })).toContain('a changé');
    expect(carte({ refus: 'Windows ne l’a pas pris.', partis: 3 })).not.toContain('Rien n’a bougé');
  });

  it('le signe du code est fait de points, centré', () => {
    const points = pointsPiece(maillageCode(), 4_000);
    expect(points.length / 5).toBeGreaterThan(3_500);
    expect(points.some(Number.isNaN)).toBe(false);
    expect(Math.abs(points.filter((_, i) => i % 5 === 0).reduce((s, x) => s + x, 0) / (points.length / 5))).toBeLessThan(0.05);
  });
});
