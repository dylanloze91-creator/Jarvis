import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { DOSSIER_APERCUS, enregistrerApercu } from './enregistrer.js';

const root = mkdtempSync(join(tmpdir(), 'jarvis-bandeau-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
const MIDI = new Date(2026, 11, 30, 12, 5);
const image = (dernier: number): ArrayBuffer => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(200).fill(dernier)]).buffer;

it('écrit une image, et ne remplace jamais celle d’avant', async () => {
  const documents = join(root, 'un');
  expect(await enregistrerApercu(documents, image(1), false, MIDI)).toEqual({ ok: true, text: 'Enregistré : « bandeau-2026-12-30-12h05.jpg », dans Documents, dossier « Aperçus de bandeaux ».' });
  expect((await enregistrerApercu(documents, image(2), false, MIDI)).text).toContain('12h05-2.jpg');
  expect((await enregistrerApercu(documents, image(3), true, MIDI)).text).toContain('a-publier.jpg');
  expect(readdirSync(join(documents, DOSSIER_APERCUS))).toHaveLength(3);
  expect(readFileSync(join(documents, DOSSIER_APERCUS, 'bandeau-2026-12-30-12h05.jpg')).at(-1)).toBe(1);
});

it('refuse ce qui n’est pas une image, et dit quand Documents ne s’écrit pas', async () => {
  for (const faux of [null, 'C:\\x.jpg', new Uint8Array(500).buffer, new ArrayBuffer(3)]) expect((await enregistrerApercu(join(root, 'deux'), faux, false)).ok).toBe(false);
  expect(readdirSync(root)).not.toContain('deux');
  writeFileSync(join(root, 'plein'), '');
  expect(await enregistrerApercu(join(root, 'plein'), image(1), false)).toEqual({ ok: false, text: 'L’aperçu n’a pas pu être écrit dans Documents.' });
});
