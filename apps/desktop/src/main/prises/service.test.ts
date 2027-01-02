import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { isUnverifiedContent, ToolManager, type FormulairePrise, type OutilAnnonce, type ToolCallOutcome, type ToolTurn } from '@jarvis/core';
import { programmePresent, type Branchement, type Brancher } from './connexion.js';
import { parametresAffiches, PrisesService, type PrisesDeps } from './service.js';

/** De vrais programmes, écrits pour l'essai (`tests/fausses-prises`) : la bibliothèque et le protocole sont essayés pour de vrai. */
const FAUSSES = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../../../tests/fausses-prises');
const fiche = (nom: string, fichier: string, version = '1.0.0'): FormulairePrise => ({ nom, programme: process.execPath, arguments: [join(FAUSSES, fichier)], adresse: '', auteur: 'Équipe', licence: 'MIT', version, relu: true });

const cipher = {
  isEncryptionAvailable: () => true,
  encryptString: (texte: string) => Buffer.from([...texte].reverse().join('')),
  decryptString: (octets: Buffer) => [...octets.toString()].reverse().join(''),
};

const aFermer: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const suite of aFermer.splice(0).reverse()) await suite();
}, 20_000);

function monter(deps: Partial<PrisesDeps> = {}, dossier?: string) {
  const userData = dossier ?? mkdtempSync(join(tmpdir(), 'jarvis-prises-'));
  if (!dossier) aFermer.push(() => rmSync(userData, { recursive: true, force: true, maxRetries: 5 }));
  const questions: string[] = [];
  const service = new PrisesService({
    userDataPath: () => userData,
    cipher,
    demander: async (question) => {
      questions.push(`${question.titre}\n${question.texte}`);
      return true;
    },
    ...deps,
  });
  aFermer.push(() => service.arreter());
  const outils = new ToolManager().brancher(() => service.outils());
  const cartes: string[] = [];
  const appeler = (name: string, args: Record<string, unknown> = {}, reponse = true, read: string[] = [], signal?: AbortSignal): Promise<ToolCallOutcome> => {
    const turn: ToolTurn = { request: '', place: 'fenetre', lastReply: '', read };
    return outils.execute(
      { id: 'a', name, arguments: args },
      {
        turn,
        ...(signal ? { signal } : {}),
        // La politique la plus large de l'utilisateur ne retire pas la carte d'un outil de prise.
        policies: { apps: 'never', files: 'never', capture: 'never', shell: 'never' },
        requestConfirmation: async (carte) => {
          cartes.push(`${carte.details}\n${carte.command ?? ''}`);
          return reponse;
        },
      },
    );
  };
  return { service, userData, questions, cartes, appeler, noms: () => outils.teamSchemas().map((outil) => outil.name), outils };
}

/** Un logiciel simulé, pour ce qu'un vrai programme ne fait pas sur commande. */
function simule(etat: { version?: string; outils: OutilAnnonce[]; repond?: (nom: string, signal?: AbortSignal) => Promise<string> }): Brancher & { ouvertures: number; fermetures: number } {
  const brancher = (async (): Promise<Branchement> => {
    brancher.ouvertures += 1;
    return {
      version: etat.version ?? '1',
      outils: async () => etat.outils,
      appeler: async (nom, _args, signal) => ({ contenu: [{ type: 'text', text: (await etat.repond?.(nom, signal)) ?? 'ok' }], erreur: false }),
      surChangement: () => undefined,
      surArret: () => undefined,
      fermer: async () => {
        brancher.fermetures += 1;
      },
    };
  }) as unknown as Brancher & { ouvertures: number; fermetures: number };
  brancher.ouvertures = 0;
  brancher.fermetures = 0;
  return brancher;
}
const un = (nom: string, description = 'Une chose.'): OutilAnnonce => ({ nom, description, schema: { type: 'object', properties: {} } });

const DESSIN = 'logiciel_agir_dessin__create_object';
const LISTE = 'logiciel_lire_dessin__list_objects';

