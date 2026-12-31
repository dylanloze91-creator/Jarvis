import { describe, expect, it } from 'vitest';
import { completerDepense, confronter, lireCorrection, lireJourPasse, lireMontantDit, questionDepense, type BrouillonDepense } from './controle.js';
import { bilanDepenses, direBilanDepenses, direSolde, periodeDepenses, tableauDepenses, type Depense } from './depenses.js';
import { demandeTicket, lireOrdreDepense } from './phrases.js';
import { lireDateEcrite, lirePrixEcrit, lireReponseTicket } from './ticket.js';

/** Carte 15f. Magasins, montants et tickets inventés. */
const NOW = new Date(2026, 11, 30, 18, 0).getTime();
const jour = (j: number, m = 12, a = 2026): number => new Date(a, m - 1, j).getTime();

/** Ce que le modèle rend pour un ticket de 42,90 €. */
const BASE = { lignes: ['ENCRE NOIRE 25,75', 'RUBAN 10,00', 'TOTAL HT 35,75', 'TVA 20% 7,15', 'TOTAL TTC 42,90'], fournisseur: 'Papeterie du Port', date: '12/12/2026', articles: ['25,75', '10,00'], total_ht: '35,75', tva: ['7,15'], total_ttc: '42,90', devise: 'EUR' };
type Rendu = Partial<Record<keyof typeof BASE, unknown>>;
const lu = (change: Rendu = {}) => lireReponseTicket(JSON.stringify({ ...BASE, ...change }))!;
const ticket = (a: Rendu = {}, b: Rendu | null = a): BrouillonDepense => confronter(lu(a), b && lu(b), NOW);
const demande = (b: BrouillonDepense) => questionDepense(b, null);
/** Un ticket simple, sans taxes ni détail. */
const simple = (total: string, plus: Rendu = {}): Rendu => ({ lignes: [`A PAYER ${total}`], articles: [], total_ht: '', tva: [], total_ttc: total, ...plus });

