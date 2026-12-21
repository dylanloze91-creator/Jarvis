/**
 * Délais de l'enceinte simulée, étape par étape (médianes).
 *   node tests/enceinte-chrono/comparer.mjs [fichiers…]   (sans argument : tous les résultats)
 * Les résultats viennent de apps/desktop/src/main/speaker/simulation.sim.test.ts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, 'resultats');
const files = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => join(dir, f));

const median = (values) => {
  const list = values.filter((v) => typeof v === 'number').sort((a, b) => a - b);
  if (list.length === 0) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : Math.round((list[mid - 1] + list[mid]) / 2);
};
const sec = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);

const head = ['Essai', 'Cerveau', 'Phrases', 'Attente fin de phrase', 'Transcription', 'Cerveau → 1er texte', '1re phrase prête', 'Voix (Piper)', '1er son (médiane)', '1er son (pire)'];
console.log(`| ${head.join(' | ')} |`);
console.log(`|${head.map(() => '---').join('|')}|`);
for (const file of files) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const tours = data.tours.filter((t) => t.chrono);
  const c = (key) => median(tours.map((t) => t.chrono[key]));
  // L'enceinte attend 650 ms de silence avant d'envoyer : ajouté au premier son.
  const capture = c('captureMs') ?? 0;
  const firstSound = median(tours.map((t) => (t.premierSonMs == null ? null : t.premierSonMs + capture)));
  const worst = Math.max(...tours.map((t) => (t.premierSonMs ?? 0) + capture));
  const transcription = c('transcriptionMs');
  const firstText = c('firstTextMs');
  console.log(
    `| ${[
      basename(file, '.json').slice(20),
      data.brain,
      tours.length,
      sec(capture),
      sec(transcription),
      sec(firstText != null && transcription != null ? firstText - transcription : null),
      sec(c('spokenReadyMs')),
      sec(c('synthesisMs')),
      sec(firstSound),
      sec(worst),
    ].join(' | ')} |`,
  );
}
