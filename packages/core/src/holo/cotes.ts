/**
 * Holo desk — les cotes en direct, et la pièce redessinée par l'atelier quand on lâche.
 *
 * Les cotes viennent de la pièce (décision de l'utilisateur) : l'atelier l'a fabriquée, Jarvis
 * connaît donc ses cotes de départ et les recalcule à chaque geste. Pur : aucun accès disque.
 *
 * Redessiner n'est pas grossir le dessin : on retrouve, pour chaque côté changé, la mesure du
 * gabarit qui le commande (longueur, largeur, hauteur, diamètre…) et on ne change que celle-là.
 * Les parois, les trous et les découpes gardent donc leur taille.
 */
import { ENDER3_S1_PLUS_VOLUME, estChoix, fabriquer, type Gabarit, type MesureNombre, type Valeurs, type VolumeImpression } from '../atelier/gabarits.js';
import type { Vec3 } from '../atelier/stl.js';

export type ArrondiHolo = 'dixieme' | 'mm';
export type EtatCoteHolo = 'ok' | 'trop-grand' | 'trop-petit';

export const NOMS_COTES = ['Longueur', 'Largeur', 'Hauteur'] as const;
export const TROP_GRAND = 'trop grand pour l’imprimante';
export const TROP_PETIT = 'trop petit';
export const AVERTISSEMENT_IMPORTE = 'Cette pièce ne vient pas de l’atelier : je ne peux que l’agrandir. Les parois et les trous grandissent aussi.';

export interface CoteHolo {
  nom: (typeof NOMS_COTES)[number];
  mm: number;
  /** « 45 mm », « 22,5 mm ». */
  texte: string;
  etat: EtatCoteHolo;
}

export interface CotesEnDirect {
  cotes: [CoteHolo, CoteHolo, CoteHolo];
  /** Les trois cotes en mm, arrondies pour les côtés changés. */
  mm: Vec3;
  /** Ce qui ne va pas, dit en clair, ou `null`. */
  phrase: string | null;
}

export function arrondir(x: number, arrondi: ArrondiHolo = 'dixieme'): number {
  return arrondi === 'mm' ? Math.round(x) : Math.round(x * 10) / 10;
}

function dire(x: number): string {
  return `${String(x).replace('.', ',')} mm`;
}

/** « 45 × 20 × 3 mm ». */
export function direCotes(mm: Vec3): string {
  return `${mm.map((x) => String(Math.round(x * 10) / 10).replace('.', ',')).join(' × ')} mm`;
}

/**
 * Les trois cotes pendant le geste : taille fabriquée × étirement, arrondies, avec le rouge
 * (« trop grand pour l'imprimante ») et le « trop petit ».
 */
export function cotesEnDirect(
  tailleMm: Vec3,
  echelle: Vec3,
  options: { arrondi?: ArrondiHolo; volume?: VolumeImpression; minimum?: Vec3 } = {},
): CotesEnDirect {
  const volume = options.volume ?? ENDER3_S1_PLUS_VOLUME;
  const limite: Vec3 = [volume.x, volume.y, volume.z];
  const cotes = NOMS_COTES.map((nom, i): CoteHolo => {
    // Un côté que la main n'a pas changé garde sa cote exacte, même arrondi au millimètre.
    const intact = Math.abs(echelle[i]! - 1) < 1e-6;
    const mm = intact ? tailleMm[i]! : arrondir(tailleMm[i]! * echelle[i]!, options.arrondi);
    const etat: EtatCoteHolo = mm > limite[i]! ? 'trop-grand' : options.minimum && mm < options.minimum[i]! - 1e-6 ? 'trop-petit' : 'ok';
    return { nom, mm, texte: dire(intact ? arrondir(mm) : mm), etat };
  }) as [CoteHolo, CoteHolo, CoteHolo];
  const grand = cotes.some((c) => c.etat === 'trop-grand');
  const petit = cotes.some((c) => c.etat === 'trop-petit');
  const phrase = grand
    ? `${TROP_GRAND[0]!.toUpperCase()}${TROP_GRAND.slice(1)} (${limite.join(' × ')} mm).`
    : petit
      ? `${TROP_PETIT[0]!.toUpperCase()}${TROP_PETIT.slice(1)} pour cette pièce (au moins ${direCotes(options.minimum!)}).`
      : null;
  return { cotes, mm: [cotes[0].mm, cotes[1].mm, cotes[2].mm], phrase };
}

