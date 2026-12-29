/**
 * Holo desk — le service du PC : quelle pièce est dans la fenêtre, la faire redessiner par
 * l'atelier quand on la lâche, revenir à la version d'avant, garder le réglage de profondeur.
 *
 * Sans Electron : tout ce qui touche au disque ou à OpenSCAD est donné (`HoloDeps`).
 *
 * - Une pièce de l'atelier est redessinée par `fabriquerVersion` (la même étape que la discussion) :
 *   une version s'ajoute dans le dossier de la pièce, parois et trous à leur taille.
 * - Sans pièce : une boîte d'essai, qui devient une vraie pièce de l'atelier au premier changement.
 * - Un STL importé est seulement mis à l'échelle, avec l'avertissement.
 * Ce service n'a aucun moyen d'imprimer : ni imprimante, ni trancheur.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  AVERTISSEMENT_IMPORTE,
  direCotes,
  direMorceau,
  ecrireStlBinaire,
  elementsDe,
  etirerPositions,
  fabriquer,
  gabarit as gabaritNomme,
  HOLO_PARTIE_IMPORTEE,
  HOLO_QUELLE_PARTIE,
  limitesCotes,
  lireReglage,
  lireStl,
  maillageBoiteCreuse,
  morceauxDe,
  HOLO_PARTIE_DE_BASE,
  changeAussi,
  plier,
  pourquoiPas,
  redessiner,
  pieceSansElement,
  combienDe,
  sansMorceau,
  TROP_GRAND,
  type ArrondiHolo,
  type AtelierEtat,
  type Gabarit,
  type Maillage,
  type ReglageProfondeur,
  type Valeurs,
  type Vec3,
  webcamHoloPermise,
} from '@jarvis/core';
import { fabriquerVersion } from '../atelier/etapes.js';
import { nomSimple, type AtelierDeps } from '../atelier/tourAtelier.js';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import type { PartieMontree, PieceHolo, ReglagesHolo, ReponseHolo } from '../../shared/holo.js';

export type EtatPiece = Extract<AtelierEtat, { etape: 'piece' }>;

export type { PieceHolo, ReponseHolo, ReglagesHolo };

export interface HoloDeps {
  fabrication: Pick<AtelierDeps, 'racine' | 'programmes' | 'volume' | 'jour' | 'controlerBoitier' | 'numeroReserve'>;
  /** Fichier du réglage de profondeur (`userData/holo.json`). */
  fichierReglage: () => string;
  reglage: () => { arrondi?: ArrondiHolo; camFace?: string; camGauche?: string } | undefined;
  /** Les webcams que « Les yeux » disent dans une chambre ou une salle de bain : jamais allumées ici. */
  interdites?: () => string[];
  /** Enregistre le choix des webcams dans les réglages de Jarvis. */
  garderWebcams: (choix: { camFace: string; camGauche: string }) => Promise<void>;
}

const AUTRE_PIECE = 'La pièce a changé entre-temps : ce geste n’est pas appliqué.';
export const HOLO_STL_MAX_OCTETS = 40_000_000;
const VALEURS_ESSAI: Valeurs = { longueur: 80, largeur: 50, hauteur: 30 };

/** Un état « pièce » venu de la fenêtre ou de la discussion : contrôlé avant de servir. */
export function etatPieceValide(brut: unknown): EtatPiece | null {
  if (!brut || typeof brut !== 'object') return null;
  const e = brut as Partial<EtatPiece>;
  if (e.etape !== 'piece' || typeof e.dossier !== 'string' || !nomSimple(e.dossier)) return null;
  if (typeof e.gabarit !== 'string' || typeof e.nom !== 'string' || !Array.isArray(e.versions) || e.versions.length === 0 || e.versions.length > 500) return null;
  for (const v of e.versions) {
    if (!v || typeof v !== 'object' || !Number.isInteger(v.numero) || v.numero < 1) return null;
    if (v.stl !== null && (typeof v.stl !== 'string' || !nomSimple(v.stl))) return null;
    if (!v.valeurs || typeof v.valeurs !== 'object' || !Array.isArray(v.taille) || v.taille.length !== 3 || !v.taille.every((n) => Number.isFinite(n))) return null;
  }
  if (!e.versions.some((v) => v.numero === e.versionChoisie)) return null;
  return e as EtatPiece;
}

interface Importee {
  nom: string;
  /** Les états successifs (le dernier est affiché). */
  pile: Float32Array[];
  dossier: string | null;
  /** Le dernier fichier gardé : un changement annulé puis refait n'écrase rien. */
  numero: number;
}

