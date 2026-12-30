import { describe, expect, it } from 'vitest';
import { estQuestionSavoir } from '../savoir/questions.js';
import { parseSettings } from '../settings.js';
import { isClarificationQuestion, resolveClarification } from './clarify.js';
import { comprendreConsigne, hesiteEntre, ordreNet, questionEntre } from './comprendre.js';
import { routerSystemPrompt } from './orchestra.js';

/** Carte 04k. Phrases inventées. */
describe('un ordre net garde les règles', () => {
  it.each([
    'pause', 'monte le son', 'mets du jazz', 'mets un minuteur de 12 minutes', 'Mets un réveil à 6 heures demain.', 'rappelle-moi samedi de ne pas oublier les clés',
    'ajoute du beurre et des citrons à la liste de courses', 'ouvre la calculatrice', 'note que je suis passé chez le notaire', 'tu peux mettre un minuteur de 5 minutes', 'éteins la lumière du bureau',
    // Relecture, 30/12 : le moment dit d'abord, une hésitation de la voix, une lecture, un titre dicté.
    'dans vingt minutes rappelle-moi de sortir la tarte', 'mardi à 9 heures rappelle-moi de payer la cantine', 'euh mets un minuteur de 7 minutes', 'qu’est-ce qu’il y a sur ma liste de bricolage',
    'combien de temps il reste au minuteur', 'mets la chanson Je ne regrette rien de Piaf', 'quel temps fait-il demain à Brest',
    // Vérificateur, 30/12 : « s’il te plaît » était lu comme une condition.
    'pause s’il te plaît', 'mets du jazz s\'il te plaît', 'mets un minuteur de 10 minutes s’il te plaît', 'arrête le minuteur s’il te plaît', 'mets un réveil à 7 heures, s’il te plaît',
    'ajoute du lait à la liste de courses s’il te plaît', 'S’il te plaît, mets un minuteur de 9 minutes', 'Jarvis, s’il te plaît, ajoute des œufs à la liste de courses', 'tu peux, s’il vous plaît, mettre un minuteur de 4 minutes',
    'mets un minuteur de 3 minutes s il te plait', 'mets un minuteur de 8 minutes stp', 'monte le son svp',
  ])('« %s »', (said) => expect(ordreNet(said)).toBe(true));
  it.each([
    'mets un réveil à 6 heures seulement si Paul vient', 'j’ai raté mon réveil ce matin et je suis arrivé en retard', 'c’est beaucoup trop fort là', 'mon ancien réveil sonnait toutes les cinq minutes la nuit',
    'il y a trop de bruit avec cette musique', 'ne mets pas de minuteur', 'la dernière fois le minuteur sonnait trop fort', 'mets un truc plus calme',
    // Relecture : une condition après « de » était prise pour le texte du rappel.
    'mets un minuteur de 7 minutes seulement si Léa rentre', 'mets un minuteur de 7 minutes sauf si le four tourne', 'mets de la musique mais pas tout de suite', 'mets de la musique quand je te le dirai',
    // La politesse ne cache ni une condition ni un refus.
    'mets un minuteur de 7 minutes s’il te plaît seulement si Léa rentre', 's’il te plaît, ne mets pas de minuteur', 'allume le chauffage s’il fait froid', 'mets le minuteur s’il te plaît mais pas tout de suite',
    'rappelle-moi de rentrer le bois, mais pas s’il neige', 'ajoute du riz à la liste sauf s’il en reste',
  ])('pas net : « %s »', (said) => expect(ordreNet(said)).toBe(false));
});

describe('le tri qui comprend', () => {
  const teams = ['conversation', 'musique', 'pc', 'quotidien'] as const;
  it('hésite entre deux équipes connues, sinon non', () => {
    expect(hesiteEntre('hesite musique pc', teams)).toEqual(['musique', 'pc']);
    expect(hesiteEntre('Hésite : pc, musique.', teams)).toEqual(['pc', 'musique']);
    for (const reply of ['musique', 'hesite musique', 'hesite musique cuisine', 'pc hesite musique', '']) expect(hesiteEntre(reply, teams), reply).toBeNull();
  });
  it('la question se dit simplement ; pas de question entre des équipes qu’on ne sait pas nommer', () => {
    expect(questionEntre('trop fort', ['musique', 'pc'])?.question).toBe('Tu parles de quoi : la musique, ou le PC ?');
    expect(questionEntre('trop fort', ['musique', 'tete'])).toBeNull();
  });
  it('la réponse donne l’équipe ; une réponse libre n’en donne pas ; l’enceinte garde le micro ouvert', () => {
    const asked = questionEntre('trop fort', ['musique', 'pc'], 1_000)!;
    expect(resolveClarification(asked.pending, 'la musique', 2_000)).toMatchObject({ action: 'replay', team: 'musique' });
    expect(resolveClarification(asked.pending, 'le deuxième', 2_000)).toMatchObject({ action: 'replay', team: 'pc' });
    expect(resolveClarification(asked.pending, 'baisse la télé', 2_000)).not.toHaveProperty('team');
    expect(isClarificationQuestion(asked.question)).toBe(true);
  });
  it('sans le réglage, la consigne du tri est celle d’avant', () => {
    expect(routerSystemPrompt(teams, { incompris: true, comprendre: [] })).toBe(routerSystemPrompt(teams, { incompris: true }));
    expect(comprendreConsigne('musique').join(' ')).toContain('Indice, pas une décision');
    expect(comprendreConsigne(null).join(' ')).not.toContain('Indice');
    expect(JSON.stringify(parseSettings({}))).not.toContain('comprendre');
  });
});

describe('un défaut de pièce imprimée se cherche', () => {
  it.each(['pourquoi ma pièce a des fils', 'pourquoi mes impressions sont pleines de fils', 'comment éviter le warping', 'pourquoi mes pièces ont des fils partout', 'comment éviter que mon PETG gondole', 'pourquoi mes couches ne collent pas entre elles', 'pourquoi l’impression laisse des cheveux entre deux murs'])('« %s »', (said) => expect(estQuestionSavoir(said)).toBe(true));
  it.each(['pourquoi l’impression est en pause', 'pourquoi mon impression est arrêtée', 'pourquoi il manque deux pièces à ma liste', 'pourquoi le papier peint se décolle dans trois pièces', 'pourquoi les couches de vernis se décollent', 'pourquoi le support de ma tablette ne colle plus', 'pourquoi j’ai l’impression que tout se décolle'])('pas : « %s »', (said) => expect(estQuestionSavoir(said)).toBe(false));
});
