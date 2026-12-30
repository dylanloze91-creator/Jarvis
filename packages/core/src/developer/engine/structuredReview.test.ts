import { describe, expect, it } from 'vitest';
import { reviewSystem, structureReviewerOutput } from './missionPrompts.js';
import { JARVIS_PROJECT_PROFILE } from './profiles/jarvis.js';
import { reviewerSchema } from './specialistSchemas.js';

describe('structureReviewerOutput', () => {
  it('classe bloquant, important, mineur et suggestion', () => {
    const structured = structureReviewerOutput(
      {
        verdict: 'à revoir',
        issues: [
          { severity: 'bloquant', message: 'Secret en clair', file: 'a.ts', line: 1 },
          { severity: 'avertissement', message: 'Test manquant' },
          { severity: 'info', message: 'Style' },
        ],
        recommendations: ['Ajouter un commentaire'],
      },
      'qwen2.5:3b',
      1,
    );
    expect(structured.blocking).toHaveLength(1);
    expect(structured.findings.filter((f) => f.bucket === 'bloquant')).toHaveLength(1);
    expect(structured.findings.filter((f) => f.bucket === 'suggestion')).toHaveLength(1);
    expect(structured.separateCall).toBe(true);
    expect(structured.sameModelAsCoder).toBe(false);
    expect(structured.independenceNote).toContain('appel distinct');
  });

  // Carte 03w : mesuré, le silence du relecteur ne prouve rien.
  it.each([
    ['rien signalé', { verdict: 'ok' as const, issues: [], recommendations: [] }, /n’a rien signalé\. Ce n’est pas un contrôle/],
    ['une simple remarque', { verdict: 'ok' as const, issues: [{ severity: 'info' as const, message: 'Style' }], recommendations: [] }, /1 remarque\(s\), aucune ne bloque\. Ce n’est pas un contrôle/],
    ['une suggestion seule', { verdict: 'ok' as const, issues: [], recommendations: ['Renommer'] }, /1 remarque\(s\)/],
    ['à revoir sans dire quoi', { verdict: 'à revoir' as const, issues: [], recommendations: [] }, /dit « à revoir », sans donner de point précis\. Ce n’est pas un contrôle/],
  ])('%s : jamais présenté comme un contrôle', (_nom, output, attendu) => {
    const { summary } = structureReviewerOutput(output, 'modele-a', 1);
    expect(summary).toMatch(attendu);
    expect(summary).not.toMatch(/verdict/);
  });

  // Un relecteur qui n'est pas d'accord se lit, avec ou sans remarque.
  it.each([
    ['refusé, un avertissement', 'refusé' as const, [{ severity: 'avertissement' as const, message: 'Le calcul est faux' }], []],
    ['à revoir, un avertissement', 'à revoir' as const, [{ severity: 'avertissement' as const, message: 'Le calcul est faux' }], []],
    ['à revoir, une suggestion seule', 'à revoir' as const, [], ['Vérifier le calcul']],
    ['refusé, un point bloquant', 'refusé' as const, [{ severity: 'bloquant' as const, message: 'Secret en clair' }], []],
    ['refusé, sans rien', 'refusé' as const, [], []],
  ])('%s : le désaccord est dit', (_nom, verdict, issues, recommendations) => {
    const { summary } = structureReviewerOutput({ verdict, issues, recommendations }, 'modele-a', 1);
    expect(summary).toContain(`Le relecteur dit « ${verdict} »`);
  });

  it('un point bloquant : à corriger avant d’appliquer, sans phrase qui l’affaiblit', () => {
    const { summary } = structureReviewerOutput({ verdict: 'à revoir', issues: [{ severity: 'bloquant', message: 'Secret en clair', file: 'a.ts' }, { severity: 'info', message: 'Style' }], recommendations: [] }, 'modele-a', 1);
    expect(summary).toContain('1 point(s) à corriger avant d’appliquer, 1 autre(s) remarque(s).');
    expect(summary).not.toContain('pas un contrôle');
  });

  it('signale quand le REVIEWER est le même modèle que le CODER', () => {
    const structured = structureReviewerOutput(
      { verdict: 'ok', issues: [], recommendations: [] },
      'qwen2.5:3b',
      2,
      { coderModel: 'qwen2.5:3b' },
    );
    expect(structured.sameModelAsCoder).toBe(true);
    expect(structured.independenceNote).toMatch(/même modèle|pas une relecture indépendante/i);
  });

  // Mission 7 (30/12) : la faute était dite, mais rangée en « avertissement » parmi d'autres, et la mission « Réussie ».
  describe('une remarque qui contredit la demande', () => {
    const lue = (contredit: unknown) =>
      reviewerSchema.parse({
        verdict: 'ok',
        issues: [
          { severity: 'info', message: 'Style', contredit_la_demande: 'non' },
          { severity: 'avertissement', file: 'src/etagere.ts', line: 3, message: 'La charge est multipliée au lieu d’être divisée', ...(contredit === undefined ? {} : { contredit_la_demande: contredit }) },
        ],
      });

    it.each([['oui'], ['Oui'], [' oui.'], [true]])('« %s » : la mission est à relire, la phrase en tête', (value) => {
      const structured = structureReviewerOutput(lue(value), 'modele-a', 1);
      expect(structured.contradicts).toBe('src/etagere.ts:3 : La charge est multipliée au lieu d’être divisée');
      expect(structured.summary).toMatch(/^À relire : d’après le relecteur, le code contredit la demande : « src\/etagere\.ts:3 : La charge/);
    });

    it.each([['non'], [false], [undefined], [null], ['oui/non'], ['ouille'], [1]])('« %s » : comme avant', (value) => {
      const structured = structureReviewerOutput(lue(value), 'modele-a', 1);
      expect(structured.contradicts).toBeUndefined();
      expect(structured.summary).not.toContain('À relire');
    });

    it('la consigne du relecteur demande ce champ', () => {
      expect(reviewSystem(JARVIS_PROJECT_PROFILE)).toContain('"contredit_la_demande": "oui|non"');
      expect(reviewSystem(JARVIS_PROJECT_PROFILE)).toContain('« contredit_la_demande »');
    });
  });
});
