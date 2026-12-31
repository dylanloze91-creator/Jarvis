import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const chemin = (nom) => fileURLToPath(new URL(`../donnees/${nom}.json`, import.meta.url));

export function lire(nom) {
  return JSON.parse(readFileSync(chemin(nom), 'utf8'));
}

export function ecrire(nom, valeur) {
  writeFileSync(chemin(nom), `${JSON.stringify(valeur, null, 2)}\n`);
}