export class HoloService {
  private etat: EtatPiece | null = null;
  private importee: Importee | null = null;
  /** Vrai dès que le Holo desk a ajouté ou choisi une version : la discussion doit le savoir. */
  private modifie = false;
  /** Le numéro de la pièce à l'écran : il change avec elle, ou quand la discussion en change la version. */
  private cle = 1;
  /** Les pièces changées ici puis quittées (autre pièce, STL ouvert) : la discussion doit encore les connaître. */
  private readonly quittees = new Map<string, EtatPiece>();
  private file: Promise<unknown> = Promise.resolve();
  private profondeur: ReglageProfondeur | null | undefined;
  /** Ce que la fenêtre a allumé en dernier. */
  private montree: PartieMontree | null = null;
  /** D'où vient chaque version faite ici (« dossier/3 » → 1) : « annule » rend celle-là, pas le numéro d'avant. */
  private readonly origines = new Map<string, number>();

  constructor(private readonly deps: HoloDeps) {}

  /** La pièce à montrer à l'ouverture : celle de la discussion, sinon celle déjà là, sinon la boîte d'essai. */
  prendre(brut: unknown): void {
    const etat = etatPieceValide(brut);
    if (!etat) return;
    // La même pièce, déjà avancée par le Holo desk : on garde la plus récente.
    if (this.etat && this.etat.dossier === etat.dossier && this.derniere(this.etat) >= this.derniere(etat) && this.modifie) return;
    const avant = this.etat?.dossier;
    this.quitter();
    const connue = this.quittees.get(etat.dossier);
    const reprise = connue !== undefined && this.derniere(connue) >= this.derniere(etat);
    this.etat = reprise ? connue : etat;
    this.modifie = reprise;
    this.quittees.delete(etat.dossier);
    if (this.importee || avant !== etat.dossier) this.cle += 1;
    this.importee = null;
  }

  /** La pièce de la fenêtre laisse la place : ce qui a été changé ici n'est pas oublié. */
  private quitter(): void {
    if (this.etat && this.modifie) this.quittees.set(this.etat.dossier, this.etat);
  }

  /** L'état à faire connaître à la discussion de l'atelier, s'il a changé ici. */
  etatModifie(dossier: string | null = null): EtatPiece | null {
    if (dossier !== null && this.etat?.dossier !== dossier) return this.quittees.get(dossier) ?? null;
    return this.modifie ? this.etat : null;
  }

  /** La discussion a repris la main sur cette pièce (elle a rendu un état) : le sien fait foi. */
  discussionAJour(etat: AtelierEtat | undefined): void {
    if (etat?.etape === 'piece') {
      if (this.etat?.dossier !== etat.dossier) this.quitter();
      this.quittees.delete(etat.dossier);
      if (this.importee || this.etat?.dossier !== etat.dossier || this.etat.versionChoisie !== etat.versionChoisie) this.cle += 1;
      this.etat = etat;
      this.importee = null;
      this.modifie = false;
    }
  }

