/**
 * L'examen d'un modèle, lancé des réglages (carte 14). Il ne prend qu'un modèle déjà installé, ne télécharge rien et ne
 * change aucun réglage. Un seul à la fois ; un jeu, une discussion ou une mission passe avant : l'examen s'arrête et le dit.
 */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import {
  EPREUVES,
  NOM_EPREUVE,
  notesDuBanc,
  passerParole,
  type BenchTaskResult,
  type Interroge,
  type LLMProvider,
  ROLES_MODELE,
  type ChangementReglage,
  type ResultatExamen,
  type RoleModele,
} from '@jarvis/core';
import type { EtatExamen } from '../../shared/ipc.js';

const Note = z.object({ reussies: z.number(), total: z.number() });
const Resultat = z.object({ modele: z.string(), le: z.number(), notes: z.partialRecord(z.enum(EPREUVES), Note), secondes: z.number().nullable(), rates: z.array(z.string()) });
const Fichier = z.object({ version: z.literal(1), examens: z.array(Resultat), avant: z.partialRecord(z.enum(ROLES_MODELE), z.object({ modele: z.string(), retour: z.array(z.object({ chemin: z.array(z.string()).min(1), valeur: z.unknown().optional() })) })).default({}) });
/** Le modèle d'avant, et les champs exacts à remettre. */
export interface Avant {
  modele: string;
  retour: ChangementReglage[];
}
interface Garde {
  examens: ResultatExamen[];
  avant: Partial<Record<RoleModele, Avant>>;
}
const GARDES = 12;

export interface ExamenDeps {
  file: () => string;
  installe: (modele: string) => Promise<boolean>;
  /** Le modèle tel que Jarvis s'en servirait pour parler. */
  fournisseur: (modele: string) => LLMProvider;
  /** Le banc du modèle de code. `null` : pas possible sur ce PC. */
  banc: ((modele: string, signal: AbortSignal, avance: (fait: number, sur: number) => void) => Promise<BenchTaskResult[]>) | null;
  /** Avant de charger : la carte graphique est-elle rendue par l'autre serveur ? Lève sinon. */
  preparer?: (modele: string) => Promise<void>;
  /** Revenir rendrait-il vraiment ce modèle, avec les réglages de maintenant ? Sinon le bouton ne se montre pas. */
  revient?: (role: RoleModele, avant: Avant) => boolean;
  /** Jarvis se sert de ce modèle en ce moment : le laisser chargé. */
  garder?: (modele: string) => boolean;
  /** Rend la carte graphique. */
  decharger: (modele: string) => Promise<unknown>;
  /** Pourquoi il faut laisser la place maintenant ; `null` : la voie est libre. */
  occupe: () => string | null;
  veilleMs?: number;
  log?(line: string): void;
}

export class ExamenModeles {
  private vu: Garde | null = null;
  private enCours: { modele: string; texte: string; arret: AbortController } | null = null;
  private dit: string | null = null;

  constructor(private readonly deps: ExamenDeps) {}

  async etat(): Promise<EtatExamen> {
    const { enCours, dit } = this;
    const { examens, avant } = await this.lire();
    const noms = Object.fromEntries(Object.entries(avant).flatMap(([role, un]) => (this.deps.revient?.(role as RoleModele, un) === false ? [] : [[role, un.modele]])));
    return { examens, avant: noms, enCours: enCours && { modele: enCours.modele, texte: enCours.texte }, dit };
  }

  get passe(): boolean {
    return this.enCours !== null;
  }

  async retour(role: RoleModele): Promise<ChangementReglage[] | null> {
    return (await this.lire()).avant[role]?.retour ?? null;
  }

  arreter(): void {
    this.enCours?.arret.abort(new Error('Examen arrêté.'));
  }

