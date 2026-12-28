import { describe, expect, it } from 'vitest';
import {
  extractSpotifyPlayQuery,
  isMusicIntent,
  isSpotifyNextPhrase,
  isSpotifyPausePhrase,
  isSpotifyPreviousPhrase,
  isSpotifyResumePhrase,
  mentionsMusic,
  musicDoubtQuery,
  searchQueryVariants,
} from './playIntent.js';

describe('extractSpotifyPlayQuery', () => {
  it('extrait « écouter On Verra de Nekfeu » (orthographe exacte du repro)', () => {
    expect(extractSpotifyPlayQuery('écouter On Verra de Nekfeu')).toBe('On Verra de Nekfeu');
    expect(extractSpotifyPlayQuery('écouter On verra de Necfeu')).toBe('On verra de Necfeu');
  });

  it('extrait « je veux écouter un versat de Necfeu »', () => {
    expect(extractSpotifyPlayQuery('je veux écouter un versat de Necfeu')).toBe(
      'un versat de Necfeu',
    );
  });

  // 22 décembre 2026, décision de l'utilisateur : un titre dit seul, sans verbe de musique, ne
  // lance plus rien tout seul. C'est un doute : Jarvis demande, et joue ce titre si on dit oui.
  it('un titre nu « On Verra de Nekfeu » est un doute, plus une lecture directe', () => {
    expect(extractSpotifyPlayQuery('On Verra de Nekfeu')).toBeNull();
    expect(isMusicIntent('On Verra de Nekfeu')).toBe(false);
    expect(musicDoubtQuery('On Verra de Nekfeu')).toBe('On Verra de Nekfeu');
  });

  it('extrait « lance Get Lucky de Daft Punk » sans exiger « sur Spotify »', () => {
    expect(extractSpotifyPlayQuery('lance Get Lucky de Daft Punk')).toBe('Get Lucky de Daft Punk');
  });

  it('extrait « mets du Jul »', () => {
    expect(extractSpotifyPlayQuery('mets du Jul')).toBe('Jul');
  });

  it('extrait « mets Daft Punk » et « mets autre chose » sans appareil', () => {
    expect(extractSpotifyPlayQuery('mets Daft Punk')).toBe('Daft Punk');
    expect(extractSpotifyPlayQuery('mets autre chose')).toBe('autre chose');
  });

  it('laisse « Lance Spotify » à open_application', () => {
    expect(extractSpotifyPlayQuery('Lance Spotify')).toBeNull();
    expect(extractSpotifyPlayQuery('ouvre Spotify')).toBeNull();
  });

  it('ne prend pas « mets la musique » (reprise, pas une recherche)', () => {
    expect(extractSpotifyPlayQuery('mets la musique')).toBeNull();
  });

  it('ne force pas Spotify sur un titre ambigu du type « la capitale de la France »', () => {
    expect(extractSpotifyPlayQuery('la capitale de la France')).toBeNull();
    expect(isMusicIntent('la capitale de la France')).toBe(false);
  });

  it('ne lance jamais Spotify sur une demande d’image (enceinte, 10 novembre : « Générement une image de Inata Tenauto » → spotify_play)', () => {
    for (const text of [
      'Générement une image de Inata Tenauto',
      'Génère une image de Hinata de Naruto',
      'Génère-moi une image de Hinata dans Naruto',
      'Fais-moi un sticker de Renard',
      'Une Photo de Paris',
      'Dessine Hinata de Naruto',
    ]) {
      expect(extractSpotifyPlayQuery(text), text).toBeNull();
      expect(isMusicIntent(text), text).toBe(false);
    }
    // Un vrai titre nu reste reconnu, comme un doute (22 décembre 2026) : Jarvis demande avant de jouer.
    expect(musicDoubtQuery('Get Lucky de Daft Punk')).toBe('Get Lucky de Daft Punk');
    expect(extractSpotifyPlayQuery('lance Get Lucky de Daft Punk')).toBe('Get Lucky de Daft Punk');
  });

  it('ne prend pas « lance Chrome » pour une lecture', () => {
    expect(extractSpotifyPlayQuery('lance Chrome')).toBeNull();
    expect(isMusicIntent('lance Chrome')).toBe(false);
  });

  it('« lance Steam », « ouvre Discord » : une application du PC, jamais un morceau (banc du 21 décembre)', () => {
    for (const text of ['lance Steam', 'Lance Steam.', 'Jarvis, ouvre Discord', 'ouvre discorde', 'lance OBS', 'démarre VLC', 'lance moi Blender']) {
      expect(extractSpotifyPlayQuery(text), text).toBeNull();
      expect(isMusicIntent(text), text).toBe(false);
    }
    // Un titre qui commence par un nom d'application reste un morceau.
    expect(isMusicIntent('mets Paint It Black des Rolling Stones')).toBe(true);
    expect(isMusicIntent('lance Steam sur Spotify')).toBe(true);
  });

  it('reconnaît pause / volume / suivant comme de la musique, pas une recherche', () => {
    expect(extractSpotifyPlayQuery('pause')).toBeNull();
    expect(isMusicIntent('pause')).toBe(true);
    for (const text of ['Stop la musique.', 'Jarvis, stop la musique', 'mets en pause', 'Pause', 'coupe Spotify', 'arrête la musique', 'éteins la musique', 'mets la musique en pause']) {
      expect(isSpotifyPausePhrase(text), text).toBe(true);
    }
    for (const text of ['stop', 'arrête', 'coupe le PC', 'stop la vidéo', 'arrête le processus', 'mets Daft Punk']) {
      expect(isSpotifyPausePhrase(text), text).toBe(false);
    }
    for (const text of ['reprends', 'Reprends la musique.', 'remets la musique', 'relance Spotify']) {
      expect(isSpotifyResumePhrase(text), text).toBe(true);
    }
    for (const text of ['relance', 'remets le fichier', 'reprends le dossier']) {
      expect(isSpotifyResumePhrase(text), text).toBe(false);
    }
    expect(isMusicIntent('Stop la musique.')).toBe(true);
    expect(isMusicIntent('coupe la musique')).toBe(true);
    expect(isMusicIntent('éteins Spotify')).toBe(true);
    expect(isMusicIntent('stop')).toBe(false);
    expect(extractSpotifyPlayQuery('Mets le volume Spotify à 50 %')).toBeNull();
    expect(isMusicIntent('Mets le volume Spotify à 50 %')).toBe(true);
    expect(isMusicIntent('quelle heure est-il ?')).toBe(false);
  });

  it('« que joue Spotify » est de la musique, mais pas une recherche à lancer', () => {
    for (const prompt of [
      'Que joue Spotify en ce moment ?',
      "Qu'est-ce qui joue sur Spotify ?",
      "C'est quoi cette musique sur Spotify ?",
      "Écoute, c'est quoi ce son ?",
      "C'est qui qui chante ?",
    ]) {
      expect(isMusicIntent(prompt)).toBe(true);
      expect(extractSpotifyPlayQuery(prompt)).toBeNull();
    }
  });

  it('garde « joue du Nekfeu » et « lance lomepal sur spotify » pour spotify_play', () => {
    expect(extractSpotifyPlayQuery('joue du Nekfeu')).toBe('du Nekfeu');
    expect(extractSpotifyPlayQuery('lance lomepal sur spotify')).toBe('lomepal');
  });

  it('retire enceinte et PC, et garde un nom d’appareil dans la requête', () => {
    expect(extractSpotifyPlayQuery('mets Daft Punk sur l’enceinte')).toBe('Daft Punk');
    expect(extractSpotifyPlayQuery('mets Daft Punk sur le PC')).toBe('Daft Punk');
    expect(extractSpotifyPlayQuery('mets Daft Punk sur l’ordinateur')).toBe('Daft Punk');
    expect(extractSpotifyPlayQuery('lance Get Lucky sur la Devialet')).toBe(
      'Get Lucky sur la Devialet',
    );
    expect(extractSpotifyPlayQuery('mets Il pleut sur la ville')).toBe('Il pleut sur la ville');
  });

  it('garde un titre entier « Sur la route de Memphis »', () => {
    expect(musicDoubtQuery('Sur la route de Memphis')).toBe('Sur la route de Memphis');
    expect(extractSpotifyPlayQuery('mets Sur la route de Memphis sur l’enceinte')).toBe(
      'Sur la route de Memphis',
    );
  });

  it('ne confond pas transfert et lecture', () => {
    expect(extractSpotifyPlayQuery('passe la musique sur l’enceinte')).toBeNull();
    expect(isMusicIntent('passe la musique sur l’enceinte')).toBe(true);
  });

  it('une question générale sur la musique n’expose pas Spotify', () => {
    expect(isMusicIntent('Qui chante Bohemian Rhapsody ?')).toBe(false);
    expect(isMusicIntent('Quel est le dernier album de Nekfeu ?')).toBe(false);
  });
});

