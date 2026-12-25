import { beforeEach, describe, expect, it } from 'vitest';
import { teamOnlyTools, teamToolView, ToolManager, type MediaTrack, type ToolTurn } from '@jarvis/core';
import { SpotifyScopeError } from '../../media/SpotifyProvider.js';
import { createTeamMusicTools, type MusicLibrary, type SpotifyPlaylist } from './musique.js';

/** Outils manquants, lot 3b : fausse bibliothèque en mémoire, aucun appel à Spotify, rien ne joue. */
const track = (title: string, artist: string): MediaTrack => ({ provider: 'spotify', uri: `spotify:track:${title}`, title, artists: [artist] }) as MediaTrack;
const SONGS = [track('Papaoutai', 'Stromae'), track('Alors on danse', 'Stromae'), track('On verra', 'Nekfeu')];

let playing: MediaTrack | null;
let queue: string[];
let liked: Set<string>;
let playlists: (SpotifyPlaylist & { uris: string[] })[];
let deaf: boolean;
let error: Error | null;
let configured: boolean;

const library: MusicLibrary = {
  searchTracks: async (query, max) => {
    if (error) throw error;
    const words = query.toLowerCase().split(' ');
    return SONGS.filter((song) => words.every((word) => `${song.title} ${song.artists[0]}`.toLowerCase().includes(word))).slice(0, max);
  },
  getPlaybackState: async () => (playing ? ({ track: playing, isPlaying: true } as never) : null),
  queueTrack: async (uri) => {
    if (error) throw error;
    if (!playing) throw new Error('Spotify API 404 : NO_ACTIVE_DEVICE');
    if (!deaf) queue.push(uri);
    return !deaf;
  },
  isLiked: async (uri) => {
    if (error) throw error;
    return liked.has(uri);
  },
  likeTrack: async (uri) => void (deaf || liked.add(uri)),
  editablePlaylists: async () => {
    if (error) throw error;
    return playlists;
  },
  addToPlaylist: async (target, uri) => {
    const found = playlists.find((playlist) => playlist.id === target.id)!;
    if (found.uris.includes(uri)) return 'deja';
    if (deaf) return 'pas-vu';
    found.uris.push(uri);
    return 'ajoute';
  },
};

function use(name: string, args: Record<string, unknown>, request: string, turn: Partial<ToolTurn> = {}) {
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamMusicTools({ library: () => library, configured: () => configured })));
  return teamToolView(manager, 'musique', { request, turn: { place: 'fenetre', ...turn } }).execute(
    { id: 'a', name, arguments: args },
    { signal: new AbortController().signal, requestConfirmation: async () => false },
  );
}

beforeEach(() => {
  playing = SONGS[0]!;
  queue = [];
  liked = new Set();
  playlists = [
    { id: '1', name: 'Running', total: 0, uris: [] },
    { id: '2', name: 'Rap FR', total: 0, uris: [] },
    { id: '3', name: 'Rap US', total: 0, uris: [] },
  ];
  deaf = false;
  error = null;
  configured = true;
});

