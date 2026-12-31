/**
 * Le journal des ratés (carte 11b) : `userData/rates/rates.json`, sur ce PC. Un seul endroit : une phrase (« c'est faux »),
 * le bouton « C'était faux », ou une réponse du carnet dite fausse.
 *
 * - Noté en silence, sans modèle et sans question ; la phrase suit ensuite son chemin.
 * - L'équipe ne reçoit que `rates-pour-l-equipe.json` : titres, comptes, outils ; jamais une phrase de l'utilisateur.
 * - Effacer efface partout : le journal, sa copie de secours, le fichier de l'équipe, et la fiche de correction qui en venait.
 * - Aucun texte dans un journal technique, ni dans la sauvegarde, ni dans un jeu d'entraînement.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ajouterRate,
  aRanger,
  correctionsSchema,
  demandeSesRates,
  demandeTriRates,
  direRates,
  echangeRate,
  effacerRate,
  journalRatesSchema,
  journalVide,
  lireRate,
  motDuMatin,
  pourLEquipe,
  rangerRates,
  redemande,
  tachesRates,
  tourPublic,
  TRI_RATES_PROMPT,
  type ChatMessage,
  type CorrectionRate,
  type GenreRate,
  type JournalRates,
  type LearningRecord,
  type Rate,
} from '@jarvis/core';
import type { VueRates } from '../../shared/ipc.js';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

const lire = jsonParser((data) => journalRatesSchema.parse(data));
const lireCorrections = jsonParser((data) => correctionsSchema.parse(data));
/** Il redit ce qu'il voulait juste après. */
const SUITE_MS = 2 * 60_000;
export const FICHIER_RATES_EQUIPE = 'rates-pour-l-equipe.json';
/** Écrit par l'équipe (`equipe/rates.mjs --corrige`). */
export const FICHIER_CORRIGES = 'rates-corriges.json';

export interface RatesDeps {
  dir(): string;
  /** Le dossier de l'équipe, s'il existe sur ce PC. */
  teamDir(): string | null;
  /** Les corrections apprises : celle qui répète un raté effacé part avec lui. */
  memoire?: { listLearning(): Promise<readonly LearningRecord[]>; deleteLearning(id: string): Promise<unknown> };
  now?(): number;
  log?(line: string): void;
}

export class RatesService {
  private file: Promise<unknown> = Promise.resolve();
  /** Le dernier raté noté dans chaque discussion, s'il manque ce qu'il voulait. */
  private readonly attend = new Map<string, { id: string; demande: string; jusqua: number }>();

