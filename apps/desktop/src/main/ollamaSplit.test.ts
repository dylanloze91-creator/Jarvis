import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSettings, type Settings } from '@jarvis/core';
import { OllamaSplit } from './ollamaSplit.js';

/**
 * 22 décembre 2026 — une carte graphique par modèle : deux serveurs Ollama lancés par Jarvis.
 * Ici rien n'est lancé pour de vrai : faux `nvidia-smi`, faux processus, fausses réponses.
 */
const TWO_CARDS = [
  'GPU-11111111-aaaa-bbbb-cccc-000000003080, NVIDIA GeForce RTX 3080, 10240',
  'GPU-22222222-aaaa-bbbb-cccc-000000002060, NVIDIA GeForce RTX 2060, 6144',
].join('\n');

const UUID_3080 = 'GPU-11111111-aaaa-bbbb-cccc-000000003080';
const UUID_2060 = 'GPU-22222222-aaaa-bbbb-cccc-000000002060';
/** Tailles des fichiers (octets) : le 4B tient en entier dans la 2060, le 7B non. */
const QWEN35_4B = 3_300_000_000;
const QWEN25_7B = 4_683_087_332;

class FakeChild extends EventEmitter {
  exitCode: number | null = null;
  stderr = new EventEmitter();
  killed = false;
  constructor(readonly pid: number) {
    super();
  }
  kill(): boolean {
    this.die(1);
    return true;
  }
  die(code: number): void {
    if (this.exitCode !== null) return;
    this.exitCode = code;
    this.killed = true;
    this.emit('exit', code);
  }
}

function split(
  options: {
    cartes?: 'separees' | 'partagees';
    gpus?: string;
    taken?: number[];
    neverReady?: boolean;
    spawnFails?: boolean;
    /** Programme introuvable comme Node le signale vraiment : un événement « error » après coup. */
    spawnErrors?: boolean;
    stateFile?: string;
    /** Taille du cerveau qui parle ; `null` : inconnue. Absent : un 4B (il tient dans la petite carte). */
    brainBytes?: number | null;
    brain?: string;
    /** Processus encore en vie d'un lancement précédent : numéro → nom du programme et port tenu. */
    alive?: Record<number, { name: string; port?: number }>;
    /** Jarvis d'essai : ses ports, et les serveurs de la Live s'ils répondent. */
    essai?: boolean;
  } = {},
) {
  const state = {
    settings: parseSettings({
      provider: 'ollama',
      orchestra: { enabled: true, brain: options.brain ?? 'qwen3.5:4b', ...(options.cartes ? { cartes: options.cartes } : {}) },
    }) as Settings,
    sizes: { 'qwen3.5:4b': QWEN35_4B, 'qwen2.5:7b': QWEN25_7B } as Record<string, number | null>,
    asked: [] as string[],
    spawned: [] as Array<{ env: Record<string, string>; child: FakeChild }>,
    killedPids: [] as number[],
    logs: [] as string[],
    listed: 0,
  };
  const listening = new Set<number>(options.taken ?? []);
  const alive = { ...(options.alive ?? {}) };
  for (const entry of Object.values(alive)) if (entry.port) listening.add(entry.port);
  const instance = new OllamaSplit({
    getSettings: () => state.settings,
    listGpus: async () => {
      state.listed += 1;
      return options.gpus ?? TWO_CARDS;
    },
    spawnServer: (env) => {
      if (options.spawnFails) throw new Error('spawn ollama ENOENT');
      const child = new FakeChild(1000 + state.spawned.length);
      state.spawned.push({ env, child });
      const port = Number(env.OLLAMA_HOST?.split(':')[1]);
      if (!options.neverReady && !options.spawnErrors) listening.add(port);
      child.on('exit', () => listening.delete(port));
      if (options.spawnErrors) queueMicrotask(() => child.emit('error', new Error('spawn ollama ENOENT')));
      return child as unknown as ChildProcess;
    },
    killTree: async (pid) => {
      state.killedPids.push(pid);
      state.spawned.find((entry) => entry.child.pid === pid)?.child.die(1);
      const old = alive[pid];
      if (old?.port) listening.delete(old.port);
      delete alive[pid];
    },
    processName: async (pid) => alive[pid]?.name ?? null,
    modelBytes: async (model) => {
      state.asked.push(model);
      return options.brainBytes !== undefined ? options.brainBytes : (state.sizes[model] ?? null);
    },
    ...(options.stateFile ? { stateFile: () => options.stateFile as string } : {}),
    fetchImpl: (async (input: string | URL | Request) => {
      const port = Number(new URL(String(input)).port);
      if (!listening.has(port)) throw new Error('ECONNREFUSED');
      return new Response('{"version":"0.40.25"}', { status: 200 });
    }) as typeof fetch,
    sleep: async () => undefined,
    log: (line) => state.logs.push(line),
    startTimeoutMs: 50,
    ...(options.essai ? { ports: { parole: 11445, tete: 11446 }, shareLive: true } : {}),
  });
  return { instance, state, listening };
}

