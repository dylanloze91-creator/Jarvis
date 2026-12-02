#!/usr/bin/env node
/**
 * Fabrique `surveillance-veille.mjs` : le fichier autonome que la veille des impressions charge
 * pour « la surveillance qui agit » (cahier `docs/specs/surveillance-qui-agit.md`, § 2.1).
 *
 * La veille tourne depuis une copie, hors du dépôt. Elle ne peut donc pas importer le cœur.
 * Ce script rassemble en un seul fichier le code de `packages/core/src/impression/veilleAgit.ts`
 * et tout ce qu'il utilise (les règles de `surveillance.ts`, le client Moonraker, la prise).
 * Une seule source pour les règles : rien n'est recopié à la main.
 *
 *   npm run build:veille --workspace @jarvis/desktop
 *   node build-veille.mjs [--sortie chemin\surveillance-veille.mjs]
 */
import { build } from 'esbuild';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
export const ENTREE = resolve(ICI, '..', '..', '..', 'packages', 'core', 'src', 'impression', 'veilleAgit.ts');
export const SORTIE = join(ICI, 'surveillance-veille.mjs');

/** `plugins` ne sert qu'aux essais (prouver que le paquet suit bien le code du cœur). */
export async function construireVeille({ sortie = SORTIE, plugins = [] } = {}) {
  await build({
    entryPoints: [ENTREE],
    outfile: sortie,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    charset: 'utf8',
    legalComments: 'none',
    logLevel: 'silent',
    banner: {
      js: '// Fabriqué par build-veille.mjs à partir de packages/core/src/impression/ : ne pas modifier à la main.',
    },
    plugins,
  });
  return sortie;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const i = process.argv.indexOf('--sortie');
  const sortie = i >= 0 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : SORTIE;
  construireVeille({ sortie }).then(
    (fichier) => console.log(`Paquet de la surveillance fabriqué : ${fichier}`),
    (erreur) => {
      console.error(`Fabrication du paquet ratée : ${erreur?.message ?? erreur}`);
      process.exit(1);
    },
  );
}