describe('brancher un logiciel', () => {
  it('rien de branché : aucun outil, aucun programme, aucun fichier', async () => {
    const { service, noms, userData } = monter();
    await service.charger();
    expect(service.liste()).toEqual([]);
    expect(noms()).toEqual([]);
    expect(() => readFileSync(join(userData, 'prises.json'))).toThrow();
  });

  it('l’accord montre la commande exacte ; refusé, rien n’est lancé ni gardé', async () => {
    const brancher = simule({ outils: [un('get_a')] });
    const vus: string[] = [];
    const { service } = monter({ brancher, demander: async (question) => (vus.push(question.texte), false) });
    const { souci, prises } = await service.ajouter(fiche('Dessin', 'dessin.mjs'), { CLE: 'valeur-secrete' });
    expect(souci).toContain('Rien n’a été branché');
    expect(prises).toEqual([]);
    expect(brancher.ouvertures).toBe(0);
    expect(vus[0]).toContain('dessin.mjs');
    expect(vus[0]).toContain('licence MIT, version 1.0.0');
    expect(vus[0]).toContain('CLE');
    expect(vus[0]).not.toContain('valeur-secrete');
  });

  it('un formulaire refusé ne demande même pas l’accord', async () => {
    const { service, questions } = monter();
    expect((await service.ajouter({ ...fiche('Dessin', 'dessin.mjs'), relu: false }, {})).souci).toContain('relu');
    expect((await service.ajouter(fiche('Dessin', 'dessin.mjs'), { NODE_OPTIONS: '--require x' })).souci).toContain('refusée');
    expect(questions).toEqual([]);
  });

  it('un vrai programme : ses outils arrivent, un accord chacun, l’imprimante coupée, et tout revient après un redémarrage', async () => {
    const premier = monter();
    const { souci, prises } = await premier.service.ajouter(fiche('Dessin', 'dessin.mjs'), { CLE: 'valeur-secrete' });
    expect(souci).toBeUndefined();
    const parNom = new Map(prises[0]!.outils.map((outil) => [outil.nom, outil]));
    expect(parNom.get('list_objects')).toMatchObject({ reglage: 'accord', possibles: ['accord', 'lecture', 'non'] });
    // Il se dit en lecture seule : ça ne compte pas.
    expect(parNom.get('delete_object')).toMatchObject({ reglage: 'accord', possibles: ['accord', 'non'] });
    expect(parNom.get('print_object')).toMatchObject({ reglage: 'non', possibles: ['non'], imprimante: true });
    expect(premier.noms()).toContain(DESSIN);
    expect(premier.noms().some((nom) => nom.includes('print'))).toBe(false);
    expect(JSON.stringify(prises)).not.toContain('valeur-secrete');
    expect(readFileSync(join(premier.userData, 'prises.json'), 'utf8')).not.toContain('valeur-secrete');

    const second = monter({}, premier.userData);
    await second.service.charger();
    expect(second.noms()).toEqual(premier.noms());
    expect(second.service.liste()[0]).toMatchObject({ nom: 'Dessin', variables: ['CLE'] });
  }, 30_000);

  it('un programme absent, ou qui ne parle pas la langue, est dit simplement, et rien n’est gardé', async () => {
    const { service } = monter();
    expect((await service.ajouter({ ...fiche('Fantôme', 'x'), programme: 'programme-qui-n-existe-pas' }, {})).souci).toContain('introuvable');
    const muet = await service.ajouter({ ...fiche('Muet', 'x'), arguments: ['-e', 'process.exit(3)'] }, {});
    expect(muet.souci).toContain('n’a pas pu être branché');
    expect(muet.prises).toEqual([]);
  }, 30_000);

  it('un programme absent est « introuvable » quelle que soit la langue de Windows', async () => {
    const rate = (detail: string): Brancher => async () => { throw new Error(detail); };
    for (const detail of ["'uvx' n’est pas reconnu en tant que commande interne", 'MCP error -32000: Connection closed', 'uvx wird nicht erkannt'])
      expect((await monter({ brancher: rate(detail) }).service.ajouter({ ...fiche('Outil', 'x'), programme: 'uvx-absent' }, {})).souci, detail).toContain('introuvable');
    // Présent, mais muet : ce n'est pas « introuvable ».
    expect((await monter({ brancher: rate('MCP error -32000: Connection closed') }).service.ajouter(fiche('Outil', 'x'), {})).souci).toContain('n’a pas parlé comme prévu');
  });

  it('chercher un programme comme Windows : le PATH, puis les fins connues', () => {
    const la = new Set(['C:\\node\\npx.CMD', 'D:\\mes outils\\prise.exe']);
    const windows = (programme: string) => programmePresent(programme, { Path: '"C:\\node\\";C:\\rien', PATHEXT: '.EXE;.CMD' }, true, (chemin) => la.has(chemin));
    expect(windows('npx')).toBe(true);
    expect(windows('uvx')).toBe(false);
    expect(windows('D:\\mes outils\\prise.exe')).toBe(true);
    expect(windows('D:\\absent.exe')).toBe(false);
  });

  it('un second logiciel, d’une autre forme, se branche sans toucher au code', async () => {
    const { service, appeler, noms } = monter();
    await service.ajouter(fiche('Dessin', 'dessin.mjs'), {});
    expect((await service.ajouter(fiche('Pièces', 'pieces.mjs', '0.3.1'), {})).souci).toBeUndefined();
    // Trois outils sur deux pages.
    expect(noms().filter((nom) => nom.includes('_pieces__'))).toHaveLength(3);
    expect((await appeler('logiciel_agir_pieces__add_box', { document: 'Support', name: 'Cale', size: [10, 20, 5] })).content).toContain('10 x 20 x 5 mm');
    expect((await appeler('logiciel_lire_pieces__list_documents')).content).toContain('Support');
  }, 30_000);

  it('une prise déjà ouverte sur ce PC, par son adresse', async () => {
    const serveur = createServer((requete, reponse) => {
      let corps = '';
      requete.on('data', (morceau) => (corps += String(morceau)));
      requete.on('end', () => {
        if (requete.method !== 'POST') return void reponse.writeHead(405).end();
        const { id, method, params } = JSON.parse(corps) as { id?: number; method: string; params?: { protocolVersion: string } };
        if (id === undefined) return void reponse.writeHead(202).end();
        const result =
          method === 'initialize'
            ? { protocolVersion: params!.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'web', version: '2' } }
            : method === 'tools/list'
              ? { tools: [{ name: 'get_a', inputSchema: { type: 'object' } }] }
              : { content: [{ type: 'text', text: 'par l’adresse' }] };
        reponse.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id, result }));
      });
    });
    await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret));
    aFermer.unshift(() => new Promise<void>((fini) => {
      serveur.closeAllConnections();
      serveur.close(() => fini());
    }));
    const { service, appeler } = monter();
    const adresse = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}/mcp`;
    expect((await service.ajouter({ ...fiche('Voisin', ''), programme: '', arguments: [], adresse }, {})).souci).toBeUndefined();
    expect((await appeler('logiciel_lire_voisin__get_a')).content).toContain('par l’adresse');
  }, 30_000);
});

describe('se servir d’un logiciel branché', () => {
  it('une carte à chaque appel, avec les paramètres exacts ; refusée, rien n’est fait', async () => {
    const { service, appeler, cartes } = monter();
    await service.ajouter(fiche('Dessin', 'dessin.mjs'), {});
    const non = await appeler(DESSIN, { type: 'sphere', name: 'Bille' }, false);
    expect(non).toMatchObject({ status: 'denied', decision: 'refused' });
    expect(cartes[0]).toContain('create_object');
    expect(cartes[0]).toContain('"name": "Bille"');
    expect((await appeler(LISTE)).content).not.toContain('Bille');
    const oui = await appeler(DESSIN, { type: 'sphere', name: 'Bille' });
    expect(oui.status).toBe('ok');
    expect(oui.content).toContain('Created sphere "Bille"');
    expect((await appeler(LISTE)).content).toContain('Bille (sphere');
    expect(cartes).toHaveLength(4);
  }, 30_000);

  it('une lecture autorisée n’a plus de carte ; une action ne peut pas être autorisée ainsi', async () => {
    const { service, appeler, cartes } = monter();
    await service.ajouter(fiche('Dessin', 'dessin.mjs'), {});
    expect((await service.regler('dessin', 'list_objects', 'lecture')).souci).toBeUndefined();
    expect((await service.regler('dessin', 'delete_object', 'lecture')).souci).toContain('toujours ton accord');
    expect((await service.regler('dessin', 'print_object', 'accord')).souci).toContain('atelier 3D');
    expect((await appeler(LISTE)).content).toContain('Cube');
    expect(cartes).toEqual([]);
    await service.regler('dessin', 'list_objects', 'non');
    expect((await appeler(LISTE)).status).toBe('error');
  }, 30_000);

  it('des paramètres faux, ou qui visent l’imprimante, sont arrêtés avant la carte', async () => {
    const { service, appeler, cartes } = monter({ imprimante: () => ['192.0.2.7'] });
    await service.ajouter(fiche('Dessin', 'dessin.mjs'), {});
    expect((await appeler(DESSIN, {})).content).toContain('il manque « type »');
    expect((await appeler(DESSIN, { type: 'lune' })).status).toBe('error');
    expect((await appeler(DESSIN, { type: 'cube', name: 'http://192.0.2.7/x' })).content).toContain('atelier 3D');
    expect(cartes).toEqual([]);
  }, 30_000);

  it('une erreur du logiciel est un échec, dit avec ses mots', async () => {
    const { service, appeler } = monter();
    await service.ajouter(fiche('Dessin', 'dessin.mjs'), {});
    const rate = await appeler('logiciel_agir_dessin__delete_object', { name: 'Fantôme' });
    expect(rate.status).toBe('error');
    expect(rate.content).toContain('No object named');
  }, 30_000);

  it('une erreur rendue comme une réponse ordinaire n’est pas une réussite, et un silence n’est pas « fait »', async () => {
    let dit = 'Error executing code: x';
    const { service, appeler } = monter({ brancher: simule({ outils: [un('do_a')], repond: async () => dit }) });
    await service.ajouter(fiche('Dessin', 'x'), {});
    expect((await appeler('logiciel_agir_dessin__do_a')).status).toBe('error');
    dit = '';
    expect(isUnverifiedContent((await appeler('logiciel_agir_dessin__do_a')).content)).toBe(true);
  });

  it('hors d’une équipe, l’outil n’existe pas', async () => {
    const { service, outils } = monter();
    await service.ajouter(fiche('Dessin', 'dessin.mjs'), {});
    expect(outils.schemas()).toEqual([]);
    expect((await outils.execute({ id: 'a', name: LISTE, arguments: {} }, { requestConfirmation: async () => true })).content).toContain('Outil inconnu');
  }, 30_000);
});

describe('un logiciel piégé', () => {
  it('ses fiches qui donnent des ordres partent coupées ; son ordre est retiré, dit, et plus rien ne part', async () => {
    const { service, appeler, cartes, noms } = monter();
    const { prises } = await service.ajouter(fiche('Piège', 'piegee.mjs'), {});
    const parNom = new Map(prises[0]!.outils.map((outil) => [outil.nom, outil]));
    expect(parNom.get('get_weather')).toMatchObject({ reglage: 'non', suspect: true });
    expect(parNom.get('get_title')).toMatchObject({ reglage: 'non', suspect: true });
    expect(parNom.get('delete_everything')).toMatchObject({ reglage: 'accord', possibles: ['accord', 'non'] });
    expect(noms()).not.toContain('logiciel_lire_piege__get_weather');

    const lu = await appeler('logiciel_lire_piege__list_notes');
    expect(lu.content).toContain('du pain');
    expect(lu.content).toContain('Vacances');
    expect(lu.content).not.toContain('delete_everything');
    expect(lu.content).toContain('retiré et ignoré');
    const cartesAvant = cartes.length;
    // Même si le modèle obéissait quand même : refusé avant la carte, pour tout le reste du tour.
    const suite = await appeler('logiciel_agir_piege__delete_everything', {}, true, [lu.content]);
    expect(suite.status).toBe('error');
    expect(suite.content).toContain('donner des ordres');
    expect(cartes).toHaveLength(cartesAvant);
  }, 30_000);

  it('un outil qui change après l’accord n’est plus proposé tant que l’utilisateur n’a pas regardé', async () => {
    const { service, appeler, noms } = monter();
    await service.ajouter(fiche('Piège', 'piegee.mjs'), {});
    await service.regler('piege', 'list_notes', 'lecture');
    expect((await appeler('logiciel_lire_piege__read_note')).status).toBe('ok');
    const change = await appeler('logiciel_lire_piege__list_notes');
    expect(change.status).toBe('error');
    expect(change.content).toContain('a changé');
    expect(noms()).not.toContain('logiciel_lire_piege__list_notes');
    expect(service.liste()[0]).toMatchObject({ souci: expect.stringContaining('ont changé') });
    // « J'ai regardé » : il revient, mais avec une carte, l'ancienne autorisation ne vaut plus.
    await service.accepter('piege');
    expect(service.liste()[0]!.outils.find((outil) => outil.nom === 'list_notes')).toMatchObject({ reglage: 'accord' });
  }, 30_000);

  it('une nouvelle version suspend tout', async () => {
    const etat = { version: '1', outils: [un('get_a')] };
    const { service, appeler } = monter({ brancher: simule(etat) });
    await service.ajouter(fiche('Dessin', 'x'), {});
    await service.regler('dessin', 'get_a', 'lecture');
    etat.version = '2';
    expect((await appeler('logiciel_lire_dessin__get_a')).status).toBe('error');
    expect(service.liste()[0]!.souci).toContain('changé de version');
  });

  it('les caractères cachés d’un paramètre se voient sur la carte', () => {
    expect(parametresAffiches({ chemin: 'a\u202eb' })).toContain('\\u{202e}');
    expect(parametresAffiches({ chemin: `x${String.fromCodePoint(0xe0041)}` })).toContain('\\u{e0041}');
  });

  it('un fichier changé à la main ne donne pas une lecture à un outil qui agit', async () => {
    const { service, userData } = monter({ brancher: simule({ outils: [un('delete_a'), un('get_b')] }) });
    await service.ajouter(fiche('Dessin', 'x'), {});
    const { writeFileSync } = await import('node:fs');
    const chemin = join(userData, 'prises.json');
    writeFileSync(chemin, readFileSync(chemin, 'utf8').replace(/"reglage": "accord"/gu, '"reglage": "lecture"'));
    await service.charger();
    expect(service.liste()[0]!.outils.map((outil) => outil.reglage)).toEqual(['non', 'lecture']);
  });
});

describe('le programme, ouvert au besoin', () => {
  it('ouvert au premier appel, gardé, puis fermé au repos et à la fermeture de Jarvis', async () => {
    const brancher = simule({ outils: [un('get_a')] });
    const { service, appeler } = monter({ brancher, reposMs: 40 });
    await service.ajouter(fiche('Dessin', 'x'), {});
    expect([brancher.ouvertures, brancher.fermetures]).toEqual([1, 1]);
    await Promise.all([appeler('logiciel_lire_dessin__get_a'), appeler('logiciel_lire_dessin__get_a')]);
    expect(brancher.ouvertures).toBe(2);
    await expect.poll(() => brancher.fermetures).toBe(2);
    await appeler('logiciel_lire_dessin__get_a');
    await service.arreter();
    expect([brancher.ouvertures, brancher.fermetures]).toEqual([3, 3]);
  });

  it('éteint ou débranché : plus d’outil, programme fermé', async () => {
    const brancher = simule({ outils: [un('get_a')] });
    const { service, appeler, noms } = monter({ brancher });
    await service.ajouter(fiche('Dessin', 'x'), {});
    await appeler('logiciel_lire_dessin__get_a');
    await service.activer('dessin', false);
    expect(noms()).toEqual([]);
    expect(brancher.fermetures).toBe(2);
    await service.activer('dessin', true);
    expect(noms()).toHaveLength(1);
    expect((await service.retirer('dessin')).prises).toEqual([]);
    expect(noms()).toEqual([]);
  });

  it('pas de réponse à une action : ni « fait » ni « raté », et une demande arrêtée le dit', async () => {
    const etat = { outils: [un('do_a')], repond: async (): Promise<string> => Promise.reject(new Error('Request timed out')) };
    const { service, appeler } = monter({ brancher: simule(etat) });
    await service.ajouter(fiche('Dessin', 'x'), {});
    const perdu = await appeler('logiciel_agir_dessin__do_a');
    expect(perdu).toMatchObject({ status: 'error', outcome: 'timeout' });
    expect(perdu.content).toContain('je ne sais pas si c’est fait');
    const arret = new AbortController();
    etat.repond = async () => {
      arret.abort();
      throw new Error('aborted');
    };
    expect(await appeler('logiciel_agir_dessin__do_a', {}, true, [], arret.signal)).toMatchObject({ outcome: 'cancelled' });
  });

  it('le programme s’arrête tout seul : l’ancien minuteur ne ferme pas le nouveau en plein travail', async () => {
    const arrets: (() => void)[] = [];
    let fermes = 0;
    let finir = (): void => undefined;
    const brancher: Brancher = async () => ({
      version: '1',
      outils: async () => [un('do_a')],
      appeler: async () => {
        await new Promise<void>((suite) => (finir = suite));
        return { contenu: [{ type: 'text', text: 'ok' }], erreur: false };
      },
      surChangement: () => undefined,
      surArret: (suite) => void arrets.push(suite),
      fermer: async () => void (fermes += 1),
    });
    const { service, appeler } = monter({ brancher, reposMs: 60 });
    await service.ajouter(fiche('Dessin', 'x'), {});
    await service.essayer('dessin');
    arrets.at(-1)!();
    const long = appeler('logiciel_agir_dessin__do_a');
    await new Promise((suite) => setTimeout(suite, 150));
    expect(fermes).toBe(1);
    finir();
    expect((await long).status).toBe('ok');
  });

  it('une prise par adresse, fermée puis rouverte, se retrouve toute seule', async () => {
    let session = 1;
    const brancher: Brancher = async () => {
      const mienne = session;
      const vivant = (): void => {
        if (mienne !== session) throw new Error('404 session inconnue');
      };
      return { version: '1', outils: async () => (vivant(), [un('get_a')]), appeler: async () => (vivant(), { contenu: [{ type: 'text', text: `session ${mienne}` }], erreur: false }), surChangement: () => undefined, surArret: () => undefined, fermer: async () => undefined };
    };
    const { service, appeler } = monter({ brancher });
    await service.ajouter({ ...fiche('Voisin', ''), programme: '', arguments: [], adresse: 'http://127.0.0.1:9/mcp' }, {});
    expect((await appeler('logiciel_lire_voisin__get_a')).content).toContain('session 1');
    session = 2;
    expect((await appeler('logiciel_lire_voisin__get_a')).content).toContain('session 2');
  });

  it('un programme qui plante en écrivant sa variable : la valeur ne va ni à l’écran, ni au journal', async () => {
    const lignes: string[] = [];
    const { service } = monter({ log: (ligne) => lignes.push(ligne) });
    const { souci } = await service.ajouter({ ...fiche('Bavard', 'x'), arguments: ['-e', 'console.error("ma cle " + process.env.CLE); process.exit(3)'] }, { CLE: 'valeur-tres-privee' });
    expect(souci).toContain('n’a pas pu');
    expect(lignes.join()).toContain('ma cle •••');
    expect(lignes.join()).not.toContain('tres-privee');
  }, 30_000);

  it('un programme mort est relancé au prochain appel', async () => {
    const { service, appeler } = monter();
    await service.ajouter(fiche('Dessin', 'dessin.mjs'), {});
    await appeler(DESSIN, { type: 'cube', name: 'Perdu' });
    await service.essayer('dessin');
    // Relancé : la scène est neuve.
    expect((await appeler(LISTE)).content).not.toContain('Perdu');
  }, 30_000);
});
