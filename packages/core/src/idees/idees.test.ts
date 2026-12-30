import { describe, expect, it } from 'vitest';
import { garderIdee, relireIdees, changerIdee, reprendreIdee, type Idee } from './idees.js';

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

describe('relireIdees', () => {
  const idee1: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: 'Projet X', etat: 'neuve' };
  const idee2: Idee = { id: '2', texte: 'B', date: '2023-01-03T00:00:00Z', projet: 'Projet Y', etat: 'gardee' };
  const idee3: Idee = { id: '3', texte: 'C', date: '2023-01-02T00:00:00Z', projet: 'projet x', etat: 'ecartee' };
  const idee4: Idee = { id: '4', texte: 'D', date: '2023-01-03T00:00:00Z', projet: 'PROJET X', etat: 'passee' };
  const idee5: Idee = { id: '5', texte: 'E', date: '2023-01-04T00:00:00Z', projet: null, etat: 'neuve' };

  it('trie par date décroissante (la plus récente d\'abord)', () => {
    const liste: readonly Idee[] = [idee1, idee2, idee5];
    const resultat = relireIdees(liste);

    expect(resultat[0].id).toBe('5'); // 2023-01-04
    expect(resultat[1].id).toBe('2'); // 2023-01-03
    expect(resultat[2].id).toBe('1'); // 2023-01-01
  });

  it('préserve l\'ordre d\'origine à date égale (tri stable)', () => {
    const liste: readonly Idee[] = [idee2, idee4]; // Les deux ont la date 2023-01-03
    const resultat = relireIdees(liste);

    expect(resultat[0].id).toBe('2'); // Doit rester en premier
    expect(resultat[1].id).toBe('4'); // Doit rester en second
  });

  it('exclut les idées écartées par défaut', () => {
    const liste: readonly Idee[] = [idee1, idee2, idee3, idee4];
    const resultat = relireIdees(liste);

    expect(resultat.find(i => i.id === '3')).toBeUndefined();
    expect(resultat).toHaveLength(3);
  });

  it('filtre par état si demandé, y compris "ecartee"', () => {
    const liste: readonly Idee[] = [idee1, idee2, idee3, idee4];
    
    const neuves = relireIdees(liste, { etat: 'neuve' });
    expect(neuves).toHaveLength(1);
    expect(neuves[0].id).toBe('1');

    const ecartees = relireIdees(liste, { etat: 'ecartee' });
    expect(ecartees).toHaveLength(1);
    expect(ecartees[0].id).toBe('3');
  });

  it('filtre par projet en ignorant la casse, les accents et les espaces autour', () => {
    const liste: readonly Idee[] = [idee1, idee2, idee3, idee4];
    
    const projetX = relireIdees(liste, { projet: '  Projet X  ' });
    expect(projetX).toHaveLength(2);
    expect(projetX.map(i => i.id).sort()).toEqual(['1', '4']);

    const projetY = relireIdees(liste, { projet: 'projet y' });
    expect(projetY).toHaveLength(1);
    expect(projetY[0].id).toBe('2');
  });

  it('projet : sans regarder majuscules, accents ni espaces autour', () => {
    const ideeAvecAccent: Idee = { id: '6', texte: 'F', date: '2023-01-05T00:00:00Z', projet: 'Projet Café', etat: 'neuve' };
    const liste: readonly Idee[] = [ideeAvecAccent];
    
    const resultat = relireIdees(liste, { projet: 'projet café' });
    expect(resultat).toHaveLength(1);
    expect(resultat[0].id).toBe('6');
  });

  it('filtre par période avec bornes incluses', () => {
    const liste: readonly Idee[] = [idee1, idee2, idee3, idee4, idee5];
    
    const depuis = new Date('2023-01-02T00:00:00Z');
    const jusque = new Date('2023-01-03T00:00:00Z');
    
    const resultat = relireIdees(liste, { depuis, jusque });
    
    // idee3 est exclue car etat='ecartee' (exclusion par défaut)
    expect(resultat).toHaveLength(2);
    expect(resultat.map(i => i.id).sort()).toEqual(['2', '4']);
  });

  it('combine plusieurs critères (tout doit être vrai)', () => {
    const liste: readonly Idee[] = [idee1, idee2, idee3, idee4, idee5];
    
    const depuis = new Date('2023-01-01T00:00:00Z');
    const jusque = new Date('2023-01-03T00:00:00Z');
    
    const resultat = relireIdees(liste, { 
      projet: 'projet x', 
      etat: 'neuve',
      depuis,
      jusque
    });
    
    expect(resultat).toHaveLength(1);
    expect(resultat[0].id).toBe('1');
  });

  it('ne modifie jamais la liste d\'entrée', () => {
    const liste: readonly Idee[] = [idee1, idee2, idee3];
    const copieListe = [...liste];
    
    relireIdees(liste, { etat: 'neuve' });
    
    expect(liste).toEqual(copieListe);
    expect(liste).toHaveLength(3);
  });
});
it('relire : un projet écrit sans accent est retrouvé, et l’inverse', () => {
  const idee: Idee = { id: 'a', texte: 'x', date: '2026-01-05T00:00:00Z', projet: 'Étagère', etat: 'neuve' };
  expect(relireIdees([idee], { projet: 'etagere' })).toHaveLength(1);
  expect(relireIdees([{ ...idee, projet: 'etagere' }], { projet: ' ÉTAGÈRE ' })).toHaveLength(1);
});

