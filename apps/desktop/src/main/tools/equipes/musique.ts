/**
 * Musique : chercher sans lancer, file d'attente, titre aimé, playlist (25 décembre 2026, outils
 * manquants, lot 3b). Réservés à l'équipe Musique ; lancer, pause, volume… restent dans `spotify.ts`.
 *
 * - « Ce morceau » est celui qui passe (`whichSong`), même si le modèle a écrit autre chose.
 * - Aimer un titre et ranger dans une playlist demandent une autorisation Spotify de plus : tant
 *   qu'elle manque, l'outil le dit en une phrase, et tout le reste marche comme avant.
 * - Chaque écriture est relue chez Spotify.
 */
import { z } from 'zod';
import {
  MUSIC_LIKE_TOOL,
  MUSIC_PLAYLIST_TOOL,
  MUSIC_QUEUE_TOOL,
  MUSIC_SEARCH_TOOL,
  defineTool,
  foundSongLine,
  pickPlaylists,
  playlistSaid,
  toolFailure,
  toolSuccess,
  toolUnverified,
  whichSong,
  type MediaTrack,
  type PlaybackState,
  type RegisteredTool,
  type ToolContext,
  type ToolResult,
} from '@jarvis/core';
import { describeSpotifyFailure, isNoActiveDevice, spotifyFailure } from '../spotify.js';

export interface SpotifyPlaylist {
  id: string;
  name: string;
  total: number;
}

/** Ce que Spotify sait faire de plus que lire et mettre en pause (`SpotifyProvider`). */
export interface MusicLibrary {
  searchTracks(query: string, max: number): Promise<MediaTrack[]>;
  getPlaybackState(): Promise<PlaybackState | null>;
  /** `false` : Spotify a dit oui, mais le morceau ne se voit pas dans la file. */
  queueTrack(uri: string): Promise<boolean>;
  isLiked(uri: string): Promise<boolean>;
  likeTrack(uri: string): Promise<void>;
  /** Les playlists de l'utilisateur, et celles où il peut ajouter. */
  editablePlaylists(): Promise<SpotifyPlaylist[]>;
  addToPlaylist(playlist: SpotifyPlaylist, uri: string): Promise<'ajoute' | 'deja' | 'pas-vu'>;
}

export interface TeamMusicPort {
  /** Lève une erreur française si Spotify n'est pas réglé. */
  library(): MusicLibrary;
  /** Le réglage « Musique » est rempli. */
  configured(): boolean;
}

function refused(sentence: string, technical: string): ToolResult {
  return toolFailure('definitive', sentence, technical);
}

const named = (track: MediaTrack): string => `« ${track.title} »${track.artists.length ? ` de ${track.artists.join(', ')}` : ''}`;

/** Un raté de Spotify, dit à l'utilisateur. `what` : ce qui n'a pas été fait. */
function failed(error: unknown, what: string): ToolResult {
  if (isNoActiveDevice(error)) {
    return refused('Échec : Spotify ne joue rien en ce moment, et la file d’attente suit une lecture en cours. Lance d’abord un morceau.', 'aucune lecture');
  }
  const message = error instanceof Error ? error.message : String(error);
  const said = describeSpotifyFailure(error);
  const known = !said.startsWith('Impossible de lancer');
  return spotifyFailure(error, `Échec : ${what}. ${known ? said : /\b(?:429|50[0-4])\b/.test(message) ? 'Spotify ne répond pas bien en ce moment, réessaie dans une minute.' : 'Spotify a refusé la demande.'}`);
}

const TITLE = z.string().max(200).optional().describe('Titre et artiste. Vide pour « ce morceau » : celui qui passe.');

