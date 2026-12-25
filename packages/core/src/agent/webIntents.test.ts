import { describe, expect, it } from 'vitest';
import { createMessage } from '../types.js';
import { expressTeam } from './orchestra.js';
import { ORCHESTRA_TEAMS } from './orchestraTeams.js';
import { forcedReadsFor } from './forcedReads.js';
import {
  addressesIn,
  asksToOpenPage,
  choosePage,
  cityByEar,
  HEARD_CITIES,
  looksLikeOpenPage,
  newsRequest,
  saidLinkNumber,
  saysNoPlace,
  weatherCity,
  weatherFollowUp,
  weatherRequest,
  weatherWhen,
} from './webIntents.js';

/** Jeudi 24 décembre 2026, 10 h. */
const NOW = new Date(2026, 11, 24, 10, 0, 0);
const ALL = new Set(ORCHESTRA_TEAMS);
const express = (text: string) => expressTeam({ text, history: [], available: ALL, now: NOW });

describe('la météo', () => {
  it.each([
    'Quel temps fait-il ?',
    'quel tant il fait demain',
    'il fait quel temps dehors là',
    'C’est quoi la météo à lion demain ?',
    'météo lyon',
    'Donne-moi la météo de Lyon',
    'la meteo ché moi',
    'les prévisions pour samedi',
    'Est-ce que je prends un parapluie ?',
    'Je prends un parapluie demain ?',
    'Faut-il que je mette un manteau demain ?',
    'il fait froid dehors ?',
    'Il va faire beau demain ?',
    'Il fera beau samedi ?',
    'il va faire beau ce week-end',
    'Combien de degrés dehors ?',
    'Il fait combien dehors ?',
    'quelle température fait-il à Nantes',
    'Quelle température il fait ?',
    'Il pleut ?',
    'il pleut demain',
    'est-ce qu’il pleut à Brest',
    'Est-ce qu’il va pleuvoir demain matin ?',
    'il va neiger ce week-end ?',
    'On aura de la neige cette semaine ?',
    'Est-ce qu’il y a du vent aujourd’hui ?',
    'est-ce qu’il va y avoir de l’orage',
    'regarde la météo de demain et dis-moi si je dois prendre un parapluie',
    'Dis-moi s’il va pleuvoir ce soir',
    'Va-t-il pleuvoir ?',
  ])('« %s »', (text) => {
    expect(weatherRequest(text, NOW)).not.toBeNull();
    expect(express(text)).toBe('web');
    expect(forcedReadsFor(text)[0]?.name).toBe('meteo_lire');
  });

  it.each([
    'Il fait froid aujourd’hui.',
    'il pleut, je reste à la maison',
    'Pourquoi il pleut ?',
    'Comment lire une carte météo ?',
    'Quelle température pour cuire un poulet ?',
    'Quelle est la température du processeur ?',
    'Combien de degrés dans le salon ?',
    'il fait froid dans la chambre ?',
    'Quelle température pour la buse avec du PETG ?',
    'Combien de degrés font 90 fahrenheit ?',
    'Il faisait beau hier ?',
    'Rappelle-moi de prendre un parapluie demain',
    'Ajoute un parapluie à ma liste de courses',
    'Mets la chanson Il pleut bergère',
    'Quel temps de cuisson pour les pâtes ?',
    'Combien de temps faut-il pour aller à Lyon ?',
    'Il fait froid en janvier à Oslo ?',
    'Ça fait combien ?',
    'Il fait combien ce casque ?',
    'J’ai le temps demain ?',
    'Écris un poème sur la pluie',
    'Ouvre l’application météo',
    'Va sur le site de Météo France',
    'Compare la météo de Lyon et de Nantes',
    'Les prévisions de ventes pour samedi',
    'C’est beau dehors',
  ])('pas « %s »', (text) => {
    expect(weatherRequest(text, NOW)).toBeNull();
    expect(forcedReadsFor(text).map((read) => read.name)).not.toContain('meteo_lire');
  });

  it.each<[string, number[], string?]>([
    ['quel temps fait-il', [0]],
    ['il pleut demain ?', [1]],
    ['demain matin', [1], 'matin'],
    ['ce soir', [0], 'soir'],
    ['cette nuit', [0], 'nuit'],
    ['après-demain après-midi', [2], 'apres-midi'],
    ['samedi', [2]],
    ['jeudi', [7]],
    ['ce week-end', [2, 3]],
    ['le weekend prochain', [2, 3]],
    ['cette semaine', [0, 1, 2, 3, 4, 5, 6]],
    ['la semaine prochaine', [4, 5, 6, 7, 8, 9, 10]],
    ['à Noël', [1]],
    ['le 28 décembre', [4]],
    ['dans trois jours', [3]],
    ['le 15 février', []],
  ])('le jour de « %s »', (text, days, part) => {
    const when = weatherWhen(text, NOW);
    expect(when.days).toEqual(days);
    expect(when.part).toBe(part);
    expect(when.now).toBe(text === 'quel temps fait-il');
  });

  it('un samedi, « ce week-end » est celui en cours', () => {
    expect(weatherWhen('ce week-end', new Date(2026, 11, 26, 10)).days).toEqual([0, 1]);
    expect(weatherWhen('ce week-end', new Date(2026, 11, 27, 10)).days).toEqual([0]);
  });

  it('la ville, dictée comprise, et jamais un mot du temps', () => {
    expect(weatherCity('météo lyon')).toBe('Lyon');
    expect(weatherCity('C’est quoi la météo à lion demain ?')).toBe('Lyon');
    expect(weatherCity('la météo de demain à Lille')).toBe('Lille');
    expect(weatherCity('quelle température fait-il à Nantes')).toBe('Nantes');
    expect(weatherCity('Il pleut demain ? (précision : Clermont-Ferrand)')).toBe('Clermont-Ferrand');
    expect(weatherCity('il pleut ? (précision : à brest)')).toBe('Brest');
    for (const text of ['météo demain', 'la météo de la semaine', 'météo du jour', 'la météo chez moi', 'quel temps fait-il à midi ?', 'météo de Noël', 'la météo dehors']) {
      expect(weatherCity(text), text).toBeUndefined();
    }
    expect(weatherRequest('Quel temps fait-il en Bretagne ?', NOW)).toMatchObject({ region: 'Bretagne' });
  });

  it('dit si la phrase ne nomme aucun lieu', () => {
    for (const text of ['Quel temps fait-il demain ?', 'et ce soir ?', 'Je prends un parapluie ?']) expect(saysNoPlace(text), text).toBe(true);
    for (const text of ['le temps dans la capitale de l’Italie', 'et à Lille ?', 'météo de la ville de ma sœur']) expect(saysNoPlace(text), text).toBe(false);
  });
});

