import { describe, expect, it } from 'vitest';
import { ToolManager } from '../tools/manager.js';
import { ORCHESTRA_TEAMS } from './orchestraTeams.js';
import { teamTurnSetup } from './teamTurn.js';
import { asksFormula, asksWrittenCode } from './writtenCode.js';

describe('du code à écrire, sans outil (tâche 04f)', () => {
  it.each([
    'donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui',
    'une formule Excel pour mon tableur',
    'tu peux me faire une formule pour mon fichier Excel',
    'formule Excel : si A1 est vide, mets 0',
    'donne-moi une formule Excel qui additionne et mets le résultat en C1',
    'une formule Excel qui additionne les heures par projet',
    'fais-moi une regex pour un code postal',
    'une requête SQL qui trouve les doublons',
    'comment je fais une somme en Excel',
    'sur Excel, comment je calcule un pourcentage',
    'dans Excel, donne-moi la formule pour la moyenne',
    'en Excel, quelle formule pour compter',
    'comment faire une recherchev',
    'comment s’écrit une boucle for en Python ?',
    'écris un script Python qui renomme des photos',
    'euh écris-moi une petite fonction JavaScript qui trie une liste',
    'corrige cette formule =SOMME(A1:A3',
    'donne-moi un exemple de code',
    'je voudrais un programme qui compte les mots',
    'c’est quoi une boucle ?',
    'explique-moi cette fonction',
    'comment on écrit une fonction en Python ?',
  ])('sans outil : %s', (phrase) => expect(asksWrittenCode(phrase)).toBe(true));

  it.each([
    'ouvre mon script Python', 'peux-tu me fermer Excel', 'est-ce que tu peux me retrouver le script', 'tu peux installer Python ?',
    'peux tu lancer le programme', 'vas-y lance le script', 'je veux que tu lances le script python', 'il faudrait ouvrir Excel', 'quitte Excel',
    'arrête le script', 'teste mon code', 'compile le projet java', 'crée un fichier Python', 'montre-moi mon script Python', 'explique-moi mon script',
    'lis le code de mon projet', 'corrige le bug dans mon programme', 'corrige le bug dans main.py', 'où est mon script Python ?',
    'écris un script qui trie mes photos et enregistre-le sur le Bureau', 'écris un script, teste-le', 'écris un script et fais-le tourner',
    'écris une formule Excel et enregistre la dans un fichier', 'quel est le code wifi ?', 'donne-moi le code du portail', 'c’est quoi le code de la porte',
    'quel est le programme de ma journée', 'c’est quoi le programme de ce soir', 'en fonction de la météo je fais quoi ?', 'c’est quoi la formule 1 ?',
    'mets la formule dans mon fichier budget', 'cherche le code du portail dans mes notes', 'quel temps fait-il ?', 'envoie le code à Julie',
    'crée un script dans Documents', 'écris un script python dans un nouveau fichier', 'écris un script python et crée un fichier avec',
    'écris une formule excel et copie ça', 'écris une formule Excel et crée le classeur',
    'fais la commande git status', 'peux-tu faire la commande git pull', 'montre-moi la commande git que j’ai tapée', 'explique la formule Excel et ferme Excel',
    'écris un script, puis tu le lances', 'explique-moi le script backup.sh', 'montre-moi le script que tu viens de créer', 'trouve-moi le script de la réunion',
    'quelle est la formule du PC ?', 'c’est quoi la formule chimique de l’eau', 'donne-moi la formule la moins chère pour mon forfait', 'explique-moi la fonction du foie',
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
    expect(asksFormula('donne-moi une autre formule', avant)).toBe(true);
    for (const ordre of ['quand tu as fini, éteins le PC', 'et quand tu as fini, éteins le PC', 'en fait ferme tout', 'pour finir ferme Excel', 'non, pour le moment arrête la musique']) expect(asksWrittenCode(ordre, avant), ordre).toBe(false);
    for (const mission of ['pour le jeu Snake ajoute un menu pause', 'avec Snake fais un jeu complet']) expect(asksFormula(mission, ['c’est quoi une boucle ?']), mission).toBe(false);
  });
});