describe('outils de musique des équipes', () => {
  it('cherche sans rien lancer, et dit quand il n’y a rien', async () => {
    const found = await use('musique_chercher', { recherche: 'Stromae' }, 'cherche des chansons de Stromae');
    expect(found.content).toBe('Trouvé sur Spotify pour « Stromae », rien n’est lancé :\n1. « Papaoutai » de Stromae\n2. « Alors on danse » de Stromae');
    expect(queue).toEqual([]);
    expect((await use('musique_chercher', { recherche: 'zzz' }, 'cherche zzz')).content).toMatch(/^Échec : Spotify n’a rien trouvé/);
  });

  it('file d’attente : ce morceau, un titre, un numéro de la recherche', async () => {
    expect((await use('file_attente_ajouter', { titre: 'inventé' }, 'ajoute ce morceau à la file')).content).toMatch(/« Papaoutai » de Stromae est dans la file/);
    await use('file_attente_ajouter', { titre: 'On verra Nekfeu' }, "ajoute On verra à la file d'attente");
    await use('file_attente_ajouter', {}, 'ajoute la deuxième à la file', { read: ['Trouvé\n1. « On verra » de Nekfeu\n2. « Alors on danse » de Stromae'] });
    expect(queue).toEqual(['spotify:track:Papaoutai', 'spotify:track:On verra', 'spotify:track:Alors on danse']);
  });

  it('rien ne joue, pas relu, Spotify en panne : jamais « fait »', async () => {
    deaf = true;
    expect((await use('file_attente_ajouter', {}, 'ajoute ce morceau à la file')).content).toMatch(/pas pu vérifier/);
    playing = null;
    expect((await use('file_attente_ajouter', { titre: 'On verra' }, 'ajoute On verra à la file')).content).toMatch(/^Échec : Spotify ne joue rien.*Lance d’abord/);
    expect((await use('titre_aimer', {}, 'like ce morceau')).content).toMatch(/^Échec : Spotify ne joue rien/);
    error = new Error('Spotify API 502 : Bad Gateway');
    const down = await use('musique_chercher', { recherche: 'jazz' }, 'cherche du jazz sur spotify');
    expect(down).toMatchObject({ status: 'error', outcome: 'recoverable' });
    expect(down.content).toMatch(/^Échec : la recherche n’a pas marché\. Spotify ne répond pas bien/);
    expect(down.content).not.toMatch(/Bad Gateway/);
  });

  it('titre aimé : ajouté puis relu ; déjà aimé, c’est dit', async () => {
    expect((await use('titre_aimer', {}, 'like ce morceau')).content).toBe('« Papaoutai » de Stromae est dans tes titres aimés.');
    expect((await use('titre_aimer', {}, 'like ce morceau')).content).toMatch(/était déjà/);
    liked.clear();
    deaf = true;
    expect((await use('titre_aimer', {}, 'like ce morceau')).content).toMatch(/pas pu vérifier/);
  });

  it('playlist : la bonne, sans doublon ; dans le doute, il demande et n’ajoute rien', async () => {
    expect((await use('playlist_ajouter', { playlist: 'Rap FR' }, 'mets ce titre dans ma playlist rouning')).content).toBe('« Papaoutai » de Stromae est dans ta playlist « Running ».');
    expect((await use('playlist_ajouter', {}, 'mets ce titre dans ma playlist running')).content).toMatch(/déjà dans ta playlist.*pas mis en double/);
    const two = await use('playlist_ajouter', { playlist: 'rap' }, 'ajoute ce morceau à ma playlist rap');
    expect(two.ask).toEqual({ question: 'Plusieurs playlists s’appellent presque « rap ». Dans quelle playlist ?', choices: ['Rap FR', 'Rap US'] });
    const none = await use('playlist_ajouter', {}, 'ajoute ce morceau à ma playlist');
    expect(none.ask?.choices).toEqual(['Running', 'Rap FR', 'Rap US']);
    expect(playlists.map((playlist) => playlist.uris.length)).toEqual([1, 0, 0]);
    playlists = [];
    expect((await use('playlist_ajouter', { playlist: 'x' }, 'ajoute ce morceau à ma playlist x')).content).toMatch(/aucune playlist à toi/);
  });

  it('autorisation d’avant : il dit quoi cliquer, et la file d’attente marche quand même', async () => {
    error = new SpotifyScopeError();
    for (const [name, request] of [['titre_aimer', 'like ce morceau'], ['playlist_ajouter', 'mets ce titre dans ma playlist running']] as const) {
      const outcome = await use(name, {}, request);
      expect(outcome).toMatchObject({ status: 'error', outcome: 'missing_dependency' });
      expect(outcome.content).toMatch(/^Échec : .*Réglages, Services, Spotify, clique une fois sur « Se connecter »/);
    }
    error = null;
    expect((await use('file_attente_ajouter', {}, 'ajoute ce morceau à la file')).status).toBe('ok');
  });

  it('Spotify pas réglé : outils absents', async () => {
    configured = false;
    expect((await use('titre_aimer', {}, 'like ce morceau')).status).not.toBe('ok');
  });
});
