/**
 * Musique : chercher sans lancer, file d'attente, titres aimés, playlists (outils manquants, lot 3b,
 * 25 décembre 2026). Pur, par règles, sans modèle : ce que dit la phrase, et de quel morceau elle parle.
 *
 * « Ce morceau » est toujours celui qui passe, quoi que le modèle ait mis dans ses arguments.
 */
import { pickByName } from '../agent/nameMatch.js';
import { foldRequest, HOW_TO, order } from '../agent/teamIntents.js';
import { asOriginallySaid } from '../pensebete/phrase.js';
import type { ChatMessage } from '../types.js';

export const MUSIC_SEARCH_TOOL = 'musique_chercher';
export const MUSIC_QUEUE_TOOL = 'file_attente_ajouter';
export const MUSIC_LIKE_TOOL = 'titre_aimer';
export const MUSIC_PLAYLIST_TOOL = 'playlist_ajouter';
export const MUSIC_LIBRARY_TOOLS: readonly string[] = [MUSIC_SEARCH_TOOL, MUSIC_QUEUE_TOOL, MUSIC_LIKE_TOOL, MUSIC_PLAYLIST_TOOL];

const NOUN = '(?:musiques?|morceaux?|chans+ons?|titres?|sons?|pistes?|tracks?|zik|zic)(?![a-z])';
/** « ce morceau », et ce que la dictée écrit : « se morceau », « cet chanson ». */
const THIS = '(?:ce|se|cet|cette|cettes?|sette)';
const ADD_VERBS = 'r?ajoutes?|r?ajouter|r?ajoute[rz]|mets|met|mettre|mes|range|ranger|glisse|enregistre|enregistrer|sauvegarde|sauvegarder|garde|balance|colle';
const PLAY_VERBS = 'mets|met|mettre|passe|joue|lance|enchaine avec|enchaine';
/** « file d'attente », « file dattente », « fil d'attente », « liste d'attente ». */
const QUEUE_WORD = "(?:(?:file|fil|fille|liste|suite) d'? ?at+[ea]n?te?s?|file)(?![a-z])";
const PLAYLIST_WORD = 'pl(?:ay|ey|ai|ei|e|a)y? ?-?list(?:e|es|s)?(?![a-z])';
const LIKED = '(?:aimee?s?|likee?s?|laikee?s?|preferee?s?|favoris?|favorites?|coups? de coeur)(?![a-z])';

const QUEUE_PLACE = `(?:a|dans|en|sur) (?:la |ma |une )?${QUEUE_WORD}`;
const PLAYLIST_PLACE = `(?:a|dans|sur|en) (?:la |ma |une |cette |notre |mon |mes )?(?:nouvelle |petite )?${PLAYLIST_WORD}`;
const LIKED_PLACE = `(?:a|aux?|dans|en|parmi) (?:mes |les |ma |la |mon |les miens )?(?:${NOUN} )?${LIKED}|dans ma bibliotheque(?: spotify)?`;
/** « … après celle-ci » : la file d'attente, dite autrement. */
const AFTER_THIS = `(?:juste )?apres (?:${THIS} ${NOUN}|celle?s?-?(?: ?ci| ?la)?|celui-?(?: ?ci| ?la)?|celle qui passe)`;

const QUEUE = new RegExp(`${order(ADD_VERBS)}.{0,90}? ${QUEUE_PLACE}|${order(PLAY_VERBS)} .{2,60}? ${AFTER_THIS}(?![a-z])`, 'u');
const PLAYLIST = new RegExp(`${order(ADD_VERBS)}.{1,90}? ${PLAYLIST_PLACE}`, 'u');
const LIKE_VERBS = 'like|likes|liker|laike?s?|laique|aime|aimes|aimer';
const LIKE = new RegExp(
  `${order(LIKE_VERBS)}(?:-(?:la|le|ca)(?![a-z])| (?:moi )?(?:${THIS}|la|le|l') ?${NOUN}| ca(?![a-z])| cell?e-ci| celui-ci)|${order(ADD_VERBS)}.{0,6} (?:un|le|mon) (?:like|laike?|coeur|j'aime|pouce)(?: (?:a|sur|pour|en) |$)`,
  'u',
);
const LIKE_PLACED = new RegExp(`${order(ADD_VERBS)}.{1,90}? (?:${LIKED_PLACE})`, 'u');

