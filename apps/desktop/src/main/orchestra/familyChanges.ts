import { join } from 'node:path';
import {
  addFamilyChange,
  FAMILY_CHANGES_FILE,
  familyChangeRecord,
  parseFamilyChanges,
  serializeFamilyChanges,
  type FamilyChangeRecord,
} from '@jarvis/core';
import { readStateFile, writeStateFile } from '../safeFile.js';

/**
 * Filet de sécurité : les demandes qu'une équipe a passées à une autre, qui les a gardées.
 * Un fichier sur le PC de l'utilisateur (`<dossier de données>/orchestre/changements-de-famille.json`),
 * pour le futur trieur. Jamais dans le dépôt, jamais envoyé nulle part : ce sont ses phrases.
 *
 * Écritures en file (deux sessions peuvent noter en même temps), sans doublon, par `writeStateFile`
 * (temporaire forcé sur le disque, copie de secours, renommage).
 */
export class FamilyChangesStore {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly dir: () => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  static inUserData(userData: () => string): FamilyChangesStore {
    return new FamilyChangesStore(() => join(userData(), 'orchestre'));
  }

  file(): string {
    return join(this.dir(), FAMILY_CHANGES_FILE);
  }

  /** La liste notée (vide si le fichier n'existe pas ou ne se lit pas). */
  async list(): Promise<FamilyChangeRecord[]> {
    const read = await readStateFile(this.file(), (bytes) => parseFamilyChanges(bytes.toString('utf8')));
    return read.status === 'ok' || read.status === 'restored' ? read.value : [];
  }

  /** Note le couple s'il est nouveau. Rend `true` s'il a été écrit. */
  record(change: { phrase: string; team: string; from: string }): Promise<boolean> {
    const next = this.queue.then(async () => {
      const record = familyChangeRecord(change, this.now());
      if (!record) return false;
      const merged = addFamilyChange(await this.list(), record);
      if (!merged.added) return false;
      await writeStateFile(this.file(), serializeFamilyChanges(merged.list), {
        parse: (bytes) => parseFamilyChanges(bytes.toString('utf8')),
      });
      return true;
    });
    // Une écriture ratée ne bloque pas les suivantes.
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }
}
