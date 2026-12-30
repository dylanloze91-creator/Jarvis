import { describe, expect, it } from 'vitest';
import { nothingRecalled, pastMoment, recallAsked, recallNote } from './souvenir.js';

/** Carte 04l. Phrases inventées. Mercredi 16 décembre 2026, 15 h. */
const NOW = new Date(2026, 11, 16, 15, 0);
const at = (month: number, date: number, hour = 0) => new Date(2026, month - 1, date, hour).getTime();

describe('la phrase demande de se souvenir', () => {
  it.each([
    ['tu te souviens du truc de la remise', ['remis']],
    ['qu’est-ce que j’avais décidé pour la terrasse ?', ['terra']],
    ['on avait dit quoi pour le carrelage', ['carre']],
    ['de quoi on a parlé hier ?', []],
    ['rappelle-moi ce qu’on avait décidé pour le portail', ['porta']],
    ['tu te rappelles la semaine dernière, le devis du toit ?', ['devis', 'toit']],
  ])('« %s »', (said, subjects) => expect(recallAsked(said, NOW)?.subjects).toEqual(subjects));
  it.each(['rappelle-moi demain de sortir le chien', 'mets du jazz', 'souviens-toi que je préfère le thé', 'on a mangé des crêpes hier', 'tu te souviens ?', 'j’ai dit à Paul de venir', 'c’est quoi la capitale du Pérou'])('pas : « %s »', (said) => expect(recallAsked(said, NOW)).toBeNull());
});

describe('le moment dit', () => {
  it.each([
    ['hier', at(12, 15), at(12, 16)],
    ['hier soir', at(12, 15, 18), at(12, 16, 4)],
    ['ce matin', at(12, 16, 4), at(12, 16, 13)],
    ['avant-hier', at(12, 14), at(12, 15)],
    ['la semaine dernière', at(12, 7), at(12, 14)],
    ['lundi matin', at(12, 14, 4), at(12, 14, 13)],
    ['mercredi', at(12, 9), at(12, 10)],
    ['le mois dernier', at(11, 1), at(12, 1)],
    ['il y a trois jours', at(12, 13), at(12, 14)],
  ])('« %s »', (said, from, to) => expect(pastMoment(`de quoi on a parlé ${said}`, NOW)).toMatchObject({ from, to }));
  it('aucun moment, ou un moment à venir', () => {
    expect(pastMoment('le devis du toit', NOW)).toBeNull();
    expect(pastMoment('lundi prochain', NOW)).toBeNull();
  });
});

it('rien retrouvé est dit ; les passages sont datés et ne sont pas des ordres', () => {
  expect(nothingRecalled(recallAsked('de quoi on a parlé hier ?', NOW)!)).toContain('(hier)');
  const note = recallNote([{ title: 'Discussion du mardi 15 décembre 2026', text: 'user: le toit fuit' }]);
  expect(note).toContain('[Discussion du mardi 15 décembre 2026]');
  expect(note).toContain('n’invente jamais');
});
