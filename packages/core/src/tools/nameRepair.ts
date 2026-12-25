/**
 * Un petit modèle se trompe parfois d'une ou deux lettres dans le nom d'un outil
 * (`demandeur_precision` pour `demander_precision`, mesure du 25 décembre 2026). Pur, sans modèle.
 *
 * Le nom est corrigé seulement s'il n'existe pas et qu'un seul outil proposé en est tout près. Les
 * arguments sont vérifiés ensuite comme d'habitude, et une action garde sa carte de confirmation.
 */
const MAX_DISTANCE = 2;
/** En dessous, deux noms différents se ressemblent déjà trop. */
const MIN_LENGTH = 9;

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length]!;
}

/** L'outil que le modèle voulait dire, ou `null` (nom exact, trop loin, ou deux candidats). */
export function nearestToolName(name: string, known: readonly string[]): string | null {
  const said = name.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (said.length < MIN_LENGTH || known.includes(name)) return null;
  const near = known.filter((tool) => Math.abs(tool.length - said.length) <= MAX_DISTANCE && distance(said, tool) <= MAX_DISTANCE);
  return near.length === 1 ? near[0]! : null;
}
