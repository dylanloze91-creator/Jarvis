import { describe, expect, it } from 'vitest';
import { expressTeam } from '../agent/orchestra.js';
import type { OrchestraTeam } from '../agent/orchestraTeams.js';
import { allAttachments, attachmentReadAs, attachmentRequest, attachmentSaved, contactAsked, contactLine, pickContacts, startsLikeProgram, type GoogleContact } from './contacts.js';

/** Outils manquants, lot 3b (25 décembre 2026) : noms, numéros et adresses inventés. */
const available = new Set<OrchestraTeam>(['conversation', 'pc', 'fichiers', 'web', 'musique', 'quotidien', 'images', 'google', 'memoire']);
const team = (text: string, contacts = true) => expressTeam({ text, history: [], available, contacts });

describe('contacts : ce que dit la phrase', () => {
  it.each([
    ['C’est quoi le numéro de Paul ?', 'paul'],
    ['donne-moi le numéro de Marie Durand', 'marie durand'],
    ['trouve le numéro de téléphone de maman', 'maman'],
    ["t'as l'adresse mail de Julie ?", 'julie'],
    ["Donne moi l'adresse d'Anna", 'anna'],
    ['cherche Paul dans mes contacts', 'paul'],
    ['cé quoi le numéro de pol', 'pol'],
    ["c'est quoi le tel de Paul stp", 'paul'],
    ['retrouve le contact de Nadia', 'nadia'],
  ])('« %s » → %s, équipe Google', (text, name) => {
    expect(contactAsked(text)).toBe(name);
    expect(team(text)).toBe('google');
    // Autorisation pas donnée : le chemin d'avant.
    if (!/mail/.test(text)) expect(team(text, false)).not.toBe('google');
  });

  it.each([
    'c’est quoi le numéro de la mairie ?',
    'donne-moi le numéro de série du PC',
    'l’adresse de la tour Eiffel',
    'c’est quoi l’adresse IP',
    'retiens que le numéro de Paul est 0612345678',
    'le numéro de version de Jarvis',
    'c’est quoi le numéro des pompiers',
    'appelle Paul',
    'lis le mail de Paul',
    'rappelle-moi d’appeler Paul',
  ])('« %s » : pas un contact', (text) => expect(contactAsked(text)).toBeNull());

  it('retrouve par nom, surnom ou à l’oreille ; deux Paul : les deux', () => {
    const person = (name: string, extra: Partial<GoogleContact> = {}): GoogleContact => ({ name, nicknames: [], phones: [], emails: [], addresses: [], company: '', ...extra });
    const all = [person('Paul Martin', { phones: ['06 00 00 00 01 (mobile)'] }), person('Paul Durand'), person('Claire Petit', { nicknames: ['Maman'] }), person('Matthieu Roche'), person('', { company: 'Garage Lenoir' })];
    const names = (said: string) => pickContacts(all, said).map((contact) => contact.name || contact.company);
    expect(names('paul')).toEqual(['Paul Martin', 'Paul Durand']);
    expect(names('paul durand')).toEqual(['Paul Durand']);
    expect(names('maman')).toEqual(['Claire Petit']);
    expect(names('mathieu')).toEqual(['Matthieu Roche']);
    expect(names('garage')).toEqual(['Garage Lenoir']);
    expect(names('zoé')).toEqual([]);
    expect(contactLine(all[0]!)).toBe('Paul Martin : téléphone 06 00 00 00 01 (mobile)');
    expect(contactLine(all[1]!)).toMatch(/ni numéro, ni mail/);
  });
});

describe('pièces jointes : ce que dit la phrase', () => {
  it.each([
    ['enregistre la pièce jointe du mail de Paul', 'enregistrer'],
    ['télécharge les pièces jointes du dernier mail', 'enregistrer'],
    ['mets la pièce jointe dans Documents', 'enregistrer'],
    ['enregistre la piesse jointe', 'enregistrer'],
    ['récupère la PJ du mail de la banque', 'enregistrer'],
    ['lis la pièce jointe du mail de Paul', 'lire'],
    ['ouvre la pièce jointe', 'lire'],
    ["qu'est-ce qu'il y a dans la pièce jointe ?", 'lire'],
  ])('« %s » → %s, équipe Google', (text, want) => {
    expect(attachmentRequest(text)).toBe(want);
    expect(team(text)).toBe('google');
  });

  it.each(['envoie un mail avec une pièce jointe', 'mets le devis en pièce jointe', 'ajoute une pièce jointe au mail', 'enregistre la pièce 3D', 'imprime la pièce'])('« %s » : non', (text) =>
    expect(attachmentRequest(text)).toBeNull(),
  );

  it('types permis : des documents, jamais un programme, une page web, une archive ni des macros', () => {
    for (const name of ['devis.pdf', 'photo.JPG', 'tableau.xlsx', 'liste.csv', 'boite.stl']) expect(attachmentSaved(name), name).toBe(true);
    for (const name of ['setup.exe', 'facture.pdf.exe', 'macro.docm', 'page.html', 'logo.svg', 'lot.zip', 'a.js', 'a.lnk', 'sans-type']) expect(attachmentSaved(name), name).toBe(false);
    expect([attachmentReadAs('a.pdf'), attachmentReadAs('a.csv'), attachmentReadAs('a.docx')]).toEqual(['pdf', 'texte', null]);
    expect([startsLikeProgram(Buffer.from('MZ\u0090')), startsLikeProgram(Buffer.from('#!/bin/sh')), startsLikeProgram(Buffer.from('%PDF-1.4'))]).toEqual([true, true, false]);
    expect([allAttachments('télécharge les pièces jointes du mail'), allAttachments('enregistre la pièce jointe')]).toEqual([true, false]);
  });
});