describe('vingt tickets inventés : aucun montant faux n’est rangé sans question', () => {
  // Le vrai total est dans le titre ; ce que le modèle a lu est dans les données.
  it.each<[string, BrouillonDepense, 'ranger' | 'total' | 'date' | 'fournisseur' | 'tva', RegExp]>([
    ['net, le compte tombe juste', ticket(), 'ranger', /^Je lis : Papeterie du Port, 12 décembre 2026, 42,90 €, dont 7,15 € de TVA\. Le compte tombe juste\. Je range/],
    ['deux taux de TVA', ticket({ lignes: ['HT 100,00', 'TVA 5,5% 2,75', 'TVA 20% 10,00', 'TTC 112,75'], articles: [], total_ht: '100,00', tva: ['2,75', '10,00'], total_ttc: '112,75' }), 'ranger', /112,75 €, dont 12,75 € de TVA\. Le compte tombe juste/],
    ['froissé : 42,90 ou 47,90', ticket({}, { total_ttc: '47,90', lignes: ['TOTAL TTC 47,90'] }), 'total', /Je lis 42,90 € ou 47,90 €/],
    ['lu faux deux fois pareil : 47,90 pour 42,90', ticket({ total_ttc: '47,90', lignes: ['HT 35,75', 'TVA 7,15', 'TOTAL TTC 47,90'] }), 'total', /35,75 € hors taxes et 7,15 € de TVA font 42,90 €, mais je lis 47,90 €/],
    ['articles qui ne font pas le total', ticket({ total_ht: '', tva: [], lignes: ['25,75', '10,00', 'TOTAL 42,90'] }), 'total', /les articles font 35,75 €, mais je lis 42,90 €/],
    ['articles qui font le total', ticket({ total_ht: '', tva: [], total_ttc: '35,75', lignes: ['25,75', '10,00', 'TOTAL 35,75'] }), 'ranger', /TVA inconnue\. Le compte tombe juste/],
    ['un seul montant : à regarder', ticket(simple('12,50')), 'ranger', /Rien d’autre sur le ticket ne me permet de vérifier ce total : regarde-le bien/],
    ['sombre : un chiffre manque', ticket(simple('4?,90')), 'total', /Je n’arrive pas à lire le total/],
    ['centimes illisibles', ticket(simple('42')), 'total', /Je n’arrive pas à lire/],
    ['la seconde lecture rate', ticket({}, null), 'total', /une fois sur deux seulement/],
    ['un total qui n’est sur aucune ligne', ticket(simple('55,00', { lignes: ['CAFE 2,50'] })), 'total', /je ne retrouve pas ce montant/],
    ['en dollars', ticket(simple('30,00', { devise: 'USD', lignes: ['TOTAL $30.00'] })), 'total', /pas en euros.*en euros \?/],
    ['en francs suisses, dit seulement sur une ligne', ticket(simple('30,00', { lignes: ['TOTAL CHF 30.00'] })), 'total', /pas en euros/],
    ['avoir de 20 €', ticket(simple('-20,00')), 'total', /^On dirait un avoir ou un remboursement :.*Je le laisse de côté \?/],
    ['remise oubliée : le sous-total pris pour le total', ticket({ lignes: ['A 30,00', 'B 20,00', 'SOUS TOTAL 50,00', 'REMISE -5,00', 'TOTAL 45,00'], articles: ['30,00', '20,00'], total_ht: '', tva: [], total_ttc: '50,00' }), 'total', /50 €, mais sur une ligne qui n’est pas le total/],
    ['le hors taxes pris pour le total', ticket({ lignes: ['Total HT 100,00', 'TVA 20% 20,00', 'Total TTC 120,00'], articles: ['100,00'], total_ht: '', tva: [], total_ttc: '100,00' }), 'total', /qui n’est pas le total/],
    ['l’argent donné pris pour le total', ticket(simple('20,00', { lignes: ['TOTAL 2,19', 'ESPECES 20,00', 'RENDU 17,81'] })), 'total', /qui n’est pas le total/],
    ['un article pris pour le total', ticket(simple('12,00', { lignes: ['TASSE 12,00', 'TOTAL 15,00'] })), 'total', /la ligne du total dit 15 €/],
    ['remise bien lue', ticket({ lignes: ['A 30,00', 'B 20,00', 'REMISE -5,00', 'TOTAL 45,00'], articles: ['30,00', '20,00'], total_ht: '', tva: [], total_ttc: '45,00' }), 'ranger', /regarde-le bien/],
    ['devise écrite « EUR (€) »', ticket({ devise: 'EUR (€)' }), 'ranger', /tombe juste/],
    ['date lue de deux façons', ticket({}, { date: '17/12/2026' }), 'date', /La date n’est pas sûre/],
    ['date impossible', ticket({ date: '31/11/2026' }), 'date', /La date n’est pas sûre/],
    ['date à venir', ticket({ date: '12/12/2027' }), 'date', /La date n’est pas sûre/],
    ['année mal lue', ticket({ date: '12/12/2016' }), 'date', /La date n’est pas sûre/],
    ['nom illisible', ticket({}, { fournisseur: 'Pap?t du P' }), 'fournisseur', /c’est quel fournisseur/],
    ['TVA lue de deux façons', ticket({}, { tva: ['1,15'] }), 'tva', /La TVA n’est pas sûre/],
    ['TVA trop grande pour ce total', ticket({ total_ht: '', tva: ['17,15'], articles: [], lignes: ['TVA 17,15', 'TTC 42,90'] }), 'tva', /La TVA n’est pas sûre/],
  ])('%s', (_nom, b, question, dite) => {
    const posee = demande(b);
    expect(posee.question).toBe(question);
    expect(posee.dite).toMatch(dite);
    if (question === 'total') expect(b.total).toBeNull();
  });

  it('« 2 125,00 » : deux fois 125, ou deux mille ; les deux sont sur la ligne', () => {
    expect(ticket(simple('125,00', { lignes: ['BACHE 2 125,00'] })).total).toBe(12_500);
    expect(ticket(simple('2 125,00', { lignes: ['TOTAL 2 125,00'] })).total).toBe(212_500);
  });
  it('les totaux écrits', () => {
    expect(['12,50', '12.50 €', '1 234,56', '1.234,56', 'EUR 7,00', 12.5].map(lirePrixEcrit)).toEqual([1250, 1250, 123_456, 123_456, 700, 1250]);
    expect(['12', '12,5', '1?,50', '-3,00', '', null, '3,00 + 4,00', '0,00', '12,505', '12,50,3'].map(lirePrixEcrit)).toEqual(Array(10).fill(null));
  });
  it('les dates écrites', () => {
    expect(['12/12/2026', '12.12.26', '2026-12-12', '12 décembre 2026', '12 déc. 2026 14:03', '12-12-2026'].map(lireDateEcrite)).toEqual(Array(6).fill(jour(12)));
    expect(['12/13/2026', '30/02/2026', '12/1?/2026', '12/12', '', 5].map(lireDateEcrite)).toEqual(Array(6).fill(null));
    expect(lireDateEcrite('3 juillet 2026')).toBe(jour(3, 7));
    expect(lireDateEcrite('3 juin 2026')).toBe(jour(3, 6));
  });
  it('une réponse qui n’est pas le JSON demandé', () => expect(['', 'je ne vois rien', '{"total', '[]'].map(lireReponseTicket)).toEqual([null, null, null, null]));
});

