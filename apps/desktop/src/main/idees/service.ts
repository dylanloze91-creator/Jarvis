/**
 * La boîte à idées (cartes 09d et 09e) : « Jarvis, idée… » est gardé mot pour mot dans `userData/idees/idees.json`.
 *
 * - Par règles (`lireIdeeDictee`, cœur), avant tout modèle. Capter ne fait rien d'autre : la phrase n'est donnée ni à un
 *   modèle ni à un outil, « idée : éteindre les lumières quand je pars » n'éteint rien.
 * - « C'est gardé » n'est dit qu'après avoir relu le fichier ; sinon l'échec est dit.
 * - Le disque est tenu par `CarnetIdees` (écrit par Qwen 4) : un fichier abîmé est mis de côté et sa copie reprise.
 * - Les idées restent sur le PC : ni réglages, ni journal (aucun texte d'idée dans `log`), ni dépôt.
 */
import { mkdir } from 'node:fs/promises';
import { lireIdeeDictee, type Idee } from '@jarvis/core';
import { CarnetIdees } from './carnetIdees.js';

export interface IdeesDeps {
  /** Le dossier du carnet (`idees.json` dedans). */
  dir(): string;
  now?(): number;
  log?(line: string): void;
}

/** « J'ai une idée » tout court : pas d'attente de la phrase suivante, un « stop » dit ensuite serait avalé. */
export const IDEE_A_DIRE = 'Dis « idée », puis ton idée : je la garde telle quelle.';
export const IDEE_PAS_GARDEE = 'Je n’ai pas réussi à garder ton idée : le fichier des idées ne s’est pas écrit. Redis-la-moi dans un instant.';

export class IdeesService {
  private carnetOuvert: { dir: string; carnet: CarnetIdees } | null = null;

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

  /** La phrase est-elle une idée à garder ? `null` : non, elle suit son chemin. */
  async answer(said: string): Promise<string | null> {
    const dictee = lireIdeeDictee(said);
    if (!dictee) return null;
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
