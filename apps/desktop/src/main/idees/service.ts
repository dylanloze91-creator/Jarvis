import { existsSync } from 'node:fs';
/**
 * La boîte à idées (cartes 09d et 09e) : « Jarvis, idée… » est gardé mot pour mot dans `userData/idees/idees.json`.
 *
 * - Par règles (`lireIdeeDictee`, cœur), avant tout modèle. Capter ne fait rien d'autre : la phrase n'est donnée ni à un
 *   modèle ni à un outil, « idée : éteindre les lumières quand je pars » n'éteint rien.
 * - « C'est gardé » n'est dit qu'après avoir relu le fichier ; sinon l'échec est dit.
 * - Le disque est tenu par `CarnetIdees` (écrit par Qwen 4) : un fichier abîmé est mis de côté et sa copie reprise.
 * - Les idées restent sur le PC : ni réglages, ni journal (aucun texte d'idée dans `log`), ni dépôt.
 */
import { mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { lireIdeeDictee, lireTri, TRI_MAX_IDEES, TRI_SYSTEM_PROMPT, triUserPrompt, type Idee, type PropositionTri } from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import { CarnetIdees } from './carnetIdees.js';

export interface IdeesDeps {
  /** Le dossier du carnet (`idees.json` dedans). */
  dir(): string;
  now?(): number;
  log?(line: string): void;
  /**
   * Le dossier où l'équipe lit les idées que l'utilisateur lui donne. Jamais créé par Jarvis : absent ou
   * introuvable, « donner à l'équipe » le dit et ne change rien.
   */
  teamDir?(): string | null;
}

/**
 * Le dossier où l'équipe lit ce qui vient de l'utilisateur, hors du dépôt (qui est public). Seulement s'il est
 * déjà là : sur un PC sans équipe, « donner à l'équipe » dit qu'il n'y a personne, et rien n'est créé.
 */
export function dossierEquipe(): string | null {
  const dir = process.platform === 'win32' ? 'C:\\dev\\jarvis-data' : null;
  return dir && existsSync(dir) ? dir : null;
}

/** Le choix de l'utilisateur sur une idée neuve. */
export type ChoixIdee = 'garder' | 'ecarter' | 'donner';

/** Ce que l'équipe lit : l'idée telle qu'elle a été dite. Reste sur le PC, jamais dans le dépôt. */
export interface IdeePourEquipe {
  id: string;
  texte: string;
  date: string;
  projet: string | null;
  donneeLe: string;
}

export const FICHIER_EQUIPE = 'idees-pour-l-equipe.json';

const lireEquipe = jsonParser((data: unknown): IdeePourEquipe[] => {
  if (!Array.isArray(data) || data.some((one) => typeof one !== 'object' || one === null || typeof (one as IdeePourEquipe).id !== 'string' || typeof (one as IdeePourEquipe).texte !== 'string'))
    throw new Error('une liste d’idées est attendue');
  return data as IdeePourEquipe[];
});

/** Ce que le tri du soir a proposé, par idée. À côté du carnet, jamais dedans : le texte dit n'est pas touché. */
export const FICHIER_TRI = 'tri.json';
const lireFichierTri = jsonParser((data: unknown): Record<string, PropositionTri> => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('un objet est attendu');
  const out: Record<string, PropositionTri> = {};
  for (const [id, one] of Object.entries(data as Record<string, Partial<PropositionTri> | null>)) {
    if (!one || typeof one.titre !== 'string') continue;
    out[id] = { titre: one.titre, projet: typeof one.projet === 'string' ? one.projet : null, doublonDe: typeof one.doublonDe === 'string' ? one.doublonDe : null };
  }
  return out;
});

/** Une idée neuve, avec ce que le tri a proposé pour elle. */
export interface IdeeATrier extends Idee {
  propose?: { titre: string; projet: string | null; commeTexte: string | null };
}

/** « J'ai une idée » tout court : pas d'attente de la phrase suivante, un « stop » dit ensuite serait avalé. */
export const IDEE_A_DIRE = 'Dis « idée », puis ton idée : je la garde telle quelle.';
/** Dans le doute, une question plutôt qu'une idée perdue ou une demande avalée. */
export const IDEE_EN_DOUTE = 'Si c’est une idée, dis « oui » et je la garde ; sinon dis « non » et je réponds à ta phrase. Je la garde ?';
export const IDEE_PAS_GARDEE = 'Je n’ai pas réussi à garder ton idée : le fichier des idées ne s’est pas écrit. Redis-la-moi dans un instant.';

