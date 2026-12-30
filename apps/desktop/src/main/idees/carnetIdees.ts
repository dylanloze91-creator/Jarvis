import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  changerIdee,
  garderIdee,
  relireIdees,
  reprendreIdee,
  type EtatIdee,
  type Idee,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

const NOM_FICHIER = 'idees.json';

const ETATS = new Set<string>(['neuve', 'gardee', 'ecartee', 'passee']);

/** Lecteur exigeant : le fichier doit être une liste d'idées, chacune valable. */
const parseIdees = jsonParser((data: unknown): readonly Idee[] => {
  if (!Array.isArray(data)) throw new Error('une liste d’idées est attendue');
  for (const element of data) {
    const idee = element as Partial<Idee> | null;
    if (
      typeof idee !== 'object' ||
      idee === null ||
      typeof idee.id !== 'string' ||
      typeof idee.texte !== 'string' ||
      typeof idee.date !== 'string' ||
      !(idee.projet === null || typeof idee.projet === 'string') ||
      typeof idee.etat !== 'string' ||
      !ETATS.has(idee.etat)
    ) {
      throw new Error('une idée du carnet n’est pas valable');
    }
  }
  return data as readonly Idee[];
});

export interface CarnetIdeesOptions {
  /** L’heure de l’idée (défaut : l’heure du PC). */
  maintenant?: () => Date;
  /** Fabrique les identifiants (défaut : un UUID au hasard). */
  nouvelId?: () => string;
}

/**
 * La boîte à idées, dans `<dossier>/idees.json`. Tout calcul est délégué à
 * `@jarvis/core` (garderIdee, relireIdees, changerIdee, reprendreIdee) et toute
 * lecture/écriture à `../safeFile` : un fichier abîmé est mis de côté, jamais
 * écrasé, et la version précédente (`.bak`) est reprise s'il y en a une.
 *
 * Les demandes passent une par une dans une file : quand une méthode a répondu,
 * c'est sur le disque, et deux demandes lancées ensemble ne se marchent pas dessus.
 */
export class CarnetIdees {
  private readonly maintenant: () => Date;
  private readonly nouvelId: () => string;
  private file: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly dossier: string,
    options: CarnetIdeesOptions = {},
  ) {
    this.maintenant = options.maintenant ?? (() => new Date());
    this.nouvelId = options.nouvelId ?? (() => randomUUID());
  }

  private get fichier(): string {
    return join(this.dossier, NOM_FICHIER);
  }

  /** Enfile une demande : la précédente doit avoir fini (réussi ou échoué) avant la suivante. */
  private enfiler<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.file.then(() => operation());
    this.file = next.catch(() => undefined);
    return next;
  }

  private async lire(): Promise<readonly Idee[]> {
    const lecture = await readStateFile(this.fichier, parseIdees);
    if (lecture.status === 'absent' || lecture.status === 'damaged') return [];
    return lecture.value;
  }

  private ecrire(idees: readonly Idee[]): Promise<void> {
    return writeStateFile(this.fichier, `${JSON.stringify(idees, null, 2)}\n`, { parse: parseIdees });
  }

  /** Garde une idée, ou rend `null` si le texte est vide (rien n'est écrit). */
  async garder(texte: string, projet?: string): Promise<Idee | null> {
    if (texte.trim() === '') return null;
    return this.enfiler(async () => {
      const { idees, ajoutee } = garderIdee(await this.lire(), {
        id: this.nouvelId(),
        texte,
        maintenant: this.maintenant(),
        projet,
      });
      await this.ecrire(idees);
      return ajoutee;
    });
  }

  /** Les idées matching les filtres ; ne crée ni dossier ni fichier. */
  async relire(
    filtres: Parameters<typeof relireIdees>[1] = {},
  ): Promise<readonly Idee[]> {
    return this.enfiler(async () => relireIdees(await this.lire(), filtres));
  }

  /** Change une idée (projet, état) ; rejette si l'identifiant est inconnu, sans rien écrire. */
  async changer(id: string, changement: { projet?: string | null; etat?: EtatIdee }): Promise<Idee> {
    return this.enfiler(async () => {
      const idees = changerIdee(await this.lire(), id, changement);
      await this.ecrire(idees);
      return this.trouver(idees, id);
    });
  }

  /** Reprend une idée écartée ; rejette si l'identifiant est inconnu, sans rien écrire. */
  async reprendre(id: string): Promise<Idee> {
    return this.enfiler(async () => {
      const idees = reprendreIdee(await this.lire(), id);
      await this.ecrire(idees);
      return this.trouver(idees, id);
    });
  }

  private trouver(idees: readonly Idee[], id: string): Idee {
    const cible = idees.find((i) => i.id === id);
    if (!cible) throw new Error(`Aucune idée ne porte l'identifiant « ${id} ».`);
    return cible;
  }
}