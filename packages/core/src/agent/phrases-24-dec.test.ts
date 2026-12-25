import { describe, expect, it } from 'vitest';
import { extractSpotifyPlayQuery, isCommandLineRequest, isMusicIntent, isSpotifyPausePhrase, musicDoubtQuery } from '../media/playIntent.js';
import { looksLikeGoogleIntent } from '../google/intent.js';
import { looksLikePreferenceIntent } from '../personalization/intent.js';
import { readPenseBete } from '../pensebete/lecture.js';
import { extractSiteBlockIntent } from '../siteblock/intent.js';
import { forcedReadsFor } from './forcedReads.js';
import { expressTeam, tellMeWhenDone } from './orchestra.js';
import { ORCHESTRA_TEAMS, type OrchestraTeam } from './orchestraTeams.js';

/**
 * Phrases mal comprises trouvées en écrivant le banc des outils (24 décembre 2026) : prises par une
 * règle qui n'était pas la bonne, avant même qu'un modèle soit consulté.
 */
const NOW = new Date(2026, 11, 24, 10, 0, 0);
const ALL = new Set<OrchestraTeam>(ORCHESTRA_TEAMS);
const express = (text: string) => expressTeam({ text, history: [], available: ALL, now: NOW });
const quotidien = (text: string) => readPenseBete(text, { now: NOW, lists: ['Perso', 'Courses'], notes: [] });

describe('la liste des sites bloqués n’est ni une liste de choses à faire, ni un morceau', () => {
  it('« Ajoute le site reddit.com à la liste des sites bloqués »', () => {
    const text = 'Ajoute le site reddit.com à la liste des sites bloqués';
    expect(quotidien(text).kind).toBe('none');
    expect(extractSiteBlockIntent(text)).toEqual({ tool: 'siteblock_add_domain', args: { domain: 'reddit.com' } });
    expect(express(text)).toBe('concentration');
  });

  it('« Mets reddit.com dans les sites bloqués »', () => {
    const text = 'Mets reddit.com dans les sites bloqués';
    expect(isMusicIntent(text)).toBe(false);
    expect(extractSpotifyPlayQuery(text)).toBeNull();
    expect(musicDoubtQuery(text)).toBeNull();
    expect(extractSiteBlockIntent(text)).toEqual({ tool: 'siteblock_add_domain', args: { domain: 'reddit.com' } });
    expect(express(text)).toBe('concentration');
  });

  it.each([
    ['rajoute le site twitch.tv dans la liste des sites a bloquer', 'siteblock_add_domain', 'twitch.tv'],
    ['Enlève reddit.com de la liste des sites bloqués', 'siteblock_remove_domain', 'reddit.com'],
    ['retire youtube des sites bloqués', 'siteblock_remove_domain', 'youtube.com'],
  ])('« %s »', (text, tool, domain) => {
    expect(quotidien(text).kind).toBe('none');
    expect(extractSiteBlockIntent(text)).toEqual({ tool, args: { domain } });
    expect(express(text)).toBe('concentration');
  });

  it('demander la liste, ou parler d’un site inconnu, se lit comme avant', () => {
    expect(extractSiteBlockIntent('Quels sites sont bloqués ?')?.tool).toBe('siteblock_get_status');
    expect(extractSiteBlockIntent('ajoute machin aux sites bloqués')?.tool).toBe('siteblock_get_status');
  });

  it('les vraies listes et la vraie musique ne changent pas', () => {
    expect(quotidien('Ajoute du lait à la liste de courses')).toMatchObject({ kind: 'act', action: { type: 'task-add', texts: ['du lait'] } });
    expect(quotidien('Ajoute bloquer la porte du garage à ma liste')).toMatchObject({ kind: 'act', action: { type: 'task-add' } });
    expect(extractSpotifyPlayQuery('Mets On Verra de Nekfeu')).toBe('On Verra de Nekfeu');
  });
});

