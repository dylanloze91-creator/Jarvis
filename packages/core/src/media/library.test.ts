import { describe, expect, it } from 'vitest';
import { expressTeam } from '../agent/orchestra.js';
import type { OrchestraTeam } from '../agent/orchestraTeams.js';
import { readPenseBete } from '../pensebete/lecture.js';
import type { ChatMessage } from '../types.js';
import { foundSongLine, foundSongs, musicLibraryRequest, pickPlaylists, playlistSaid, songPickedFromSearch, whichSong } from './library.js';
import { extractSpotifyPlayQuery, musicDoubtQuery } from './playIntent.js';

/** Outils manquants, lot 3b (25 décembre 2026) : phrases inventées, dans le style dicté. */
const FILE = [
  'Ajoute ce morceau à la file',
  "Ajoute cette chanson à la file d'attente",
  'ajoute sa a la file dattente',
  "Ajoute Papaoutai à la liste d'attente",
  'Mets Papaoutai après celle-ci',
  'Mets Djadja juste après ce morceau',
  "Tu peux ajouter On verra de Nekfeu à la file d'attente ?",
  "rajoute alors on danse a la fille d'atente",
  "Mets-la dans la file d'attente",
];
const PLAYLIST = [
  'mets ce titre dans ma playlist Running',
  'Ajoute Bohemian Rhapsody à ma playlist Route',
  'met se morceau dans ma pleyliste route',
  'ajoute ça à ma playlist chill',
  'Ajoute la première à ma playlist rover',
  'mets celle-là dans ma play list du matin',
];
const AIMER = [
  'Like ce morceau',
  'Aime cette chanson',
  'ajoute ce titre à mes titres aimés',
  'mets cette chanson dans mes favoris',
  'laïque ce morceau',
  'like-la',
  'Mets un like à cette chanson',
  'Ajoute Papaoutai de Stromae à mes titres likés',
  "mets un j'aime sur ce titre",
];
const CHERCHER = [
  'Cherche des chansons de Nekfeu sans les lancer',
  'Cherche On verra sur Spotify',
  'Trouve-moi des morceaux de jazz',
  'Quelles chansons de Stromae tu trouves sur Spotify ?',
  'cherche sur spotify des sons pour courir',
  'chèrche des chansson de Stromae su spotifaille',
];
const AUTRE_CHOSE = [
  "J'aime cette chanson",
  "J'aime bien ce morceau",
  'Mets On verra de Nekfeu',
  'Mets ma playlist running',
  'Lance la playlist chill',
  'ajoute du lait à la liste',
  "ajoute cette pièce à la file d'attente",
  "lance l'impression suivante de la file",
  'cherche la chanson qui fait papaoutai',
  'cherche les paroles de Papaoutai',
  'ajoute cette page à mes favoris',
  'mets la photo dans mes favoris',
  'comment ajouter un morceau à une playlist ?',
  "C'est quoi le titre de ce morceau ?",
  'cherche une musique et lance-la',
  'mets la musique plus fort',
  'trouve le titre de ce livre',
  'ajoute une ligne à la file',
  'Mets le minuteur après celui-ci',
  "ajoute Paul à la liste d'attente du restaurant",
  'liste mes playlists',
  'Range ce fichier dans Musique',
];

const available = new Set<OrchestraTeam>(['conversation', 'pc', 'fichiers', 'web', 'musique', 'quotidien', 'images', 'google', 'memoire', 'concentration']);
const team = (text: string, history: ChatMessage[] = []) => expressTeam({ text, history, available, speakerVoice: true });

describe('chercher, file d’attente, titre aimé, playlist : ce que dit la phrase', () => {
  it.each([
    ['file', FILE],
    ['playlist', PLAYLIST],
    ['aimer', AIMER],
    ['chercher', CHERCHER],
  ] as const)('%s : lue, équipe Musique, et rien ne se lance', (want, phrases) => {
    for (const text of phrases) {
      expect(musicLibraryRequest(text), text).toBe(want);
      expect(team(text), text).toBe('musique');
      // « Mets ce titre dans ma playlist Route » jouait un morceau de ce nom.
      expect(extractSpotifyPlayQuery(text), text).toBeNull();
      expect(musicDoubtQuery(text), text).toBeNull();
      expect(readPenseBete(text, { now: new Date(2026, 11, 25, 10), lists: ['courses'] }).kind, text).toBe('none');
    }
  });

  it('une remarque, un lancement, une liste de courses, l’imprimante : pas cette règle', () => {
    for (const text of AUTRE_CHOSE) expect(musicLibraryRequest(text), text).toBeNull();
    expect(extractSpotifyPlayQuery('Mets On verra de Nekfeu')).toBe('On verra de Nekfeu');
    expect(extractSpotifyPlayQuery('Mets ma playlist running')).not.toBeNull();
  });
});

