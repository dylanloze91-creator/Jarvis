import { describe, expect, it } from 'vitest';
import { COMPARE_TURN_PROMPT, comparisonSearchPlan, detectComparisonIntent } from './compareIntent.js';
import { planCurrentInfoTurn } from './homePlace.js';

/**
 * 22 décembre 2026 : « Compare-moi deux alimentations de 1000 W » a reçu « je vous suggère de
 * consulter des sites spécialisés comme NotebookCheck ou PassMark », sans aucune recherche.
 */
describe('detectComparisonIntent', () => {
  it('un achat : produit, caractéristique ou mot d’achat', () => {
    const ACHATS: Array<[string, string]> = [
      ['Compare-moi deux alimentations de 1000 W', 'alimentations de 1000 W'],
      ['Réfléchis bien, compare-moi deux alimentations de 1000 watts', 'alimentations de 1000 watts'],
      ['Compare-moi deux alimentations de 1000 watts, prends ton temps', 'alimentations de 1000 watts'],
      ['Jarvis, compare l’iPhone 16 et le Pixel 9', "l'iPhone 16 et le Pixel 9"],
      ['Quel est le meilleur écran 27 pouces pour jouer ?', 'écran 27 pouces pour jouer'],
      ['quelle est la meilleure carte graphique à moins de 500 euros', 'carte graphique à moins de 500 euros'],
      ['Quelle alimentation choisir pour une RTX 5080 ?', 'Quelle alimentation choisir pour une RTX 5080'],
      ['Fais-moi un comparatif des aspirateurs robots', 'aspirateurs robots'],
      ['Je veux acheter un casque sans fil, lequel prendre ?', 'Je veux acheter un casque sans fil, lequel prendre'],
      ['Compare les forfaits de Free et de Sosh avant d’acheter', 'forfaits de Free et de Sosh'],
    ];
    for (const [text, subject] of ACHATS) {
      const intent = detectComparisonIntent(text);
      expect(intent?.kind, text).toBe('achat');
      expect(intent?.subject, text).toBe(subject);
    }
  });

  it('une comparaison qui n’est pas un achat', () => {
    for (const text of [
      'Compare Python et JavaScript',
      'Compare la France et l’Allemagne',
      'Quel est le meilleur film de Christopher Nolan ?',
      'Linux vs Windows',
    ]) {
      expect(detectComparisonIntent(text)?.kind, text).toBe('comparaison');
    }
  });

  it('ne dit rien dans le doute : mes fichiers, du code, un conseil, la musique, la météo, Jarvis lui-même', () => {
    for (const text of [
      'Compare ces deux fichiers',
      'Compare mes deux derniers mails',
      'Compare ces deux fonctions et dis-moi laquelle est la plus rapide',
      'Quelle est la meilleure façon de trier une liste en Python ?',
      'Quel est le meilleur moment pour tailler un rosier ?',
      'explique-moi la différence entre la RAM et la VRAM',
      'Compare la météo de Paris et de Lyon',
      'Quel est ton meilleur souvenir ?',
      'Mets le meilleur album de Daft Punk',
      'Quel est le meilleur cours en bourse aujourd’hui',
      'avant d’acheter',
      'Ouvre le comparateur',
      'Bonjour Jarvis, comment vas-tu ?',
      'Quelle heure est-il ?',
    ]) {
      expect(detectComparisonIntent(text), text).toBeNull();
    }
  });
});

describe('comparisonSearchPlan', () => {
  const now = new Date('2026-12-22T18:48:00+01:00');

  it('prépare une vraie recherche : comparatif, tests et avis, prix', () => {
    const plan = comparisonSearchPlan('Compare-moi deux alimentations de 1000 W', now);
    expect(plan).toMatchObject({
      kind: 'compare',
      query: 'comparatif alimentations de 1000 W 2026',
      newsQuery: 'alimentations de 1000 W',
      preferNews: false,
      complex: true,
    });
    expect(plan?.researchQueries).toEqual([
      'comparatif alimentations de 1000 W 2026',
      'meilleur alimentations de 1000 W 2026 test avis',
      'alimentations de 1000 W prix',
    ]);
  });

  it('une comparaison sans achat cherche les différences', () => {
    const plan = comparisonSearchPlan('Compare Python et JavaScript', now);
    expect(plan?.researchQueries[1]).toBe('Python et JavaScript différences avantages inconvénients');
  });

  it('le tour de recherche de l’agent prend la comparaison avant tout le reste', () => {
    const turn = planCurrentInfoTurn('Compare-moi deux alimentations de 1000 W', now, null);
    expect(turn.action).toBe('search');
    expect(turn.action === 'search' && turn.plan.kind).toBe('compare');
    // Une question d'actualité garde son chemin d'avant.
    const news = planCurrentInfoTurn('Quelles sont les actualités du jour ?', now, null);
    expect(news.action === 'search' && news.plan.kind).toBe('news');
    expect(planCurrentInfoTurn('Bonjour', now, null).action).toBe('none');
  });

  it('la consigne interdit de renvoyer vers un site', () => {
    expect(COMPARE_TURN_PROMPT).toContain('ne le renvoie jamais vers un site');
    expect(COMPARE_TURN_PROMPT).toContain('modèles précis');
    expect(COMPARE_TURN_PROMPT).toContain('ne réponds pas de mémoire');
  });
});
