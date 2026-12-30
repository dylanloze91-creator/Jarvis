import { describe, expect, it } from 'vitest';
import { estQuestionSavoir } from '../savoir/questions.js';
import { parseSettings } from '../settings.js';
import { comprendreConsigne, hesiteEntre, ordreNet, questionEntre } from './comprendre.js';
import { routerSystemPrompt } from './orchestra.js';

/** Carte 04k. Phrases inventées. */
describe('un ordre net garde les règles', () => {
  it.each([
    'pause', 'monte le son', 'mets du jazz', 'mets un minuteur de 12 minutes', 'Mets un réveil à 6 heures demain.', 'rappelle-moi samedi de ne pas oublier les clés',
    'ajoute du beurre et des citrons à la liste de courses', 'ouvre la calculatrice', 'note que je suis passé chez le notaire', 'tu peux mettre un minuteur de 5 minutes', 'éteins la lumière du bureau',
  ])('« %s »', (said) => expect(ordreNet(said)).toBe(true));
  it.each([
    'mets un réveil à 6 heures seulement si Paul vient', 'j’ai raté mon réveil ce matin et je suis arrivé en retard', 'c’est beaucoup trop fort là', 'mon ancien réveil sonnait toutes les cinq minutes la nuit',
    'il y a trop de bruit avec cette musique', 'ne mets pas de minuteur', 'la dernière fois le minuteur sonnait trop fort', 'mets un truc plus calme',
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
  it('sans le réglage, la consigne du tri est celle d’avant', () => {
    expect(routerSystemPrompt(teams, { incompris: true, comprendre: [] })).toBe(routerSystemPrompt(teams, { incompris: true }));
    expect(comprendreConsigne('musique').join(' ')).toContain('Indice, pas une décision');
    expect(comprendreConsigne(null).join(' ')).not.toContain('Indice');
    expect(JSON.stringify(parseSettings({}))).not.toContain('comprendre');
  });
});

describe('un défaut de pièce imprimée se cherche', () => {
  it.each(['pourquoi mes pièces ont des fils partout', 'comment éviter que mon PETG gondole', 'pourquoi mes couches ne collent pas entre elles', 'pourquoi l’impression laisse des cheveux entre deux murs'])('« %s »', (said) => expect(estQuestionSavoir(said)).toBe(true));
  it.each(['pourquoi l’impression est en pause', 'pourquoi mon impression est arrêtée', 'pourquoi il manque deux pièces à ma liste'])('pas : « %s »', (said) => expect(estQuestionSavoir(said)).toBe(false));
});