// ── La pièce redessinée ──────────────────────────────────────────────────────────────────────

/** Les mesures qu'un geste a le droit de changer : celles qui donnent sa taille à la pièce. */
function mesuresDeTaille(g: Gabarit): MesureNombre[] {
  const out: MesureNombre[] = [];
  const nombres = g.mesures.filter((m): m is MesureNombre => !estChoix(m) && m.unite === 'mm' && !m.entier);
  for (const id of g.suite) {
    const m = nombres.find((x) => x.id === id);
    if (m) out.push(m);
  }
  for (const m of nombres) if (m.demander && !out.includes(m)) out.push(m);
  return out;
}

function tailleAvec(g: Gabarit, valeurs: Valeurs, id: string, x: number): Vec3 | null {
  try {
    const t = g.taille({ ...valeurs, [id]: x });
    return t.every((n) => Number.isFinite(n)) ? t : null;
  } catch {
    return null;
  }
}

/** La mesure qui commande le côté `axe`, parmi celles encore libres, ou `null` si aucune. */
function mesureDuCote(g: Gabarit, valeurs: Valeurs, axe: 0 | 1 | 2, prises: Set<string>): MesureNombre | null {
  let meilleure: MesureNombre | null = null;
  let effet = 1e-6;
  for (const m of mesuresDeTaille(g)) {
    if (prises.has(m.id)) continue;
    const bas = tailleAvec(g, valeurs, m.id, m.min);
    const haut = tailleAvec(g, valeurs, m.id, m.max);
    if (!bas || !haut) continue;
    const e = Math.abs(haut[axe] - bas[axe]) / Math.max(1e-9, m.max - m.min);
    if (e > effet) {
      effet = e;
      meilleure = m;
    }
  }
  return meilleure;
}

/** Plus petite et plus grande taille que le gabarit sait faire, côté par côté (le reste inchangé). */
export function limitesCotes(g: Gabarit, valeurs: Valeurs): { minimum: Vec3; maximum: Vec3 } {
  const actuelle = g.taille(valeurs);
  const minimum: Vec3 = [...actuelle];
  const maximum: Vec3 = [...actuelle];
  for (const axe of [0, 1, 2] as const) {
    const m = mesureDuCote(g, valeurs, axe, new Set());
    if (!m) continue;
    const a = tailleAvec(g, valeurs, m.id, m.min)![axe];
    const b = tailleAvec(g, valeurs, m.id, m.max)![axe];
    minimum[axe] = Math.min(a, b);
    maximum[axe] = Math.max(a, b);
  }
  return { minimum, maximum };
}

export type Redessin =
  | {
      ok: true;
      /** Les valeurs à passer à `fabriquer` : seules les mesures de taille ont changé. */
      valeurs: Valeurs;
      /** La taille réelle de la pièce redessinée (peut différer un peu de la demande). */
      taille: Vec3;
      /** « Holo desk : 15 × 20 × 3 mm → 45 × 20 × 3 mm. » */
      changement: string;
      /** Ce qui n'a pas pu suivre la demande, dit en clair. */
      notes: string[];
    }
  | { ok: false; genre: 'trop-grand' | 'trop-petit' | 'fixe' | 'refus'; raison: string };

/**
 * Retrouve les valeurs du gabarit qui donnent les cotes demandées (en mm, dans l'ordre longueur,
 * largeur, hauteur de la pièce). Tout ce qui n'est pas une mesure de taille reste comme avant.
 */
