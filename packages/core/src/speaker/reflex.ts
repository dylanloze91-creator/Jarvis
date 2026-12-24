/**
 * Phrases courtes dites par l'enceinte quand le tour est déjà résolu
 * (outil Spotify forcé, sans inventer de nouvelle règle). Le détail
 * (titre, appareil) reste le texte écrit sur le PC.
 */

import { isSpotifyDeviceQuestion } from '../media/spotifyDeviceVoice.js';
import { isUnverifiedContent } from '../tools/outcome.js';

const SHUFFLE_OFF = /d[ée]sactiv|desactiv|coupe|arr[êe]te/iu;

/**
 * `toolResult` : le texte rendu par l'outil. Une question d'appareil (« Sur la Devialet ou sur
 * le PC ? », 5.0.69) n'a rien lancé : aucune phrase réflexe, la question doit être dite.
 * § 8 (24 décembre 2026) : un résultat non vérifié (« je n'ai pas pu vérifier ») n'est jamais résumé
 * en « En pause. », et le volume dit est celui que Spotify a vraiment pris (le plafond de l'enceinte).
 */
export function speakerReflexPhrase(toolName: string, userText: string, toolResult?: string): string | null {
  if (toolResult !== undefined && isSpotifyDeviceQuestion(toolResult)) return null;
  if (isUnverifiedContent(toolResult)) return null;
  switch (toolName) {
    case 'spotify_play':
    case 'spotify_transfer':
      return 'C’est parti.';
    case 'spotify_pause':
      return 'En pause.';
    case 'spotify_resume':
      return 'C’est reparti.';
    case 'spotify_next':
      return 'Morceau suivant.';
    case 'spotify_previous':
      return 'Morceau précédent.';
    case 'spotify_set_shuffle':
      return SHUFFLE_OFF.test(userText) ? 'Lecture dans l’ordre.' : 'Lecture aléatoire.';
    case 'spotify_set_volume': {
      const match = /(\d{1,3})\s*%/.exec(toolResult ?? '') ?? /(\d{1,3})/.exec(userText);
      if (!match) return 'Volume réglé.';
      const value = Math.min(100, Number(match[1]));
      return `Volume à ${value}.`;
    }
    default:
      return null;
  }
}
