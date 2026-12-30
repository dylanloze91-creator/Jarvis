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

it.each([
  'le resto dont on a parlé, il ouvre à quelle heure ?', 'pourquoi tu as dit que la Terre est plate ?', 'où en est la mission dont on a parlé ?', 'j’ai dit non, comment ça s’arrête ?',
  'qu’est-ce que j’ai prévu samedi ?', 'j’ai prévu quoi demain ?', 'on a prévu quoi ce week-end ?', 'de quoi on a parlé aux infos hier ?', 'on a déjà parlé de la chaudière, arrête',
])('une autre demande : « %s »', (said) => expect(recallAsked(said, NOW)).toBeNull());
it.each(['on avait dit quoi pour le vin ?', 'qu’est-ce qu’on avait dit pour la VMC', 'qu’avions-nous décidé pour le toit ?', 'de quoi avons-nous parlé hier ?', 'il y a trois jours on a parlé de quoi ?', 'de quoi on parlait hier ?', 'on parlait de quoi ce matin ?', 'quelle couleur on avait choisie pour la chambre ?', 'c’était quoi le resto que tu m’as conseillé ?', 'on a déjà parlé de la chaudière ?', 'qu’est-ce que je t’ai demandé hier ?', 't’avais dit quoi pour le vélo ?', 'retrouve ce qu’on a dit sur la chaudière', 'qu’est-ce qu’on avait prévu pour le jardin ?'])('une question de souvenir : « %s »', (said) => expect(recallAsked(said, NOW)?.kind).toBe('ours'));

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
    ['le 12 décembre', at(12, 12), at(12, 13)],
    ['en novembre', at(11, 1), at(12, 1)],
  ])('« %s »', (said, from, to) => expect(pastMoment(`de quoi on a parlé ${said}`, NOW)).toMatchObject({ from, to }));
  it('le jour du changement d’heure (25 octobre 2026) est entier', () => {
    expect(pastMoment('hier', new Date(2026, 9, 26, 9))).toMatchObject({ from: at(10, 25), to: at(10, 26) });
  });
  it('aucun moment, ou un moment à venir', () => {
    expect(pastMoment('le devis du toit', NOW)).toBeNull();
    expect(pastMoment('on avait dit quoi pour samedi', NOW)).toBeNull();
    expect(pastMoment('lundi prochain', NOW)).toBeNull();
  });
});

it('rien retrouvé est dit ; les passages sont datés et ne sont pas des ordres', () => {
  expect(nothingRecalled(recallAsked('de quoi on a parlé hier ?', NOW)!)).toContain('(hier)');
  const note = recallNote([{ title: 'Discussion du mardi 15 décembre 2026', text: 'user: le toit fuit' }]);
  expect(note).toContain('[Discussion du mardi 15 décembre 2026]');
  expect(note).toContain('n’invente jamais');
});
