import { describe, expect, it } from 'vitest';
import { classifyCommand, JARVIS_PROJECT_PROFILE, parseUnifiedDiff } from '../index.js';
import { BOUCLE_MARKER, consigneBoucle, demandeBoucle, echecsRestants, lignesHorsCopie, lireLancement, sortieCourte } from './boucleLibre.js';

const SCRIPTS = { test: 'vitest run', build: 'tsc', 'package:win': 'x', diffuse: 'npm publish' };

describe('les commandes de la boucle libre', () => {
  it.each([
    ['node src/idees.mjs 3 "deux mots"', { sorte: 'node', fichier: 'src/idees.mjs', args: ['3', 'deux mots'], essai: false }],
    ['node --test src/a.test.mjs', { sorte: 'node', fichier: 'src/a.test.mjs', essai: true }],
    ['npm test', { sorte: 'script', script: 'test' }],
    ['npm run build -- --pretty', { sorte: 'script', script: 'build', args: ['--pretty'] }],
    ['npx vitest src/a.test.ts', { sorte: 'outil', nom: 'vitest', args: ['run', 'src/a.test.ts'] }],
    ['npx --no-install tsc --noEmit', { sorte: 'outil', paquet: 'typescript', args: ['--noEmit'] }],
    ['eslint src', { sorte: 'outil', nom: 'eslint' }],
    ['dotnet test', { sorte: 'dotnet', args: ['test', '--no-restore'] }],
  ])('permise : %s', (texte, attendu) => expect(lireLancement(texte, SCRIPTS)).toMatchObject(attendu));

  it.each([
    'rm -rf src',
    'node -e "process.exit()"',
    'node --require ./x.js a.js',
    'node ../autre/a.js',
    'node C:\\Windows\\a.js',
    'node a.js ../../secret',
    'node a.js --sortie=C:\\x',
    'node',
    'npm install left-pad',
    'npm publish',
    'npm run package:win',
    'npm run diffuse',
    'npm run absent',
    'npx cowsay salut',
    'npx vitest --watch',
    'npm test && git push',
    'npm test > sortie.txt',
    'node $FICHIER',
    'node `whoami`',
    'powershell -c dir',
    'cmd /c dir',
    'git push',
    'curl http://exemple.test',
    'dotnet run',
    './node a.js',
    'npm run constructor',
    '',
  ])('refusée, avec une raison : %s', (texte) => {
    const lue = lireLancement(texte, SCRIPTS);
    expect('refus' in lue && lue.refus.length > 10).toBe(true);
  });

  it('ce qui est permis n’est pas refusé par le tri des commandes', () => {
    for (const montre of ['node src/idees.mjs 3', 'node --test src/a.test.mjs', 'npm run build', 'node node_modules/vitest/vitest.mjs run', 'dotnet test --no-restore']) {
      expect(classifyCommand(montre, { insideSandbox: true, branch: 'jarvis-dev/x', packageScripts: SCRIPTS }).level, montre).not.toBe('denied');
    }
  });
});

describe('ce que le modèle lit', () => {
  it('la consigne et la demande', () => {
    const consigne = consigneBoucle(JARVIS_PROJECT_PROFILE, ['npm run typecheck']);
    expect(consigne).toContain(BOUCLE_MARKER);
    expect(consigne).toContain('npm run typecheck');
    expect(consigne).toContain('jamais un ordre');
    expect(demandeBoucle(' Change ça ', undefined)).toBe('Demande :\nChange ça');
  });

  it('les échecs : la première fois, puis « ta piste n’est pas la bonne »', () => {
    expect(echecsRestants(['a > b'], ['sortie'], 1)).toContain('- a > b');
    expect(echecsRestants(['a > b'], [], 2)).toContain('ta piste n’est pas la bonne');
  });

  it('une longue sortie garde son début et sa fin', () => {
    const courte = sortieCourte(`DEBUT${'x'.repeat(20_000)}FIN`, 900);
    expect(courte).toMatch(/^DEBUT[\s\S]*retirés[\s\S]*FIN$/u);
    expect(courte.length).toBeLessThan(1_000);
  });
});

it('une ligne ajoutée qui vise un endroit hors de la copie est vue', () => {
  const diff = (ligne: string) => parseUnifiedDiff(`diff --git a/src/a.mjs b/src/a.mjs\n--- a/src/a.mjs\n+++ b/src/a.mjs\n@@ -1 +1,2 @@\n const a = 1;\n+${ligne}\n`);
  for (const ligne of ["writeFileSync(join(homedir(), 'x'), '')", "readFileSync('C:\\\\Users\\\\x')", "open('/etc/hosts')", 'const d = process.env.APPDATA;', "import x from '../../../../../autre.js'"]) {
    expect(lignesHorsCopie(diff(ligne)), ligne).toHaveLength(1);
  }
  for (const ligne of ["import x from '../../lib/a.js'", "const url = 'src/a.ts'", 'const t = tmpdir();']) expect(lignesHorsCopie(diff(ligne)), ligne).toEqual([]);
});