describe('une commande du PC n’est pas un morceau', () => {
  it('« Lance la commande git status »', () => {
    const text = 'Lance la commande git status';
    expect(isMusicIntent(text)).toBe(false);
    expect(extractSpotifyPlayQuery(text)).toBeNull();
    expect(musicDoubtQuery(text)).toBeNull();
    // Aucune règle ne la prend : le cerveau choisit l'équipe (PC), qui a run_command et sa carte.
    expect(express(text)).toBeNull();
  });

  it('« lance la commande » avec une autre commande, ou le mot de réveil devant', () => {
    expect(express('Jarvis, lance la commande ipconfig')).toBeNull();
    expect(express('lance une commande pour vider le cache DNS')).toBeNull();
  });

  it.each(['Lance git status', 'lance npm test', 'Fais un ipconfig', 'fais un ipé config pour voir mon adresse', 'Jarvis, lance un ping vers la box', 'Exécute la commande zorglub', 'execute la commande "dir /s"'])(
    '« %s » : un programme connu, sans dire « la commande », va à l’équipe PC',
    (text) => {
      expect(isMusicIntent(text)).toBe(false);
      expect(extractSpotifyPlayQuery(text)).toBeNull();
      expect(musicDoubtQuery(text)).toBeNull();
      expect(isCommandLineRequest(text)).toBe(true);
      expect(express(text)).toBe('pc');
    },
  );

  it('un titre qui ressemble à un programme reste un titre', () => {
    for (const text of ['Mets Ping Pong', 'Mets Cargo de nuit', 'Mets la chanson Curl', 'Fais une recette de cuisine', 'Exécute la commande de pizzas', 'Exécute la commande vocale']) {
      expect(isCommandLineRequest(text), text).toBe(false);
    }
  });

  it('« lance… » suivi d’un titre reste de la musique', () => {
    for (const text of ['Lance la playlist sport', 'Lance Daft Punk', 'Mets du jazz']) expect(express(text), text).toBe('musique');
  });
});

describe('mesures du 24 décembre avec qwen3.5:4b (lot 1 bis)', () => {
  it.each([
    "J'aimerais que tu m'appelles chef",
    'appelle moi patron',
    'Tu peux m’appeler Capitaine s’il te plaît ?',
    'Ne m’appelle plus chef',
    'Ajoute une règle : réponds toujours en deux phrases max',
    'ajoute une regle réponds toujours en deux phrase max'.replace('regle', 'règle'),
    'À partir de maintenant, tutoie-moi',
    'Réponds toujours en français',
  ])('une préférence, « %s » : l’équipe Mémoire', (text) => {
    expect(looksLikePreferenceIntent(text)).toBe(true);
    expect(express(text)).toBe('memoire');
  });

  it.each([
    'Appelle-moi un taxi',
    'appelle-moi demain à 8 h',
    'Appelle-moi quand le café est prêt',
    'Rappelle-moi de sortir le chien',
    'rappelle-moi demain',
    'Tu m’appelles comment ?',
    'Pourquoi tu m’appelles chef ?',
    'Je m’appelle Camille',
    'Comment s’appelle ce morceau ?',
    'Ajoute une règle de pare-feu pour le port 80',
    'Ajoute du lait à la liste de courses',
    'Réponds à mon dernier mail',
  ])('pas une préférence : « %s »', (text) => {
    expect(looksLikePreferenceIntent(text)).toBe(false);
  });

  it.each(['Supprime le fichier brouillon.txt du bureau', 'efface brouillon.txt', 'Lis-moi agenda.txt', 'renomme le fichier planning.xlsx en vacances.xlsx'])(
    'un nom de fichier passe avant Google, « %s » : l’équipe Fichiers',
    (text) => {
      expect(looksLikeGoogleIntent(text)).toBe(false);
      expect(express(text)).toBe('fichiers');
    },
  );

  it('un vrai brouillon, ou un fichier envoyé par mail, reste à Google', () => {
    for (const text of ['Supprime le brouillon pour Paul', 'Envoie brouillon.txt par mail à Paul', 'Montre mes brouillons', 'Joins planning.xlsx à mon mail']) {
      expect(express(text), text).toBe('google');
    }
    // Sans extension, mais sur le bureau : plus Google ; le cerveau choisit.
    expect(looksLikeGoogleIntent('Supprime le fichier brouillon du bureau')).toBe(false);
  });

  it.each([
    'liste moi les programmes qui tournent',
    'liste moi les programe qui tourne',
    'Montre-moi ce qui tourne sur mon PC',
    'Quels logiciels sont ouverts ?',
  ])('ce qui tourne sur le PC, « %s » : lu avant le modèle', (text) => {
    expect(express(text)).toBe('pc');
    expect(forcedReadsFor(text)).toEqual([{ name: 'list_processes', arguments: {} }]);
  });

  it('« qu’est-ce qui bouffe ma mémoire ? » : la même liste, triée par ce qui est demandé', () => {
    expect(forcedReadsFor("Qu'est-ce qui bouffe toute ma mémoire vive là ?")).toEqual([{ name: 'list_processes', arguments: { sortBy: 'memory' } }]);
    expect(forcedReadsFor('C’est quoi qui prend tout le processeur ?')).toEqual([{ name: 'list_processes', arguments: { sortBy: 'cpu' } }]);
  });

  it.each([
    'Ferme les programmes qui tournent',
    'Pourquoi mon PC rame quand Chrome tourne ?',
    'C’est quoi un processus ?',
    'Quel morceau tourne en ce moment ?',
    'Quel programme tourne à la télé ce soir ?',
    'Montre-moi les minuteurs en cours',
    'Lance une application',
  ])('pas une liste de programmes : « %s »', (text) => {
    expect(forcedReadsFor(text)).toEqual([]);
  });

  it.each(['Mais la musique en pose', 'met la musique en pose', 'Mets la musique en pause s’il te plaît', 'Musique en pause'])(
    'une pause mal dictée, « %s », se fait sans modèle',
    (text) => {
      expect(isSpotifyPausePhrase(text)).toBe(true);
      expect(express(text)).toBe('musique');
    },
  );

  it('« pose » dans une autre phrase n’est pas une pause', () => {
    for (const text of ['Pose la musique sur la table', 'Mais la musique est trop forte', 'Mets la musique du film Pose']) {
      expect(isSpotifyPausePhrase(text), text).toBe(false);
    }
  });
});