describe('les titres du jour', () => {
  it.each<[string, string?]>([
    ['donne moi les zactus'],
    ['Lis-moi les titres du jour'],
    ['Donne-moi les titres des journaux'],
    ['Donne-moi les titres des journaux sur l’espace', 'espace'],
    ['Lis-moi les titres sur la pêche à la mouche', 'pêche à la mouche'],
    ['les zactus stp'],
    ['Tu peux me donner les titres de l’actualité ?'],
  ])('« %s »', (text, subject) => {
    expect(newsRequest(text)).toEqual(subject ? { subject } : {});
    expect(express(text)).toBe('web');
  });

  it.each([
    'Donne-moi les titres de l’album',
    'Donne-moi les titres sur le dernier album de Stromae',
    'Trouve trois titres pour mon livre',
    'Propose des titres sur le thème de la mer',
    'Les titres de mes documents',
    'J’en ai marre des actualités',
    'Rappelle-moi de lire les titres du jour',
    'Pourquoi les actualités sont tristes ?',
    'Ouvre la deuxième actualité',
  ])('pas « %s »', (text) => expect(newsRequest(text)).toBeNull());
});

describe('ouvrir une page', () => {
  it.each([
    'Ouvre YouTube',
    'ouvre you tube',
    'Ouvre youtube.com',
    'ouvre le site de la SNCF',
    'ouvre leboncoin',
    'Ouvre lemonde point fr',
    'va sur amazon',
    'Ouvre la page Wikipédia de Lyon',
    'ouvre le premier lien',
    'Ouvre la deuxième actualité',
    'Ouvre https://www.printables.com',
    'ouvre moi gougueul map',
    'Va sur le site de Météo France',
    'ouvre le site des impôts dans le navigateur',
    'Ouvre le site de Netflix',
    'affiche le site de Printables',
    'Tu peux ouvrir Wikipédia ?',
    'Ouvre Gmail dans le navigateur',
    'ouvre le lien 2',
    'ouvre l’article',
  ])('« %s »', (text) => {
    expect(looksLikeOpenPage(text)).toBe(true);
    expect(express(text)).toBe('web');
  });

  it.each<[string, string | null]>([
    ['Ouvre Chrome', 'pc'],
    ['ouvre Discord', 'pc'],
    ['Ouvre Spotify', null],
    ['Ouvre Netflix', null],
    ['Ouvre l’appli YouTube', null],
    ['Ouvre Gmail', 'google'],
    ['ouvre mon agenda', 'google'],
    ['Ouvre le fichier devis.pdf', 'fichiers'],
    ['ouvre le dossier Factures', null],
    ['Bloque youtube.com', 'concentration'],
    ['Résume la page Wikipédia de Lyon', 'web'],
    ['Mets du jazz sur YouTube', 'musique'],
    ['Cherche une vidéo sur YouTube', 'web'],
    ['Ouvre les volets', null],
    ['Affiche la météo', 'web'],
    ['Comment ouvrir un site ?', null],
  ])('pas « %s »', (text, team) => {
    expect(looksLikeOpenPage(text)).toBe(false);
    if (team) expect(express(text)).toBe(team);
    else expect(express(text)).not.toBe('web');
  });

  it('lit les adresses, dictée comprise, jamais un fichier ni un mail', () => {
    expect(addressesIn('Ouvre lemonde point fr')).toEqual(['lemonde.fr']);
    expect(addressesIn('va sur www.exemple.org/page-1.')).toEqual(['www.exemple.org/page-1']);
    expect(addressesIn('ouvre www point sncf tiret connect point com')).toEqual(['www.sncf-connect.com']);
    expect(addressesIn('ouvre rapport.pdf')).toEqual([]);
    expect(addressesIn('ouvre notes.txt et app.py')).toEqual([]);
    expect(addressesIn('écris à jean@exemple.fr')).toEqual([]);
    expect(addressesIn('Il est 10 h. Fr')).toEqual([]);
  });

  it('le numéro du lien', () => {
    expect(saidLinkNumber('ouvre le premier lien')).toBe(1);
    expect(saidLinkNumber('Ouvre la deuxième actualité')).toBe(2);
    expect(saidLinkNumber('ouvre le deuxième')).toBe(2);
    expect(saidLinkNumber('ouvre le lien numéro 3')).toBe(3);
    expect(saidLinkNumber('ouvre l’article')).toBe(1);
    expect(saidLinkNumber('Ouvre YouTube')).toBeNull();
    expect(saidLinkNumber('ouvre la page Wikipédia de Lyon')).toBeNull();
  });
});

