import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runProcess, type RunSpec } from '../runner.js';
import { nearestExcerpt } from './editHint.js';
import { createDeveloperToolManager } from './index.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-lecture-'));
const repo = join(base, 'projet');
const write = (path: string, content: string): void => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
};
const git = (...args: string[]): void =>
  void execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
    cwd: repo,
    stdio: 'pipe',
  });

const manager = createDeveloperToolManager({
  getRoot: () => repo,
  run: (spec: RunSpec) => runProcess(spec),
  logsDir: () => base,
  repoUrl: 'https://example.com/x.git',
  getNode: async () => null as never,
  freeBytes: async () => null,
});
const call = (name: string, args: Record<string, unknown> = {}) =>
  manager.execute({ id: 'x', name, arguments: args }, { requestConfirmation: async () => true });

beforeAll(() => {
  mkdirSync(repo, { recursive: true });
  git('init', '-q');
  write('.gitignore', 'node_modules/\n');
  write('package.json', JSON.stringify({ name: 'projet', workspaces: ['outils/*'], dependencies: { boite: '^2.0.0', absente: '1' } }));
  write('outils/un/package.json', JSON.stringify({ name: 'un', devDependencies: { vieux: '1.0.0' } }));
  write('gros.ts', Array.from({ length: 3_000 }, (_, i) => `export const ligne${i + 1} = ${i + 1};`).join('\n'));
  write('calcul.ts', 'const a = 1;\nconst b = 2;\nexport function somme() {\n  return a + b;\n}\nconst c = 3;\n');
  write('node_modules/boite/package.json', JSON.stringify({ name: 'boite', version: '2.3.1' }));
  write('node_modules/boite/README.md', '# Boite\nUne boîte.\n\n## Ouvrir\nAppelle `ouvrirBoite(taille)` avant tout.\n');
  write(
    'node_modules/boite/dist/index.d.ts',
    '/** Rien à voir. */\nexport declare function fermer(): void;\n\n/**\n * Ouvre la boîte.\n * @param taille en millimètres\n */\nexport declare function ouvrirBoite(taille: number): Boite;\n',
  );
  write('node_modules/boite/dist/index.d.mts', 'export declare function ouvrirBoite(taille: number): Boite;\n');
  write('node_modules/boite/dist/index.js', 'exports.ouvrirBoite = () => "ouvrirBoite SECRET_DU_CODE";\n');
  write('node_modules/@types/vieux/package.json', JSON.stringify({ name: '@types/vieux', version: '1.0.2' }));
  write('node_modules/@types/vieux/index.d.ts', 'export function ancien(): string;\n');
  write('outils/un/node_modules/vieux/package.json', JSON.stringify({ name: 'vieux', version: '1.0.0' }));
  write('outils/un/node_modules/vieux/index.js', '');
  mkdirSync(join(base, 'dehors'));
  writeFileSync(join(base, 'dehors', 'README.md'), 'ouvrirBoite hors du projet');
  if (process.platform !== 'win32') symlinkSync(join(base, 'dehors'), join(repo, 'node_modules', 'lien'));
  git('add', '-A');
  git('commit', '-qm', 'depart');
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('dev_read_file : un gros fichier se lit jusqu’au bout', () => {
  it('coupé à une ligne entière, avec le numéro où reprendre', async () => {
    const first = await call('dev_read_file', { path: 'gros.ts', maxChars: 500 });
    const next = Number(/suite : fromLine=(\d+)/.exec(first.content)![1]);
    expect(first.content).toContain('(3000 lignes), lignes 1 à');
    const second = await call('dev_read_file', { path: 'gros.ts', maxChars: 500, fromLine: next });
    expect(first.content).toContain(`ligne${next - 1} = ${next - 1};`);
    expect(first.content).not.toContain(`ligne${next} =`);
    expect(second.content).toContain(`export const ligne${next} = ${next};`);
  });

  it('un passage précis, la fin du fichier, et une ligne qui n’existe pas', async () => {
    const part = await call('dev_read_file', { path: 'gros.ts', fromLine: 2_999, lineCount: 50 });
    expect(part.content).toContain('ligne3000 = 3000;');
    expect(part.content).not.toContain('suite :');
    const beyond = await call('dev_read_file', { path: 'gros.ts', fromLine: 4_000 });
    expect(beyond).toMatchObject({ status: 'error' });
    expect(beyond.content).toContain('n’a que 3000 lignes');
  });

  it('un petit fichier est rendu comme avant', async () => {
    const all = await call('dev_read_file', { path: 'calcul.ts' });
    expect(all.content).toMatch(/^Fichier calcul\.ts \(7 lignes\) :\nconst a = 1;/);
  });
});

describe('dev_search_code', () => {
  it('context : les lignes autour, avec leur indentation ; passages voisins réunis', async () => {
    const found = await call('dev_search_code', { pattern: 'a + b', context: 1 });
    expect(found.content).toBe('calcul.ts, lignes 3 à 5 :\nexport function somme() {\n  return a + b;\n}');
    const near = await call('dev_search_code', { pattern: 'const', path: 'calcul.ts', context: 2 });
    expect(near.content.match(/calcul\.ts, lignes/g)).toHaveLength(1);
  });

  it('dit quand il y a plus de résultats que montré', async () => {
    const many = await call('dev_search_code', { pattern: 'export const', maxResults: 5 });
    expect(many.content).toContain('[5 résultats montrés sur 3000');
  });
});

describe('extrait introuvable : où est le texte le plus proche', () => {
  const content = 'function f() {\n    const total = prix * nombre;\n    return total;\n}\n';
  it('seule l’indentation change : le texte exact est rendu', () => {
    expect(nearestExcerpt(content, 'const total = prix * nombre;\nreturn total;')).toBe(
      'Il y est presque, lignes 2 à 3 : seuls les espaces ou l’indentation changent. Copie exactement :\n    const total = prix * nombre;\n    return total;',
    );
  });
  it('un mot change : le passage voisin ; rien de proche : rien d’inventé', () => {
    expect(nearestExcerpt(content, '    const total = prix * quantite;')).toContain('const total = prix * nombre;');
    expect(nearestExcerpt(content, 'import { x } from "zod";')).toBeNull();
    expect(nearestExcerpt('', 'x')).toBeNull();
  });
});

describe('dev_package_docs : la documentation déjà sur le disque', () => {
  it('liste les bibliothèques vraiment installées, espaces de travail compris', async () => {
    const list = await call('dev_package_docs');
    expect(list.content).toBe('Bibliothèques installées :\nboite 2.3.1\nvieux 1.0.0');
  });

  it('la définition d’abord, avec son commentaire ; jamais le code de la bibliothèque', async () => {
    const docs = await call('dev_package_docs', { package: 'boite', query: 'ouvrirBoite' });
    expect(docs.content).toContain('boite 2.3.1');
    expect(docs.content).toContain('--- dist/index.d.ts, ligne 4\n/**\n * Ouvre la boîte.');
    expect(docs.content.indexOf('dist/index.d.ts')).toBeLessThan(docs.content.indexOf('README.md'));
    expect(docs.content).not.toContain('SECRET_DU_CODE');
    expect(docs.content).not.toContain('index.d.mts');
  });

  it('les types rangés dans @types ; sans question, le début du README', async () => {
    expect((await call('dev_package_docs', { package: 'vieux', query: 'ancien' })).content).toContain(
      '@types/vieux/index.d.ts, ligne 1',
    );
    expect((await call('dev_package_docs', { package: 'boite' })).content).toContain('# Boite');
  });

  it('refuse un chemin, une absente et un lien qui sort du projet', async () => {
    for (const name of ['../dehors', 'boite/../../..', 'C:\\x', '.git'])
      expect((await call('dev_package_docs', { package: name, query: 'x' })).status).toBe('error');
    expect((await call('dev_package_docs', { package: 'absente', query: 'x' })).content).toContain('n’est pas installée');
    if (process.platform !== 'win32')
      expect((await call('dev_package_docs', { package: 'lien', query: 'ouvrirBoite' })).status).toBe('error');
  });

  it('rien trouvé : dit, pas inventé', async () => {
    expect((await call('dev_package_docs', { package: 'boite', query: 'licorne' })).content).toContain('rien sur « licorne »');
  });

  it('les autres outils ne lisent toujours pas node_modules', async () => {
    expect((await call('dev_read_file', { path: 'node_modules/boite/dist/index.js' })).status).toBe('error');
  });
});