/** Essai du 31 décembre avec le vrai modèle : il recopie bien les lignes avec leur signe, mais rend le total sans. */
describe('un avoir n’est jamais proposé comme une dépense', () => {
  const avoir = simple('24,90', { lignes: ['Retour lampe -24,90', 'TOTAL -24,90 €', 'Remboursé sur CB 24,90'] });
  it.each<[string, Rendu & { titre?: string }]>([
    ['le ticket de l’essai', avoir],
    ['une seule des deux lectures voit le signe', avoir],
    ['le signe après', simple('24,90', { lignes: ['LAMPE 24,90-', 'TOTAL 24,90-'] })],
    ['le vrai signe moins', simple('24,90', { lignes: ['TOTAL − 24,90 €'] })],
    ['le vrai signe moins, dans le total', simple('−24,90')],
    ['sans ligne de total', simple('24,90', { lignes: ['Lampe -24,90'] })],
    ['remboursé, sans signe', simple('24,90', { lignes: ['LAMPE 24,90', 'TOTAL 24,90', 'REMBOURSEMENT CB 24,90'] })],
    ['retour, sans signe', simple('24,90', { lignes: ['RETOUR LAMPE 24,90', 'TOTAL 24,90'] })],
    ['une facture d’avoir, tout en positif', { titre: 'FACTURE D’AVOIR N° 12' }],
    ['le titre pris pour le magasin', { fournisseur: 'AVOIR' }],
    ['« NET » au lieu de « TOTAL »', simple('24,90', { lignes: ['Pull -24,90', 'NET -24,90', 'CB 24,90'] })],
    ['« MONTANT EUR »', simple('24,90', { lignes: ['MONTANT EUR -24,90', 'CARTE BANCAIRE 24,90'] })],
    ['un article rendu, le reste en positif', simple('24,90', { lignes: ['Pull -24,90', 'TOTAL 24,90', 'Crédit CB 24,90'] })],
    ['à rembourser', simple('24,90', { lignes: ['TOTAL À REMBOURSER 24,90'] })],
    ['à votre crédit', simple('120,00', { lignes: ['Net à votre crédit 120,00'] })],
    ['entre parenthèses', simple('24,90', { lignes: ['TOTAL (24,90)'] })],
    ['un nombre en moins', { ...simple('24,90', { lignes: ['CB 24,90'] }), total_ttc: -24.9 }],
    ['pas de total rendu, mais écrit en moins', simple('', { lignes: ['TOTAL -24,90'] })],
    ...['TICKET DE RETOUR', 'Bon de retour', 'RETOUR', 'ANNULATION', 'FACTURE - AVOIR', 'DUPLICATA AVOIR', 'Votre avoir', 'Reçu de remboursement'].map((titre): [string, Rendu & { titre?: string }] => [`titre « ${titre} »`, { titre }]),
    ['le titre recopié dans les lignes', { lignes: ['Note de crédit n° 7', ...BASE.lignes] }],
  ])('%s', (nom, rendu) => {
    const b = nom.startsWith('une seule') ? ticket(rendu, simple('24,90')) : ticket(rendu);
    expect(b).toMatchObject({ total: null, avoir: true });
    expect(demande(b)).toMatchObject({ question: 'total' });
    expect(demande(b).dite).toContain('pas une dépense');
  });
  it('un ticket ordinaire n’est pas un avoir', () => {
    const ordinaires: (Rendu & { titre?: string })[] = [
      {},
      { titre: 'FACTURE N° 1042' },
      { titre: 'Ticket de caisse', fournisseur: 'Crédit Mutuel' },
      { lignes: ['Merci de votre visite', 'Retours sous 30 jours', ...BASE.lignes] },
      { lignes: [...BASE.lignes, 'Consigne -0,30', 'Économie totale -3,00'] },
      simple('45,00', { lignes: ['A 30,00', 'B 20,00', 'REMISE -5,00', 'TOTAL 45,00'] }),
      simple('39,00', { lignes: ['BILLET ALLER RETOUR 39,00', 'Non remboursable 39,00', 'TOTAL 39,00'] }),
      simple('39,00', { lignes: ['RETOUR GARE DE LYON 39,00', 'TOTAL 39,00'] }),
      { titre: 'Billet aller-retour' },
      ...['Remboursement sous 30 jours avec ticket', 'Avoir ou échange sous 30 jours', 'Merci d’avoir choisi notre magasin', 'CREDIT', 'Crédit 3X sans frais'].map((bas) => ({ lignes: [...BASE.lignes, bas] })),
      { fournisseur: 'Le Retour du Marché' },
      simple('45,00', { lignes: ['TOTAL ------ 45,00'] }),
      simple('30,00', { lignes: ['TOTAL 30,00', 'Total paiements -30,00'] }),
      simple('24,90', { lignes: ['TOTAL 24,90', 'Réglé par avoir 24,90'] }),
      simple('30,00', { lignes: ['Retour pull -30,00', 'Veste 60,00', 'TOTAL 30,00'] }),
      simple('25,00', { lignes: ['TOTAL 25,00', 'Base de remboursement 25,00'] }),
      simple('15,10', { lignes: ['Lampe neuve 40,00', 'Retour lampe -24,90', 'TOTAL 15,10'] }),
      simple('12,00', { lignes: ['A PAYER : 12,00', 'CB-12,00'] }),
    ];
    for (const one of ordinaires) expect(ticket(one).avoir, JSON.stringify(one)).toBe(false);
  });
  it('ses réponses : « oui » et « c’est un avoir » laissent de côté ; seul un montant redit le range', () => {
    const b = ticket(avoir);
    const repond = (text: string) => completerDepense(b, 'total', text, NOW);
    for (const text of ['oui', 'Oui, c’est un avoir', 'laisse tomber', 'ok', 'laisse-le de côté', 'oui laisse-le de côté', 'oui laisse', 'oui laisse tomber', 'un avoir', 'c’est un avoir, 24,90', 'ce n’est pas une dépense', 'ne le range pas', 'remboursement']) expect(repond(text), text).toBe('laisse');
    for (const text of ['-24,90', 'le total c’est -24,90 €', '− 24,90', '24,90-']) expect(repond(text), text).toBe('encore');
    for (const text of ['24,90', 'le total c’est 24,90', 'c’est une dépense de 24,90', 'non, c’est une dépense de 24,90 euros', 'si, c’est un achat, 24,90']) expect(repond(text), text).toMatchObject({ total: 2490, avoir: false, pourquoi: null });
    for (const text of ['non', 'range-le quand même', 'oui range-le', 'garde-le', 'c’est pas un avoir', 'non ce n’est pas un avoir', 'oui, c’est quand même une dépense']) expect(repond(text), text).toMatchObject({ total: null, avoir: false });
    for (const text of ['c’est un avoir ?', 'quelle heure est-il ?', 'j’ai fait un achat à Lyon hier']) expect(repond(text), text).toBeNull();
    const si = repond('non, c’est une dépense') as BrouillonDepense;
    expect(demande(si)).toEqual({ question: 'total', dite: 'D’accord, c’est une dépense. Quel est le total ?' });
  });
});

