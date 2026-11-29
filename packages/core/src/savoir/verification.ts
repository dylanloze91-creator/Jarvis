/**
 * La vérification commune à toute recherche de Jarvis : le modèle **propose** une lecture avec la
 * phrase exacte de la page, et du code **retrouve** cette phrase dans le texte lu. Sinon, la
 * proposition est jetée, jamais devinée.
 *
 * Sortie de l'atelier (`atelier/rechercheCotes.ts`, cotes des composants) pour servir aussi à
 * « l'assistant qui sait » (`docs/specs/assistant-qui-sait.md`, § 1). L'atelier s'en sert tel quel :
 * mêmes règles, mêmes raisons de rejet.
 */

/** Texte comparable : minuscules, espaces simples, « × » et « * » en « x », virgule décimale en point. */
export function texteComparable(s: string): string {
  return s
    .toLowerCase()
    .replace(/[×*]/g, 'x')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Raisons de rejet d'un extrait (les mêmes mots que l'atelier depuis le 24 novembre). */
export const EXTRAIT_MAL_TAILLE = 'extrait trop court ou trop long';
export const EXTRAIT_INTROUVABLE = 'extrait introuvable dans la page';

export interface BornesExtrait {
  /** Longueur comparable minimale (défaut 4). */
  min?: number;
  /** Longueur comparable maximale (défaut 300). */
  max?: number;
}

/**
 * L'extrait proposé est-il bien écrit dans le texte lu ? `null` : oui ; sinon la raison du rejet.
 * La comparaison ignore la casse, les espaces multiples et la virgule décimale, rien d'autre : un
 * extrait reformulé par le modèle ne passe pas.
 */
export function verifierExtrait(texteLu: string, extrait: string, bornes: BornesExtrait = {}): string | null {
  const e = texteComparable(extrait);
  if (e.length < (bornes.min ?? 4) || e.length > (bornes.max ?? 300)) return EXTRAIT_MAL_TAILLE;
  if (!texteComparable(texteLu).includes(e)) return EXTRAIT_INTROUVABLE;
  return null;
}

/**
 * L'objet JSON d'une réponse de modèle, lu avec tolérance (bloc ```json, texte autour). `null` :
 * rien de lisible. Jamais d'exception : une réponse illisible n'est qu'une réponse vide.
 */
export function lireObjetJson(texte: string): Record<string, unknown> | null {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  if (debut < 0 || fin <= debut) return null;
  try {
    const data: unknown = JSON.parse(texte.slice(debut, fin + 1));
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Minuscules sans accents : pour comparer des mots, jamais pour vérifier un extrait. */
export function sansAccents(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}
