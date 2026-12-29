/** Où sont les articulations : assis, debout, en marche, ou entre deux. Pur, dans le repère du personnage (il regarde vers +z). */
const mele = (a, b, k) => (typeof a === 'number' ? a + (b - a) * k : a.map((v, i) => v + (b[i] - v) * k));
export const doux = (k) => k * k * (3 - 2 * k);

/** Le genou d'une jambe dont la hanche et le pied sont connus : il plie toujours vers l'avant. */
function plier(h, pied, cuisse, mollet, x) {
  const dy = pied[1] - h[1];
  const dz = pied[2] - h[2];
  const d = Math.min(Math.hypot(dy, dz), cuisse + mollet - 1e-4);
  const a = (cuisse ** 2 - mollet ** 2 + d ** 2) / (2 * d);
  const e = Math.sqrt(Math.max(0, cuisse ** 2 - a ** 2));
  return [x, h[1] + (dy / d) * a + (dz / d) * e, h[2] + (dz / d) * a - (dy / d) * e];
}

/**
 * `debout` : 0 assis, 1 debout. `pas` : où il en est de son pas (en radians), `allure` : 0 à l'arrêt, 1 en marche.
 * `geste` : 0 à 1, la main droite se lève, comme quand on explique.
 */
export function poseDe({ assis, debout: droit, hancheX }, { debout = 0, pas = 0, allure = 0, geste = 0 }) {
  const k = doux(Math.min(1, Math.max(0, debout)));
  const rebond = allure * 0.018 * Math.cos(pas * 2);
  const hanche = mele(assis.hanche, droit.hanche - allure * 0.03, k) + rebond;
  const cote = (v, c) => [v[0] * c, v[1], v[2]];
  const jambes = [];
  const bras = [];
  for (const c of [-1, 1]) {
    const phase = pas + (c > 0 ? Math.PI : 0);
    const h = [c * hancheX, hanche, 0];
    const base = cote(droit.pied, c);
    const leve = allure * 0.1 * Math.max(0, Math.cos(phase));
    const auSol = [base[0], base[1] + leve, base[2] + allure * 0.28 * Math.sin(phase)];
    const cuisse = droit.hanche - droit.genou[1];
    const genou = allure > 0
      ? mele(cote(droit.genou, c), plier(h, auSol, cuisse, droit.genou[1] - droit.pied[1], c * droit.genou[0]), allure)
      : cote(droit.genou, c);
    const pied = mele(cote(assis.pied, c), auSol, k);
    jambes.push({
      h, pied, genou: mele(cote(assis.genou, c), genou, k),
      semelle: [pied[0], leve * k, pied[2]], // la hauteur au-dessus du sol, pour ce qui y est posé
    });
    // le bras va à l'inverse de la jambe
    const balance = -allure * Math.sin(phase);
    const main = cote(droit.main, c);
    const coude = cote(droit.coude, c);
    const b = {
      coude: mele(cote(assis.coude, c), [coude[0], coude[1], coude[2] + balance * 0.09 - allure * 0.02], k),
      main: mele(cote(assis.main, c), [main[0], main[1] + Math.abs(balance) * 0.05, main[2] + balance * 0.24 + allure * 0.04], k),
    };
    if (geste && c > 0) {
      b.main = mele(b.main, [c * 0.27, 0.44, 0.33], geste);
      b.coude = mele(b.coude, [c * 0.3, 0.2, 0.17], geste);
    }
    bras.push(b);
  }
  return { hanche, jambes, bras, debout: k };
}
