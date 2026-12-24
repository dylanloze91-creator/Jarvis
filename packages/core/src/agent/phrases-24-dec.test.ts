import { describe, expect, it } from 'vitest';
import { extractSpotifyPlayQuery, isCommandLineRequest, isMusicIntent, musicDoubtQuery } from '../media/playIntent.js';
import { readPenseBete } from '../pensebete/lecture.js';
import { extractSiteBlockIntent } from '../siteblock/intent.js';
import { expressTeam } from './orchestra.js';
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

  it.each(['Lance git status', 'lance npm test', 'Fais un ipconfig', 'fais un ipé config pour voir mon adresse', 'Jarvis, lance un ping vers la box'])(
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
    for (const text of ['Mets Ping Pong', 'Mets Cargo de nuit', 'Mets la chanson Curl', 'Fais une recette de cuisine']) {
      expect(isCommandLineRequest(text), text).toBe(false);
    }
  });

  it('« lance… » suivi d’un titre reste de la musique', () => {
    for (const text of ['Lance la playlist sport', 'Lance Daft Punk', 'Mets du jazz']) expect(express(text), text).toBe('musique');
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
