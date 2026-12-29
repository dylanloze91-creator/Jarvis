import { describe, expect, it } from 'vitest';
import { diagnosePrompt } from './engine/missionPrompts.js';
import { parsePlanReply } from './taskPrompts.js';
import { casesEditRule, casesWithoutTest, changedSince, checkDiagnosis, readCases, sameFailureRule, uncoveredParts, weakTest } from './taskMethod.js';
import { testExcerpt } from './testOutput.js';

/** La demande de la mission 09d-3 (29 décembre 2026) : 7 sur 9, un cas lu de travers, un diagnostic faux suivi. */
const DEMANDE = `Ajoute deux fonctions :
- un projet null ou vide enlève le projet ;
- reprendre une idée écartée lui rend l'état qu'elle avait avant, même si je l'ai écartée deux fois de suite ;
- un identifiant inconnu donne une erreur en français qui le cite ;
- la liste que je donne n'est jamais modifiée.`;
const CAS = [
  { demande: 'un projet null ou vide enlève le projet', essai: 'changer avec null → projet null' },
  { demande: "reprendre une idée écartée lui rend l'état qu'elle avait avant", essai: 'écarter, reprendre → gardee' },
  { demande: "écartée deux fois de suite", essai: 'écarter, écarter, reprendre → gardee' },
  { demande: 'un identifiant inconnu donne une erreur en français qui le cite', essai: 'reprendre("x") → erreur avec x' },
];

describe('la demande découpée en cas (tâche 03o)', () => {
  it('garde les cas de la demande, écarte celui qui est inventé', () => {
    const { cases, invented } = readCases([...CAS, { demande: 'afficher un bouton rouge dans la barre', essai: 'clic' }], DEMANDE);
    expect(cases).toHaveLength(4);
    expect(cases[2]).toEqual({ asked: 'écartée deux fois de suite', check: 'écarter, écarter, reprendre → gardee' });
    expect(invented).toEqual(['afficher un bouton rouge dans la barre']);
  });

  it.each([undefined, null, 'texte', {}, [3, null, {}]])('rien de lisible (%j) : aucun cas, aucune erreur', (raw) => {
    expect(readCases(raw, DEMANDE)).toEqual({ cases: [], invented: [] });
  });

  it('dit le passage qu’aucun cas ne reprend', () => {
    const { cases } = readCases(CAS, DEMANDE);
    expect(uncoveredParts(DEMANDE, cases)).toEqual(["la liste que je donne n'est jamais modifiée"]);
    expect(casesEditRule(cases, uncoveredParts(DEMANDE, cases))).toContain('jamais modifiée');
    expect(casesEditRule([], [])).toBe('');
  });

  it('un titre ne sert qu’à un cas : « écartée » une fois ne vaut pas « deux fois de suite »', () => {
    const { cases } = readCases(CAS, DEMANDE);
    const essais = `
  it('un projet null ou vide enlève le projet', () => {});
  it("reprendre une idée écartée lui rend l'état qu'elle avait avant", () => {});
  // écartée deux fois de suite : 'à faire'
  it('un identifiant inconnu donne une erreur en français qui le cite', () => {});`;
    expect(casesWithoutTest(cases, [essais]).map((c) => c.asked)).toEqual(['écartée deux fois de suite']);
    expect(casesWithoutTest(cases, [`${essais}\n  it('idée écartée deux fois de suite : état d’avant', () => {});`])).toEqual([]);
  });

  it('une vérification, un commentaire ou un essai sauté n’est pas un essai du cas', () => {
    const cases = [{ asked: 'reprendre une idée écartée', check: 'x' }];
    for (const line of ["    expect(reprendre(idee).etat).toBe('ecartee');", "  it.skip('reprendre une idée écartée', () => {});", "const a = 'x'; // reprendre une idée écartée"])
      expect(casesWithoutTest(cases, [line]), line).toHaveLength(1);
    for (const line of ["  it('reprendre une idée écartée', () => {});", "    'reprendre une idée écartée',", "  ['reprendre une idée écartée', () => 1],", "it.each(['reprendre une idée écartée'])('cas : %s', () => {});"])
      expect(casesWithoutTest(cases, [line]), line).toEqual([]);
  });

  it('un essai conditionnel, une table sur plusieurs lignes ou un groupe porte le cas ; un essai coupé, non', () => {
    const cases = [{ asked: 'reprendre une idée écartée', check: 'x' }];
    for (const source of ["it.skipIf(process.platform === 'win32')('reprendre une idée écartée', f);", "it.each([\n  1,\n])('reprendre une idée écartée %s', f);", "describe('reprendre une idée écartée', () => {"]) expect(casesWithoutTest(cases, [source]), source).toEqual([]);
    for (const source of ["it.skip(\n  'reprendre une idée écartée',\n  f);", '// [Fact] public void Reprendre_une_idee_ecartee()', '# def test_reprendre_une_idee_ecartee():']) expect(casesWithoutTest(cases, [source]), source).toHaveLength(1);
  });

  it('le titre le plus proche va au bon cas, quel que soit l’ordre', () => {
    const cases = [{ asked: 'reprendre une idée écartée', check: 'x' }, { asked: 'reprendre une idée écartée deux fois de suite', check: 'x' }];
    expect(casesWithoutTest(cases, ["it('reprendre une idée écartée deux fois de suite', f);\nit('reprendre une idée écartée', f);"])).toEqual([]);
  });

  it('reconnaît un essai Python ou .NET, et ne réclame rien pour une couleur', () => {
    const cases = [{ asked: 'idée écartée deux fois', check: 'x' }, { asked: 'le bouton en bleu', check: '' }];
    expect(casesWithoutTest(cases, ['def test_idee_ecartee_deux_fois():'])).toEqual([]);
    expect(casesWithoutTest(cases, ['public void IdeeEcarteeDeuxFois()'])).toEqual([]);
    expect(casesWithoutTest(cases, []).map((c) => c.asked)).toEqual(['idée écartée deux fois']);
  });

  it('le plan garde les cas, et un « cas » illisible ne le fait jamais refuser', () => {
    const plan = (cas: unknown) => parsePlanReply(JSON.stringify({ fichiers: [{ chemin: 'src/a.ts' }], ...(cas === undefined ? {} : { cas }) }));
    expect(plan(CAS).cases).toEqual(CAS);
    expect(plan('n’importe quoi').files).toHaveLength(1);
    expect('cases' in plan(undefined)).toBe(false);
  });
});

