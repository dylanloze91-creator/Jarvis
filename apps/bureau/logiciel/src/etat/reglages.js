/** Les réglages de l'utilisateur par-dessus ceux livrés : il n'écrit que ce qui change, à n'importe quel étage. Pur. */
const objet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export function completer(livres, siens) {
  if (!objet(siens)) return livres;
  const tout = { ...livres };
  for (const [cle, v] of Object.entries(siens)) {
    if (cle === 'equipe' && Array.isArray(v)) tout.equipe = equipe(livres.equipe, v, siens.equipeSeule === true);
    else tout[cle] = objet(v) && objet(livres[cle]) ? completer(livres[cle], v) : v;
  }
  return tout;
}

/** Chacun est retrouvé par sa `cle`. Une clé nouvelle s'ajoute ; `equipeSeule` ne garde que ceux qui sont écrits. */
function equipe(livree, sienne, seule) {
  const siens = sienne.filter(objet);
  const de = (cle) => siens.find((p) => p.cle === cle);
  const complet = (p) => ({ ...livree.find((x) => x.cle === p.cle), ...p });
  if (seule) return siens.map(complet);
  return [...livree.map((p) => ({ ...p, ...de(p.cle) })), ...siens.filter((p) => !livree.some((x) => x.cle === p.cle))];
}
