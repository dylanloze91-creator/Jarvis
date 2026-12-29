import { describe, expect, it } from 'vitest';
import { garderIdee, type Idee } from './idees.js';

describe('garderIdee', () => {
  it('garde le texte mot pour mot (avec trim)', () => {
    const maintenant = new Date('2023-01-01T00:00:00Z');
    const { idees, ajoutee } = garderIdee([], {
      id: '1',
      texte: '  Bonjour\nmonde  ',
      maintenant,
    });

    expect(ajoutee).not.toBeNull();
    expect(ajoutee!.texte).toBe('Bonjour\nmonde');
    expect(idees).toHaveLength(1);
    expect(idees[0]).toBe(ajoutee);
  });

  it('retourne null et ne change pas la liste si le texte est vide', () => {
    const maintenant = new Date('2023-01-01T00:00:00Z');
    const listeInitiale: readonly Idee[] = [];
    const { idees, ajoutee } = garderIdee(listeInitiale, {
      id: '1',
      texte: '   \n\n  ',
      maintenant,
    });

    expect(ajoutee).toBeNull();
    expect(idees).toBe(listeInitiale);
    expect(idees).toHaveLength(0);
  });

  it('une idée neuve a l\'etat "neuve" et se met à la fin', () => {
    const maintenant = new Date('2023-01-01T00:00:00Z');
    const idee1: Idee = { id: '1', texte: 'A', date: maintenant.toISOString(), projet: null, etat: 'gardee' };
    const listeInitiale: readonly Idee[] = [idee1];

    const { idees, ajoutee } = garderIdee(listeInitiale, {
      id: '2',
      texte: 'B',
      maintenant,
    });

    expect(ajoutee!.etat).toBe('neuve');
    expect(idees).toHaveLength(2);
    expect(idees[0]).toBe(idee1);
    expect(idees[1]).toBe(ajoutee);
  });

  it('gère le projet : null si absent ou vide, sinon trimé', () => {
    const maintenant = new Date('2023-01-01T00:00:00Z');
    
    const sansProjet = garderIdee([], { id: '1', texte: 'A', maintenant });
    expect(sansProjet.ajoutee!.projet).toBeNull();

    const projetVide = garderIdee([], { id: '1', texte: 'A', maintenant, projet: '   ' });
    expect(projetVide.ajoutee!.projet).toBeNull();

    const avecProjet = garderIdee([], { id: '1', texte: 'A', maintenant, projet: '  Projet X  ' });
    expect(avecProjet.ajoutee!.projet).toBe('Projet X');
  });

  it('deux idées avec le même texte restent deux idées', () => {
    const maintenant = new Date('2023-01-01T00:00:00Z');
    const { idees } = garderIdee([], { id: '1', texte: 'Doublon', maintenant });
    const { idees: idees2 } = garderIdee(idees, { id: '2', texte: 'Doublon', maintenant });

    expect(idees2).toHaveLength(2);
    expect(idees2[0].texte).toBe('Doublon');
    expect(idees2[1].texte).toBe('Doublon');
  });

  it('lève une erreur en français si l\'id existe déjà', () => {
    const maintenant = new Date('2023-01-01T00:00:00Z');
    const { idees } = garderIdee([], { id: 'unique', texte: 'A', maintenant });

    expect(() => garderIdee(idees, { id: 'unique', texte: 'B', maintenant })).toThrow(
      "L'identifiant « unique » est déjà utilisé."
    );
  });

  it('ne mute jamais la liste d\'entrée ni ses idées', () => {
    const maintenant = new Date('2023-01-01T00:00:00Z');
    const idee1: Idee = { id: '1', texte: 'A', date: maintenant.toISOString(), projet: null, etat: 'neuve' };
    const listeInitiale: readonly Idee[] = [idee1];
    const copieListe = [...listeInitiale];

    const { idees } = garderIdee(listeInitiale, { id: '2', texte: 'B', maintenant });

    expect(listeInitiale).toEqual(copieListe);
    expect(listeInitiale).toHaveLength(1);
    expect(idees).toHaveLength(2);
    expect(idees[0]).toBe(idee1);
  });

  it('utilise la date et l\'id fournis par l\'appelant', () => {
    const maintenant = new Date('2023-12-25T10:00:00Z');
    const { ajoutee } = garderIdee([], { id: 'mon-id', texte: 'Test', maintenant });

    expect(ajoutee!.id).toBe('mon-id');
    expect(ajoutee!.date).toBe(maintenant.toISOString());
  });
});