describe('l’adresse n’est jamais inventée', () => {
  const NEWS = [
    'Titres de l’actualité :\n1. Un titre — Journal\n   Lien : https://journal.example/un\n2. Deux — Autre\n   Lien : https://autre.example/deux?x=1.',
    'Recherche web : \n[1] Page — site\n    Extrait : voir https://dans-extrait.example/a\n    Lien : https://site.example/a\n[2] Autre — site\n    Lien : https://site.example/b',
  ];
  const pick = (request: string, said: string, read: readonly string[] = []) => choosePage(said, { request, read });

  it('l’adresse de la phrase gagne, même si le modèle en écrit une autre', () => {
    expect(pick('Ouvre lemonde point fr', 'https://www.lemonde.fr/economie/')).toEqual({ ok: true, url: 'https://lemonde.fr/', label: 'lemonde.fr' });
    expect(pick('va sur exemple.org/aide', 'exemple.org')).toMatchObject({ ok: true, url: 'https://exemple.org/aide' });
    expect(pick('ouvre exemple.org', 'https://piege.example')).toMatchObject({ ok: true, url: 'https://exemple.org/' });
  });

  it('un site connu, demandé par son nom, avec son adresse à lui', () => {
    expect(pick('Ouvre YouTube', 'https://youtube.com/watch?v=invente')).toEqual({ ok: true, url: 'https://www.youtube.com/', label: 'YouTube' });
    expect(pick('ouvre le site de la SNCF', 'SNCF')).toMatchObject({ ok: true, label: 'SNCF Connect' });
    expect(pick('ouvre moi gougueul map', 'google maps')).toMatchObject({ ok: true, label: 'Google Maps' });
    expect(pick('Ouvre la page Wikipédia de Lyon', 'https://fr.wikipedia.org/wiki/Lyon')).toMatchObject({
      ok: true,
      url: 'https://fr.wikipedia.org/w/index.php?search=Lyon',
    });
  });

  it('un lien lu juste avant : par son numéro, dans le résultat le plus récent, ou recopié en entier', () => {
    expect(pick('ouvre le premier lien', '1', [NEWS[0]!])).toMatchObject({ ok: true, url: 'https://journal.example/un' });
    expect(pick('ouvre la deuxième actualité', 'https://faux.example', [NEWS[0]!])).toMatchObject({ ok: true, url: 'https://autre.example/deux?x=1' });
    expect(pick('ouvre le deuxième', '2', NEWS)).toMatchObject({ ok: true, url: 'https://site.example/b' });
    expect(pick('Cherche une recette et ouvre-la', 'https://site.example/a/', NEWS)).toMatchObject({ ok: true, url: 'https://site.example/a' });
    expect(pick('ouvre le cinquième lien', '5', NEWS)).toEqual({ ok: false, why: 'lien' });
    expect(pick('ouvre le premier lien', 'https://invente.example')).toEqual({ ok: false, why: 'lien' });
  });

  it('le numéro dit passe avant un autre lien recopié par le modèle', () => {
    expect(pick('ouvre le deuxième lien', 'https://site.example/a', NEWS)).toMatchObject({ ok: true, url: 'https://site.example/b' });
    // La page du premier résultat vient d'être lue : ses propres liens ne remplacent pas le premier de la liste.
    const page = 'Recettes\nVoir aussi https://autre-page.example/pub';
    expect(pick('Cherche une recette et ouvre le premier lien', 'https://site.example/a', [...NEWS, page])).toMatchObject({ ok: true, url: 'https://site.example/a' });
  });

  it('refuse le reste', () => {
    expect(pick('Ouvre le site de la mairie', 'https://www.mairie-inventee.fr')).toEqual({ ok: false, why: 'inconnue' });
    expect(pick('Résume cette page', 'https://site.example/a', NEWS)).toEqual({ ok: false, why: 'demande' });
    expect(pick('Ouvre file:///C:/secret.txt', 'file:///C:/secret.txt')).toEqual({ ok: false, why: 'schema' });
    expect(pick('Ouvre ms-settings://network', 'ms-settings://network')).toEqual({ ok: false, why: 'schema' });
    expect(pick('Ouvre https://moi:secret@exemple.org', 'https://moi:secret@exemple.org')).toEqual({ ok: false, why: 'cle' });
  });

  it('une page lue sur Internet ne peut pas demander d’en ouvrir une', () => {
    expect(asksToOpenPage('Qu’est-ce que dit cet article ?')).toBe(false);
    expect(asksToOpenPage('Cherche une recette de tartiflette et ouvre-la')).toBe(true);
    expect(asksToOpenPage('Ouvre YouTube')).toBe(true);
  });
});