  async piece(): Promise<PieceHolo> {
    const volume = await this.volume();
    if (this.importee) {
      const positions = this.importee.pile[this.importee.pile.length - 1]!;
      const stl = ecrireStlBinaire(positions);
      const m = lireStl(stl);
      return {
        cle: this.cle,
        nom: this.importee.nom,
        genre: 'importee',
        version: null,
        peutAnnuler: this.importee.pile.length > 1,
        tailleMm: tailleDe(m),
        minimum: null,
        maximum: null,
        volume,
        avertissement: AVERTISSEMENT_IMPORTE,
        elements: [],
        elementsSurs: false,
        stl,
      };
    }
    if (this.etat) {
      const v = this.courante(this.etat);
      const g = gabaritNomme(v.gabarit ?? this.etat.gabarit);
      if (v.stl) {
        const stl = await this.lire(this.etat.dossier, v.stl);
        if (stl) {
          const limites = g ? limitesSures(g, v.valeurs) : null;
          return {
            cle: this.cle,
            nom: this.etat.nom,
            genre: 'atelier',
            version: v.numero,
            peutAnnuler: this.versionAvant(this.etat) !== null,
            tailleMm: g ? tailleSure(g, v.valeurs, v.taille) : v.taille,
            minimum: limites?.minimum ?? null,
            maximum: limites?.maximum ?? null,
            volume,
            avertissement: g ? null : 'Je ne connais pas le modèle de cette pièce : je ne peux pas la redessiner.',
            elements: g ? elementsDe(g.id, v.valeurs) : [],
            elementsSurs: g !== undefined && g !== null && pourquoiPas(g.id, v.valeurs) === HOLO_PARTIE_DE_BASE,
            stl,
          };
        }
      }
      // Fichier disparu : on repart de la boîte d'essai, sans toucher à la pièce.
      this.etat = null;
      this.modifie = false;
      this.cle += 1;
    }
    const boite = gabaritNomme('boite')!;
    const piece = fabriquer(boite, VALEURS_ESSAI, volumeDe(volume));
    const valeurs = piece.ok ? piece.valeurs : VALEURS_ESSAI;
    const n = (id: string, defaut: number) => (typeof valeurs[id] === 'number' ? (valeurs[id] as number) : defaut);
    const limites = limitesSures(boite, valeurs);
    return {
      cle: this.cle,
      nom: 'Boîte d’essai',
      genre: 'essai',
      version: null,
      peutAnnuler: false,
      tailleMm: [n('longueur', 80), n('largeur', 50), n('hauteur', 30)],
      minimum: limites?.minimum ?? null,
      maximum: limites?.maximum ?? null,
      volume,
      avertissement: null,
      elements: [],
      elementsSurs: true,
      stl: ecrireStlBinaire(maillageBoiteCreuse(n('longueur', 80), n('largeur', 50), n('hauteur', 30), n('paroi', 2), n('fond', 2))),
    };
  }

  /** La pièce lâchée avec de nouvelles cotes (mm) : l'atelier la redessine. Une demande à la fois. */
  redessiner(demande: unknown, cle: unknown = this.cle): Promise<ReponseHolo> {
    return this.enFile(async () => (cle === this.cle ? this.faireRedessiner(demande) : { ok: false, raison: AUTRE_PIECE }));
  }

  /** La fenêtre dit ce que le doigt montre. Rien ne change sur la pièce. */
  montrer(brut: unknown): void {
    const m = brut as Partial<PartieMontree> | null;
    const bon = m && typeof m.id === 'string' && /^(?:base|(?:decoupe|ajout|morceau):\d{1,3})$/.test(m.id) && Number.isInteger(m.cle) && (m.version === null || Number.isInteger(m.version));
    this.montree = bon ? { id: m.id!, cle: m.cle!, version: m.version! } : null;
  }

  /** Une partie est allumée sur la pièce affichée (`base` compte : la réponse dira pourquoi elle reste). */
  partieAllumee(): boolean {
    return this.montree?.cle === this.cle && this.montree.version === (this.importee || !this.etat ? null : this.courante(this.etat).numero);
  }

  /** Combien de parties de la pièce affichée portent ce nom ; 0 pour un fichier importé ou la boîte d'essai. */
  combienDe(mot: string): number {
    return this.importee || !this.etat ? 0 : combienDe(this.courante(this.etat).valeurs, mot);
  }

  /**
   * « Dégage ça » : une version de plus, sans la partie allumée. `mot` : ce que la phrase nomme (« ce trou »).
   * Rien d'allumé, ou allumé sur une autre version : la question est posée, jamais une partie devinée.
   */
  enlever(mot: string | null = null): Promise<ReponseHolo> {
    const montree = this.montree;
    return this.enFile(async () => {
      if (this.importee) return this.enleverMorceau(this.importee, montree, mot);
      const v = this.etat ? this.courante(this.etat) : null;
      if (!montree || montree.cle !== this.cle || montree.version !== (v?.numero ?? null)) return { ok: false, raison: HOLO_QUELLE_PARTIE };
      const id = this.etat ? (v!.gabarit ?? this.etat.gabarit) : 'boite';
      const valeurs = v ? v.valeurs : VALEURS_ESSAI;
      const sans = pieceSansElement(valeurs, montree.id);
      if (!sans) return { ok: false, raison: pourquoiPas(id, valeurs) };
      if (mot && !sans.mots.includes(mot) && !plier(sans.nom).includes(mot)) return { ok: false, raison: `Ce qui est allumé, c’est : ${sans.nom}. Montre l’autre partie, ou dis « dégage ça » pour enlever celle-ci.` };
      const g = gabaritNomme(id);
      if (!g) return { ok: false, raison: pourquoiPas(id, valeurs) };
      const aussi = changeAussi(g.id, valeurs, montree.id);
      const reponse = await this.nouvelleVersion(g, sans.valeurs, `sans : ${sans.nom}`, true);
      // Refusé : la partie reste allumée dans la fenêtre, elle le reste ici aussi.
      if (!reponse.ok) return reponse;
      this.montree = null;
      return { ...reponse, message: `Enlevé : ${sans.nom}. ${reponse.message}${aussi ? ` ${aussi}` : ''} Dis « annule » pour le remettre.` };
    });
  }

