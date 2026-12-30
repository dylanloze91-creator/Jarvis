/** Y a-t-il des traits plus étroits que ce que la lame et l'échenillage supportent ? */

/** Distance au carré jusqu'au plus proche pixel `cible`, exacte (Felzenszwalb). */
function distances(cible: Uint8Array, width: number, height: number): Float64Array {
  const INF = 1e12;
  const d = Float64Array.from(cible, (v) => (v ? 0 : INF));
  const passe = (n: number, pas: number, debut: number): void => {
    const f = new Float64Array(n);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    for (let i = 0; i < n; i += 1) f[i] = d[debut + i * pas]!;
    let k = 0;
    v[0] = 0;
    z[0] = -INF * 2;
    z[1] = INF * 2;
    for (let q = 1; q < n; q += 1) {
      let s = 0;
      for (;;) {
        const p = v[k]!;
        s = (f[q]! + q * q - (f[p]! + p * p)) / (2 * q - 2 * p);
        if (s > z[k]!) break;
        k -= 1;
      }
      k += 1;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF * 2;
    }
    k = 0;
    for (let q = 0; q < n; q += 1) {
      while (z[k + 1]! < q) k += 1;
      const p = v[k]!;
      d[debut + q * pas] = (q - p) ** 2 + f[p]!;
    }
  };
  for (let x = 0; x < width; x += 1) passe(height, width, x);
  for (let y = 0; y < height; y += 1) passe(width, 1, y * width);
  return d;
}

/**
 * Vrai si une partie de `masque` disparaît quand on n'y garde que ce qu'un disque de
 * diamètre `diametre` peut peindre. Les pointes des angles, toutes petites, sont tolérées.
 */
export function traitsTropFins(masque: Uint8Array, width: number, height: number, diametre: number): boolean {
  if (diametre < 2) return false;
  const rayon = diametre / 2;
  const dehors = distances(Uint8Array.from(masque, (v) => (v ? 0 : 1)), width, height);
  // Le bord de l'image n'est pas un bord de la forme : un fond reste un fond.
  const coeur = Uint8Array.from(dehors, (d) => (Math.sqrt(d) >= rayon ? 1 : 0));
  const pres = distances(coeur, width, height);
  const perdu = Uint8Array.from(masque, (v, i) => (v && Math.sqrt(pres[i]!) > rayon + 1 ? 1 : 0));
  const pile: number[] = [];
  for (let i = 0; i < perdu.length; i += 1) {
    if (!perdu[i]) continue;
    perdu[i] = 0;
    pile.push(i);
    let taille = 0;
    while (pile.length) {
      const p = pile.pop()!;
      taille += 1;
      const x = p % width;
      for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width]) {
        if (q >= 0 && q < perdu.length && perdu[q]) {
          perdu[q] = 0;
          pile.push(q);
        }
      }
    }
    if (taille > diametre * diametre) return true;
  }
  return false;
}
