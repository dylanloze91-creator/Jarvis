import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { teamOnlyTools, teamToolView, ToolManager, type ConfirmationRequest, type ToolContext } from '@jarvis/core';
import { findFolder, findPath, forbiddenPlace, placeLabel } from './chemins.js';
import { createTeamFileTools, type TeamFilesPort } from './fichiers.js';

/**
 * Vrais fichiers dans un dossier temporaire ; Windows, le téléphone et les fenêtres sont simulés.
 * `os.tmpdir()` est sous `AppData\Local\Temp` : le seul dossier d'`AppData` que Jarvis accepte.
 */
const base = mkdtempSync(join(tmpdir(), 'jarvis-equipe-fichiers-'));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

let home = '';
let cards: ConfirmationRequest[] = [];
let opened: string[] = [];
let sent: Array<{ deviceId: string; path: string }> = [];
let phones: { id: string; name: string }[] | null = [];
let told = true;
let windowSeen: boolean | undefined = true;
let openAnswer = '';
let count = 0;

function port(): TeamFilesPort {
  return {
    folders: () => ({ documents: join(home, 'Documents'), desktop: join(home, 'Desktop'), downloads: join(home, 'Downloads'), pictures: join(home, 'Pictures') }),
    privateFolders: () => [join(home, 'Documents', 'JarvisDonnees')],
    openPath: async (path) => {
      opened.push(path);
      return openAnswer;
    },
    ...(windowSeen === undefined ? {} : { windowTitled: async () => windowSeen! }),
    phone: {
      devices: () => phones,
      send: (deviceId, path) => {
        sent.push({ deviceId, path });
        return { id: 'a'.repeat(32), nom: path.split(/[\\/]/).at(-1)!, genre: 'fichier', taille: 2048, quand: 1 };
      },
      notify: async () => told,
    },
  };
}

beforeEach(() => {
  home = join(base, `cas-${(count += 1)}`);
  for (const folder of ['Documents/Factures', 'Documents/JarvisDonnees', 'Desktop', 'Downloads', 'Pictures']) mkdirSync(join(home, folder), { recursive: true });
  cards = [];
  opened = [];
  sent = [];
  phones = [{ id: 'tel-1', name: 'iPhone' }];
  told = true;
  windowSeen = true;
  openAnswer = '';
});

const docs = (...parts: string[]): string => join(home, 'Documents', ...parts);

/** La demande qui va avec chaque outil : depuis le lot 3c, un geste que la phrase ne demande pas est refusé. */
const ASKED: Record<string, string> = {
  fichier_ecrire: 'écris-moi un fichier',
  fichier_renommer: 'renomme le fichier',
  zip_creer: 'fais-en un zip',
};

/** Comme dans un vrai tour : la vue d'équipe, sa phrase, et la carte de confirmation. */
async function use(name: string, args: Record<string, unknown>, options: { request?: string; place?: 'fenetre' | 'telephone' | 'enceinte'; accept?: boolean; policies?: ToolContext['policies'] } = {}) {
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamFileTools(port())));
  const view = teamToolView(manager, 'fichiers', { request: options.request ?? ASKED[name] ?? 'essai', turn: { place: options.place ?? 'fenetre' } });
  return view.execute(
    { id: 'x', name, arguments: args },
    {
      ...(options.policies ? { policies: options.policies } : {}),
      requestConfirmation: async (request) => {
        cards.push(request);
        return options.accept ?? true;
      },
    },
  );
}

