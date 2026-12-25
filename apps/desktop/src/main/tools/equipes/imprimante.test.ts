import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { parseSettings, teamOnlyTools, teamToolView, ToolManager, type Settings, type ToolTurn } from '@jarvis/core';
import { FakeMoonraker } from '../../../../../../packages/core/src/quotidien/fakeMoonraker.testkit.js';
import { createPrinterPort } from '../../imprimante/port.js';
import { createTeamPrinterTools } from './imprimante.js';

/** Outils manquants, lot 4 : vrai client Moonraker, fausse imprimante en mémoire, vraies photos dans un dossier temporaire. */
const folder = mkdtempSync(join(tmpdir(), 'jarvis-imprimante-'));
afterAll(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

let fake: FakeMoonraker;
let printer: Settings['printer'];
let cards: string[];
let accept: boolean;
let opened: string[];
let sent: string[];
let told: boolean;

beforeEach(() => {
  fake = new FakeMoonraker();
  fake.files = [
    { path: 'cale-porte-v2.gcode', size: 10, modified: Date.now() / 1000 - 3 * 86_400 },
    { path: 'pieces/support_casque.gcode', size: 10, modified: Date.now() / 1000 },
    { path: 'cale-porte-v3.gcode', size: 10, modified: Date.now() / 1000 - 86_400 },
  ];
  printer = {};
  cards = [];
  accept = true;
  opened = [];
  sent = [];
  told = true;
});

const printing = (filename = 'pieces/support_casque.gcode') => {
  fake.status = { ...fake.status, state: 'printing', filename, progress: 0.5, printDuration: 3600, bed: 60, bedTarget: 60, extruder: 215, extruderTarget: 215 };
};

function use(name: string, args: Record<string, unknown> = {}, request = '', turn: Partial<ToolTurn> = {}) {
  const port = createPrinterPort({
    getSettings: () => parseSettings(printer ? { printer } : {}),
    photoFolder: () => folder,
    openPath: async (path) => (opened.push(path), ''),
    phone: {
      devices: () => [{ id: 't', name: 'iPhone' }],
      send: (_id, path) => (sent.push(path), { id: 'a', nom: 'x.jpg', genre: 'image', taille: 3, quand: 1 }),
      notify: async () => told,
    },
    fetchImpl: fake.fetch,
  });
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamPrinterTools({ ...port, lookMs: 1 })));
  return teamToolView(manager, 'imprimante', { request, turn: { place: 'fenetre', ...turn } }).execute(
    { id: '1', name, arguments: args },
    {
      requestConfirmation: async (card) => {
        cards.push(card.details);
        return accept;
      },
    },
  );
}
const said = async (...args: Parameters<typeof use>) => (await use(...args)).content;
const orders = () => fake.calls.filter((call) => call.startsWith('POST'));

describe('imprimante : lire', () => {
  it('avancement et temps restant, avec les deux estimations', async () => {
    printing();
    fake.slicer['pieces/support_casque.gcode'] = 5400;
    expect(await said('imprimante_etat', {}, 'il reste combien de temps sur l’imprimante ?')).toBe(
      'Impression en cours : « support_casque », à 50 %. Il reste environ 1 h d’après l’avancement, environ 30 minutes d’après le trancheur.',
    );
    expect(orders()).toEqual([]);
  });

  it('éteinte, ou sans réponse : dit, jamais « au repos »', async () => {
    fake.klippy = 'error';
    expect(await said('imprimante_etat')).toBe('L’imprimante est éteinte (ou sa carte ne répond pas).');
    fake.stopped = true;
    const result = await use('imprimante_etat');
    expect(result).toMatchObject({ content: 'Échec : l’imprimante ne répond pas : elle est éteinte, ou elle n’est pas sur le réseau.' });
  });

  it('les fichiers, le plus récent d’abord, ou ceux d’un nom', async () => {
    expect(await said('imprimante_fichiers')).toBe('3 fichiers sur l’imprimante :\n1. support_casque (envoyé aujourd’hui)\n2. cale-porte-v3 (envoyé hier)\n3. cale-porte-v2' + (await said('imprimante_fichiers')).split('cale-porte-v2')[1]);
    expect(await said('imprimante_fichiers', { mots: 'casque' })).toBe('Un fichier sur l’imprimante :\n1. support_casque (envoyé aujourd’hui)');
    fake.files = [];
    expect(await said('imprimante_fichiers')).toBe('Il n’y a aucun fichier sur l’imprimante.');
  });

  it('coupée dans les réglages, ou adresse hors de la maison : aucun outil, aucun appel', async () => {
    printer = { enabled: false };
    expect((await use('imprimante_etat')).status).toBe('error');
    printer = { baseUrl: 'https://exemple.com' };
    expect((await use('imprimante_etat')).status).toBe('error');
    expect(fake.calls).toEqual([]);
  });
});