/** « titre » et « son » seuls parlent souvent d'autre chose (« le titre de ce livre »). */
const SONGS = '(?:musiques?|morceaux?|chans+ons?|tracks?|zik|zic|(?:titres?|sons?) (?:de|du) (?:musique|rap|rock|jazz|pop))(?![a-z])';
const SPOTIFY = 's?pot+[iy]f(?:y|ie|i|aie|aille)?(?![a-z])';
const SEARCH = new RegExp(`${order('(?:re)?cherche[rsz]?|(?:re)?cherches|trouve[rsz]?|trouves')}(?:[- ](?:moi|nous))? .{0,80}?(?:${SONGS}|(?:su|sur|dans) ${SPOTIFY})`, 'u');
const WHICH_SONGS = new RegExp(`^(?:quel(?:le)?s?|c'est quoi les) .{0,20}?${NOUN}.{0,60} (?:sur|dans) ${SPOTIFY}`, 'u');
/** Une recherche sur Internet ou sur le disque, les paroles, ou « cherche… et lance ». */
const NOT_A_SEARCH =
  /\b(?:internet|google|web|youtube|en ligne|paroles?|accords?|partitions?|tablatures?|clips?|mp3|fichiers?|dossiers?|pc|ordinateur|disque|telecharge[rsz]?|telecharger|qui (?:fait|fais|dit|disent|parle|parlent)|mes playlists?|ma playlist|concerts?|places?|billets?|livres?|films?|series?|libres? de droits?)\b|\b(?:et|puis) (?:lance|mets|met|joue|passe|ecoute)/u;
/** Sans mot de musique, ces files-là sont d'autre chose (l'imprimante, un site à garder). */
const SOMETHING_ELSE = /\b(?:impressions?|imprimer?|imprimante|pieces?|stl|plateau|sites?|pages?|films?|photos?|images?|videos?|fichiers?|dossiers?|mails?|contacts?|courses|taches?|boites?|boitiers?|supports?|lignes?|minuteurs?|reveils?|rappels?|restaurants?|medecin|rendez-vous)\b/u;
const MUSICAL = new RegExp(`(?<![a-z])(?:${NOUN}|${SPOTIFY})`, 'u');

export type MusicLibraryAsk = 'chercher' | 'file' | 'aimer' | 'playlist';

/** Ce que la phrase demande à la bibliothèque musicale, ou `null` (lancer, pause… : `playIntent.ts`). */
export function musicLibraryRequest(text: string): MusicLibraryAsk | null {
  const said = foldRequest(text);
  if (!said || HOW_TO.test(said.replace(/^quel/u, ''))) return null;
  const musical = MUSICAL.test(said);
  if (PLAYLIST.test(said)) return 'playlist';
  if (musical || !SOMETHING_ELSE.test(said)) {
    if (QUEUE.test(said)) return 'file';
    if (LIKE.test(said)) return 'aimer';
  }
  if (musical && LIKE_PLACED.test(said)) return 'aimer';
  if (NOT_A_SEARCH.test(said)) return null;
  return SEARCH.test(said) || WHICH_SONGS.test(said) ? 'chercher' : null;
}

/* ------------------------------------------------------------------ */
/* Ce que la recherche a trouvé                                        */
/* ------------------------------------------------------------------ */

export interface FoundSong {
  title: string;
  artists: string;
}

/** Une ligne de `musique_chercher`, relue par `foundSongs`. */
export function foundSongLine(rank: number, song: FoundSong & { album?: string }): string {
  return `${rank}. « ${song.title} » de ${song.artists}${song.album ? ` (${song.album})` : ''}`;
}