describe('un essai qui raterait avec un code faux (mission 3, 29 décembre)', () => {
  const cas = { asked: "reprendre une idée écartée lui rend l'état qu'elle avait avant", check: 'x' };
  const titre = 'reprendre une idée écartée lui rend son état avant';
  const essai = (corps: string, nom = titre) => `it('${nom}', () => {\n${corps}\n});\n`;
  const neuve = "  expect(reprendre(ecarter(i)).etat).toBe('neuve');";
  const gardee = "  expect(reprendre(ecarter(j)).etat).toBe('gardee');";

  it.each([
    ['seul', essai(neuve)],
    ['un voisin parle de « gardee »', essai(neuve) + essai(gardee, 'autre chose')],
    ['un titre « idée gardée »', essai(`  const i = { etat: 'neuve', titre: 'idée gardee' };\n${neuve}`)],
    ['une constante mal nommée', essai(`  const gardee = { etat: 'neuve' };\n${neuve}`)],
    ['un commentaire', essai(`  // expect(x.etat).toBe('gardee')\n${neuve}`)],
    ['une constante après', `${essai(neuve)}const etats = ['x', 'gardee'];`],
    ['deux fois la même', essai(neuve) + essai(neuve, `${titre} (2)`)],
    ['une autre propriété', essai(`${neuve}\n  expect(i.projet).toBe('maison');`)],
    ['une longueur à côté', essai(`${neuve}\n  expect(liste).toHaveLength(1);`)],
    ['l’état relu sur la même idée', essai('  expect(reprendre(ecarter(i)).etat).toBe(i.etat);')],
    ['node:test', essai("  assert.equal(reprendre(ecarter(i)).etat, 'neuve');")],
    ['une étape vérifiée avant (essai de Qwen 4)', essai("  let liste = [idee];\n  liste = changerIdee(liste, '1', { etat: 'ecartee' });\n  expect(liste[0].etat).toBe('ecartee');\n  liste = reprendreIdee(liste, '1');\n  expect(liste[0].etat).toBe('neuve');")],
    ['une étape, deux variables', essai("  const a = ecarter(i);\n  expect(a.etat).toBe('ecartee');\n  const b: Idee = await reprendre(a);\n  expect(b.etat).toBe('neuve');")],
    ['un « pas écartée » à côté', essai(`  const r = reprendre(ecarter({ etat: 'neuve' }));
  expect(r.etat).toBe('neuve');
  expect(r.etat).not.toBe('ecartee');`)],
    ['un toBeDefined à côté', essai(`  const r = reprendre(ecarter({ etat: 'neuve' }));
  expect(r.etat).toBeDefined();
  expect(r.etat).toBe('neuve');`)],
    ['un toBeDefined seul', essai(`  expect(reprendre(ecarter({ etat: 'neuve' })).etat).toBeDefined();`)],
    ['l’objet entier à côté', essai(`  const r = reprendre(ecarter({ etat: 'neuve' }));
  expect(r.etat).toBe('neuve');
  expect(r).toEqual({ etat: 'neuve', avant: 'neuve' });`)],
    ['d’autres guillemets', essai(`  expect(reprendre(ecarter({ etat: 'neuve' })).etat).toBe('neuve');
  expect(reprendre(ecarter({ etat: 'neuve' })).etat).toEqual("neuve");`)],
    ['un « ne plante pas » à côté', essai(`  expect(() => reprendre({})).not.toThrow();
  expect(reprendre(ecarter({ etat: 'neuve' })).etat).toBe('neuve');`)],
    ['deux fois le même départ en variable', essai("  const i = { etat: 'neuve' };\n  expect(reprendre(ecarter(i)).etat).toBe(i.etat);") + essai("  const i = { etat: 'neuve' };\n  expect(reprendre(ecarter(i)).etat).toBe(i.etat);", `${titre} (2)`)],
    ['un essai sauté', essai(neuve) + essai(gardee).replace('it(', 'it.skip(')],
  ])('ne prouve rien : %s', (_nom, source) => {
    expect(weakTest(cas, [source])).toContain('un seul résultat');
  });

  it.each([
    ['les deux dans un essai', essai(`${neuve}\n${gardee}`)],
    ['deux variables, même fonction', essai("  const a = reprendre(x);\n  const b = reprendre(y);\n  expect(a.etat).toBe('neuve');\n  expect(b.etat).toBe('gardee');")],
    ['dans deux essais', essai(neuve) + essai(gardee, `${titre} (2)`)],
    ['dans deux fichiers d’un groupe', `describe('${titre}', () => {\n  it('un', () => {\n${neuve}\n  });\n  it('deux', () => {\n${gardee}\n  });\n});`],
    ['une table', `it.each(['neuve', 'gardee'])('${titre} : %s', (etat) => {\n  expect(f(etat).etat).toBe(etat);\n});`],
    ['une table sur plusieurs lignes', `it.each([\n  ['neuve'],\n  ['gardee'],\n])('${titre} : %s', (etat) => {\n  expect(f(etat)).toBe(etat);\n});`],
    ['une table en gabarit', 'it.each`etat\n${1}`(\'' + titre + "', ({ etat }) => {\n  expect(f(etat)).toBe(etat);\n});"],
    ['une boucle', essai("  for (const etat of ['neuve', 'gardee']) expect(f(etat).etat).toBe(etat);")],
    ['une liste d’idées à la Prettier', essai(`  const idees = [\n    { etat: 'neuve' },\n    { etat: 'gardee' },\n  ];\n${neuve}\n${gardee}`)],
    ['une fois l’objet, une fois l’état', essai(`${neuve}\n  expect(reprendre(j)).toEqual({ etat: 'gardee' });`)],
    ['vrai et faux', essai('  expect(f(1)).toBe(true);\n  expect(f(2)).toBe(false);')],
    ['-1 et 1', essai('  expect(f(1)).toBe(-1);\n  expect(f(2)).toBe(1);')],
    ['trouvé et liste vide', essai("  expect(f('été')).toHaveLength(1);\n  expect(f('hiver')).toEqual([]);")],
    ['ABC et abc', essai("  expect(f('x')).toBe('ABC');\n  expect(f('y')).toBe('abc');")],
    ['une erreur attendue', essai("  expect(() => f('x')).toThrow(/x/);")],
    ['une erreur attendue, promesse', essai("  await expect(f('x')).rejects.toThrow();")],
    ['node:test', essai("  assert.equal(f(1), 'a');\n  assert.strictEqual(f(2), 'b');")],
    ['une expression régulière et une parenthèse en texte', essai(`  const r = /['")(]/;\n  const t = ')';\n${neuve}\n${gardee}`)],
    ['écran, deux textes', essai(`  render(<Idee etat="neuve"/>); expect(screen.getByText('neuve')).toBeInTheDocument(); cleanup();
  render(<Idee etat="gardee"/>); expect(screen.getByText('gardee')).toBeInTheDocument();`)],
    ['écran, deux sélecteurs', essai(`  expect(a.querySelector('.neuve')).not.toBeNull();
  expect(b.querySelector('.gardee')).not.toBeNull();`)],
    ['une boucle autour', `for (const [depart, rendu] of [['neuve','neuve'],['gardee','gardee']]) { it('${titre} ' + depart, () => expect(reprendre(ecarter({ etat: depart })).etat).toBe(rendu)); }`],
    ['un forEach autour', `CAS.forEach(([depart, rendu]) => it('${titre} ' + depart, () => expect(reprendre(ecarter({ etat: depart })).etat).toBe(rendu)));`],
    ['une fonction d’aide', essai(`  const verifie = (etat) => expect(reprendre(ecarter({ etat })).etat).toBe(etat);
  verifie('neuve');
  verifie('gardee');`)],
    ['assert.ok', essai(`  assert.ok(reprendre(ecarter({ etat: 'neuve' })).etat === 'neuve');
  assert.ok(reprendre(ecarter({ etat: 'gardee' })).etat === 'gardee');`)],
    ['contient, ne contient pas', essai(`  expect(f(1)).toContain('a');
  expect(f(2)).not.toContain('a');`)],
    ['du JSX et une apostrophe', essai(`  const { container } = render(<Compteur onClick={clic} />);
  render(<p>L'idée</p>); expect(f(1)).toBe(0);
  const s = (x) => { return /'/.test(x); };
  expect(f(2)).toBe(2);`)],
    ['Python : pas lu, pas reproché', 'def test_reprendre_une_idee_ecartee_lui_rend_son_etat_avant():\n    assert f(1) == 2'],
  ])('rien à redire : %s', (_nom, source) => {
    expect(weakTest(cas, [source])).toBeNull();
  });

  it('l’essai du cas voisin ne prouve pas le cas simple', () => {
    const simple = { asked: 'reprendre une idée écartée', check: 'x' };
    const deux = { asked: 'reprendre une idée écartée deux fois de suite', check: 'x' };
    const source = essai(neuve, simple.asked) + essai(gardee, deux.asked);
    expect(weakTest(simple, [source], [simple, deux])).toContain('un seul résultat');
  });
  it('la demande donne elle-même le résultat : rien à redire', () => {
    const asked = 'une vieille idée écartée redevient neuve';
    expect(weakTest({ asked, check: 'x' }, [essai(neuve, asked)])).toBeNull();
    const depart = 'écarter une idée neuve puis la reprendre rend son état d’avant';
    expect(weakTest({ asked: depart, check: 'x' }, [essai(neuve, depart)])).toContain('un seul résultat');
  });
  it('un fichier mal fermé ou démesuré ne bloque pas', () => {
    const debut = Date.now();
    for (const source of [`it('${titre}', () => {\n`.repeat(20_000), 'x'.repeat(3_000_000)]) expect(weakTest(cas, [source])).toBeNull();
    expect(Date.now() - debut).toBeLessThan(3_000);
  });
  it('« jamais modifiée » et « une erreur » n’ont qu’un résultat, une couleur n’a pas d’essai ; « toujours » n’excuse rien', () => {
    for (const asked of ['la liste que je donne n’est jamais modifiée', 'un identifiant inconnu donne une erreur']) expect(weakTest({ asked, check: 'x' }, [essai(neuve, asked)]), asked).toBeNull();
    expect(weakTest({ asked: 'le bouton en bleu', check: '' }, [essai(neuve, 'le bouton en bleu')])).toBeNull();
    expect(weakTest({ asked: 'reprendre rend toujours son état', check: 'x' }, [essai(neuve, 'reprendre rend toujours son état')])).toContain('un seul résultat');
  });
  it('les exemples du modèle sont lus, tableau, null ou texte vide compris ; un seul résultat prévu se dit', () => {
    const lu = (exemples: unknown) => readCases([{ demande: CAS[1]!.demande, exemples }], DEMANDE).cases[0]!;
    expect(lu([{ depart: 'neuve', attendu: 'neuve' }, { depart: 'x' }, null, 3, { depart: 'deux', attendu: 2 }]).examples).toEqual([{ from: 'neuve', expect: 'neuve' }, { from: 'deux', expect: '2' }]);
    expect(lu([{ depart: 'a', attendu: ['chat'] }, { 'départ': 'b', 'résultat': [] }]).check).toBe('a → ["chat"] ; b → []');
    expect(lu([{ depart: 'a', attendu: null }, { depart: 'b', attendu: '' }]).examples?.map((e) => e.expect)).toEqual(['null', '""']);
    expect(casesEditRule([lu([{ depart: 'a', attendu: 'x' }])], [])).toContain('un seul résultat attendu');
    expect(casesEditRule([lu([{ depart: 'a', attendu: -1 }, { depart: 'b', attendu: 1 }])], [])).not.toContain('un seul résultat attendu');
  });
});

