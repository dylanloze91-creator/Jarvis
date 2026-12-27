import { describe, expect, it } from 'vitest';
import { lireArguments, lireDiscussions, resumer } from './essai.mjs';

describe('commande essai', () => {
  it('lit une phrase et ses options', () => {
    expect(lireArguments(['--nouvelle', '--lieu', 'enceinte', 'quelle', 'heure ?'])).toEqual({ options: { nouvelle: true, lieu: 'enceinte' }, texte: 'quelle heure ?' });
    expect(() => lireArguments(['--inconnue'])).toThrow('inconnue');
    expect(() => lireArguments(['--lieu', 'cave', 'x'])).toThrow('--lieu');
    expect(() => lireArguments(['--fichier'])).toThrow('valeur');
    expect(() => lireArguments(['--delai', 'abc', 'x'])).toThrow('secondes');
  });

  it('lit des discussions, et refuse une phrase vide', () => {
    expect(lireDiscussions({ tours: ['a', { texte: 'b', accepter: true }] })).toEqual([{ nom: 'discussion 1', tours: [{ texte: 'a' }, { texte: 'b', accepter: true }] }]);
    expect(() => lireDiscussions([{ tours: [] }])).toThrow('Discussion 1');
    expect(() => lireDiscussions([{ tours: [' '] }])).toThrow('Discussion 1');
  });

  it('montre un outil interdit comme tel, et une erreur', () => {
    const texte = resumer({ reponse: '', erreur: 'panne', outils: [{ nom: 'pc_volume', arguments: { valeur: 1 }, interdit: true, statut: 'error', dureeMs: 0 }], dureeMs: 1500, premierMotMs: null });
    expect(texte).toContain('(rien)');
    expect(texte).toContain('ERREUR : panne');
    expect(texte).toContain('interdit en essai');
    expect(texte).toContain('1,5 s');
  });
});
