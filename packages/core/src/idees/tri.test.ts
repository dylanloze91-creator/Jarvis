import { describe, expect, it } from 'vitest';
import type { Idee } from './idees.js';
import { lireTri, TRI_MAX_IDEES, TRI_SYSTEM_PROMPT, triUserPrompt } from './tri.js';

// Carte 09e, point 2 — idées inventées.
const idee = (id: string, texte: string, jour: number, projet: string | null = null): Idee => ({ id, texte, date: `2026-12-${String(jour).padStart(2, '0')}T10:00:00.000Z`, projet, etat: 'neuve' });
const IDEES = [
  idee('a', 'une étagère pour ranger les bobines sous le bureau', 20),
  idee('b', 'que le minuteur dise aussi le temps qui reste', 21),
  idee('c', 'ranger les bobines de fil sur une étagère sous le bureau', 22),
  idee('d', 'un fondu entre deux plans', 23, 'VX'),
];

describe('la liste donnée au modèle', () => {
  it('numérotée, une idée par ligne, le projet dit rappelé, les projets connus en tête', () => {
    const prompt = triUserPrompt([...IDEES, idee('e', 'sur\ndeux   lignes', 24)], ['VX', ' Atelier ', 'VX']);
    expect(prompt).toContain('Projets déjà connus : VX, Atelier.');
    expect(prompt).toContain('1. une étagère pour ranger les bobines sous le bureau');
    expect(prompt).toContain('4. (projet déjà dit : VX) un fondu entre deux plans');
    expect(prompt).toContain('5. sur deux lignes');
    expect(TRI_SYSTEM_PROMPT).toContain('tu ne décides rien');
  });
  it('quinze idées au plus par question, chacune coupée à 400 caractères', () => {
    const beaucoup = Array.from({ length: TRI_MAX_IDEES + 5 }, (_, index) => idee(`i${index}`, 'x'.repeat(900), 1));
    const lignes = triUserPrompt(beaucoup).split('\n').filter((line) => /^\d+\. /u.test(line));
    expect(lignes).toHaveLength(TRI_MAX_IDEES);
    expect(lignes[0]!.length).toBeLessThan(410);
  });
});

describe('la réponse du modèle, relue par le code', () => {
  it('un titre, un projet, un doublon : gardés par idée', () => {
    const lu = lireTri('[{"n":1,"titre":"Étagère à bobines","projet":"Atelier","comme":null},{"n":2,"titre":"Minuteur qui dit le reste","projet":null,"comme":null},{"n":3,"titre":"Étagère pour le fil","projet":"Atelier","comme":1}]', IDEES);
    expect(lu?.get('a')).toEqual({ titre: 'Étagère à bobines', projet: 'Atelier', doublonDe: null });
    expect(lu?.get('b')).toEqual({ titre: 'Minuteur qui dit le reste', projet: null, doublonDe: null });
    expect(lu?.get('c')).toEqual({ titre: 'Étagère pour le fil', projet: 'Atelier', doublonDe: 'a' });
    expect(lu?.has('d')).toBe(false);
  });
  it('entourée de ``` ou d’une phrase : lue quand même', () => {
    expect(lireTri('Voici le tri :\n```json\n[{"n":2,"titre":"Temps restant","projet":null,"comme":null}]\n```', IDEES)?.get('b')?.titre).toBe('Temps restant');
  });
  it('un projet dit par l’utilisateur n’est pas proposé à nouveau', () => {
    expect(lireTri('[{"n":4,"titre":"Fondu entre plans","projet":"Montage","comme":null}]', IDEES)?.get('d')).toEqual({ titre: 'Fondu entre plans', projet: null, doublonDe: null });
  });
  it.each([
    ['numéro hors de la liste', '[{"n":9,"titre":"Rien","projet":null,"comme":null}]'],
    ['numéro en lettres', '[{"n":"1","titre":"Rien","projet":null,"comme":null}]'],
    ['titre vide', '[{"n":1,"titre":"  ","projet":null,"comme":null}]'],
    ['titre trop long', `[{"n":1,"titre":"${'mot '.repeat(30)}","projet":null,"comme":null}]`],
    ['pas un tableau', '{"n":1,"titre":"Rien"}'],
    ['du texte', 'Je ne sais pas trier ces idées.'],
    ['JSON coupé dès la première ligne', '[{"n":1,"titre":"Étag'],
  ])('%s : rien n’est gardé', (_nom, reply) => {
    expect(lireTri(reply, IDEES)).toBeNull();
  });
  it('une réponse coupée avant la fin : les lignes entières sont gardées (relecture)', () => {
    const lu = lireTri('[\n  {"n":1,"titre":"Étagère","projet":null,"comme":null},\n  {"n":2,"titre":"Minuteur","projet":null,"comme":null},\n  {"n":3,"titre":"Étag', IDEES);
    expect([...(lu?.keys() ?? [])]).toEqual(['a', 'b']);
  });
  it('une ligne douteuse est ignorée, les autres restent ; un numéro dit deux fois ne compte qu’une fois', () => {
    const lu = lireTri('[{"n":1,"titre":"Étagère","projet":"x".repeat(80),"comme":null},{"n":1,"titre":"Autre"},{"n":7,"titre":"Hors liste"},"bruit",{"n":2,"titre":"Minuteur","projet":"Quotidien","comme":2}]'.replace('"x".repeat(80)', `"${'x'.repeat(80)}"`), IDEES);
    expect(lu?.get('a')).toEqual({ titre: 'Étagère', projet: null, doublonDe: null });
    // « comme 2 » sur l'idée 2 : elle ne se redit pas elle-même.
    expect(lu?.get('b')).toEqual({ titre: 'Minuteur', projet: 'Quotidien', doublonDe: null });
    expect(lu?.size).toBe(2);
  });
  it('« 1 comme 3 » et « 3 comme 1 » : la plus ancienne reste l’originale', () => {
    const lu = lireTri('[{"n":1,"titre":"Étagère","projet":null,"comme":3},{"n":3,"titre":"Étagère bis","projet":null,"comme":1}]', IDEES);
    expect(lu?.get('a')?.doublonDe).toBeNull();
    expect(lu?.get('c')?.doublonDe).toBe('a');
  });
  it('une chaîne « 3 comme 2, 2 comme 1 » mène à la première', () => {
    const lu = lireTri('[{"n":1,"titre":"Un","projet":null,"comme":null},{"n":2,"titre":"Deux","projet":null,"comme":1},{"n":3,"titre":"Trois","projet":null,"comme":2}]', IDEES);
    expect([lu?.get('b')?.doublonDe, lu?.get('c')?.doublonDe]).toEqual(['a', 'a']);
  });
});
