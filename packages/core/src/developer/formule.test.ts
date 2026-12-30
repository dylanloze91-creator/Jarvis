import { describe, expect, it } from 'vitest';
import { computeFormula, sameResult, sayValue } from './formule.js';
import { seenValues } from './testOutput.js';
import { checkDiagnosis, diffCode, quickResultNudge, redResults, withoutProbes } from './taskMethod.js';

const calc = (text: string, values = {}) => {
  const result = computeFormula(text, values);
  return result.ok ? result.value : result.why;
};

describe('une formule calculée par Jarvis (tâche 03s)', () => {
  it.each([
    ['1 + 2 * 3', 7], ['(1 + 2) * 3', 9], ['2 ** 3 ** 2', 512], ['-2 + 5', 3], ['7 % 4', 3], ['1_000 / 4', 250], ['Math.max(1, Math.abs(-4), 2)', 4],
    ['10 - 3 - 2', 5], ['Math.PI', Math.PI], ['1 < 2 && 3 >= 3', true], ['!(1 === 2)', true], ['2 > 1 ? 10 : 20', 10], ['1e3', 1000], ['.5 * 2', 1], ['atan2(1, 1) * 180 / PI', 45],
  ])('%s', (text, value) => {
    if (typeof value === 'boolean') expect(calc(text)).toBe(value);
    else expect(calc(text)).toBeCloseTo(value);
  });
  it('des valeurs nommées, des étapes', () => {
    expect(calc('angle = Math.asin(-nz); angle * 180 / Math.PI', { nz: -1 })).toBeCloseTo(90);
    expect(calc('const nz = -0.5\nMath.asin(-nz) * 180 / Math.PI')).toBeCloseTo(30);
  });
  it('une formule coupée sur plusieurs lignes est une seule formule', () => {
    expect([calc('1\n+ 2'), calc('Math.sqrt(9)\n- 1'), calc('a = 10\n - 3\nb = a * 2')]).toEqual([3, 2, 14]);
  });
  it.each(['process.exit(1)', 'constructor("x")()', 'a.b', 'x[0]', '"a" + 1', 'Math.random()', 'toString()', '', '1 +', '(1', '1 2', `${'('.repeat(200)}1${')'.repeat(200)}`, `${'-'.repeat(500)}1`, 'x = > 1'])('refuse « %s » sans rien exécuter', (text) => {
    expect(computeFormula(text)).toMatchObject({ ok: false });
  });
  it('à l’arrondi près, et un angle en radians vaut le même en degrés', () => {
    expect(sameResult(Math.PI / 2, 90)).toBe(true);
    expect(sameResult(0, 90)).toBe(false);
    expect(sameResult(true, 1)).toBe(false);
    expect([sayValue(-0), sayValue(0.1 + 0.2), sayValue(true)]).toEqual(['0', '0.3', 'vrai']);
  });
});

