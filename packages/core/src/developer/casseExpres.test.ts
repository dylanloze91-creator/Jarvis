import { describe, expect, it } from 'vitest';
import { breakSource, onlyTheseTests, survived } from './casseExpres.js';
import { casesWithoutTest, howToBreak, testsOfCase, weakTest } from './taskMethod.js';
import { readTests } from './testAsserts.js';

/** Charge un module écrit en texte. */
const load = async (source: string): Promise<Record<string, (...args: unknown[]) => unknown>> =>
  (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(source)}#${Math.random()}`)) as never;

describe('casser le code exprès (tâche 03o, deuxième retour)', () => {
  it('figé : répond toujours comme la première fois ; quelconque : n’importe quoi', async () => {
    const code = "export const a = (x) => x + 1;\nexport function b(x) { return a(x) * a(x + 1); }\nexport const c = async (x) => x;\nfunction d(x) { return x; }\nexport { d };\nexport const N = 3;\nconst prive = (x) => x;\nexport const e = x => prive(x);\n";
    const fige = await load(breakSource(code, 'fige')!);
    expect([fige.a!(1), fige.a!(5)]).toEqual([2, 2]);
    // Les appels du code entre ses propres fonctions restent vrais.
    expect([fige.b!(1), fige.b!(9)]).toEqual([6, 6]);
    expect([await fige.c!(1), await fige.c!(2), fige.d!(1), fige.d!(2), fige.e!(4), fige.e!(5)]).toEqual([1, 1, 1, 1, 4, 4]);
    expect(fige.N).toBe(3);
    const autre = await load(breakSource(code, 'quelconque')!);
    expect(autre.a!(1)).toEqual({ casse: 'par Jarvis' });
  });
  it('une erreur se répète aussi ; une fonction qui s’appelle elle-même donne la vraie première réponse', async () => {
    const m = await load(breakSource("export function f(n) { if (n < 0) throw new Error('non'); return n < 2 ? n : f(n - 1) + f(n - 2); }\nexport default function g(x) { return x; }", 'fige')!);
    expect([m.f!(6), m.f!(2)]).toEqual([8, 8]);
    expect([m.default!(1), m.default!(2)]).toEqual([1, 1]);
    const n = await load(breakSource("export function f(n) { if (n < 0) throw new Error('non'); return n; }", 'fige')!);
    expect(() => n.f!(-1)).toThrow('non');
    expect(() => n.f!(1)).toThrow('non');
  });
  it('rien à casser : classe, valeurs, objet, texte qui y ressemble', () => {
    for (const code of ['export class A { b() { return 1; } }', 'export const a = (1 + 2) * 3;', 'export const o = { f(x) { return x; } };', "const t = 'export function a() {}';", '// export function a() {}', 'function seule() {}']) expect(breakSource(code, 'fige')).toBeNull();
  });
  it('du TypeScript : types gardés, signatures multiples comprises', () => {
    const out = breakSource('export function f(a: number): number;\nexport function f(a: string): string;\nexport function f(a: never): never { return a; }\nexport const g: (x: number) => number = (x) => x;\nexport const h = (x: { a: number }): number[] => [x.a];', 'fige')!;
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

describe('les trois fichiers du vérificateur', () => {
  const cas = { asked: "reprendre une idée écartée lui rend l'état qu'elle avait avant", check: 'reprendre' };
  const essai = (corps: string): string => `it("reprendre une idée écartée lui rend l'état qu'elle avait avant", () => { ${corps} });`;
  /** Un code faux qui rend toujours « neuve », tel que l'essai le voit une fois figé. */
  const reste = (corps: string): boolean => {
    const reprendre = (): { etat: string } => ({ etat: 'neuve' });
    try {
      new Function('reprendre', 'expect', 'a', 'b', corps)(reprendre, expect, {}, {});
      return true;
    } catch {
      return false;
    }
  };
  it.each([
    ['reprendre(a);'],
    ["expect(reprendre(a).etat).toBe('neuve'); expect(reprendre(a).etat).toBeTruthy(); expect(reprendre(a).etat).toContain('neu'); expect(reprendre(a).etat).toMatch(/neu/);"],
    ["expect(reprendre(a).etat).toBe(`neuve`); expect(reprendre(b).etat).toBe('neuve');"],
  ])('%s : reste vert, donc ne prouve rien', (corps) => {
    const [own] = [testsOfCase(cas, [essai(corps)])];
    expect(casesWithoutTest([cas], [essai(corps)])).toEqual([]);
    expect(own).toHaveLength(1);
    expect(howToBreak(cas, own.map(({ test }) => test))).toBe('fige');
    expect(reste(corps)).toBe(true);
  });
  it('sans pouvoir casser, un essai sans vérification est vu à la lecture', () => {
    expect(weakTest(cas, [essai('reprendre(a);')])).toBe('il ne vérifie aucun résultat');
    expect(weakTest(cas, [essai('verifierEtat(a);')])).toBeNull();
  });
  it('un seul résultat possible : le code répond n’importe quoi, pas la même chose', () => {
    const own = (corps: string) => readTests(`it('x', () => { ${corps} });`);
    expect(howToBreak({ asked: 'la liste n’est jamais modifiée', check: 'x' }, own('expect(f(a)).toEqual([1]);'))).toBe('quelconque');
    expect(howToBreak({ asked: 'une idée oubliée redevient neuve', check: 'x' }, own("expect(f(a)).toBe('neuve');"))).toBe('quelconque');
    expect(howToBreak({ asked: 'refuse un nom vide', check: 'x' }, own("expect(() => f('')).toThrow();"))).toBe('quelconque');
  });
});
