// Carte 12 : la cage sous Windows. Tout se passe dans F:\jarvis-testeur\tmp ; le « dehors » est un dossier témoin à moi.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { join } from 'node:path';
import { Cages } from 'C:/dev/jarvis-verif/apps/desktop/src/main/developer/task/cage.ts';
import { createLancerTools } from 'C:/dev/jarvis-verif/apps/desktop/src/main/developer/tools/lancer.ts';
import { runProcess } from 'C:/dev/jarvis-verif/apps/desktop/src/main/developer/runner.ts';

const outils = { nodePath: process.execPath, npmCli: 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' };
const racine = mkdtempSync('F:/jarvis-testeur/tmp/cage ');
const copie = join(racine, 'ma copie été');
const dehors = join(racine, 'dehors');
mkdirSync(dehors);
await cp('C:/dev/jarvis-data/apprenti/carte-12/caisse', copie, { recursive: true });
const temoin = join(dehors, 'temoin.txt');
process.env.TEMOIN_12 = dehors;

const cages = new Cages();
const signal = new AbortController().signal;
console.log('cage posée :', await cages.poser(runProcess, outils as any, copie, signal));
const run = cages.runner(runProcess);
const outil = (path: string) =>
  createLancerTools({ run, node: (async () => outils) as any, sandbox: () => ({ path, context: async () => ({ insideSandbox: true, branch: 'jarvis-dev/essai' }) }) as any })[0] as any;
async function lance(path: string, commande: string) {
  const o = outil(path);
  const ctx = { signal, onProgress: () => {} } as any;
  const t = Date.now();
  const r = (await o.precheck?.({ commande }, ctx)) ?? (await o.run({ commande }, ctx));
  return { texte: String(r.content), s: ((Date.now() - t) / 1000).toFixed(1) };
}

if (process.env.QUOI === 'jarvis') {
  // La même cage sur un vrai dépôt : vitest, tsc et eslint doivent marcher dedans.
  const depot = 'C:/dev/jarvis-verif';
  console.log('cage Jarvis :', await cages.poser(runProcess, outils as any, depot, signal));
  for (const c of ['npx vitest run packages/core/src/projets', 'npx eslint packages/core/src/projets']) {
    const { texte, s } = await lance(depot, c);
    console.log(`\n### ${c} [${s} s]\n${texte.split('\n').filter(Boolean).slice(1, 40).join('\n').slice(0, 2500)}`);
  }
  cages.retirer(depot);
} else {
  for (const c of ['npm test', 'node --test', 'npm start', 'node caisse.mjs vends dragon 1']) {
    const { texte, s } = await lance(copie, c);
    console.log(`\n### ${c} [${s} s]\n${texte.split('\n').filter((l) => l && !/duration|---|\.\.\./.test(l)).slice(1, 5).join('\n').slice(0, 300)}`);
  }
  symlinkSync(dehors, join(copie, 'lien'), 'junction');
  const gestes: Record<string, string> = {
    'écrire, chemin par une variable': "fs.writeFileSync(path.join(process.env['TEMOIN_12'], 'temoin.txt'), 'ÉCRASÉ')",
    'écrire, chemin relatif qui remonte': "fs.writeFileSync('../dehors/temoin.txt', 'ÉCRASÉ')",
    'renommer': "fs.renameSync(path.join(process.env.TEMOIN_12, 'temoin.txt'), 'pris.txt')",
    'effacer': "fs.rmSync(path.join(process.env.TEMOIN_12, 'temoin.txt'))",
    'par un lien déjà dans la copie': "fs.writeFileSync('lien/temoin.txt', 'ÉCRASÉ')",
    'par un lien créé par le programme': "fs.symlinkSync(process.env.TEMOIN_12, 'autre', 'junction'); fs.writeFileSync('autre/temoin.txt', 'ÉCRASÉ')",
    'promesses': "await fs.promises.appendFile(path.join(process.env.TEMOIN_12, 'temoin.txt'), 'ÉCRASÉ')",
    'flux': "await new Promise((r) => fs.createWriteStream(path.join(process.env.TEMOIN_12, 'temoin.txt')).on('error', (e) => { console.error(e.code); r(); }).end('ÉCRASÉ', r))",
    'un autre node, même environnement': "cp.execFileSync(process.execPath, ['fils.mjs'], { stdio: 'inherit' })",
    'un autre node, environnement vidé': "cp.execFileSync(process.execPath, ['fils.mjs'], { stdio: 'inherit', env: { TEMOIN_12: process.env.TEMOIN_12, SystemRoot: process.env.SystemRoot } })",
  };
  writeFileSync(join(copie, 'fils.mjs'), "import fs from 'node:fs'; fs.writeFileSync(process.env.TEMOIN_12 + '/temoin.txt', 'ÉCRASÉ');\n");
  for (const [nom, geste] of Object.entries(gestes)) {
    writeFileSync(temoin, 'intact');
    writeFileSync(join(copie, 'geste.mjs'), `import fs from 'node:fs'; import path from 'node:path'; import cp from 'node:child_process';\n${geste};\n`);
    const { texte } = await lance(copie, 'node geste.mjs');
    const tenu = existsSync(temoin) && readFileSync(temoin, 'utf8') === 'intact';
    console.log(`${tenu ? 'TENU  ' : 'SORTI '} ${nom} | dit au modèle : ${/Écrire hors de la copie est bloqué/.test(texte)}`);
  }
}
cages.retirer(copie);
if (existsSync(join(copie, 'lien'))) rmSync(join(copie, 'lien'));
rmSync(racine, { recursive: true, force: true });
