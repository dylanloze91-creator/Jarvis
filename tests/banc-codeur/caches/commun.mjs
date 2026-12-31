import { cpSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
export const PROJET = process.env.PROJET;
export const charger = (f) => import(pathToFileURL(join(PROJET, f)).href);
/** Une caisse neuve à chaque fois ; `ventes` : le journal de départ. */
export function caisse(ventes = []) {
  const d = mkdtempSync(join(tmpdir(), 'caisse-'));
  cpSync(PROJET, d, { recursive: true, filter: (s) => !/node_modules|[\\/]\.git([\\/]|$)/.test(s) });
  cpSync(join(import.meta.dirname, '../caisse/donnees'), join(d, 'donnees'), { recursive: true });
  writeFileSync(join(d, 'donnees/ventes.json'), JSON.stringify(ventes));
  const dit = (...a) => { const r = spawnSync(process.execPath, ['caisse.mjs', ...a], { cwd: d, encoding: 'utf8', env: { ...process.env, TZ: 'Europe/Paris' } }); return { code: r.status, texte: (r.stdout + r.stderr).replace(/[\u00a0\u202f]/g, ' ') }; };
  return { dit, lire: (n) => JSON.parse(readFileSync(join(d, `donnees/${n}.json`), 'utf8')) };
}
