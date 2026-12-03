import { describe, expect, it } from 'vitest';
import { QUESTION_UN_MOT, QUESTION_VEILLE, classer, compter, lireUnMot } from './yeux-banc-impressions.mjs';

describe('banc de vision sur les photos d’impression', () => {
  it('pose la question de la veille mot pour mot, et une question fermée', () => {
    expect(QUESTION_VEILLE).toBe("L'impression se passe-t-elle bien ?");
    expect(QUESTION_UN_MOT).toContain('OK ou PROBLEME');
  });

  it('lit le premier des deux mots, sans casse ni accent', () => {
    expect(lireUnMot('OK. La pièce monte bien.')).toBe('ok');
    expect(lireUnMot('Problème : des fils partout.')).toBe('alerte');
    expect(lireUnMot('PROBLEME, même si le plateau semble ok.')).toBe('alerte');
    expect(lireUnMot('ok, aucun problème visible')).toBe('ok');
  });

  it('une réponse sans aucun des deux mots est illisible, jamais devinée', () => {
    expect(lireUnMot('Il est difficile de dire.')).toBeNull();
    expect(lireUnMot('')).toBeNull();
    expect(lireUnMot('Le bloc est bien posé.')).toBeNull();
  });

  it('range un verdict face à l’étiquette de l’utilisateur', () => {
    expect(classer('bonne', 'ok')).toBe('bonne-reponse');
    expect(classer('bonne', 'alerte')).toBe('fausse-alerte');
    expect(classer('défaut : spaghetti', 'alerte')).toBe('bonne-reponse');
    expect(classer('défaut : spaghetti', 'ok')).toBe('probleme-rate');
    expect(classer('bonne', 'incertain')).toBe('incertain');
    expect(classer('défaut : décollement', null)).toBe('illisible');
  });

  it('compte chaque photo une seule fois', () => {
    const lignes = [
      { etiquette: 'bonne', q: { rang: 'bonne-reponse' } },
      { etiquette: 'bonne', q: { rang: 'fausse-alerte' } },
      { etiquette: 'défaut : spaghetti', q: { rang: 'bonne-reponse' } },
      { etiquette: 'défaut : spaghetti', q: { rang: 'probleme-rate' } },
      { etiquette: 'bonne', q: { rang: 'incertain' } },
      { etiquette: 'bonne', q: { rang: 'illisible' } },
      { etiquette: 'bonne' },
    ];
    const c = compter(lignes, 'q');
    expect(c).toMatchObject({ photos: 6, bonnes: 2, faussesAlertes: 1, problemesRates: 1, incertains: 1, illisibles: 1, sansProbleme: 4, avecProbleme: 2, bonnesSansProbleme: 1, bonnesAvecProbleme: 1 });
    expect(c.bonnes + c.faussesAlertes + c.problemesRates + c.incertains + c.illisibles).toBe(c.photos);
  });
});
