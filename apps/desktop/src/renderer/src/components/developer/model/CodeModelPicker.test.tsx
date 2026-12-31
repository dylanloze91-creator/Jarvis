import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CODE_MODEL_PLACE, parseSettings, withCodeModelChoice } from '@jarvis/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CodeModelPicker } from './CodeModelPicker';

const developer = { ...parseSettings({}).developer, enabled: true };
const info = (name: string) => ({ name, sizeBytes: 1, parameterSize: '35B', family: 'qwen4exp', quantizationLevel: 'Q4', supportsTools: true });
const draw = (chosen: string, names: string[], message: string | null = null): string =>
  renderToStaticMarkup(
    <CodeModelPicker
      developer={withCodeModelChoice(developer, chosen)}
      model={{ ollamaModels: names.map(info), ollamaModelsAt: 1, ollamaListMessage: message }}
      onSave={vi.fn()}
      onRefresh={vi.fn()}
    />,
  );

describe('la ligne « Modèle qui code » (tâche 03e)', () => {
  it('montre la liste, le choix, et qui écrira', () => {
    const html = draw('qwen4:35b-a3b', ['qwen3.5:4b', 'qwen4:35b-a3b', 'nomic-embed-text']);
    expect(html).toContain('Modèle qui code');
    expect(html).toMatch(/<option value="qwen4:35b-a3b" selected="">/u);
    expect(html).toContain('<option value="qwen3.5:4b">');
    expect(html).not.toContain('nomic-embed-text');
    expect(html).toContain('« qwen4:35b-a3b » qui écrira');
  });

  it('un modèle parti d’Ollama se voit ; sans Ollama, la raison est dite', () => {
    expect(draw('parti:7b', ['qwen3.5:4b'])).toContain('n’est plus dans Ollama');
    expect(draw('', [], 'Ollama ne répond pas.')).toContain('Ollama ne répond pas.');
  });

  it('la phrase qui dit où choisir porte le nom écrit à l’écran, et plus rien n’envoie ailleurs', () => {
    expect(CODE_MODEL_PLACE).toContain('Modèle qui code');
    const src = join(__dirname, '../../../../..');
    // Panneaux de l'ancien `DeveloperPanel`, qui n'est plus affiché.
    const hidden = /DeveloperPanel|DeveloperGuide|AskPanel|TaskPanel|MissionPanel|CodeModelPanel/u;
    const files = [src, join(src, '../../../packages/core/src')].flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: 'utf8' })
        .filter((name) => /\.tsx?$/u.test(name) && !/\.test\./u.test(name) && !hidden.test(name))
        .map((name) => join(root, name)),
    );
    expect(files.length).toBeGreaterThan(500);
    const lost = files.filter((file) => /onglet (?:« )?Modèle de code|Réglages → (?:Développeur → )?Modèle de code/u.test(readFileSync(file, 'utf8')));
    expect(lost).toEqual([]);
    // Plus de 500 fichiers lus : 0,6 s seul, plus de 5 s quand toute la suite occupe le disque.
  }, 30_000);
});
