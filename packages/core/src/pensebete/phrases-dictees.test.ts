import { describe, expect, it } from 'vitest';
import { expressTeam } from '../agent/orchestra.js';
import { ORCHESTRA_TEAMS, type OrchestraTeam } from '../agent/orchestraTeams.js';
import type { PenseBeteAction } from './actions.js';
import { looksLikePenseBeteIntent } from './intent.js';
import { readPenseBete, resolvePending, type PenseBeteDecision } from './lecture.js';

/**
 * Phrases trouvées en écrivant le banc (24 décembre 2026) : dites comme on parle, avec les fautes de
 * la dictée. Chacune ratait avant sa correction.
 */
const NOW = new Date(2026, 11, 23, 14, 0, 0);
const context = { now: NOW, lists: ['Perso', 'Courses', 'Rover'], notes: ['Notes rapides', 'Rover'] };
const read = (text: string): PenseBeteDecision => readPenseBete(text, context);
function action(text: string): PenseBeteAction {
  const decision = read(text);
  if (decision.kind !== 'act') throw new Error(`« ${text} » : attendu une action, reçu ${JSON.stringify(decision)}`);
  return decision.action;
}
const at = (day: number, hour: number, minute = 0): number => new Date(2026, 11, day, hour, minute, 0, 0).getTime();
const ALL = new Set<OrchestraTeam>(ORCHESTRA_TEAMS);
const express = (text: string) => expressTeam({ text, history: [], available: ALL, now: NOW });

describe('le moment dit avant la demande', () => {
  it('« dans vingt minutes rappel moi… », « demain à 8 h rappelle-moi… », « ce soir fais-moi penser… »', () => {
    expect(action("Dans vingt minutes rappel moi d'éteindre le four")).toMatchObject({ type: 'reminder-create', kind: 'rappel', dueAt: at(23, 14, 20), text: 'éteindre le four' });
    expect(action("Demain à 8 h rappelle-moi d'appeler le garage")).toMatchObject({ type: 'reminder-create', kind: 'rappel', dueAt: at(24, 8), text: 'appeler le garage' });
    expect(action("demain rappelle-moi à 8 h d'appeler le garage")).toMatchObject({ type: 'reminder-create', kind: 'rappel', dueAt: at(24, 8), text: 'appeler le garage' });
    expect(action('Ce soir fais-moi penser à sortir le chien')).toMatchObject({ type: 'reminder-create', kind: 'rappel', text: 'sortir le chien' });
    expect(action("alors dans une heure fais moi penser à relancer l'impression")).toMatchObject({ type: 'reminder-create', dueAt: at(23, 15), text: "relancer l'impression" });
    expect(action('demain à 7 h réveille-moi')).toMatchObject({ type: 'reminder-create', kind: 'reveil', dueAt: at(24, 7) });
  });

  it('ce qui précède doit être un moment, et rien d’autre', () => {
    expect(read('Demain préviens-moi quand tu as fini').kind).toBe('none');
    expect(read('Le garage rappelle-moi souvent pour rien').kind).toBe('none');
  });
});

describe('mot de réveil écorché par la dictée, formules de demande', () => {
  it('« J’arvis », « Jarvy » en tête sont retirés', () => {
    expect(action("J'arvis, ajoute du café à ma liste")).toMatchObject({ type: 'task-add', texts: ['du café'] });
    expect(action('Jarvy rappelle-moi dans 5 minutes de sortir le gâteau')).toMatchObject({ type: 'reminder-create', dueAt: at(23, 14, 5), text: 'sortir le gâteau' });
  });

  it('« j’ai besoin que tu… », « il faudrait que tu me fasses… », « que tu me mettes… »', () => {
    expect(read("J'ai besoin que tu notes un truc")).toMatchObject({ kind: 'ask', pending: { kind: 'note-content' } });
    expect(action("j'aurais besoin que tu me mettes un minuteur de 12 minutes")).toMatchObject({ type: 'reminder-create', kind: 'minuteur', durationMs: 12 * 60_000 });
    expect(action('il faudrait que tu me fasses un rappel pour le dentiste demain à 14 h')).toMatchObject({ type: 'reminder-create', kind: 'rappel', dueAt: at(24, 14), text: 'le dentiste' });
    expect(action("J'ai besoin que tu me mettes une alarme à 6 h")).toMatchObject({ type: 'reminder-create', kind: 'reveil', dueAt: at(24, 6) });
  });
});

