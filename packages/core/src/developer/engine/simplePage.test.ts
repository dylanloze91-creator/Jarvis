import { describe, expect, it } from 'vitest';
import { fallbackFactory, steerFactory, templatePlan } from './fallbacks.js';
import { asksForSimplePage, simplePageProblem } from './simplePage.js';
import { renderTemplate, type FactoryOutput } from './templates.js';

const FRAIS =
  'Je veux un petit programme pour partager les frais d’un week-end. Une page à ouvrir dans mon navigateur, sans internet et sans rien installer.';

describe('page simple à ouvrir d’un double-clic', () => {
  it.each([
    FRAIS,
    'Fais-moi une page hors ligne pour calculer mes chutes de vinyle',
    'une petite page que j’ouvre d’un double-clic pour noter mes heures',
    'Crée une page web dans un seul fichier pour convertir des unités',
  ])('« %s » part de la page simple, quoi que choisisse l’ARCHITECTE', (request) => {
    expect(asksForSimplePage(request)).toBe(true);
    for (const template of ['vite-react', 'node-cli'] as const) {
      const chosen: FactoryOutput = { template, name: 'Essai', description: '' };
      expect(steerFactory(request, chosen)).toEqual({ ...chosen, template: 'page-simple' });
    }
    expect(fallbackFactory(request).template).toBe('page-simple');
  });

  it.each([
    'Crée un site pour mes recettes',
    'Une page web React à ouvrir dans le navigateur',
    'Un outil hors ligne qui renomme des photos',
    'Ajoute une page de réglages au site',
  ])('« %s » garde le choix d’avant', (request) => {
    expect(asksForSimplePage(request)).toBe(false);
  });

  it('un jeu ou un .exe garde son gabarit', () => {
    const react: FactoryOutput = { template: 'vite-react', name: 'Essai', description: '' };
    expect(steerFactory('Un jeu Pong, une page à ouvrir sans internet', react).template).toBe('web-game');
    expect(steerFactory('Une appli Windows .exe, avec une page à ouvrir', react).template).toBe(
      'dotnet-winforms',
    );
  });

  it('le gabarit s’ouvre du disque, et le plan de secours vise ses fichiers', () => {
    const files = renderTemplate('page-simple', { packageName: 'frais', title: 'Frais', description: '' });
    const paths = new Set(files.map((f) => f.path));
    const html = files.find((f) => f.path === 'index.html')!.content;
    expect(simplePageProblem(html, (p) => paths.has(p))).toBeNull();
    for (const file of templatePlan('page-simple', FRAIS)!.files) expect(paths).toContain(file.path);
  });

  it('dit pourquoi une page s’ouvrirait blanche', () => {
    const tout = () => true;
    expect(simplePageProblem('<script type="module" src="a.js"></script>', tout)).toMatch(/blanche/);
    expect(simplePageProblem('<script src="/src/a.js"></script>', tout)).toMatch(/relatif/);
    expect(simplePageProblem('<script src="https://cdn.test/a.js"></script>', tout)).toMatch(/Internet/);
    expect(simplePageProblem('<script src="a.js"></script>', () => false)).toMatch(/n’existe pas/);
    expect(simplePageProblem('<!-- <script type="module"> --><p>ok</p><a href="https://x.test">x</a>', tout)).toBeNull();
  });
});