  /** « annule », ou le geste « revenir » sur une pièce déjà en place : la version d'avant. */
  annuler(): Promise<ReponseHolo> {
    return this.enFile(async () => {
      if (this.importee) {
        if (this.importee.pile.length < 2) return { ok: false, raison: 'Il n’y a pas de version d’avant.' };
        this.importee.pile.pop();
        // Les morceaux ne sont plus numérotés pareil : ce qui était montré ne vaut plus.
        this.cle += 1;
        return { ok: true, piece: await this.piece(), message: 'Revenu à la pièce d’avant.', notes: [] };
      }
      if (!this.etat) return { ok: false, raison: 'Il n’y a pas de version d’avant.' };
      const avant = this.versionAvant(this.etat);
      if (!avant) return { ok: false, raison: 'Il n’y a pas de version d’avant.' };
      this.etat = { ...this.etat, versionChoisie: avant.numero };
      this.modifie = true;
      return { ok: true, piece: await this.piece(), message: `Revenu à la version ${avant.numero} (${direCotes(avant.taille)}).`, notes: [] };
    });
  }

  /** Un fichier STL ouvert depuis le Holo desk : seulement mis à l'échelle ensuite. */
  importer(octets: Uint8Array, nom: string): Promise<ReponseHolo> {
    return this.enFile(async () => {
      if (octets.byteLength > HOLO_STL_MAX_OCTETS) return { ok: false, raison: 'Ce fichier STL est trop gros (plus de 40 Mo).' };
      let m: Maillage;
      try {
        m = lireStl(octets);
      } catch (error) {
        return { ok: false, raison: `Fichier STL illisible : ${error instanceof Error ? error.message : String(error)}` };
      }
      if (m.triangles === 0) return { ok: false, raison: 'Ce fichier STL est vide.' };
      this.importee = { nom: nom.replace(/\.stl$/i, '').slice(0, 60) || 'Pièce importée', pile: [m.positions], dossier: null, numero: 0 };
      this.quitter();
      this.cle += 1;
      this.etat = null;
      this.modifie = false;
      return { ok: true, piece: await this.piece(), message: AVERTISSEMENT_IMPORTE, notes: [] };
    });
  }

  async reglages(): Promise<ReglagesHolo> {
    if (this.profondeur === undefined) {
      const lu = await readStateFile(this.deps.fichierReglage(), jsonParser((d) => d as { profondeur?: unknown })).catch(() => null);
      this.profondeur = lu && (lu.status === 'ok' || lu.status === 'restored') ? lireReglage(lu.value.profondeur) : null;
    }
    const r = this.deps.reglage();
    return { arrondi: r?.arrondi === 'mm' ? 'mm' : 'dixieme', camFace: r?.camFace ?? '', camGauche: r?.camGauche ?? '', profondeur: this.profondeur, interdites: this.deps.interdites?.() ?? [] };
  }

  /** Garde le réglage de profondeur (trois nombres et une date). C'est la seule chose enregistrée. */
  async garderProfondeur(brut: unknown): Promise<boolean> {
    const reglage = brut === null ? null : lireReglage(brut);
    if (brut !== null && !reglage) return false;
    this.profondeur = reglage;
    await writeStateFile(this.deps.fichierReglage(), JSON.stringify({ profondeur: reglage }, null, 2), { parse: jsonParser() });
    return true;
  }

  async garderWebcams(brut: unknown): Promise<boolean> {
    const c = brut as { camFace?: unknown; camGauche?: unknown } | null;
    if (!c || typeof c.camFace !== 'string' || typeof c.camGauche !== 'string' || c.camFace.length > 120 || c.camGauche.length > 120) return false;
    const interdites = this.deps.interdites?.() ?? [];
    if ([c.camFace, c.camGauche].some((nom) => nom !== '' && !webcamHoloPermise(nom, interdites))) return false;
    await this.deps.garderWebcams({ camFace: c.camFace, camGauche: c.camGauche });
    return true;
  }

  // ── intérieur ──────────────────────────────────────────────────────────────────────────────