describe('rappels : questions et demandes incomplètes', () => {
  it('« c’est quoi ma prochaine alarme », « à quelle heure sonne mon réveil »', () => {
    expect(action("c'est quoi ma prochaine alarme")).toEqual({ type: 'reminders-read', kind: 'reveil' });
    expect(action('à quelle heure sonne mon réveil')).toEqual({ type: 'reminders-read', kind: 'reveil' });
    expect(action('quel est mon prochain rappel ?')).toEqual({ type: 'reminders-read', kind: 'rappel' });
  });

  it('« rappelle-moi demain » : le jour est gardé, Jarvis demande quoi', () => {
    const asked = read('rappelle-moi demain');
    expect(asked).toMatchObject({ kind: 'ask', question: 'Te rappeler quoi ?', pending: { kind: 'reminder-what', dueAt: at(24, 9), defaultedTime: true } });
    if (asked.kind !== 'ask') return;
    const later = { ...context, now: new Date(NOW.getTime() + 10_000) };
    expect(resolvePending(asked.pending, "d'appeler le garage", later)).toEqual({
      kind: 'act',
      action: { type: 'reminder-create', kind: 'rappel', dueAt: at(24, 9), text: 'appeler le garage', defaultedTime: true },
    });
    // Une heure dite dans la réponse passe avant le jour gardé.
    expect(resolvePending(asked.pending, "d'appeler le garage demain à 10 h", later)).toMatchObject({ kind: 'act', action: { dueAt: at(24, 10) } });
  });

  it('« rappelle-moi… » qui est une question reste une question', () => {
    for (const phrase of [
      'Rappelle-moi le nom du dernier morceau',
      'Rappelle-moi ce que tu sais sur mon projet',
      'Rappelle-moi mes rendez-vous de demain',
      'Rappelle-moi quel jour on est demain',
    ]) {
      expect(read(phrase).kind, phrase).toBe('none');
    }
    // Ni l'équipe Quotidien ni ses outils pour une question de mémoire.
    expect(looksLikePenseBeteIntent('Rappelle-moi le nom du dernier morceau')).toBe(false);
    expect(looksLikePenseBeteIntent('Rappelle-moi ce que tu sais sur mon projet')).toBe(false);
    expect(looksLikePenseBeteIntent('Rappelle-moi quel jour on est demain')).toBe(false);
    expect(express('Rappelle-moi le nom du dernier morceau')).not.toBe('quotidien');
    expect(express('Rappelle-moi mes rendez-vous de demain')).toBe('google');
    // Avec une heure, c'est bien un rappel.
    expect(action('rappelle-moi mon rendez-vous demain à 8 h')).toMatchObject({ type: 'reminder-create', dueAt: at(24, 8), text: 'mon rendez-vous' });
    expect(action('Rappelle-moi les poubelles demain')).toMatchObject({ type: 'reminder-create', text: 'les poubelles' });
  });

  it('« rappelle-moi ma liste », « rappelle-moi mes notes » : lus, pas pris pour une question de mémoire', () => {
    expect(action('Rappelle-moi ma liste')).toEqual({ type: 'tasks-read' });
    expect(action('Rappelle-moi mes notes sur le rover')).toMatchObject({ type: 'note-read', note: 'rover' });
    expect(action('Rappelle-moi mes rappels de demain')).toEqual({ type: 'reminders-read', kind: 'rappel' });
  });
});

describe('listes : « j’ai fini de… »', () => {
  it('le verbe de fin n’entre pas dans la recherche de la tâche', () => {
    expect(read("J'ai fini de nettoyer le plateau")).toEqual({ kind: 'act', soft: true, action: { type: 'task-check', query: 'nettoyer le plateau' } });
    expect(read("ça y est j'ai fait les courses")).toEqual({ kind: 'act', soft: true, action: { type: 'task-check', query: 'les courses' } });
    expect(read("j'ai racheté du filament")).toEqual({ kind: 'act', soft: true, action: { type: 'task-check', query: 'racheté du filament' } });
  });
});

describe('carnet : demandes floues', () => {
  it('« tu peux écrire une note ? », « fais-moi une note » : Jarvis demande quoi, jamais « je ne peux pas »', () => {
    for (const phrase of ['Tu peux écrire une note ?', 'Fais-moi une note', 'écris une note vite fait', "J'ai besoin que tu notes un truc"]) {
      expect(read(phrase), phrase).toMatchObject({ kind: 'ask', question: "Je t'écoute : qu'est-ce que je note ?" });
    }
    expect(read('Écris une note de frais').kind).toBe('none');
  });

  it('« t’as noté quoi hier ? » : les notes', () => {
    expect(action("t'as noté quoi hier ?")).toEqual({ type: 'notes-list' });
    expect(action("Qu'est-ce que j'ai noté ?")).toEqual({ type: 'notes-list' });
    expect(action("J'avais noté quoi sur le rover")).toMatchObject({ type: 'notes-search', query: 'rover' });
  });

  it('« dans mes notes cherche… », « il faudrait noter quelque part que… »', () => {
    expect(action('dans mes notes cherche filament')).toEqual({ type: 'notes-search', query: 'filament' });
    expect(action('il faudrait noter quelque part que le filament ASA arrive jeudi')).toEqual({ type: 'note-write', text: 'le filament ASA arrive jeudi' });
    expect(action('je dois noter que la courroie est à changer')).toEqual({ type: 'note-write', text: 'la courroie est à changer' });
    // « le mot buse » : on cherche « buse » ; « le mot de passe » reste entier.
    expect(action('Cherche dans mes notes le mot buse')).toEqual({ type: 'notes-search', query: 'buse' });
    expect(action('Cherche dans mes notes le mot de passe du wifi')).toEqual({ type: 'notes-search', query: 'mot de passe du wifi' });
    // Sans « que » : une phrase ordinaire, pas une note.
    expect(read('il faut noter les candidats sur 20').kind).toBe('none');
  });

  it('« qu’est-ce qu’il me reste à faire sur le rover » : la liste de ce nom, si elle existe', () => {
    expect(action("qu'est-ce qu'il me reste à faire sur le rover")).toEqual({ type: 'tasks-read', list: 'rover' });
    expect(read("qu'est-ce qu'il me reste à faire sur la terrasse").kind).toBe('none');
  });

  it('« note ça quelque part : … » : seul le texte utile est gardé', () => {
    expect(action('note ça quelque part : le code du cadenas est dans le tiroir')).toEqual({ type: 'note-write', text: 'le code du cadenas est dans le tiroir' });
  });
});
