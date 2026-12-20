/**
 * Outils de modélisation 3D (FreeCAD) : ce que le modèle peut appeler, et la commande de la
 * porte d'entrée (`cao/jarvis_cao/interface.py`) que chaque outil déclenche.
 *
 * Pur : ni Electron, ni processus. Le moteur est un programme Python à part (FreeCAD sans
 * fenêtre) ; ici il n'y a que le contrat. La même table existe côté Python
 * (`cao/jarvis_cao/outils.py`) et un essai vérifie qu'elles sont d'accord.
 *
 * Holodesk passera par la même porte d'entrée, avec les mêmes commandes (INTERFACE-HOLODESK.md).
 */
import { z } from 'zod';

export const CAO_GABARITS = ['boite_couvercle', 'support', 'entretoise', 'equerre', 'attache_male_femelle', 'plaque', 'bloc', 'cylindre'] as const;
export const CAO_ELEMENTS = [
  'patte_fixation',
  'equerre',
  'bloc',
  'cylindre',
  'trou',
  'trou_fraise',
  'trou_insert',
  'rainure',
  'nervure',
  'attache_male',
  'attache_femelle',
  'clip',
] as const;
export const CAO_FACES = ['dessus', 'dessous', 'avant', 'arriere', 'gauche', 'droite'] as const;
export const CAO_MATIERES = ['PETG', 'ASA', 'PA-CF'] as const;

const dimensions = z
  .record(z.string(), z.number())
  .describe('Dimensions en millimètres, par leur nom (longueur, largeur, hauteur, epaisseur_paroi, diametre_trou…). Celles qui manquent prennent leur valeur habituelle.');

const position = z
  .tuple([z.union([z.number(), z.enum(['gauche', 'droite', 'centre'])]), z.union([z.number(), z.enum(['bas', 'haut', 'centre'])])])
  .describe('Position [u, v] en mm depuis le centre de la face (u : en travers, v : vers le haut). Mots acceptés : « bas », « haut », « gauche », « droite », « centre ».');

const face = z
  .string()
  .describe('Face de la pièce : dessus, dessous, avant, arriere, gauche, droite (« côté » = droite). Absente : la face habituelle de cet élément.');

const element = z.object({
  type: z.enum(CAO_ELEMENTS).describe('Élément tout fait à poser sur la pièce.'),
  face: face.optional(),
  position: position.optional(),
  orientation: z.number().optional().describe('Rotation de l’élément sur sa face, en degrés.'),
  parametres: dimensions.optional(),
});

const vide = z.object({});

/** Un outil CAO : son contrat pour le modèle et la commande envoyée au moteur. */
export interface OutilCao<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  /** Commande de `Session.appeler` côté Python. */
  commande: string;
  /** Valeurs ajoutées d'office à la commande. */
  fixes?: Record<string, unknown>;
  schema: S;
  /** Vrai si l'outil lance le tranchage (long : plusieurs secondes à une minute). */
  long?: boolean;
}

function outil<S extends z.ZodType>(o: OutilCao<S>): OutilCao<S> {
  return o;
}