const LIST = ['Trouvé :', foundSongLine(1, { title: 'Alpha', artists: 'Bob' }), foundSongLine(2, { title: 'Beta (live)', artists: 'Carl, Dan', album: 'Y (2020)' })].join('\n');
const message = (role: ChatMessage['role'], content: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id: 'm', role, content, createdAt: 0, ...extra }) as ChatMessage;

describe('de quel morceau on parle', () => {
  it('« ce morceau » : celui qui passe, même si le modèle a écrit autre chose', () => {
    for (const text of ['Ajoute ce morceau à la file', 'ajoute sa a la file dattente', 'like-la', 'mets celle-là dans ma playlist du matin']) {
      expect(whichSong(text, 'Un titre inventé'), text).toEqual({ kind: 'playing' });
    }
  });

  it('un titre dit : lui ; le modèle peut le compléter, jamais le remplacer', () => {
    expect(whichSong('Mets Papaoutai après ce morceau', undefined)).toEqual({ kind: 'query', query: 'papaoutai' });
    expect(whichSong("Ajoute Papaoutai à la file d'attente", 'Papaoutai Stromae')).toEqual({ kind: 'query', query: 'Papaoutai Stromae' });
    expect(whichSong("Ajoute Papaoutai à la file d'attente", 'Djadja Aya Nakamura')).toEqual({ kind: 'query', query: 'papaoutai' });
    expect(whichSong('Ajoute la chanson Bohemian Rhapsody à ma playlist Route', undefined)).toEqual({ kind: 'query', query: 'bohemian rhapsody' });
  });

  it('« la deuxième » : dans la dernière recherche', () => {
    expect(foundSongs(LIST)).toEqual([
      { title: 'Alpha', artists: 'Bob' },
      { title: 'Beta (live)', artists: 'Carl, Dan' },
    ]);
    expect(whichSong('ajoute la deuxième à la file', undefined, [LIST])).toEqual({ kind: 'query', query: 'Beta (live) Carl' });
    const history = [message('user', 'cherche'), message('tool', LIST, { toolName: 'musique_chercher', toolStatus: 'ok' }), message('assistant', 'Voilà.')];
    for (const text of ['lance la deuxième', 'mets la 2', 'Joue la dernière']) {
      expect(songPickedFromSearch(text, history), text).toBe('Beta (live) Carl');
      expect(team(text, history), text).toBe('musique');
    }
    expect(songPickedFromSearch('Lance-la', history)).toBe('Alpha Bob');
    for (const text of ['mets la suivante', 'mets du jazz', 'lance la cinquième']) expect(songPickedFromSearch(text, history), text).toBeNull();
    expect(songPickedFromSearch('lance la deuxième', [message('user', 'cherche'), message('assistant', 'Voilà.')])).toBeNull();
  });

  it('la playlist : le nom dit, exact d’abord, puis à l’oreille ; plusieurs ou aucune, on demande', () => {
    expect(playlistSaid('mets ce titre dans ma playlist Running stp')).toBe('running');
    expect(playlistSaid('ajoute ce morceau à ma playlist')).toBe('');
    const all = ['Running 2026', 'Chill', 'Route', 'Route de nuit', 'Rap FR', 'Rap US'].map((name) => ({ name }));
    const names = (said: string) => pickPlaylists(all, said).map((playlist) => playlist.name);
    expect(names('running')).toEqual(['Running 2026']);
    expect(names('rouning')).toEqual(['Running 2026']);
    expect(names('chile')).toEqual(['Chill']);
    expect(names('la route')).toEqual(['Route']);
    expect(names('rap')).toEqual(['Rap FR', 'Rap US']);
    expect(names('métal')).toEqual([]);
    expect(names('')).toEqual([]);
  });
});