describe('une piste dont la formule est fausse (mission 7, 29 décembre)', () => {
  const cause = 'Le calcul de l’angle entre la normale et la verticale est inversé. Pour un plafond, Math.acos(-nz) donne 0°.';
  const fix = 'Math.acos(Math.abs(nz)) : pour un plafond (0,0,-1), cela donne 90°.';
  const avis = (more: object) => checkDiagnosis({ hypotheses: [{ cause, file: 'a.ts', fix, ...more }], chosen: 0, filesToRead: [] }, [], () => null);

  it('calcul faux : écartée, avec le vrai nombre', () => {
    const { text, rejected } = avis({ calculs: [{ formule: 'Math.acos(Math.abs(nz)) * 180 / Math.PI', valeurs: { nz: -1 }, attendu: 90 }] });
    expect(text).toBe('');
    expect(rejected[0]).toContain('avec nz = -1 donne 0, pas 90');
  });
  it('formule sans calcul : l’endroit reste, la formule n’est pas montrée', () => {
    for (const more of [{}, { calculs: [{ formule: 'angle(normale)', valeurs: {}, attendu: 90 }] }]) {
      const { text } = avis(more);
      expect(text).toContain('est inversé');
      expect(text).toContain('dev_calcul');
      expect(text).not.toContain('Math.acos');
    }
  });
  it('calcul juste : gardée, avec le résultat', () => {
    const { text } = avis({ fix: 'Math.asin(-nz)', calculs: [{ formule: 'Math.asin(-nz) * 180 / Math.PI', valeurs: { nz: -1 }, attendu: 90 }, { formule: 'Math.asin(-nz)', valeurs: { nz: 0 }, attendu: 0 }] });
    expect(text).toContain('[calculé par Jarvis : Math.asin(-nz) * 180 / Math.PI avec nz = -1 donne 90 ; Math.asin(-nz) avec nz = 0 donne 0]');
  });
  it('un calcul sans rapport avec la correction ne prouve rien', () => {
    expect(avis({ fix: 'Math.acos(-nz)', calculs: [{ formule: '90', valeurs: {}, attendu: 90 }] }).text).not.toContain('calculé par Jarvis');
  });
  it('le calcul d’une autre formule, même avec la même fonction, ne prouve rien (vérificateur, 29 décembre)', () => {
    for (const calcul of [{ formule: 'Math.acos(-nz) * 180 / Math.PI', valeurs: { nz: -1 }, attendu: 0 }, { formule: 'Math.acos(1)', valeurs: {}, attendu: 0 }]) {
      const { text } = avis({ calculs: [calcul] });
      expect(text).not.toContain('calculé par Jarvis');
      expect(text).toContain('dev_calcul');
    }
    // Relecture : un bout de la correction, ou la même suivie d'autre chose, n'est pas la correction.
    for (const [fix, formule, valeurs, attendu] of [['prix * 1.2', '2', {}, 2], ['utiliser liste[i - 1]', 'i', { i: 3 }, 3], ['prix * 1.2 + port', 'prix * 1.2', { prix: 10 }, 12], ['Math.asin(-nz) * 180 / Math.PI', 'Math.asin(-nz) * 0', { nz: 1 }, 0]] as const)
      expect(avis({ cause: 'mauvais calcul', fix, calculs: [{ formule, valeurs, attendu }] }).text).not.toContain('calculé par Jarvis');
    expect(avis({ cause: 'mauvais prix', fix: 'ajouter la TVA', calculs: [{ formule: '2 * 3', valeurs: {}, attendu: 6 }] }).text).not.toContain('calculé par Jarvis');
    expect(avis({ cause: 'mauvais prix', fix: 'prix * 1.2', calculs: [{ formule: 'prix*1.2', valeurs: { prix: 10 }, attendu: 12 }] }).text).toContain('calculé par Jarvis');
  });
  // Second retour, 30 décembre : la formule est enlevée de la correction, il ne doit plus rester aucun calcul.
  const calcul = { formule: 'Math.cos(t)', valeurs: { t: 0 }, attendu: 1 };
  it.each([
    '-Math.cos(t)', '- Math.cos(t)', '−Math.cos(t)', '-(Math.cos(t))', '1-Math.cos(t)', '1 - (Math.cos(t))', 'Math.abs(Math.cos(t))', 'arrondir(Math.cos(t))',
    'Math.max(0, Math.cos(t))', 'Math.max(Math.cos(t), 0)', '!Math.cos(t)', 'Math.cos(t) ** 2', 'Math.cos(t)²', '(Math.cos(t)) / 2', 'Math.cos(t) > 0 ? 1 : 0',
    'Math.cos(t).toFixed(0)', 'x -= Math.cos(t)', 'x *= Math.cos(t)', 'Math.cos(t) puis Math.sin(t)', 'l’opposé de Math.cos(t)', 'Math.cos(t) divisé par deux', 'Math.cos(t) + Math.cos(t)',
    'const a = 90 - Math.cos(t);', 'Math.cos(t)[0]', 'a.Math.cos(t2)', 'Math.cos(t) || 1', 'cible - Math.cos(t)', '√Math.cos(t)',
    'le tiers de Math.cos(t)', 'la somme de Math.cos(t) et de h', 'augmenter Math.cos(t) de 1', 'le maximum entre 0 et Math.cos(t)', 'borner Math.cos(t)', 'Math.cos(t) au cube', '90 · Math.cos(t)', '½ Math.cos(t)', '2 Math.cos(t)',
    'Math.cos(t) : 2', 'Math.cos(t) ⁄ 2', 'convertir t en radians avant Math.cos(t)', 't = nz; Math.cos(t)', 'Remplacer Math.cos(t) par hauteur', 'Remplacer Math.cos(t) par Math.PI', 'Math.cos(t) Math.cos(t)',
  ])('« %s » : ce qui reste n’a pas été calculé', (autre) => {
    expect(avis({ cause: 'mauvais calcul', fix: autre, calculs: [calcul] }).text).not.toContain('calculé par Jarvis');
  });
  it.each(['Math.cos(t)', 'Utiliser `Math.cos(t)`.', '(Math.cos(t))', 'return Math.cos(t);', 'const hauteur = Math.cos(t);', 'Remplacer cette ligne par Math.cos( t ).', 'Math.cos(t) * 180 / Math.PI', 'Math.cos(t) * (180 / Math.PI)'])(
    '« %s » : la formule est toute la correction',
    (autre) => {
      expect(avis({ cause: 'mauvais calcul', fix: autre, calculs: [calcul] }).text).toContain('calculé par Jarvis');
    },
  );
  it('deux formules, chacune calculée', () => {
    const sinus = { formule: 'Math.sin(t)', valeurs: { t: 0 }, attendu: 0 };
    const deux = 'x = Math.cos(t); y = Math.sin(t)';
    expect(avis({ cause: 'mauvais calcul', fix: deux, calculs: [calcul, sinus] }).text).toContain('calculé par Jarvis');
    expect(avis({ cause: 'mauvais calcul', fix: deux, calculs: [calcul] }).text).not.toContain('calculé par Jarvis');
  });
  it('« Math.max(0, i - 1) » se lit sans calcul : la piste reste entière', () => {
    expect(avis({ cause: 'on sort de la liste', fix: 'borner avec Math.max(0, i - 1)' }).text).toContain('Math.max(0, i - 1)');
  });
  it('sans outil de calcul, la formule reste montrée', () => {
    expect(checkDiagnosis({ hypotheses: [{ cause, file: 'a.ts', fix }], chosen: 0, filesToRead: [] }, [], () => null, false).text).toContain('Math.acos(Math.abs(nz))');
  });
  it('une piste sans formule ne change pas', () => {
    expect(avis({ cause: 'le tri manque', fix: 'trier par date' }).text).toBe('→ le tri manque (a.ts) : trier par date [sans preuve]');
  });
});