  /** Lance l'examen et rend l'état tout de suite ; la fenêtre le relit ensuite. */
  async lancer(modele: string): Promise<EtatExamen> {
    const nom = modele.trim();
    if (this.enCours) return this.etat();
    const pris = this.deps.occupe();
    if (pris) this.dit = `${pris} L’examen attendra : relance-le après.`;
    else if (!nom || !(await this.deps.installe(nom))) this.dit = `« ${nom} » n’est pas dans Ollama. Jarvis ne télécharge rien sans ton accord.`;
    else if (!this.enCours) {
      this.dit = null;
      this.enCours = { modele: nom, texte: 'Je charge le modèle…', arret: new AbortController() };
      void this.passer(nom, this.enCours.arret);
    }
    return this.etat();
  }

  private async passer(modele: string, arret: AbortController): Promise<void> {
    const veille = setInterval(() => {
      const pris = this.deps.occupe();
      if (pris) arret.abort(new Error(`${pris} J’ai arrêté l’examen : relance-le après.`));
    }, this.deps.veilleMs ?? 1_000);
    const texte = (t: string): void => {
      if (this.enCours) this.enCours.texte = t;
    };
    try {
      const { signal } = arret;
      await this.deps.preparer?.(modele);
      const parole = await passerParole(this.interroge(modele), signal, (epreuve, fait, sur) => texte(`${NOM_EPREUVE[epreuve]} : ${fait} sur ${sur}`));
      signal.throwIfAborted();
      const banc = this.deps.banc ? notesDuBanc(await this.deps.banc(modele, signal, (fait, sur) => texte(`Outils et code : ${fait} sur ${sur}`))) : { notes: {}, rates: [] };
      signal.throwIfAborted();
      await this.garder({ modele, le: Date.now(), notes: { ...parole.notes, ...banc.notes }, secondes: parole.secondes, rates: [...parole.rates, ...banc.rates] });
      this.dit = null;
    } catch (error) {
      // Un examen arrêté en route n'a pas de note : on ne compare jamais une moitié à un tout.
      const raison = arret.signal.aborted ? arret.signal.reason : error;
      this.dit = raison instanceof Error && raison.message ? raison.message : 'L’examen s’est arrêté.';
      this.deps.log?.(`[examen] ${modele} : ${this.dit}`);
    } finally {
      clearInterval(veille);
      if (!this.deps.garder?.(modele)) await this.deps.decharger(modele).catch(() => undefined);
      this.enCours = null;
    }
  }

  private interroge(modele: string): Interroge {
    const provider = this.deps.fournisseur(modele);
    return async ({ system, messages, maxTokens, signal }) => {
      const debut = Date.now();
      let text = '';
      for await (const event of provider.streamChat({ system, messages: [...messages], maxTokens, temperature: 0, signal })) {
        if (event.type === 'text') text += event.delta;
        else if (event.type === 'error') throw new Error(event.message);
      }
      return { text, attenteMs: Date.now() - debut };
    };
  }

  /** Le modèle de ce rôle vient d'être changé dans cette page. */
  async remplace(role: RoleModele, ancien: Avant): Promise<void> {
    if (!ancien.modele) return;
    const { examens, avant } = await this.lire();
    await this.ecrire({ examens, avant: { ...avant, [role]: ancien } });
  }

  private async lire(): Promise<Garde> {
    if (this.vu) return this.vu;
    try {
      const { examens, avant } = Fichier.parse(JSON.parse(await readFile(this.deps.file(), 'utf8')));
      this.vu = { examens, avant } as Garde;
    } catch {
      this.vu = { examens: [], avant: {} };
    }
    return this.vu;
  }

  private async garder(resultat: ResultatExamen): Promise<void> {
    const { examens, avant } = await this.lire();
    await this.ecrire({ examens: [resultat, ...examens.filter((un) => un.modele !== resultat.modele)].slice(0, GARDES), avant });
  }

  private async ecrire(garde: Garde): Promise<void> {
    this.vu = garde;
    const file = this.deps.file();
    const temp = `${file}.tmp`;
    try {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(temp, JSON.stringify({ version: 1, ...garde }, null, 1));
      await rename(temp, file);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      this.deps.log?.(`[examen] résultat pas gardé sur le disque : ${String(error)}`);
    }
  }
}