  private enFile<T>(travail: () => Promise<T>): Promise<T> {
    const suite = this.file.then(travail, travail);
    this.file = suite.catch(() => undefined);
    return suite;
  }

  private derniere(etat: EtatPiece): number {
    return Math.max(...etat.versions.map((v) => v.numero));
  }

  private courante(etat: EtatPiece): EtatPiece['versions'][number] {
    return etat.versions.find((v) => v.numero === etat.versionChoisie) ?? etat.versions[etat.versions.length - 1]!;
  }

  /** La version d'où vient celle affichée ; faite par la discussion : la précédente. */
  private versionAvant(etat: EtatPiece): EtatPiece['versions'][number] | null {
    const origine = this.origines.get(`${etat.dossier}/${etat.versionChoisie}`);
    const rendues = etat.versions.filter((v) => v.numero < etat.versionChoisie && v.stl);
    return rendues.find((v) => v.numero === origine) ?? rendues.sort((a, b) => b.numero - a.numero)[0] ?? null;
  }

  private async volume(): Promise<Vec3> {
    const v = await this.deps.fabrication.volume();
    return [v.x, v.y, v.z];
  }

  private async lire(dossier: string, fichier: string): Promise<Uint8Array | null> {
    if (!nomSimple(dossier) || !nomSimple(fichier)) return null;
    try {
      return new Uint8Array(await readFile(join(this.deps.fabrication.racine, dossier, fichier)));
    } catch {
      return null;
    }
  }

  private async faireRedessiner(brut: unknown): Promise<ReponseHolo> {
    if (!Array.isArray(brut) || brut.length !== 3 || !brut.every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 100_000)) {
      return { ok: false, raison: 'Cotes illisibles.' };
    }
    const demande = brut as Vec3;
    const cle = this.cle;
    const volume = await this.volume();
    if (cle !== this.cle) return { ok: false, raison: AUTRE_PIECE };
    if (this.importee) return this.agrandirImportee(demande, volume);

