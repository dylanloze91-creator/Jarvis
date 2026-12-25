import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LightRow, MaisonSettingsSection } from './MaisonSettingsSection';

const row = (light: Parameters<typeof LightRow>[0]['light']): string =>
  renderToStaticMarkup(<LightRow light={light} busy={false} onBlink={() => undefined} onRename={() => undefined} onForget={() => undefined} />);

describe('Réglages → Maison', () => {
  it('à l’ouverture : la recherche, et ce que Jarvis sait faire', () => {
    const html = renderToStaticMarkup(<MaisonSettingsSection />);
    expect(html).toContain('Recherche…');
    expect(html).toContain('allume la lumière');
    expect(html).toContain('ne sont pas reliés à Jarvis');
  });

  it('une lampe : son nom, son état, de quoi la reconnaître', () => {
    const html = row({ id: 'Lampe Essai 0A1B', name: 'Étagère', state: 'allumée, en bleu, à 40 %' });
    expect(html).toContain('Étagère');
    expect(html).toContain('allumée, en bleu, à 40 %');
    expect(html).toContain('Faire clignoter');
    // Sans nom donné : celui de la lampe, et rien à faire clignoter si elle ne répond pas.
    const silent = row({ id: 'Lampe Essai 2C3D', state: null });
    expect(silent).toContain('Lampe Essai 2C3D');
    expect(silent).toContain('ne répond pas');
    expect(silent).toMatch(/<button[^>]*disabled=""[^>]*>Faire clignoter/u);
  });
});