describe('les lignes pour voir s’enlèvent sans toucher au reste', () => {
  it.each([
    ["console.log('VOIR', 'nz', nz); // voir\nconst a = nz * 2;\nreturn abs(a)\n", 'const a = nz * 2;\nreturn abs(a)\n'],
    ["console.log('VOIR', x); total += x;\ntotal *= 2;\n", 'total += x;\ntotal *= 2;\n'],
    ["if (a) { console.log('VOIR', a); return true; }\n", 'if (a) { return true; }\n'],
    ["if (a) console.log('VOIR', a);\nsuite();\n", 'if (a) void 0;\nsuite();\n'],
    ["if (a)\n  console.log('VOIR', a);\nsuite();\n", 'if (a)\n  void 0;\nsuite();\n'],
    ["console.log('VOIR', f(')'), `${g(1)}`)\nsuite();\n", 'suite();\n'],
    ["// console.log('VOIR', a);\nconsole.log('VOIRIE', a);\nconsole.log('bonjour');\n", "// console.log('VOIR', a);\nconsole.log('VOIRIE', a);\nconsole.log('bonjour');\n"],
    ["console.log('VOIR', a\n", "console.log('VOIR', a\n"],
  ])('%j', (code, attendu) => {
    expect(withoutProbes(code)).toBe(attendu);
  });
});

describe('la correction essayée tout de suite', () => {
  it('compare les valeurs, pas les durées ni les lignes', () => {
    const sortie = (ms: number, ligne: number, valeur: string) => ` FAIL  a.test.ts > x ${ms}ms\nAssertionError: expected ${valeur} to be 90\n- 90\n+ ${valeur}\n ❯ a.test.ts:${ligne}:3`;
    expect(redResults(['x'], sortie(3, 10, '0'))).toBe(redResults(['x'], sortie(9, 14, '0')));
    expect(redResults(['x'], sortie(3, 10, '0'))).not.toBe(redResults(['x'], sortie(3, 10, '45')));
  });
  it('dit quand rien n’a changé', () => {
    expect(quickResultNudge('a.test.ts', ['x'], 'obtenu 0', true)).toContain('Aucun résultat n’a changé');
    expect(quickResultNudge('a.test.ts', ['x'], 'obtenu 45', false)).not.toContain('Aucun résultat n’a changé');
  });
  it('les valeurs demandées sont montrées par essai, puis enlevées du code', () => {
    const sortie = "stdout | src/a.test.ts > groupe > « un plafond »\nVOIR surPlateau true\n  VOIR angle 90\nautre chose\n\nstdout | src/a.test.ts > « un mur »\nVOIR surPlateau false";
    expect(seenValues(sortie)).toEqual(['[« un plafond »]', 'VOIR surPlateau true', 'VOIR angle 90', '[« un mur »]', 'VOIR surPlateau false']);
    expect(quickResultNudge('a.test.ts', ['x'], '', true, seenValues(sortie))).toContain('VOIR surPlateau true');
    const code = "const a = 1;\n  console.log('VOIR', 'a', a);\nconsole.log('bonjour');\n    console.log(\n      'VOIR', b,\n    );\nreturn a;\n";
    expect(withoutProbes(code)).toBe("const a = 1;\nconsole.log('bonjour');\nreturn a;\n");
    expect(withoutProbes(code.replace(/\n/g, '\r\n'))).toBe("const a = 1;\r\nconsole.log('bonjour');\r\nreturn a;\r\n");
    expect(diffCode("@@ -1 +1,2 @@\n+const a = 2;\n+  console.log('VOIR', a);")).toBe(diffCode('@@ -1 +1 @@\n+const a = 2;'));
  });
});