describe('un fond sonore, et « préviens-moi quand tu as fini » (lot 5a)', () => {
  it.each(['un truc calme pour bosser', 'mets quelque chose de doux', 'Mets-moi un truc qui bouge pour faire le ménage', 'je veux une ambiance zen'])('« %s » : musique', (text) => {
    expect(express(text)).toBe('musique');
  });
  it.each(['un truc pour bosser', 'trouve un endroit calme pour bosser', 'achète un truc doux', 'un truc calme pour bosser à deux au café'])('« %s » : pas de la musique', (text) => {
    expect(express(text)).not.toBe('musique');
  });
  it.each(['Demain préviens-moi quand tu as fini', 'préviens-moi quand c’est fini', 'dis-moi quand tu auras terminé stp'])('« %s » : personne ne sait le faire, dit honnêtement', (text) => {
    expect(quotidien(text).kind).toBe('none');
    expect(express(text)).toBe('conversation');
  });
  it.each(['préviens-moi dans dix minutes', 'préviens-moi quand le minuteur est fini', 'préviens-moi demain à 9 h'])('« %s » : pas cette règle', (text) => {
    expect(tellMeWhenDone(text)).toBe(false);
  });
});

describe('le mode concentration n’est pas un morceau (banc des pannes)', () => {
  it.each([
    'lance le mode concentration',
    'Lance une séance de concentration de vingt minutes',
    'lance une séence de concentration de vingt minute',
    'Lance une session de focus de 25 minutes',
  ])('« %s »', (text) => {
    expect(isMusicIntent(text)).toBe(false);
    expect(extractSpotifyPlayQuery(text)).toBeNull();
    expect(musicDoubtQuery(text)).toBeNull();
    expect(extractSiteBlockIntent(text)?.tool).toBe('siteblock_start_focus');
    expect(express(text)).toBe('concentration');
  });

  it('« arrête la séance de concentration » l’arrête, elle n’en lance pas une', () => {
    expect(extractSiteBlockIntent('Arrête la séance de concentration')?.tool).toBe('siteblock_stop_focus');
  });

  it('une musique pour se concentrer reste de la musique', () => {
    for (const text of ['Lance la playlist concentration', 'Mets de la musique de concentration', 'lance ma playlist mode travail']) {
      expect(express(text), text).toBe('musique');
    }
  });
});
