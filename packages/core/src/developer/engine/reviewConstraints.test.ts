import { describe, expect, it } from 'vitest';
import type { MissionBrief } from './missionPrompts.js';
import { constraintCheckPrompt, constraintSources, doubtfulConstraints, withoutInventedConstraints } from './reviewConstraints.js';

const brief: MissionBrief = {
  request: `Ajoute changerIdee et reprendreIdee dans idees.ts. Aucun autre fichier ne change.
- rien n'est effacé pour de bon : reprendre une idée écartée lui rend l'état qu'elle avait avant ;
- la liste que je donne n'est jamais modifiée. Les notes restent sur mon PC.`,
  goal: { goal: 'Deux fonctions dans idees.ts', questions: [], criteria: ["Rend l'état précédent, ou « neuve » si l'historique est perdu"], constraints: ['Les fonctions existantes restent inchangées'] },
  answers: [],
};
const sources = constraintSources(brief, 'TypeScript strict. Pas de dépendance native.');
const revue = (message: string) => ({ verdict: 'à revoir' as const, issues: [{ severity: 'bloquant' as const, message }], recommendations: [] });
const HISTORIQUE = "Pas de champ d'historique dans l'interface, ce qui viole la contrainte « pas d'historique » et rend le type incorrect.";

describe('une revue n’invente pas de contrainte (tâche 03l)', () => {
  it('« pas d’historique » : introuvable, et le relecteur le reconnaît : elle ne bloque plus', () => {
    expect(doubtfulConstraints(revue(HISTORIQUE), sources)).toEqual(["pas d'historique"]);
    expect(constraintCheckPrompt(["pas d'historique"], sources)).toContain('la liste que je donne');
    const { review, invented } = withoutInventedConstraints(revue(HISTORIQUE), ["pas d'historique"], { passages: [{ contrainte: "pas d'historique", passage: null }] });
    expect(invented).toEqual(["pas d'historique"]);
    expect(review.issues[0]).toMatchObject({ severity: 'avertissement', contredit_la_demande: 'non', message: expect.stringContaining('Ne bloque pas') });
  });

  it('dite avec d’autres mots, elle bloque toujours : le relecteur montre le passage', () => {
    const message = 'Viole la contrainte « ne pas muter le tableau » : splice change l’entrée.';
    const doute = doubtfulConstraints(revue(message), sources);
    expect(doute).toEqual(['ne pas muter le tableau']);
    for (const passages of [[{ contrainte: doute[0]!, passage: "la liste que je donne n'est jamais modifiée" }], [], [{ contrainte: 'autre chose', passage: null }]])
      expect(withoutInventedConstraints(revue(message), doute, { passages }).review.issues[0]!.severity).toBe('bloquant');
  });

  it.each([
    'Viole la contrainte « la liste que je donne n’est jamais modifiée » : splice change le tableau.',
    'Viole la règle du projet « pas de dépendance native ».',
    'Contraire à la contrainte « aucun envoi en ligne » : les notes partent sur un serveur distant.',
    'Contraire à la règle « rien ne part sur internet ».',
    'Viole la contrainte « pas de secret » : une clé est en clair.',
    'Ne respecte pas la demande : « splice(i, 1) » change les données de l’appelant.',
    'La fonction rend undefined quand la liste est vide.',
  ])('bloque sans rien redemander : %s', (message) => {
    expect(doubtfulConstraints(revue(message), sources)).toEqual([]);
  });

  it('deux raisons dont une vraie : le point bloque', () => {
    const message = 'Viole la contrainte « pas d’historique » et la contrainte « ne pas muter le tableau ».';
    const doute = doubtfulConstraints(revue(message), sources);
    expect(withoutInventedConstraints(revue(message), doute, { passages: [{ contrainte: 'pas d’historique', passage: null }] }).review.issues[0]!.severity).toBe('bloquant');
  });
});
