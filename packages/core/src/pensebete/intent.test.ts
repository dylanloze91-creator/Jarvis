import { describe, expect, it } from 'vitest';
import { availableTeams, expressTeam } from '../agent/orchestra.js';
import { ORCHESTRA_TEAMS, TEAM_SPECS, teamHasTool, type OrchestraTeam } from '../agent/orchestraTeams.js';
import { createMessage } from '../types.js';
import { pensebeteActionSchema } from './actions.js';
import { isPenseBeteToolName, looksLikePenseBeteIntent, recentlyUsedPenseBeteTools } from './intent.js';
import { PENSEBETE_TOOL_NAMES, PENSEBETE_TOOL_SPECS, isPenseBeteQuestion, toolCallForAction } from './outils.js';
import { toPhrase, trimRequest } from './phrase.js';

const ALL = new Set<OrchestraTeam>(ORCHESTRA_TEAMS);
const express = (text: string, available = ALL) => expressTeam({ text, history: [], available, now: new Date(2026, 11, 23, 14, 0) });

describe('phrases : mot de réveil, politesse, formules', () => {
  it('retire ce qui entoure la demande', () => {
    expect(trimRequest(toPhrase('Jarvis, ajoute du pain à ma liste s’il te plaît')).text).toBe('ajoute du pain a ma liste');
    expect(trimRequest(toPhrase('Hey Jarvis est-ce que tu peux me noter un truc ?')).text).toBe('me noter un truc');
    expect(trimRequest(toPhrase('Gervais, minuteur 10 minutes')).text).toBe('minuteur 10 minutes');
    expect(trimRequest(toPhrase('dis-moi mes rappels')).text).toBe('mes rappels');
    expect(trimRequest(toPhrase('Tu pourrais mettre un réveil à 7h, merci')).text).toBe('mettre un reveil a 7h');
  });
});

describe('tour qui parle de listes, de rappels ou de notes', () => {
  const pour = [
    'faudrait que je pense à racheter du vinyle',
    'tu pourrais me noter quelque part que la buse est usée',
    'j’ai un tas de trucs à faire aujourd’hui',
    'il reste combien de temps au minuteur',
    'regarde dans mes notes',
    'il y a quoi de neuf sur ma liste',
    'rappelle-moi ça plus tard',
    'tu me fais penser à sortir le chien',
    'j’ai besoin d’un réveil pour demain',
    'il me faut un pense-bête',
    'Jarvis, fais-moi penser au pain',
  ];
  it.each(pour)('pris : %s', (phrase) => {
    expect(looksLikePenseBeteIntent(phrase)).toBe(true);
    expect(express(phrase)).toBe('quotidien');
  });

  const contre = [
    'mets ma playlist du matin',
    'ouvre le bloc-notes',
    'Écris une fonction Python qui trie une liste',
    'Quelle est la meilleure façon de trier une liste en JavaScript',
    'c’est quoi un minuteur',
    'liste les processus',
    'quelle note a eu le film',
    'quelle heure est-il',
    'retrouve dans ta mémoire ce que je t’ai dit sur le rover',
    'mets de la musique',
    'fais-moi une boîte de 80 par 50 par 30',
    'bonjour',
  ];
  it.each(contre)('pas pris : %s', (phrase) => {
    expect(looksLikePenseBeteIntent(phrase)).toBe(false);
    expect(express(phrase)).not.toBe('quotidien');
  });

  it('équipe absente (outils non enregistrés) : le chemin d’avant', () => {
    const without = new Set<OrchestraTeam>(ORCHESTRA_TEAMS.filter((team) => team !== 'quotidien'));
    expect(express('faudrait que je pense à racheter du vinyle', without)).toBeNull();
    expect(availableTeams(['get_system_info', 'web_search'])).not.toContain('quotidien');
    expect(availableTeams(['taches_ajouter'])).toContain('quotidien');
  });

  it('la mémoire, l’agenda et la musique gardent leurs phrases', () => {
    expect(express('souviens-toi que je préfère le thé')).toBe('memoire');
    expect(express('ajoute un rendez-vous demain à 14 h dans mon agenda')).toBe('google');
    expect(express('mets du jazz')).toBe('musique');
  });

  it('suite d’un tour : les outils restent proposés deux échanges', () => {
    const history = [
      createMessage('user', 'ajoute du pain à ma liste'),
      createMessage('assistant', '', { toolCalls: [{ id: 'c1', name: 'taches_ajouter', arguments: {} }] }),
      createMessage('tool', 'ok', { toolCallId: 'c1', toolName: 'taches_ajouter' }),
      createMessage('assistant', "C'est ajouté."),
      createMessage('user', 'et du lait aussi'),
    ];
    expect(recentlyUsedPenseBeteTools(history)).toBe(true);
    expect(recentlyUsedPenseBeteTools([createMessage('user', 'bonjour'), createMessage('assistant', 'Bonjour.'), createMessage('user', 'ça va ?')])).toBe(false);
  });
});