export function createTeamMusicTools(port: TeamMusicPort): RegisteredTool[] {
  const common = {
    risk: 'safe' as const,
    isAvailable: () => port.configured(),
    unavailableMessage: 'Spotify n’est pas réglé : colle l’identifiant client dans Réglages, Services, Spotify.',
  };

  /** Le morceau visé, ou ce qu'il faut répondre à la place. */
  const find = async (library: MusicLibrary, context: ToolContext, titre: string | undefined): Promise<MediaTrack | ToolResult> => {
    const which = whichSong(context.turn?.request ?? '', titre, context.turn?.read);
    if (which.kind === 'playing') {
      const track = (await library.getPlaybackState())?.track;
      return track?.uri ? track : refused('Échec : Spotify ne joue rien en ce moment, je ne sais pas de quel morceau tu parles. Dis-moi le titre.', 'rien ne joue');
    }
    const [track] = await library.searchTracks(which.query, 1);
    return track ?? refused(`Échec : Spotify n’a rien trouvé pour « ${which.query} ». Je n’ai rien ajouté.`, 'aucun morceau');
  };

  return [
    defineTool({
      ...common,
      name: MUSIC_SEARCH_TOOL,
      description: 'Cherche des morceaux sur Spotify et donne la liste, sans rien lancer.',
      schema: z.object({
        recherche: z.string().min(1).max(200).describe('Titre, artiste ou genre.'),
        nombre: z.number().int().min(1).max(10).default(5),
      }),
      execute: async ({ recherche, nombre }) => {
        try {
          const tracks = await port.library().searchTracks(recherche, nombre);
          if (!tracks.length) return refused(`Échec : Spotify n’a rien trouvé pour « ${recherche} ».`, 'aucun morceau');
          const lines = tracks.map((track, index) => foundSongLine(index + 1, { title: track.title, artists: track.artists.join(', '), ...(track.album ? { album: track.album } : {}) }));
          return toolSuccess([`Trouvé sur Spotify pour « ${recherche} », rien n’est lancé :`, ...lines].join('\n'), { uris: tracks.map((track) => track.uri) });
        } catch (error) {
          return failed(error, 'la recherche n’a pas marché');
        }
      },
    }),

    defineTool({
      ...common,
      name: MUSIC_QUEUE_TOOL,
      description: 'Ajoute un morceau à la file d’attente de Spotify : il passera après celui en cours, sans le couper.',
      schema: z.object({ titre: TITLE }),
      summarize: ({ titre }) => `Ajouter ${titre ? `« ${titre} »` : 'ce morceau'} à la file d’attente.`,
      execute: async ({ titre }, context) => {
        try {
          const library = port.library();
          const track = await find(library, context, titre);
          if (!('uri' in track)) return track;
          return (await library.queueTrack(track.uri))
            ? toolSuccess(`${named(track)} est dans la file d’attente, il passera après.`, { uri: track.uri })
            : toolUnverified(`J’ai demandé à Spotify d’ajouter ${named(track)} à la file d’attente`, { uri: track.uri });
        } catch (error) {
          return failed(error, 'rien n’a été ajouté à la file d’attente');
        }
      },
    }),

    defineTool({
      ...common,
      name: MUSIC_LIKE_TOOL,
      description: 'Ajoute un morceau aux titres aimés de Spotify (le cœur, les favoris).',
      schema: z.object({ titre: TITLE }),
      summarize: ({ titre }) => `Ajouter ${titre ? `« ${titre} »` : 'ce morceau'} aux titres aimés.`,
      execute: async ({ titre }, context) => {
        try {
          const library = port.library();
          const track = await find(library, context, titre);
          if (!('uri' in track)) return track;
          if (await library.isLiked(track.uri)) return toolSuccess(`${named(track)} était déjà dans tes titres aimés.`, { uri: track.uri });
          await library.likeTrack(track.uri);
          return (await library.isLiked(track.uri).catch(() => false))
            ? toolSuccess(`${named(track)} est dans tes titres aimés.`, { uri: track.uri })
            : toolUnverified(`J’ai demandé à Spotify d’ajouter ${named(track)} à tes titres aimés`, { uri: track.uri });
        } catch (error) {
          return failed(error, 'le titre n’a pas été ajouté à tes titres aimés');
        }
      },
    }),

    defineTool({
      ...common,
      name: MUSIC_PLAYLIST_TOOL,
      description: 'Ajoute un morceau à une playlist de l’utilisateur. Ne lance rien.',
      schema: z.object({
        playlist: z.string().max(100).optional().describe('Le nom de la playlist, tel que dit.'),
        titre: TITLE,
      }),
      summarize: ({ titre, playlist }) => `Ajouter ${titre ? `« ${titre} »` : 'ce morceau'} à la playlist${playlist ? ` « ${playlist} »` : ''}.`,
      execute: async ({ playlist, titre }, context) => {
        try {
          const library = port.library();
          const all = await library.editablePlaylists();
          if (!all.length) return refused('Échec : tu n’as aucune playlist à toi sur Spotify. Crée-en une dans Spotify d’abord.', 'aucune playlist');
          const said = playlistSaid(context.turn?.request ?? '') || (playlist?.trim() ?? '');
          let found = pickPlaylists(all, said);
          if (!found.length && playlist?.trim()) found = pickPlaylists(all, playlist);
          if (found.length !== 1) {
            const choices = (found.length ? found : all).slice(0, 3).map((item) => item.name);
            const why = !said ? '' : found.length ? `Plusieurs playlists s’appellent presque « ${said} ». ` : `Tu n’as pas de playlist « ${said} ». `;
            return { ...refused(`Échec : je n’ai rien ajouté. ${why}Il faut choisir la playlist.`, 'playlist à préciser'), ask: { question: `${why}Dans quelle playlist ?`, choices } };
          }
          const target = found[0]!;
          const track = await find(library, context, titre);
          if (!('uri' in track)) return track;
          const done = await library.addToPlaylist(target, track.uri);
          if (done === 'deja') return toolSuccess(`${named(track)} était déjà dans ta playlist « ${target.name} ». Je ne l’ai pas mis en double.`, { uri: track.uri });
          return done === 'ajoute'
            ? toolSuccess(`${named(track)} est dans ta playlist « ${target.name} ».`, { uri: track.uri })
            : toolUnverified(`J’ai demandé à Spotify d’ajouter ${named(track)} à ta playlist « ${target.name} »`, { uri: track.uri });
        } catch (error) {
          return failed(error, 'rien n’a été ajouté à la playlist');
        }
      },
    }),
  ];
}
