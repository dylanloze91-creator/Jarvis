import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ImportLine } from '@jarvis/core';
import { ImportLines, keepChoices } from './SouvenirImport';

/** Carte 09i : la liste à cocher. Lignes inventées. */
const line = (id: string, more: Partial<ImportLine>): ImportLine => ({ id, theme: 'Lieux', text: `ligne ${id}`, kind: 'fait', status: 'nouveau', ticked: true, ...more });

describe('les lignes d’un fichier de souvenirs', () => {
  const html = renderToStaticMarkup(
    <ImportLines
      ticked={new Set(['1'])}
      onToggle={() => undefined}
      lines={[
        line('1', {}),
        line('2', { status: 'contraire', old: 'Lieu de vie : à Morlaix', ticked: false }),
        line('3', { status: 'refuse', reason: 'ressemble à un code', ticked: false }),
        line('4', { theme: 'Comment lui parler', kind: 'style' }),
      ]}
    />,
  );

  it('rangées par thème, cochées ou non', () => {
    expect(html.match(/<legend/g)).toHaveLength(2);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html.match(/disabled=""/g)).toHaveLength(1);
  });

  it('un contraire montre les deux et laisse le choix ; un refus dit pourquoi', () => {
    expect(html).toContain('« Lieu de vie : à Morlaix »');
    expect(html).toContain('sinon l’ancienne reste');
    expect(html).toContain('Refusée : ressemble à un code');
    expect(html).toContain('Ton et forme seulement');
  });
});

it('« Oui, c’est moi » garde ses choix, sauf sur une ligne devenue contraire', () => {
  const before = [line('1', {}), line('2', {}), line('3', { status: 'contraire', ticked: false }), line('4', {})];
  const after = [line('1', {}), line('2', {}), line('3', { status: 'contraire', ticked: false }), line('4', { status: 'contraire', ticked: false })];
  expect([...keepChoices(before, after, new Set(['1', '3', '4']))]).toEqual(['1', '3']);
});
