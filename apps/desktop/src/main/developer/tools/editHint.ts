/**
 * Quand l'extrait à remplacer n'est pas dans le fichier, dire où est le texte le plus proche. Un modèle
 * local recopie souvent à une espace ou une ligne près ; sans ce passage, il recommence la même erreur.
 * Le remplacement, lui, reste exact : rien n'est corrigé à sa place.
 */

const MAX_HINT = 1_600;
const squeeze = (line: string): string => line.trim().replace(/\s+/g, ' ');

function words(line: string): Set<string> {
  return new Set(line.match(/[\p{L}\d_$]+/gu) ?? []);
}

/** Part des mots en commun, de 0 à 1. */
function likeness(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const word of a) if (b.has(word)) common += 1;
  return common / Math.max(a.size, b.size);
}

function passage(lines: readonly string[], from: number, to: number): string {
  return lines.slice(from, to).join('\n').slice(0, MAX_HINT);
}

/** Null : rien d'assez proche, mieux vaut relire le fichier. */
export function nearestExcerpt(content: string, search: string): string | null {
  const lines = content.split(/\r?\n/);
  const wanted = search.split(/\r?\n/);
  while (wanted.length && !wanted[0]!.trim()) wanted.shift();
  while (wanted.length && !wanted.at(-1)!.trim()) wanted.pop();
  if (!wanted.length) return null;
  const target = wanted.map(squeeze);
  const actual = lines.map(squeeze);

  for (let start = 0; start + target.length <= actual.length; start += 1) {
    if (!target.every((line, offset) => actual[start + offset] === line)) continue;
    const end = start + target.length;
    return `Il y est presque, lignes ${start + 1} à ${end} : seuls les espaces ou l’indentation changent. Copie exactement :\n${passage(lines, start, end)}`;
  }

  // La fenêtre du fichier qui partage le plus de mots avec l'extrait, ligne à ligne.
  const targetWords = target.map(words);
  const actualWords = actual.map(words);
  let best = { start: -1, score: 0 };
  const size = Math.min(target.length, actual.length);
  // Fichier et extrait énormes : la comparaison coûterait trop cher pour un simple conseil.
  if (size * actual.length > 2_000_000) return null;
  for (let start = 0; start + size <= actual.length; start += 1) {
    let total = 0;
    let counted = 0;
    for (let offset = 0; offset < size; offset += 1) {
      const mine = targetWords[offset]!;
      if (!mine.size) continue;
      counted += 1;
      total += likeness(mine, actualWords[start + offset]!);
    }
    const score = counted ? total / counted : 0;
    if (score > best.score) best = { start, score };
  }
  if (best.score < 0.5) return null;
  const from = Math.max(0, best.start - 1);
  const to = Math.min(lines.length, best.start + size + 1);
  return `Le passage le plus proche, lignes ${from + 1} à ${to}, dit ceci :\n${passage(lines, from, to)}`;
}