export const OUTILS_CAO = [
  outil({
    name: 'cao_catalogue',
    commande: 'catalogue',
    description:
      'Liste les pièces de base (boîte à couvercle, support, entretoise, équerre, attache mâle/femelle…) et les éléments qu’on peut poser dessus (patte de fixation, trous, inserts, nervure, clip…), avec leurs dimensions réglables et leurs limites.',
    schema: vide,
  }),
  outil({
    name: 'cao_creer_piece',
    commande: 'creer',
    fixes: { borner: true },
    description:
      'Dessine une pièce 3D paramétrique dans FreeCAD à partir d’une description : une pièce de base (gabarit), ses dimensions en mm, sa matière, et des éléments posés dessus (trous, pattes, inserts, attaches…). Les emboîtements prennent tout seuls les jeux de référence des bacs du rover : ne donne JAMAIS de jeu toi-même, sauf si l’utilisateur en impose un (il sera refusé s’il s’écarte de la référence). Rend les dimensions de la pièce et un aperçu. Pour obtenir les fichiers à imprimer, appelle ensuite cao_finaliser_piece.',
    schema: z.object({
      nom: z.string().optional().describe('Nom court de la pièce, pour l’utilisateur.'),
      gabarit: z.enum(CAO_GABARITS).describe('Pièce de base.'),
      matiere: z.enum(CAO_MATIERES).optional().describe('Matière d’impression. Absente : PETG.'),
      parametres: dimensions.optional(),
      elements: z.array(element).max(40).optional().describe('Éléments posés sur la pièce.'),
      jeu: z.number().optional().describe('Seulement si l’utilisateur impose un jeu d’emboîtement, en mm. Sinon ne rien mettre.'),
    }),
  }),
  outil({
    name: 'cao_lire_dimensions',
    commande: 'lire_dimensions',
    description: 'Rend les dimensions de la pièce en cours (nom, valeur, minimum, maximum) et la liste des éléments posés dessus avec leur identifiant.',
    schema: vide,
  }),
  outil({
    name: 'cao_changer_dimension',
    commande: 'changer_dimension',
    description:
      'Change UNE dimension de la pièce en cours et la redessine. Donne soit la nouvelle valeur, soit un écart (« plus large de 10 » : delta 10). Pour une dimension d’un élément : « identifiant.dimension » (patte_fixation_1.largeur). Hors limites, la valeur s’arrête à la limite et c’est dit.',
    schema: z
      .object({
        nom: z.string().describe('Nom de la dimension (largeur, hauteur, epaisseur_paroi…).'),
        valeur: z.number().optional().describe('Nouvelle valeur en mm.'),
        delta: z.number().optional().describe('Écart en mm à ajouter (négatif pour enlever).'),
      })
      .refine((v) => (v.valeur === undefined) !== (v.delta === undefined), 'Donne soit « valeur », soit « delta », pas les deux.'),
  }),
  outil({
    name: 'cao_changer_matiere',
    commande: 'changer_matiere',
    description: 'Change la matière de la pièce en cours (PETG, ASA, PA-CF). Les jeux d’emboîtement suivent la matière.',
    schema: z.object({ matiere: z.enum(CAO_MATIERES) }),
  }),
  outil({
    name: 'cao_ajouter_element',
    commande: 'ajouter_element',
    description:
      'Pose un élément tout fait sur la pièce en cours : patte de fixation, équerre, bloc, cylindre, trou (simple, fraisé, pour insert à chaud), rainure, nervure de renfort, attache mâle ou femelle (queue d’aronde), clip. Il se soude à la pièce (ou la creuse pour un trou). Rend son identifiant, à garder pour le déplacer, le régler ou le retirer.',
    schema: element,
  }),
  outil({
    name: 'cao_deplacer_element',
    commande: 'deplacer_element',
    description: 'Déplace un élément déjà posé : autre face, autre position, décalage en mm, ou autre orientation.',
    schema: z.object({
      id: z.string().describe('Identifiant de l’élément (rendu par cao_ajouter_element ou cao_lire_dimensions).'),
      face: face.optional(),
      position: position.optional(),
      deplacement: z.tuple([z.number(), z.number()]).optional().describe('Décalage [du, dv] en mm depuis sa position actuelle.'),
      orientation: z.number().optional(),
    }),
  }),
  outil({
    name: 'cao_regler_element',
    commande: 'regler_element',
    description: 'Change les dimensions d’un élément déjà posé (largeur, longueur, diamètre…).',
    schema: z.object({ id: z.string(), parametres: dimensions }),
  }),
  outil({
    name: 'cao_retirer_element',
    commande: 'retirer_element',
    description: 'Retire un élément posé sur la pièce en cours.',
    schema: z.object({ id: z.string() }),
  }),
  outil({ name: 'cao_annuler', commande: 'annuler', description: 'Annule le dernier changement fait sur la pièce en cours.', schema: vide }),
  outil({ name: 'cao_retablir', commande: 'retablir', description: 'Rétablit le changement qui vient d’être annulé.', schema: vide }),
  outil({
    name: 'cao_verifier_piece',
    commande: 'verifier',
    description:
      'Vérifie la pièce en cours avant impression : elle tient sur le plateau de l’Ender 3 S1 Plus (300 × 300 × 300), épaisseurs suffisantes, volume bien fermé, emboîtements aux jeux de référence, surplombs. Dit ce qui ne va pas, en clair.',
    schema: vide,
  }),
  outil({
    name: 'cao_finaliser_piece',
    commande: 'valider',
    long: true,
    description:
      'Prépare la pièce en cours pour l’impression : fichiers STEP et STL, image, tranchage par OrcaSlicer avec le profil de l’Ender 3 S1 Plus, puis contrôle (surplombs, supports, temps, filament). Si quelque chose cloche, la pièce est corrigée et on recommence, trois fois au plus. Rend un résumé : prête ou refusée, et pourquoi. N’envoie RIEN à l’imprimante.',
    schema: vide,
  }),
] as const;

export type NomOutilCao = (typeof OUTILS_CAO)[number]['name'];

export function estOutilCao(nom: string): nom is NomOutilCao {
  return OUTILS_CAO.some((o) => o.name === nom);
}