describe('changerIdee', () => {
  const idee1: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: 'Projet X', etat: 'gardee' };
  const idee2: Idee = { id: '2', texte: 'B', date: '2023-01-02T00:00:00Z', projet: null, etat: 'neuve' };

  it('rend une nouvelle liste sans muter la liste ni ses idées', () => {
    const liste: readonly Idee[] = [idee1, idee2];
    const copieListe = [...liste];

    const resultat = changerIdee(liste, '1', { projet: 'Projet Y' });

    expect(resultat).not.toBe(liste);
    expect(liste).toEqual(copieListe);
    expect(resultat[0]).not.toBe(idee1);
    expect(resultat[1]).toBe(idee2);
  });

  it('ce qui est omis ne change pas : projet et état conservés, texte et date égaux à l’original', () => {
    const liste: readonly Idee[] = [idee1];
    const resultat = changerIdee(liste, '1', {});

    expect(resultat[0].projet).toBe('Projet X');
    expect(resultat[0].etat).toBe('gardee');
    expect(resultat[0].texte).toBe(idee1.texte);
    expect(resultat[0].date).toBe(idee1.date);
    expect(resultat[0].id).toBe('1');
  });

  it('projet null, vide ou plein d’espaces enlève le projet ; sinon on enlève les espaces autour', () => {
    const liste: readonly Idee[] = [idee1];

    expect(changerIdee(liste, '1', { projet: null })[0].projet).toBeNull();
    expect(changerIdee(liste, '1', { projet: '' })[0].projet).toBeNull();
    expect(changerIdee(liste, '1', { projet: '   ' })[0].projet).toBeNull();
    expect(changerIdee(liste, '1', { projet: ' x ' })[0].projet).toBe('x');
    expect(changerIdee(liste, '1', { projet: '  Projet Y  ' })[0].projet).toBe('Projet Y');
  });

  it('change l’état demandé', () => {
    const liste: readonly Idee[] = [idee2];
    expect(changerIdee(liste, '2', { etat: 'ecartee' })[0].etat).toBe('ecartee');
  });

  it('l’ordre de la liste ne change pas', () => {
    const liste: readonly Idee[] = [idee1, idee2];
    const resultat = changerIdee(liste, '2', { etat: 'passee' });

    expect(resultat.map(i => i.id)).toEqual(['1', '2']);
  });

  it('lève une erreur en français citant l’identifiant inconnu', () => {
    const liste: readonly Idee[] = [idee1];
    expect(() => changerIdee(liste, 'inconnu', { etat: 'gardee' })).toThrow(
      "Aucune idée ne porte l'identifiant « inconnu »."
    );
  });
});

describe('reprendreIdee', () => {
  it('rend l’état d’avant après un écartement', () => {
    const idee: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: 'Projet X', etat: 'gardee' };
    const ecartee = changerIdee([idee], '1', { etat: 'ecartee' });
    const reprise = reprendreIdee(ecartee, '1');

    expect(reprise[0].etat).toBe('gardee');
  });

  it('rend l’état d’avant même après deux écartements de suite', () => {
    const idee: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: null, etat: 'neuve' };
    const ecartee1 = changerIdee([idee], '1', { etat: 'ecartee' });
    const ecartee2 = changerIdee(ecartee1, '1', { etat: 'ecartee' });
    const reprise = reprendreIdee(ecartee2, '1');

    expect(reprise[0].etat).toBe('neuve');
  });

  it('une vieille idée écartée dont on ne connaît pas l’état d’avant redevient « neuve »', () => {
    const idee: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: null, etat: 'ecartee' };
    const reprise = reprendreIdee([idee], '1');

    expect(reprise[0].etat).toBe('neuve');
  });

  it('la clé etatAvant est absente après la reprise', () => {
    const idee: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: null, etat: 'gardee' };
    const ecartee = changerIdee([idee], '1', { etat: 'ecartee' });
    const reprise = reprendreIdee(ecartee, '1');

    expect('etatAvant' in reprise[0]).toBe(false);
    expect(reprise[0].etatAvant).toBeUndefined();
  });

  it('reprendre une idée qui n’est pas écartée ne change rien', () => {
    const idee: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: null, etat: 'gardee' };
    const liste: readonly Idee[] = [idee];
    const resultat = reprendreIdee(liste, '1');

    expect(resultat[0]).toEqual(idee);
  });

  it('préserve le texte, la date, le projet et l’ordre', () => {
    const idee1: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: 'Projet X', etat: 'gardee' };
    const idee2: Idee = { id: '2', texte: 'B', date: '2023-01-02T00:00:00Z', projet: null, etat: 'neuve' };
    const ecartee = changerIdee([idee1, idee2], '1', { etat: 'ecartee' });
    const reprise = reprendreIdee(ecartee, '1');

    expect(reprise.map(i => i.id)).toEqual(['1', '2']);
    expect(reprise[0].texte).toBe('A');
    expect(reprise[0].date).toBe('2023-01-01T00:00:00Z');
    expect(reprise[0].projet).toBe('Projet X');
  });

  it('lève une erreur en français citant l’identifiant inconnu', () => {
    const idee: Idee = { id: '1', texte: 'A', date: '2023-01-01T00:00:00Z', projet: null, etat: 'gardee' };
    expect(() => reprendreIdee([idee], 'inconnu')).toThrow(
      "Aucune idée ne porte l'identifiant « inconnu »."
    );
  });
});