    const v = this.etat ? this.courante(this.etat) : null;
    const g = gabaritNomme(this.etat ? (v!.gabarit ?? this.etat.gabarit) : 'boite');
    if (!g) return { ok: false, raison: 'Je ne connais pas le modèle de cette pièce : je ne peux pas la redessiner.' };
    const valeurs = v ? v.valeurs : VALEURS_ESSAI;
    const plan = redessiner(g, valeurs, demande, volumeDe(volume));
    if (!plan.ok) return { ok: false, raison: plan.raison };
    const reponse = await this.nouvelleVersion(g, plan.valeurs, plan.changement, false);
    return reponse.ok ? { ...reponse, notes: [...plan.notes, ...reponse.notes] } : reponse;
  }

  /** `strict` : un contrôle raté ne change rien à l'écran (la version d'avant reste la bonne). */
  private async nouvelleVersion(g: Gabarit, valeurs: Valeurs, changement: string, strict: boolean): Promise<ReponseHolo> {
    const cle = this.cle;
    const base = this.etat;
    const resultat = await fabriquerVersion({ gabarit: g.id, valeurs, ...(base ? { base } : {}), changement }, this.deps.fabrication);
    const etat = resultat.produit?.etat;
    if (strict && !resultat.ok) return { ok: false, raison: `Sans cette partie, la pièce n’est pas bonne : ${resultat.raison ?? 'un contrôle a raté.'} Je n’ai rien changé.` };
    if (!etat) return { ok: false, raison: resultat.raison ?? 'L’atelier n’a pas pu redessiner la pièce.' };
    if (base && base.dossier === etat.dossier) this.origines.set(`${etat.dossier}/${etat.versionChoisie}`, base.versionChoisie);
    if (cle !== this.cle) {
      // La discussion a changé la pièce, ou en a montré une autre, pendant le dessin : c'est elle qui compte.
      // La version faite reste sur le disque ; pour une autre pièce, elle n'est pas oubliée.
      if (this.etat?.dossier !== etat.dossier) this.quittees.set(etat.dossier, etat);
      return { ok: false, raison: AUTRE_PIECE };
    }
    this.etat = etat;
    this.modifie = true;
    const notes = [...resultat.avertissements, ...(resultat.ok ? [] : [resultat.raison ?? 'Un contrôle de la pièce a raté.'])];
    return { ok: true, piece: await this.piece(), message: `Version ${etat.versionChoisie} : ${direCotes(this.courante(etat).taille)}.`, notes };
  }

  /** Un fichier importé : un morceau détaché s'enlève entier, les autres restent fermés. Rien n'est coupé. */
  private async enleverMorceau(importee: Importee, montree: PartieMontree | null, mot: string | null): Promise<ReponseHolo> {
    const positions = importee.pile[importee.pile.length - 1]!;
    const morceaux = morceauxDe(positions);
    if (!morceaux) return { ok: false, raison: HOLO_PARTIE_IMPORTEE };
    if (!montree || montree.cle !== this.cle || !montree.id.startsWith('morceau:')) return { ok: false, raison: HOLO_QUELLE_PARTIE };
    const numero = Number(montree.id.slice('morceau:'.length));
    const reste = sansMorceau(positions, morceaux, numero);
    if (!reste) return { ok: false, raison: HOLO_QUELLE_PARTIE };
    const nom = direMorceau(morceaux, numero);
    if (mot) return { ok: false, raison: `Sur un fichier venu d’ailleurs, je ne sais pas si c’est un ${mot}. Ce qui est allumé, c’est un ${nom} : dis « dégage ça » pour l’enlever.` };
    this.montree = null;
    this.cle += 1;
    this.empiler(importee, reste);
    const notes = await this.garderImportee(importee, reste);
    return { ok: true, piece: await this.piece(), message: `Enlevé : ${nom}. Dis « annule » pour le remettre.`, notes };
  }

  private empiler(importee: Importee, positions: Float32Array): void {
    importee.pile.push(positions);
    if (importee.pile.length > 20) importee.pile.splice(1, 1);
  }

  private async agrandirImportee(demande: Vec3, volume: Vec3): Promise<ReponseHolo> {
    const importee = this.importee!;
    const positions = importee.pile[importee.pile.length - 1]!;
    const taille = tailleDe(lireStl(ecrireStlBinaire(positions)));
    for (const axe of [0, 1, 2] as const) {
      if (demande[axe] > volume[axe]) return { ok: false, raison: `${direCotes(demande)} : ${TROP_GRAND} (${volume.join(' × ')} mm).` };
    }
    const echelle: Vec3 = [demande[0] / Math.max(1e-6, taille[0]), demande[1] / Math.max(1e-6, taille[1]), demande[2] / Math.max(1e-6, taille[2])];
    const etire = etirerPositions(positions, echelle);
    this.montree = null;
    this.empiler(importee, etire);
    const notes = await this.garderImportee(importee, etire);
    return { ok: true, piece: await this.piece(), message: `Pièce agrandie : ${direCotes(demande)}. ${AVERTISSEMENT_IMPORTE}`, notes };
  }

  /** Le fichier changé est gardé dans le dossier de l'atelier, à part des pièces dessinées. Rend ce qu'il faut en dire. */
  private async garderImportee(importee: Importee, positions: Float32Array): Promise<string[]> {
    try {
      const racine = this.deps.fabrication.racine;
      if (!importee.dossier) {
        const pris = new Set(existsSync(racine) ? await readdir(racine) : []);
        for (let n = 1; ; n += 1) {
          const nom = `${this.deps.fabrication.jour()}-stl-importe-${n}`;
          if (!pris.has(nom)) {
            importee.dossier = nom;
            break;
          }
        }
      }
      const chemin = join(racine, importee.dossier!);
      await mkdir(chemin, { recursive: true });
      importee.numero += 1;
      const fichier = join(chemin, `v${importee.numero}.stl`);
      await writeFile(fichier, ecrireStlBinaire(positions));
      return [`Fichier gardé : ${fichier}`];
    } catch {
      return ['Je n’ai pas pu garder le fichier changé sur le disque.'];
    }
  }
}

function tailleDe(m: Maillage): Vec3 {
  return [m.max[0] - m.min[0], m.max[1] - m.min[1], m.max[2] - m.min[2]];
}

function volumeDe(v: Vec3): { x: number; y: number; z: number } {
  return { x: v[0], y: v[1], z: v[2] };
}

function tailleSure(g: NonNullable<ReturnType<typeof gabaritNomme>>, valeurs: Valeurs, defaut: Vec3): Vec3 {
  try {
    const t = g.taille(valeurs);
    return t.every((n) => Number.isFinite(n) && n > 0) ? t : defaut;
  } catch {
    return defaut;
  }
}

function limitesSures(g: NonNullable<ReturnType<typeof gabaritNomme>>, valeurs: Valeurs): { minimum: Vec3; maximum: Vec3 } | null {
  try {
    return limitesCotes(g, valeurs);
  } catch {
    return null;
  }
}