/** La commande à envoyer au moteur pour cet appel d'outil (arguments déjà validés). */
export function commandeCao(nom: string, argumentsOutil: Record<string, unknown>): Record<string, unknown> {
  const o = OUTILS_CAO.find((x) => x.name === nom) as OutilCao | undefined;
  if (!o) throw new Error(`Outil CAO inconnu : ${nom}`);
  return { ...argumentsOutil, ...(o.fixes ?? {}), commande: o.commande };
}

// ── Ce que le moteur répond ──────────────────────────────────────────────────────────────────

export interface DimensionCao {
  nom: string;
  valeur: number;
  min: number;
  max: number;
  unite: string;
  libelle: string;
}

export interface ElementPoseCao {
  id: string;
  type: string;
  libelle: string;
  face: string;
  position: [number | string, number | string];
  orientation: number;
  dimensions: DimensionCao[];
  /** Points d'accroche de l'élément, en mm dans le repère du plateau. */
  accroches: Record<string, [number, number, number]>;
}

export interface AxeCao {
  axe: 'x' | 'y' | 'z';
  /** La dimension qui commande ce côté de la pièce. */
  dimension: string;
  taille_mm: number;
  min_mm: number;
  max_mm: number;
}

export interface PieceCao {
  nom: string;
  gabarit: string;
  libelle: string;
  matiere: string;
  dossier: string;
  dimensions: DimensionCao[];
  elements: ElementPoseCao[];
  corps: string[];
  taille_plateau_mm: [number, number, number];
  taille_piece_mm: [number, number, number];
  axes: AxeCao[];
  volume_imprimante_mm: [number, number, number];
  version: number;
  peut_annuler: boolean;
  peut_retablir: boolean;
}

export interface ReponseCao {
  ok: boolean;
  message?: string;
  raison?: string;
  piece?: PieceCao | null;
  apercu?: { glb: string; triangles: number; octets: number; ms: number; ms_total?: number; png?: string };
  id?: string;
  bornee?: boolean;
  valide?: boolean;
  final?: {
    pret_a_imprimer: boolean;
    resume: string;
    fichiers: Partial<Record<'step' | 'stl' | 'glb' | 'png' | 'gcode', string>>;
    impression: { duree_s: number | null; duree: string; filament_g: number | null; supports_generes: boolean } | null;
    essais: { essai: number; problemes: string[]; correction: string | null }[];
  };
  [autre: string]: unknown;
}

/** Ce dont les outils ont besoin : envoyer une commande au moteur et recevoir sa réponse. */
export interface PorteCao {
  appeler(commande: Record<string, unknown>, options?: { signal?: AbortSignal; long?: boolean }): Promise<ReponseCao>;
}

/** La phrase rendue au modèle après un appel : courte, en français, avec ce qui lui sert pour la suite. */
export function direReponseCao(nom: string, r: ReponseCao): string {
  if (!r.ok) return r.raison ?? 'Le dessin a échoué.';
  const morceaux: string[] = [];
  if (r.message) morceaux.push(r.message);
  if (nom === 'cao_catalogue') {
    const c = r as unknown as { pieces: { gabarit: string; libelle: string; dimensions: DimensionCao[] }[]; elements: { type: string; libelle: string; dimensions: DimensionCao[] }[] };
    const fiche = (nomFiche: string, libelle: string, d: DimensionCao[]) => `${nomFiche} (${libelle}) : ${d.map((x) => `${x.nom} ${x.min}–${x.max}`).join(', ')}`;
    return [`Pièces de base : ${c.pieces.map((p) => fiche(p.gabarit, p.libelle, p.dimensions)).join(' ; ')}.`, `Éléments : ${c.elements.map((e) => fiche(e.type, e.libelle, e.dimensions)).join(' ; ')}.`].join('\n');
  }
  const p = r.piece;
  if (p && nom !== 'cao_finaliser_piece') {
    const t = p.taille_piece_mm;
    morceaux.push(`Pièce : ${t[0]} × ${t[1]} × ${t[2]} mm (${p.matiere}).`);
    if (nom === 'cao_lire_dimensions' || nom === 'cao_creer_piece') {
      morceaux.push(`Dimensions : ${p.dimensions.map((d) => `${d.nom} = ${d.valeur} (${d.min} à ${d.max})`).join(', ')}.`);
    }
    if (p.elements.length > 0 && (nom === 'cao_lire_dimensions' || nom.includes('element') || nom === 'cao_annuler' || nom === 'cao_retablir')) {
      morceaux.push(`Éléments posés : ${p.elements.map((e) => `${e.id} (${e.libelle}, face ${e.face})`).join(', ')}.`);
    }
  }
  if (r.id) morceaux.push(`Identifiant de l’élément : ${r.id}.`);
  if (r.final?.fichiers.stl) morceaux.push(`Fichiers : ${Object.values(r.final.fichiers).join(', ')}.`);
  return morceaux.join(' ') || 'Fait.';
}