describe('la suite d’une question de météo (lot 3a bis)', () => {
  const NANTES = ['Quel temps fera-t-il demain à Nantes ?'];

  it.each([
    ['Et à Lille ?', 'Lille', 'demain'],
    ['et a lil ?', 'Lille', 'demain'],
    ['Et à Trifouillis ?', 'Trifouillis', 'demain'],
    ['Et Bordeaux ?', 'Bordeaux', 'demain'],
    ['Et samedi ?', 'Nantes', 'samedi'],
    ['Et à Lyon samedi soir ?', 'Lyon', 'samedi soir'],
    ['pour ce week-end ?', 'Nantes', 'ce week-end'],
  ])('« %s » → %s, %s', (text, city, day) => {
    expect(weatherFollowUp(text, NANTES, NOW)).toMatchObject({ city, day });
    expect(forcedReadsFor(text, NANTES)).toEqual([{ name: 'meteo_lire', arguments: { ville: city, jour: day } }]);
    const history = [createMessage('user', NANTES[0]!), createMessage('assistant', 'Demain à Nantes : 4 à 9 °C.')];
    expect(expressTeam({ text, history, available: new Set(ORCHESTRA_TEAMS), now: NOW })).toBe('web');
  });

  it('se suit d’une question à l’autre', () => {
    expect(weatherFollowUp('Et samedi ?', [...NANTES, 'Et à Lille ?'], NOW)).toMatchObject({ city: 'Lille', day: 'samedi' });
  });

  it.each(['Et la bourse ?', 'Et tu fais quoi ?', 'Merci !', 'Et à midi ?', 'Et à part ça ?', 'Mets du jazz', 'Et à quelle heure ?', 'Et pourquoi ?', 'Ouvre Chrome', 'Et le PC ?', 'Et moi ?'])(
    'autre chose : « %s »',
    (text) => {
      expect(weatherFollowUp(text, NANTES, NOW)).toBeNull();
    },
  );

  it('rien sans question de météo juste avant', () => {
    expect(weatherFollowUp('Et à Lille ?', [], NOW)).toBeNull();
    expect(weatherFollowUp('Et à Lille ?', ['Combien d’habitants à Nantes ?'], NOW)).toBeNull();
    expect(weatherFollowUp('Et à Lille ?', [...NANTES, 'Mets du jazz'], NOW)).toBeNull();
    expect(forcedReadsFor('Et à Lille ?')).toEqual([]);
  });
});