describe('retrouver le fichier dont on parle', () => {
  it('un nom seul, « Bureau/… », un chemin complet, sans extension, sans accent', () => {
    writeFileSync(docs('Factures', 'Été 2026.pdf'), 'x');
    writeFileSync(join(home, 'Desktop', 'devis.pdf'), 'x');
    expect(findPath('devis.pdf', port())).toMatchObject({ ok: true, path: join(home, 'Desktop', 'devis.pdf') });
    expect(findPath('Bureau/devis.pdf', port())).toMatchObject({ path: join(home, 'Desktop', 'devis.pdf') });
    expect(findPath('« devis »', port())).toMatchObject({ path: join(home, 'Desktop', 'devis.pdf') });
    expect(findPath('ete 2026.pdf', port())).toMatchObject({ path: docs('Factures', 'Été 2026.pdf') });
    expect(findPath(docs('Factures'), port())).toMatchObject({ directory: true });
    expect(findPath('Factures', port())).toMatchObject({ directory: true, path: docs('Factures') });
    // Un chemin inventé par le modèle : le nom exact est cherché, sinon « je ne trouve pas ».
    expect(findPath('C:\\Users\\utilisateur\\Desktop\\devis.pdf', port())).toMatchObject({ path: join(home, 'Desktop', 'devis.pdf') });
    expect(findPath('budget.xlsx', port())).toMatchObject({ ok: false, reason: 'je ne trouve pas « budget.xlsx »' });
  });

  it('plusieurs du même nom : une question, et le choix redonné tel quel est compris', async () => {
    writeFileSync(docs('notes.txt'), 'a');
    writeFileSync(join(home, 'Desktop', 'notes.txt'), 'b');
    const outcome = await use('fichier_ouvrir', { chemin: 'notes.txt' });
    expect(outcome.status).toBe('error');
    expect(outcome.ask).toEqual({ question: 'J’en trouve plusieurs. Lequel ?', choices: ['notes.txt dans Documents', 'notes.txt dans Bureau'] });
    expect(cards).toEqual([]);
    expect(findPath('notes.txt dans Bureau', port())).toMatchObject({ path: join(home, 'Desktop', 'notes.txt') });
  });

  it('dossiers : les noms de tous les jours, un sous-dossier, rien = Documents', () => {
    const folder = (raw?: string) => findFolder(raw, port());
    expect(folder()).toEqual({ ok: true, path: docs() });
    expect(folder('le Bureau')).toEqual({ ok: true, path: join(home, 'Desktop') });
    expect(folder('dans mes documents')).toEqual({ ok: true, path: docs() });
    expect(folder('Téléchargements')).toEqual({ ok: true, path: join(home, 'Downloads') });
    expect(folder('factures')).toMatchObject({ ok: true, path: docs('Factures') });
    expect(folder('Documents\\Factures')).toMatchObject({ ok: true, path: docs('Factures') });
    expect(folder('Documents/Vacances')).toMatchObject({ ok: false });
    expect(folder('Documents/../..')).toMatchObject({ ok: false });
    expect(folder('Vacances')).toMatchObject({ ok: false, reason: 'je ne trouve pas le dossier « Vacances »' });
    expect(placeLabel(docs('Factures'), port())).toBe('Documents/Factures');
  });

  it('jamais Windows, les réglages des applications, ni les données de Jarvis', () => {
    expect(forbiddenPlace(docs('JarvisDonnees', 'settings.json'), port())).toContain('Jarvis');
    expect(forbiddenPlace(docs('a.txt'), port())).toBeNull();
    if (process.platform !== 'win32') return;
    expect(forbiddenPlace('C:\\Windows\\System32\\drivers\\etc\\hosts', port())).toContain('Windows');
    expect(forbiddenPlace('D:\\moi\\AppData\\Roaming\\truc\\a.json', port())).toContain('réglages');
  });
});

