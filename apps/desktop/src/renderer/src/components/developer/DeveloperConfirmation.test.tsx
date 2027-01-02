import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DevConfirmation } from '../../../../shared/developerIpc';
import { DeveloperConfirmationCard } from './DeveloperConfirmationCard';
import { DeveloperConfirmationDock } from './DeveloperConfirmationDock';

/** Carte 12b — l'explication calculée, au-dessus des vraies lignes, sur les deux cartes. */
const card: DevConfirmation = {
  requestId: 'r',
  toolName: 'dev_edit_file',
  details: 'Modifier package.json.',
  safety: { command: '', level: 'always-confirm', label: 'Toujours à confirmer', reasons: [], runsWithoutAsking: false },
  explication: { attention: ['Un programme arrive.'], phrases: ['La commande change.'], replie: false },
  diff: [{ path: 'package.json', oldPath: null, status: 'modified', binary: false, additions: 3, deletions: 0, hunks: [{ header: '@@ -1,0 +1,1 @@', lines: [{ kind: 'add', text: 'la vraie ligne', oldLine: null, newLine: 1 }] }] }],
};
const nothing = () => undefined;

describe.each([['le panneau', DeveloperConfirmationCard], ['la discussion', DeveloperConfirmationDock]] as const)('carte dans %s', (_, Card) => {
  it('attention d’abord, puis le reste, puis les lignes ; ce qui n’est pas montré est compté', () => {
    const html = renderToStaticMarkup(<Card confirmation={card} onRespond={nothing} />);
    const places = ['Un programme arrive.', 'La commande change.', 'la vraie ligne', '2 autres lignes changent'].map((text) => html.indexOf(text));
    expect(places.every((place) => place > 0)).toBe(true);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(html).toContain('Refuser');
  });
  it('un fichier trop long à lire est replié ; sans explication, la carte d’avant', () => {
    expect(renderToStaticMarkup(<Card confirmation={{ ...card, explication: { ...card.explication!, replie: true } }} onRespond={nothing} />)).not.toContain('la vraie ligne');
    expect(renderToStaticMarkup(<Card confirmation={{ ...card, explication: undefined }} onRespond={nothing} />)).not.toContain('data-explication');
  });
});
