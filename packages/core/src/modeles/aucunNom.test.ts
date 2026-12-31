import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Carte 14 : un nom de modèle ne s'écrit que dans `packages/core/src/modeles/`, dans les réglages et dans les essais.
 * Ailleurs, le code demande « la tête », « le code » ou « la discussion ». Un commentaire peut raconter une mesure.
 */
const racine = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const DOSSIERS = ['packages/core/src', 'apps/desktop/src'];
const PERMIS: readonly RegExp[] = [
  /^packages\/core\/src\/modeles\//,
  // Les réglages : le champ déjà enregistré garde son nom, et le guide d'installation montre une étiquette d'Ollama.
  /^packages\/core\/src\/settings\.ts$/,
  /^packages\/core\/src\/settingsMap\//,
  /^apps\/desktop\/src\/renderer\/src\/components\/(?:OllamaSettings|SettingsPanel)\.tsx$/,
  /^apps\/desktop\/src\/renderer\/src\/components\/developer\/model\//,
  /^apps\/desktop\/src\/renderer\/src\/setupGuide\//,
  // Les essais et l'aperçu.
  /\.(?:test|sim\.test|testkit|banc)\.[cm]?tsx?$/,
  /\/preview\//,
];
const NOM = /qwen|llama-?\d|gemma|mistral(?::|-?\d)|\bphi-?\d|deepseek|codestral|ornith/i;

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((un) => {
    const chemin = join(dossier, un.name);
    if (un.isDirectory()) return un.name === 'node_modules' ? [] : fichiers(chemin);
    return /\.[cm]?tsx?$/.test(un.name) ? [chemin] : [];
  });
}

/** Le code sans ses commentaires, ligne pour ligne. */
export function sansCommentaires(source: string): string[] {
  let dedans = false;
  return source.split(/\r?\n/).map((ligne) => {
    let reste = ligne;
    if (dedans) {
      const fin = reste.indexOf('*/');
      if (fin < 0) return '';
      reste = reste.slice(fin + 2);
      dedans = false;
    }
    reste = reste.replace(/\/\*.*?\*\//g, '');
    const debut = /(?:^|[\s{(,;])\/\*/.exec(reste);
    if (debut) {
      dedans = true;
      reste = reste.slice(0, debut.index);
    }
    return reste.replace(/(^|\s)\/\/.*$/, '');
  });
}

describe('un seul endroit connaît les noms des modèles', () => {
  it('aucun nom de modèle ailleurs que dans modeles/, les réglages et les essais', () => {
    const trouves = DOSSIERS.flatMap((dossier) => fichiers(join(racine, dossier))).flatMap((fichier) => {
      const nom = relative(racine, fichier).split(sep).join('/');
      if (PERMIS.some((permis) => permis.test(nom))) return [];
      return sansCommentaires(readFileSync(fichier, 'utf8')).flatMap((ligne, i) => (NOM.test(ligne) ? [`${nom}:${i + 1} ${ligne.trim().slice(0, 120)}`] : []));
    });
    expect(trouves).toEqual([]);
  });

  it('voit un nom dans le code, pas dans un commentaire', () => {
    const code = ["const a = 'qwen9:1b'; // qwen9", '/* qwen9', 'qwen9 */ const b = 1;', "const u = 'http://x/qwen9';"].join('\n');
    expect(sansCommentaires(code).map((ligne) => NOM.test(ligne))).toEqual([true, false, false, true]);
  });

  it('pareil avec les fins de ligne de Windows', () => {
    const code = ['const a = 1; // qwen9', '/* qwen9', 'qwen9 */ // qwen9', "const b = 'qwen9'; // fin"].join('\r\n');
    expect(sansCommentaires(code).map((ligne) => NOM.test(ligne))).toEqual([false, false, false, true]);
  });
});
