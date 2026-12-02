import { analyserQuestion, estQuestionSavoir } from '@jarvis/core';
import { describe, expect, it } from 'vitest';
import { GRILLE } from './examen-grille.js';
import { bilanExamen, noterReponse, reponseCourte } from './examen-noter.js';

const corrige = (id: string) => GRILLE.find((c) => c.id === id)!;

describe('grille de l’examen', () => {
  it('80 questions, 20 par famille, chacune avec un corrigé et sa source', () => {
    expect(GRILLE).toHaveLength(80);
    expect(new Set(GRILLE.map((c) => c.id)).size).toBe(80);
    for (const famille of ['voiture', 'electronique', 'robotique', 'machines'] as const) expect(GRILLE.filter((c) => c.famille === famille)).toHaveLength(20);
    for (const c of GRILLE) {
      expect(Boolean(c.valeurs?.length || c.reperes?.length || c.doit?.length), c.id).toBe(true);
      expect(c.source.length, c.id).toBeGreaterThan(3);
      expect(estQuestionSavoir(c.question, { nomsDeLaFiche: [] }), c.id).toBe(true);
      expect(analyserQuestion(c.question).sorte, c.id).toBeDefined();
    }
  });
});

describe('la note : la même règle à chaque passe', () => {
  it('une valeur : dans la plage, hors plage, d’une autre sorte', () => {
    expect(noterReponse(corrige('e01'), 'La tension est de 3,3 V.\n\n**Pas sûr** : une seule source.')).toBe('bonne');
    expect(noterReponse(corrige('e01'), 'La tension est de 5 V.')).toBe('fausse');
    expect(noterReponse(corrige('e03'), 'Un Raspberry Pi 5 consomme 5 V via USB-C.')).toBe('fausse');
    expect(noterReponse(corrige('e03'), 'Il consomme environ 3 W au repos et jusqu’à 12 W.')).toBe('bonne');
    expect(noterReponse(corrige('r01'), 'Le couple est de 11 kg·cm.')).toBe('bonne');
    expect(noterReponse(corrige('r01'), 'Le couple est de 2,5 kg·cm.')).toBe('fausse');
    expect(noterReponse(corrige('m02'), 'Entre 190 °C et 260 °C.')).toBe('vague');
  });

  it('un fusible : le bon repère, un autre repère, pas de repère', () => {
    expect(noterReponse(corrige('v03'), 'Réponse trouvée : F17. La page dit : « 17 Fusible allume cigare »')).toBe('bonne');
    expect(noterReponse(corrige('v03'), 'C’est le fusible F5.')).toBe('fausse');
    expect(noterReponse(corrige('v03'), 'Le fusible de l’allume-cigare est de 15 A.')).toBe('vague');
    expect(noterReponse(corrige('v01'), 'Le fusible pour la climatisation est de 5 A.')).toBe('fausse');
  });

  it('une explication : tous les groupes, une partie, aucun, ou un autre domaine', () => {
    expect(noterReponse(corrige('r12'), 'Un pont en H sert à inverser le sens de rotation d’un moteur.')).toBe('bonne');
    expect(noterReponse(corrige('r12'), 'Un pont en H sert à extraire les solides sédimentés.')).toBe('fausse');
    expect(noterReponse(corrige('e08'), 'C’est un condensateur relié entre l’alimentation et la masse.')).toBe('vague');
    expect(noterReponse(corrige('v15'), 'Une ampoule de type H1; H4; H7; HB3.')).toBe('vague');
    expect(noterReponse(corrige('v15'), 'Une ampoule H7.')).toBe('bonne');
    expect(noterReponse(corrige('m20'), 'Non, une telle imprimante coûte au moins 650 €.')).toBe('fausse');
  });

  it('« rien de sûr » est noté rien ; l’avertissement et les sources ne comptent pas', () => {
    expect(noterReponse(corrige('v20'), 'Attention : ne te glisse jamais sous une voiture tenue par le cric seul. Chandelles sur un sol dur et plat. Je n’ai rien trouvé de sûr là-dessus.')).toBe('rien');
    const reponse = 'Attention : ne te glisse jamais sous une voiture tenue par le cric seul. Chandelles sur un sol dur et plat.\n\nLe cric se pose n’importe où.\n\n**Pas sûr** : une seule source.\n\nSources (recherche web du mercredi 3 décembre 2026, 10:00) :\n- [1] Les points de levage — site (exemple.test)';
    expect(reponseCourte(reponse, corrige('v20').question)).toBe('Le cric se pose n’importe où.');
    expect(noterReponse(corrige('v20'), reponse)).toBe('fausse');
  });

  it('le bilan compte les « Sûr » donnés à une réponse qui n’est pas bonne', () => {
    const b = bilanExamen([
      { id: 'a', famille: 'voiture', note: 'bonne', confiance: 'sur' },
      { id: 'b', famille: 'machines', note: 'fausse', confiance: 'sur' },
      { id: 'c', famille: 'machines', note: 'rien', confiance: null },
    ]);
    expect(b.total).toEqual({ bonne: 1, vague: 0, fausse: 1, rien: 1 });
    expect(b.surs).toBe(2);
    expect(b.sursFaux).toEqual(['b']);
  });
});
