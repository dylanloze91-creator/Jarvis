/**
 * Branchement de Holodesk sur la porte d'entrée CAO (voir INTERFACE-HOLODESK.md).
 *
 * Le Holo desk déjà écrit (branche `claude/holo-desk`, `apps/desktop/src/shared/holo.ts`) parle
 * avec le PC par quatre gestes : lire la pièce (`piece()`), la redessiner à trois cotes
 * (`redessiner(cotesMm)`), annuler (`annuler()`), et il attend en retour `tailleMm`, `minimum`,
 * `maximum`, `volume`, `peutAnnuler`. Ce fichier donne exactement cela à partir de la porte CAO,
 * sans rien changer au Holo desk : il lui suffira d'appeler ces fonctions à la place de l'atelier.
 *
 * Pur : aucune caméra, aucun processus.
 */
import type { PieceCao, PorteCao, ReponseCao } from './outils.js';

type Vec3 = [number, number, number];

/** Ce que la fenêtre du Holo desk attend d'une pièce (mêmes noms que `PieceHolo`, sans le maillage). */
export interface PiecePourHolo {
  nom: string;
  genre: 'atelier';
  version: number;
  peutAnnuler: boolean;
  peutRetablir: boolean;
  tailleMm: Vec3;
  minimum: Vec3;
  maximum: Vec3;
  volume: Vec3;
  avertissement: string | null;
  /** Aperçu rapide à afficher (fichier glTF binaire), ou `null`. */
  glb: string | null;
  /** Les dimensions nommées, pour les afficher ou les régler une à une. */
  dimensions: PieceCao['dimensions'];
  elements: PieceCao['elements'];
}

export function piecePourHolo(piece: PieceCao, glb: string | null = null, avertissement: string | null = null): PiecePourHolo {
  const parAxe = (cle: 'min_mm' | 'max_mm'): Vec3 => {
    const v: Vec3 = [...piece.taille_piece_mm];
    for (const a of piece.axes) v['xyz'.indexOf(a.axe)] = a[cle];
    return v;
  };
  return {
    nom: piece.nom,
    genre: 'atelier',
    version: piece.version,
    peutAnnuler: piece.peut_annuler,
    peutRetablir: piece.peut_retablir,
    tailleMm: piece.taille_piece_mm,
    minimum: parAxe('min_mm'),
    maximum: parAxe('max_mm'),
    volume: piece.volume_imprimante_mm,
    avertissement,
    glb,
    dimensions: piece.dimensions,
    elements: piece.elements,
  };
}

export type ReponsePourHolo = { ok: true; piece: PiecePourHolo; message: string } | { ok: false; raison: string };

function rendre(r: ReponseCao): ReponsePourHolo {
  if (!r.ok || !r.piece) return { ok: false, raison: r.raison ?? 'La pièce n’a pas pu être redessinée.' };
  return { ok: true, piece: piecePourHolo(r.piece, r.apercu?.glb ?? null, r.bornee ? 'Limite atteinte.' : null), message: r.message ?? '' };
}

/**
 * Les gestes du Holo desk, branchés sur la porte CAO. Un geste n'imprime jamais :
 * `valider` (fichiers finaux et tranchage) n'est pas ici, il reste à la voix ou à un bouton.
 */
export function pontHoloCao(porte: PorteCao) {
  return {
    /** La pièce en cours, ou `null`. */
    async piece(): Promise<PiecePourHolo | null> {
      const r = await porte.appeler({ commande: 'apercu' });
      return r.ok && r.piece ? piecePourHolo(r.piece, r.apercu?.glb ?? null) : null;
    },
    /** Quand la main lâche : trois cotes hors tout en mm. Parois, trous et éléments gardent leur taille. */
    async redessiner(cotesMm: Vec3): Promise<ReponsePourHolo> {
      return rendre(await porte.appeler({ commande: 'changer_taille', taille_mm: cotesMm }));
    },
    /** Pendant le geste : une dimension nommée, par écart (« largeur + 10 mm »). */
    async etirer(dimension: string, deltaMm: number): Promise<ReponsePourHolo> {
      return rendre(await porte.appeler({ commande: 'changer_dimension', nom: dimension, delta: deltaMm }));
    },
    /** Poser un élément de la boîte à outils sur une face. */
    async poser(type: string, face: string, position: [number, number], orientation = 0): Promise<ReponsePourHolo & { id?: string }> {
      const r = await porte.appeler({ commande: 'ajouter_element', type, face, position, orientation });
      return { ...rendre(r), id: r.id };
    },
    async deplacer(id: string, vers: { face?: string; position?: [number, number]; orientation?: number }): Promise<ReponsePourHolo> {
      return rendre(await porte.appeler({ commande: 'deplacer_element', id, ...vers }));
    },
    async retirer(id: string): Promise<ReponsePourHolo> {
      return rendre(await porte.appeler({ commande: 'retirer_element', id }));
    },
    async annuler(): Promise<ReponsePourHolo> {
      return rendre(await porte.appeler({ commande: 'annuler' }));
    },
    async retablir(): Promise<ReponsePourHolo> {
      return rendre(await porte.appeler({ commande: 'retablir' }));
    },
  };
}
