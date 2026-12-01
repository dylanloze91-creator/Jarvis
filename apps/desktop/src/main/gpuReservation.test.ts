import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GPU_RESERVATION_SPAN_MS, GPU_RESERVATION_WHO, GpuReservation } from './gpuReservation.js';

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'jarvis-gpu-'));
  const file = join(root, 'jarvis-data', 'coordination', 'gpu.json');
  mkdirSync(join(root, 'jarvis-data'), { recursive: true });
  const state = { busy: false, now: Date.parse('2026-11-29T10:00:00Z') };
  const reservation = new GpuReservation({
    busy: () => state.busy,
    file,
    now: () => state.now,
    pid: 4242,
    machine: 'pc-essai',
    alive: (pid) => pid === 4242 || pid === 777,
  });
  const read = () => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  return { root, file, state, reservation, read };
}

const VEILLE = 'Claude Code (agent Yeux, veille des impressions)';

describe('carte graphique réservée pendant une mission', () => {
  it('prend la table quand la mission calcule, la rend quand elle finit', async () => {
    const { file, state, reservation, read } = setup();
    await reservation.tick();
    expect(existsSync(file)).toBe(false);

    state.busy = true;
    await reservation.tick();
    expect(reservation.holding).toBe(true);
    expect(read()).toMatchObject({ etat: 'occupée', qui: GPU_RESERVATION_WHO, pid: 4242, machine: 'pc-essai' });
    expect(Date.parse(String(read().jusqua)) - state.now).toBe(GPU_RESERVATION_SPAN_MS);

    state.busy = false;
    await reservation.tick();
    expect(reservation.holding).toBe(false);
    expect(existsSync(file)).toBe(false);
  });

  it('renouvelle la réservation tant que la mission dure (une mission dépasse 10 minutes)', async () => {
    const { state, reservation, read } = setup();
    state.busy = true;
    await reservation.tick();
    const first = Date.parse(String(read().jusqua));
    state.now += 3 * 60_000;
    await reservation.tick();
    expect(Date.parse(String(read().jusqua))).toBe(first + 3 * 60_000);
    expect(read().qui).toBe(GPU_RESERVATION_WHO);
  });

  it("n'écrase jamais la réservation vivante de la veille : il attend, puis la prend quand elle est rendue", async () => {
    const { file, state, reservation, read } = setup();
    mkdirSync(join(file, '..'), { recursive: true });
    const veille = { etat: 'occupée', qui: VEILLE, pourQuoi: 'photo 3', jusqua: new Date(state.now + 60_000).toISOString(), pid: 777, machine: 'pc-essai' };
    writeFileSync(file, JSON.stringify(veille));
    state.busy = true;
    await reservation.tick();
    expect(reservation.holding).toBe(false);
    expect(read().qui).toBe(VEILLE);

    // La veille a fini sa photo et rendu la carte.
    const { unlinkSync } = await import('node:fs');
    unlinkSync(file);
    await reservation.tick();
    expect(reservation.holding).toBe(true);
    expect(read().qui).toBe(GPU_RESERVATION_WHO);
  });

  it('retire une réservation périmée (heure passée, ou programme disparu)', async () => {
    const { file, state, reservation, read } = setup();
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify({ etat: 'occupée', qui: VEILLE, jusqua: new Date(state.now - 1).toISOString(), pid: 777, machine: 'pc-essai' }));
    state.busy = true;
    await reservation.tick();
    expect(read().qui).toBe(GPU_RESERVATION_WHO);

    await reservation.stop();
    writeFileSync(file, JSON.stringify({ etat: 'occupée', qui: VEILLE, jusqua: new Date(state.now + 60_000).toISOString(), pid: 999, machine: 'pc-essai' }));
    await reservation.tick();
    expect(read().qui).toBe(GPU_RESERVATION_WHO);
  });

  it("ne rend pas une réservation qui n'est plus la sienne", async () => {
    const { file, state, reservation, read } = setup();
    state.busy = true;
    await reservation.tick();
    writeFileSync(file, JSON.stringify({ etat: 'occupée', qui: VEILLE, jusqua: new Date(state.now + 60_000).toISOString(), pid: 777, machine: 'pc-essai' }));
    state.busy = false;
    await reservation.tick();
    expect(read().qui).toBe(VEILLE);
  });

  it('sans dossier jarvis-data, rien n’est écrit', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jarvis-gpu-vide-'));
    const file = join(root, 'jarvis-data', 'coordination', 'gpu.json');
    const r = new GpuReservation({ busy: () => true, file, pid: 1, machine: 'x', alive: () => true });
    await r.tick();
    expect(r.holding).toBe(false);
    expect(existsSync(join(root, 'jarvis-data'))).toBe(false);
  });

  it('la vraie veille des impressions voit la réservation de la mission et attend', async () => {
    const { root, file, state, reservation } = setup();
    state.busy = true;
    state.now = Date.now();
    await reservation.tick();
    // Le module de la veille lit `gpu.json` ; on le charge sans lancer sa boucle, ses dossiers dans
    // un dossier temporaire (il les crée à l'import).
    // Sous Windows, git rend ce script avec des fins de ligne CRLF, et Vitest refuse alors sa première
    // ligne (« #! ») : « SyntaxError: Invalid or unexpected token » (vu le 2 décembre 2026 sur le PC).
    // On charge donc le même programme, fins de ligne ramenées à LF, depuis le dossier temporaire.
    const script = join(root, 'observer-impressions.mjs');
    writeFileSync(script, readFileSync(join(__dirname, '..', '..', 'scripts', 'observer-impressions.mjs'), 'utf8').replace(/\r\n/g, '\n'));
    const argv = process.argv;
    process.argv = [...argv, '--dossier', join(root, 'impressions'), '--veille', join(root, 'veille'), '--reservation-gpu', file];
    const veille = (await import(pathToFileURL(script).href).finally(() => {
      process.argv = argv;
    })) as {
      lireReservationLocale: (chemin: string, maintenant?: number) => { qui?: string } | null;
      reserverCarte: (pourQuoi: string, chemin: string) => boolean;
    };
    // `machine` vaut « pc-essai » ici : la veille ne peut pas tester le programme, elle se fie à l'heure.
    expect(veille.lireReservationLocale(file)?.qui).toBe(GPU_RESERVATION_WHO);
    expect(veille.reserverCarte('photo 1', file)).toBe(false);
  });
});
