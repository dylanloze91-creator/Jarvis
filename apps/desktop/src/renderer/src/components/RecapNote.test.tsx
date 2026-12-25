import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RecapLines } from './RecapNote';

/** Le résumé du début d'une longue discussion (outils manquants, lot 5a), à lire ou à effacer. */
const recap = { upTo: 'm', decisions: ['Portail en bleu nuit'], sujets: [], aFaire: ['Acheter le sable'], faits: [], updatedAt: 1 };

describe('le résumé, dans la discussion', () => {
  it('se lit rubrique par rubrique et s’efface', () => {
    const html = renderToStaticMarkup(<RecapLines recap={recap} onClear={() => undefined} />);
    expect(html).toContain('Décidé');
    expect(html).toContain('Portail en bleu nuit');
    expect(html).toContain('À faire');
    expect(html).not.toContain('En cours');
    expect(html).toContain('Effacer le résumé');
    expect(html).toContain('Tes messages sont tous gardés');
  });

  it('effacé ou vide : rien à l’écran', () => {
    expect(renderToStaticMarkup(<RecapLines recap={{ ...recap, decisions: [], aFaire: [] }} onClear={() => undefined} />)).toBe('');
  });
});
