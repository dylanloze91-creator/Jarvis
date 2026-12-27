import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolManager, defineTool, parseSettings, type AuditEntry, type RiskLevel } from '@jarvis/core';
import { z } from 'zod';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { adresseImprimante } from '../atelier/atelierPC.js';
import { printerClient } from '../imprimante/port.js';
import { MesModeles, modelesDejaCharges, ecouterJournal, reglagesDeDepart } from './depart.js';
import { ESSAI_APP_ID, ESSAI_NOM, ESSAI_SERVER_PORTS, dossierDe, essai, lireEssai } from './edition.js';
import { REFUS_ESSAI, garderOutils, permisEnEssai } from './garde.js';
import { FICHIER_PORTE, PorteEssai, jouerTour, type PorteDeps } from './porte.js';
import { reglagesDepuisLive, reglagesEssai } from './reglages.js';

let racine = '';
beforeEach(() => {
  racine = mkdtempSync(join(tmpdir(), 'jarvis-essai-'));
});
afterEach(() => {
  rmSync(racine, { recursive: true, force: true });
});

describe('édition', () => {
  it('sans rien demander, c’est la Live : aucun dossier ne change', () => {
    expect(essai).toBeNull();
    expect(lireEssai({}, false)).toBeNull();
    expect(lireEssai({ JARVIS_ESSAI: '0', JARVIS_ESSAI_DIR: racine }, false)).toBeNull();
    expect(dossierDe('atelier', 'habituel')).toBe('habituel');
  });

  it('celui du code et l’installé ont chacun leur dossier', () => {
    const code = lireEssai({ JARVIS_ESSAI: '1', JARVIS_ESSAI_SANS_FENETRE: '1' }, false);
    const installe = lireEssai({}, true);
    expect(code?.sansFenetre).toBe(true);
    expect(installe?.sansFenetre).toBe(false);
    expect(code?.racine).not.toBe(installe?.racine);
  });

  it('refuse un dossier sous AppData\\Roaming, là où vit la Live', () => {
    expect(() => lireEssai({ JARVIS_ESSAI: '1', JARVIS_ESSAI_DIR: join(racine, 'AppData', 'Roaming', '@jarvis', 'desktop') }, false)).toThrow('refusé');
  });

  it('n’a pas les ports des serveurs de la Live', () => {
    expect(Object.values(ESSAI_SERVER_PORTS)).not.toContain(11435);
    expect(Object.values(ESSAI_SERVER_PORTS)).not.toContain(11436);
  });

  it('les dossiers sont posés avant tout le reste du programme', () => {
    const index = readFileSync(resolve(__dirname, '../index.ts'), 'utf8');
    expect(index.match(/^import .*$/m)?.[0]).toBe("import './essai/boot.js';");
  });

  it('le catalogue n’est pas construit au chargement (il se sert de services déclarés plus bas)', () => {
    const index = readFileSync(resolve(__dirname, '../index.ts'), 'utf8');
    expect(index).not.toMatch(/^(?:let|const) \w+[^=\n]* = buildTools\(\)/m);
  });
});

describe('installateur', () => {
  it('a son nom, son identifiant et aucune adresse de mise à jour', () => {
    const config = createRequire(import.meta.url)('../../../scripts/essai-builder.cjs');
    expect(config).toMatchObject({ appId: ESSAI_APP_ID, productName: ESSAI_NOM, publish: null, extraMetadata: { jarvisEssai: true, name: 'jarvis-test-equipe' } });
    expect(config.nsis).toMatchObject({ shortcutName: ESSAI_NOM, runAfterFinish: false, perMachine: false });
    const live = readFileSync(resolve(__dirname, '../../../electron-builder.yml'), 'utf8');
    expect(live).toContain('appId: com.thedexios.jarvis\n'.trim());
    expect(live).not.toContain(ESSAI_NOM);
  });
});

