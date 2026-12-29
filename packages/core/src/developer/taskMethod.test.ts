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
  const cas = { asked: "reprendre une idée écartée lui rend l'état qu'elle avait avant", check: 'x', examples: [{ from: 'gardee, écarter, reprendre', expect: 'gardee' }, { from: 'neuve, écarter, reprendre', expect: 'neuve' }] };
  const titre = 'reprendre une idée écartée lui rend son état avant';
  const essai = (corps: string) => `it('${titre}', () => {\n${corps}\n});\nit('autre chose', () => {\n  expect(x).toBe('gardee');\n});`;

  it('l’essai qui part de « neuve » et attend « neuve » ne suffit pas, même si un autre parle de « gardee »', () => {
    expect(weakTest(cas, [essai("  expect(reprendre(ecarter(neuve)).etat).toBe('neuve');")])).toContain('gardee, écarter, reprendre → gardee');
  });
  it('les deux états dans l’essai, dans deux essais, dans une table ou un groupe : rien à redire', () => {
    const deux = "  expect(a.etat).toBe('neuve');\n  expect(b.etat).toBe('gardee');";
    for (const source of [
      essai(deux),
      `it('${titre} (neuve)', () => {\n  expect(a).toBe('neuve');\n});\nit('${titre} (2)', () => {\n  expect(a).toBe('gardee');\n});`,
      `it.each([\n  ['neuve'],\n  ['gardee'],\n])('${titre} : %s', (etat) => {\n  expect(f(etat)).toBe(etat);\n});`,
      `describe('${titre}', () => {\n  it('un', () => {\n    expect(a).toBe('neuve');\n  });\n  it('deux', () => {\n    expect(a).toBe('gardee');\n  });\n});`,
    ]) expect(weakTest(cas, [source]), source).toBeNull();
  });
  it('un seul résultat prévu, ou deux fois le même : dit', () => {
    expect(weakTest({ asked: cas.asked, check: 'x' }, [])).toContain('un seul résultat');
    expect(weakTest({ ...cas, examples: [{ from: 'a', expect: 'Gardée' }, { from: 'b', expect: 'gardee' }] }, [])).toContain('toujours');
    expect(casesEditRule([{ asked: cas.asked, check: 'x' }], [])).toContain('un seul résultat attendu');
  });
  it('« jamais modifiée » n’a qu’un résultat possible, une couleur n’a pas d’essai : rien à redire', () => {
    expect(weakTest({ asked: 'la liste que je donne n’est jamais modifiée', check: 'x' }, [])).toBeNull();
    expect(weakTest({ asked: 'le bouton en bleu', check: '' }, [])).toBeNull();
  });
  it('« trouvé » et « pas trouvé » : la négation seule ne se cherche pas dans l’essai', () => {
    expect(weakTest({ asked: 'cherche sans accents', check: 'x', examples: [{ from: 'ete', expect: 'trouvé' }, { from: 'hiver', expect: 'pas trouvé' }] }, ["it('cherche sans accents', () => {\n  expect(f('ete')).toBe(true);\n});"])).toBeNull();
  });
  it('les exemples du modèle sont lus, même mal formés', () => {
    const lu = readCases([{ demande: CAS[1]!.demande, exemples: [{ depart: 'neuve', attendu: 'neuve' }, { depart: 'x' }, null, 3, { depart: 'deux', attendu: 2 }] }], DEMANDE).cases[0]!;
    expect(lu.examples).toEqual([{ from: 'neuve', expect: 'neuve' }, { from: 'deux', expect: '2' }]);
    expect(lu.check).toBe('neuve → neuve ; deux → 2');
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
