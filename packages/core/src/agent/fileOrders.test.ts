/** Dossiers et papiers lus par des règles (outils manquants, lot 5b). Phrases inventées. */
import { describe, expect, it } from 'vitest';
import type { ToolCallOutcome } from '../types.js';
import { directOrder, directOrderReply } from './directOrders.js';
import { looksForOwnPaper, placeOnly } from './fileOrders.js';
import { asksToRemember, expressTeam } from './orchestra.js';
import { ORCHESTRA_TEAMS } from './orchestraTeams.js';

const available = new Set(ORCHESTRA_TEAMS);
const team = (text: string) => expressTeam({ text, history: [], available, speakerVoice: true, contacts: true });

describe('« Crée un dossier Vacances sur le bureau »', () => {
  it.each<[string, string, string]>([
    ['Crée un dossier Vacances sur le bureau', 'Vacances', 'desktop'],
    ['crée moi un dossier photos 2026', 'Photos 2026', 'documents'],
    ['fé un dossié vacance sur le bureau', 'Vacance', 'desktop'],
    ['Jarvis, tu peux me créer un nouveau dossier Devis dans mes documents s’il te plaît ?', 'Devis', 'documents'],
    ['Crée un dossier appelé Compta dans Téléchargements', 'Compta', 'downloads'],
  ])('« %s »', (text, name, location) => {
    expect(directOrder(text)).toMatchObject({ team: 'fichiers', tool: 'create_folder', arguments: { name, location } });
  });
  it.each([
    'Crée un dossier pour les factures',
    'Crée un dossier de photos',
    'Crée un dossier Vacances dans le dossier Photos',
    'Crée un dossier Vacances et mets-y mes photos',
    'Crée un dossier Vacances dans mon Drive',
    'Crée un dossier',
    'Comment créer un dossier Vacances ?',
    'Ouvre le dossier Vacances',
    'Crée une playlist Vacances',
  ])('laissé au modèle : « %s »', (text) => {
    expect(directOrder(text)?.tool).not.toBe('create_folder');
  });
  it('ce que Jarvis dit : sans chemin, et la vérité si le dossier existait', () => {
    const order = directOrder('Crée un dossier Vacances sur le bureau')!;
    const outcome = (status: ToolCallOutcome['status'], content: string): ToolCallOutcome => ({ callId: 'c', name: order.tool, status, content, arguments: {}, decision: 'auto', durationMs: 1 });
    expect(directOrderReply(order, outcome('ok', 'Dossier créé : C:\\Bureau\\Vacances'))).toBe('Le dossier « Vacances » est créé sur le bureau.');
    expect(directOrderReply({ ...order, note: 'Le premier reste.' }, outcome('ok', 'Dossier créé : C:\\Bureau\\Vacances'))).toBe('Le dossier « Vacances » est créé sur le bureau. Le premier reste.');
    expect(directOrderReply({ ...order, note: 'Le premier reste.' }, outcome('error', 'Le dossier existe déjà : C:\\Bureau\\Vacances'))).toBe('Le dossier « Vacances » existe déjà sur le bureau : je n’ai rien changé.');
  });
  it('un emplacement, et rien d’autre', () => {
    expect(placeOnly('dans Documents')).toBe('documents');
    expect(placeOnly('sur le bureau')).toBe('desktop');
    expect(placeOnly('mets-le dans mes documents')).toBe('documents');
    expect(placeOnly('dans téléchargements')).toBe('downloads');
    expect(placeOnly('dans le dossier Photos')).toBeNull();
    expect(placeOnly('sur le bureau de Camille')).toBeNull();
  });
});

describe('ses papiers sont sur le PC', () => {
  it.each([
    'Cherche le devis du toit',
    'Cherche le contrat Martin',
    'Retrouve le devis du garage',
    'trouve mwa le fichié du budjet',
    'Retrouve-moi la facture du plombier',
    'où est mon contrat de travail ?',
    'tu peux me trouver ma dernière fiche de paie',
    'cherche l’attestation d’assurance',
    'Où sont mes quittances ?',
  ])('« %s »', (text) => {
    expect(looksForOwnPaper(text)).toBe(true);
    expect(team(text)).toBe('fichiers');
  });
  it.each<[string, string | null]>([
    ['Cherche un devis pour refaire le toit', 'web'],
    ['Cherche un modèle de contrat', 'web'],
    ['Cherche le prix du contrat Free', 'web'],
    ['Cherche la facture EDF dans mes mails', 'google'],
    ['Trouve le document sur Internet', 'web'],
    ['Cherche la garantie légale en France', 'web'],
    ['Cherche la météo à Lille', 'web'],
    ['C’est quoi un devis ?', null],
  ])('pas ses papiers : « %s »', (text, wanted) => {
    expect(looksForOwnPaper(text)).toBe(false);
    if (wanted) expect(team(text)).toBe(wanted);
  });
});

describe('« retiens que… » va à la mémoire', () => {
  it.each(['Retiens que mon dentiste est le docteur Morel', 'Souviens-toi que Camille est allergique aux noix', 'tu peux retenir que je pars mardi', 'n’oublie pas que le code a changé'])('« %s »', (text) => {
    expect(asksToRemember(text)).toBe(true);
    expect(team(text)).toBe('memoire');
  });
  it.each(['Note que Camille passe jeudi', 'Rappelle-moi de payer le garage', 'n’oublie pas de sortir le chien', 'Tu te souviens de Camille ?'])('pas une demande de retenir : « %s »', (text) => {
    expect(asksToRemember(text)).toBe(false);
  });
});
