/**
 * Holo desk — ce qui passe entre le PC et la fenêtre du Holo desk (types seulement).
 * La fenêtre ne reçoit que le dessin de la pièce et ses cotes.
 */
import type { ArrondiHolo, DemandeCouleurs, ElementPiece, ReglageProfondeur, Vec3 } from '@jarvis/core';

export interface PieceHolo {
  /** Change quand la fenêtre passe à une autre pièce : un geste fait sur l'une ne vaut jamais pour l'autre. */
  cle: number;
  nom: string;
  /** `atelier` : née d'un gabarit ; `essai` : la boîte d'essai ; `importee` : un STL ouvert. */
  genre: 'atelier' | 'essai' | 'importee';
  /** « Version 3 », ou `null`. */
  version: number | null;
  /** Vrai s'il y a une version d'avant à laquelle revenir. */
  peutAnnuler: boolean;
  tailleMm: Vec3;
  /** Plus petite et plus grande taille possibles, côté par côté (`null` : pas de limite propre). */
  minimum: Vec3 | null;
  maximum: Vec3 | null;
  /** Limite de l'imprimante, en mm. */
  volume: Vec3;
  avertissement: string | null;
  /** Ce qui peut s'enlever en le montrant : ouvertures et ajouts (pièce de l'atelier seulement). */
  elements: ElementPiece[];
  /** Vrai : tout ce qui n'est pas un élément est la forme même de la pièce. Faux : une partie peut être mal connue. */
  elementsSurs: boolean;
  /** Le fichier STL (octets). */
  stl: Uint8Array;
}

export type ReponseHolo = { ok: true; piece: PieceHolo; message: string; notes: string[] } | { ok: false; raison: string };

export interface ReglagesHolo {
  arrondi: ArrondiHolo;
  camFace: string;
  camGauche: string;
  profondeur: ReglageProfondeur | null;
  /** Webcams notées dans une chambre ou une salle de bain par « Les yeux » : jamais allumées. */
  interdites: string[];
}

/** La partie allumée dans la fenêtre : un élément, un morceau d'un fichier importé (« morceau:1 »), ou `base` pour la forme même de la pièce. Liée à la version affichée. */
export interface PartieMontree {
  id: string;
  cle: number;
  version: number | null;
}

export type EvenementFenetreHolo = { type: 'piece' } | { type: 'remettre' } | { type: 'zones'; demande: DemandeCouleurs } | { type: 'reponse'; reponse: ReponseHolo };

/** Ce que la page du Holo desk peut demander au PC (`window.jarvisHolo`). */
export interface PontHolo {
  piece(): Promise<PieceHolo | null>;
  reglages(): Promise<ReglagesHolo | null>;
  redessiner(cotesMm: Vec3, cle: number): Promise<ReponseHolo>;
  annuler(): Promise<ReponseHolo>;
  /** La partie allumée ; `null` : plus rien. Montrer n'enlève rien : c'est la phrase qui le demande. */
  montrer(montree: PartieMontree | null): void;
  /** Ouvre le choix d'un fichier STL ; `null` si annulé. */
  importer(): Promise<ReponseHolo | null>;
  garderProfondeur(reglage: ReglageProfondeur | null): Promise<boolean>;
  garderWebcams(choix: { camFace: string; camGauche: string }): Promise<boolean>;
  fermer(): void;
  surEvenement(ecouteur: (evenement: EvenementFenetreHolo) => void): () => void;
}
