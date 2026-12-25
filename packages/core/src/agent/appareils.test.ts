import { describe, expect, it } from 'vitest';
import { applianceReply } from './appareils.js';
import { directOrder } from './directOrders.js';
import { forcedReadsFor } from './forcedReads.js';
import type { ChatMessage } from '../types.js';
import { expressTeam } from './orchestra.js';
import { ORCHESTRA_TEAMS, type OrchestraTeam } from './orchestraTeams.js';

/**
 * Les appareils (outils manquants, lot 4) : l'imprimante 3D et les lumières du bureau. Ce que chaque
 * règle prend, et surtout ce qu'elle laisse aux autres. Phrases inventées.
 */
const ALL: ReadonlySet<OrchestraTeam> = new Set(ORCHESTRA_TEAMS);
const express = (text: string, available: ReadonlySet<OrchestraTeam> = ALL, history: readonly ChatMessage[] = []): OrchestraTeam | null =>
  expressTeam({ text, history: [...history], available });
const read = (text: string): [string, Record<string, unknown>] | null => {
  const order = directOrder(text, { speakerVoice: true });
  return order && [order.tool, order.arguments];
};

describe('l’imprimante 3D', () => {
  it.each([
    ['où en est l’impression ?', 'imprimante_etat'],
    ['il reste combien de temps sur l’imprimante ?', 'imprimante_etat'],
    ['mets l’impression en pause', 'imprimante_pause'],
    ['reprends l’impression', 'imprimante_reprendre'],
    ['annule l’impression', 'imprimante_annuler'],
    ['montre-moi l’imprimante', 'imprimante_photo'],
    ['quels fichiers il y a sur l’imprimante ?', 'imprimante_fichiers'],
  ])('%s → %s, sans modèle', (text, tool) => {
    expect(read(text)?.[0]).toBe(tool);
    expect(directOrder(text)?.team).toBe('imprimante');
    expect(express(text)).toBe('imprimante');
  });

  it('ce que Jarvis a retenu sur l’imprimante est dans sa mémoire', () => {
    for (const text of ['Qu’est-ce que tu as retenu sur mon imprimante 3D ?', 't’as quoi en mémoire sur l’imprimante ?', 'dis-moi ce que tu as retenu de ma sœur', 'tu as retenu quelque chose sur mon régime ?']) expect(express(text), text).toBe('memoire');
    for (const text of ['où en est mon imprimante 3D ?', 'qu’est-ce que tu as fait sur l’imprimante ?', 'montre-moi mon imprimante']) expect(express(text), text).not.toBe('memoire');
  });

  it('la réponse à « Lequel ? » est le nom du fichier', () => {
    expect(read('Lance le fichier cale sur l’imprimante (précision : cale_v2)')).toEqual(['imprimante_lancer', { fichier: 'cale_v2' }]);
  });

  it('sans l’équipe (imprimante coupée dans les réglages), le chemin d’avant', () => {
    expect(express('où en est l’impression ?', new Set(ORCHESTRA_TEAMS.filter((team) => team !== 'imprimante')))).not.toBe('imprimante');
  });

  it.each(['imprime ce document', 'imprime la page', 'imprime-la', 'pause', 'mets la musique en pause', 'éteins le PC', 'j’ai l’impression que ça marche', 'quelle imprimante 3D acheter ?'])('laisse aux autres : %s', (text) => {
    expect(directOrder(text)?.team ?? null).not.toBe('imprimante');
    expect(express(text)).not.toBe('imprimante');
  });

  it('une question mal dite lit l’état avant le modèle ; un ordre, jamais', () => {
    expect(forcedReadsFor('L’imprimante 3D, elle chauffe à combien en ce moment ?')).toEqual([{ name: 'imprimante_etat', arguments: {} }]);
    expect(forcedReadsFor('Continue l’impression 3D')).toEqual([]);
  });
});

