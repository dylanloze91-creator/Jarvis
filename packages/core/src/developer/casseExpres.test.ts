import { describe, expect, it } from 'vitest';
import { breakSource, onlyTheseTests, readNotes, survived, type AnswerNote } from './casseExpres.js';
import { answersSeen, judgeCase, SURVIVED, UNPROVEN } from './taskMethod.js';
import { readTests } from './testAsserts.js';

/** Charge un module écrit en texte. */
const load = async (source: string): Promise<Record<string, (...args: unknown[]) => unknown>> =>
  (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(source)}#${Math.random()}`)) as never;

/** Les vraies réponses notées par les fausses fonctions, le temps d'un essai. */
const noter = async <T,>(fn: () => T | Promise<T>): Promise<{ rendu: T; notes: AnswerNote[] }> => {
  const lignes: string[] = [];
  (globalThis as { __jarvisNotes?: string[] }).__jarvisNotes = lignes;
  try {
    return { rendu: await fn(), notes: readNotes(lignes.join('\n')) };
  } finally {
    delete (globalThis as { __jarvisNotes?: string[] }).__jarvisNotes;
  }
};

describe('changer la réponse du code (tâche 03o, troisième retour)', () => {
  it('figé : toujours la première réponse ; les appels du code entre ses propres fonctions restent vrais', async () => {
    const code = "export const a = (x) => x + 1;\nexport function b(x) { return a(x) * a(x + 1); }\nexport const c = async function (x) { return x; };\nfunction d(x) { return x; }\nexport { d };\nexport const N = 3;\nconst prive = (x) => x;\nexport const e = x => prive(x);\n";
    const fige = await load(breakSource(code, 'fige')!);
    expect([fige.a!(1), fige.a!(5)]).toEqual([2, 2]);
    expect([fige.b!(1), fige.b!(9)]).toEqual([6, 6]);
    expect([fige.d!(1), fige.d!(2), fige.e!(4), fige.e!(5)]).toEqual([1, 1, 4, 4]);
    expect(fige.N).toBe(3);
  });
  it('une promesse est attendue, puis sa réponse est figée ou changée (le raté du vérificateur, 18 h 58)', async () => {
    const code = 'export async function f(x) { return x * 2; }\nexport const g = async (x) => { if (x < 0) throw new Error("non"); return { n: x }; };';
    const fige = await load(breakSource(code, 'fige')!);
    expect([await fige.f!(1), await fige.f!(5)]).toEqual([2, 2]);
    expect([await fige.g!(1), await fige.g!(7)]).toEqual([{ n: 1 }, { n: 1 }]);
    const autre = await load(breakSource(code, 'autre')!);
    expect([await autre.f!(1), await autre.g!(7), await autre.g!(-1)]).toEqual([3, { n: 8 }, { casse: 'par Jarvis' }]);
  });
  it('une erreur se répète aussi ; une fonction qui s’appelle elle-même donne la vraie première réponse', async () => {
    const m = await load(breakSource("export function f(n) { if (n < 0) throw new Error('non'); return n < 2 ? n : f(n - 1) + f(n - 2); }\nexport default function g(x) { return x; }", 'fige')!);
    expect([m.f!(6), m.f!(2)]).toEqual([8, 8]);
    expect([m.default!(1), m.default!(2)]).toEqual([1, 1]);
    const n = await load(breakSource("export function f(n) { if (n < 0) throw new Error('non'); return n; }", 'fige')!);
    expect(() => n.f!(-1)).toThrow('non');
    expect(() => n.f!(1)).toThrow('non');
  });
  it('le vrai code tourne toujours : une fonction qui agit sur ce qu’on lui donne agit, seule sa réponse est figée', async () => {
    const m = await load(breakSource("export function ecarter(i) { i.etat = 'ecartee'; return i.etat; }\nexport function vide() {}", 'fige')!);
    const [un, deux] = [{ etat: 'neuve' }, { etat: 'gardee' }];
    const { rendu, notes } = await noter(() => [m.ecarter!(un), m.ecarter!(deux), m.vide!()]);
    expect(rendu).toEqual(['ecartee', 'ecartee', undefined]);
    expect([un.etat, deux.etat]).toEqual(['ecartee', 'ecartee']);
    expect(notes).toEqual([{ name: 'ecarter', kind: 'valeur', text: '"ecartee"' }, { name: 'ecarter', kind: 'valeur', text: '"ecartee"' }, { name: 'vide', kind: 'rien', text: 'undefined' }]);
  });
  it('« autre » : chaque sorte de réponse devient une autre réponse de la même sorte', async () => {
    const m = await load(breakSource('export const f = (x) => x;', 'autre')!);
    expect([m.f!(1), m.f!('a'), m.f!(true), m.f!(null)]).toEqual([2, 'a (change par Jarvis)', false, { casse: 'par Jarvis' }]);
    expect([m.f!([1, 2]), m.f!([]), m.f!({ etat: 'neuve', n: 1 }), m.f!({})]).toEqual([[2], [{ casse: 'par Jarvis' }], { etat: 'neuve (change par Jarvis)', n: 2 }, { casse: 'par Jarvis' }]);
    expect(m.f!(new Date(0))).toEqual(new Date(86_400_000));
    expect(m.f!(new Set([1]))).toEqual(new Set([2, 'casse par Jarvis']));
    // Les vraies réponses sont notées telles quelles, avant d'être changées.
    const { notes } = await noter(() => m.f!({ etat: 'neuve' }));
    expect(notes).toEqual([{ name: 'f', kind: 'valeur', text: '{"etat":"neuve"}' }]);
  });
  it('les réponses se notent aussi dans un fichier, pour un essai lancé ailleurs', () => {
    const out = breakSource('export const f = (x) => x;', 'fige', 'D:/tmp/jarvis-notes.jsonl')!;
    expect(out).toContain("process.getBuiltinModule('node:fs').appendFileSync(\"D:/tmp/jarvis-notes.jsonl\", line + '\\n')");
    expect(readNotes('["f","valeur","1"]\nabîmée\n["g","rien","undefined"]\n["h","autre","x"]')).toEqual([{ name: 'f', kind: 'valeur', text: '1' }, { name: 'g', kind: 'rien', text: 'undefined' }]);
  });
  it('« explose » : pour savoir si l’essai s’en sert', async () => {
    const m = await load(breakSource('export const a = (x) => x;', 'explose')!);
    expect(() => m.a!(1)).toThrow('casse par Jarvis');
  });
  it('une chose exportée qu’on ne sait pas casser à côté d’une fonction : on ne casse rien', () => {
    for (const autre of ['const T = (x) => x;\nexport default T;', 'export class A {}', 'export const id = <T,>(x: T) => x;', "export * from './b';", "export { c } from './b';", 'export const o = { f: 1 };', 'export const f = memo((x) => x);', 'export const g = (x) => x, L = 3;'])
      expect([autre, breakSource(`export const a = (x) => x;\n${autre}\n`, 'fige')]).toEqual([autre, null]);
    for (const autre of ['export const N = 3;', "export const S = 'a';", 'export type T = { a: 1 };', 'export interface I { a: number }', 'const p = { x: 1 };', 'const b = 1;\nexport { a as autre };'])
      expect(breakSource(`export const a = (x) => x;\n${autre}\n`, 'fige')).not.toBeNull();
  });
  it('rien à casser : classe, valeurs, objet, texte qui y ressemble', () => {
    for (const code of ['export class A { b() { return 1; } }', 'export const a = (1 + 2) * 3;', 'export const o = { f(x) { return x; } };', "const t = 'export function a() {}';", '// export function a() {}', 'function seule() {}']) expect(breakSource(code, 'fige')).toBeNull();
  });
  it('du TypeScript : types gardés, signatures multiples comprises', () => {
    const out = breakSource('export function f(a: number): number;\nexport function f(a: string): string;\nexport function f(a: never): never { return a; }\nexport const h = (x: { a: number }): number[] => [x.a];', 'fige')!;
    expect(out.match(/function f__vrai\(/g)).toHaveLength(3);
    expect(out).toContain('export function f(...a)');
    expect(out).toContain('const h__vrai = (x: { a: number }): number[] => [x.a];');
  });
  it('seuls les essais du cas tournent', () => {
    const source = "describe('g', () => {\n  it('un', () => {});\n  it.each([1])('deux %i', () => {});\n  test.only('trois', () => {});\n});\n";
    const out = onlyTheseTests(source, readTests(source).filter((test) => test.own === 'trois'));
    expect(out).toBe("describe('g', () => {\n  it.skip('un', () => {});\n  it.skip.each([1])('deux %i', () => {});\n  test('trois', () => {});\n});\n");
  });
  it('vert, rouge, ou pas mesurable', () => {
    const own = readTests("it('rend l’état', () => {});");
    const run = { exitCode: 0, failures: [] as string[], summary: '3 tests réussis', timedOut: false };
    expect(survived(run, own)).toBe(true);
    expect(survived({ ...run, summary: 'réussi' }, own)).toBeNull();
    expect(survived({ ...run, exitCode: 1, failures: ['test a.test.ts > g > rend l’état'] }, own)).toBe(false);
    expect(survived({ ...run, exitCode: 1, failures: ['test a.test.ts [ a.test.ts ]'] }, own)).toBeNull();
    expect(survived({ ...run, timedOut: true }, own)).toBeNull();
  });
});

/**
 * Le jugement entier, sans lire l'essai : le corps de l'essai tourne pour de bon, devant le vrai module puis devant ses
 * versions qui répondent faux. Code et essais inventés, sur le modèle des essais creux du vérificateur.
 */
describe('un essai creux n’est jamais « prouvé », code ordinaire ou asynchrone', () => {
  const ETATS = "const avant = new Map();\nfunction ecarterVrai(i) { avant.set(i.id, i.etat); return { ...i, etat: 'ecartee' }; }\nfunction reprendreVrai(i) { return { ...i, etat: avant.get(i.id) ?? 'neuve' }; }\n";
  const MODULES = {
    ordinaire: `${ETATS}export function ecarter(i) { return ecarterVrai(i); }\nexport function reprendre(i) { return reprendreVrai(i); }\n`,
    asynchrone: `${ETATS}export async function ecarter(i) { return ecarterVrai(i); }\nexport const reprendre = async (i) => reprendreVrai(i);\n`,
  };
  const cas = { asked: "reprendre une idée écartée lui rend l'état qu'elle avait avant", check: 'ecarter puis reprendre' };
  /** Le même corps d'essai sert aux deux modules : `await` ne change rien devant une fonction ordinaire. */
  const juger = (module: string, corps: string, item: { asked: string; check: string } = cas): Promise<string | null> =>
    judgeCase(item, async (how) => {
      const m = await load(breakSource(module, how)!);
      const lignes: string[] = [];
      (globalThis as { __jarvisNotes?: string[] }).__jarvisNotes = lignes;
      try {
        await new (Object.getPrototypeOf(async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<void>)('ecarter', 'reprendre', 'expect', corps)(m.ecarter, m.reprendre, expect);
        return { green: true, notes: readNotes(lignes.join('\n')) };
      } catch {
        return { green: false, notes: readNotes(lignes.join('\n')) };
      } finally {
        delete (globalThis as { __jarvisNotes?: string[] }).__jarvisNotes;
      }
    });
  const UN = "const r = await reprendre(await ecarter({ id: 1, etat: 'neuve' }));";
  const CREUX: [string, string][] = [
    ['aucune vérification', UN],
    ['toBeTruthy', `${UN} expect(r.etat).toBeTruthy();`],
    ['toContain', `${UN} expect(r.etat).toContain('neu');`],
    ['un modèle de texte', `${UN} expect(r.etat).toMatch(/neu/);`],
    ['un seul résultat', `${UN} expect(r.etat).toBe('neuve');`],
    ['le même résultat écrit de deux façons', `${UN} expect(r.etat).toBe(\`neuve\`); expect(r.etat.includes('neu')).toBe(true);`],
    ['la valeur d’entrée seule', `${UN} expect(r.id).toBe(1);`],
    ['une boucle de deux « neuve »', "for (const id of [1, 2]) { const r = await reprendre(await ecarter({ id, etat: 'neuve' })); expect(r.etat).toBe('neuve'); }"],
    ['deux départs, mais le second jamais regardé', `${UN} expect(r.etat).toBe('neuve'); await reprendre(await ecarter({ id: 2, etat: 'gardee' }));`],
  ];
  const JUSTES: [string, string][] = [
    ['deux départs, deux résultats', `${UN} expect(r.etat).toBe('neuve'); const s = await reprendre(await ecarter({ id: 2, etat: 'gardee' })); expect(s.etat).toBe('gardee');`],
    ['toEqual sur deux départs', "expect(await reprendre(await ecarter({ id: 1, etat: 'neuve' }))).toEqual({ id: 1, etat: 'neuve' }); expect(await reprendre(await ecarter({ id: 2, etat: 'gardee' }))).toEqual({ id: 2, etat: 'gardee' });"],
    ['une table', "for (const etat of ['neuve', 'gardee', 'faite']) expect((await reprendre(await ecarter({ id: etat, etat }))).etat).toBe(etat);"],
  ];
  for (const [sorte, module] of Object.entries(MODULES)) {
    it.each(CREUX)(`${sorte}, creux : %s`, async (_nom, corps) => {
      const why = await juger(module, corps);
      expect(why).not.toBeNull();
      expect(why).not.toContain(UNPROVEN);
      if (_nom === 'un seul résultat') expect(why).toBe('il n’attend qu’un seul résultat (le code a toujours répondu {"id":1,"etat":"neuve"}) : un code qui le rendrait toujours passerait');
    });
    it.each(JUSTES)(`${sorte}, juste : %s`, async (_nom, corps) => {
      expect(await juger(module, corps)).toBeNull();
    });
  }
  it('la demande n’a qu’un résultat : un essai exact est prouvé par la réponse changée, un essai lâche ne l’est pas', async () => {
    const neuve = { asked: 'une idée reprise redevient neuve', check: 'reprendre' };
    const module = "export async function reprendre(i) { return { ...i, etat: 'neuve' }; }\nexport function ecarter(i) { return i; }";
    expect(await juger(module, "expect((await reprendre({ etat: 'faite' })).etat).toBe('neuve');", neuve)).toBeNull();
    expect(await juger(module, "expect((await reprendre({ etat: 'faite' })).etat).toContain('neu');", neuve)).toBe(SURVIVED.autre);
    const refus = { asked: 'reprendre refuse une idée sans état', check: 'reprendre' };
    const strict = "export function reprendre(i) { if (!i.etat) throw new Error('sans état'); return i; }\nexport function ecarter(i) { return i; }";
    expect(await juger(strict, 'expect(() => reprendre({})).toThrow();', refus)).toBeNull();
  });
  it('ce que Jarvis ne sait pas mettre à l’épreuve est dit « pas prouvé », jamais jugé à la lecture', async () => {
    const agit = "export function reprendre(i) { i.etat = 'neuve'; }\nexport function ecarter(i) { i.etat = 'ecartee'; }";
    expect(await juger(agit, "const i = { etat: 'gardee' }; ecarter(i); reprendre(i); expect(i.etat).toBe('neuve');", { asked: cas.asked, check: 'reprendre' })).toBe(SURVIVED.rien);
    expect(await juger(MODULES.ordinaire, 'expect(1 + 1).toBe(2);')).toBe(SURVIVED.sansCode);
    expect(await judgeCase(cas, async () => ({ green: null, notes: [] }))).toBe(SURVIVED.pasMesure);
    expect(breakSource('export class Idees { reprendre() {} }', 'fige')).toBeNull();
  });
  it('seules les fonctions que le cas nomme comptent : une aide appelée deux fois ne fait pas « plusieurs »', () => {
    const notes: AnswerNote[] = [{ name: 'creer', kind: 'valeur', text: '1' }, { name: 'creer', kind: 'valeur', text: '2' }, { name: 'reprendre', kind: 'valeur', text: '"neuve"' }];
    expect(answersSeen({ asked: cas.asked, check: 'reprendre' }, notes)).toBe('un');
    expect(answersSeen({ asked: cas.asked, check: 'creer, puis reprendre' }, notes)).toBe('plusieurs');
    expect(answersSeen({ asked: 'une idée reprise redevient neuve', check: 'reprendre' }, notes)).toBe('un-demande');
    expect(answersSeen({ asked: 'la liste n’est jamais modifiée', check: 'reprendre' }, notes)).toBe('un-demande');
    expect(answersSeen(cas, [])).toBe('aucune');
  });
});
