import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_RECIPES, parseSettings, type RecipeDraft } from '@jarvis/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readZipEntry } from '../backup/archive.js';
import { BackupService } from '../backup/service.js';
import { RecipeBook } from './book.js';

const draft = (name: string, step = name): RecipeDraft => ({
  name,
  description: `${step} → ouvre-le`,
  request: `${step} puis ouvre-le`,
  steps: [{ text: step, tools: ['create_folder'] }, { text: 'ouvre-le', tools: ['fichier_ouvrir'] }],
  pitfalls: [],
  values: [],
  files: [],
});

let userData = '';
const file = (): string => join(userData, 'recettes', 'recettes.json');
const open = (): RecipeBook => new RecipeBook({ userData: () => userData, on: () => true, now: () => 1_000 });
beforeEach(async () => void (userData = await mkdtemp(join(tmpdir(), 'jarvis-carnet-'))));
afterEach(() => rm(userData, { recursive: true, force: true, maxRetries: 5 }));

describe('le carnet de recettes', () => {
  it('se relit après un redémarrage ; oublier range aux archives, et se reprend', async () => {
    const book = open();
    const kept = (await book.keep(draft('Dossier client')))!;
    expect(await book.act({ type: 'archive', id: kept.id })).toMatchObject({ ok: true });
    const again = open();
    expect((await again.view()).items).toMatchObject([{ name: 'Dossier client', archived: true }]);
    expect(await again.act({ type: 'restore', id: kept.id })).toMatchObject({ ok: true });
    expect((await open().all())[0]!.archivedAt).toBeUndefined();
  });

  it('la même recette n’est pas gardée deux fois ; un nom déjà pris reçoit un numéro', async () => {
    const book = open();
    const first = (await book.keep(draft('Dossier')))!;
    expect((await book.keep(draft('Dossier')))!.id).toBe(first.id);
    expect((await book.keep(draft('Dossier', 'range les photos')))!.name).toBe('Dossier 2');
    expect(await book.act({ type: 'rename', id: first.id, name: 'dossier 2' })).toMatchObject({ ok: false });
    expect(await book.offer(draft('Autre', 'range les photos'))).toBe(false);
    expect(await book.offer(draft('Neuve', 'trie les factures'))).toBe(true);
    expect(await open().offer(draft('Neuve', 'trie les factures'))).toBe(false);
  });

  it('plein : rien n’est coupé en silence', async () => {
    const book = open();
    for (let index = 0; index < MAX_RECIPES; index += 1) await book.keep(draft(`Recette ${index}`, `étape ${String.fromCharCode(97 + (index % 26))}${index}`));
    expect(await book.keep(draft('De trop', 'une de plus'))).toBeNull();
    expect(await book.all()).toHaveLength(MAX_RECIPES);
    expect((await book.view()).full).toBe(true);
  });

  it('une recette abîmée n’emporte pas les autres, et un disque qui refuse ne dit pas « gardé »', async () => {
    await open().keep(draft('Dossier client'));
    const raw = JSON.parse(await readFile(file(), 'utf8'));
    await writeFile(file(), JSON.stringify({ ...raw, recipes: [{ id: 'x' }, ...raw.recipes] }));
    expect((await open().all()).map((recipe) => recipe.name)).toEqual(['Dossier client']);
    const blocked = new RecipeBook({ userData: () => join(file(), 'pas-un-dossier'), on: () => true });
    await expect(blocked.keep(draft('Perdue'))).rejects.toThrow();
    expect(await blocked.all()).toEqual([]);
  });

  it('les recettes partent dans la sauvegarde', async () => {
    await writeFile(join(userData, 'settings.json'), '{}');
    await open().keep(draft('Dossier client'));
    const dest = await mkdtemp(join(tmpdir(), 'jarvis-sauve-recettes-'));
    try {
      const service = new BackupService({ userData: () => userData, getSettings: () => parseSettings({ backup: { directory: dest } }), version: () => '5.0.84', isIdle: () => true });
      expect(await service.backupNow()).toMatchObject({ ok: true });
      const zip = (await readdir(dest)).find((name) => name.endsWith('.zip'))!;
      expect(new TextDecoder().decode((await readZipEntry(join(dest, zip), 'recettes/recettes.json'))!)).toContain('Dossier client');
    } finally {
      await rm(dest, { recursive: true, force: true });
    }
  });
});
