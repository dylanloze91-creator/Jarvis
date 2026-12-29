/**
 * Holo desk — les zones coloriées à la voix : intérieur, extérieur, endroits à soutenir.
 *
 * L'affichage seul : ni le fichier ni l'impression ne changent. Pur, sans modèle.
 */
export type ZoneHolo = 'interieur' | 'exterieur' | 'supports';
/** Rouge, vert, bleu, de 0 à 1. */
export type TeinteHolo = [number, number, number];
export type ZonesColoriees = Partial<Record<ZoneHolo, TeinteHolo>>;

/** Ce qu'on sait de chaque triangle, dans l'ordre du STL. `null` : pas mesuré. */
export interface ZonesMesurees {
  interieur: ArrayLike<number | boolean> | null;
  supports: ArrayLike<number | boolean> | null;
}

export const HOLO_ZONES_IMPORTE = 'Sur ce fichier venu d’ailleurs, l’intérieur et l’extérieur sont devinés d’après la forme : c’est approximatif.';
export const HOLO_ZONES_IMPOSSIBLES = 'Cette pièce a trop de détails : je ne peux pas distinguer l’intérieur de l’extérieur.';

/** Une demande s'ajoute aux couleurs déjà là ; une zone dite deux fois prend la dernière couleur. */
export function ajouterZones(avant: ZonesColoriees, demande: readonly { zone: ZoneHolo; teinte: TeinteHolo }[]): ZonesColoriees {
  const apres = { ...avant };
  for (const { zone, teinte } of demande) apres[zone] = teinte;
  return apres;
}

/**
 * Une couleur par triangle, `null` pour ceux qui gardent celle de la pièce. Un endroit à soutenir passe
 * devant l'intérieur et l'extérieur. Rien de mesuré pour une zone : elle n'est pas coloriée, jamais devinée.
 */
export function teintesParTriangle(triangles: number, zones: ZonesColoriees, mesures: ZonesMesurees): (TeinteHolo | null)[] | null {
  if (!zones.interieur && !zones.exterieur && !zones.supports) return null;
  const interieur = mesures.interieur?.length === triangles ? mesures.interieur : null;
  const supports = mesures.supports?.length === triangles ? mesures.supports : null;
  return Array.from({ length: triangles }, (_, t) => {
    if (zones.supports && supports?.[t]) return zones.supports;
    if (!interieur) return null;
    return (interieur[t] ? zones.interieur : zones.exterieur) ?? null;
  });
}