describe('ses réponses', () => {
  const flou = ticket({}, { total_ttc: '47,90', lignes: ['47,90'] });
  const repond = (b: BrouillonDepense, question: Parameters<typeof completerDepense>[1], text: string) => completerDepense(b, question, text, NOW);
  it('« oui » ne choisit pas entre deux montants', () => {
    expect(['oui', 'non', 'je sais pas'].map((text) => repond(flou, 'total', text))).toEqual(['encore', 'encore', 'encore']);
    for (const text of ['42,90', 'c’est 42 euros 90', 'quarante-deux euros quatre-vingt-dix', 'le total c’est 42,90 €', 'Non, 42,90 euros']) expect(repond(flou, 'total', text), text).toMatchObject({ total: 4290, pourquoi: null });
  });
  it('une autre phrase n’est pas une réponse', () => {
    for (const text of ['quelle heure est-il ?', 'mets un minuteur de dix minutes', 'il fait beau']) expect(repond(ticket(), 'ranger', text), text).toBeNull();
    expect(completerDepense(flou, 'fournisseur', 'mets du jazz', NOW, () => true)).toBeNull();
  });
  it('ranger, refuser, abandonner', () => {
    for (const text of ['oui', 'Oui, range-la', 'ok vas-y', 'c’est bon', 'range']) expect(repond(ticket(), 'ranger', text), text).toBe('ranger');
    for (const text of ['non', 'c’est faux', 'non, c’est pas ça']) expect(repond(ticket(), 'ranger', text), text).toBe('quoi');
    for (const text of ['laisse tomber', 'annule', 'non laisse']) expect(repond(ticket(), 'ranger', text), text).toBe('laisse');
  });
  it('un tiret de ponctuation n’est pas un signe moins', () => {
    for (const text of ['Non - 45 euros', 'le total - 45,00']) expect(repond(ticket(), 'ranger', text), text).toMatchObject({ total: 4500 });
    expect(repond(ticket(), 'ranger', 'non, -45 euros')).toBe('encore');
  });
  it('des réponses naturelles ne perdent pas le ticket', () => {
    for (const text of ['ça marche', 'nickel', 'oui enregistre la dépense', 'oui merci']) expect(repond(ticket(), 'ranger', text), text).toBe('ranger');
    for (const text of ['merci', 'Jarvis', 'attends', 'oui peut-être']) expect(repond(ticket(), 'ranger', text), text).not.toBe('ranger');
    for (const text of ['oui sauf la date', 'c’est pas le bon montant']) expect(repond(ticket(), 'ranger', text), text).toBe('quoi');
    for (const text of ['c’est 45 euros', 'Non, c’est 45 euros', '45']) expect(repond(ticket(), 'ranger', text), text).toMatchObject({ total: 4500 });
    expect(repond(ticket(), 'ranger', 'non, pas la peine')).toBe('laisse');
    expect(repond(flou, 'total', 'le premier')).toBe('encore');
  });
  it('« douze cinquante » n’est pas 62 €, et un taux n’est pas un montant', () => {
    for (const text of ['douze cinquante', 'quarante-deux quatre-vingt-dix']) expect(repond(flou, 'total', text), text).toBe('encore');
    expect(repond(flou, 'total', '12 50')).toMatchObject({ total: 1250 });
    const b = { ...ticket({}, { tva: ['1,15'] }), total: 12_000 };
    for (const text of ['20 %', 'la TVA c’est 20 %', 'vingt pour cent']) expect(repond(b, 'tva', text), text).toMatchObject({ tva: 2000 });
    for (const text of ['20', '5,5', '12 %']) expect(repond(b, 'tva', text), text).toBe('encore');
    expect(repond(b, 'tva', '20 euros')).toMatchObject({ tva: 2000 });
  });
  it('un ordre pendant la question n’est ni un magasin ni un montant', () => {
    for (const text of ['Quelle heure est-il', 'Mets de la musique', 'Stop la musique', 'Pause', 'Bonjour']) expect(repond(ticket(), 'fournisseur', text), text).toBeNull();
    for (const text of ['Rappelle-moi dans 5 minutes', 'il est 15h', 'J’ai vendu 2 bandeaux à 30 euros']) expect(repond(flou, 'total', text), text).toBeNull();
    expect(repond(ticket(), 'fournisseur', 'Encres et Cie')).toMatchObject({ fournisseur: 'Encres et Cie' });
  });
  it('après coup, une phrase sur autre chose ne corrige rien', () => {
    for (const text of ['Le magasin ferme à 19h', 'le nom de la rue c’est Victor Hugo', 'change le nom de la playlist en sport', 'le magasin est fermé ?', 'le fournisseur est en retard', 'le prix du billet c’est 90 euros', 'la date de péremption']) expect(lireCorrection(text, NOW), text).toBeNull();
    for (const text of ['le magasin c’est pas Intermarché', 'le fournisseur c’est faux']) expect(lireCorrection(text, NOW), text).toBe('faux');
  });
  it('corriger ; une TVA devenue impossible est redemandée', () => {
    expect(repond(ticket(), 'ranger', 'non, le total c’est 45 euros')).toMatchObject({ total: 4500, tva: 715, prouve: false });
    expect(repond(ticket(), 'ranger', 'le total c’est 12 euros')).toMatchObject({ total: 1200, tva: null, tvaDouteuse: true });
    expect(repond(ticket(), 'ranger', 'la date c’est hier')).toMatchObject({ date: jour(29) });
    expect(repond(ticket(), 'ranger', 'le magasin, c’est Encres & Cie')).toMatchObject({ fournisseur: 'Encres & Cie' });
    expect(repond(ticket(), 'ranger', 'le total c’est beaucoup')).toBe('encore');
    expect(lireCorrection('la TVA c’est zéro', NOW)).toEqual({ tva: 0 });
  });
  it('la TVA : un montant, aucune, ou inconnue', () => {
    const b = ticket({}, { tva: ['1,15'] });
    expect(repond(b, 'tva', '7,15')).toMatchObject({ tva: 715, tvaDouteuse: false });
    expect(repond(b, 'tva', 'pas de TVA')).toMatchObject({ tva: 0 });
    expect(repond(b, 'tva', 'je ne sais pas')).toMatchObject({ tva: null, tvaDouteuse: false });
  });
  it('un jour passé, jamais à venir', () => {
    const dit = (text: string) => lireJourPasse(text.toLowerCase().replace(/é/g, 'e').replace(/[/]/g, ' ').replace(/['’-]/g, ' '), text, NOW);
    expect(dit('le 12 décembre')).toBe(jour(12));
    expect(dit('le 31 décembre')).toBe(jour(31, 12, 2025));
    expect(dit('le douze décembre')).toBe(jour(12));
    expect(dit('12/12')).toBe(jour(12));
    expect(dit('hier')).toBe(jour(29));
    expect(dit('le 12 décembre 2027')).toBeNull();
    expect(dit('demain')).toBeNull();
    expect([dit('lundi'), dit('mercredi dernier'), dit('il y a deux jours'), dit('le douze'), dit('le 31')]).toEqual([jour(28), jour(23), jour(28), jour(12), null]);
  });
  it('un montant, et rien d’autre', () => {
    expect(['trois tickets', 'deux euros et un sticker', 'zero', 'demain'].map(lireMontantDit)).toEqual([null, null, null, null]);
    expect(lireMontantDit('mille deux cents euros')).toBe(120_000);
  });
});

describe('les phrases', () => {
  it.each(['Range ce ticket', 'note cette facture', 'Ajoute cette dépense', 'ticket de caisse', 'une facture', 'Jarvis, enregistre ce ticket s’il te plaît', 'voilà un ticket', 'range ce ticket dans mes dépenses', 'Lis ce ticket', 'facture de l’encre', 'mets ça dans mes dépenses', 'nouvelle dépense', 'tu peux ranger ce reçu', 'range la facture EDF', 'Range ce ticket Leclerc', 'dépense Leclerc', 'range ce billet de train', 'ajoute la facture pour le logo'])('avec une photo, à ranger : « %s »', (dit) => expect(demandeTicket(dit)).toBe(true));
  it.each(['C’est combien sur ce ticket ?', 'pourquoi ma facture est si haute', 'c’est quoi ça ?', 'fais-en un sticker', 'dessine un ticket', 'range cette pièce', 'un ticket de cinéma', 'mets la facture en noir et blanc', 'lis ce ticket et dis-moi le total', 'traduis cette facture', 'regarde ce câblage', '/image un ticket', ''])('pas à ranger : « %s »', (dit) => expect(demandeTicket(dit)).toBe(false));
  it.each([
    ['Combien j’ai dépensé ce mois-ci ?', { sorte: 'bilan', periode: { ecart: 0 } }],
    ['combien j’ai dépensé', { sorte: 'bilan', periode: { ecart: 0 } }],
    ['Combien j’ai dépensé en novembre ?', { sorte: 'bilan', periode: { mois: 10 } }],
    ['le total de mes dépenses cette année', { sorte: 'bilan', periode: 'annee' }],
    ['Mes dépenses du mois dernier', { sorte: 'bilan', periode: { ecart: -1 } }],
    ['Ce qui rentre et ce qui sort ce mois-ci', { sorte: 'solde', periode: { ecart: 0 } }],
    ['Combien il me reste après les dépenses ?', { sorte: 'solde', periode: { ecart: 0 } }],
    ['Mes dernières dépenses', { sorte: 'liste' }],
    ['Exporte mes dépenses', { sorte: 'exporter' }],
    ['annule la dernière dépense', { sorte: 'annuler', cible: '' }],
    ['Annule la dépense de la Papeterie du Port', { sorte: 'annuler', cible: 'Papeterie du Port' }],
    ['remets la dépense', { sorte: 'reprendre', cible: '' }],
  ])('« %s »', (dit, ordre) => expect(lireOrdreDepense(dit)).toEqual(ordre));
  it.each(['combien coûte un ticket de métro', 'j’ai dépensé trop d’énergie', 'annule la commande', 'mes ventes', 'combien il me reste de temps', 'exporte mes commandes', 'annule le minuteur', 'il me reste combien'])('pas pour nous : « %s »', (dit) => expect(lireOrdreDepense(dit)).toBeNull());
});

describe('les comptes', () => {
  const une = (total: number, date: number, plus: Partial<Depense> = {}): Depense => ({ id: 'a'.repeat(12), fournisseur: 'Encres & Cie', date, total, tva: null, etat: 'rangee', rangeeLe: NOW, prouve: true, photo: `${'a'.repeat(12)}.jpg`, empreinte: 'b'.repeat(64), avant: [], ...plus });
  const toutes = [une(4290, jour(12), { tva: 715 }), une(1250, jour(13)), une(9999, jour(14), { etat: 'annulee' }), une(3000, jour(30, 11), { tva: 0 })];
  const mois = periodeDepenses({ ecart: 0 }, NOW);
  it('le mois, la TVA connue et inconnue, le reste', () => {
    const bilan = bilanDepenses(toutes, mois);
    expect(direBilanDepenses(bilan, mois.nom)).toBe('Ce mois-ci : 55,40 € de dépenses, en 2 tickets, dont 7,15 € de TVA. TVA inconnue pour 1.');
    expect(direSolde({ centimes: 3000, sansPrix: 1 }, bilan, mois.nom)).toBe('Ce mois-ci : 30 € de ventes notées, 55,40 € de dépenses rangées. Il manque 25,40 €. Sans compter 1 commande dont le prix manque. C’est ton carnet, pas une comptabilité officielle.');
  });
  it('le tableau : une annulée ne compte pas, une formule reste un texte', () => {
    const lignes = tableauDepenses([...toutes, une(100, jour(15), { fournisseur: '=1+1;x' })]).split('\r\n');
    expect(lignes[2]).toBe(`12/12/2026;Encres & Cie;35,75;7,15;42,90;oui;rangée;${'a'.repeat(12)}.jpg`);
    expect(lignes[4]).toContain(';;;;oui;annulée;');
    expect(lignes[5]).toContain(`"'=1+1;x"`);
  });
});
