import { describe, expect, it } from 'vitest';
import { lireCouleurs } from './couleurs.js';

/**
 * Lecture des consignes de coloriage à la voix pour le Holo desk. Un cas par règle,
 * avec les phrases de la demande. La fonction est pure : aucun modèle, aucun import.
 */

describe('lireCouleurs', () => {
  it('« zones reconnues avec leurs synonymes, dont « là où il faudra un support » »', () => {
    expect(lireCouleurs('mets l\'intérieur en bleu')).toEqual([{ zone: 'interieur', couleur: 'bleu' }]);
    expect(lireCouleurs('colorie en orange là où il faudra un support')).toEqual([{ zone: 'support', couleur: 'orange' }]);
  });

  it('« ordre de la phrase respecté pour plusieurs zones »', () => {
    expect(lireCouleurs("mets l'extérieur en bleu et l'intérieur en rouge")).toEqual([
      { zone: 'exterieur', couleur: 'bleu' },
      { zone: 'interieur', couleur: 'rouge' },
    ]);
    expect(lireCouleurs('mets l\'intérieur en bleu et l\'extérieur en rouge')).toEqual([
      { zone: 'interieur', couleur: 'bleu' },
      { zone: 'exterieur', couleur: 'rouge' },
    ]);
  });

  it('« couleur partagée : une entrée par zone citée, dans l\'ordre de la phrase »', () => {
    expect(lireCouleurs("l'intérieur et l'extérieur en rouge")).toEqual([
      { zone: 'interieur', couleur: 'rouge' },
      { zone: 'exterieur', couleur: 'rouge' },
    ]);
    expect(lireCouleurs("l'extérieur et l'intérieur en rouge")).toEqual([
      { zone: 'exterieur', couleur: 'rouge' },
      { zone: 'interieur', couleur: 'rouge' },
    ]);
  });

  it('« doublon de zone : dernière couleur, une seule entrée »', () => {
    expect(lireCouleurs('mets l\'intérieur en bleu puis l\'intérieur en rouge')).toEqual([{ zone: 'interieur', couleur: 'rouge' }]);
    expect(lireCouleurs('dessine un chat jaune')).toBeNull();
  });

  it('« retrait des couleurs »', () => {
    expect(lireCouleurs('remets sans couleur')).toBe('enlever');
    expect(lireCouleurs('enlève les couleurs')).toBe('enlever');
    expect(lireCouleurs('retire les couleurs')).toBe('enlever');
    expect(lireCouleurs('mets les supports en vert')).toEqual([{ zone: 'support', couleur: 'vert' }]);
  });

  it('« phrase incomplète → null »', () => {
    expect(lireCouleurs('en jaune')).toBeNull();
    expect(lireCouleurs('mets les parois intérieures')).toBeNull();
    // Garde : un code qui rendrait toujours null ne passerait pas. La demande donne ce départ ailleurs.
    expect(lireCouleurs('mets l\'intérieur en bleu')).toEqual([{ zone: 'interieur', couleur: 'bleu' }]);
  });

  it('« majuscules, accents et ponctuation ignorés »', () => {
    expect(lireCouleurs('Mets LES PAROIS INTÉRIEURES en JAUNE !')).toEqual([{ zone: 'interieur', couleur: 'jaune' }]);
    expect(lireCouleurs('en jaune')).toBeNull();
    // Formes fléchies : la couleur rendue reste la forme normalisée.
    expect(lireCouleurs("mets l'extérieur en bleue")).toEqual([{ zone: 'exterieur', couleur: 'bleu' }]);
    expect(lireCouleurs('mets les supports en verts')).toEqual([{ zone: 'support', couleur: 'vert' }]);
    expect(lireCouleurs("mets l'intérieur en rougeâtre")).toEqual([{ zone: 'interieur', couleur: 'rouge' }]);
    // Garde anti sous-chaîne parasite : « vertugadin » ne contient pas « vert » aux limites de mot.
    expect(lireCouleurs("dessine un vertugadin à l'intérieur")).toBeNull();
  });

  it('« phrases hors pièce → null malgré zone et couleur apparentes »', () => {
    expect(lireCouleurs('mets la lumière en rouge à l\'intérieur de la maison')).toBeNull();
    expect(lireCouleurs('mets le dehors en rouge')).toEqual([{ zone: 'exterieur', couleur: 'rouge' }]);
  });

  it('« zone après « à » »', () => {
    expect(lireCouleurs('mets du jaune à l\'intérieur')).toEqual([{ zone: 'interieur', couleur: 'jaune' }]);
    expect(lireCouleurs('mets du gris à l\'extérieur')).toEqual([{ zone: 'exterieur', couleur: 'gris' }]);
  });

  it('« zone après « sur » »', () => {
    expect(lireCouleurs('mets du rouge sur les supports')).toEqual([{ zone: 'support', couleur: 'rouge' }]);
    expect(lireCouleurs('mets du rouge sur l\'intérieur')).toEqual([{ zone: 'interieur', couleur: 'rouge' }]);
  });

  it('« deux zones « à » et sans préposition, dans l\'ordre de la phrase »', () => {
    expect(lireCouleurs('en bleu à l\'extérieur et en vert dedans')).toEqual([
      { zone: 'exterieur', couleur: 'bleu' },
      { zone: 'interieur', couleur: 'vert' },
    ]);
    expect(lireCouleurs('en vert à l\'intérieur et en bleu dehors')).toEqual([
      { zone: 'interieur', couleur: 'vert' },
      { zone: 'exterieur', couleur: 'bleu' },
    ]);
  });

  it('« zone avant la couleur »', () => {
    expect(lireCouleurs('à l\'intérieur mets du gris')).toEqual([{ zone: 'interieur', couleur: 'gris' }]);
    expect(lireCouleurs('sur les supports mets du jaune')).toEqual([{ zone: 'support', couleur: 'jaune' }]);
  });

  it('« sujet non-pièce : lumière/lampe → null »', () => {
    expect(lireCouleurs('mets les lampes en bleu dedans')).toBeNull();
    expect(lireCouleurs('mets l\'intérieur en bleu')).toEqual([{ zone: 'interieur', couleur: 'bleu' }]);
  });

  it('« sujet non-pièce : maison → null malgré zone et couleur »', () => {
    expect(lireCouleurs('peins l\'extérieur de la maison en blanc')).toBeNull();
    expect(lireCouleurs('mets l\'extérieur en blanc')).toEqual([{ zone: 'exterieur', couleur: 'blanc' }]);
  });

  it('« « l\'intérieur de la pièce » reste notre pièce »', () => {
    expect(lireCouleurs('mets du rouge à l\'intérieur de la pièce')).toEqual([{ zone: 'interieur', couleur: 'rouge' }]);
    expect(lireCouleurs('mets du rouge à l\'intérieur de la maison')).toBeNull();
  });
});