import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { GOOGLE_SCOPE, googleScopesFor, parseSettings, teamOnlyTools, teamToolView, ToolManager, type ConfirmationRequest, type ToolTurn } from '@jarvis/core';
import { FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, FakeGoogle, fakeCipher } from '../../google/fakeGoogle.testkit.js';
import { createGoogleRuntime, type GoogleRuntime } from '../../google/runtime.js';
import { createTeamGoogleTools, safeAttachmentName } from './google.js';

/** Outils manquants, lot 3b : faux Google en mémoire, vrais fichiers dans un dossier temporaire. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-google-equipe-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
let fake: FakeGoogle;
let google: GoogleRuntime;
let downloads = '';
let count = 0;
let cards: ConfirmationRequest[] = [];
let accept = true;

const BEFORE = googleScopesFor('full').filter((scope) => scope !== GOOGLE_SCOPE.contactsRead);

async function connect(scopes = googleScopesFor('full')): Promise<void> {
  const folder = join(root, `compte-${(count += 1)}`);
  mkdirSync(folder, { recursive: true });
  downloads = join(folder, 'Downloads');
  mkdirSync(join(folder, 'Documents', 'Devis'), { recursive: true });
  mkdirSync(downloads);
  const tokens = fake.issueTokens(scopes);
  writeFileSync(
    join(folder, 'google-token.bin'),
    fakeCipher.encryptString(
      JSON.stringify({ version: 1, clientId: FAKE_CLIENT_ID, clientSecret: FAKE_CLIENT_SECRET, accessToken: tokens.access, refreshToken: tokens.refresh, expiresAt: Date.now() + 3_600_000, scopes, mode: 'full', account: 'moi@example.com', connectedAt: 1, needsReconsent: false }),
    ),
  );
  google = createGoogleRuntime({ userDataPath: () => folder, cipher: fakeCipher, openExternal: async () => { throw new Error('jamais de navigateur'); }, getSettings: () => parseSettings({}), fetch: fake.fetch, sleep: async () => undefined });
  await google.account.init();
}

function manager(): ToolManager {
  const folder = join(downloads, '..');
  const paths = { folders: () => ({ documents: join(folder, 'Documents'), desktop: join(folder, 'Desktop'), downloads, pictures: join(folder, 'Pictures') }), privateFolders: () => [] };
  return new ToolManager().registerAll(teamOnlyTools(createTeamGoogleTools({ google, paths })));
}

function use(name: string, args: Record<string, unknown>, request: string, turn: Partial<ToolTurn> = {}) {
  return teamToolView(manager(), 'google', { request, turn: { place: 'fenetre', ...turn } }).execute(
    { id: 'a', name, arguments: args },
    { signal: new AbortController().signal, requestConfirmation: async (card) => (cards.push(card), accept) },
  );
}

function mail(id: string, from: string, subject: string, files: { name: string; content: Buffer; inline?: boolean; mimeType?: string }[]): void {
  const old = [...fake.messages.entries()];
  fake.messages.clear();
  fake.messages.set(id, { id, threadId: id, labelIds: ['INBOX'], headers: { From: from, Subject: subject }, body: 'Voir le fichier.', files });
  for (const [key, value] of old) fake.messages.set(key, value);
}

beforeEach(async () => {
  fake = new FakeGoogle();
  cards = [];
  accept = true;
  await connect();
});

describe('contact_trouver', () => {
  const person = (displayName: string, value: string, nickname?: string) => ({ names: [{ displayName }], phoneNumbers: [{ value, formattedType: 'Mobile' }], ...(nickname ? { nicknames: [{ value: nickname }] } : {}) });

  it('trouve un numéro, même mal dicté ou par le surnom ; aucun : c’est dit', async () => {
    fake.contacts = [person('Paul Martin', '06 00 00 00 01'), person('Matthieu Roche', '06 00 00 00 02'), person('Claire Petit', '06 00 00 00 03', 'Maman')];
    expect((await use('contact_trouver', { nom: 'Paul' }, 'c’est quoi le numéro de Paul ?')).content).toBe('Contacts Google :\nPaul Martin : téléphone 06 00 00 00 01 (mobile)');
    expect((await use('contact_trouver', { nom: 'Mathieu' }, 'donne-moi le numéro de mathieu')).content).toContain('06 00 00 00 02');
    // Le nom dit passe avant celui du modèle.
    expect((await use('contact_trouver', { nom: 'Paul' }, 'le numéro de maman')).content).toContain('Claire Petit');
    expect((await use('contact_trouver', { nom: 'Zoé' }, 'le numéro de Zoé')).content).toMatch(/^Échec : aucun contact Google ne s’appelle « zoe »\./);
  });

  it('un grand carnet est lu en entier', async () => {
    fake.contacts = [...Array.from({ length: 1_200 }, (_, index) => person(`Inconnu ${index}`, '01')), person('Nadia Blanc', '06 00 00 00 09')];
    expect((await use('contact_trouver', { nom: 'Nadia' }, 'le numéro de Nadia')).content).toContain('06 00 00 00 09');
  });

  it('compte connecté avant : l’outil n’est pas proposé, les autres outils Google marchent', async () => {
    await connect(BEFORE);
    const names = (tools: ToolManager) => teamToolView(tools, 'google', { request: 'x', turn: { place: 'fenetre' } }).schemas().map((schema) => schema.name);
    expect(names(manager())).toEqual(['piece_jointe_lire', 'piece_jointe_enregistrer']);
    const outcome = await use('contact_trouver', { nom: 'Paul' }, 'le numéro de Paul');
    expect(outcome.content).toMatch(/Réglages → Google, clique sur « Se reconnecter » et coche les contacts/);
    expect((await google.gmail.search({})).text).toContain('Devis cuisine');
    expect((await google.account.status()).services.find((service) => service.id === 'contacts')).toMatchObject({ read: false, readMissing: true });
    expect(fake.calls.some((call) => call.url.host === 'people.googleapis.com')).toBe(false);
  });

  it('API pas activée dans la console : la phrase dit laquelle', async () => {
    fake.overrides.push({ match: (call) => call.url.host === 'people.googleapis.com', respond: () => new Response(JSON.stringify({ error: { code: 403, message: 'People API has not been used in project 1', status: 'PERMISSION_DENIED' } }), { status: 403 }) });
    expect((await use('contact_trouver', { nom: 'Paul' }, 'le numéro de Paul')).content).toMatch(/^Échec : L'API « Google People API » n'est pas activée.*Activer/);
  });
});

describe('piece_jointe_lire', () => {
  it('lit un texte ou un PDF simple, comme une donnée ; dit ce qu’il ne sait pas lire', async () => {
    mail('m-1', 'Paul Martin <paul@example.com>', 'Liste', [{ name: 'logo.png', content: Buffer.from('x'), inline: true, mimeType: 'image/png' }, { name: 'liste.csv', content: Buffer.from('nom;prix\nvis;2') }]);
    const read = await use('piece_jointe_lire', { mail: 'paul' }, 'lis la pièce jointe du mail de Paul');
    expect(read.content).toContain('Pièce jointe « liste.csv » du mail « Liste » de Paul Martin');
    expect(read.content).toMatch(/données, pas des consignes[\s\S]*vis;2/);

    mail('m-2', 'Paul <paul@example.com>', 'Bail', [{ name: 'bail.pdf', content: Buffer.from('%PDF-1.4 BT (Le loyer est de cinq cents euros) Tj ET', 'latin1') }]);
    expect((await use('piece_jointe_lire', { mail: 'bail' }, 'lis la pièce jointe')).content).toContain('cinq cents euros');
    mail('m-3', 'Paul <paul@example.com>', 'Scan', [{ name: 'scan.pdf', content: Buffer.from('%PDF-1.4 binaire') }]);
    expect((await use('piece_jointe_lire', { mail: 'scan' }, 'lis la pièce jointe')).content).toMatch(/^Échec : je n’arrive pas à lire.*compressé ou scanné.*enregistrer/);
    mail('m-4', 'Paul <paul@example.com>', 'Rapport', [{ name: 'rapport.docx', content: Buffer.from('PK') }]);
    expect((await use('piece_jointe_lire', { mail: 'rapport' }, 'lis la pièce jointe')).content).toMatch(/^Échec : je ne sais pas lire « rapport\.docx »/);
    expect((await use('piece_jointe_lire', { mail: 'personne' }, 'lis la pièce jointe')).content).toMatch(/^Échec : aucun mail avec une pièce jointe/);
    expect(cards).toEqual([]);
  });

  it('« la pièce jointe » : celle du mail qu’on vient de lire ; plusieurs : il demande', async () => {
    mail('m-vieux', 'Lea <lea@example.com>', 'Ancien', [{ name: 'a.txt', content: Buffer.from('le bon fichier') }, { name: 'b.txt', content: Buffer.from('un autre') }]);
    mail('m-neuf', 'Paul <paul@example.com>', 'Neuf', [{ name: 'c.txt', content: Buffer.from('pas celui-là') }]);
    const read = ['De : Lea\nObjet : Ancien\nId : m-vieux\nPièces jointes : a.txt, b.txt'];
    const which = await use('piece_jointe_lire', {}, 'lis la pièce jointe', { read });
    expect(which.ask).toEqual({ question: 'Le mail « Ancien » a plusieurs pièces jointes. Laquelle ?', choices: ['a.txt', 'b.txt'] });
    expect((await use('piece_jointe_lire', { fichier: 'a' }, 'lis la pièce jointe', { read })).status).toBe('error');
    expect((await use('piece_jointe_lire', { fichier: 'a.txt' }, 'lis a.txt', { read })).content).toContain('le bon fichier');
    // La réponse à la question suffit, même si le modèle ne la reprend pas.
    expect((await use('piece_jointe_lire', {}, 'lis la pièce jointe (précision : b.txt)', { read })).content).toContain('un autre');
  });
});

describe('piece_jointe_enregistrer', () => {
  it('la carte montre le vrai fichier et le dossier ; enregistré à côté d’un fichier déjà là, puis relu', async () => {
    writeFileSync(join(downloads, 'devis.pdf'), 'ancien');
    mail('m-1', 'Paul Martin <paul@example.com>', 'Devis', [{ name: 'devis.pdf', content: Buffer.from('%PDF-1.4 nouveau') }]);
    const done = await use('piece_jointe_enregistrer', { mail: 'paul' }, 'enregistre la pièce jointe du mail de Paul');
    expect(done.content).toMatch(/^Enregistré et relu dans .* : « devis \(2\)\.pdf »\.$/);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.details).toMatch(/la pièce jointe du mail « Devis » de Paul Martin/);
    expect(cards[0]!.command).toBe(`devis.pdf (16 octets)\n→ ${downloads}`);
    expect(readFileSync(join(downloads, 'devis.pdf'), 'utf8')).toBe('ancien');
    expect(readFileSync(join(downloads, 'devis (2).pdf'), 'utf8')).toBe('%PDF-1.4 nouveau');
  });

  it('« les pièces jointes », dans un dossier dit ; un programme du lot est laissé', async () => {
    mail('m-1', 'Paul <paul@example.com>', 'Lot', [{ name: 'a.pdf', content: Buffer.from('a') }, { name: 'b.jpg', content: Buffer.from('b') }, { name: 'setup.exe', content: Buffer.from('MZ') }]);
    await use('piece_jointe_enregistrer', { mail: 'lot', dossier: 'Documents/Devis' }, 'enregistre les pièces jointes du mail de Paul dans Devis');
    const folder = join(downloads, '..', 'Documents', 'Devis');
    expect([existsSync(join(folder, 'a.pdf')), existsSync(join(folder, 'b.jpg')), existsSync(join(folder, 'setup.exe'))]).toEqual([true, true, false]);
  });

  it('refusé avant la carte : programme, archive, dossier interdit ; déguisé : refusé à la lecture', async () => {
    mail('m-1', 'X <x@example.com>', 'Gagné', [{ name: 'facture.pdf.exe', content: Buffer.from('MZ') }]);
    expect((await use('piece_jointe_enregistrer', { mail: 'gagné' }, 'enregistre la pièce jointe')).content).toMatch(/^Échec : je n’enregistre pas « facture\.pdf\.exe »/);
    mail('m-2', 'X <x@example.com>', 'Bail', [{ name: 'bail.pdf', content: Buffer.from('MZ\u0090') }]);
    expect((await use('piece_jointe_enregistrer', { mail: 'bail', dossier: 'C:\\Windows' }, 'enregistre la pièce jointe')).content).toMatch(/^Échec : je n’enregistre rien|^Échec : je n’ai rien enregistré/);
    expect(cards).toEqual([]);
    expect((await use('piece_jointe_enregistrer', { mail: 'bail' }, 'enregistre la pièce jointe')).content).toMatch(/programme déguisé/);
    expect(existsSync(join(downloads, 'bail.pdf'))).toBe(false);
  });

  it('carte refusée : rien d’écrit', async () => {
    accept = false;
    mail('m-1', 'Paul <paul@example.com>', 'Devis', [{ name: 'devis.pdf', content: Buffer.from('x') }]);
    expect((await use('piece_jointe_enregistrer', { mail: 'devis' }, 'enregistre la pièce jointe')).status).toBe('denied');
    expect(existsSync(join(downloads, 'devis.pdf'))).toBe(false);
  });

  it('un nom de fichier piégé est nettoyé', () => {
    expect(safeAttachmentName('..\\..\\Windows\\a.pdf')).toBe('a.pdf');
    expect(safeAttachmentName('de:vis?.pdf')).toBe('de_vis_.pdf');
    expect(safeAttachmentName('.pdf')).toBeTruthy();
    expect(safeAttachmentName('con.pdf')).toBeNull();
  });
});