describe('deux serveurs de modèles, un par carte', () => {
  it('réglage absent : rien n’est lancé, rien n’est lu, le serveur habituel sert tout', async () => {
    const { instance, state } = split();
    await instance.sync();
    expect(state.listed).toBe(0);
    expect(state.spawned).toHaveLength(0);
    expect(instance.urlFor('parole')).toBeNull();
    expect(instance.urlFor('tete')).toBeNull();
    expect(instance.servers()).toBeNull();
    expect(instance.status()).toEqual({ wanted: false, state: 'coupe', detail: 'Un seul serveur de modèles, comme avant.' });
  });

  it('« partagees » : comme absent', async () => {
    const { instance, state } = split({ cartes: 'partagees' });
    await instance.sync();
    expect(state.spawned).toHaveLength(0);
    expect(instance.urlFor('tete')).toBeNull();
  });

  it('« separees » : deux serveurs, chacun sa carte et son port (ici un cerveau qui tient dans la petite carte)', async () => {
    const { instance, state } = split({ cartes: 'separees' });
    await instance.sync();
    expect(state.spawned.map((entry) => entry.env)).toEqual([
      { OLLAMA_HOST: '127.0.0.1:11435', CUDA_VISIBLE_DEVICES: 'GPU-22222222-aaaa-bbbb-cccc-000000002060', OLLAMA_VULKAN: 'false' },
      { OLLAMA_HOST: '127.0.0.1:11436', CUDA_VISIBLE_DEVICES: 'GPU-11111111-aaaa-bbbb-cccc-000000003080', OLLAMA_VULKAN: 'false' },
    ]);
    expect(instance.urlFor('parole')).toBe('http://127.0.0.1:11435');
    expect(instance.urlFor('tete')).toBe('http://127.0.0.1:11436');
    expect(instance.servers()).toEqual({ parole: 'http://127.0.0.1:11435', tete: 'http://127.0.0.1:11436' });
    expect(instance.status()).toEqual({
      wanted: true,
      state: 'pret',
      detail: 'Le cerveau qui parle sur la RTX 2060, la tête seule sur la RTX 3080.',
    });
    // Un second appel ne relance rien.
    await instance.sync();
    expect(state.spawned).toHaveLength(2);
  });

  it('réglage coupé ensuite : les deux serveurs (et eux seuls) sont arrêtés, retour au serveur habituel', async () => {
    const { instance, state } = split({ cartes: 'separees' });
    await instance.sync();
    state.settings = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' } });
    await instance.sync();
    expect(state.killedPids).toEqual([1000, 1001]);
    expect(instance.urlFor('parole')).toBeNull();
    expect(instance.status().state).toBe('coupe');
  });

  it('fermeture de Jarvis : `stop` arrête les deux', async () => {
    const { instance, state } = split({ cartes: 'separees' });
    await instance.sync();
    await instance.stop();
    expect(state.killedPids).toEqual([1000, 1001]);
    expect(state.spawned.every((entry) => entry.child.exitCode !== null)).toBe(true);
    expect(instance.servers()).toBeNull();
  });

  it('une seule carte graphique : rien n’est lancé, c’est dit, le serveur habituel sert tout', async () => {
    const { instance, state } = split({ cartes: 'separees', gpus: 'GPU-22222222-aaaa-bbbb-cccc-000000002060, NVIDIA GeForce RTX 2060, 6144' });
    await instance.sync();
    expect(state.spawned).toHaveLength(0);
    expect(instance.urlFor('tete')).toBeNull();
    expect(instance.status()).toEqual({
      wanted: true,
      state: 'indisponible',
      detail: 'Il faut deux cartes graphiques NVIDIA, j’en vois 1 : un seul serveur de modèles, comme avant.',
    });
  });

  it('port déjà pris par un autre programme : on n’y touche pas, rien n’est lancé', async () => {
    const { instance, state } = split({ cartes: 'separees', taken: [11436] });
    await instance.sync();
    expect(state.spawned).toHaveLength(0);
    expect(state.killedPids).toEqual([]);
    expect(instance.urlFor('parole')).toBeNull();
    expect(instance.status().detail).toContain('Le port 11436 est déjà pris');
  });

  it('Ollama introuvable, ou serveurs qui ne répondent pas : serveur habituel, et rien ne reste lancé', async () => {
    const missing = split({ cartes: 'separees', spawnFails: true });
    await missing.instance.sync();
    expect(missing.instance.status().state).toBe('indisponible');
    expect(missing.instance.status().detail).toContain('Je n’ai pas pu lancer Ollama');

    const later = split({ cartes: 'separees', spawnErrors: true });
    await later.instance.sync();
    expect(later.instance.status().state).toBe('indisponible');
    expect(later.instance.status().detail).toContain('Je n’ai pas pu lancer Ollama');
    expect(later.instance.urlFor('parole')).toBeNull();

    const silent = split({ cartes: 'separees', neverReady: true });
    await silent.instance.sync();
    expect(silent.instance.status().detail).toContain('n’ont pas répondu à temps');
    expect(silent.instance.urlFor('tete')).toBeNull();
    expect(silent.state.killedPids).toEqual([1000, 1001]);
  });

  it('un serveur qui s’arrête en route : retour au serveur habituel tout de suite, l’autre est arrêté', async () => {
    const { instance, state } = split({ cartes: 'separees' });
    await instance.sync();
    state.spawned[1]!.child.die(1);
    expect(instance.urlFor('parole')).toBeNull();
    expect(instance.urlFor('tete')).toBeNull();
    await instance.stop();
    expect(state.spawned[0]!.child.exitCode).not.toBeNull();
    // Enregistrer les réglages réessaie.
    await instance.sync();
    expect(state.spawned).toHaveLength(4);
    expect(instance.urlFor('tete')).toBe('http://127.0.0.1:11436');
  });

  describe('qui va sur quelle carte', () => {
    it('le 7B ne tient pas dans la petite carte : il prend la grande, Qwen 4 la petite, et c’est dit', async () => {
      const { instance, state } = split({ cartes: 'separees', brain: 'qwen2.5:7b' });
      await instance.sync();
      expect(state.asked).toEqual(['qwen2.5:7b']);
      expect(state.spawned.map((entry) => [entry.env.OLLAMA_HOST, entry.env.CUDA_VISIBLE_DEVICES])).toEqual([
        ['127.0.0.1:11435', UUID_3080],
        ['127.0.0.1:11436', UUID_2060],
      ]);
      expect(instance.status().detail).toBe(
        'Le cerveau qui parle sur la RTX 3080, la tête seule sur la RTX 2060 (le cerveau qui parle ne tient pas en entier dans la RTX 2060).',
      );
    });

    it('changer de cerveau dans les réglages relance les deux serveurs sur les bonnes cartes ; même cerveau : rien ne bouge', async () => {
      const { instance, state } = split({ cartes: 'separees', brain: 'qwen2.5:7b' });
      await instance.sync();
      await instance.sync();
      expect(state.spawned).toHaveLength(2);
      state.settings = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen3.5:4b', cartes: 'separees' } });
      await instance.sync();
      expect(state.killedPids).toEqual([1000, 1001]);
      expect(state.spawned.slice(2).map((entry) => [entry.env.OLLAMA_HOST, entry.env.CUDA_VISIBLE_DEVICES])).toEqual([
        ['127.0.0.1:11435', UUID_2060],
        ['127.0.0.1:11436', UUID_3080],
      ]);
      expect(instance.status().detail).toBe('Le cerveau qui parle sur la RTX 2060, la tête seule sur la RTX 3080.');
    });

    it('Qwen 4 choisi comme cerveau de tout : il a la grande carte, aucune taille n’est demandée', async () => {
      const { instance, state } = split({ cartes: 'separees' });
      state.settings = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4', cartes: 'separees' } });
      await instance.sync();
      expect(state.asked).toEqual([]);
      expect(state.spawned.find((entry) => entry.env.OLLAMA_HOST === '127.0.0.1:11436')?.env.CUDA_VISIBLE_DEVICES).toBe(UUID_3080);
    });

    it('taille du cerveau inconnue : la grande carte pour la parole, sans relance tant qu’elle reste inconnue', async () => {
      const { instance, state } = split({ cartes: 'separees', brainBytes: null });
      await instance.sync();
      expect(state.spawned).toHaveLength(2);
      expect(state.spawned[0]!.env.CUDA_VISIBLE_DEVICES).toBe(UUID_3080);
      expect(instance.status().state).toBe('pret');
    });

    it('serveurs prêts et taille devenue illisible (Ollama qui ne répond plus) : rien ne bouge', async () => {
      const { instance, state } = split({ cartes: 'separees' });
      await instance.sync();
      expect(state.spawned[0]!.env.CUDA_VISIBLE_DEVICES).toBe(UUID_2060);
      state.sizes['qwen3.5:4b'] = null;
      await instance.sync();
      expect(state.spawned).toHaveLength(2);
      expect(state.killedPids).toEqual([]);
      expect(instance.status().state).toBe('pret');
    });
  });

  describe('serveurs restés après un arrêt brutal de Jarvis', () => {
    async function folder(): Promise<{ file: string; clean: () => Promise<void> }> {
      const dir = await mkdtemp(join(tmpdir(), 'jarvis-cartes-'));
      return { file: join(dir, 'sous-dossier', 'ollama-cartes.json'), clean: () => rm(dir, { recursive: true, force: true }) };
    }

    it('note les numéros des serveurs lancés, et les oublie quand ils sont arrêtés', async () => {
      const { file, clean } = await folder();
      try {
        const { instance } = split({ cartes: 'separees', stateFile: file });
        await instance.sync();
        expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ pids: [1000, 1001] });
        await instance.stop();
        await expect(readFile(file, 'utf8')).rejects.toThrow();
      } finally {
        await clean();
      }
    });

    it('arrête un serveur noté qui tourne encore (et qui est bien Ollama), puis repart', async () => {
      const { file, clean } = await folder();
      try {
        const first = split({ cartes: 'separees', stateFile: file });
        await first.instance.sync(); // crée le dossier et le fichier
        await writeFile(file, JSON.stringify({ pids: [4321, 4322] }), 'utf8');
        const { instance, state } = split({
          cartes: 'separees',
          stateFile: file,
          alive: { 4321: { name: 'ollama.exe', port: 11435 }, 4322: { name: 'ollama.exe', port: 11436 } },
        });
        await instance.sync();
        expect(state.killedPids).toEqual([4321, 4322]);
        expect(instance.status().state).toBe('pret');
        expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ pids: [1000, 1001] });
      } finally {
        await clean();
      }
    });

    it('n’arrête jamais un processus noté qui n’est plus Ollama (numéro repris par un autre programme)', async () => {
      const { file, clean } = await folder();
      try {
        const first = split({ cartes: 'separees', stateFile: file });
        await first.instance.sync();
        await writeFile(file, JSON.stringify({ pids: [4321, 'x', -3, 4322] }), 'utf8');
        const { instance, state } = split({
          cartes: 'separees',
          stateFile: file,
          alive: { 4321: { name: 'chrome.exe' } },
        });
        await instance.sync();
        expect(state.killedPids).toEqual([]);
        expect(instance.status().state).toBe('pret');
      } finally {
        await clean();
      }
    });

    it('un serveur que Jarvis n’a pas noté n’est jamais arrêté : le port est dit pris', async () => {
      const { file, clean } = await folder();
      try {
        const { instance, state } = split({
          cartes: 'separees',
          stateFile: file,
          alive: { 7777: { name: 'ollama.exe', port: 11435 } },
        });
        await instance.sync();
        expect(state.killedPids).toEqual([]);
        expect(state.spawned).toHaveLength(0);
        expect(instance.status().detail).toContain('Le port 11435 est déjà pris');
      } finally {
        await clean();
      }
    });
  });
});

