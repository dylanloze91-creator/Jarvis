/**
 * Un jeu tourne-t-il ? (carte 09h) Jarvis l'écrit dans `%LOCALAPPDATA%\Jarvis-VX\jeu.json` pendant une partie.
 *
 *   node scripts/jeu-en-cours.mjs                  « jeu » (code 3) ou « rien » (code 0)
 *   node scripts/jeu-en-cours.mjs -- node banc.mjs lance la commande si aucun jeu ne tourne, et l'arrête si un jeu s'ouvre (code 3)
 *
 * « rien » veut dire que Jarvis ne signale aucun jeu : fermé, il ne peut rien signaler.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CODE_JEU = 3;

function vivant(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export function jeuEnCours(dossier = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Jarvis-VX') : null, maintenant = Date.now()) {
  if (!dossier) return false;
  try {
    const billet = JSON.parse(readFileSync(join(dossier, 'jeu.json'), 'utf8'));
    return billet?.version === 1 && Number.isInteger(billet.pid) && billet.pid > 0 && Date.parse(billet.jusqua) > maintenant && vivant(billet.pid);
  } catch {
    return false;
  }
}

/** Le serveur habituel d'Ollama, puis les deux de Jarvis. */
const SERVEURS = [11434, 11435, 11436].map((port) => `http://127.0.0.1:${port}`);

/** Les modèles chargés en ce moment. Un serveur fermé n'en a aucun. */
async function charges(serveurs) {
  const lus = await Promise.all(
    serveurs.map(async (serveur) => {
      try {
        const reponse = await (await fetch(`${serveur}/api/ps`, { signal: AbortSignal.timeout(3_000) })).json();
        return (reponse.models ?? []).map(({ name }) => ({ serveur, name }));
      } catch {
        return [];
      }
    }),
  );
  return lus.flat();
}

/** Arrêter l'essai ne suffit pas : Ollama garderait ses modèles sur la carte. Ceux d'avant l'essai ne sont pas touchés. */
async function rendreLaCarte(serveurs, avant) {
  for (const { serveur, name } of await charges(serveurs)) {
    if (avant.some((un) => un.serveur === serveur && un.name === name)) continue;
    await fetch(`${serveur}/api/generate`, { method: 'POST', body: JSON.stringify({ model: name, keep_alive: 0 }), signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
  }
}

/** Sous Windows, `npm` et `npx` sont des fichiers de commandes : Node ne les lance pas, leur programme si. */
function programme(commande, args) {
  const cli = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', `${commande}-cli.js`);
  return process.platform === 'win32' && /^np[mx]$/.test(commande) && existsSync(cli) ? [process.execPath, [cli, ...args]] : [commande, args];
}

/** Lance la commande et la surveille. Rend son code, ou `CODE_JEU` si un jeu l'a empêchée ou arrêtée. */
export async function lancerSansJeu(commande, args, { dossier, serveurs = SERVEURS, toutesLesMs = 5_000, options = { stdio: 'inherit' } } = {}) {
  if (jeuEnCours(dossier)) return CODE_JEU;
  const avant = await charges(serveurs);
  const code = await new Promise((resolve) => {
    const essai = spawn(...programme(commande, args), { windowsHide: true, ...options });
    let arrete = false;
    const veille = setInterval(() => {
      if (arrete || !essai.pid || !jeuEnCours(dossier)) return;
      arrete = true;
      // Tout ce que l'essai a lancé, et rien d'autre.
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(essai.pid), '/T', '/F'], { windowsHide: true });
      else essai.kill('SIGKILL');
    }, toutesLesMs);
    const fini = (code) => {
      clearInterval(veille);
      resolve(arrete ? CODE_JEU : code);
    };
    essai.on('error', (error) => {
      console.error(`Impossible de lancer la commande : ${error.message}`);
      fini(1);
    });
    essai.on('exit', (code) => fini(code ?? 1));
  });
  if (code === CODE_JEU) await rendreLaCarte(serveurs, avant);
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [separateur, commande, ...args] = process.argv.slice(2);
  if (separateur === '--' && commande) {
    const code = await lancerSansJeu(commande, args);
    if (code === CODE_JEU) console.error('Un jeu tourne : essai pas lancé, ou arrêté.');
    process.exitCode = code;
  } else {
    const jeu = jeuEnCours();
    console.log(jeu ? 'jeu' : 'rien');
    process.exitCode = jeu ? CODE_JEU : 0;
  }
}
