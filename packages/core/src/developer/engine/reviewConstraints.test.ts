import { describe, expect, it } from 'vitest';
import type { MissionBrief } from './missionPrompts.js';
import { constraintIsWritten, constraintSources, withoutInventedConstraints } from './reviewConstraints.js';

const brief: MissionBrief = {
  request: `Ajoute changerIdee et reprendreIdee dans idees.ts. Aucun autre fichier ne change.
- rien n'est effacé pour de bon : reprendre une idée écartée lui rend l'état qu'elle avait avant ;
- l'ordre de la liste ne change pas, et la liste que je donne n'est jamais modifiée.`,
  goal: { goal: 'Deux fonctions dans idees.ts', questions: [], criteria: ["Rend l'état précédent, ou « neuve » si l'historique est perdu"], constraints: ['Les fonctions existantes restent inchangées'] },
  answers: [],
};
const sources = constraintSources(brief, 'TypeScript strict. Pas de dépendance native.');
const juger = (message: string) => withoutInventedConstraints({ verdict: 'à revoir', issues: [{ severity: 'bloquant', message }], recommendations: [] }, sources);

describe('une revue n’invente pas de contrainte (tâche 03l)', () => {
  it('« pas d’historique » : personne ne l’a écrit, le mot « historique » ne suffit pas', () => {
    const { review, invented } = juger("L'interface ne définit pas de champ d'historique, ce qui viole la contrainte « pas d'historique » et rend le type incorrect.");
    expect(invented).toEqual(["pas d'historique"]);
    expect(review.issues[0]).toMatchObject({ severity: 'avertissement' });
    expect(review.issues[0]!.message).toContain('Ne bloque pas');
  });

  it.each([
    'Viole la contrainte « la liste que je donne n’est jamais modifiée » : splice change le tableau.',
    'Critère non tenu : la contrainte « aucun autre fichier ne change » est violée.',
    'Contraire à la contrainte « fonctions existantes inchangées ».',
    'Viole la règle du projet « pas de dépendance native ».',
    'La demande « rend l’état d’avant à une idée écartée » n’est pas tenue.',
  ])('une vraie contrainte bloque toujours : %s', (message) => {
    expect(juger(message)).toMatchObject({ invented: [], review: { issues: [{ severity: 'bloquant' }] } });
  });

  it('sans citation, ou pour la sécurité, rien ne change', () => {
    for (const message of ['La fonction rend undefined quand la liste est vide.', 'Viole la contrainte « pas de secret » : une clé est en clair.', 'Le critère de l’erreur en français n’est pas tenu.'])
      expect(juger(message).review.issues[0]!.severity).toBe('bloquant');
  });

  it('une contrainte sans mot parlant n’est pas jugée introuvable', () => {
    expect(constraintIsWritten('pas ça', sources)).toBe(true);
  });
});
