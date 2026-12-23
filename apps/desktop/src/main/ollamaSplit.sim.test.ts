import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { parseSettings } from '@jarvis/core';
import { OllamaSplit } from './ollamaSplit.js';

/**
 * Essai en vrai (23 décembre 2026) : « une carte graphique par modèle » lance pour de bon deux
 * `ollama serve`, charge un petit modèle sur chacun et regarde avec `nvidia-smi` que la mémoire
 * monte sur la bonne carte, et seulement sur elle. Puis arrête tout et vérifie que les ports sont
 * libres. Le serveur Ollama habituel (11434) n'est que lu (liste des modèles installés).
 *
 * Ne tourne pas dans `npm test` (il lui faut deux cartes NVIDIA, Ollama, et les ports 11435 et
 * 11436 libres) :
 *   JARVIS_SIMULATION=1 [SIM_CERVEAU=qwen2.5:7b] [SIM_PETIT=qwen2.5:1.5b] npx vitest run src/main/ollamaSplit.sim.test.ts
 */
const enabled = process.env.JARVIS_SIMULATION === '1';
const BRAIN = process.env.SIM_CERVEAU ?? 'qwen2.5:7b';
/** Petit modèle chargé sur chaque serveur pour voir quelle carte se remplit. */
const SMALL = process.env.SIM_PETIT ?? 'qwen2.5:1.5b';
const dir = mkdtempSync(join(tmpdir(), 'jarvis-cartes-vrai-'));
const run = promisify(execFile);

afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

async function usedByCard(): Promise<Record<string, number>> {
  const { stdout } = await run('nvidia-smi', ['--query-gpu=uuid,memory.used', '--format=csv,noheader,nounits']);
  return Object.fromEntries(
    stdout
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split(',').map((part) => part.trim()))
      .map(([uuid, used]) => [uuid ?? '', Number(used)]),
  );
}

async function load(url: string, model: string, keepAlive: string | number): Promise<void> {
  const response = await fetch(`${url}/api/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, keep_alive: keepAlive, stream: false }),
  });
  await response.text();
  expect(response.ok, `${model} sur ${url}`).toBe(true);
}

const answers = async (url: string): Promise<boolean> =>
  fetch(`${url}/api/version`, { signal: AbortSignal.timeout(1_500) })
    .then((response) => response.ok)
    .catch(() => false);

describe.skipIf(!enabled)('une carte graphique par modèle, en vrai (deux serveurs Ollama lancés)', () => {
  it(
    'lance deux serveurs, chacun ne voit que sa carte, puis les arrête',
    async () => {
      const settings = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: BRAIN, cartes: 'separees' } });
      const logs: string[] = [];
      const split = new OllamaSplit({
        getSettings: () => settings,
        // Comme dans l'appli : la taille du cerveau est lue sur le serveur habituel (lecture seule).
        mainUrl: () => settings.baseUrl,
        stateFile: () => join(dir, 'ollama-cartes.json'),
        log: (line) => logs.push(line),
      });
      try {
        const startedAt = Date.now();
        await split.sync();
        const status = split.status();
        console.log(`[cartes] ${status.state} en ${((Date.now() - startedAt) / 1000).toFixed(1)} s : ${status.detail}\n${logs.join('\n')}`);
        expect(status.state, status.detail).toBe('pret');
        const servers = split.servers();
        expect(servers).not.toBeNull();
        if (!servers) return;
        expect(await answers(servers.parole)).toBe(true);
        expect(await answers(servers.tete)).toBe(true);

        // Quelle carte pour qui, d'après la phrase d'état (« … sur la RTX 3080, Qwen 4 seul sur la RTX 2060 »).
        const { stdout } = await run('nvidia-smi', ['--query-gpu=uuid,name', '--format=csv,noheader']);
        const cards = stdout
          .trim()
          .split(/\r?\n/)
          .map((line) => line.split(',').map((part) => part.trim()))
          .map(([uuid, name]) => ({ uuid: uuid ?? '', short: (name ?? '').replace(/^NVIDIA\s+/i, '').replace(/^GeForce\s+/i, '') }));
        const paroleCard = cards.find((card) => status.detail.includes(`qui parle sur la ${card.short},`));
        const teteCard = cards.find((card) => status.detail.includes(`Qwen 4 seul sur la ${card.short}`));
        expect(paroleCard && teteCard && paroleCard.uuid !== teteCard.uuid, status.detail).toBe(true);
        if (!paroleCard || !teteCard) return;

        for (const [role, url, mine, other] of [
          ['parole', servers.parole, paroleCard, teteCard],
          ['tete', servers.tete, teteCard, paroleCard],
        ] as const) {
          const before = await usedByCard();
          await load(url, SMALL, '2m');
          const after = await usedByCard();
          const rose = (after[mine.uuid] ?? 0) - (before[mine.uuid] ?? 0);
          const otherRose = (after[other.uuid] ?? 0) - (before[other.uuid] ?? 0);
          console.log(`[cartes] serveur « ${role} » : ${SMALL} chargé → ${mine.short} +${rose} Mo, ${other.short} ${otherRose >= 0 ? '+' : ''}${otherRose} Mo`);
          expect(rose, `le modèle du serveur « ${role} » doit occuper la ${mine.short}`).toBeGreaterThan(500);
          expect(otherRose, `le serveur « ${role} » ne doit pas toucher à la ${other.short}`).toBeLessThan(300);
          await load(url, SMALL, 0);
          await new Promise((resolve) => setTimeout(resolve, 2_000));
        }
      } finally {
        await split.stop();
      }
      expect(split.status().state).toBe('coupe');
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      expect(await answers('http://127.0.0.1:11435'), 'le port 11435 doit être libéré').toBe(false);
      expect(await answers('http://127.0.0.1:11436'), 'le port 11436 doit être libéré').toBe(false);
      // Le serveur Ollama de l'utilisateur tourne toujours.
      expect(await answers('http://127.0.0.1:11434'), 'le serveur Ollama habituel ne doit pas être arrêté').toBe(true);
    },
    5 * 60_000,
  );
});