describe('un diagnostic est une piste (tâche 03o)', () => {
  const sortie = ["AssertionError: expected 'neuve' to be 'gardee' // Object.is equality"];
  const code = "const etat = idee.avant ?? 'neuve';\n";
  const avis = (h: object) => checkDiagnosis({ hypotheses: [{ cause: 'c', file: 'a.ts', fix: 'f', ...h }], chosen: 0, filesToRead: [] }, sortie, () => code);

  it('garde ce qui colle à la sortie, même guillemets ou espaces changés', () => {
    expect(avis({ preuve: "« expected  ‘neuve’ to be 'gardee' »", ligne: "const etat = idee.avant ?? 'neuve';" }).text).toContain('→ c (a.ts) : f [vu dans la sortie');
  });
  it('écarte une valeur absente de la sortie, ou une ligne absente du fichier', () => {
    expect(avis({ preuve: "expected 'ecartee'" })).toMatchObject({ text: '', rejected: [expect.stringContaining('n’est pas dans la sortie')] });
    expect(avis({ ligne: 'return idee.projet;' }).rejected[0]).toContain('n’est pas dans a.ts');
  });
  it('un point ou des points de suspension en trop ne font pas écarter une bonne citation', () => {
    for (const preuve of ["expected 'neuve' to be 'gardee' // Object.is equality.", "expected 'neuve' … 'gardee'", "…expected 'neuve'…"]) expect(avis({ preuve }).rejected, preuve).toEqual([]);
  });
  it('une preuve vide n’est pas une preuve ; des morceaux dans le désordre non plus', () => {
    expect(avis({ preuve: '...' }).text).toContain('[sans preuve]');
    expect(avis({ preuve: "'gardee' ... expected 'neuve'" }).rejected).toHaveLength(1);
  });
  it('sans sortie (remarque de la revue), seule la ligne de code est contrôlée', () => {
    const h = { cause: 'c', file: 'a.ts', fix: 'f', preuve: 'const etat' };
    expect(checkDiagnosis({ hypotheses: [h], chosen: 0, filesToRead: [] }, [], () => code).text).toContain('[sans preuve]');
    expect(checkDiagnosis({ hypotheses: [{ ...h, ligne: 'absente du fichier' }], chosen: 0, filesToRead: [] }, [], () => code).rejected).toHaveLength(1);
  });
  it('sans citation, la piste reste et le dit', () => expect(avis({}).text).toContain('[sans preuve]'));
  it('celle qui est choisie passe devant, et un rejet n’emporte pas les autres', () => {
    const r = checkDiagnosis({ hypotheses: [{ cause: 'a', fix: 'x' }, { cause: 'b', fix: 'y' }, { cause: 'z', fix: 'y', preuve: 'absent' }], chosen: 1, filesToRead: [] }, sortie, () => null);
    expect(r.text.split('\n')).toEqual(['→ b : y [sans preuve]', '- a : x [sans preuve]']);
    expect(r.rejected).toHaveLength(1);
  });
});