describe('imprimante : lancer', () => {
  it('le fichier nommé, avec sa carte, relu après', async () => {
    fake.slicer['pieces/support_casque.gcode'] = 5400;
    expect(await said('imprimante_lancer', { fichier: 'support casque' })).toBe('Impression lancée : « support_casque ». L’imprimante chauffe d’abord.');
    expect(cards).toEqual(['Lancer l’impression de « support_casque » (environ 1 h 30 d’après le trancheur). Vérifie que le plateau est vide.']);
    expect(orders()).toEqual(['POST /printer/print/start']);
    expect(fake.calls.some((call) => call.includes('job_queue'))).toBe(false);
  });

  it('refusée sur la carte : rien ne part', async () => {
    accept = false;
    await use('imprimante_lancer', { fichier: 'support casque' });
    expect(orders()).toEqual([]);
  });

  it('plusieurs fichiers : une question ; aucun : les plus récents ; pas de carte', async () => {
    const many = await use('imprimante_lancer', { fichier: 'cale porte' });
    expect(many.ask).toEqual({ question: 'Lequel ?', choices: ['cale-porte-v3', 'cale-porte-v2'] });
    expect(await said('imprimante_lancer', { fichier: 'vase' })).toBe('Échec : je n’ai pas trouvé « vase » sur l’imprimante. Les plus récents : support_casque, cale-porte-v3, cale-porte-v2. Je n’ai rien lancé.');
    expect(cards).toEqual([]);
  });

  it('la dernière impression, connue ou non', async () => {
    expect(await said('imprimante_lancer', { fichier: 'dernier' })).toMatch(/je ne sais plus quelle était la dernière impression. Le fichier le plus récent est « support_casque »/);
    fake.status = { ...fake.status, state: 'complete', filename: 'cale-porte-v2.gcode' };
    expect(await said('imprimante_lancer', { fichier: 'dernier' })).toMatch(/Impression lancée : « cale-porte-v2 »/);
  });

  it('déjà occupée, éteinte, enceinte, Siri, téléphone : aucune carte, rien ne part', async () => {
    printing();
    expect(await said('imprimante_lancer', { fichier: 'cale-porte-v2' })).toMatch(/une impression est déjà en cours : « support_casque »/);
    fake.status = { ...fake.status, state: 'standby', filename: '' };
    fake.klippy = 'shutdown';
    expect(await said('imprimante_lancer', { fichier: 'cale-porte-v2' })).toMatch(/^Échec : l’imprimante est éteinte/);
    fake.klippy = 'ready';
    expect(await said('imprimante_lancer', { fichier: 'cale-porte-v2' }, '', { place: 'enceinte', noCard: true })).toMatch(/se fait sur le PC ou dans Jarvis sur le téléphone/);
    expect(await said('imprimante_lancer', { fichier: 'cale-porte-v2' }, '', { place: 'telephone', noCard: true })).toMatch(/se fait sur le PC/);
    printer = { phoneStart: false };
    expect(await said('imprimante_lancer', { fichier: 'cale-porte-v2' }, '', { place: 'telephone' })).toMatch(/depuis le téléphone, je ne lance/);
    expect(cards).toEqual([]);
    expect(orders()).toEqual([]);
    printer = {};
    expect(await said('imprimante_lancer', { fichier: 'cale-porte-v2' }, '', { place: 'telephone' })).toMatch(/Impression lancée/);
  });

  it('acceptée mais jamais vue : « je n’ai pas pu vérifier »', async () => {
    fake.deaf = true;
    expect(await said('imprimante_lancer', { fichier: 'support casque' })).toMatch(/J’ai demandé à l’imprimante de lancer « support_casque », mais je n'ai pas pu vérifier/);
  });
});

describe('imprimante : pause, reprise, annulation', () => {
  it('la pause n’attend pas de carte, même depuis une enceinte', async () => {
    printing();
    expect(await said('imprimante_pause', {}, '', { place: 'enceinte', noCard: true })).toBe('Impression de « support_casque » en pause, à 50 %.');
    expect(await said('imprimante_pause')).toBe('L’impression de « support_casque » est déjà en pause.');
    expect(orders()).toEqual(['POST /printer/print/pause']);
    expect(cards).toEqual([]);
  });

  it('rien en cours : dit, rien n’est envoyé', async () => {
    expect(await said('imprimante_pause')).toMatch(/aucune impression en cours/);
    expect(await said('imprimante_annuler')).toMatch(/aucune impression en cours/);
    expect(await said('imprimante_reprendre')).toMatch(/aucune impression n’est en pause/);
    expect(orders()).toEqual([]);
  });

  it('pause acceptée mais l’impression continue : jamais « en pause »', async () => {
    printing();
    fake.deaf = true;
    expect(await said('imprimante_pause')).toBe('J’ai demandé la pause à l’imprimante, mais je n\'ai pas pu vérifier que c\'est fait.');
  });

  it('reprendre et annuler : une carte chacun', async () => {
    printing();
    fake.status = { ...fake.status, state: 'paused' };
    expect(await said('imprimante_reprendre')).toBe('L’impression de « support_casque » a repris.');
    expect(await said('imprimante_annuler')).toBe('Impression de « support_casque » annulée.');
    expect(cards).toEqual([
      'Reprendre l’impression de « support_casque », en pause à 50 %. Vérifie que rien ne gêne la buse.',
      'Annuler l’impression de « support_casque », à 50 %. Elle ne pourra pas reprendre.',
    ]);
  });

  it('annuler depuis une enceinte ou Siri : non, et la pause est proposée', async () => {
    printing();
    for (const place of ['enceinte', 'telephone'] as const) {
      expect(await said('imprimante_annuler', {}, '', { place, noCard: true })).toBe(
        'Échec : annuler une impression se fait sur le PC ou dans Jarvis sur le téléphone, avec ton accord. D’ici, je peux la mettre en pause : dis « mets l’impression en pause ».',
      );
    }
    expect(cards).toEqual([]);
    expect(orders()).toEqual([]);
  });

  it('refusée par l’imprimante, ou coupée en route', async () => {
    printing();
    const real = fake.fetch;
    fake.fetch = async (input, init) => (init?.method === 'POST' ? new Response('non', { status: 400 }) : real(input, init));
    expect(await said('imprimante_pause')).toBe('Échec : l’imprimante a refusé la pause, l’impression continue.');
    let reads = 0;
    fake.fetch = async (input, init) => {
      if (init?.method === 'POST' || (reads += 1) > 1) throw new Error('coupé');
      return real(input, init);
    };
    expect(await said('imprimante_pause')).toMatch(/l’imprimante ne répond pas .* arrête-la à la main/);
  });
});

describe('imprimante : photo', () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  beforeEach(() => {
    fake.cameras = [{ name: 'plateau', snapshot_url: '/webcam/?action=snapshot' }];
    fake.picture = jpeg;
  });

  it('sur le PC : enregistrée, ouverte', async () => {
    expect(await said('imprimante_photo', {}, 'montre-moi l’imprimante')).toMatch(/Je l’ai ouverte sur l’écran du PC\. Fichier : .*imprimante-.*\.jpg$/);
    expect(existsSync(opened[0]!)).toBe(true);
  });

  it('sur le téléphone : demandée du PC, ou depuis le téléphone', async () => {
    expect(await said('imprimante_photo', {}, 'envoie-moi une photo de l’impression sur mon tel')).toMatch(/envoyée sur « iPhone »/);
    expect(sent).toHaveLength(1);
    expect(await said('imprimante_photo', {}, 'montre-moi l’imprimante', { place: 'telephone' })).toMatch(/^Voici l’imprimante, à l’instant : .*\.jpg$/);
    expect(opened).toEqual([]);
  });

  it('aucune caméra, caméra muette, ou pas une image : rien d’écrit', async () => {
    const before = readdirSync(folder).length;
    fake.picture = null;
    expect(await said('imprimante_photo')).toMatch(/n’a pas donné d’image/);
    fake.picture = new TextEncoder().encode('<html>erreur</html>');
    expect(await said('imprimante_photo')).toMatch(/n’a pas donné d’image/);
    fake.cameras = [];
    expect(await said('imprimante_photo')).toMatch(/aucune caméra n’est réglée/);
    expect(readdirSync(folder)).toHaveLength(before);
  });
});
