import { describe, expect, it } from 'vitest';
import { readSaid } from '../agent/said.js';
import { LIGHT_SET_TOOL, LIGHT_STATE_TOOL, lightRequest, looksLikeLightIntent, type LightAsk } from './demande.js';
import { lightRoomSaid, notLinkedReply } from './pasRelie.js';

const ask = (text: string): LightAsk | null => lightRequest(readSaid(text));

describe('les lumières du bureau : les ordres évidents', () => {
  it.each<[string, Record<string, unknown>]>([
    ['Allume la lumière du bureau', { action: 'allumer' }],
    ['Jarvis, allume les lumières s’il te plaît', { action: 'allumer' }],
    ['tu peux allumer les leds ?', { action: 'allumer' }],
    ['alume la lumiaire du buro', { action: 'allumer' }],
    ['Allume le bureau', { action: 'allumer' }],
    ['rallume les lèdes', { action: 'allumer' }],
    ['mets la lumière', { action: 'allumer' }],
    ['Allume les deux lumières du bureau', { action: 'allumer' }],
    ['Éteins la lumière', { action: 'eteindre' }],
    ['éteint les leds du bureau', { action: 'eteindre' }],
    ['Éteins tout au bureau', { action: 'eteindre' }],
    ['ferme la lumière', { action: 'eteindre' }],
    ['éteins toutes les lumières', { action: 'eteindre' }],
    ['éteins les lumières de la maison', { action: 'eteindre' }],
    ['Baisse la lumière', { action: 'baisser' }],
    ['baisse un peu la lumière du bureau', { action: 'baisser', valeur: 10 }],
    ['baisse la luminosité des leds', { action: 'baisser' }],
    ['Monte la lumière à 80', { action: 'regler', valeur: 80 }],
    ['monte la lumière de 10 %', { action: 'monter', valeur: 10 }],
    ['augmente la luminosité du bureau', { action: 'monter' }],
    ['mets la lumière un peu moins forte', { action: 'baisser', valeur: 10 }],
    ['mets les lumières plus fort', { action: 'monter' }],
    ['un peu plus de lumière', { action: 'monter', valeur: 10 }],
    ['Mets les leds à quarante pour cent', { action: 'regler', valeur: 40 }],
    ['règle la lumière du bureau à 60', { action: 'regler', valeur: 60 }],
    ['mets les lumières à fond', { action: 'regler', valeur: 100 }],
    ['mets la lumière au minimum', { action: 'regler', valeur: 5 }],
    ['mets la lumière à zéro', { action: 'eteindre' }],
    ['Tamise la lumière', { action: 'regler', valeur: 30, couleur: 'blanc chaud' }],
    ['mets une lumière tamisée au bureau', { action: 'regler', valeur: 30, couleur: 'blanc chaud' }],
    ['Mets les leds en bleu', { action: 'couleur', couleur: 'bleu' }],
    ['passe la lumière du bureau en rouge', { action: 'couleur', couleur: 'rouge' }],
    ['mets une lumière bleue', { action: 'couleur', couleur: 'bleu' }],
    ['les leds en vert', { action: 'couleur', couleur: 'vert' }],
    ['mets les leds en bleu ciel à 50 %', { action: 'couleur', couleur: 'bleu ciel', valeur: 50 }],
    ['change la couleur des leds en violet', { action: 'couleur', couleur: 'violet' }],
    ['allume la lumière en blanc chaud', { action: 'couleur', couleur: 'blanc chaud' }],
    ['mets la lumière en blanc froid', { action: 'couleur', couleur: 'blanc froid' }],
    ['mets les laides en bleux', { action: 'couleur', couleur: 'bleu' }],
  ])('%s', (text, expected) => {
    expect(ask(text)).toEqual({ tool: LIGHT_SET_TOOL, arguments: expected });
    expect(looksLikeLightIntent(text)).toBe(true);
  });

  it.each(['Est-ce que la lumière du bureau est allumée ?', 'les leds sont encore allumées ?', 'j’ai laissé la lumière du bureau allumée ?', 'j’ai oublié d’éteindre la lumière ?', 'quelles lumières sont allumées ?', 'la lumière est à combien ?', 'c’est quoi la couleur des leds ?'])('question : %s', (text) => {
    expect(ask(text)).toEqual({ tool: LIGHT_STATE_TOOL, arguments: {} });
  });

  it.each([
    'Éteins',
    'éteins le PC',
    'éteins l’ordinateur du bureau',
    'allume la musique',
    'éteins la musique',
    'baisse l’enceinte',
    'baisse le son',
    'monte le son du bureau',
    'mets-la en bleu',
    'mets Lumière de Céline Dion',
    'mets lumière',
    'mets la lumière de Nekfeu',
    'baisse la luminosité de l’écran',
    'baisse la lumière de l’écran',
    'éteins la lumière dans dix minutes',
    'allume la lumière à 19 h',
    'allume la lumière et mets du jazz',
    'n’allume pas la lumière',
    'pourquoi la lumière est bleue ?',
    'j’aime bien la lumière du soir',
    'la lumière bleue',
    'c’est quoi la vitesse de la lumière ?',
    'comment allumer la lumière ?',
    'éteins la lumière du salon',
    'allume le salon',
    'ajoute des lampes à ma liste de courses',
    'mets le bureau en veille',
    'ouvre le bureau',
    'range mon bureau',
    'mets les fichiers sur le bureau',
  ])('pas un ordre pour elles : %s', (text) => {
    expect(ask(text)).toBeNull();
  });

  it.each(['tu pourrais allumer cette lampe, je n’y vois rien', 'il fait sombre, monte les lumières', 'éteins la lumière dans dix minutes', 'baisse la lumière de la cuisine je vois rien', 'mets l’éclairage en jaune poussin', 'une lumière bien chaude au bureau pour lire, tu peux me mettre ça ?', 'les leds en jaune canari ce serait bien'])('à l’équipe Maison : %s', (text) => {
    expect(looksLikeLightIntent(text)).toBe(true);
  });

  it.each([
    'baisse la luminosité de l’écran',
    'les leds du clavier sont allumées',
    'quelle lampe acheter pour le bureau ?',
    'dessine une lampe allumée',
    'la lumière du soir baisse vite en hiver',
    'c’est quoi une lumière tamisée ?',
    'rappelle-moi d’éteindre la lumière',
    'ajoute une ampoule et une lampe à la liste',
    'mets la lumière de Nekfeu',
    'allume la télé',
    'éteins le PC',
    'mets-la en bleu',
  ])('pas à l’équipe Maison : %s', (text) => {
    expect(looksLikeLightIntent(text)).toBe(false);
  });
});

