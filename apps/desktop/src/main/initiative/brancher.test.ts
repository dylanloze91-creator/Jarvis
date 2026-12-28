import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { PhoneNotification } from '@jarvis/core';
import type { AnnounceChannel } from '../pensebete/service.js';
import { nextPrintWaits, SAME_ROOM_MS, sayInHisRoom, waitingForHim } from './brancher.js';
import { readPrinterNtfyAddress, sendNtfy } from './ntfy.js';
import { homeOnly, NEUTRAL_REMINDER, phoneReminder } from './rappels.js';

/** Lot 6 — les branchements de l'initiative. Le serveur ntfy est faux et local : aucune vraie notification. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-ntfy-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

const ADDRESS = 'https://ntfy.exemple.invalid/sujet-invente';

describe('l’enceinte de la pièce où il est', () => {
  const now = 10_000_000;
  const speaker = (id: string, more: object = {}) => ({ id, name: id, muted: false, volume: 50, reminders: false, ...more });
  const run = (linked: ReturnType<typeof speaker>[], heard: Record<string, number>, dead: string[] = []) => {
    const tried: string[] = [];
    const port = {
      linked: () => linked,
      say: ([id]: string[]) => {
        tried.push(id!);
        return [{ seconds: dead.includes(id!) ? null : 2 }];
      },
    };
    return { ok: sayInHisRoom(port as never, (id) => heard[id] ?? null, 'Une nouvelle.', now), tried };
  };

  it('la dernière qui l’a entendu, puis celle des annonces, jamais une muette', () => {
    const all = [speaker('salon', { reminders: true }), speaker('atelier'), speaker('chambre', { muted: true })];
    expect(run(all, { salon: now - 900_000, atelier: now - 1_000, chambre: now })).toEqual({ ok: true, tried: ['atelier'] });
    expect(run(all, { atelier: now - SAME_ROOM_MS })).toEqual({ ok: true, tried: ['salon'] });
    expect(run(all, { atelier: now - 1_000 }, ['atelier'])).toEqual({ ok: true, tried: ['atelier', 'salon'] });
    expect(run([speaker('atelier')], {})).toEqual({ ok: false, tried: [] });
  });
});

describe('la file de l’imprimante et ce qui l’attend', () => {
  it('une pièce suivante seulement si l’imprimante est libre', async () => {
    const printer = (state: string, jobs: number, klippy = 'ready') => ({ report: async () => ({ klippy, status: { state } }), queueStatus: async () => ({ jobs: Array(jobs).fill({}) }) }) as never;
    expect(await nextPrintWaits(printer('complete', 1))).toBe(true);
    expect(await nextPrintWaits(printer('printing', 1))).toBe(false);
    expect(await nextPrintWaits(printer('complete', 0))).toBe(false);
    expect(await nextPrintWaits(printer('complete', 1, 'shutdown'))).toBe(false);
    expect(await nextPrintWaits(null)).toBe(false);
  });
  it('une carte ou une mission qui attend', () => {
    expect(waitingForHim(null)).toEqual([]);
    expect(waitingForHim({ confirmation: {}, mission: { status: 'waiting-answers' } } as never)).toHaveLength(2);
  });
});

describe('ntfy', () => {
  it('envoie en JSON à la racine du serveur, sans suivre une redirection', async () => {
    const seen: { url: string | undefined; body: unknown }[] = [];
    let status = 200;
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        seen.push({ url: req.url, body: JSON.parse(body) });
        res.writeHead(status, status === 302 ? { Location: '/ailleurs' } : {}).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    // L'adresse doit être en https : le faux serveur local reçoit la même demande.
    const local = ((_url: string, init: RequestInit) => fetch(`http://127.0.0.1:${port}/`, init)) as typeof fetch;
    try {
      expect(await sendNtfy(ADDRESS, { title: 'Jarvis', text: 'L’impression est finie.' }, local)).toEqual({ ok: true });
      expect(seen).toEqual([{ url: '/', body: { topic: 'sujet-invente', title: 'Jarvis', message: 'L’impression est finie.' } }]);
      for (status of [302, 403, 429, 500]) {
        const sent = await sendNtfy(ADDRESS, { title: 'Jarvis', text: 'x' }, local);
        expect(sent.ok).toBe(false);
        expect(JSON.stringify(sent)).not.toMatch(/sujet-invente|exemple/);
      }
      expect(seen).toHaveLength(5);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('une mauvaise adresse n’est jamais appelée', async () => {
    const never = vi.fn();
    for (const address of ['', 'http://ntfy.exemple.invalid/a', 'https://ntfy.exemple.invalid/']) expect((await sendNtfy(address, { title: '', text: '' }, never)).ok).toBe(false);
    expect(never).not.toHaveBeenCalled();
  });

  it('l’adresse de l’imprimante est contrôlée, et jamais répétée dans l’erreur', async () => {
    const file = join(root, 'notification.json');
    expect((await readPrinterNtfyAddress(file)).ok).toBe(false);
    writeFileSync(file, `\uFEFF${JSON.stringify({ ntfy: ADDRESS })}`);
    expect(await readPrinterNtfyAddress(file)).toEqual({ ok: true, address: ADDRESS });
    writeFileSync(file, JSON.stringify({ ntfy: 'http://secret.invalid/a' }));
    expect(JSON.stringify(await readPrinterNtfyAddress(file))).not.toContain('secret');
  });
});

describe('un rappel quand il est dehors', () => {
  it('rien sur les enceintes ; ntfy seulement si aucun téléphone ne l’a reçu, sans son texte', async () => {
    let away = false;
    const announce = vi.fn();
    const quiet = vi.fn();
    const channel = homeOnly({ id: 'enceintes', announce, quiet } as AnnounceChannel, () => away);
    channel.announce({} as never);
    away = true;
    channel.announce({} as never);
    channel.quiet?.();
    expect([announce.mock.calls.length, quiet.mock.calls.length]).toEqual([1, 1]);

    let received = 1;
    const ntfy = vi.fn(async () => true);
    const notify = phoneReminder({ push: async () => received, ntfy, away: () => away });
    const reminder = { title: 'Rappel', body: 'appeler le plombier' } as PhoneNotification;
    await notify(reminder);
    expect(ntfy).not.toHaveBeenCalled();
    received = 0;
    await notify(reminder);
    expect(ntfy.mock.calls).toEqual([[NEUTRAL_REMINDER]]);
    away = false;
    await notify(reminder);
    expect(ntfy).toHaveBeenCalledTimes(1);
  });
});
