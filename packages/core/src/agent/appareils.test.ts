import { describe, expect, it } from 'vitest';
import { directOrder } from './directOrders.js';
import { forcedReadsFor } from './forcedReads.js';
import { expressTeam } from './orchestra.js';
import { ORCHESTRA_TEAMS, type OrchestraTeam } from './orchestraTeams.js';

/**
 * Les appareils (outils manquants, lot 4) : l'imprimante 3D et les lumières du bureau. Ce que chaque
 * règle prend, et surtout ce qu'elle laisse aux autres. Phrases inventées.
 */
const ALL: ReadonlySet<OrchestraTeam> = new Set(ORCHESTRA_TEAMS);
const express = (text: string, available: ReadonlySet<OrchestraTeam> = ALL): OrchestraTeam | null => expressTeam({ text, history: [], available });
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