describe('Jarvis d’essai à côté de la Live', () => {
  it('se sert des deux serveurs de la Live quand ils répondent, et ne les arrête jamais', async () => {
    const { instance, state } = split({ cartes: 'separees', essai: true, taken: [11435, 11436] });
    await instance.sync();
    expect(state.spawned).toHaveLength(0);
    expect(instance.urlFor('tete')).toBe('http://127.0.0.1:11436');
    expect(instance.borrowed()).toBe(true);
    await instance.stop();
    expect(state.killedPids).toEqual([]);
    expect(instance.urlFor('tete')).toBeNull();
  });

  it('la Live fermée entre deux tours : il lance les siens, sur ses propres ports', async () => {
    const { instance, state, listening } = split({ cartes: 'separees', essai: true, taken: [11435, 11436] });
    await instance.sync();
    listening.clear();
    await instance.sync();
    expect(state.spawned.map((entry) => entry.env.OLLAMA_HOST)).toEqual(['127.0.0.1:11445', '127.0.0.1:11446']);
    expect(instance.urlFor('parole')).toBe('http://127.0.0.1:11445');
    expect(instance.borrowed()).toBe(false);
  });

  it('réglage absent : ne regarde même pas ceux de la Live', async () => {
    const { instance } = split({ essai: true, taken: [11435, 11436] });
    await instance.sync();
    expect(instance.servers()).toBeNull();
  });
});
