import { describe, expect, it } from 'vitest';
import {
  addFamilyChange,
  FAMILY_CHANGES_MAX,
  familyChangeKey,
  familyChangeRecord,
  parseFamilyChanges,
  serializeFamilyChanges,
  type FamilyChangeRecord,
} from './familyChanges.js';

/**
 * Les demandes passées d'une équipe à une autre, notées pour le futur trieur. Phrases inventées.
 */
const NOW = new Date('2026-12-24T10:00:00.000Z');

describe('changements de famille notés pour le trieur', () => {
  it('une ligne : phrase, bonne équipe, équipe de départ, date', () => {
    expect(familyChangeRecord({ phrase: '  Regarde si le   garage a répondu ', team: 'google', from: 'pc' }, NOW)).toEqual({
      phrase: 'Regarde si le garage a répondu',
      equipe: 'google',
      equipeDeDepart: 'pc',
      date: '2026-12-24T10:00:00.000Z',
    });
  });

  it('rien à noter : phrase vide, même équipe, équipe inconnue', () => {
    expect(familyChangeRecord({ phrase: '   ', team: 'google', from: 'pc' }, NOW)).toBeNull();
    expect(familyChangeRecord({ phrase: 'ouvre Steam', team: 'pc', from: 'pc' }, NOW)).toBeNull();
    expect(familyChangeRecord({ phrase: 'ouvre Steam', team: 'cuisine', from: 'pc' }, NOW)).toBeNull();
    expect(familyChangeRecord({ phrase: 'ouvre Steam', team: 'pc', from: 'horloge' }, NOW)).toBeNull();
  });

  it('une clé dictée par erreur est masquée, une phrase trop longue est coupée', () => {
    const secret = familyChangeRecord({ phrase: 'ma clé est sk-proj-abcdefghijklmnopqrstuvwxyz012345 note-la', team: 'memoire', from: 'web' }, NOW)!;
    expect(secret.phrase).not.toContain('abcdefghijklmnopqrstuvwxyz012345');
    expect(familyChangeRecord({ phrase: 'a'.repeat(900), team: 'memoire', from: 'web' }, NOW)!.phrase).toHaveLength(500);
  });

  it('sans doublon : même phrase (casse, accents, ponctuation), mêmes équipes', () => {
    const first = familyChangeRecord({ phrase: 'Mets ça dans mes préférences.', team: 'memoire', from: 'pc' }, NOW)!;
    const again = familyChangeRecord({ phrase: 'mets ca dans mes preferences', team: 'memoire', from: 'pc' }, new Date('2026-12-25T10:00:00.000Z'))!;
    expect(familyChangeKey(first)).toBe(familyChangeKey(again));
    const one = addFamilyChange([], first);
    expect(one).toMatchObject({ added: true });
    const two = addFamilyChange(one.list, again);
    expect(two.added).toBe(false);
    expect(two.list).toEqual([first]);
    // La même phrase venue d'une autre équipe de départ apprend autre chose.
    const other = familyChangeRecord({ phrase: 'Mets ça dans mes préférences.', team: 'memoire', from: 'fichiers' }, NOW)!;
    expect(addFamilyChange(one.list, other)).toMatchObject({ added: true });
  });

  it('plafond : les plus anciens sortent', () => {
    let list: FamilyChangeRecord[] = [];
    for (let index = 0; index < FAMILY_CHANGES_MAX + 3; index += 1) {
      list = addFamilyChange(list, { phrase: `phrase numéro ${index}`, equipe: 'web', equipeDeDepart: 'pc', date: NOW.toISOString() }).list;
    }
    expect(list).toHaveLength(FAMILY_CHANGES_MAX);
    expect(list[0]!.phrase).toBe('phrase numéro 3');
  });

  it('fichier : relu tel qu’écrit ; ligne invalide ignorée ; mauvais format refusé', () => {
    const list = [familyChangeRecord({ phrase: 'Cherche la notice du four', team: 'web', from: 'fichiers' }, NOW)!];
    expect(parseFamilyChanges(serializeFamilyChanges(list))).toEqual(list);
    const mixed = JSON.stringify({
      version: 1,
      changements: [list[0], { phrase: '', equipe: 'web', equipeDeDepart: 'pc', date: 'x' }, { phrase: 'x', equipe: 'cuisine', equipeDeDepart: 'pc', date: 'x' }, null],
    });
    expect(parseFamilyChanges(mixed)).toEqual(list);
    expect(() => parseFamilyChanges('[]')).toThrow();
    expect(() => parseFamilyChanges('{"changements": "non"}')).toThrow();
    expect(() => parseFamilyChanges('\u0000\u0000\u0000')).toThrow();
  });
});
