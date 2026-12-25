/**
 * Les lumières de la maison (outils manquants, lot 4, 25 décembre 2026) : lesquelles existent, où elles
 * sont en ce moment, comment l'utilisateur les appelle.
 *
 * - Les lampes connues et leurs noms vivent dans `userData/maison.json`, hors de `settings.json` : le
 *   nom annoncé par la lampe, et celui donné dans les réglages. Jamais une adresse : elle est redemandée
 *   au réseau, puis gardée quelques minutes en mémoire.
 * - Rien n'est cherché au démarrage.
 */
import { join } from 'node:path';
import type { FoundLight, LightChange, LightState } from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import { findLights } from './decouverte.js';
import { blinkLight, changeLight, readLight } from './elgato.js';

export interface KnownLight {
  /** Le nom annoncé par la lampe (mDNS). */
  id: string;
  /** Le nom donné par l'utilisateur ; absent : celui de la lampe. */
  name?: string;
}

export interface LightSeen extends KnownLight {
  /** `null` : la lampe ne répond pas. */
  state: LightState | null;
}

const LIGHTS_MAX = 20;
const NAME_MAX = 40;
/** Une adresse trouvée sert dix minutes ; une lampe muette est recherchée tout de suite, une fois. */
const ADDRESS_MS = 10 * 60_000;
/** Une lampe connue absente du réseau n'allonge pas chaque ordre : elle est cherchée une fois par minute. */
const SEARCH_AGAIN_MS = 60_000;

export const cleanLightName = (name: string): string => name.replace(/[\p{C}«»"]+/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, NAME_MAX);

const parseHouseFile = jsonParser((data): KnownLight[] => {
  const lamps = (data as { lamps?: unknown } | null)?.lamps;
  if (!Array.isArray(lamps)) throw new Error('fichier des lumières illisible');
  return lamps.slice(0, LIGHTS_MAX).flatMap((lamp: { id?: unknown; name?: unknown } | null) => {
    if (typeof lamp?.id !== 'string' || !lamp.id.trim()) return [];
    const name = typeof lamp.name === 'string' ? cleanLightName(lamp.name) : '';
    return [{ id: lamp.id, ...(name ? { name } : {}) }];
  });
});

export interface HouseLightsOptions {
  folder: () => string;
  /** Remplacé dans les essais. */
  find?: (expected: readonly string[]) => Promise<FoundLight[]>;
  now?: () => number;
}

export class HouseLights {
  private known: KnownLight[] = [];
  private loading: Promise<void> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private readonly found = new Map<string, FoundLight & { at: number }>();
  private searching: Promise<void> | null = null;
  private searchedAt = -Infinity;

  constructor(private readonly options: HouseLightsOptions) {}

  private readonly now = (): number => (this.options.now ?? Date.now)();
  private readonly file = (): string => join(this.options.folder(), 'maison.json');

  private load(): Promise<void> {
    this.loading ??= readStateFile(this.file(), parseHouseFile)
      .then((read) => {
        if (read.status === 'ok' || read.status === 'restored') this.known = read.value;
      })
      .catch(() => undefined);
    return this.loading;
  }

  private save(): Promise<void> {
    const snapshot = `${JSON.stringify({ version: 1, lamps: this.known }, null, 2)}\n`;
    this.writing = this.writing.catch(() => undefined).then(() => writeStateFile(this.file(), snapshot, { parse: parseHouseFile }));
    return this.writing;
  }

  /** Une seule recherche à la fois ; une lampe nouvelle est retenue par son nom. */
  private search(expected: readonly string[]): Promise<void> {
    this.searching ??= (this.options.find ?? findLights)(expected)
      .then(async (lights) => {
        for (const light of lights) this.found.set(light.id, { ...light, at: this.now() });
        const added = lights.filter((light) => !this.known.some((lamp) => lamp.id === light.id)).map(({ id }) => ({ id }));
        if (!added.length) return;
        this.known = [...this.known, ...added].slice(0, LIGHTS_MAX);
        await this.save().catch(() => undefined);
      })
      .finally(() => {
        this.searchedAt = this.now();
        this.searching = null;
      });
    return this.searching;
  }

  private address(id: string): FoundLight | null {
    const light = this.found.get(id);
    return light && this.now() - light.at < ADDRESS_MS ? light : null;
  }

  /** Les lampes connues, et leur état lu à l'instant. `full` : chercher aussi les nouvelles (réglages). */
  async look(full = false): Promise<LightSeen[]> {
    await this.load();
    const missing = (): boolean => !this.known.length || this.known.some((lamp) => !this.address(lamp.id));
    if (full) await this.search([]);
    else if (missing() && (this.known.every((lamp) => !this.address(lamp.id)) || this.now() - this.searchedAt >= SEARCH_AGAIN_MS)) {
      await this.search(this.known.map((lamp) => lamp.id));
    }
    let seen = await this.readAll();
    // La box a donné une autre adresse à la lampe : elle est cherchée une fois de plus.
    const lost = seen.filter((lamp) => !lamp.state && this.found.has(lamp.id));
    if (lost.length && !full && this.now() - this.searchedAt >= SEARCH_AGAIN_MS) {
      for (const lamp of lost) this.found.delete(lamp.id);
      await this.search(this.known.map((lamp) => lamp.id));
      seen = await this.readAll();
    }
    return seen;
  }

  private readAll(): Promise<LightSeen[]> {
    return Promise.all(
      this.known.map(async (lamp) => {
        const light = this.address(lamp.id);
        return { ...lamp, state: light ? await readLight(light).catch(() => null) : null };
      }),
    );
  }

  private at(id: string): FoundLight {
    const light = this.address(id);
    if (!light) throw new Error('lampe introuvable sur le réseau');
    return light;
  }

  async read(id: string): Promise<LightState> {
    return readLight(this.at(id));
  }

  async change(id: string, change: LightChange): Promise<void> {
    await changeLight(this.at(id), change);
  }

  async blink(id: string): Promise<void> {
    await blinkLight(this.at(id));
  }

  /** Vide : la lampe reprend son propre nom. */
  async rename(id: string, name: string): Promise<void> {
    await this.load();
    const clean = cleanLightName(name);
    this.known = this.known.map((lamp) => (lamp.id === id ? { id, ...(clean ? { name: clean } : {}) } : lamp));
    await this.save();
  }

  /** Une lampe débranchée pour de bon : sans cela, Jarvis dirait à chaque ordre qu'elle ne répond pas. */
  async forget(id: string): Promise<void> {
    await this.load();
    this.known = this.known.filter((lamp) => lamp.id !== id);
    this.found.delete(id);
    await this.save();
  }
}