describe('réglages', () => {
  const live = {
    provider: 'ollama',
    model: 'petit',
    searchApiKey: 'cle-secrete',
    apiKey: 'cle-secrete',
    spotifyClientId: 'compte',
    googleClientId: 'compte',
    homeLocation: { label: 'Quelque part', latitude: 1, longitude: 2 },
    launchAtLogin: true,
    voice: { enabled: true, microphoneId: 'micro' },
    orchestra: { enabled: true, brain: 'petit', teams: {}, cartes: 'separees', trieurDataDir: 'C:\\dev\\jarvis-data\\trieur', teamValidation: true },
    images: { enabled: true },
    developer: { enabled: true, repoPath: 'C:\\dev\\Jarvis' },
  };

  it('reprend les modèles, jamais une clé, un compte, un lieu ni un appareil', async () => {
    mkdirSync(join(racine, '@jarvis', 'desktop'), { recursive: true });
    writeFileSync(join(racine, '@jarvis', 'desktop', 'settings.json'), JSON.stringify(live));
    const repris = await reglagesDeDepart(racine);
    expect(repris).toMatchObject({ provider: 'ollama', model: 'petit', orchestra: { brain: 'petit', cartes: 'separees' } });
    expect(JSON.stringify(repris)).not.toMatch(/cle-secrete|compte|Quelque part|micro"/);
  });

  it('réglages de la Live illisibles : le dit, au lieu d’inventer des défauts', async () => {
    expect(await reglagesDeDepart(join(racine, 'absent'))).toBeNull();
  });

  it('coupe ce qui est à la Live, même si on le rallume', () => {
    const cadre = reglagesEssai(parseSettings({ ...live, printer: { enabled: true, baseUrl: 'http://192.168.1.9' } }), racine);
    expect(cadre.voice.enabled).toBe(false);
    expect(cadre.launchAtLogin).toBe(false);
    expect(cadre.spotifyClientId + cadre.googleClientId).toBe('');
    expect(cadre.localLearning.enabled).toBe(false);
    // `printer` absent donnerait l'adresse par défaut de l'imprimante à l'atelier 3D.
    expect(adresseImprimante(cadre.printer, true)).toBeNull();
    expect(adresseImprimante(reglagesEssai(parseSettings({}), racine).printer, true)).toBeNull();
    expect(printerClient(cadre.printer)).toBeNull();
    expect(cadre.orchestra?.trieurDataDir).toBeUndefined();
    expect(cadre.developer.repoPath).toBe('');
    expect(cadre.developer.worktreeRoot).toBe(join(racine, 'taches'));
    expect(cadre.images?.outputRoot).toBe(join(racine, 'images'));
    expect(reglagesEssai(cadre, racine)).toEqual(cadre);
  });

  it('sans chef d’orchestre ni images, n’en ajoute pas', () => {
    const cadre = reglagesEssai(reglagesDepuisLive({}), racine);
    expect(cadre.orchestra).toBeUndefined();
    expect(cadre.images).toBeUndefined();
  });
});

describe('garde-fou', () => {
  it.each([
    'spotify_play', 'pc_volume', 'pc_alimentation', 'open_application', 'close_application', 'run_command', 'lumieres_regler', 'imprimante_lancer',
    'rover_move', 'rover_stop', 'siteblock_set_blocking', 'presse_papiers_lire', 'presse_papiers_copier', 'take_screenshot', 'generer_image', 'page_ouvrir',
    'fichier_ouvrir', 'telephone_envoyer', 'google_gmail_send', 'un_outil_nouveau',
  ])('arrête %s', (nom) => {
    expect(permisEnEssai(nom, {}, racine)).toBe(false);
  });

  it.each(['web_search', 'get_current_time', 'taches_ajouter', 'rappels_creer', 'carnet_ecrire', 'memoire_retenir', 'cao_creer_piece', 'read_file'])('laisse %s', (nom) => {
    expect(permisEnEssai(nom, {}, racine)).toBe(true);
  });

  it('n’écrit des fichiers que dans le dossier d’essai', () => {
    expect(permisEnEssai('fichier_ecrire', { nom: 'a.txt', dossier: 'Bureau', contenu: 'x' }, racine)).toBe(true);
    expect(permisEnEssai('move_file', { source: join(racine, 'a'), destination: join(racine, 'b') }, racine)).toBe(true);
    expect(permisEnEssai('delete_file', { path: 'package.json' }, racine)).toBe(false);
    expect(permisEnEssai('move_file', { source: join(racine, 'a'), destination: 'src2' }, racine)).toBe(false);
    for (const chemin of [join(tmpdir(), 'ailleurs.txt'), '..\\..\\x', '~/x', '%USERPROFILE%\\x', 'C:\\Users\\x', `${racine}-voisin/x`]) {
      expect(permisEnEssai('delete_file', { path: chemin }, racine), chemin).toBe(false);
    }
  });

  const outil = (name: string, risk: RiskLevel, execute: () => void) =>
    defineTool({ name, description: name, risk, schema: z.object({}), execute: async () => (execute(), { ok: true, content: 'fait' }) });

  it('refuse avant la carte, sans rien exécuter, et laisse passer le reste', async () => {
    const fait = vi.fn();
    const outils = garderOutils(new ToolManager().registerAll([outil('run_command', 'confirm', fait), outil('taches_ajouter', 'safe', fait)]), racine);
    const requestConfirmation = vi.fn(async () => true);
    const refuse = await outils.execute({ id: '1', name: 'run_command', arguments: {} }, { requestConfirmation });
    expect(refuse).toMatchObject({ status: 'error', content: REFUS_ESSAI });
    expect(requestConfirmation).not.toHaveBeenCalled();
    expect(fait).not.toHaveBeenCalled();
    expect(await outils.get('run_command')!.run({}, { requestConfirmation })).toMatchObject({ ok: false });
    expect(fait).not.toHaveBeenCalled();
    expect(await outils.execute({ id: '2', name: 'taches_ajouter', arguments: {} }, { requestConfirmation })).toMatchObject({ status: 'ok' });
    expect(fait).toHaveBeenCalledTimes(1);
  });
});

describe('porte', () => {
  const entree = (toolName: string, resultSummary: string): AuditEntry => ({
    id: toolName, timestamp: 0, toolName, arguments: { a: 1 }, decision: 'auto', status: 'ok', resultSummary, durationMs: 5,
  });

  function monter(tour: (dire: (event: ChatEvent) => void, input: SendChatInput) => void | Promise<void>) {
    const journal = { append: vi.fn(async (_entree: AuditEntry) => undefined) };
    const ecrit = journal.append;
    const surOutil = ecouterJournal(journal);
    const respondConfirmation = vi.fn();
    const recus: SendChatInput[] = [];
    let arreter: (() => void) | undefined;
    const deps: PorteDeps = {
      chat: {
        send: async (sender, input) => {
          recus.push(input);
          await Promise.race([
            tour((event) => (sender as { send(c: string, e: ChatEvent): void }).send('x', event), input),
            new Promise<void>((ok) => (arreter = ok)),
          ]);
        },
        respondConfirmation,
        cancel: () => arreter?.(),
      },
      surOutil,
      demonstration: () => false,
      nouvelleDiscussion: vi.fn(async () => undefined),
      etat: () => ({ version: 'x' }),
      quitter: vi.fn(),
    };
    return { deps, journal, ecrit, respondConfirmation, recus };
  }

  const fin = (texte: string): ChatEvent =>
    ({ type: 'done', conversationId: 'c1', messages: [{ id: 'u', role: 'user', content: 'x' }, { id: 'a', role: 'assistant', content: texte }] }) as unknown as ChatEvent;

  it('rend la réponse gardée, l’équipe, les outils avec leurs arguments et le premier mot', async () => {
    let montre = 0;
    const { deps, journal, ecrit } = monter(async (dire) => {
      dire({ type: 'route', team: 'pc', label: 'PC', model: 'm', how: 'cerveau' });
      dire({ type: 'delta', text: 'Je passe la main…', notice: true });
      montre = 700;
      await journal.append(entree('pc_volume', REFUS_ESSAI));
      await journal.append(entree('get_current_time', 'midi'));
      dire({ type: 'delta', text: 'brouillon' });
      montre = 900;
      dire(fin('Réponse corrigée.'));
    });
    const tour = await jouerTour({ ...deps, now: () => montre }, { jeton: '', type: 'dire', texte: 'x' }, null);
    expect(tour).toMatchObject({ ok: true, reponse: 'Réponse corrigée.', conversation: 'c1', premierMotMs: 700, dureeMs: 900, annonces: ['Je passe la main…'] });
    expect(tour.equipes).toEqual([{ equipe: 'pc', nom: 'PC', modele: 'm', comment: 'cerveau' }]);
    expect(tour.outils).toMatchObject([{ nom: 'pc_volume', arguments: { a: 1 }, interdit: true }, { nom: 'get_current_time' }]);
    expect(tour.outils[1]).not.toHaveProperty('interdit');
    expect(ecrit).toHaveBeenCalledTimes(2);
    await journal.append(entree('apres', 'x'));
    expect(tour.outils).toHaveLength(2);
  });

  it('refuse les cartes, sauf si on demande de les accepter', async () => {
    const { deps, respondConfirmation } = monter((dire) => dire({ type: 'confirm', requestId: 'r', toolName: 'create_folder', details: 'd' }));
    await jouerTour(deps, { jeton: '', type: 'dire', texte: 'x' }, null);
    expect(respondConfirmation).toHaveBeenLastCalledWith('r', false);
    await jouerTour(deps, { jeton: '', type: 'dire', texte: 'x', accepter: true }, null);
    expect(respondConfirmation).toHaveBeenLastCalledWith('r', true);
  });

  it('un tour trop long est arrêté et dit ; une réponse vide n’est jamais une réussite', async () => {
    const long = monter(() => new Promise(() => undefined));
    expect(await jouerTour(long.deps, { jeton: '', type: 'dire', texte: 'x', delaiMs: 1_000 }, null)).toMatchObject({ ok: false, erreur: expect.stringContaining('1 s') });
    const vide = monter(() => undefined);
    expect(await jouerTour(vide.deps, { jeton: '', type: 'dire', texte: 'x' }, null)).toMatchObject({ ok: false, reponse: '' });
  });

  it('le modèle de démonstration n’est jamais une réussite, et rien ne lui est envoyé', async () => {
    const { deps, recus } = monter((dire) => dire(fin('Bonjour !')));
    const tour = await jouerTour({ ...deps, demonstration: () => true }, { jeton: '', type: 'dire', texte: 'x' }, null);
    expect(tour).toMatchObject({ ok: false, erreur: expect.stringContaining('démonstration') });
    expect(recus).toHaveLength(0);
  });

  it('demande le jeton, garde la discussion, en ouvre une neuve sur demande', async () => {
    const { deps, recus } = monter((dire) => dire(fin('ok')));
    const porte = new PorteEssai(racine, deps);
    await porte.ouvrir();
    const { chemin, jeton } = JSON.parse(readFileSync(join(racine, FICHIER_PORTE), 'utf8')) as { chemin: string; jeton: string };
    const demander = (message: object): Promise<Record<string, unknown>> =>
      new Promise((ok, ko) => {
        let recu = '';
        const socket = connect(chemin, () => socket.write(`${JSON.stringify(message)}\n`));
        socket.on('data', (morceau) => (recu += morceau.toString()));
        socket.on('error', ko);
        socket.on('close', () => ok(JSON.parse(recu) as Record<string, unknown>));
      });
    try {
      expect(await demander({ type: 'dire', texte: 'x' })).toMatchObject({ ok: false, erreur: 'Jeton refusé.' });
      expect(await demander({ type: 'dire', texte: 'x', jeton: 'f'.repeat(jeton.length) })).toMatchObject({ ok: false });
      expect(recus).toHaveLength(0);
      expect(await demander({ type: 'etat', jeton })).toMatchObject({ ok: true, version: 'x' });
      expect(await demander({ type: 'dire', texte: 'un', jeton, lieu: 'enceinte', voix: true })).toMatchObject({ ok: true, reponse: 'ok' });
      await demander({ type: 'dire', texte: 'deux', jeton });
      await demander({ type: 'dire', texte: 'trois', jeton, nouvelle: true });
      expect(recus.map((input) => input.conversationId)).toEqual([null, 'c1', null]);
      expect(recus[0]).toMatchObject({ source: 'voice', place: { kind: 'enceinte' } });
      expect(deps.nouvelleDiscussion).toHaveBeenCalledTimes(1);
    } finally {
      porte.fermer();
    }
  });
});

describe('modèles des autres', () => {
  it('ne compte pour siens que ceux apparus pendant un de ses tours', async () => {
    let charges = ['live'];
    const miens = new MesModeles(async () => new Set(charges));
    expect(miens.aUnAutre('live')).toBe(true);
    await miens.avantTour();
    charges = ['live', 'essai'];
    await miens.apresTour();
    expect([miens.aUnAutre('live'), miens.aUnAutre('essai')]).toEqual([true, false]);
    charges = ['live'];
    await miens.avantTour();
    charges = ['live', 'essai'];
    await miens.avantTour();
    expect(miens.aUnAutre('essai')).toBe(true);
  });

  it('note ceux qui étaient déjà chargés ; serveur éteint : aucun', async () => {
    const lit = vi.fn(async () => new Response(JSON.stringify({ models: [{ name: 'a' }, {}] })));
    expect(await modelesDejaCharges('', lit as unknown as typeof fetch)).toEqual(new Set(['a']));
    expect(await modelesDejaCharges('', (async () => { throw new Error('éteint'); }) as unknown as typeof fetch)).toEqual(new Set());
  });
});