describe('fichier_ecrire', () => {
  it('« balance le pédéhef du devi sur mon tel » : aucun fichier inventé, aucune carte', async () => {
    const outcome = await use('fichier_ecrire', { nom: 'devi_balance.txt', contenu: 'Solde total' }, { request: 'balance le pédéhef du devi sur mon tel' });
    expect(outcome).toMatchObject({ status: 'error', outcome: 'definitive' });
    expect(cards).toEqual([]);
    expect(existsSync(docs('devi_balance.txt'))).toBe(false);
  });

  it('écrit, relit, et dit où ; la carte montre le vrai chemin et le texte', async () => {
    const outcome = await use('fichier_ecrire', { nom: 'recette', contenu: 'farine\nœufs', dossier: 'Bureau' });
    expect(outcome).toMatchObject({ status: 'ok' });
    expect(outcome.content).toContain('Écrit et relu : « recette.txt » dans Bureau');
    expect(readFileSync(join(home, 'Desktop', 'recette.txt'), 'utf8')).toBe('farine\nœufs');
    expect(cards[0]!.details).toContain(join(home, 'Desktop', 'recette.txt'));
    expect(cards[0]!.command).toBe('farine\nœufs');
    // Le journal garde la taille, pas le texte.
    expect(JSON.stringify(outcome.arguments)).not.toContain('farine');
    expect(readdirSync(join(home, 'Desktop'))).toEqual(['recette.txt']);
  });

  it('un CSV s’ouvre avec ses accents dans Excel', async () => {
    await use('fichier_ecrire', { nom: 'Documents/dépenses.csv', contenu: 'mois;été' });
    expect(readFileSync(docs('dépenses.csv')).subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
  });

  it('refusé avant la carte : programme, script, dossier absent, dossier de Jarvis, nom réservé', async () => {
    for (const args of [
      { nom: 'menage.bat' },
      { nom: 'a.ps1' },
      { nom: 'a.vbs' },
      { nom: 'raccourci.lnk' },
      { nom: 'cle.reg' },
      { nom: 'a.js' },
      { nom: 'photo.png' },
      { nom: 'CON.txt' },
      { nom: 'a.txt', dossier: 'Vacances' },
      { nom: 'a.txt', dossier: docs('JarvisDonnees') },
      { nom: '../a.txt' },
      ...(process.platform === 'win32' ? [{ nom: 'a.txt', dossier: 'C:\\Windows' }] : []),
    ]) {
      const outcome = await use('fichier_ecrire', { contenu: 'x', ...args });
      expect(outcome.status, JSON.stringify(args)).toBe('error');
      expect(outcome.content, JSON.stringify(args)).toMatch(/^Échec : je n’ai rien écrit/);
    }
    expect(cards).toEqual([]);
  });

  it('déjà là : la question, jamais écrasé sans l’accord ; accepté : une carte même en politique « jamais »', async () => {
    writeFileSync(docs('courses.txt'), 'lait');
    const first = await use('fichier_ecrire', { nom: 'courses', contenu: 'pain' });
    expect(first.ask).toEqual({ question: 'Un fichier courses.txt existe déjà dans Documents. Je le remplace ?', yes: 'oui, remplace « courses.txt »' });
    // Le modèle force : l'équipe retire `overwrite`, la même question revient.
    const forced = await use('fichier_ecrire', { nom: 'courses', contenu: 'pain', overwrite: true });
    expect(forced.status).toBe('error');
    expect(readFileSync(docs('courses.txt'), 'utf8')).toBe('lait');
    const agreed = await use(
      'fichier_ecrire',
      { nom: 'courses', contenu: 'pain', overwrite: true },
      { request: 'écris un fichier courses (précision : oui, remplace « courses.txt »)', policies: { apps: 'never', files: 'never', capture: 'never', shell: 'always' } },
    );
    expect(agreed.status).toBe('ok');
    expect(cards).toHaveLength(1);
    expect(cards[0]!.details).toContain('Remplacer');
    expect(readFileSync(docs('courses.txt'), 'utf8')).toBe('pain');
    expect(readdirSync(docs()).filter((name) => name.includes('partiel'))).toEqual([]);
  });

  it('refusé sur la carte : rien n’est écrit', async () => {
    expect((await use('fichier_ecrire', { nom: 'a.txt', contenu: 'x' }, { accept: false })).status).toBe('denied');
    expect(existsSync(docs('a.txt'))).toBe(false);
  });
});

describe('fichier_renommer', () => {
  it('garde l’extension et le dossier, relit', async () => {
    writeFileSync(docs('Factures', 'scan 0001.pdf'), 'x');
    const outcome = await use('fichier_renommer', { chemin: 'scan 0001.pdf', nouveau_nom: 'facture mai' });
    expect(outcome.content).toBe('Renommé : « scan 0001.pdf » s’appelle maintenant « facture mai.pdf » (Documents/Factures).');
    expect(readdirSync(docs('Factures'))).toEqual(['facture mai.pdf']);
    expect(cards[0]!.details).toContain('en « facture mai.pdf »');
  });

  it('majuscules seulement, et un dossier', async () => {
    writeFileSync(docs('notes.txt'), 'x');
    expect((await use('fichier_renommer', { chemin: 'notes.txt', nouveau_nom: 'Notes.txt' })).status).toBe('ok');
    expect(readdirSync(docs())).toContain('Notes.txt');
    expect((await use('fichier_renommer', { chemin: 'Factures', nouveau_nom: 'Factures 2026' })).status).toBe('ok');
    expect(existsSync(docs('Factures 2026'))).toBe(true);
  });

  it('jamais par-dessus un autre : la question d’un autre nom', async () => {
    writeFileSync(docs('a.txt'), 'a');
    writeFileSync(docs('b.txt'), 'b');
    const outcome = await use('fichier_renommer', { chemin: 'a.txt', nouveau_nom: 'b' });
    expect(outcome.ask?.question).toBe('« b.txt » existe déjà à cet endroit. Quel autre nom je lui donne ?');
    expect([readFileSync(docs('a.txt'), 'utf8'), readFileSync(docs('b.txt'), 'utf8')]).toEqual(['a', 'b']);
    expect(cards).toEqual([]);
  });

  it('refusé avant la carte : en programme, nom réservé, avec un dossier, dossier personnel, introuvable', async () => {
    writeFileSync(docs('a.txt'), 'a');
    for (const [chemin, nouveau_nom] of [
      ['a.txt', 'a.exe'],
      ['a.txt', 'NUL'],
      ['a.txt', 'Bureau/a.txt'],
      ['a.txt', 'a?.txt'],
      ['Documents', 'Papiers'],
      ['JarvisDonnees', 'Autre'],
      ['zorglub.txt', 'b'],
      ['a.txt', 'a.txt'],
    ]) {
      expect((await use('fichier_renommer', { chemin, nouveau_nom })).status, `${chemin} → ${nouveau_nom}`).toBe('error');
    }
    expect(cards).toEqual([]);
    expect(existsSync(docs('a.txt'))).toBe(true);
  });
});

describe('zip_creer', () => {
  it('range le zip à côté, avec un autre nom s’il est pris, et dit ce qui est laissé de côté', async () => {
    writeFileSync(docs('Factures', 'mai.txt'), 'x'.repeat(20_000));
    writeFileSync(docs('Factures', 'coffre.kdbx'), 'secret');
    const outcome = await use('zip_creer', { chemin: 'Factures' });
    expect(outcome.content).toContain('Compressé et relu : « Factures.zip » dans Documents (1 fichier,');
    expect(outcome.content).toContain('un fichier de clés ou de mots de passe (coffre.kdbx)');
    expect((await use('zip_creer', { chemin: 'Factures' })).content).toContain('« Factures (2).zip »');
    expect((await use('zip_creer', { chemin: 'mai.txt', nom: 'pour le comptable.zip' })).content).toContain('« pour le comptable.zip » dans Documents/Factures');
  });

  it('refusé avant la carte : introuvable, vide, données de Jarvis dedans', async () => {
    mkdirSync(docs('Vide'));
    expect((await use('zip_creer', { chemin: 'zorglub' })).content).toContain('rien n’a été compressé, je ne trouve pas « zorglub »');
    expect((await use('zip_creer', { chemin: 'Vide' })).content).toContain('il n’y a aucun fichier dedans');
    expect((await use('zip_creer', { chemin: 'JarvisDonnees' })).content).toContain('données de Jarvis');
    expect((await use('zip_creer', { chemin: 'Documents' })).content).toContain('il contient les données de Jarvis');
    expect(cards).toEqual([]);
  });
});

describe('fichier_ouvrir', () => {
  it('« ouvert » seulement si une fenêtre porte son nom', async () => {
    writeFileSync(docs('rapport.docx'), 'x');
    expect((await use('fichier_ouvrir', { chemin: 'rapport.docx' })).content).toBe('Ouvert : « rapport.docx » (Documents). Vérifié : sa fenêtre est à l’écran.');
    windowSeen = false;
    expect((await use('fichier_ouvrir', { chemin: 'rapport.docx' })).content).toContain('mais je n\'ai pas pu vérifier que c\'est fait');
    openAnswer = 'No application is associated';
    const refusedByWindows = await use('fichier_ouvrir', { chemin: 'rapport.docx' });
    expect(refusedByWindows).toMatchObject({ status: 'error' });
    expect(refusedByWindows.content).toContain('Windows n’a pas ouvert « rapport.docx »');
    expect(refusedByWindows.content).not.toContain('No application');
    expect(opened).toHaveLength(3);
  });

  it('jamais un programme, un script, un raccourci, un dossier, ni un fichier de Jarvis', async () => {
    for (const name of ['setup.exe', 'menage.bat', 'a.ps1', 'lien.url', 'raccourci.lnk', 'a.hta', 'a.iso']) writeFileSync(docs(name), 'x');
    writeFileSync(docs('JarvisDonnees', 'settings.json'), '{}');
    for (const chemin of ['setup.exe', 'menage.bat', 'a.ps1', 'lien.url', 'raccourci.lnk', 'a.hta', 'a.iso', 'Factures', 'JarvisDonnees/settings.json', 'zorglub.pdf']) {
      expect((await use('fichier_ouvrir', { chemin })).status, chemin).toBe('error');
    }
    expect(opened).toEqual([]);
    expect(cards).toEqual([]);
  });
});

describe('telephone_envoyer', () => {
  beforeEach(() => writeFileSync(docs('devis.pdf'), 'x'.repeat(2048)));

  it('toujours une carte, avec le fichier et le téléphone, même en politique « jamais »', async () => {
    const outcome = await use('telephone_envoyer', { chemin: 'devis.pdf' }, { policies: { apps: 'never', files: 'never', capture: 'never', shell: 'always' } });
    expect(cards).toHaveLength(1);
    expect(cards[0]!.details).toContain('« devis.pdf » (2 Ko)');
    expect(cards[0]!.details).toContain('sur le téléphone « iPhone »');
    expect(sent).toEqual([{ deviceId: 'tel-1', path: docs('devis.pdf') }]);
    expect(outcome.content).toContain('Une notification est partie');
    expect(outcome.content).not.toContain(home);
    expect(outcome.content).not.toMatch(/reçu/);
  });

  it('sans notification : dit d’ouvrir la page', async () => {
    told = false;
    expect((await use('telephone_envoyer', { chemin: 'devis.pdf' })).content).toMatch(/^Prêt : .*ouvre la page de Jarvis/);
  });

  it('refusé sur la carte : rien ne part', async () => {
    expect((await use('telephone_envoyer', { chemin: 'devis.pdf' }, { accept: false })).status).toBe('denied');
    expect(sent).toEqual([]);
  });

  it('demandé depuis le téléphone, Siri ou une enceinte : refusé avant toute carte', async () => {
    for (const place of ['telephone', 'enceinte'] as const) {
      expect((await use('telephone_envoyer', { chemin: 'devis.pdf' }, { place })).content).toContain('depuis la fenêtre de Jarvis');
    }
    expect([cards, sent]).toEqual([[], []]);
  });

  it('refusé avant la carte : clés, données de Jarvis, page web, archive, programme, vide, trop gros, dossier', async () => {
    writeFileSync(docs('JarvisDonnees', 'a.txt'), 'x');
    for (const name of ['.env', 'acces.pem', 'page.html', 'dessin.svg', 'tout.zip', 'a.exe']) writeFileSync(docs(name), 'x');
    writeFileSync(docs('vide.txt'), '');
    writeFileSync(docs('film.mp4'), Buffer.alloc(41 * 1024 * 1024));
    for (const chemin of ['.env', 'acces.pem', 'page.html', 'dessin.svg', 'tout.zip', 'a.exe', 'vide.txt', 'film.mp4', 'Factures', 'JarvisDonnees/a.txt']) {
      expect((await use('telephone_envoyer', { chemin })).status, chemin).toBe('error');
    }
    expect([cards, sent]).toEqual([[], []]);
  });

  it('aucun téléphone, accès coupé, ou plusieurs : dit, ou demandé', async () => {
    phones = [];
    expect((await use('telephone_envoyer', { chemin: 'devis.pdf' })).content).toContain('aucun téléphone n’est relié');
    phones = null;
    expect((await use('telephone_envoyer', { chemin: 'devis.pdf' })).content).toContain('accès depuis le téléphone est coupé');
    phones = [
      { id: 'a', name: 'iPhone' },
      { id: 'b', name: 'Tablette du salon' },
    ];
    expect((await use('telephone_envoyer', { chemin: 'devis.pdf' })).ask).toEqual({ question: 'Sur quel téléphone ?', choices: ['iPhone', 'Tablette du salon'] });
    await use('telephone_envoyer', { chemin: 'devis.pdf', telephone: 'la tablette du salon' });
    expect(sent).toEqual([{ deviceId: 'b', path: docs('devis.pdf') }]);
  });
});
