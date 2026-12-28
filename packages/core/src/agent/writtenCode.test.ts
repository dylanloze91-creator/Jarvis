import { describe, expect, it } from 'vitest';
import { ToolManager } from '../tools/manager.js';
import { ORCHESTRA_TEAMS } from './orchestraTeams.js';
import { teamTurnSetup } from './teamTurn.js';
import { asksFormula, asksWrittenCode } from './writtenCode.js';

describe('du code à écrire, sans outil (tâche 04f)', () => {
  it.each([
    'ouvre mon script Python', 'peux-tu me fermer Excel', 'est-ce que tu peux me retrouver le script', 'tu peux installer Python ?',
    'peux tu lancer le programme', 'vas-y lance le script', 'je veux que tu lances le script python', 'il faudrait ouvrir Excel', 'quitte Excel',
    'arrête le script', 'teste mon code', 'compile le projet java', 'crée un fichier Python', 'montre-moi mon script Python', 'explique-moi mon script',
    'lis le code de mon projet', 'corrige le bug dans mon programme', 'corrige le bug dans main.py', 'où est mon script Python ?',
    'écris un script qui trie mes photos et enregistre-le sur le Bureau', 'écris un script, teste-le', 'écris un script et fais-le tourner',
    'écris une formule Excel et enregistre la dans un fichier', 'quel est le code wifi ?', 'donne-moi le code du portail', 'c’est quoi le code de la porte',
    'quel est le programme de ma journée', 'c’est quoi le programme de ce soir', 'en fonction de la météo je fais quoi ?', 'c’est quoi la formule 1 ?',
    'mets la formule dans mon fichier budget', 'cherche le code du portail dans mes notes', 'quel temps fait-il ?', 'envoie le code à Julie',
    'donne-moi un code promo', 'montre-moi le script de sauvegarde sur le Bureau',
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
    expect(asksFormula('une formule Excel qui additionne les heures par projet')).toBe(true);
    expect(asksFormula('c’est quoi une boucle ?')).toBe(true);
    expect(asksFormula('fais-moi un script Python qui trie des photos')).toBe(false);
    expect(asksFormula('crée une application qui corrige des formules')).toBe(false);
  });

  it('la suite d’une demande de code, sauf un geste', () => {
    const avant = ['donne-moi une formule Excel'];
    expect(asksWrittenCode('et quand c’est non ?', avant)).toBe(true);
    expect(asksWrittenCode('enregistre-la dans un fichier', avant)).toBe(false);
    expect(asksWrittenCode('et quand c’est non ?', ['mets du jazz'])).toBe(false);
    expect(asksWrittenCode('et avec une deuxième condition ?', [...avant, 'et quand c’est non ?'])).toBe(true);
    expect(asksWrittenCode('fais-le', ['ouvre mon script python'])).toBe(false);
    expect(asksWrittenCode('et pour demain ?', [...avant, 'quel temps fait-il ?'])).toBe(false);
    expect(asksFormula('et quand c’est non ?', avant)).toBe(true);
  });
});