describe('le même échec deux fois (tâche 03o)', () => {
  it('montre ce que la correction d’avant avait changé', () => {
    const avant = '--- a/x.ts\n+++ b/x.ts\n+const a = 1;\n';
    expect(changedSince(avant, `${avant}-const b = 1;\n+const b = 2;\n`)).toEqual(['-const b = 1;', '+const b = 2;']);
    const regle = sameFailureRule(['test: x'], ['+const b = 2;']);
    expect(regle).toContain('+const b = 2;');
    expect(diagnosePrompt(['test: x'], [], undefined, regle)).toContain('La cause est donc ailleurs');
    expect(sameFailureRule([], ['+x'])).toBe('');
  });
});

describe('la sortie de l’essai garde ses valeurs (tâche 03o)', () => {
  it('attendu, obtenu et ligne de l’essai, même noyés dans une longue suite', () => {
    const bruit = Array.from({ length: 400 }, (_, i) => ` ✓ src/f${i}.test.ts (3 tests) error ${i}`);
    const sortie = [
      ...bruit,
      '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯',
      '',
      ' FAIL  src/idees.test.ts > idées > écartée deux fois de suite',
      "AssertionError: expected { etat: 'neuve' } to match object { etat: 'gardee' }",
      '',
      '- Expected',
      '+ Received',
      '',
      '-   "etat": "gardee",',
      '+   "etat": "neuve",',
      ' ❯ src/idees.test.ts:12:20',
      '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯',
      ...bruit.slice(0, 40),
    ].join('\n');
    const extrait = testExcerpt(sortie);
    for (const morceau of ['+   "etat": "neuve"', '-   "etat": "gardee"', 'idees.test.ts:12:20']) expect(extrait).toContain(morceau);
    expect(extrait.split('\n').length).toBeLessThanOrEqual(60);
  });
  it('cinq FAIL à la suite pour une même erreur, ou de longs diffs : les valeurs et le résumé restent', () => {
    const cinq = [...Array.from({ length: 5 }, (_, i) => ` FAIL  a.test.ts > cas ${i}`), 'AssertionError: expected 1 to be 2', '- 2', '+ 1', ' ❯ a.test.ts:12:3', '      Tests  5 failed (5)'].join('\n');
    for (const morceau of ['+ 1', 'a.test.ts:12:3', '5 failed']) expect(testExcerpt(cinq)).toContain(morceau);
    const longs = [...Array.from({ length: 4 }, (_, i) => [` FAIL  a.test.ts > long ${i}`, ...Array.from({ length: 60 }, (_, j) => `+ ligne ${i}-${j} ${'x'.repeat(400)}`), '⎯⎯⎯⎯⎯⎯[1/4]⎯']).flat(), '      Tests  4 failed (4)'].join('\n');
    expect(testExcerpt(longs)).toContain('4 failed');
    expect(testExcerpt(longs).split('\n').length).toBeLessThanOrEqual(60);
  });
});
