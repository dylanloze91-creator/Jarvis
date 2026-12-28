import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  carnetVide,
  controlerFiche,
  corrigerEntree,
  ficheVide,
  lireCarnetSavoir,
  lireFicheMonde,
  elementsDeLaFiche,
  noterRetour,
  supprimerEntree,
  type CarnetSavoir,
  type ControleFiche,
  type EntreeCarnet,
  type FicheMonde,
} from '@jarvis/core';
import type { CarnetAction } from '../../shared/ipc.js';
import { readStateFile, writeStateFile } from '../safeFile.js';

/** « Mon monde » et le carnet de réponses (carte 10) : deux fichiers de `userData/savoir`, sur ce PC seulement. */
export class SavoirStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly userData: () => string) {}

  private file(name: 'mon-monde' | 'carnet'): string {
    return join(this.userData(), 'savoir', `${name}.json`);
  }

  async fiche(): Promise<FicheMonde> {
    const read = await readStateFile(this.file('mon-monde'), (bytes) => lireFicheMonde(bytes.toString('utf8')));
    return 'value' in read ? read.value : ficheVide();
  }

  /** Une plaque ou un numéro de série : la fiche entière est refusée, avec la raison. */
  async setFiche(data: unknown): Promise<ControleFiche> {
    const checked = controlerFiche(data);
    if (checked.ok) await this.inOrder(() => writeStateFile(this.file('mon-monde'), JSON.stringify(checked.fiche), { parse: (bytes) => lireFicheMonde(bytes.toString('utf8')) }));
    return checked;
  }

  async carnet(): Promise<CarnetSavoir> {
    const read = await readStateFile(this.file('carnet'), (bytes) => lireCarnetSavoir(bytes.toString('utf8')));
    return 'value' in read ? read.value : carnetVide();
  }

  change(how: (carnet: CarnetSavoir) => CarnetSavoir): Promise<CarnetSavoir> {
    return this.inOrder(async () => {
      const next = how(await this.carnet());
      await writeStateFile(this.file('carnet'), JSON.stringify(next), { parse: (bytes) => lireCarnetSavoir(bytes.toString('utf8')) });
      return next;
    });
  }

  async act(action: CarnetAction): Promise<EntreeCarnet[]> {
    const elements = action.kind === 'retour' ? elementsDeLaFiche(await this.fiche()) : [];
    const next = await this.change((carnet) =>
      action.kind === 'retour' ? noterRetour(carnet, action.id, action.retour, elements.find((one) => one.id === carnet.entrees.find((entree) => entree.id === action.id)?.element?.id) ?? null) : action.kind === 'corriger' ? corrigerEntree(carnet, action.id, action.texte, new Date()) : supprimerEntree(carnet, action.id),
    );
    return next.entrees;
  }

  /** Effacer pour de bon : la copie de secours aussi. */
  async wipe(what: 'mon-monde' | 'carnet'): Promise<void> {
    await this.inOrder(async () => {
      await rm(this.file(what), { force: true });
      await rm(`${this.file(what)}.bak`, { force: true });
    });
  }

  private inOrder<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }
}

/** Ce qui vient de la fenêtre. */
export function readCarnetAction(data: unknown): CarnetAction | null {
  const one = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (typeof one.id !== 'string' || !one.id) return null;
  if (one.kind === 'supprimer') return { kind: 'supprimer', id: one.id };
  if (one.kind === 'corriger' && typeof one.texte === 'string') return { kind: 'corriger', id: one.id, texte: one.texte.slice(0, 1000) };
  if (one.kind === 'retour' && (one.retour === 'marche' || one.retour === 'faux' || one.retour === null)) return { kind: 'retour', id: one.id, retour: one.retour };
  return null;
}
