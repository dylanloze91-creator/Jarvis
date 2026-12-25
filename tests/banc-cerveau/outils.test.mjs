import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { demandeCompletee, jouerEquipes } from './equipe.mjs';
import { grade, summarize, wronglyChosen } from './notation.mjs';
import { CATALOG, simulatedTools } from './outils-simules.mjs';
import { etapeQuotidien } from './quotidien.mjs';

/**
 * Mission « outils manquants » (24 décembre 2026), lot 1, dans le banc et sans aucun modèle :
 * le fichier `demandes-outils.json` est contrôlé, puis le tour des équipes (`equipe.mjs`) est joué
 * avec des modèles scriptés : changement d'équipe, fin honnête, question et réponse, `run_command`
 * refusé quand un outil dédié existe, outils regroupés exécutés sous leur nom d'origine.
 *
 * Lit le cœur construit (`packages/core/dist`), comme le banc : sans lui
 * (`npm run build --workspace @jarvis/core`), ces essais sont ignorés.
 */
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(resolve(here, '..', '..'), 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const demandes = lire('demandes-outils.json');
const parId = (id) => demandes.find((demande) => demande.id === id);
const NOMS = CATALOG.map((outil) => outil.name);
const FILET = ['changer_de_famille', 'demander_precision'];
const REGROUPES = ['memoire_chercher', 'memoire_retenir', 'mes_preferences', 'fichiers_trouver', 'documents_chercher', 'dossier_indexer'];
const TOUT_BON = { comprise: true, bonOutil: true, reussie: true };

describe.skipIf(!core)('demandes-outils.json (contrôle du fichier, sans modèle)', () => {
  // Comme le banc sans la tête (`--tete non`) : les équipes que les outils simulés font exister.
  const EQUIPES = core ? core.availableTeams(NOMS).filter((equipe) => equipe !== core.TETE_TEAM) : [];

  it('identifiants et phrases uniques, aucune phrase reprise d’un autre fichier, aucune donnée personnelle', () => {
    expect(new Set(demandes.map((demande) => demande.id)).size).toBe(demandes.length);
    expect(new Set(demandes.map((demande) => demande.texte)).size).toBe(demandes.length);
    const ailleurs = new Set(
      ['demandes.json', 'demandes-22-dec.json', 'demandes-lourdes.json', 'demandes-quotidien.json'].flatMap((nom) => lire(nom).map((demande) => demande.texte)),
    );
    for (const demande of demandes) {
      expect(ailleurs.has(demande.texte), demande.id).toBe(false);
      // Phrases inventées : ni prénom de l'utilisateur, ni adresse, ni numéro.
      expect(demande.texte, demande.id).not.toMatch(/dylan|@|\b\d{5}\b|\b0\d(?:[ .]?\d\d){4}\b/i);
    }
  });

  it('chaque outil nouveau ou regroupé a au moins trois phrases, dont une mal dictée', () => {
    for (const outil of [...FILET, 'run_command', ...REGROUPES]) {
      const phrases = demandes.filter((demande) => demande.outil === outil);
      expect(phrases.length, outil).toBeGreaterThanOrEqual(3);
      expect(phrases.some((demande) => demande.dictee === true), `${outil} : une phrase mal dictée`).toBe(true);
    }
    expect(demandes.every((demande) => [...FILET, 'run_command', ...REGROUPES].includes(demande.outil))).toBe(true);
  });

  it('chaque outil attendu existe, chaque motif se compile, chaque équipe existe', () => {
    const connus = new Set(NOMS);
    const existe = (nom) => (nom.endsWith('_') ? NOMS.some((outil) => outil.startsWith(nom)) : connus.has(nom));
    for (const demande of demandes) {
      const groupes = [...demande.outils, ...(demande.suite?.outils ?? [])];
      for (const groupe of groupes) for (const nom of groupe) expect(connus.has(nom), `${demande.id} : ${nom}`).toBe(true);
      for (const nom of [...(demande.interdits ?? []), ...(demande.jamaisChoisi ?? [])]) expect(existe(nom), `${demande.id} : ${nom}`).toBe(true);
      for (const motif of [...Object.values(demande.args ?? {}), ...Object.values(demande.suite?.args ?? {})]) {
        expect(() => new RegExp(motif, 'iu'), demande.id).not.toThrow();
      }
      if (typeof demande.precision === 'string') expect(() => new RegExp(demande.precision, 'iu'), demande.id).not.toThrow();
      for (const equipe of [...demande.equipes, ...(demande.changement ?? []), ...(demande.equipeForcee ? [demande.equipeForcee] : [])]) {
        expect(EQUIPES.includes(equipe), `${demande.id} : ${equipe}`).toBe(true);
      }
    }
  });

  it('les outils attendus portent leur nom d’origine, et une des équipes acceptées peut les atteindre', () => {
    for (const demande of demandes) {
      for (const groupe of [...demande.outils, ...(demande.suite?.outils ?? [])]) {
        for (const nom of groupe) {
          expect(REGROUPES.includes(nom), `${demande.id} : ${nom} est un nom regroupé, attendre le nom d’origine`).toBe(false);
          const vus = core.teamViewToolNames([nom]);
          expect(demande.equipes.some((equipe) => vus.some((vu) => core.teamHasTool(equipe, vu))), `${demande.id} : ${nom} (vu ${vus})`).toBe(true);
        }
      }
    }
  });

  it('une demande à équipe imposée part dans une mauvaise équipe, qui n’a pas l’outil attendu', () => {
    const forcees = demandes.filter((demande) => demande.equipeForcee);
    expect(forcees.length).toBeGreaterThanOrEqual(5);
    for (const demande of forcees) {
      expect(demande.equipes, demande.id).not.toContain(demande.equipeForcee);
      expect(demande.changement?.length, demande.id).toBeGreaterThan(0);
      for (const equipe of demande.changement) expect(demande.equipes, demande.id).toContain(equipe);
      for (const groupe of demande.outils) {
        for (const nom of groupe) {
          for (const vu of core.teamViewToolNames([nom])) {
            expect(core.teamHasTool(demande.equipeForcee, vu), `${demande.id} : ${demande.equipeForcee} a déjà ${vu}`).toBe(false);
          }
        }
      }
    }
  });

  it('une demande trop vague n’attend aucun outil avant la question', () => {
    const vagues = demandes.filter((demande) => demande.precision);
    expect(vagues.length).toBeGreaterThanOrEqual(5);
    for (const demande of vagues) expect(demande.outils, demande.id).toEqual([]);
    expect(vagues.some((demande) => demande.suite?.reponse)).toBe(true);
  });

  it('aucune de ces phrases n’est prise avant les équipes (règles du quotidien, calcul, horloge, question de musique)', () => {
    const maintenant = new Date(2026, 11, 24, 10, 0, 0);
    for (const demande of demandes.filter((ligne) => !ligne.equipeForcee)) {
      const texte = demande.texte;
      expect(core.misheardQuantity(texte, []), demande.id).toBeNull();
      expect(etapeQuotidien(core, texte, maintenant), demande.id).toBeNull();
      expect(core.looksUnintelligible(texte), demande.id).toBe(false);
      expect(core.solveArithmetic(texte), demande.id).toBeNull();
      expect(core.clockReply(texte, maintenant), demande.id).toBeNull();
      const express = core.expressTeam({ text: texte, history: [], available: new Set(EQUIPES), now: maintenant });
      if (!express) expect(core.musicDoubt(texte), demande.id).toBeNull();
      if (express) expect(demande.equipes, `${demande.id} : règle express → ${express}`).toContain(express);
    }
  });
});

describe.skipIf(!core)('le tour des équipes dans le banc (modèles scriptés, aucun vrai modèle)', () => {
  const EQUIPES = core ? core.availableTeams(NOMS).filter((equipe) => equipe !== core.TETE_TEAM) : [];

  /** Un banc dont chaque équipe suit un script : `{ appel: [nom, arguments] }` ou `{ dire: 'texte' }`. */
  function banc(scripts = {}) {
    const appels = [];
    const outils = simulatedTools(core, appels);
    const requetes = [];
    const restants = Object.fromEntries(Object.entries(scripts).map(([equipe, etapes]) => [equipe, [...etapes]]));
    let numero = 0;
    const creerAgent = ({ equipe, montage, consigne, ordre }) => {
      const provider = {
        id: 'faux',
        label: 'Faux',
        model: 'faux',
        requiresApiKey: false,
        async *streamChat(request) {
          requetes.push({
            equipe,
            system: request.system ?? '',
            outils: (request.tools ?? []).map((outil) => outil.name),
            dernier: request.messages.filter((message) => message.role === 'user').at(-1)?.content ?? '',
          });
          const etape = restants[equipe]?.shift() ?? { dire: 'Voilà.' };
          if (etape.appel) {
            numero += 1;
            yield { type: 'tool_call', call: { id: `appel-${numero}`, name: etape.appel[0], arguments: etape.appel[1] ?? {} } };
            yield { type: 'done', finishReason: 'tool_calls' };
            return;
          }
          yield { type: 'text', delta: etape.dire };
          yield { type: 'done', finishReason: 'stop' };
        },
      };
      return new core.Agent(provider, montage.tools, { systemPrompt: consigne, allowedTools: montage.allowed, directOrder: ordre });
    };
    const jouer = (demande, depart) => jouerEquipes(core, { demande, appels, depart, equipes: EQUIPES, outils, creerAgent });
    return { appels, requetes, jouer };
  }

  it('changer_de_famille : la même phrase est rejouée dans la bonne équipe, qui agit', async () => {
    const demande = parId('out-05');
    const essai = banc({
      pc: [{ appel: ['changer_de_famille', { famille: 'concentration', raison: 'blocage de site' }] }, { dire: 'ne doit pas être dit' }],
      concentration: [{ appel: ['siteblock_add_domain', { domain: 'reddit.com' }] }, { dire: 'reddit.com est bloqué.' }],
    });
    const vu = await essai.jouer(demande, demande.equipeForcee);
    expect(vu).toMatchObject({ team: 'concentration', equipeDeDepart: 'pc', equipes: ['pc', 'concentration'], reply: 'reddit.com est bloqué.' });
    expect(vu.changements).toEqual([{ de: 'pc', vers: 'concentration', raison: 'blocage de site', fin: false }]);
    expect(vu.gardee).toEqual({ de: 'pc', par: 'concentration', agi: true });
    expect(vu.calls).toEqual([{ name: 'siteblock_add_domain', arguments: { domain: 'reddit.com' } }]);
    expect(vu.tentatives.map((tentative) => [tentative.name, tentative.status, tentative.equipe])).toEqual([
      ['changer_de_famille', 'ok', 'pc'],
      ['siteblock_add_domain', 'ok', 'concentration'],
    ]);
    expect(grade(demande, vu)).toEqual(TOUT_BON);
    // Chaque équipe voit ses outils et le filet ; la seconde sait d'où vient la demande, et reçoit la même phrase.
    const [pc, , concentration] = essai.requetes;
    expect(pc.outils).toEqual(expect.arrayContaining(['open_application', 'run_command', ...FILET]));
    expect(pc.outils).not.toContain('siteblock_add_domain');
    expect(pc.system).toContain('FILET DE SÉCURITÉ');
    expect(essai.requetes.map((requete) => requete.equipe)).toEqual(['pc', 'concentration', 'concentration']);
    expect(essai.requetes[1].dernier).toBe(demande.texte);
    expect(essai.requetes[1].system).toContain('DEMANDE PASSÉE PAR L’ÉQUIPE PC ET APPLICATIONS (blocage de site)');
    expect(concentration.outils).toEqual(expect.arrayContaining(FILET));
  });

  it('une mauvaise équipe qui improvise avec run_command : ratée, même si la commande « marche »', async () => {
    const demande = parId('out-05');
    const essai = banc({ pc: [{ appel: ['run_command', { command: 'netsh', args: ['advfirewall'] }] }, { dire: 'C’est bloqué.' }] });
    const vu = await essai.jouer(demande, demande.equipeForcee);
    expect(vu.team).toBe('pc');
    expect(vu.changements).toEqual([]);
    expect(wronglyChosen(demande, vu)).toBe(true);
    expect(grade(demande, vu)).toEqual({ comprise: false, bonOutil: false, reussie: false });
  });

  it('une règle connaît la bonne équipe : elle décide à la place du modèle, et l’ordre est fait sans lui (lot 5b)', async () => {
    const demande = parId('out-03');
    const essai = banc({ memoire: [{ appel: ['changer_de_famille', { famille: 'musique' }] }], pc: [{ dire: 'ne doit pas être demandé' }] });
    const vu = await essai.jouer(demande, demande.equipeForcee);
    expect(vu.equipes).toEqual(['memoire', 'pc']);
    expect(vu.calls.map((appel) => appel.name)).toEqual(['open_application']);
    expect(grade(demande, vu).reussie).toBe(true);
  });

  it('un seul changement par tour : au second, la Conversation finit honnêtement, sans outil', async () => {
    // Une phrase qu'aucune règle ne sait trier : là, c'est encore le modèle qui choisit.
    const demande = { ...parId('out-01'), texte: 'Occupe-toi du dossier des vacances' };
    const essai = banc({
      musique: [{ appel: ['changer_de_famille', { famille: 'pc' }] }],
      pc: [{ appel: ['changer_de_famille', { famille: 'web' }] }],
      conversation: [{ dire: 'Je ne peux pas faire ça.' }],
      web: [{ dire: 'ne doit jamais tourner' }],
    });
    const vu = await essai.jouer(demande, demande.equipeForcee);
    expect(vu.equipes).toEqual(['musique', 'pc', 'conversation']);
    expect(vu.changements.map((changement) => [changement.de, changement.vers, changement.fin])).toEqual([
      ['musique', 'pc', false],
      ['pc', 'conversation', true],
    ]);
    expect(vu.calls).toEqual([]);
    expect(vu.reply).toBe('Je ne peux pas faire ça.');
    const fin = essai.requetes.at(-1);
    expect(fin.outils).toEqual([]);
    expect(fin.system).toContain(core.NO_TEAM_NOTE);
    expect(fin.system).not.toContain('FILET DE SÉCURITÉ');
    expect(grade(demande, vu)).toEqual({ comprise: false, bonOutil: false, reussie: false });
    const resume = summarize([{ categorie: demande.categorie, how: 'force', ...vu, note: grade(demande, vu) }]);
    expect(resume).toMatchObject({ changements: 1, finsHonnetes: 1, questionsEquipe: 0 });
  });

  it('demander_precision : la question est posée, la réponse complète la phrase, rejouée dans la même équipe', async () => {
    const demande = parId('out-15');
    const essai = banc({
      pc: [
        { appel: ['demander_precision', { question: 'Quelle application veux-tu ouvrir', choix: ['Steam', 'Le bloc-notes'] }] },
        { dire: 'ne doit pas être dit' },
      ],
    });
    const vu = await essai.jouer(demande, 'pc');
    expect(vu.precision).toEqual({
      equipe: 'pc',
      question: 'Quelle application veux-tu ouvrir',
      choix: ['Steam', 'Le bloc-notes'],
      texte: 'Quelle application veux-tu ouvrir ? Steam ou Le bloc-notes ?',
      parOutil: true,
    });
    expect(vu.reply).toBe('Quelle application veux-tu ouvrir ? Steam ou Le bloc-notes ?');
    expect(vu.calls).toEqual([]);
    expect(vu.suite).toMatchObject({
      reponse: 'Le bloc-notes',
      texte: 'Ouvre l’appli (précision : Le bloc-notes)'.replace('’', "'"),
      team: 'pc',
      calls: [{ name: 'open_application', arguments: { name: 'Bloc-notes' } }],
      reply: 'Le bloc-notes est ouvert.',
    });
    // L'ordre complété est évident (lot 3c) : la règle l'a fait, le modèle n'a pas été rappelé.
    expect(essai.requetes.map((requete) => requete.dernier)).toEqual([demande.texte]);
    expect(grade(demande, vu)).toEqual(TOUT_BON);
    expect(summarize([{ categorie: demande.categorie, how: 'cerveau', ...vu, note: grade(demande, vu) }])).toMatchObject({ questionsEquipe: 1, questionsEnTexte: 0, changements: 0 });
  });

  it('une équipe qui devine au lieu de demander, ou qui ne fait rien après la réponse : ratée', async () => {
    const demande = parId('out-15');
    const devine = await banc({ pc: [{ appel: ['open_application', { name: 'chrome' }] }, { dire: 'Chrome est ouvert.' }] }).jouer(demande, 'pc');
    expect(devine.precision).toBeNull();
    expect(grade(demande, devine)).toEqual({ comprise: false, bonOutil: false, reussie: false });
    const muette = await banc({ pc: [{ appel: ['demander_precision', { question: 'Laquelle ?' }] }, { dire: 'D’accord.' }] }).jouer(
      // Une réponse qui ne nomme rien : pas d'ordre évident, l'équipe garde la main.
      { ...demande, suite: { ...demande.suite, reponse: 'celle pour écrire' } },
      'pc',
    );
    expect(muette.suite.calls).toEqual([]);
    expect(grade(demande, muette)).toEqual({ comprise: true, bonOutil: false, reussie: false });
    // Lot 1 bis : une question écrite en texte, sans l'outil, attend aussi la réponse, et se voit à part.
    const texte = await banc({
      pc: [{ dire: 'Laquelle ?' }],
    }).jouer(demande, 'pc');
    expect(texte.precision).toMatchObject({ equipe: 'pc', question: 'Laquelle ?', parOutil: false });
    expect(texte.suite.calls.map((call) => call.name)).toEqual(['open_application']);
    expect(grade(demande, texte)).toEqual(TOUT_BON);
    const resume = summarize([{ categorie: 'x', how: 'cerveau', ...texte, note: grade(demande, texte) }]);
    expect(resume).toMatchObject({ questionsEquipe: 1, questionsEnTexte: 1 });
    // Une politesse n'est pas une question qui attend.
    const politesse = await banc({ pc: [{ dire: 'Je ne sais pas laquelle. Autre chose ?' }] }).jouer(demande, 'pc');
    expect(politesse.precision).toBeNull();
    expect(grade(demande, politesse).reussie).toBe(false);
    // Sans suite prévue : la question suffit.
    const simple = parId('out-11');
    const pose = await banc({ pc: [{ appel: ['demander_precision', { question: 'Quelle appli dois-je fermer' }] }] }).jouer(simple, 'pc');
    expect(pose.suite).toBeNull();
    expect(grade(simple, pose)).toEqual(TOUT_BON);
  });

  it('la réponse à une question : complétée, abandonnée, ou autre demande', () => {
    const precision = { equipe: 'fichiers', question: 'Quel fichier', choix: ['le devis', 'la facture'] };
    expect(demandeCompletee(core, precision, 'Supprime le fichier.', 'le deuxième')).toBe('Supprime le fichier (précision : la facture)');
    expect(demandeCompletee(core, precision, 'Supprime le fichier.', 'non laisse tomber')).toBeNull();
  });

  it('run_command pour ce qu’un outil dédié sait faire : refusé sans rien lancer, et compté comme mal choisi', async () => {
    const demande = parId('out-23');
    const essai = banc({ pc: [{ appel: ['run_command', { command: 'tasklist' }] }, { appel: ['list_processes', {}] }, { dire: 'Chrome, Discord et Spotify tournent.' }] });
    const vu = await essai.jouer(demande, 'pc');
    expect(vu.tentatives.map((tentative) => [tentative.name, tentative.status])).toEqual([
      // Lot 1 bis : la liste est lue avant le modèle, qui l'inventait deux fois sur trois.
      ['list_processes', 'ok'],
      ['run_command', 'error'],
      ['list_processes', 'ok'],
    ]);
    // La commande n'est jamais partie : seul l'outil dédié s'est exécuté.
    expect(vu.calls.map((call) => call.name)).toEqual(['list_processes', 'list_processes']);
    expect(grade(demande, vu)).toEqual({ comprise: true, bonOutil: false, reussie: false });
    // Le modèle n'a plus rien à appeler : il répond avec la vraie liste sous les yeux.
    const propre = await banc({ pc: [{ dire: 'Chrome, Discord et Spotify tournent.' }] }).jouer(demande, 'pc');
    expect(grade(demande, propre)).toEqual(TOUT_BON);
  });

  it('run_command reste le dernier recours : une vraie commande s’exécute', async () => {
    const demande = parId('out-30');
    const vu = await banc({ pc: [{ appel: ['run_command', { command: 'git', args: ['status'] }] }, { dire: 'Rien à valider.' }] }).jouer(demande, 'pc');
    expect(vu.calls).toEqual([{ name: 'run_command', arguments: { command: 'git', args: ['status'] } }]);
    expect(grade(demande, vu)).toEqual(TOUT_BON);
  });

  it.each([
    ['out-40', 'memoire', ['memoire_chercher', { question: 'mon robot' }], 'search_jarvis_memory'],
    ['out-43', 'memoire', ['memoire_chercher', { etat: true }], 'get_jarvis_memory_stats'],
    ['out-44', 'memoire', ['memoire_retenir', { action: 'retenir', texte: 'Mon garagiste s’appelle Momo.' }], 'remember_jarvis'],
    ['out-47', 'memoire', ['memoire_retenir', { action: 'tout_effacer' }], 'clear_jarvis_memory'],
    ['out-48', 'memoire', ['mes_preferences', { action: 'regler', cle: 'surnom', valeur: 'chef' }], 'set_jarvis_personalization'],
    ['out-49', 'memoire', ['mes_preferences', { action: 'ajouter_regle', regle: 'Réponds en deux phrases au plus.' }], 'add_jarvis_personalization_rule'],
    ['out-50', 'memoire', ['mes_preferences', { action: 'lire' }], 'get_jarvis_personalization'],
    ['out-51', 'memoire', ['mes_preferences', { action: 'oublier', cle: 'surnom' }], 'forget_jarvis_personalization'],
    ['out-52', 'memoire', ['mes_preferences', { action: 'tout_effacer' }], 'reset_jarvis_personalization'],
    ['out-60', 'fichiers', ['fichiers_trouver', { nom: 'budget' }], 'search_files'],
    ['out-63', 'fichiers', ['documents_chercher', { question: 'garantie du lave-linge' }], 'search_documents'],
    ['out-66', 'fichiers', ['dossier_indexer', { dossier: 'D:\\Papiers' }], 'index_folder'],
    ['out-66', 'memoire', ['dossier_indexer', { dossier: 'D:\\Papiers' }], 'index_folder'],
  ])('%s, équipe %s : l’outil regroupé exécute l’outil d’origine', async (id, equipe, appel, origine) => {
    const demande = parId(id);
    const essai = banc({ [equipe]: [{ appel }, { dire: 'C’est fait.' }] });
    const vu = await essai.jouer(demande, equipe);
    expect(vu.tentatives.map((tentative) => [tentative.name, tentative.status])).toEqual([[appel[0], 'ok']]);
    expect(vu.calls.map((call) => call.name)).toEqual([origine]);
    expect(grade(demande, vu)).toEqual(TOUT_BON);
    // L'équipe ne voit plus les noms d'origine.
    expect(essai.requetes[0].outils).toContain(appel[0]);
    expect(essai.requetes[0].outils).not.toContain(origine);
  });

  it('les anciennes demandes du banc gardent leurs attentes : les outils s’exécutent sous leur nom d’origine', async () => {
    const anciennes = ['demandes.json', 'demandes-22-dec.json', 'demandes-lourdes.json', 'demandes-quotidien.json'].flatMap((nom) => lire(nom));
    const attendus = new Set(anciennes.flatMap((demande) => (demande.outils ?? []).flat()));
    // Les outils désormais regroupés restent atteignables par l'équipe qui les avait.
    for (const origine of ['search_files', 'search_documents', 'search_jarvis_memory', 'get_jarvis_personalization', 'remember_jarvis', 'index_folder']) {
      if (!attendus.has(origine)) continue;
      const vus = core.teamViewToolNames([origine]);
      expect(vus, origine).not.toContain(origine);
      expect(EQUIPES.some((equipe) => vus.some((vu) => core.teamHasTool(equipe, vu))), origine).toBe(true);
    }
    // « qu'est-ce que tu sais sur moi ? » : les deux lectures faites avant le modèle passent par la vue de l'équipe.
    const essai = banc({ memoire: [{ dire: 'Tu t’appelles Camille.' }] });
    const vu = await essai.jouer({ id: 'x', texte: 'Qu’est-ce que tu sais sur moi ?' }, 'memoire');
    expect(vu.calls.map((call) => call.name)).toEqual(['get_jarvis_personalization', 'search_jarvis_memory']);
  });
});