describe('searchQueryVariants', () => {
  it('garde la requête d’origine en premier', () => {
    expect(searchQueryVariants('On Verra de Nekfeu')[0]).toBe('On Verra de Nekfeu');
  });

  it('ajoute Necfeu → Nekfeu et versat → On Verra', () => {
    const variants = searchQueryVariants('un versat de Necfeu').map((value) => value.toLowerCase());
    expect(variants.some((value) => value.includes('nekfeu'))).toBe(true);
    expect(variants.some((value) => value.includes('on verra'))).toBe(true);
  });
});

describe('suivant et précédent sans modèle (20 novembre 2026)', () => {
  it('reconnaît les façons courantes de le dire', () => {
    for (const phrase of [
      'Morceau suivant',
      'Jarvis, morceau suivant',
      'Chanson suivante !',
      'Passe au morceau suivant',
      'Mets la chanson suivante s’il te plaît',
      'Change de morceau',
      'Titre suivant sur Spotify',
    ]) {
      expect(isSpotifyNextPhrase(phrase), phrase).toBe(true);
      expect(isMusicIntent(phrase), phrase).toBe(true);
    }
    for (const phrase of [
      'Morceau précédent',
      'Jarvis, chanson précédente',
      'Reviens au morceau précédent',
      'Remets le morceau d’avant',
      'Piste précédente',
    ]) {
      expect(isSpotifyPreviousPhrase(phrase), phrase).toBe(true);
      expect(isMusicIntent(phrase), phrase).toBe(true);
    }
  });

  it('ne prend pas ce qui n’est pas un geste sur la musique', () => {
    for (const phrase of [
      'Suivant',
      'Passe à l’étape suivante',
      'Quel est le morceau suivant de la playlist ?',
      'Fenêtre suivante',
      'Reviens en arrière',
      'Passe au suivant',
      'Reviens en arrière dans le dossier',
      'Mets le morceau de Nekfeu',
      'Le fichier suivant',
    ]) {
      expect(isSpotifyNextPhrase(phrase), phrase).toBe(false);
      expect(isSpotifyPreviousPhrase(phrase), phrase).toBe(false);
    }
  });
});

