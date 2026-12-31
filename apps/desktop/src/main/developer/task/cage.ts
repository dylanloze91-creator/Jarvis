import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { devPlatform } from '../platform/index.js';
import type { NodeTools } from './suites.js';
import type { Runner, RunSpec } from '../runner.js';

/**
 * Carte 12 — la cage de la boucle libre. Windows n'enferme pas un programme lancé, mais Node sait se l'interdire
 * lui-même (`--permission`) : il n'écrit, ne renomme et n'efface que dans la copie isolée et dans un dossier
 * temporaire à elle. Donnée par `NODE_OPTIONS`, elle passe à tous les programmes node qu'il lance (npm, vitest,
 * tsc, eslint). Ce n'est pas une liste de mots : quelle que soit la façon d'écrire le chemin, Node refuse.
 *
 * Ce qu'elle n'enferme pas : un programme qui n'est pas node (.NET, Python). Il demande un accord (`sansCage`).
 */

/** Écrite à la suite des autres sorties quand la cage a refusé une écriture. */
export const HORS_CAGE = 'Écrire hors de la copie est bloqué. Travaille dans le projet, ou dans le dossier temporaire (os.tmpdir()).';

/** Node 25 et plus coupe aussi le réseau, même vers le PC : vitest ne démarrerait plus. Un Node d'avant ne connaît pas cette option. */
const DRAPEAUX = ['--permission --allow-net', '--permission', '--experimental-permission'] as const;

/** Une valeur de `NODE_OPTIONS` : entre guillemets, les barres de Windows doublées. */
const cite = (option: string): string => `"${option.replace(/[\\"]/gu, '\\$&')}"`;

function optionsDe(drapeau: string, ecrit: readonly string[]): string {
  return [drapeau, '--disable-warning=SecurityWarning', '--disable-warning=ExperimentalWarning', '--allow-fs-read=*', ...ecrit.flatMap((dossier) => [cite(`--allow-fs-write=${dossier}`), cite(`--allow-fs-write=${dossier}${sep}*`)]), '--allow-child-process', '--allow-worker', '--allow-addons'].join(' ');
}

/** Elle écrit là où c'est permis, un serveur d'essai peut s'ouvrir sur le PC, et se fait refuser dehors : sinon, il n'y a pas de cage. */
const ESSAI = `const fs = require('node:fs'), { join } = require('node:path');
const [dedans, temporaire, dehors] = process.argv.slice(2);
for (const dossier of [dedans, temporaire]) { const f = join(dossier, '.jarvis-cage'); fs.writeFileSync(f, ''); fs.unlinkSync(f); }
let refus = 0;
for (const geste of [() => fs.writeFileSync(join(dehors, 'x'), ''), () => fs.renameSync(join(dehors, 'temoin'), join(dedans, '.jarvis-cage')), () => fs.unlinkSync(join(dehors, 'temoin'))]) { try { geste(); } catch (e) { if (e.code === 'ERR_ACCESS_DENIED') refus += 1; } }
const fermee = refus === 3 && fs.existsSync(join(dehors, 'temoin'));
const serveur = require('node:net').createServer().on('error', () => console.log('RESEAU COUPE')).listen(0, 'localhost', () => { serveur.close(); console.log(fermee ? 'CAGE FERMEE' : 'CAGE OUVERTE'); });
`;

interface Cage {
  env: NodeJS.ProcessEnv;
  temporaire: string;
}

/** Les copies en cage. Une seule porte (`runner`) : toute commande lancée dans une copie en cage y est enfermée. */
export class Cages {
  private readonly posees = new Map<string, Cage>();

  /** Pose la cage et l'essaie pour de vrai. `false` : ce Node ne sait pas s'enfermer. */
  async poser(run: Runner, node: NodeTools, copie: string, signal?: AbortSignal): Promise<boolean> {
    const dedans = realpathSync.native(copie);
    const dossier = (nom: string): string => realpathSync.native(mkdtempSync(join(tmpdir(), `jarvis-${nom}-`)));
    const temporaire = dossier('cage');
    const dehors = dossier('dehors');
    try {
      writeFileSync(join(temporaire, 'essai.cjs'), ESSAI);
      writeFileSync(join(dehors, 'temoin'), '');
      for (const drapeau of DRAPEAUX) {
        const options = optionsDe(drapeau, [...new Set([dedans, resolve(copie), temporaire])]);
        const env: NodeJS.ProcessEnv = {
          NODE_OPTIONS: options,
          // npm remplace NODE_OPTIONS s'il a ce réglage : le nôtre passe avant celui d'un fichier .npmrc.
          npm_config_node_options: options,
          npm_config_cache: join(temporaire, 'npm'),
          npm_config_logs_max: '0',
          npm_config_update_notifier: 'false',
          TEMP: temporaire,
          TMP: temporaire,
          TMPDIR: temporaire,
        };
        const essai = await run({ program: node.nodePath, args: [join(temporaire, 'essai.cjs'), dedans, temporaire, dehors], cwd: temporaire, display: 'node essai.cjs', env: habiller(process.env, env), timeoutMs: 30_000, signal });
        if (essai.code === 0 && essai.stdout.includes('CAGE FERMEE')) {
          this.posees.set(cle(copie), { env, temporaire });
          return true;
        }
      }
      rmSync(temporaire, { recursive: true, force: true, maxRetries: 3 });
      return false;
    } finally {
      rmSync(dehors, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  retirer(copie: string): void {
    const cage = this.posees.get(cle(copie));
    this.posees.delete(cle(copie));
    try {
      if (cage) rmSync(cage.temporaire, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Un fichier encore tenu : le dossier temporaire sera vidé par Windows.
    }
  }

  runner(run: Runner): Runner {
    return (spec: RunSpec) => {
      const ici = cle(spec.cwd);
      const cage = this.posees.size && spec.program !== 'git' ? [...this.posees].find(([copie]) => ici === copie || ici.startsWith(copie + sep))?.[1] : undefined;
      return run(cage ? { ...spec, env: habiller(spec.env ?? process.env, cage.env) } : spec);
    };
  }
}

const cle = (chemin: string): string => devPlatform().pathKey(resolve(chemin));

/** Sous Windows, « Temp » et « TEMP » sont la même variable : l'ancienne s'en va, quelle que soit sa casse. */
function habiller(env: NodeJS.ProcessEnv, cage: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const pris = new Set(Object.keys(cage).map((nom) => nom.toUpperCase()));
  return { ...Object.fromEntries(Object.entries(env).filter(([nom]) => !pris.has(nom.toUpperCase()))), ...cage };
}
