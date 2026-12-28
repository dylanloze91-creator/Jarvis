import { describe, expect, it } from 'vitest';
import { ToolManager } from '../tools/manager.js';
import { ORCHESTRA_TEAMS } from './orchestraTeams.js';
import { teamTurnSetup } from './teamTurn.js';
import { asksFormula, asksWrittenCode } from './writtenCode.js';

describe('du code à écrire, sans outil (tâche 04f)', () => {
  it.each([
    'donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui',
    'écris un script Python qui renomme des photos',
    'c’est quoi une boucle ?',
    'explique-moi cette fonction',
    'fais-moi une regex pour un code postal',
    'une requête SQL qui trouve les doublons',
    'donne-moi la commande PowerShell pour lancer un programme',
    'une formule qui cherche une valeur dans la colonne A',
  ])('sans outil : %s', (phrase) => expect(asksWrittenCode(phrase)).toBe(true));

  it.each([
    'ouvre mon script Python',
    'Jarvis, tu peux lancer le programme de sauvegarde',
    'écris un script qui trie mes photos et enregistre-le sur le Bureau',
    'corrige le bug dans main.py',
    'mets la formule dans mon fichier budget',
    'cherche le code du portail dans mes notes',
    'quel temps fait-il ?',
    'envoie le code à Julie',
  ])('garde le filet : %s', (phrase) => expect(asksWrittenCode(phrase)).toBe(false));

  it('le tour de l’équipe Code : aucun outil pour une formule, le filet pour le reste et pour les autres équipes', () => {
    const noms = (team: 'code' | 'web', request: string): string[] =>
      teamTurnSetup(new ToolManager(), { index: 0, team, last: false }, ORCHESTRA_TEAMS, [], { request }).names;
    const formule = 'donne-moi une formule Excel qui additionne la colonne B';
    expect(noms('code', formule)).toEqual([]);
    expect(noms('code', 'ouvre mon script Python')).toContain('changer_de_famille');
    expect(noms('web', formule)).toContain('changer_de_famille');
  });

  it('une formule n’est jamais une mission, un script peut l’être', () => {
    expect(asksFormula('donne-moi une formule Excel qui additionne la colonne B')).toBe(true);
    expect(asksFormula('fais-moi un script Python qui trie des photos')).toBe(false);
    expect(asksFormula('crée une application qui corrige des formules')).toBe(false);
  });

  it('la suite d’une demande de code, sauf un geste', () => {
    const avant = ['donne-moi une formule Excel'];
    expect(asksWrittenCode('et quand c’est non ?', avant)).toBe(true);
    expect(asksWrittenCode('enregistre-la dans un fichier', avant)).toBe(false);
    expect(asksWrittenCode('et quand c’est non ?', ['mets du jazz'])).toBe(false);
  });
});