/**
 * 22 décembre 2026, sur le téléphone : « Réfléchis bien compare-moi deux alimentations de B ouates »
 * a lancé Spotify (la phrase entière comme titre). Cause : une majuscule en tête et « de Majuscule »
 * à la fin passaient pour « titre de artiste ».
 */
describe('une phrase mal transcrite ne lance jamais la musique (22 décembre 2026)', () => {
  const PAS_DE_MUSIQUE = [
    'Réfléchis bien compare-moi deux alimentations de B ouates',
    'Réfléchis bien, compare-moi deux alimentations de 1000 watts',
    'Compare-moi deux alimentations de 1000 W',
    'Compare-moi deux alimentations de B ouates',
    'Parle-moi de Napoléon',
    'Raconte-moi l’histoire de France',
    'Explique-moi la théorie de Darwin',
    'Résume le dernier livre de Victor Hugo',
    'Cherche la recette de Cyril Lignac',
    'Donne-moi le prix de la RTX 5090 de Nvidia',
    'Trouve-moi un bon restaurant près de Lyon',
    'Je voudrais que tu compares les deux offres de Free',
    'Peux-tu vérifier les horaires de la mairie de Massy',
    'Alors voilà ce que je pense de tout ça et de ce que tu viens de dire sur le projet de Paul',
  ];

  it('ni lecture, ni doute, ni équipe Musique', () => {
    for (const text of PAS_DE_MUSIQUE) {
      expect(extractSpotifyPlayQuery(text), text).toBeNull();
      expect(musicDoubtQuery(text), text).toBeNull();
      expect(isMusicIntent(text), text).toBe(false);
    }
  });

  it('les demandes clairement musicales partent toujours tout de suite', () => {
    const CLAIRES: Array<[string, string]> = [
      ['Mets de la musique', 'musique'],
      ['mets Daft Punk', 'Daft Punk'],
      ['mets du Jul', 'Jul'],
      ['écouter On Verra de Nekfeu', 'On Verra de Nekfeu'],
      ['joue Get Lucky de Daft Punk', 'Get Lucky de Daft Punk'],
      ['lance Get Lucky de Daft Punk', 'Get Lucky de Daft Punk'],
      ['Mets Daft Punk sur Spotify', 'Daft Punk'],
      ['je veux écouter un versat de Necfeu', 'un versat de Necfeu'],
      ['mets Il pleut sur la ville', 'Il pleut sur la ville'],
    ];
    for (const [text, query] of CLAIRES) {
      expect(extractSpotifyPlayQuery(text), text).toBe(query);
      expect(musicDoubtQuery(text), text).toBeNull();
      expect(isMusicIntent(text), text).toBe(true);
    }
    for (const text of ['pause', 'stop la musique', 'morceau suivant', 'monte le volume', 'reprends la musique']) {
      expect(isMusicIntent(text), text).toBe(true);
    }
  });

  it('un verbe de musique suivi d’une vraie phrase est un doute, pas une lecture', () => {
    for (const text of [
      'Écoute je voudrais que tu me compares deux alimentations',
      'Lance une recherche et compare-moi les deux alimentations de 1000 watts',
      'Mets-toi au travail et explique-moi comment marche une alimentation',
      'Joue pas avec ça et dis-moi plutôt lequel des deux tu prendrais',
    ]) {
      expect(extractSpotifyPlayQuery(text), text).toBeNull();
      expect(isMusicIntent(text), text).toBe(false);
    }
    expect(musicDoubtQuery('Écoute je voudrais que tu me compares deux alimentations')).toBe(
      'je voudrais que tu me compares deux alimentations',
    );
  });

  it('mentionsMusic : un mot de musique, de son ou de lecture', () => {
    for (const text of ['Baisse un peu le son', 'un peu de jazz', 'Monte le volume', 'la chanson d’avant', 'mets autre chose']) {
      expect(mentionsMusic(text), text).toBe(true);
    }
    for (const text of [
      'Réfléchis bien compare-moi deux alimentations de B ouates',
      'B ouates de alimentations',
      'Quel jour on est',
      'Le chantier avance bien',
    ]) {
      expect(mentionsMusic(text), text).toBe(false);
    }
  });
});

