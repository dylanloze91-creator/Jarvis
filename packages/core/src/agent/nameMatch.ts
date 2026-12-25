import { soundKey } from '../media/spotifyDeviceVoice.js';
import { levenshteinDistance } from '../speech/wakeWordTextMatch.js';
import { foldRequest } from './teamIntents.js';

/** « la route » pour « Route », « de Paul » pour « Paul ». */
const LINK = /^(?:de |du |des |d'|pour (?:le |la |les |l')?|la |le |les |l'|ma |mon |mes )/u;

const parts = (text: string, least: number): string[] => foldRequest(text).split(/[^a-z0-9]+/u).filter((word) => word.length >= least);

/**
 * Retrouve par son nom, tel que dicté, une playlist, un contact ou une pièce jointe (25 décembre 2026,
 * outils manquants, lot 3b) : le nom exact, sinon tous les mots dits, sinon à l'oreille (« rouning »
 * pour « Running »). Plusieurs : à l'utilisateur de choisir ; aucun : liste vide.
 */
export function pickByName<T>(items: readonly T[], said: string, nameOf: (item: T) => string): T[] {
  const wanted = foldRequest(said).replace(LINK, '').trim();
  if (!wanted) return [];
  const exact = items.filter((item) => {
    const name = foldRequest(nameOf(item));
    return name === wanted || name.replace(LINK, '') === wanted;
  });
  if (exact.length) return exact;
  const asked = parts(wanted, 2);
  if (!asked.length) return [];
  const inside = items.filter((item) => {
    const words = parts(nameOf(item), 2);
    return asked.every((word) => words.includes(word));
  });
  if (inside.length) return inside;
  const heard = asked.map(soundKey).filter((key) => key.length >= 3);
  if (!heard.length) return [];
  return items.filter((item) => {
    const keys = parts(nameOf(item), 3).map(soundKey);
    return heard.every((key) => keys.some((other) => other === key || (key.length >= 5 && levenshteinDistance(other, key) <= 1)));
  });
}
