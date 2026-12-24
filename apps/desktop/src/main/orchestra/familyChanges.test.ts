import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { FamilyChangesStore } from './familyChanges.js';

/**
 * Le fichier des demandes passées d'une équipe à une autre : sur le PC, jamais dans le dépôt.
 * Dossier temporaire, phrases inventées.
 */
const root = mkdtempSync(join(tmpdir(), 'jarvis-familles-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

let seq = 0;
function store(now = new Date('2026-12-24T10:00:00.000Z')) {
  seq += 1;
  const userData = join(root, `essai-${seq}`);
  return { userData, changes: new FamilyChangesStore(() => join(userData, 'orchestre'), () => now) };
}

describe('FamilyChangesStore', () => {
  it('écrit dans le dossier de données, sous orchestre/, et relit', async () => {
    const { userData, changes } = store();
    expect(await changes.list()).toEqual([]);
    expect(await changes.record({ phrase: 'Regarde si le garage a répondu', team: 'google', from: 'pc' })).toBe(true);
    expect(changes.file()).toBe(join(userData, 'orchestre', 'changements-de-famille.json'));
    expect(FamilyChangesStore.inUserData(() => userData).file()).toBe(changes.file());
    const written = JSON.parse(readFileSync(changes.file(), 'utf8'));
    expect(written).toEqual({
      version: 1,
      changements: [{ phrase: 'Regarde si le garage a répondu', equipe: 'google', equipeDeDepart: 'pc', date: '2026-12-24T10:00:00.000Z' }],
    });
    expect(await changes.list()).toHaveLength(1);
  });

  it('sans doublon, même quand deux sessions notent en même temps', async () => {
    const { changes } = store();
    const results = await Promise.all([
      changes.record({ phrase: 'Cherche la notice du four', team: 'web', from: 'fichiers' }),
      changes.record({ phrase: 'cherche la notice du four.', team: 'web', from: 'fichiers' }),
      changes.record({ phrase: 'Mets du jazz', team: 'musique', from: 'pc' }),
    ]);
    expect(results).toEqual([true, false, true]);
    expect((await changes.list()).map((line) => line.phrase)).toEqual(['Cherche la notice du four', 'Mets du jazz']);
  });

  it('ce qui n’apprend rien n’écrit rien', async () => {
    const { changes } = store();
    expect(await changes.record({ phrase: '   ', team: 'web', from: 'pc' })).toBe(false);
    expect(await changes.record({ phrase: 'ouvre Steam', team: 'pc', from: 'pc' })).toBe(false);
    expect(await changes.record({ phrase: 'ouvre Steam', team: 'cuisine', from: 'pc' })).toBe(false);
    expect(existsSync(changes.file())).toBe(false);
  });

  it('fichier abîmé (zéros) : mis de côté, la suite s’écrit proprement', async () => {
    const { userData, changes } = store();
    mkdirSync(join(userData, 'orchestre'), { recursive: true });
    writeFileSync(changes.file(), Buffer.alloc(64));
    expect(await changes.list()).toEqual([]);
    expect(await changes.record({ phrase: 'Mets du jazz', team: 'musique', from: 'pc' })).toBe(true);
    expect((await changes.list()).map((line) => line.phrase)).toEqual(['Mets du jazz']);
  });
});
