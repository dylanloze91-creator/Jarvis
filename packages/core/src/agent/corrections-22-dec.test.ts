import { describe, expect, it } from 'vitest';
import {
  callsTheHead,
  expressTeam,
  ORCHESTRA_TEAMS,
  parseRouterReply,
  ROUTER_NOT_UNDERSTOOD,
  routerSaysNotUnderstood,
  saysNotUnderstandable,
  NO_TEAM_NOTE,
  UNDERSTANDABLE_SYSTEM_PROMPT,
  understandableUserPrompt,
  routerSystemPrompt,
  type OrchestraTeam,
} from './orchestra.js';
import { musicChoiceIsDoubtful } from '../media/playIntent.js';
import { TEAM_SPECS } from './orchestraTeams.js';

/**
 * Bugs trouvés par l'utilisateur sur son téléphone le 22 décembre 2026 (discussion de 18 h 47) :
 * - « Réfléchis bien compare-moi deux alimentations de B ouates » a lancé Spotify ;
 * - « Compare-moi deux alimentations de 1000 W » a reçu « va voir NotebookCheck ou PassMark ».
 */
const ALL = new Set<OrchestraTeam>(ORCHESTRA_TEAMS);
const SANS_TETE = new Set<OrchestraTeam>(ORCHESTRA_TEAMS.filter((team) => team !== 'tete'));
const now = new Date('2026-12-22T18:49:00+01:00');
const express = (text: string, available = ALL) => expressTeam({ text, history: [], available, now });

describe('« réfléchis bien » gagne, même avec un mot mal dicté', () => {
  it('la phrase du 22 décembre va à la tête, plus à la musique', () => {
    expect(express('Réfléchis bien compare-moi deux alimentations de B ouates')).toBe('tete');
    expect(express('Réfléchis bien, compare-moi deux alimentations de 1000 watts')).toBe('tete');
    expect(express('Réfléchis bien On Verra de Nekfeu')).toBe('tete');
    expect(express('Prends ton temps et dis-moi quel écran prendre')).toBe('tete');
    expect(express('Demande à Qwen 4 de comparer ces deux alimentations')).toBe('tete');
  });

  it('sans la tête (Qwen 4 absent ou coupé), jamais la musique pour autant', () => {
    const team = express('Réfléchis bien compare-moi deux alimentations de B ouates', SANS_TETE);
    expect(team).not.toBe('musique');
    // La comparaison est reconnue : l'équipe Internet cherche pour de vrai.
    expect(team).toBe('web');
  });

  it('les empêchements de la règle restent : la musique demandée clairement reste de la musique', () => {
    // « musique » empêche la règle du travail lourd : le cerveau tranche, la tête ne prend pas la demande.
    expect(express('Réfléchis bien et mets de la musique')).not.toBe('tete');
    expect(express('Mets Daft Punk sur Spotify')).toBe('musique');
    expect(express('pause')).toBe('musique');
    expect(callsTheHead('Réfléchis-y bien')).toBe(true);
    expect(callsTheHead('Avec ta tête, compare ces deux écrans')).toBe(true);
    expect(callsTheHead('Compare ces deux écrans')).toBe(false);
  });

  it('un titre dit seul ne part plus à l’équipe Musique sans question', () => {
    expect(express('On Verra de Nekfeu')).not.toBe('musique');
    expect(express('Parle-moi de Napoléon')).not.toBe('musique');
  });
});