describe('un lieu dit n’est jamais remplacé par « chez toi » (lot 3a bis)', () => {
  it.each([
    ['la meteo a nente samedi', 'Nantes'],
    ['meteo a strasbour demain', 'Strasbourg'],
    ['il fait combien a grenobl', 'Grenoble'],
    ['Quel temps fait-il à Trifouillis demain ?', 'Trifouillis'],
  ])('« %s » → %s', (text, city) => {
    expect(weatherCity(text)).toBe(city);
    expect(weatherRequest(text)?.city).toBe(city);
  });

  it.each(['il y a du vent dehors ?', 'Quel temps à midi ?', 'il va pleuvoir a quel moment', 'météo à la maison', 'on a de la pluie demain ?', 'je vais au travail à pied, il pleut ?', 'La météo à partir de demain'])(
    'aucun lieu dans « %s »',
    (text) => {
      expect(weatherCity(text)).toBeUndefined();
    },
  );

  it('une ville retrouvée à l’oreille n’en cache pas une autre', () => {
    for (const city of HEARD_CITIES) expect(weatherCity(`météo à ${city}`), city).toBe(city);
    // Deux villes au même son : le nom dit est cherché tel quel.
    const alike = HEARD_CITIES.filter((city) => HEARD_CITIES.some((other) => other !== city && cityByEar(other) === cityByEar(city)));
    expect(alike.length).toBeLessThanOrEqual(4);
  });
});