export function foundSongs(content: string): FoundSong[] {
  return [...content.matchAll(/^\d+\. « (.+?) » de (.+?)(?: \(.*\))?$/gmu)].map((match) => ({ title: match[1]!, artists: match[2]! }));
}

const RANKS: Readonly<Record<string, number>> = {
  premier: 1, premiere: 1, '1er': 1, '1ere': 1, deuxieme: 2, second: 2, seconde: 2, troisieme: 3, quatrieme: 4, cinquieme: 5,
};
const RANK = /(?<![a-z\d])(?:la |le |l'|numero |n° ?)?(premiere?|deuxieme|seconde?|troisieme|quatrieme|cinquieme|1ere?|[1-9](?=e(?:me)?\b| ?$)|derniere?)(?![a-z]{2})/u;

function songAtRank(said: string, songs: readonly FoundSong[]): FoundSong | null {
  const rank = RANK.exec(said)?.[1];
  if (!rank || !songs.length) return null;
  if (rank.startsWith('dernier')) return songs.at(-1)!;
  return songs[(RANKS[rank] ?? Number(rank)) - 1] ?? null;
}

export const songQuery = (song: FoundSong): string => `${song.title} ${song.artists.split(',')[0]!.trim()}`;

const PLAY_RANK = new RegExp(`${order(`${PLAY_VERBS}|ecoute|ecouter`)}(?:[- ]moi)? (?:la |le |l'|numero |n° ?)?(?:premiere?|deuxieme|seconde?|troisieme|quatrieme|cinquieme|1ere?|[1-9](?:e|eme)?|derniere?)(?: ${NOUN})?(?: de la liste)? ?[.!]?$`, 'u');
const PLAY_IT = new RegExp(`${order(PLAY_VERBS)}[- ](?:la|le|ca)(?: ${NOUN})? ?[.!]?$`, 'u');

/**
 * « Lance la deuxième », juste après une recherche : la requête du morceau trouvé. Sans ça, Spotify
 * jouait un morceau nommé « la deuxième ».
 */
export function songPickedFromSearch(text: string, before: readonly ChatMessage[]): string | null {
  const said = foldRequest(text);
  const ranked = PLAY_RANK.test(said);
  if (!ranked && !PLAY_IT.test(said)) return null;
  for (let index = before.length - 1, users = 0; index >= 0 && users < 2; index -= 1) {
    const message = before[index]!;
    if (message.role === 'user') users += 1;
    if (message.role !== 'tool' || message.toolName !== MUSIC_SEARCH_TOOL || message.toolStatus !== 'ok') continue;
    const songs = foundSongs(message.content);
    const song = ranked ? songAtRank(said, songs) : songs[0];
    return song ? songQuery(song) : null;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Quel morceau, quelle playlist                                       */
/* ------------------------------------------------------------------ */

const PLAYING = new RegExp(
  `(?:^|[ ,])(?:${THIS} ${NOUN}|(?:la |le |l')?${NOUN} (?:qui (?:passe|joue|tourne)|en cours|actuel(?:le)?|du moment)|ce qui (?:passe|joue)|ca|sa|cela|cell?e-? ?(?:ci|la)|celui-? ?(?:ci|la))(?![a-z])|^[a-z ']*(?:${ADD_VERBS}|${LIKE_VERBS})-(?:la|le|ca)(?![a-z])`,
  'u',
);
const TITLE_BEFORE_PLACE = new RegExp(
  `${order(`${ADD_VERBS}|${PLAY_VERBS}|${LIKE_VERBS}`)}(?:[- ]moi)? (.+?)(?: (?:${QUEUE_PLACE}|${PLAYLIST_PLACE}|${LIKED_PLACE}|${AFTER_THIS}).*| ?[.!?]*)$`,
  'u',
);
const TITLE_FILLER = new RegExp(`^(?:(?:un |le )?(?:like|laike?|coeur|j'aime|pouce) (?:a|sur|pour|en) )?(?:(?:la |le |les |l'|une? )?${NOUN} ?(?:de |d')?)?`, 'u');

function words(text: string): string[] {
  return foldRequest(text).split(/[^a-z0-9]+/u).filter((word) => word.length >= 3);
}

export type WhichSong = { kind: 'playing' } | { kind: 'query'; query: string };

/**
 * De quel morceau parle la phrase ? « Ce morceau » : celui qui passe. « La deuxième » : dans la
 * dernière recherche. Sinon le titre dit ; celui du modèle sert s'il le complète (l'artiste).
 */
export function whichSong(request: string, given: string | undefined, read: readonly string[] = []): WhichSong {
  const said = foldRequest(request).replace(new RegExp(` ${AFTER_THIS}.*$`, 'u'), '');
  if (PLAYING.test(said)) return { kind: 'playing' };
  const songs = [...read].reverse().map(foundSongs).find((found) => found.length > 0) ?? [];
  const ranked = songAtRank(said.replace(new RegExp(`${PLAYLIST_WORD}.*$`, 'u'), ''), songs);
  if (ranked) return { kind: 'query', query: songQuery(ranked) };
  const title = (TITLE_BEFORE_PLACE.exec(foldRequest(request))?.[1] ?? '').replace(TITLE_FILLER, '').trim();
  const model = given?.trim() ?? '';
  const from = title ? words(title) : words(request);
  if (model && words(model).some((word) => from.includes(word))) return { kind: 'query', query: model };
  return title ? { kind: 'query', query: title } : { kind: 'playing' };
}

const PLAYLIST_NAME = new RegExp(`${PLAYLIST_WORD} ?(?:spotify )?(?:(?:qui s'appelle|appelee|nommee) )?(.+)$`, 'u');

/** Le nom de playlist dit par l'utilisateur ; vide s'il ne l'a pas dit. */
export function playlistSaid(request: string): string {
  const name = PLAYLIST_NAME.exec(foldRequest(request))?.[1] ?? '';
  return name.replace(/ (?:sur|dans|de) s?pot+[iy]f\S*$| ?(?:s'il te plait|stp|merci)?[ .!?]*$/gu, '').trim();
}

/** Les playlists que ce nom désigne : une seule, plusieurs (à demander), ou aucune. */
export function pickPlaylists<T extends { name: string }>(playlists: readonly T[], said: string): T[] {
  const found = pickByName(playlists, said, (playlist) => playlist.name);
  return found.every((playlist) => playlist.name === found[0]!.name) ? found.slice(0, 1) : found;
}

/* ------------------------------------------------------------------ */
/* L'ordre complet : rien d'autre dans la phrase (`directOrders.ts`)   */
/* ------------------------------------------------------------------ */

const THIS_SONG = `(?:(?:${THIS} |la |le |l')?${NOUN}(?: (?:qui (?:passe|joue|tourne)(?: en ce moment| la)?|en cours|actuel(?:le)?|du moment|la))?|ce qui (?:passe|joue)(?: en ce moment)?|(?:ca|sa)(?![a-z])|cell?e-? ?(?:ci|la)|celui-? ?(?:ci|la))`;
/** « Take Five », « la chanson Take Five » ; jamais « une chanson de Queen », « l'album », « tout ». */
const GIVEN_SONG = `(?:(?:la |le )${NOUN} )?(?!(?:de |d'|du |une? |des |quelques? |tout|mes |ma |mon |l'album|${THIS} ))(.+?)`;
/** « La deuxième », « la troisième chanson » : une place dans la liste que Jarvis vient de donner. */
const PLACE_IN_LIST = new RegExp(`^(?:la |le |l'|numero |n° ?)?(?:premiere?|deuxieme|seconde?|troisieme|quatrieme|cinquieme|1ere?|[1-9](?:e|eme)?|derniere?)(?: ${NOUN})?(?: de la liste)?$`, 'u');
const VAGUE_NAME = /(?<![a-z])(?:albums?|versions?|discographie|derniere?s?|premiere?s?|deuxieme|seconde?|troisieme|quatrieme|cinquieme|prochaine?s?|trucs?|choses?|et|puis|pas|qui|que|ou|toute?s?|tous|deux|trois)(?![a-z])/u;
const SONG = `(?:-(?:la|le|ca)|(?: moi)? (?:${THIS_SONG}|${GIVEN_SONG}))`;
const DONE = `(?: (?:sur|dans) ${SPOTIFY})?(?: ?(?:s'il te plait|stp|svp|merci|maintenant|tout de suite))*[ .!?]*$`;
const PLAIN_LIKE = new RegExp(
  `${order(LIKE_VERBS)}(?:-(?:la|le|ca)|(?: moi)? ${THIS_SONG})${DONE}|${order(ADD_VERBS)} (?:un|le|mon) (?:like|laike?|coeur|j'aime|pouce) (?:a|sur|pour) ${THIS_SONG}${DONE}`,
  'u',
);
const PLAIN_LIKED = new RegExp(`${order(ADD_VERBS)}${SONG} (?:${LIKED_PLACE})${DONE}`, 'u');
const PLAIN_QUEUE = new RegExp(`${order(ADD_VERBS)}${SONG} ${QUEUE_PLACE}${DONE}`, 'u');
const PLAIN_AFTER = new RegExp(`${order(PLAY_VERBS)}(?: moi)? ${GIVEN_SONG} ${AFTER_THIS}${DONE}`, 'u');
const PLAIN_PLAYLIST = new RegExp(`${order(ADD_VERBS)}${SONG} ${PLAYLIST_PLACE} ?(?:spotify )?(?:(?:qui s'appelle|appelee|nommee) )?([^,;:?]{2,40}?)${DONE}`, 'u');

const nameIsClear = (name: string, words: number): boolean => name.split(' ').length <= words && !VAGUE_NAME.test(name);

/**
 * « Like cette chanson », « ajoute Take Five à la file », « range ce morceau dans ma playlist Voyage »
 * et rien d'autre : l'outil et ses arguments. `null` : il manque la playlist, le titre est vague, ou la
 * phrase demande autre chose en plus. `read` : la liste lue juste avant, pour « ajoute la deuxième ».
 */
export function plainSongOrder(text: string, read: readonly string[] = []): { tool: string; arguments: { titre?: string; playlist?: string } } | null {
  const said = foldRequest(text);
  const kind = musicLibraryRequest(text);
  const titled = (match: RegExpExecArray): { titre?: string } | null => {
    const title = match[1]?.trim();
    if (!title) return {};
    if (PLACE_IN_LIST.test(title)) {
      const song = songAtRank(title, [...read].reverse().map(foundSongs).find((found) => found.length > 0) ?? []);
      return song ? { titre: songQuery(song) } : null;
    }
    return nameIsClear(title, 8) ? { titre: asOriginallySaid(text, title) } : null;
  };
  if (kind === 'aimer') {
    if (PLAIN_LIKE.test(said)) return { tool: MUSIC_LIKE_TOOL, arguments: {} };
    const match = PLAIN_LIKED.exec(said);
    const song = match && titled(match);
    return song ? { tool: MUSIC_LIKE_TOOL, arguments: song } : null;
  }
  if (kind === 'file') {
    const match = PLAIN_QUEUE.exec(said) ?? PLAIN_AFTER.exec(said);
    const song = match && titled(match);
    return song ? { tool: MUSIC_QUEUE_TOOL, arguments: song } : null;
  }
  if (kind === 'playlist') {
    const match = PLAIN_PLAYLIST.exec(said);
    const song = match && titled(match);
    const playlist = match?.[2]?.trim();
    if (!song || !playlist || !nameIsClear(playlist, 5)) return null;
    return { tool: MUSIC_PLAYLIST_TOOL, arguments: { ...song, playlist: asOriginallySaid(text, playlist) } };
  }
  return null;
}