describe('parlé de tous les jours (tâche 04g)', () => {
  it.each([
    ['euh mets un peu de jazz s\'te plaît', 'jazz'],
    ['Euh, mets du jazz stp', 'jazz'],
    ['bon alors joue Daft Punk s’il te plaît', 'Daft Punk'],
    ['mets-moi un petit peu de blues', 'blues'],
    ['Jarvis, mets un peu de rock', 'rock'],
    ['mets Un peu plus près des étoiles', 'Un peu plus près des étoiles'],
  ])('« %s » lance « %s »', (phrase, query) => expect(extractSpotifyPlayQuery(phrase)).toBe(query));
  it.each(['propose-moi du jazz', 'trouve-moi un peu de jazz', 'euh ouvre Steam s’il te plaît', 'euh mets un minuteur de dix minutes stp', 'euh mets la lumière à cinquante s’te plaît', 'euh mets le son à 30 stp', 'euh mets du lait sur la liste de courses stp', 'bon mets une alarme à 7h stp', 'bon alors on mange quoi', 'bah écoute non laisse tomber', 'bon écoute je sais pas', 'bon écoute éteins la lumière', 'euh mets du chauffage s’te plaît', 'euh mets un peu de vert stp', 'euh lance du café stp', 'euh joue au loto stp', 'bon joue pas avec moi stp', 'alors joue le jeu stp'])('ne lance rien : « %s »', (phrase) =>
    expect(extractSpotifyPlayQuery(phrase)).toBeNull());
});