describe('ce qui n’est pas relié à Jarvis', () => {
  it.each([
    ['allume le salon', /lumière du salon n’est pas reliée/u],
    ['alum la lumiaire de la cuizine', /lumière de la cuisine n’est pas reliée/u],
    ['arete laspirateur', /^L’aspirateur/u],
    ['éteins la lumière de la cuisine', /lumière de la cuisine n’est pas reliée/u],
    ['Jarvis, éteins les lampes du salon s’il te plaît', /du salon/u],
    ['mets la lampe de la chambre en bleu', /de la chambre/u],
    ['éteins la chambre', /de la chambre/u],
    ['baisse la lumière du salon à 20', /du salon/u],
    ['lance l’aspirateur', /^L’aspirateur n’est pas relié à Jarvis : je n’ai rien fait\.$/u],
    ['passe l’aspi dans le salon', /^L’aspirateur/u],
    ['fais passer le roomba', /^L’aspirateur/u],
    ['arrête l’aspirateur', /^L’aspirateur/u],
    ['aspire le salon', /^L’aspirateur/u],
    ['ferme les volets', /^Les volets ne sont pas reliés/u],
    ['monte le chauffage', /^Le chauffage/u],
    ['mets le chauffage à 20 degrés', /^Le chauffage/u],
    ['allume la télé', /^La télé n’est pas reliée/u],
  ])('%s', (text, said) => {
    const reply = notLinkedReply(text);
    expect(reply).toMatch(said);
    expect(reply).toMatch(/je n’ai rien fait/u);
    expect(reply).not.toMatch(/bientôt|plus tard|sera|prochain/u);
  });

  it.each([
    'allume la lumière du bureau',
    'éteins tout au bureau',
    'rappelle-moi de passer l’aspirateur',
    'il faut que je passe l’aspirateur demain',
    'quel aspirateur robot acheter ?',
    'mets de la musique dans le salon',
    'monte le son du salon',
    'baisse le salon',
    'lance la musique sur la télé',
    'ouvre la fenêtre de Chrome',
    'ouvre l’application TV',
    'ferme Word',
    'lance une impression',
    'éteins le PC',
    'éteins',
    'mets un minuteur pour le four',
    'arrête',
    'ouvre le dossier volets',
    'quelle température dans le salon ?',
    'baisse la musique',
  ])('autre chose : %s', (text) => {
    expect(notLinkedReply(text)).toBeNull();
  });

  it('la pièce d’une lumière, relue par l’outil', () => {
    expect(lightRoomSaid('baisse la lumière de la cuisine je vois rien')).toBe('de la cuisine');
    expect(lightRoomSaid('allume la lumière du bureau')).toBeNull();
    expect(lightRoomSaid('allume la lumière')).toBeNull();
  });
});
