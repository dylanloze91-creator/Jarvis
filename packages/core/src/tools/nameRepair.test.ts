import { describe, expect, it } from 'vitest';
import { nearestToolName } from './nameRepair.js';

const TOOLS = ['demander_precision', 'changer_de_famille', 'fichier_ecrire', 'fichier_ouvrir', 'zip_creer', 'musique_chercher'];

describe('un nom d’outil avec une lettre de travers', () => {
  it.each([
    ['demandeur_precision', 'demander_precision'],
    ['changer_famille', null],
    ['Changer de famille', 'changer_de_famille'],
    ['fichier_ecrir', 'fichier_ecrire'],
    ['musique_cherche', 'musique_chercher'],
    // Trop court, trop loin, ou déjà juste.
    ['zip_crer', null],
    ['ouvrir_fichier', null],
    ['fichier_ecrire', null],
  ])('%s → %s', (said, wanted) => {
    expect(nearestToolName(said, TOOLS)).toBe(wanted);
  });
  it('deux candidats : aucun', () => {
    expect(nearestToolName('memoire_xa', ['memoire_ab', 'memoire_cd'])).toBeNull();
    expect(nearestToolName('taches_lira', ['taches_lire', 'taches_lier'])).toBeNull();
  });
});