describe('les lumières du bureau', () => {
  it.each([
    ['allume la lumière du bureau', { action: 'allumer' }],
    ['Jarvis, éteins les leds s’il te plaît', { action: 'eteindre' }],
    ['éteins tout au bureau', { action: 'eteindre' }],
    ['baisse la lumière', { action: 'baisser' }],
    ['mets les leds en bleu', { action: 'couleur', couleur: 'bleu' }],
    ['règle la lumière à 40 %', { action: 'regler', valeur: 40 }],
    // La réponse à une question complète la phrase.
    ['Change la couleur de la lumière (précision : rouge)', { action: 'couleur', couleur: 'rouge' }],
    ['Règle la lumière (précision : 60)', { action: 'regler', valeur: 60 }],
    ['Éteins (précision : la lumière)', { action: 'eteindre' }],
  ])('%s : fait sans modèle', (text, args) => {
    expect(read(text)).toEqual(['lumieres_regler', args]);
    expect(directOrder(text)?.team).toBe('maison');
  });

  it.each(['allume la lumière du bureau', 'tu peux me mettre une petite lumière bleue au bureau pour lire, genre tamisée', 'la lumière est allumée ?'])('équipe Maison : %s', (text) => {
    expect(express(text)).toBe('maison');
  });

  it.each([
    'Éteins',
    'éteins le PC',
    'allume la musique',
    'baisse l’enceinte',
    'baisse le son',
    'mets-la en bleu',
    'mets Lumière de Céline',
    'mets de la musique douce',
    'mets Blinding Lights',
    'éteins la lumière dans dix minutes',
    'génère une image d’une lampe bleue',
    'quelle lampe acheter pour mon bureau ?',
    'ajoute une ampoule à la liste des courses',
    'rappelle-moi d’éteindre la lumière à 23 h',
  ])('pas un ordre pour les lumières : %s', (text) => {
    expect(directOrder(text)?.team ?? null).not.toBe('maison');
  });

  it.each(['éteins le PC', 'allume la musique', 'baisse l’enceinte', 'baisse le son', 'mets Lumière de Céline', 'génère une image d’une lampe bleue', 'rappelle-moi d’éteindre la lumière à 23 h', 'quelle lampe acheter pour mon bureau ?'])(
    'laisse aux autres équipes : %s',
    (text) => {
      expect(express(text)).not.toBe('maison');
    },
  );

  it('une question mal dite lit l’état avant le modèle ; un ordre, jamais', () => {
    expect(forcedReadsFor('Dis, les leds là, elles sont encore allumées ou pas ?')).toEqual([{ name: 'lumieres_etat', arguments: {} }]);
    expect(forcedReadsFor('tu peux allumer la lumière ?')).toEqual([]);
    expect(forcedReadsFor('combien coûte une lampe ?')).toEqual([]);
  });
});

describe('ce que Jarvis ne peut pas faire, dit sans modèle', () => {
  it.each([
    ['allume le salon', 'maison', /lumière du salon n’est pas reliée à Jarvis : je n’ai rien fait/u],
    ['lance l’aspirateur', 'maison', /^L’aspirateur n’est pas relié/u],
    ['chauffe le plateau à 60', 'imprimante', /je peux seulement les lire/u],
    ['éteins l’imprimante', 'imprimante', /je n’ai rien fait/u],
  ])('%s', (text, team, said) => {
    const cannot = applianceReply(text, ORCHESTRA_TEAMS);
    expect(cannot?.team).toBe(team);
    expect(cannot?.reply).toMatch(said);
  });

  it('équipe absente : le chemin d’avant', () => {
    expect(applianceReply('éteins l’imprimante', ['maison'])).toBeNull();
    expect(applianceReply('allume le salon', ['pc'])).toBeNull();
  });

  it.each(['allume la lumière', 'éteins', 'mets la musique du salon', 'mets l’impression en pause', 'combien de temps pour chauffer le plateau ?'])('se fait, ou va ailleurs : %s', (text) => {
    expect(applianceReply(text, ORCHESTRA_TEAMS)).toBeNull();
  });
});
