#!/usr/bin/env node
/**
 * Holo desk : pose les fichiers de MediaPipe (suivi des mains) dans `voice-assets/holo/`.
 *
 * - les deux fichiers WebAssembly sont copiés du paquet npm `@mediapipe/tasks-vision` ;
 * - le modèle « Hand Landmarker » (8 Mo) n'est téléchargé que sur demande : `--telecharger` ;
 * - chaque fichier est vérifié par son empreinte SHA-256 (liste `HOLO_FICHIERS` du cœur).
 *
 * La fenêtre du Holo desk ne lit ensuite que ces copies.
 * Appelé par `setup:voice`. Un échec n'arrête pas la construction de Jarvis (le Holo desk dira
 * que ses fichiers manquent) ; `--strict` le rend bloquant.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { HOLO_FICHIERS, MEDIAPIPE_VERSION } from '@jarvis/core';

const desktopRoot = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const dossier = join(desktopRoot, 'voice-assets', 'holo');
const require = createRequire(join(desktopRoot, 'package.json'));
const strict = process.argv.includes('--strict');

function empreinte(fichier) {
  return createHash('sha256').update(readFileSync(fichier)).digest('hex');
}

function bon(fichier, attendu) {
  return existsSync(fichier) && empreinte(fichier) === attendu.sha256;
}

function dossierDuPaquet() {
  let dir = dirname(require.resolve('@mediapipe/tasks-vision'));
  while (dir !== dirname(dir)) {
    const manifeste = join(dir, 'package.json');
    if (existsSync(manifeste)) {
      const lu = JSON.parse(readFileSync(manifeste, 'utf8'));
      if (lu.name === '@mediapipe/tasks-vision') {
        if (lu.version !== MEDIAPIPE_VERSION) throw new Error(`@mediapipe/tasks-vision ${lu.version} installé, ${MEDIAPIPE_VERSION} attendu`);
        return dir;
      }
    }
    dir = dirname(dir);
  }
  throw new Error('@mediapipe/tasks-vision introuvable');
}

async function telecharger(url, destination) {
  console.log(`[holo] téléchargement de ${url}`);
  const partiel = `${destination}.part`;
  const reponse = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Jarvis-setup-holo' } });
  if (!reponse.ok || !reponse.body) throw new Error(`HTTP ${reponse.status} pour ${url}`);
  await pipeline(Readable.fromWeb(reponse.body), createWriteStream(partiel));
  renameSync(partiel, destination);
}

async function preparer() {
  mkdirSync(dossier, { recursive: true });
  for (const fichier of HOLO_FICHIERS) {
    const destination = join(dossier, fichier.nom);
    if (bon(destination, fichier)) continue;
    if (fichier.source === 'paquet') copyFileSync(join(dossierDuPaquet(), 'wasm', fichier.nom), destination);
    else if (process.argv.includes('--telecharger')) await telecharger(fichier.source, destination);
    else throw new Error(`${fichier.nom} manque : copie-le dans voice-assets/holo, ou lance « node scripts/setup-holo.mjs --telecharger »`);
    if (!bon(destination, fichier)) {
      const recu = empreinte(destination);
      rmSync(destination, { force: true });
      throw new Error(`${fichier.nom} : empreinte ${recu}, attendue ${fichier.sha256}. Fichier refusé.`);
    }
  }
  console.log(`[holo] voice-assets/holo prêt : MediaPipe Tasks Vision ${MEDIAPIPE_VERSION} (Apache 2.0), suivi des mains.`);
}

try {
  await preparer();
} catch (error) {
  console.warn(`[holo] fichiers du Holo desk non préparés : ${error instanceof Error ? error.message : String(error)}`);
  if (strict) process.exit(1);
}
