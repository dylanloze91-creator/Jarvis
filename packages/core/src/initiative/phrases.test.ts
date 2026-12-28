import { describe, expect, it } from 'vitest';
import { splitRequest } from '../agent/plan.js';
import { greets, readInitiative, readYesNo } from './phrases.js';

describe('maison ou dehors', () => {
  it.each([
    'je sors',
    'Jarvis, je sors.',
    'Bon, je sors faire les courses',
    'je pars',
    'Je pars au boulot, à ce soir',
    'allez je pars travailler',
    'je m’en vais',
    'je sort la',
    'je file au magasin',
    'je sors deux minutes',
    'mode extérieur',
    'passe en mode extérieur',
    'mets-toi en mode dehors',
    'je pars chez Camille',
    'Ok jarvi je pars bosser bonne journée',
    'je sors manger un truc',
    'Je sors manger un bout, à toute',
    'bon j’y vais',
    'je vais au magasin',
    'je vais bosser',
    'je suis plus à la maison',
    'je ne suis plus à la maison',
    'je pars en rendez-vous client',
    'chuis dehors',
    'Jarvis bon j’y vais',
    'je vais bosser, à ce soir',
  ])('« %s » : dehors', (text) => {
    expect(readInitiative(text)).toEqual({ kind: 'mode', away: true });
  });

  it.each([
    'je suis rentré',
    'Jarvis je suis rentrée !',
    'me voilà',
    'je suis de retour',
    'ça y est je suis rentré du boulot',
    'mode maison',
    'repasse en mode maison',
    'je suis rentré à la maison',
    'coucou je suis rentré',
    'Bonjour Jarvis, je suis rentré',
    'je rentre à l’instant',
    'jsuis rentré',
    'rentré !',
  ])('« %s » : maison', (text) => {
    expect(readInitiative(text)).toEqual({ kind: 'mode', away: false });
  });

  it.each([
    'je sors les poubelles',
    'je sors le chien',
    'je pars en vacances en août',
    'je pars demain',
    'je pars à 18 h',
    'je suis rentré tard hier',
    'je sors d’une réunion',
    'je pars du principe que ça marche',
    'je sors un album en mars',
    'je sors ?',
    'je suis parti de zéro',
    'quand je sors, éteins les lumières',
    'dis à Camille que je pars',
    'je suis rentré dans un mur',
    'je vais sortir ce soir',
    'est-ce que je sors ce soir',
    'j’y vais',
    'mode sombre',
    'mets le mode avion',
    'mode concentration',
    'annonce sur l’enceinte que je sors',
    'rappelle-moi quand je suis rentré',
    'je sors du bain',
    'je sors de réunion',
    'je vais au lit',
    'je pars sur du bleu pour le logo',
    'je suis de retour sur le projet',
    'je sors pas ce soir',
    'je vais au magasin demain',
    'je vais au garage',
    'je vais manger',
    'je vais bosser sur le logo',
    'je vais bosser un peu',
    'bon je vais bosser un moment',
    'je vais au magasin ?',
    'je vais faire un site',
    'je rentre',
    'je rentre à 18 h',
    'rentre',
    'rentre l’adresse de Camille',
    'je suis plus à la maison qu’au bureau',
    'je suis pas à la maison demain',
    'j’y vais comment ?',
    'je sors manger avec Camille samedi',
    'ajoute manger un truc à ma liste',
    'coucou',
  ])('« %s » : ne change rien', (text) => {
    expect(readInitiative(text)?.kind).not.toBe('mode');
  });

  it('à côté d’un ordre, « je vais bosser » et « rentrée » ne changent pas le mode', () => {
    const aside = (piece: string) => readInitiative(piece, true)?.kind === 'mode';
    for (const text of ['lance Spotify, je vais bosser', 'mets un minuteur de 25 minutes, je vais bosser', 'ajoute du pain et rentrée']) {
      const split = splitRequest(text, { aside, known: aside });
      expect(split && 'steps' in split ? split.steps.some(aside) : false, text).toBe(false);
    }
    expect(splitRequest('ouvre Word, je sors', { aside, known: aside })).toEqual({ steps: ['ouvre Word', 'je sors'] });
  });

  it('« tu es en quel mode ? »', () => {
    expect(readInitiative('Tu es en quel mode ?')).toEqual({ kind: 'quel-mode' });
    expect(readInitiative('je suis en mode maison ou dehors ?')).toEqual({ kind: 'quel-mode' });
  });
});

describe('quoi de neuf', () => {
  it.each([
    'Quoi de neuf ?',
    'Jarvis, quoi de neuf ce matin',
    'qu’est-ce qui m’attend aujourd’hui ?',
    'Alors, du nouveau ?',
    'salut Jarvis, quoi de neuf',
    'j’ai raté quelque chose ?',
    'fais-moi le point',
    'quoi 2 neuf',
    'des nouvelles pendant mon absence ?',
    'qu’est-ce que j’ai raté ?',
    'Coucou, j’ai raté quoi ?',
    'qu’est-ce que j’ai loupé en mon absence',
  ])('« %s »', (text) => {
    expect(readInitiative(text)).toEqual({ kind: 'neuf' });
  });

  it.each([
    'quoi de neuf dans le monde aujourd’hui ?',
    'quoi de neuf sur ma liste',
    'quoi de neuf chez Apple',
    'qu’est-ce que j’ai raté dans ma soudure ?',
    'pourquoi j’ai raté ma pièce',
    'les nouvelles du jour',
    'fais le point sur mon projet de moto',
    'qu’est-ce qui m’attend demain à Lyon',
    'ça va ?',
  ])('« %s » suit son chemin', (text) => {
    expect(readInitiative(text)).toBeNull();
  });
});

