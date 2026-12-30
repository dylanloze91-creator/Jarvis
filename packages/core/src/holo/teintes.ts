/**
 * Holo desk — les zones coloriées à la voix : intérieur, extérieur, endroits à soutenir.
 *
 * L'affichage seul : ni le fichier ni l'impression ne changent. Pur, sans modèle.
 */
import { ANGLE_MAX_PAR_DEFAUT } from './supports.js';

export type ZoneHolo = 'interieur' | 'exterieur' | 'supports';
/** Rouge, vert, bleu, de 0 à 1. */
export type TeinteHolo = [number, number, number];
export type ZonesColoriees = Partial<Record<ZoneHolo, TeinteHolo>>;

/** Ce qu'on sait de chaque triangle, dans l'ordre du STL. `null` : pas mesuré. */
export interface ZonesMesurees {
  interieur: ArrayLike<number | boolean> | null;
  supports: ArrayLike<number | boolean> | null;
}

/** Ce que la lecture de la phrase rend : des zones et leur couleur, ou « enlève les couleurs », ou rien. */
export type CouleursDites = { zone: 'interieur' | 'exterieur' | 'support'; couleur: string }[] | 'enlever' | null;
/** Ce qu'il faut savoir d'une zone à soutenir : l'angle, et le sens. */
export const HOLO_ANGLE_SUPPORT = `À soutenir : ce qui penche à plus de ${ANGLE_MAX_PAR_DEFAUT}° de la verticale, la pièce posée comme pour l’impression.`;

/** Une demande à la fenêtre ; `null` : tout enlever. */
export type DemandeCouleurs = { zone: ZoneHolo; teinte: TeinteHolo }[] | null;

const TEINTES: Record<string, TeinteHolo> = {
  jaune: [1, 0.82, 0.1],
  rouge: [0.93, 0.17, 0.17],
  bleu: [0.16, 0.42, 1],
  vert: [0.16, 0.76, 0.35],
  orange: [1, 0.52, 0.08],
  violet: [0.58, 0.28, 0.9],
  rose: [1, 0.45, 0.7],
  blanc: [0.96, 0.96, 0.96],
  noir: [0.1, 0.1, 0.12],
  gris: [0.55, 0.57, 0.6],
};
const NOMS: Record<ZoneHolo, string> = { interieur: 'l’intérieur', exterieur: 'l’extérieur', supports: 'les endroits à soutenir' };

/** La demande et la phrase à dire. `null` : la phrase ne parle pas de couleurs, elle suit son chemin. */
export function demandeCouleurs(dites: CouleursDites): { demande: DemandeCouleurs; texte: string } | null {
  if (dites === 'enlever') return { demande: null, texte: 'Les couleurs sont enlevées.' };
  if (!dites?.length) return null;
  const connues = dites.flatMap(({ zone, couleur }) => {
    const teinte = TEINTES[couleur];
    return teinte ? [{ zone: zone === 'support' ? ('supports' as const) : zone, couleur, teinte }] : [];
  });
  if (connues.length !== dites.length) return null;
  const liste = connues.map(({ zone, couleur }) => `${NOMS[zone]} en ${couleur}`);
  const dit = liste.length > 1 ? `${liste.slice(0, -1).join(', ')} et ${liste.at(-1)}` : liste[0]!;
  return { demande: connues.map(({ zone, teinte }) => ({ zone, teinte })), texte: [`Je colorie ${dit}.`, ...(connues.some(({ zone }) => zone === 'supports') ? [HOLO_ANGLE_SUPPORT] : []), 'C’est seulement à l’écran : le fichier et l’impression ne changent pas.'].join(' ') };
}

export const HOLO_ZONES_IMPORTE = 'Sur ce fichier venu d’ailleurs, l’intérieur et l’extérieur sont devinés d’après la forme : c’est approximatif.';
export const HOLO_SENS_IMPORTE = 'Les endroits à soutenir sont calculés dans le sens du fichier : si tu le tournes avant d’imprimer, ils changent.';
export const HOLO_SANS_SUPPORT = `Aucun endroit à soutenir : rien ne penche à plus de ${ANGLE_MAX_PAR_DEFAUT}°.`;
export const HOLO_ZONES_IMPOSSIBLES = 'Cette pièce a trop de détails : je ne peux pas distinguer l’intérieur de l’extérieur.';

/** Ce que la fenêtre doit dire une fois les zones calculées ; `null` : tout est visible, rien à ajouter. */
export function noteZones(zones: ZonesColoriees, mesures: ZonesMesurees, importee: boolean): { texte: string; erreur: boolean } | null {
  const cotes = Boolean(zones.interieur || zones.exterieur);
  const notes: string[] = [];
  if (cotes && !mesures.interieur) notes.push(HOLO_ZONES_IMPOSSIBLES);
  else if (cotes && importee) notes.push(HOLO_ZONES_IMPORTE);
  if (zones.supports && mesures.supports) {
    if (!Array.from(mesures.supports).some(Boolean)) notes.push(HOLO_SANS_SUPPORT);
    if (importee) notes.push(HOLO_SENS_IMPORTE);
  }
  return notes.length > 0 ? { texte: notes.join(' '), erreur: cotes && !mesures.interieur } : null;
}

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