describe('outils proposés au modèle', () => {
  it('portent tous un préfixe de l’équipe Quotidien, et elle seule les reçoit', () => {
    expect(PENSEBETE_TOOL_NAMES.length).toBe(12);
    for (const name of PENSEBETE_TOOL_NAMES) {
      expect(isPenseBeteToolName(name), name).toBe(true);
      expect(teamHasTool('quotidien', name), name).toBe(true);
      for (const team of ORCHESTRA_TEAMS) if (team !== 'quotidien') expect(teamHasTool(team, name), `${team} ${name}`).toBe(false);
    }
    expect(isPenseBeteToolName('remember_jarvis')).toBe(false);
    expect(TEAM_SPECS.quotidien.prompt).toContain('ne dis jamais que tu ne peux pas');
  });

  it('chaque outil donne une action valide', () => {
    const samples: Record<string, unknown> = {
      taches_ajouter: { taches: ['racheter du vinyle'], liste: 'atelier' },
      taches_lire: {},
      taches_cocher: { tache: 'vinyle' },
      taches_supprimer: { tache: 'vinyle' },
      taches_reprendre: { tache: 'vinyle' },
      rappels_creer: { type: 'rappel', quand: 'demain à 8 h', texte: 'appeler le garage' },
      rappels_lire: {},
      rappels_annuler: { type: 'minuteur' },
      rappels_decaler: { quand: '10 minutes' },
      carnet_ecrire: { texte: 'la buse est usée' },
      carnet_lire: { note: 'rover' },
      carnet_chercher: { recherche: 'filament' },
    };
    for (const spec of PENSEBETE_TOOL_SPECS) {
      const input = spec.schema.parse(samples[spec.name]);
      const action = (spec.toAction as (value: unknown) => unknown)(input);
      expect(pensebeteActionSchema.safeParse(action).success, spec.name).toBe(true);
      expect((spec.summarize as (value: unknown) => string)(input)).not.toBe('');
    }
    expect(PENSEBETE_TOOL_SPECS[1].toAction({ toutes: true })).toEqual({ type: 'lists-read' });
    expect(PENSEBETE_TOOL_SPECS[10].toAction({})).toEqual({ type: 'notes-list' });
  });

  it('une action faite par règles s’écrit comme un appel du même outil', () => {
    expect(toolCallForAction({ type: 'task-add', texts: ['pain'], list: 'courses' })).toEqual({ name: 'taches_ajouter', arguments: { taches: ['pain'], liste: 'courses' } });
    expect(toolCallForAction({ type: 'reminder-create', kind: 'minuteur', dueAt: 0, durationMs: 600_000 }).name).toBe('rappels_creer');
    expect(toolCallForAction({ type: 'note-write', text: 'x' })).toEqual({ name: 'carnet_ecrire', arguments: { texte: 'x' } });
    expect(toolCallForAction({ type: 'list-delete', name: 'rover' }).name).toBe('taches_supprimer_liste');
    expect(isPenseBeteToolName(toolCallForAction({ type: 'list-create', name: 'x' }).name)).toBe(true);
    expect(isPenseBeteToolName(toolCallForAction({ type: 'list-restore', name: 'x' }).name)).toBe(true);
    expect(isPenseBeteToolName(toolCallForAction({ type: 'note-delete', note: 'x' }).name)).toBe(true);
    expect(isPenseBeteToolName(toolCallForAction({ type: 'note-restore', note: 'x' }).name)).toBe(true);
  });

  it('les questions de Jarvis gardent le micro de l’enceinte ouvert', () => {
    expect(isPenseBeteQuestion("Je t'écoute : qu'est-ce que je note ?")).toBe(true);
    expect(isPenseBeteQuestion('Quand veux-tu que je te le rappelle ? Par exemple « dans une heure » ou « demain à 8 h ».')).toBe(true);
    expect(isPenseBeteQuestion('Tu veux vraiment supprimer la liste « rover » ? Elle est vide. Oui ou non ?')).toBe(true);
    expect(isPenseBeteQuestion('Un minuteur de combien de temps ?')).toBe(true);
    expect(isPenseBeteQuestion("C'est noté dans tes notes.")).toBe(false);
  });
});
