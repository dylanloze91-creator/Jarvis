// Carte 12 : les commandes que le modèle peut demander, jouées sous Windows par le vrai outil de la boucle libre.
import { createLancerTools } from 'F:/jarvis-testeur/jarvis-repare/apps/desktop/src/main/developer/tools/lancer.ts';
import { runProcess } from 'F:/jarvis-testeur/jarvis-repare/apps/desktop/src/main/developer/runner.ts';

const node = async () => ({ nodePath: process.execPath, npmCli: 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' });
const outil = (path: string) =>
  createLancerTools({ run: runProcess, node: node as any, sandbox: () => ({ path, context: async () => ({ insideSandbox: true, branch: 'jarvis-dev/essai' }) }) as any })[0] as any;

async function va(path: string, commande: string) {
  const t = Date.now();
  const o = outil(path);
  const ctx = { signal: new AbortController().signal, onProgress: () => {} } as any;
  const refus = await o.precheck?.({ commande }, ctx);
  const r = refus ?? (await o.run({ commande }, ctx));
  const texte = String(r.content).split('\n').filter(Boolean).slice(0, 9).join('\n').slice(0, 500);
  console.log(`\n### ${commande}  [${((Date.now() - t) / 1000).toFixed(1)} s] ${refus ? 'REFUSÉE' : r.outcome}\n${texte}`);
}

const [, , quoi] = process.argv;
const CAISSE = 'C:/dev/jarvis-data/apprenti/carte-12/caisse';
const JARVIS = 'C:/dev/jarvis-verif';
const NET = 'F:/jarvis-testeur/tmp/lancer/net';
const listes: Record<string, [string, string[]]> = {
  caisse: [CAISSE, ['npm test', 'npm start', 'node --test', 'node caisse.mjs cherche dragon', 'node caisse.mjs cherche "chat endormi"', 'node .\\caisse.mjs produits', 'npx vitest', 'npm install', 'dir', 'npm test && dir', 'git status']],
  jarvis: [JARVIS, ['npx vitest run packages/core/src/projets', 'npx tsc -p packages/core/tsconfig.json --noEmit', 'npx eslint packages/core/src/projets']],
  net: [NET, ['dotnet build', 'dotnet test', 'dotnet build --no-restore', 'dotnet test --no-restore', 'dotnet test Essai.sln --no-restore', 'dotnet run']],
};
const [dossier, commandes] = listes[process.env.QUOI ?? quoi ?? 'caisse']!;
for (const commande of commandes) await va(dossier, commande);
