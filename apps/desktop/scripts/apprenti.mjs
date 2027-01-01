/**
 * Donner une mission de code à l'apprenti (un modèle local), sans fenêtre.
 *
 *   node apps/desktop/scripts/apprenti.mjs --projet C:/dev/mon-projet --modele <nom Ollama> "la demande"
 *   node apps/desktop/scripts/apprenti.mjs --suite <mission>                      essai suivant : la sortie des tests seule
 *   node apps/desktop/scripts/apprenti.mjs --suite <mission> --tests sortie.txt   avec la sortie de tes propres tests
 *   node apps/desktop/scripts/apprenti.mjs --suite <mission> --cle "une question" avec une clé, jamais du code
 *   node apps/desktop/scripts/apprenti.mjs --abandon <mission> --raison "…"
 *   node apps/desktop/scripts/apprenti.mjs --etat <mission>
 *
 * Aussi : --niveau 1..4, --genre modify|fix, --depart <commit>, --auteur claude|dylan, --duree <minutes>
 * (45), --traces <dossier>, --ollama <adresse locale>, --boucle libre|etapes (étapes) : la façon de travailler,
 * choisie au départ de la mission et gardée pour ses essais suivants.
 *
 * Le projet n'est que lu : l'apprenti travaille dans un clone, sous C:\dev\jarvis-data\apprenti.
 * Un code sensible (réseau, suppression, lancement de programme) n'est jamais exécuté : personne n'est là
 * pour le relire. Une mission dure longtemps : lance la commande en arrière-plan.
 * Sortie : 0 réussie, 1 pas réussie ou à vérifier, 2 la mission n'a pas pu se faire (rien n'est compté).
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bureau = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const outil = (paquet, chemin) => join(dirname(require.resolve(`${paquet}/package.json`)), chemin);

// `@jarvis/core` se lit construit : une version périmée essaierait l'ancien code.
const coeur = spawnSync(process.execPath, [outil('typescript', 'bin/tsc'), '-p', 'tsconfig.json'], {
  cwd: join(bureau, '../../packages/core'),
  encoding: 'utf8',
  windowsHide: true,
});
if (coeur.status !== 0) {
  console.error(`Le cœur de Jarvis ne se construit pas :\n${coeur.stdout ?? ''}${coeur.stderr ?? ''}`);
  process.exit(2);
}
const fini = spawnSync(process.execPath, [outil('vite-node', 'vite-node.mjs'), '--root', bureau, join(bureau, 'src/main/developer/apprenti/commande.ts')], {
  stdio: 'inherit',
  windowsHide: true,
  env: { ...process.env, JARVIS_APPRENTI_ARGS: JSON.stringify(process.argv.slice(2)) },
});
process.exit(fini.status ?? 2);