export class IdeesService {
  private carnetOuvert: { dir: string; carnet: CarnetIdees } | null = null;
  private choix: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: IdeesDeps) {}

  /** Le carnet écrit par Qwen 4 (carte 09d, morceau 4) : écriture sûre, une demande à la fois. */
  carnet(): CarnetIdees {
    const dir = this.deps.dir();
    if (this.carnetOuvert?.dir !== dir) this.carnetOuvert = { dir, carnet: new CarnetIdees(dir, this.deps.now ? { maintenant: () => new Date(this.deps.now!()) } : {}) };
    return this.carnetOuvert.carnet;
  }

  /** Les idées gardées, la plus récente d'abord (l'ordre du carnet). */
  toutes(): Promise<readonly Idee[]> {
    return this.carnet().relire();
  }

  /** Garde l'idée, puis la relit dans le fichier. `null` : pas gardée. */
  async garder(texte: string, projet: string | null): Promise<Idee | null> {
    await mkdir(this.deps.dir(), { recursive: true });
    const ajoutee = await this.carnet().garder(texte, projet ?? undefined);
    if (!ajoutee) return null;
    // Relue sur le disque : « c'est gardé » est vrai ou n'est pas dit.
    const relue = (await this.carnet().relire()).find((one) => one.id === ajoutee.id);
    return relue && relue.texte === ajoutee.texte ? relue : null;
  }

  /**
   * Carte 11a — « ajoute ça aux tâches : … » : gardée mot pour mot, puis donnée à l'équipe. Chaque moitié est dite telle
   * qu'elle s'est passée : une idée gardée mais pas donnée reste à trier.
   */
  async pourLEquipe(texte: string): Promise<string> {
    try {
      const gardee = await this.garder(texte, 'équipe');
      if (!gardee) return IDEE_PAS_GARDEE;
      const donnee = await this.decider(gardee.id, 'donner');
      return donnee.ok ? 'C’est gardé dans tes idées, et donné à l’équipe.' : `C’est gardé dans tes idées. ${donnee.text}`;
    } catch (error) {
      this.deps.log?.(`[idees] idée pour l’équipe non gardée (${error instanceof Error ? error.name : 'erreur'}).`);
      return IDEE_PAS_GARDEE;
    }
  }

  /** Les idées que l'utilisateur n'a pas encore triées, la plus récente d'abord. */
  async neuves(): Promise<readonly Idee[]> {
    return this.carnet().relire({ etat: 'neuve' });
  }

  private async propositions(): Promise<Record<string, PropositionTri>> {
    const lu = await readStateFile(join(this.deps.dir(), FICHIER_TRI), lireFichierTri);
    return lu.status === 'ok' ? lu.value : {};
  }

  /** Reste-t-il une idée neuve que le tri n'a pas encore lue ? Lecture du disque seulement. */
  async resteATrier(): Promise<boolean> {
    const [neuves, tri] = [await this.neuves(), await this.propositions()];
    return neuves.some((idee) => !tri[idee.id]);
  }

  /** Les idées neuves, avec ce que le tri du soir a proposé. Un doublon montre le texte de l'idée qu'il redit. */
  async aTrier(): Promise<readonly IdeeATrier[]> {
    const [neuves, toutes, tri] = [await this.neuves(), await this.toutes(), await this.propositions()];
    return neuves.map((idee) => {
      const one = tri[idee.id];
      if (!one) return idee;
      const comme = one.doublonDe ? toutes.find((other) => other.id === one.doublonDe) : undefined;
      return { ...idee, propose: { titre: one.titre, projet: idee.projet ? null : one.projet, commeTexte: comme?.texte ?? null } };
    });
  }

  /**
   * Point 2 de la carte 09e — le tri du soir. `ask` pose une question à la tête (Qwen 4) ; le code relit sa réponse
   * (`lireTri`) et ne garde que ce qu'il peut vérifier. Rien n'est changé dans le carnet : ni texte, ni état, aucune
   * idée réunie ou supprimée. Une réponse illisible ou une panne ne laissent rien, et c'est dit dans le compte rendu.
   */
  async trier(ask: (system: string, user: string) => Promise<string>): Promise<{ lues: number; proposees: number }> {
    const [neuves, tri] = [await this.neuves(), await this.propositions()];
    // Les plus anciennes d'abord : une idée qui attend depuis longtemps passe avant celle de ce soir.
    const sans = neuves.filter((idee) => !tri[idee.id]).sort((a, b) => a.date.localeCompare(b.date)).slice(0, TRI_MAX_IDEES);
    if (sans.length === 0) return { lues: 0, proposees: 0 };
    const projets = (await this.toutes()).map((idee) => idee.projet).filter((one): one is string => Boolean(one));
    let lu: ReturnType<typeof lireTri> = null;
    try {
      lu = lireTri(await ask(TRI_SYSTEM_PROMPT, triUserPrompt(sans, projets)), sans);
    } catch (error) {
      this.deps.log?.(`[idées] tri du soir en panne (${error instanceof Error ? error.name : 'erreur'}).`);
    }
    if (!lu) return { lues: sans.length, proposees: 0 };
    // Ce qui n'est plus à trier sort du fichier : il ne grossit pas.
    const gardes = Object.fromEntries(Object.entries(tri).filter(([id]) => neuves.some((idee) => idee.id === id)));
    const fichier = join(this.deps.dir(), FICHIER_TRI);
    await mkdir(this.deps.dir(), { recursive: true });
    await writeStateFile(fichier, `${JSON.stringify({ ...gardes, ...Object.fromEntries(lu) }, null, 2)}\n`, { parse: lireFichierTri });
    return { lues: sans.length, proposees: lu.size };
  }

  /**
   * Point 3 et 4 de la carte 09e — garder, écarter, ou donner à l'équipe. Rien n'est supprimé : une idée écartée
   * reste dans le carnet. « Donner » écrit d'abord le fichier de l'équipe, le relit, et seulement alors note l'idée
   * « passée » : jamais « donnée » sans que ce soit vrai. Une idée est un souhait, pas une autorisation.
   */
  decider(id: string, choix: ChoixIdee): Promise<{ ok: boolean; text: string }> {
    // Un choix à la fois : deux appuis rapprochés (ou deux téléphones) ne se marchent pas dessus, ni sur le fichier
    // de l'équipe, ni sur l'état de l'idée. Le second relit l'idée après le premier.
    const suivant = this.choix.then(() => this.deciderUn(id, choix));
    this.choix = suivant.catch(() => undefined);
    return suivant;
  }

  private async deciderUn(id: string, choix: ChoixIdee): Promise<{ ok: boolean; text: string }> {
    let donnee = false;
    const idee = (await this.carnet().relire({ etat: 'neuve' })).find((one) => one.id === id);
    if (!idee) return { ok: false, text: 'Cette idée n’est plus à trier.' };
    try {
      if (choix === 'donner') {
        const dir = this.deps.teamDir?.() ?? null;
        if (!dir || !(await stat(dir).then((found) => found.isDirectory(), () => false))) return { ok: false, text: 'Le dossier de l’équipe n’existe pas sur ce PC : l’idée reste à trier.' };
        const fichier = join(dir, FICHIER_EQUIPE);
        const lu = await readStateFile(fichier, lireEquipe);
        if (lu.status === 'damaged') return { ok: false, text: 'Le fichier de l’équipe est illisible : l’idée reste à trier.' };
        const avant = lu.status === 'absent' ? [] : lu.value;
        const donnee: IdeePourEquipe = { id: idee.id, texte: idee.texte, date: idee.date, projet: idee.projet, donneeLe: new Date(this.deps.now?.() ?? Date.now()).toISOString() };
        await writeStateFile(fichier, `${JSON.stringify([...avant.filter((one) => one.id !== idee.id), donnee], null, 2)}\n`, { parse: lireEquipe });
        const relu = await readStateFile(fichier, lireEquipe);
        if (relu.status !== 'ok' || !relu.value.some((one) => one.id === idee.id && one.texte === idee.texte)) return { ok: false, text: 'Je n’ai pas réussi à donner l’idée à l’équipe : elle reste à trier.' };
      }
      donnee = choix === 'donner';
      await this.carnet().changer(id, { etat: choix === 'garder' ? 'gardee' : choix === 'ecarter' ? 'ecartee' : 'passee' });
      return { ok: true, text: choix === 'garder' ? 'Gardée.' : choix === 'ecarter' ? 'Écartée. Elle reste dans le carnet.' : 'Donnée à l’équipe.' };
    } catch (error) {
      this.deps.log?.(`[idées] choix non enregistré : ${error instanceof Error ? error.message : String(error)}`);
      // Le fichier de l'équipe est déjà écrit : le dire, plutôt que « elle reste à trier » tout court.
      if (donnee) return { ok: false, text: 'L’idée est bien dans le fichier de l’équipe, mais je n’ai pas pu la noter « donnée » : elle reste dans ta liste.' };
      return { ok: false, text: 'Je n’ai pas réussi à enregistrer ton choix : l’idée reste à trier.' };
    }
  }

  /** La phrase est-elle une idée à garder ? `null` : non, elle suit son chemin. `confirmee` : l'utilisateur a dit « oui ». */
  async answer(said: string, confirmee = false): Promise<string | null> {
    const dictee = lireIdeeDictee(said);
    if (!dictee) return null;
    if (dictee.doute && !confirmee) return IDEE_EN_DOUTE;
    if (!dictee.texte) return dictee.projet ? `Dis « idée pour ${dictee.projet} », deux-points, puis ton idée : je la garde telle quelle.` : IDEE_A_DIRE;
    try {
      const gardee = await this.garder(dictee.texte, dictee.projet);
      if (!gardee) return IDEE_PAS_GARDEE;
      return gardee.projet ? `C’est gardé dans tes idées, pour ${gardee.projet}.` : 'C’est gardé dans tes idées.';
    } catch (error) {
      // Jamais le texte de l'idée dans un journal.
      this.deps.log?.(`[idees] idée non gardée (${error instanceof Error ? `${error.name} ${(error as NodeJS.ErrnoException).code ?? ''}`.trim() : 'erreur'}).`);
      return IDEE_PAS_GARDEE;
    }
  }
}