export function redessiner(g: Gabarit, valeursActuelles: Valeurs, demande: Vec3, volume: VolumeImpression = ENDER3_S1_PLUS_VOLUME): Redessin {
  const avant = g.taille(valeursActuelles);
  const limite: Vec3 = [volume.x, volume.y, volume.z];
  const valeurs: Valeurs = { ...valeursActuelles };
  const prises = new Set<string>();
  const notes: string[] = [];
  let change = false;
  for (const axe of [0, 1, 2] as const) {
    const cible = demande[axe];
    const actuelle = g.taille(valeurs)[axe];
    if (Math.abs(cible - actuelle) <= 0.05) continue;
    if (cible > limite[axe]) {
      return { ok: false, genre: 'trop-grand', raison: `${NOMS_COTES[axe]} de ${dire(arrondir(cible))} : ${TROP_GRAND} (${limite.join(' × ')} mm).` };
    }
    const m = mesureDuCote(g, valeurs, axe, prises);
    if (!m) {
      notes.push(`${NOMS_COTES[axe]} : cette cote ne se règle pas sur cette pièce, elle reste à ${dire(arrondir(actuelle))}.`);
      continue;
    }
    const f = (x: number) => tailleAvec(g, valeurs, m.id, x)![axe];
    const croissant = f(m.max) >= f(m.min);
    const [plusPetit, plusGrand] = croissant ? [f(m.min), f(m.max)] : [f(m.max), f(m.min)];
    if (cible < plusPetit - 0.05) {
      return { ok: false, genre: 'trop-petit', raison: `${NOMS_COTES[axe]} de ${dire(arrondir(cible))} : ${TROP_PETIT} pour cette pièce (au moins ${dire(arrondir(plusPetit))}).` };
    }
    if (cible > plusGrand + 0.05) {
      return { ok: false, genre: 'trop-grand', raison: `${NOMS_COTES[axe]} de ${dire(arrondir(cible))} : trop grand pour cette pièce (au plus ${dire(arrondir(plusGrand))}).` };
    }
    // La taille suit la mesure dans un seul sens : on cherche la valeur par moitiés successives.
    let bas = m.min;
    let haut = m.max;
    for (let i = 0; i < 60; i += 1) {
      const milieu = (bas + haut) / 2;
      if (f(milieu) < cible === croissant) bas = milieu;
      else haut = milieu;
    }
    valeurs[m.id] = Math.min(m.max, Math.max(m.min, Math.round(((bas + haut) / 2) * 100) / 100));
    prises.add(m.id);
    change = true;
  }
  if (!change) {
    return { ok: false, genre: 'fixe', raison: notes.length ? notes.join(' ') : 'Les cotes n’ont pas changé.' };
  }
  const piece = fabriquer(g, valeurs, volume);
  if (!piece.ok) return { ok: false, genre: 'refus', raison: piece.erreurs.join(' ') };
  for (const axe of [0, 1, 2] as const) {
    if (Math.abs(piece.taille[axe] - demande[axe]) > 0.25 && !notes.some((n) => n.startsWith(NOMS_COTES[axe]))) {
      notes.push(`${NOMS_COTES[axe]} : ${dire(arrondir(piece.taille[axe]))} au lieu de ${dire(arrondir(demande[axe]))} (sur cette pièce, elle dépend d’une autre cote).`);
    }
  }
  return { ok: true, valeurs: piece.valeurs, taille: piece.taille, changement: `Holo desk : ${direCotes(avant)} → ${direCotes(piece.taille)}.`, notes };
}

/**
 * Un STL importé (pas né d'un gabarit) : seulement mis à l'échelle. Rend les triangles étirés,
 * à écrire par `ecrireStlBinaire`. Les parois et les trous grandissent aussi : c'est dit.
 */
export function etirerPositions(positions: Float32Array, echelle: Vec3): Float32Array {
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 1) out[i] = positions[i]! * echelle[i % 3]!;
  return out;
}
