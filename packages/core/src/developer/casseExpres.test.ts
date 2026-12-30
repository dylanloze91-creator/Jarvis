import { describe, expect, it } from 'vitest';
import { breakSource, keepsAValue, onlyTheseTests, survived } from './casseExpres.js';
import { EMPTY_TEST, emptyTest } from './taskMethod.js';
import { readTests } from './testAsserts.js';

/** Charge un module écrit en texte. */
const load = async (source: string): Promise<Record<string, (...args: unknown[]) => unknown>> =>
  (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(source)}#${Math.random()}`)) as never;

describe('casser le code exprès (tâche 03o)', () => {
  it('les appels du code entre ses propres fonctions restent vrais, seule la réponse rendue à l’essai change', async () => {
    const code = "export const a = (x) => x + 1;\nexport function b(x) { return a(x) * a(x + 1); }\nfunction d(x) { return x; }\nexport { d };\nexport const N = 3;\nconst prive = (x) => x;\nexport const e = x => prive(x);\nexport default function g(x) { return x; }\n";
    const autre = await load(breakSource(code, 'autre')!);
    expect([autre.a!(1), autre.b!(1), autre.d!(1), autre.e!(4), autre.default!(1)]).toEqual([3, 7, 2, 5, 2]);
    expect(autre.N).toBe(3);
  });
  it('une promesse est attendue, puis sa réponse est changée ; une erreur n’en est plus une', async () => {
    const autre = await load(breakSource('export async function f(x) { return x * 2; }\nexport const g = async (x) => { if (x < 0) throw new Error("non"); return { n: x }; };\nexport function h() { throw new Error("non"); }', 'autre')!);
    expect([await autre.f!(1), await autre.g!(7), await autre.g!(-1), autre.h!()]).toEqual([3, { n: 8 }, { casse: 'par Jarvis' }, { casse: 'par Jarvis' }]);
  });
  it('« autre » : chaque sorte de réponse devient une autre réponse de la même sorte', async () => {
    const m = await load(breakSource('export const f = (x) => x;', 'autre')!);
    expect([m.f!(1), m.f!('a'), m.f!(true), m.f!(null)]).toEqual([2, 'a (change par Jarvis)', false, { casse: 'par Jarvis' }]);
    expect([m.f!([1, 2]), m.f!([]), m.f!({ etat: 'neuve', n: 1 }), m.f!({})]).toEqual([[2], [{ casse: 'par Jarvis' }], { etat: 'neuve (change par Jarvis)', n: 2 }, { casse: 'par Jarvis' }]);
    expect(m.f!(new Date(0))).toEqual(new Date(86_400_000));
    expect(m.f!(new Set([1]))).toEqual(new Set([2, 'casse par Jarvis']));
  });
  it('« explose » : chaque fonction exportée plante ; une valeur exportée reste, et se voit', async () => {
    const m = await load(breakSource('export const a = (x) => x;', 'explose')!);
    expect(() => m.a!(1)).toThrow('casse par Jarvis');
    expect(keepsAValue(breakSource('export const a = (x) => x;', 'explose')!)).toBe(false);
    expect(keepsAValue(breakSource("export const a = (x) => x; // export const b = 1\nexport type T = 'export const';", 'explose')!)).toBe(false);
    expect(keepsAValue(breakSource('export const a = (x) => x;\nexport const MAX = 3;', 'explose')!)).toBe(true);
  });
  it('une chose exportée qu’on ne sait pas casser à côté d’une fonction : on ne casse rien', () => {
    for (const autre of ['const T = (x) => x;\nexport default T;', 'export class A {}', 'export const id = <T,>(x: T) => x;', "export * from './b';", "export { c } from './b';", 'export const o = { f: 1 };', 'export const f = memo((x) => x);', 'export const g = (x) => x, L = 3;'])
      expect([autre, breakSource(`export const a = (x) => x;\n${autre}\n`, 'explose')]).toEqual([autre, null]);
    for (const autre of ['export const N = 3;', "export const S = 'a';", 'export type T = { a: 1 };', 'export interface I { a: number }', 'const p = { x: 1 };', 'const b = 1;\nexport { a as autre };'])
      expect(breakSource(`export const a = (x) => x;\n${autre}\n`, 'explose')).not.toBeNull();
  });
  it('rien à casser : classe, valeurs, objet, texte qui y ressemble', () => {
    for (const code of ['export class A { b() { return 1; } }', 'export const a = (1 + 2) * 3;', 'export const o = { f(x) { return x; } };', "const t = 'export function a() {}';", '// export function a() {}', 'function seule() {}']) expect(breakSource(code, 'explose')).toBeNull();
  });
  it('du TypeScript : types gardés, signatures multiples comprises', () => {
    const out = breakSource('export function f(a: number): number;\nexport function f(a: string): string;\nexport function f(a: never): never { return a; }\nexport const h = (x: { a: number }): number[] => [x.a];', 'autre')!;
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
 * Le contrôle entier : le corps de l'essai tourne pour de bon devant ses versions cassées. Choix du 30 décembre : seuls un
 * essai sans vérification et un essai qui ne se sert pas du code sont refusés. « Un seul résultat » n'est plus un reproche :
 * ce jugement refusait des essais justes et laissait passer des essais creux.
 */
describe('un essai vide, et rien d’autre, est refusé', () => {
  const ETATS = "const avant = new Map();\nfunction ecarterVrai(i) { avant.set(i.id, i.etat); return { ...i, etat: 'ecartee' }; }\nfunction reprendreVrai(i) { if (!i.id) throw new Error('inconnue'); return { ...i, etat: avant.get(i.id) ?? 'neuve' }; }\n";
  const MODULES = {
    ordinaire: `${ETATS}export function ecarter(i) { return ecarterVrai(i); }\nexport function reprendre(i) { return reprendreVrai(i); }\n`,
    asynchrone: `${ETATS}export async function ecarter(i) { return ecarterVrai(i); }\nexport const reprendre = async (i) => reprendreVrai(i);\n`,
    'agit sans rien rendre': "export function ecarter(i) { i.etat = 'ecartee'; }\nexport function reprendre(i) { if (!i.id) throw new Error('inconnue'); i.etat = 'neuve'; }\n",
  };
  const juger = (module: string, corps: string, autour = ''): Promise<string | null | undefined> =>
    emptyTest(
      readTests(`${autour}\nit('un cas', async () => {\n${corps}\n});\n`),
      async (how) => {
        const m = await load(breakSource(module, how)!);
        try {
          await new (Object.getPrototypeOf(async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<void>)('ecarter', 'reprendre', 'expect', `${autour}\n${corps}`)(m.ecarter, m.reprendre, expect);
          return true;
        } catch {
          return false;
        }
      },
    );
  const UN = "const r = await reprendre(await ecarter({ id: 1, etat: 'neuve' }));";
  for (const sorte of ['ordinaire', 'asynchrone'] as const) {
    it.each([
      ['un seul résultat (un conseil, plus un refus)', `${UN} expect(r.etat).toBe('neuve');`],
      ['deux résultats', `${UN} expect(r.etat).toBe('neuve'); expect((await reprendre(await ecarter({ id: 2, etat: 'gardee' }))).etat).toBe('gardee');`],
      ['une erreur attendue', "let dit = ''; try { await reprendre({}); } catch (e) { dit = 'erreur'; } expect(dit).toBe('erreur');"],
      ['la vérification est dans une aide au nom quelconque', `${UN} pareil(r.etat);`, "const pareil = (etat) => {\n  expect(etat).toBe('neuve');\n};"],
      ['une vérification à la main', `${UN} if (r.etat !== 'neuve') throw new Error(r.etat);`],
    ])(`${sorte}, gardé : %s`, async (_nom, corps, autour = '') => {
      expect(await juger(MODULES[sorte], corps, autour)).toBeNull();
    });
    it.each([
      ['aucune vérification', UN, EMPTY_TEST.sansVerification],
      ['une vérification en commentaire', `${UN} // expect(r.etat).toBe('neuve')`, EMPTY_TEST.sansVerification],
      ['ne se sert pas du code', 'expect(1 + 1).toBe(2);', EMPTY_TEST.sansCode],
      ['avale le plantage', `try { ${UN} } catch {} expect(true).toBe(true);`, EMPTY_TEST.sansCode],
    ])(`${sorte}, refusé : %s`, async (_nom, corps, why) => {
      expect(await juger(MODULES[sorte], corps)).toBe(why);
    });
  }
  it('un code qui agit sans rien rendre n’est plus dit « pas prouvé »', async () => {
    const module = MODULES['agit sans rien rendre'];
    expect(await juger(module, "const i = { id: 1, etat: 'gardee' }; ecarter(i); reprendre(i); expect(i.etat).toBe('neuve');")).toBeNull();
    expect(await juger(module, 'expect(() => reprendre({})).toThrow();')).toBeNull();
  });
  it('pas mesurable : rien n’est reproché, sauf un essai sans aucune vérification', async () => {
    const [plein] = [readTests("it('a', () => { expect(f()).toBe(1); });")];
    expect(await emptyTest(plein, async () => null)).toBeUndefined();
    expect(await emptyTest(plein, async (how) => (how === 'explose' ? true : null))).toBeUndefined();
    expect(await emptyTest(readTests("it('a', () => { f(); });"), async () => null)).toBe(EMPTY_TEST.sansVerification);
    // Une aide importée vérifie peut-être : pas sûr, donc pas de reproche.
    expect(await emptyTest(readTests("import { talk } from './conversation.testkit.js';\nit('a', () => { talk(f()); });"), async () => null)).toBeUndefined();
  });
  it('une aide sans vérification ne sauve pas un essai vide', async () => {
    expect(readTests("import { expect, it } from 'vitest';\nconst idee = (etat) => ({ etat });\nit('a', () => { reprendre(idee('neuve')); });\nit('b', () => { expect(1).toBe(1); });").map((test) => test.bare)).toEqual([true, false]);
  });
});