describe('« arrête de m’annoncer… »', () => {
  it.each([
    ['Arrête de m’annoncer les impressions', 'impression'],
    ['ne m’annonce plus les impressions', 'impression'],
    ['arrete de me prévenir quand une impression est finie', 'impression'],
    ['tu peux arrêter de m’annoncer la fin des impressions ?', 'impression'],
    ['arrête de me parler de l’imprimante', 'impression'],
    ['tais-toi avec les impressions', 'impression'],
    ['stop les annonces d’impression', 'impression'],
    ['arrête les annonces d’impression', 'impression'],
    ['stoppe les annonces pour mes tâches', 'taches'],
    ['plus d’annonces pour les impressions', 'impression'],
    ['arrête de me dire quand Qwen a fini', 'travail'],
    ['arrête de me parler de mes tâches', 'taches'],
    ['ne me parle plus de ma liste', 'taches'],
    ['tais-toi avec ça', null],
    ['Arrête avec ça', null],
    ['arrête de m’annoncer ça', null],
  ])('« %s » → %s', (text, sort) => {
    expect(readInitiative(text)).toEqual({ kind: 'annonces', on: false, sort });
  });

  it.each([
    ['recommence à m’annoncer les impressions', 'impression'],
    ['préviens-moi quand l’impression est finie', 'impression'],
    ['annonce-moi les impressions', 'impression'],
    ['préviens-moi quand mon impression est terminée', 'impression'],
    ['préviens-moi quand ma pièce est finie', 'impression'],
    ['dis-moi quand Qwen 4 a fini', 'travail'],
  ])('« %s » → rallume %s', (text, sort) => {
    expect(readInitiative(text)).toEqual({ kind: 'annonces', on: true, sort });
  });

  it('les rappels qu’il a posés ne se coupent pas ainsi', () => {
    expect(readInitiative('arrête de m’annoncer les rappels')).toEqual({ kind: 'rappels' });
  });

  it.each([
    'arrête la musique',
    'arrête l’impression',
    'stop l’impression',
    'stop',
    'arrête les annonces de la radio',
    'arrête',
    'tais-toi',
    'annule l’impression',
    'dis-moi quand l’impression sera finie dans la nuit de mardi à mercredi',
    'dis-moi ce que tu sais de l’imprimante',
    'où en est l’impression ?',
    'préviens-moi dans dix minutes',
    'préviens-moi quand tu as fini',
    'annonce à table',
    'arrête de bloquer YouTube',
    'parle moins fort',
    'dis-moi les tâches de la semaine',
    'dis-moi les choses à faire',
    'signale-moi les pièces de la liste',
  ])('« %s » suit son chemin', (text) => {
    expect(readInitiative(text)).toBeNull();
  });
});

describe('oui, non, bonjour', () => {
  it('lus seulement quand toute la phrase le dit', () => {
    for (const yes of ['oui', 'Oui vas-y', 'ok', 'Ouais lance la suivante', 'oui, merci Jarvis']) expect(readYesNo(yes), yes).toBe(true);
    for (const no of ['non', 'Non merci', 'pas maintenant', 'laisse tomber']) expect(readYesNo(no), no).toBe(false);
    for (const other of ['oui mais d’abord mets du jazz', 'quelle heure est-il', 'non, mets-la en pause', 'lance Steam']) expect(readYesNo(other), other).toBeNull();
  });

  it('« bonjour » en tête de phrase', () => {
    expect(greets('Coucou, tu peux ouvrir Discord ?')).toBe(true);
    expect(greets('Hey Jarvis, bonjour')).toBe(true);
    expect(greets('ouvre le salut')).toBe(false);
  });
});

describe('« je sors » avec un ordre dans la même phrase', () => {
  const aside = (piece: string): boolean => readInitiative(piece)?.kind === 'mode';
  it.each([
    ['éteins la lumière, je sors', ['éteins la lumière', 'je sors']],
    ['ouvre Word et je sors', ['ouvre Word', 'je sors']],
    ['Je sors, ferme Word et coupe la musique', ['Je sors', 'ferme Word', 'coupe la musique']],
    ['Je suis rentré ! Mets du jazz', ['Je suis rentré !', 'Mets du jazz']],
    ['je pars au boulot, tu peux éteindre la lumière ?', ['je pars au boulot', 'tu peux éteindre la lumière ?']],
    ['rappelle-moi d’acheter du pain à 18 h, je sors', ['rappelle-moi d’acheter du pain à 18 h', 'je sors']],
  ])('« %s »', (text, steps) => {
    expect(splitRequest(text, { aside })).toEqual({ steps });
  });
  it.each([
    'quand je sors, éteins la lumière',
    'je sors les poubelles, éteins la lumière',
    'je sors, à ce soir',
    'dis à Camille que je mange, je sors',
    'écris à Camille : je mange, je sors',
    'envoie un message à Camille disant que j’arrive, je pars',
    'il fait beau, je sors',
  ])('« %s » : rien de plus qu’avant', (text) => {
    expect(splitRequest(text, { aside })).toEqual(splitRequest(text));
  });
});
