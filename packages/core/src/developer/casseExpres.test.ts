import { describe, expect, it } from 'vitest';
import { breakSource, keepsAValue, onlyTheseTests, survived } from './casseExpres.js';
import { EMPTY_TEST, emptyTest } from './taskMethod.js';
import { checksForTests, readTests } from './testAsserts.js';

/** Charge un module écrit en texte. */
const load = async (source: string): Promise<Record<string, (...args: unknown[]) => unknown>> =>
  (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(source)}#${Math.random()}`)) as never;

describe('casser le code exprès (tâche 03o)', () => {
  it('« avale » : rien ne plante, quoi qu’on fasse de la réponse', async () => {
    const m = await load(breakSource("export function f() { throw new Error('non'); }\nexport const g = async (x) => x;\nfunction d(x) { return x; }\nexport { d };\nexport const N = 3;\nexport default function h(x) { return x; }", 'avale')!);
    const f = m.f as unknown as () => { pile: { depiler: () => unknown }; (x: number): unknown; [Symbol.iterator](): Iterator<unknown> };
    expect(() => { f().pile.depiler(); f()(1); return [...f(), `${String(f())}`]; }).not.toThrow();
    await expect((async () => typeof (await m.g!(1)))()).resolves.toBe('function');
    expect([typeof m.d!(1), typeof m.default!(1), m.N]).toEqual(['function', 'function', 3]);
  });
  it('« explose » : chaque fonction exportée plante ; une valeur exportée reste, et se voit', async () => {
    const m = await load(breakSource('export const a = (x) => x;', 'explose')!);
    expect(() => m.a!(1)).toThrow('casse par Jarvis');
    expect(keepsAValue(breakSource('export const a = (x) => x;', 'explose')!)).toBe(false);
    expect(keepsAValue(breakSource("export const a = (x) => x; // export const b = 1\nexport type T = 'export const';", 'explose')!)).toBe(false);
    expect(keepsAValue(breakSource('export const a = (x) => x;\nexport const MAX = 3;', 'explose')!)).toBe(true);
  });
  it('une fonction qui répond plus tard rend une promesse refusée, comme la vraie (vérificateur, 30/12)', async () => {
    for (const source of ['export async function a() { return 1; }', 'export const a = async () => 1;', 'async function a() {}\nexport { a };', 'export default async function a() {}']) {
      const m = await load(breakSource(source, 'explose')!);
      await expect((m.a ?? m.default)!().then(() => 'ok', () => 'refusée')).resolves.toBe('refusée');
      const n = await load(breakSource(source, 'avale')!);
      await expect((n.a ?? n.default)!().then((x: unknown) => typeof x)).resolves.toBe('function');
    }
    for (const type of ['export function a(x: number): Promise<void> { return lire(x); }', 'export const a = (x: number): Promise<void> => lire(x);'])
      expect([type, breakSource(type, 'explose')?.includes('async function a()')]).toEqual([type, true]);
    // Elle touche à des promesses sans le dire : pas contrôlé.
    for (const flou of ['export const a: (x: number) => Promise<void> = (x) => lire(x);', 'export function a() { return new Promise((r) => r(1)); }', 'export const a = (x) => lire(x).then((y) => y);', 'async function lire() {}\nexport function a() { return lire(); }'])
      expect([flou, breakSource(flou, 'explose')]).toEqual([flou, null]);
    // Une autre fonction du fichier l'est, pas celle-ci.
    expect(breakSource('export const a = (x) => x + 1;\nexport const b = async () => 1;', 'explose')).toContain('export function a()');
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
    const out = breakSource('export function f(a: number): number;\nexport function f(a: string): string;\nexport function f(a: never): never { return a; }\nexport const h = (x: { a: number }): number[] => [x.a];', 'avale')!;
    expect(out.match(/function f__vrai\(/g)).toHaveLength(3);
    expect(out).toContain('export function f()');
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
  const IMPORTS = "import { ecarter, reprendre, creerPile, valider } from './idees.js';\n";
  const change = (from: string): boolean => from === './idees.js';
  const juger = (module: string, corps: string, autour = ''): Promise<string | null | undefined> =>
    emptyTest(
      readTests(`${IMPORTS}${autour}\nit('un cas', async () => {\n${corps}\n});\n`),
      async (how) => {
        const m = await load(breakSource(module, how)!);
        try {
          await new (Object.getPrototypeOf(async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<void>)('ecarter', 'reprendre', 'creerPile', 'valider', 'expect', `${autour}\n${corps}`)(m.ecarter, m.reprendre, m.creerPile, m.valider, expect);
          return true;
        } catch {
          return false;
        }
      },
      change,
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
      ['une variable « attendu », un « expect » sans suite', `const attendu = 'neuve'; ${UN} const checked = r; expect(checked);`, EMPTY_TEST.sansVerification],
      ['une vérification en commentaire', `${UN} // expect(r.etat).toBe('neuve')`, EMPTY_TEST.sansVerification],
      ['ne se sert pas du code', 'expect(1 + 1).toBe(2);', EMPTY_TEST.sansCode],
      ['avale le plantage', `try { ${UN} } catch {} expect(true).toBe(true);`, EMPTY_TEST.sansCode],
    ])(`${sorte}, refusé : %s`, async (_nom, corps, why) => {
      expect(await juger(MODULES[sorte], corps)).toBe(why);
    });
  }
  const EFFET = "export async function ecarter(i) { if (!i.id) throw new Error('inconnue'); i.etat = 'ecartee'; return i; }\nexport const reprendre = async (i) => { i.etat = 'neuve'; return i; };\n";
  it.each([
    ['le refus avalé, puis l’état de départ', "const i = { id: 1, etat: 'gardee' }; await ecarter(i).catch(() => {}); expect(i.etat).toBe('gardee');"],
    ['le refus avalé, puis rien', 'await ecarter({ id: 1 }).catch(() => {}); expect(true).toBe(true);'],
    ['Promise.allSettled', "await Promise.allSettled([ecarter({ id: 1 })]); expect('a').toBe('a');"],
    ['then avec deux suites', 'let fini = false; await ecarter({ id: 1 }).then(() => { fini = true; }, () => { fini = true; }); expect(fini).toBe(true);'],
    ['finally', 'let fini = false; await ecarter({ id: 1 }).finally(() => { fini = true; }).catch(() => {}); expect(fini).toBe(true);'],
  ])('asynchrone, refusé : %s (vérificateur, 30/12)', async (_nom, corps) => {
    expect(await juger(EFFET, corps)).toBe(EMPTY_TEST.sansCode);
  });
  it.each([
    ['un refus attendu', 'await expect(ecarter({})).rejects.toThrow();'],
    ['un refus attendu, attrapé à la main', "const dit = await ecarter({}).catch((e) => e.message); expect(dit).toBe('inconnue');"],
    ['le refus avalé, mais l’état changé est vérifié', "const i = { id: 1, etat: 'gardee' }; await ecarter(i).catch(() => {}); expect(i.etat).toBe('ecartee');"],
    ['then', "await ecarter({ id: 1 }).then((r) => expect(r.etat).toBe('ecartee'));"],
    ['Promise.all', "const [r] = await Promise.all([reprendre({ id: 1 })]); expect(r.etat).toBe('neuve');"],
    ['allSettled, et le résultat est lu', "const [r] = await Promise.allSettled([ecarter({ id: 1 })]); expect(r.status).toBe('fulfilled');"],
  ])('asynchrone, gardé : %s', async (_nom, corps) => {
    expect(await juger(EFFET, corps)).toBeNull();
  });
  it('un code qui agit sans rien rendre n’est plus dit « pas prouvé »', async () => {
    const module = MODULES['agit sans rien rendre'];
    expect(await juger(module, "const i = { id: 1, etat: 'gardee' }; ecarter(i); reprendre(i); expect(i.etat).toBe('neuve');")).toBeNull();
    expect(await juger(module, 'expect(() => reprendre({})).toThrow();')).toBeNull();
  });
  it('une erreur attendue d’une chose rendue par le code (fabrique, fonction en deux temps) est gardée', async () => {
    const module = "export function creerPile() { return { depiler() { throw new Error('vide'); } }; }\nexport const valider = (champ) => (v) => { if (v < 0) throw new Error(champ); };";
    expect(await juger(module, 'expect(() => creerPile().depiler()).toThrow();')).toBeNull();
    expect(await juger(module, "expect(() => valider('âge')(-1)).toThrow();")).toBeNull();
  });
  const lire = (imports: string, corps: string, autour = '') => readTests(`${imports}\n${autour}\nit('a', () => { ${corps} });`);
  const toujoursVert = async () => true;
  it('un essai juste qui protège un code que la mission n’a pas changé : pas contrôlé', async () => {
    const panier = "import { total } from './panier.js';";
    expect(await emptyTest(lire(panier, 'expect(total([1])).toBe(1);'), toujoursVert, change)).toBeUndefined();
    expect(await emptyTest(lire(panier, 'expect(fait()).toBe(1);', 'const fait = () => total([1]);'), toujoursVert, change)).toBeUndefined();
    expect(await emptyTest(lire(panier, 'expect(t).toBe(1);', 'let t;\nbeforeEach(() => { t = total([1]); });'), toujoursVert, change)).toBeUndefined();
    expect(await emptyTest(lire('', "expect((await import('./panier.js')).total([1])).toBe(1);"), toujoursVert, change)).toBeUndefined();
    // Il cite le code changé, ou aucun code du projet : là, c'est sûr.
    expect(await emptyTest(lire(panier, 'expect(1).toBe(1);'), toujoursVert, change)).toBe(EMPTY_TEST.sansCode);
    expect(await emptyTest(lire("import { reprendre } from './idees.js';", 'try { reprendre(1); } catch {} expect(1).toBe(1);'), toujoursVert, change)).toBe(EMPTY_TEST.sansCode);
  });
  it('seconde relecture : préparation, module d’assertion, aide de la mission, import pour son effet, erreur d’un voisin, boucle', async () => {
    const idees = "import { reprendre } from './idees.js';";
    const rouge = async () => false;
    // Une préparation commune se lit ; un essai sans vérification n'est jamais dit « rougit quand le code est cassé ».
    expect(await emptyTest(lire(idees, 'reprendre(i);', 'let i;\nbeforeEach(() => { i = { etat: 1 }; });'), rouge, change)).toBe(EMPTY_TEST.sansVerification);
    expect(await emptyTest(lire(`${idees}\nimport { ECARTEE } from './donnees.js';`, 'reprendre(ECARTEE);'), rouge, change)).toBeUndefined();
    expect(await emptyTest(lire(idees, 'reprendre(1);', 'afterEach(() => { expect(total).toBe(1); });'), rouge, change)).toBeNull();
    // Le module d'assertion n'est pas « du code d'ailleurs ».
    expect(await emptyTest(lire("import assert from 'node:assert';", "assert.strictEqual('a', 'a');"), toujoursVert, change)).toBe(EMPTY_TEST.sansCode);
    expect(await emptyTest(lire("import { expect } from 'chai';", "expect('a').to.equal('a');"), toujoursVert, change)).toBe(EMPTY_TEST.sansCode);
    // L'aide qui vérifie est dans un fichier changé.
    expect(await emptyTest(lire("import { pareil } from './aides.js';", 'pareil(1, 1);'), rouge, () => 'verifie')).toBeUndefined();
    expect([checksForTests('export function pareil(a, b) { assert.equal(a, b); }'), checksForTests("export function f() { throw new Error('expect(1)'); }")]).toEqual([true, false]);
    // Vert à raison.
    for (const source of [
      "import './idees.js';\nit('a', () => { expect(globalThis.pause).toBe(true); });",
      `${idees}\nimport { payer } from './caisse.js';\nit('a', () => { expect(() => payer(reprendre([]))).toThrow(); });`,
      `${idees}\nit('a', () => { expect(() => { while (true) reprendre(1); }).toThrow(); });`,
    ])
      expect(await emptyTest(readTests(source), toujoursVert, change), source).toBeUndefined();
  });
  it('peut-être sauté sur cette machine : vert ne dit rien', async () => {
    for (const source of ["it.skipIf(windows)('a', () => { expect(1).toBe(1); });", "describe.runIf(linux)('g', () => { it('a', () => { expect(1).toBe(1); }); });", "describe.only('g', () => {});\nit('a', () => { expect(1).toBe(1); });"])
      expect(await emptyTest(readTests(source), toujoursVert, change), source).toBeUndefined();
  });
  it('pas mesurable : une vérification venue d’ailleurs n’est jamais reprochée, un essai sûrement vide l’est', async () => {
    const jamais = async () => null;
    const idees = "import { reprendre } from './idees.js';\n";
    for (const [imports, corps] of [
      ["import { strictEqual } from 'node:assert';", "strictEqual(reprendre(1), 'neuve');"],
      ["import { equal } from 'node:assert/strict';", "equal(reprendre(1), 'neuve');"],
      ["import { screen } from '@testing-library/react';", "reprendre(1); screen.getByText('neuve');"],
      ["import { pareil } from './support.js';", 'pareil(reprendre(1));'],
      ['', 'expect(reprendre(1)).toBe(1);'],
    ] as const)
      expect(await emptyTest(lire(idees + imports, corps), jamais, change), imports).toBeUndefined();
    expect(await emptyTest(readTests(`${idees}it('a', (t) => { t.is(reprendre(1), 1); });`), jamais, change)).toBeUndefined();
    expect(await emptyTest(lire(idees, 'reprendre(1);'), jamais, change)).toBe(EMPTY_TEST.sansVerification);
    expect(await emptyTest(lire(idees, "reprendre(idee('neuve'));", 'const idee = (etat) => ({ etat });'), jamais, change)).toBe(EMPTY_TEST.sansVerification);
  });
});