describe('« compare », « quel est le meilleur », « avant d’acheter »', () => {
  it('un achat va à la tête (Qwen 4), sinon à l’équipe Internet', () => {
    for (const text of [
      'Compare-moi deux alimentations de 1000 W',
      'Quel est le meilleur écran 27 pouces pour jouer ?',
      'Quelle alimentation choisir pour une RTX 5080 ?',
      'Je veux acheter un casque sans fil, lequel prendre ?',
    ]) {
      expect(express(text), text).toBe('tete');
      expect(express(text, SANS_TETE), text).toBe('web');
    }
  });

  it('une comparaison sans achat va à l’équipe Internet, qui cherche', () => {
    expect(express('Compare Python et JavaScript')).toBe('web');
    expect(express('Quel est le meilleur film de Christopher Nolan ?')).toBe('web');
  });

  it('ne prend pas les demandes des autres équipes', () => {
    expect(express('Compare mes deux derniers mails')).toBe('google');
    expect(express('Compare ces deux fichiers')).toBeNull();
    expect(express('explique-moi la différence entre la RAM et la VRAM')).toBeNull();
    expect(express('Quelle est la meilleure façon de trier une liste en Python ?')).toBeNull();
  });
});

describe('le cerveau peut dire « incompris »', () => {
  const teams: OrchestraTeam[] = ['conversation', 'pc', 'musique'];

  it('la consigne ne change pas sans l’option (le trieur garde la sienne)', () => {
    const before = routerSystemPrompt(teams);
    expect(before).not.toContain(ROUTER_NOT_UNDERSTOOD);
    const withLabel = routerSystemPrompt(teams, { incompris: true });
    expect(withLabel).toContain('réponds : incompris');
    expect(withLabel).toContain('devine la demande');
    expect(withLabel.split('\n').at(-1)).toBe(before.split('\n').at(-1));
  });

  it('seconde question : « incompris » n’est gardé que sur un « charabia » clair', () => {
    expect(UNDERSTANDABLE_SYSTEM_PROMPT).toContain('même si l’assistant ne sait pas le faire');
    expect(understandableUserPrompt('  ferme   les volets\n')).toBe('Phrase : « ferme les volets »');
    for (const reply of ['charabia', 'Charabia.', ' CHARABIA — des mots sans suite', 'charabia\n']) expect(saysNotUnderstandable(reply), reply).toBe(true);
    for (const reply of ['demande', 'Demande.', '', 'peut-être', 'non', 'demande, pas charabia', 'charabiaesque']) expect(saysNotUnderstandable(reply), reply).toBe(false);
  });

  it('une demande claire que personne ne sait faire : l’équipe Conversation dit qu’elle ne peut pas, sans prétendre agir', () => {
    // Mesuré le 23 décembre : « allume le salon » recevait parfois « J'ai allumé les lumières du salon ».
    expect(TEAM_SPECS.conversation.prompt).toContain('ne dis jamais que c’est fait');
    expect(TEAM_SPECS.conversation.tools).toEqual([]);
    expect(NO_TEAM_NOTE).toContain('tu ne peux pas le faire');
    expect(NO_TEAM_NOTE).toContain('Ne prétends pas agir');
  });

  it('lit « incompris », jamais à la place d’une équipe nommée', () => {
    expect(routerSaysNotUnderstood('incompris', teams)).toBe(true);
    expect(routerSaysNotUnderstood('Incompris.', teams)).toBe(true);
    expect(routerSaysNotUnderstood('musique', teams)).toBe(false);
    expect(routerSaysNotUnderstood('pc (incompris)', teams)).toBe(false);
    expect(routerSaysNotUnderstood('', teams)).toBe(false);
    expect(parseRouterReply('incompris', teams)).toBeNull();
  });

  it('le cerveau choisit la musique pour une phrase qui n’en parle pas : un doute', () => {
    expect(musicChoiceIsDoubtful('compare-moi deux alimentations de B ouates')).toBe(true);
    expect(musicChoiceIsDoubtful('alors voilà je voulais te dire que demain on part tôt le matin avec les enfants')).toBe(true);
    // Court, sans mot de demande : le cerveau est suivi (banc : « un truc calme pour bosser »).
    expect(musicChoiceIsDoubtful('un truc calme pour bosser')).toBe(false);
    expect(musicChoiceIsDoubtful('baisse un peu le son')).toBe(false);
    expect(musicChoiceIsDoubtful('cherche-moi une playlist pour courir')).toBe(false);
  });
});