  constructor(private readonly deps: RatesDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private fichier(): string {
    return join(this.deps.dir(), 'rates.json');
  }

  /**
   * Après le tour où il a dit `dit` : se plaignait-il de la réponse d'avant ? `conversation` : telle qu'avant ce tour.
   * `apres` : la discussion une fois le tour écrit ; privé ou introuvable, rien n'est gardé. Ne lève jamais.
   */
  async entend(dit: string, conversation: { id: string; messages: readonly ChatMessage[] }, equipe: string | null, apres?: () => Promise<readonly ChatMessage[]>): Promise<void> {
    try {
      const attendu = this.attend.get(conversation.id);
      this.attend.delete(conversation.id);
      const echange = echangeRate(conversation.messages, this.now());
      const lu = echange && lireRate(dit, echange);
      const suite = !lu && attendu !== undefined && this.now() < attendu.jusqua && redemande(dit, attendu.demande);
      if ((!lu && !suite) || (apres && !tourPublic(await apres(), dit))) return;
      if (suite) return await this.completer(attendu.id, dit.trim().slice(0, 500));
      if (!lu) return;
      const deja = (await this.journal()).rates.findLast((one) => one.demande === echange.demande && one.reponse === echange.reponse);
      if (deja || echange.redite) {
        // « C'est faux », puis « t'as rien compris, je voulais… » : le même raté, un peu plus clair.
        if (deja && lu.voulu && !deja.voulu) await this.completer(deja.id, lu.voulu);
        else if (deja && !deja.voulu) this.attendre(conversation.id, deja);
        // Un ancien raté pareil compte à nouveau ; une redite, ou un clic sur le bouton juste avant, non.
        if (!deja || echange.redite || this.now() - deja.le < SUITE_MS) return;
      }
      const rate = await this.noter({ ...echange, genre: lu.genre, dit, voulu: lu.voulu, equipe });
      if (!lu.voulu) this.attendre(conversation.id, rate);
    } catch (error) {
      this.panne('non noté', error);
    }
  }

  private attendre(conversation: string, rate: Rate): void {
    this.attend.set(conversation, { id: rate.id, demande: rate.demande, jusqua: this.now() + SUITE_MS });
  }

  private completer(id: string, voulu: string): Promise<void> {
    return this.changer((journal) => ({ ...journal, rates: journal.rates.map((one) => (one.id === id ? { ...one, voulu } : one)) }));
  }

  /** Le bouton « C'était faux ». L'écran ne connaît pas l'identifiant du message : son texte et son rang, compté depuis la fin. */
  async bouton(messages: readonly ChatMessage[], reponse: string, rang: number, equipe: string | null): Promise<{ ok: boolean; text: string }> {
    try {
      const siens = messages.filter((one) => one.role === 'assistant' && one.content.trim());
      const pareils = siens.filter((one) => one.content.trim() === reponse.trim());
      const contenus = siens.filter((one) => one.content.trim().length > 20 && reponse.includes(one.content.trim()));
      // Dans le doute, rien : noter une autre réponse que la sienne serait pire.
      const message = pareils.length ? pareils.at(-1 - rang) : contenus.length === 1 ? contenus[0] : undefined;
      const echange = message ? echangeRate(messages, this.now(), message.id) : null;
      if (!echange) return { ok: false, text: 'Cette réponse est privée, ou je ne la retrouve plus : rien n’est noté.' };
      const deja = (await this.journal()).rates.some((one) => one.demande === echange.demande && one.reponse === echange.reponse);
      if (!deja) await this.noter({ ...echange, genre: 'faux', dit: null, voulu: null, equipe });
      return { ok: true, text: 'Noté.' };
    } catch (error) {
      this.panne('bouton non noté', error);
      return { ok: false, text: 'Je n’ai pas réussi à le noter.' };
    }
  }

  /** Une réponse du carnet, dite fausse dans les réglages (carte 10d). */
  async duCarnet(entree: { titre: string; reponse: string }): Promise<void> {
    try {
      if ((await this.journal()).rates.some((one) => one.demande === entree.titre.slice(0, 500) && one.genre === 'faux')) return;
      await this.noter({ demande: entree.titre.slice(0, 500), reponse: entree.reponse.slice(0, 1_500), outils: [], genre: 'faux', dit: null, voulu: null, equipe: 'web' });
    } catch (error) {
      this.panne('carnet non noté', error);
    }
  }

  private async noter({ demande, reponse, outils, genre, dit, voulu, equipe }: Pick<Rate, 'demande' | 'reponse' | 'outils' | 'dit' | 'voulu' | 'equipe'> & { genre: GenreRate }): Promise<Rate> {
    const rate: Rate = { id: randomBytes(6).toString('hex'), le: this.now(), genre, dit: dit?.trim().slice(0, 500) ?? null, demande, reponse, outils, equipe, voulu, groupe: null };
    await this.changer((journal) => ajouterRate(journal, rate));
    return rate;
  }

  /** « Quels sont tes ratés ? », « qu'est-ce que tu as corrigé ? ». `null` : une autre phrase. */
  async answer(dit: string): Promise<string | null> {
    if (!demandeSesRates(dit)) return null;
    return direRates(await this.journal(), await this.corrections(), this.now());
  }

  async matin(): Promise<string> {
    return motDuMatin(await this.corrections(), this.now());
  }

  async vue(): Promise<VueRates> {
    const journal = await this.journal();
    const recents = [...journal.rates].reverse();
    const taches = tachesRates(journal);
    return { taches: taches.map((one) => ({ ...one, rates: recents.filter((rate) => rate.groupe === one.id) })), seuls: recents.filter((one) => !one.groupe) };
  }

  /** `id` : un raté ; absent : tous. */
  async effacer(id?: string): Promise<VueRates> {
    const partis = (await this.journal()).rates.filter((one) => !id || one.id === id);
    await this.changer((journal) => (id ? effacerRate(journal, id) : journalVide()), true);
    this.attend.clear();
    const dits = new Set(partis.flatMap((one) => (one.dit ? [one.dit.trim()] : [])));
    for (const fiche of (await this.deps.memoire?.listLearning()) ?? []) if (fiche.type === 'correction' && dits.has(fiche.content.trim())) await this.deps.memoire!.deleteLearning(fiche.id);
    return this.vue();
  }

  async resteARanger(): Promise<boolean> {
    return aRanger(await this.journal()).length > 0;
  }

  /** Le tri du soir. `ask` : le modèle local. Rien n'est rangé si sa réponse ne se lit pas. */
  async ranger(ask: (system: string, user: string) => Promise<string>): Promise<{ lus: number; ranges: number }> {
    const avant = await this.journal();
    const lus = aRanger(avant);
    if (!lus.length) return { lus: 0, ranges: 0 };
    const reponse = await ask(TRI_RATES_PROMPT, demandeTriRates(avant));
    let ranges = 0;
    await this.changer((journal) => {
      // Un raté effacé ou ajouté pendant la question : les numéros ne vont plus, on recommencera.
      if (aRanger(journal).map((one) => one.id).join() !== lus.map((one) => one.id).join()) return journal;
      const range = rangerRates(journal, reponse, () => randomBytes(4).toString('hex'));
      ranges = range ? lus.length : 0;
      return range ?? journal;
    });
    return { lus: lus.length, ranges };
  }

  private async journal(): Promise<JournalRates> {
    const lu = await readStateFile(this.fichier(), lire);
    return 'value' in lu ? lu.value : journalVide();
  }

  private async corrections(): Promise<CorrectionRate[]> {
    const dir = this.deps.teamDir();
    if (!dir) return [];
    const lu = await readStateFile(join(dir, FICHIER_CORRIGES), lireCorrections).catch(() => null);
    return lu && 'value' in lu ? lu.value : [];
  }

  private changer(comment: (journal: JournalRates) => JournalRates, efface = false): Promise<void> {
    const suivant = this.file.then(async () => {
      const avant = await this.journal();
      const apres = comment(avant);
      if (apres === avant) return;
      await mkdir(this.deps.dir(), { recursive: true });
      // Effacé : la copie de secours aussi.
      if (efface) {
        await writeStateFile(this.fichier(), JSON.stringify(apres), { keepBackup: false });
        await rm(`${this.fichier()}.bak`, { force: true });
      } else await writeStateFile(this.fichier(), JSON.stringify(apres), { parse: lire });
      await this.donner(apres);
    });
    this.file = suivant.catch(() => undefined);
    return suivant;
  }

  /** Réécrit à chaque changement : ce qui est effacé ici l'est aussi là. */
  private async donner(journal: JournalRates): Promise<void> {
    const dir = this.deps.teamDir();
    if (!dir || !(await stat(dir).then((one) => one.isDirectory(), () => false))) return;
    const fichier = join(dir, FICHIER_RATES_EQUIPE);
    const taches = pourLEquipe(journal, await this.corrections());
    if (!taches.length && !(await stat(fichier).then(() => true, () => false))) return;
    await writeStateFile(fichier, `${JSON.stringify(taches, null, 2)}\n`, { keepBackup: false });
  }

  private panne(quoi: string, error: unknown): void {
    this.deps.log?.(`[rates] ${quoi} : ${error instanceof Error ? `${error.name} ${(error as NodeJS.ErrnoException).code ?? ''}`.trim() : 'erreur'}`);
  }
}
