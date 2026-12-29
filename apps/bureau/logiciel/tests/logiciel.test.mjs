import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('la page n’accepte que son propre code, et ne parle qu’à GitHub', () => {
  const page = lire('index.html').replace(/\r\n/g, '\n');
  const carte = /<script type="importmap">([\s\S]*?)<\/script>/.exec(page)[1];
  assert.ok(page.includes(`'sha256-${createHash('sha256').update(carte).digest('base64')}'`));
  assert.doesNotMatch(page, /unsafe-/);
});

test('le logiciel ne démarre pas avec Windows et ne reste pas après sa fermeture', () => {
  const code = lire('electron/principal.mjs');
  assert.doesNotMatch(code, /setLoginItemSettings|new Tray|child_process/);
  assert.match(code, /window-all-closed', \(\) => app\.quit\(\)/);
});

test('aucun nom de modèle n’est écrit dans le code : seulement dans les réglages', () => {
  for (const f of ['src/etat/lecture.js', 'src/etat/github.js', 'src/interface.js', 'src/equipe.js', 'src/main.js', 'electron/principal.mjs'])
    assert.doesNotMatch(lire(f), /qwen/i, f);
});
