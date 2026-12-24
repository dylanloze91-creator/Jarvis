import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSettings } from '@jarvis/core';
import { afterEach, describe, expect, it } from 'vitest';
import { PenseBeteService } from '../pensebete/service.js';
import { readZipEntry } from './archive.js';
import { BackupService } from './service.js';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('sauvegarde et bases du quotidien', () => {
  it('les listes de choses à faire et les rappels partent dans la sauvegarde', async () => {
    const userData = await mkdtemp(join(tmpdir(), 'jarvis-donnees-quotidien-'));
    const dest = await mkdtemp(join(tmpdir(), 'jarvis-sauve-quotidien-'));
    dirs.push(userData, dest);
    await writeFile(join(userData, 'settings.json'), '{}');
    const notes = join(userData, 'ailleurs', 'Notes de Jarvis');
    await mkdir(notes, { recursive: true });
    const pensebete = new PenseBeteService({
      dir: join(userData, 'pensebete'),
      notesDir: () => notes,
      now: () => new Date(2026, 11, 23, 14, 0, 0).getTime(),
      timers: { set: () => null, clear: () => undefined },
    });
    await pensebete.act({ type: 'task-add', texts: ['racheter du filament'] });
    await pensebete.act({ type: 'reminder-create', kind: 'rappel', durationMs: 3_600_000, text: 'appeler le garage' });
    await pensebete.idle();
    const service = new BackupService({
      userData: () => userData,
      getSettings: () => parseSettings({ backup: { directory: dest } }),
      version: () => '5.0.84',
      isIdle: () => true,
      now: () => new Date('2026-12-23T14:00:00.000Z'),
    });
    const result = await service.backupNow();
    expect(result.ok, result.error).toBe(true);
    const zip = (await readdir(dest)).find((name) => name.endsWith('.zip'));
    expect(zip).toBeTruthy();
    if (!zip) return;
    const read = async (path: string) => new TextDecoder().decode((await readZipEntry(join(dest, zip), path)) ?? new Uint8Array());
    expect(await read('pensebete/taches.json')).toContain('racheter du filament');
    expect(await read('pensebete/rappels.json')).toContain('appeler le garage');
  });
});
