/**
 * La boîte à idées (cartes 09d et 09e) : « Jarvis, idée… » est gardé mot pour mot dans `userData/idees/idees.json`.
 *
 * - Par règles (`lireIdeeDictee`, cœur), avant tout modèle. Capter ne fait rien d'autre : la phrase n'est donnée ni à un
 *   modèle ni à un outil, « idée : éteindre les lumières quand je pars » n'éteint rien.
 * - « C'est gardé » n'est dit qu'après avoir relu le fichier ; sinon l'échec est dit.
 * - Un fichier illisible n'est jamais remplacé par une liste vide (`readStateFile` le met de côté et reprend la copie).
 * - Les idées restent sur le PC : ni réglages, ni journal (aucun texte d'idée dans `log`), ni dépôt.
 */
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { garderIdee, lireIdeeDictee, type Idee } from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

export interface IdeesDeps {
  /** Le fichier des idées. */
  file(): string;
  now?(): number;
  log?(line: string): void;
}

interface State {
  version: 1;
  idees: Idee[];
}

const ETATS = new Set(['neuve', 'gardee', 'ecartee', 'passee']);
const parse = jsonParser((data): State => {
  const raw = data as { version?: unknown; idees?: unknown };
  if (raw?.version !== 1 || !Array.isArray(raw.idees)) throw new Error('fichier des idées illisible');
  for (const one of raw.idees as Partial<Idee>[]) {
    if (typeof one?.id !== 'string' || typeof one.texte !== 'string' || typeof one.date !== 'string' || !ETATS.has(String(one.etat))) throw new Error('idée illisible');
  }
  return { version: 1, idees: raw.idees as Idee[] };
});

/** Après « j'ai une idée » tout court, la phrase suivante est l'idée, pendant deux minutes. */
export const ATTENTE_IDEE_MS = 2 * 60_000;
export const IDEE_ATTENDUE = 'Je t’écoute, dis-la-moi.';
export const IDEE_PAS_GARDEE = 'Je n’ai pas réussi à garder ton idée : le fichier des idées ne s’est pas écrit. Redis-la-moi dans un instant.';
/** « Laisse tomber » après « j'ai une idée » : rien n'est gardé. */
const ABANDON = /^(?:(?:non|rien|laisse(?: tomber)?|oublie|annule|j ai oublie|je sais plus|je ne sais plus|tant pis|finalement|en fait|jarvis)(?: |$))+$/;

export class IdeesService {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly attendues = new Map<string, { until: number; projet: string | null }>();

  constructor(private readonly deps: IdeesDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private async load(): Promise<State> {
    // Fichier occupé : l'erreur remonte, une liste vide ne s'écrit jamais par-dessus la vraie.
    const read = await readStateFile(this.deps.file(), parse);
    return read.status === 'ok' || read.status === 'restored' ? read.value : { version: 1, idees: [] };
  }

  /** Les idées gardées, de la plus ancienne à la plus récente. */
  async toutes(): Promise<readonly Idee[]> {
    await this.queue;
    return (await this.load()).idees;
  }

  /** Garde l'idée, puis la relit dans le fichier. `null` : pas gardée. */
  garder(texte: string, projet: string | null): Promise<Idee | null> {
    const work = this.queue.then(async () => {
      const state = await this.load();
      const { idees, ajoutee } = garderIdee(state.idees, { id: randomUUID(), texte, maintenant: new Date(this.now()), ...(projet ? { projet } : {}) });
      if (!ajoutee) return null;
      await mkdir(dirname(this.deps.file()), { recursive: true });
      await writeStateFile(this.deps.file(), JSON.stringify({ version: 1, idees }, null, 2), { parse });
      // Relue sur le disque : « c'est gardé » est vrai ou n'est pas dit.
      const relue = (await this.load()).idees.find((one) => one.id === ajoutee.id);
      return relue && relue.texte === ajoutee.texte ? relue : null;
    });
    this.queue = work.catch(() => undefined);
    return work;
  }

  /**
   * La phrase est-elle une idée à garder ? `null` : non, elle suit son chemin. `key` : l'appareil et la discussion,
   * pour la phrase qui suit « j'ai une idée ».
   */
  async answer(said: string, key: string): Promise<string | null> {
    const attendue = this.attendues.get(key);
    this.attendues.delete(key);
    let dictee = lireIdeeDictee(said);
    if (!dictee && attendue && attendue.until >= this.now()) {
      const simple = said.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!simple) return null;
      if (ABANDON.test(simple)) return 'D’accord, je ne garde rien.';
      dictee = { texte: said.trim(), projet: attendue.projet };
    }
    if (!dictee) return null;
    if (!dictee.texte) {
      this.attendues.set(key, { until: this.now() + ATTENTE_IDEE_MS, projet: dictee.projet ?? attendue?.projet ?? null });
      return IDEE_ATTENDUE;
    }
    const projet = dictee.projet ?? (attendue && attendue.until >= this.now() ? attendue.projet : null);
    try {
      const gardee = await this.garder(dictee.texte, projet);
      if (!gardee) return IDEE_PAS_GARDEE;
      return gardee.projet ? `C’est gardé dans tes idées, pour ${gardee.projet}.` : 'C’est gardé dans tes idées.';
    } catch (error) {
      // Jamais le texte de l'idée dans un journal.
      this.deps.log?.(`[idees] idée non gardée (${error instanceof Error ? `${error.name} ${(error as NodeJS.ErrnoException).code ?? ''}`.trim() : 'erreur'}).`);
      return IDEE_PAS_GARDEE;
    }
  }
}
