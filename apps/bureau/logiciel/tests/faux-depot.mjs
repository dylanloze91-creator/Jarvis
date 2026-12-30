/** Pour les essais : un dépôt avec son origine, un dossier de données, et un faux Claude Code dans les réglages. */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function preparer({ node = process.execPath, reglages = {} } = {}) {
  const racine = await mkdtemp(join(tmpdir(), 'bureau-'));
  const donnees = join(racine, 'donnees');
  const depot = join(racine, 'Projet');
  const git = (...a) => execFileSync('git', ['-c', 'user.name=Essai', '-c', 'user.email=essai@example.com', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  await mkdir(donnees);
  git('init', '-q', '--bare', '-b', 'commune', join(racine, 'origine.git'));
  git('clone', '-q', join(racine, 'origine.git'), depot);
  await mkdir(join(depot, 'equipe'));
  await writeFile(join(depot, 'equipe', 'REGLES.md'), '# Règles\n\nChacun reste dans sa copie. Personne ne contrôle son propre travail.\n');
  await writeFile(join(depot, 'equipe', 'ROLE-SENIOR.md'), '# Ton poste : senior\n\nTu construis.\n');
  await writeFile(join(depot, 'equipe', 'RAPPORT.md'), '# Rapport\n\n## Senior\n\n- **À demander à Camille** : rien.\n');
  git('-C', depot, 'add', '.');
  git('-C', depot, 'commit', '-qm', 'depart');
  git('-C', depot, 'push', '-q', 'origin', 'HEAD:commune');
  await writeFile(join(donnees, 'reglages.json'), JSON.stringify({
    depot: { branche: 'commune', dossier: 'equipe' }, copies: { depot, racine, prefixe: 'copie-' },
    claudeCode: [node, fileURLToPath(new URL('./faux-claude.mjs', import.meta.url))], ...reglages,
  }));
  return {
    racine, donnees, depot, git,
    appels: async () => (await readFile(join(racine, 'appels.jsonl'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map((l) => JSON.parse(l)),
  };
}
