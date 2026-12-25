import { describe, expect, it } from 'vitest';
import { readPenseBete } from '../pensebete/lecture.js';
import { expressTeam } from './orchestra.js';
import { ORCHESTRA_TEAMS, type OrchestraTeam } from './orchestraTeams.js';
import { looksLikeFileGesture } from './teamIntents.js';

/** Phrases inventées, dans le style dicté : ordres courts, fautes de transcription. */
const NOW = new Date(2026, 11, 24, 10, 0, 0);
const ALL = new Set<OrchestraTeam>(ORCHESTRA_TEAMS);
const express = (text: string) => expressTeam({ text, history: [], available: ALL, now: NOW });
const quotidien = (text: string) => readPenseBete(text, { now: NOW, lists: ['Perso', 'Courses'], notes: [] }).kind;

describe('demandes de l’équipe Fichiers', () => {
  it.each([
    'Écris un fichier recette.txt sur le bureau avec farine, œufs et lait',
    'écris un fichier texte avec la liste des outils de l’atelier',
    'Crée un fichier courses.txt avec pain, lait',
    'Tu peux me faire un fichier texte qui s’appelle mesures dans mes documents ?',
    'Fais-moi un fichier texte qui s’appelle mesures',
    'écris moi un fichié texte avec les cotes de la caisse',
    'Enregistre ça dans un fichier texte sur le bureau',
    'Mets ta réponse dans un fichier sur le bureau',
    'crée un document texte planning du garage',
    'Jarvis, renomme le fichier scan en facture mai',
    'renome le dossier photos en vacances 2026',
    'Renomme scan0001.pdf en facture mai',
    'Change le nom du fichier devis en devis final',
    'Compresse le dossier Factures',
    'Fais un zip du dossier Factures',
    'zipe-moi le dossier rover',
    'mets le dossier photos dans un zip',
    'Ouvre le fichier devis.pdf',
    'ouvre le fichié devis',
    'ouvre mon CV',
    'ouvre-moi le document budget',
    'Envoie le fichier devis.pdf sur mon téléphone',
    'envoie moi le devis sur mon iphone',
    'Mets la photo du garage sur mon téléphone',
    'balance le pdf du devis sur mon tel',
    'j’aimerais que tu m’envoies le plan.pdf sur mon téléphone',
    'envoie planning.pdf sur mon téléphone',
  ])('« %s »', (text) => {
    expect(quotidien(text)).toBe('none');
    expect(express(text)).toBe('fichiers');
  });

  it.each([
    // Le carnet et les listes.
    'Note que la buse est usée',
    'Écris dans mes notes que la buse est usée',
    'Écris une note : appeler le garage',
    'envoie sur mon téléphone la liste de courses',
    'Mets un rappel sur mon téléphone',
    // Du code, une pièce 3D, Google.
    'Écris un fichier Python qui trie mes photos',
    'Crée un fichier script.py',
    'Fais-moi un fichier STL de boîte',
    'Génère un fichier de config pour mon outil',
    'Crée un document Google avec le compte rendu',
    'Envoie devis.pdf à Paul par mail',
    // Une question, un récit, une autre chose qu’un fichier.
    'Comment renommer un fichier ?',
    'C’est quoi un fichier zip ?',
    'Pourquoi le fichier devis ne s’ouvre pas ?',
    'Hier j’ai renommé le fichier devis',
    'Renomme la liste courses en maison',
    'Compresse la vidéo en mp4',
    'Ouvre le Bloc-notes',
    'Ouvre le site de la mairie',
    'Ouvre la page du document en ligne',
    'Mets de la musique sur mon téléphone',
    'Envoie un message à Paul',
    'Écris un mail à Paul',
    'Écris-moi un poème sur les fichiers',
  ])('pas « %s »', (text) => expect(looksLikeFileGesture(text)).toBe(false));
});
