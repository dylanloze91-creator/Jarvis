import { describe, expect, it } from 'vitest';
import { teamHasTool } from '../agent/orchestraTeams.js';
import type { PhraseDylan } from './exemples.js';
import { phrasePourEquipes } from './vueEquipe.js';

/** Exemples inventés, marqués comme le recueil : jamais une phrase réelle. */
const phrase = (over: Partial<PhraseDylan>): PhraseDylan => ({
  id: 'essai',
  categorie: 'essai',
  phrase: 'phrase inventée',
  mal_transcrite: 'frase inventé',
  intention: 'essai',
  outil: 'aucun',
  parametres: {},
  ...over,
});

describe('recueil « style Dylan » vu par les équipes', () => {
  it('un outil regroupé remplace l’ancien nom, avec ses paramètres en français', () => {
    const vue = phrasePourEquipes(phrase({ outil: 'search_files', parametres: { query: 'devis', root: 'D:/Papiers' } }));
    expect(vue).toMatchObject({ outil: 'fichiers_trouver', parametres: { nom: 'devis', dossier: 'D:/Papiers' } });
    expect(teamHasTool('fichiers', vue.outil)).toBe(true);
    expect(phrasePourEquipes(phrase({ outil: 'remember_jarvis', parametres: { text: 'Le portail ferme mal.' } }))).toMatchObject({
      outil: 'memoire_retenir',
      parametres: { action: 'retenir', texte: 'Le portail ferme mal.' },
    });
  });

  it('un outil qui ne change pas reste tel quel', () => {
    const original = phrase({ outil: 'spotify_play', parametres: { query: 'du jazz' } });
    expect(phrasePourEquipes(original)).toEqual(original);
    const sans = phrase({ outil: 'aucun', intention: 'discussion', parametres: {} });
    expect(phrasePourEquipes(sans)).toEqual(sans);
  });

  it('une question à poser devient un appel à demander_precision', () => {
    const vue = phrasePourEquipes(phrase({ outil: 'aucun', intention: 'demander_precision', parametres: { question: ' Lequel des deux ? ' } }));
    expect(vue).toMatchObject({ outil: 'demander_precision', parametres: { question: 'Lequel des deux ?' } });
    // Sans question écrite, rien n'est inventé.
    const vide = phrase({ outil: 'aucun', intention: 'demander_precision', parametres: {} });
    expect(phrasePourEquipes(vide)).toEqual(vide);
  });

  it('chaque étape d’une demande en plusieurs temps est traduite', () => {
    const vue = phrasePourEquipes(
      phrase({
        outil: 'search_files',
        parametres: { query: 'facture' },
        etapes: [
          { outil: 'search_files', parametres: { query: 'facture' } },
          { outil: 'read_file', parametres: { path: 'D:/facture.txt' } },
        ],
      }),
    );
    expect(vue.etapes).toEqual([
      { outil: 'fichiers_trouver', parametres: { nom: 'facture' } },
      { outil: 'read_file', parametres: { path: 'D:/facture.txt' } },
    ]);
  });
});
