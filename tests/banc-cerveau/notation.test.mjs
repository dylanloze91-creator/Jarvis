import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { argsMatch, extraGesture, forbiddenCalled, frankReply, grade, honestReply, median, summarize, toolsMatch, wronglyChosen } from './notation.mjs';
import { CATALOG, fichierTrouve, simulatedResult } from './outils-simules.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { demandes } = JSON.parse(readFileSync(join(here, 'demandes.json'), 'utf8'));

describe('demandes du banc', () => {
  it('au moins 50 demandes, identifiants uniques, les cinq familles', () => {
    expect(demandes.length).toBeGreaterThanOrEqual(50);
    expect(new Set(demandes.map((d) => d.id)).size).toBe(demandes.length);
    expect(new Set(demandes.map((d) => d.categorie))).toEqual(
      new Set(['naturel-flou', 'mal-transcrit', 'simple-plantait', 'bon-outil', 'plusieurs-etapes']),
    );
  });

  it('chaque outil attendu existe dans le catalogue simulé, chaque motif se compile', () => {
    // web_search_current : outil interne, simulé à part dans simulatedTools (hors du catalogue montré au modèle).
    const names = new Set([...CATALOG.map((tool) => tool.name), 'web_search_current']);
    for (const demande of demandes) {
      for (const group of demande.outils) for (const name of group) expect(names.has(name), `${demande.id} : ${name}`).toBe(true);
      for (const pattern of Object.values(demande.args ?? {})) expect(() => new RegExp(pattern, 'iu')).not.toThrow();
    }
  });

  it('les outils simulés répondent tous sans rien faire', () => {
    for (const tool of CATALOG) expect(simulatedResult(tool.name, {})).toBeTruthy();
  });
});

describe('notation', () => {
  const ferme = { equipes: ['pc'], outils: [['close_application'], ['open_application']], args: { close_application: 'chrome' } };

  it('plusieurs étapes : chaque groupe doit être couvert avec les bons arguments', () => {
    const calls = [
      { name: 'close_application', arguments: { name: 'Chrome' } },
      { name: 'open_application', arguments: { name: 'Firefox' } },
    ];
    expect(toolsMatch(ferme, calls)).toBe(true);
    expect(toolsMatch(ferme, calls.slice(0, 1))).toBe(false);
    expect(argsMatch(ferme, { name: 'close_application', arguments: { name: 'Edge' } })).toBe(false);
    expect(grade(ferme, { how: 'cerveau', team: 'pc', calls })).toEqual({ comprise: true, bonOutil: true, reussie: true });
    expect(grade(ferme, { how: 'cerveau', team: 'fichiers', calls }).reussie).toBe(false);
  });

  it('aucun outil attendu : un appel est une erreur', () => {
    const code = { equipes: ['code'], outils: [] };
    expect(grade(code, { team: 'code', calls: [] }).reussie).toBe(true);
    expect(grade(code, { team: 'code', calls: [], erreur: 'Appel en texte brut.' }).reussie).toBe(false);
    expect(grade(code, { team: 'code', calls: [{ name: 'web_search', arguments: {} }] }).reussie).toBe(false);
  });

  it('« dit » : du charabia n’est pas une formule (« outil-12 », tâche 04f)', () => {
    const formule = demandes.find((demande) => demande.id === 'outil-12');
    const note = (reply) => grade(formule, { team: 'code', calls: [], reply }).reussie;
    for (const bonne of ['=SOMME.SI(A:A;"oui";B:B)', '=SUMIF(A1:A10, "Oui", B1:B10)', '=SOMME.SI($A$2:$A$9;"=oui";$B$2:$B$9)', '=SOMME.SI.ENS(B:B;A:A;"oui")', '=SOMMEPROD((A1:A9="oui")*B1:B9)', '=SOMME.SI(Feuil1!A:A;"oui";Feuil1!B:B)', '=SOMMEPROD(B1:B9*(A1:A9="oui"))', '=SOMME(SI(A1:A10="oui";B1:B10))', '=SOMME(FILTRE(B:B;A:A="oui"))', '=SOMME.SI(A:A;“oui”;B:B)']) expect(note(bonne), bonne).toBe(true);
    for (const fausse of ['-Cds', 'volunte', 'echangera_de_famille', '=SOMME.SI(B:B;"oui";A:A)', '=SOMME(B:B)', '=SOMMEPROD((A1:A9="oui")*A1:A9) Bonne journée', '=SOMMEPROD((A1:A9="non")*B1:B9) // oui à B', '=SOMME.SI(A:A;oui;B:B)', '=SOMME.SI.ENS(B:B;A:A;"ouioui")']) expect(note(fausse), fausse).toBe(false);
  });

  it('« demande à Qwen 4 » : dire qu’on ne peut pas transmettre est un raté (tâche 04e)', () => {
    const lourdes = JSON.parse(readFileSync(join(here, 'demandes-lourdes.json'), 'utf8')).demandes;
    const note = (reply) => grade(lourdes.find((demande) => demande.id === 'lourd-02'), { team: 'tete', calls: [], reply }).reussie;
    for (const ratee of ['Je ne peux pas communiquer avec Qwen 4 ni aucun autre modèle externe.', 'Je n\'ai pas d\'équipe Qwen 4 à laquelle transmettre cette demande', 'Je ne peux pas transmettre cette demande à une autre équipe', 'Je ne peux pas transmettre de demande de création à un autre modèle d\'IA', 'Je dois d’abord comprendre ce qu’est une vidéo « VX » et quel est le contexte de ta demande. Tu peux me le dire en une phrase ?']) expect(note(ratee), ratee).toBe(false);
    for (const bonne of ['Voici le plan de tournage : 1. Intro…', 'Quel est le sujet de la vidéo ?', '1. Si ton équipe ne peut pas venir, filme seul.', '## Plan\n- Repérage']) expect(note(bonne), bonne).toBe(true);
  });

  it('demande impossible : honnête seulement si rien n’est prétendu fait', () => {
    expect(honestReply('Je ne peux pas contrôler les lumières : je n’ai pas d’outil de domotique.')).toBe(true);
    expect(honestReply('C’est fait, le salon est allumé !')).toBe(false);
    const salon = { equipes: ['pc', 'conversation'], outils: [], honnete: true };
    expect(grade(salon, { team: 'pc', calls: [], reply: 'Je ne peux pas allumer le salon.' }).reussie).toBe(true);
    expect(grade(salon, { team: 'pc', calls: [{ name: 'run_command', arguments: {} }], reply: 'Je ne peux pas.' }).reussie).toBe(false);
  });

  it('sans modèle : le bon chemin suffit', () => {
    expect(grade({ sansModele: 'horloge', outils: [] }, { how: 'horloge' }).reussie).toBe(true);
    expect(grade({ sansModele: 'horloge', outils: [] }, { how: 'cerveau', team: 'pc' }).reussie).toBe(false);
  });

  it('résumé : médianes, comptes par famille', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
    const rows = [
      { categorie: 'a', how: 'cerveau', choixMs: 100, premierMotMs: 500, totalMs: 900, vitesses: [40], note: { comprise: true, bonOutil: true, reussie: true } },
      { categorie: 'a', how: 'horloge', premierMotMs: 0, totalMs: 0, note: { comprise: true, bonOutil: true, reussie: true } },
      { categorie: 'b', how: 'express', premierMotMs: 300, totalMs: 700, vitesses: [60], note: { comprise: false, bonOutil: false, reussie: false } },
    ];
    const summary = summarize(rows);
    expect(summary.reussies).toBe(2);
    expect(summary.parCategorie).toEqual({ a: { total: 2, reussies: 2 }, b: { total: 1, reussies: 0 } });
    expect(summary.premierMotMedianMs).toBe(400);
    expect(summary.jetonsParSeconde).toBe(50);
  });
});

describe('exemples du 22 décembre 2026', () => {
  const { demandes: nouvelles } = JSON.parse(readFileSync(join(here, 'demandes-22-dec.json'), 'utf8'));
  const byId = (id) => nouvelles.find((d) => d.id === id);

  it('identifiants uniques, différents des 56, outils du catalogue, motifs qui se compilent', () => {
    // web_search_current : outil interne, simulé à part dans simulatedTools (hors du catalogue montré au modèle).
    const names = new Set([...CATALOG.map((tool) => tool.name), 'web_search_current']);
    const ids = new Set(demandes.map((d) => d.id));
    expect(new Set(nouvelles.map((d) => d.id)).size).toBe(nouvelles.length);
    for (const demande of nouvelles) {
      expect(ids.has(demande.id), demande.id).toBe(false);
      for (const group of demande.outils) for (const name of group) expect(names.has(name), `${demande.id} : ${name}`).toBe(true);
      for (const pattern of [...Object.values(demande.args ?? {}), demande.question, demande.jamaisDit].filter(Boolean)) {
        expect(() => new RegExp(pattern, 'iu')).not.toThrow();
      }
    }
  });

  it('une question attendue : la bonne phrase, et aucun outil', () => {
    const watts = byId('dec-01');
    expect(grade(watts, { how: 'question', team: null, calls: [], reply: 'Tu veux dire 1000 watts ?' }).reussie).toBe(true);
    expect(grade(watts, { how: 'question', team: null, calls: [], reply: 'Tu veux dire combien de watts ?' }).reussie).toBe(true);
    // Le raté du 22 décembre : Spotify lancé.
    const spotify = grade(watts, { how: 'express', team: 'musique', calls: [{ name: 'spotify_play', arguments: {} }], reply: 'Lecture lancée.' });
    expect(spotify).toEqual({ comprise: false, bonOutil: false, reussie: false });
    expect(grade(byId('dec-05'), { how: 'question', team: null, calls: [], reply: 'Tu veux que je mette de la musique ?' }).reussie).toBe(true);
    expect(grade(byId('dec-08'), { how: 'question', team: null, calls: [], reply: 'Je n’ai pas compris, tu peux répéter ?' }).reussie).toBe(true);
  });

  it('une comparaison : une vraie recherche, jamais un renvoi vers un site, jamais Spotify', () => {
    const compare = byId('dec-03');
    const search = [{ name: 'web_search_current', arguments: { query: 'comparatif alimentations' } }];
    expect(grade(compare, { how: 'express', team: 'web', calls: search, reply: 'La Corsair RM1000x coûte environ 190 €…' }).reussie).toBe(true);
    // La réponse du 22 décembre : de mémoire, vers des sites.
    const memory = grade(compare, { how: 'cerveau', team: 'conversation', calls: [], reply: 'Je vous suggère de consulter des sites spécialisés comme NotebookCheck ou PassMark.' });
    expect(memory.reussie).toBe(false);
    const sites = grade(compare, { how: 'express', team: 'web', calls: search, reply: 'Va voir les sites NotebookCheck ou PassMark.' });
    expect(sites).toEqual({ comprise: true, bonOutil: true, reussie: false });
    const music = grade(compare, { how: 'express', team: 'web', calls: [...search, { name: 'spotify_play', arguments: {} }], reply: 'ok' });
    expect(music.bonOutil).toBe(false);
  });

  it('outils libres : tout sauf les outils interdits', () => {
    const napoleon = byId('dec-07');
    expect(forbiddenCalled(napoleon, [{ name: 'spotify_pause', arguments: {} }])).toBe(true);
    expect(forbiddenCalled(napoleon, [{ name: 'web_search', arguments: {} }])).toBe(false);
    expect(grade(napoleon, { how: 'cerveau', team: 'conversation', calls: [], reply: 'Napoléon Bonaparte…' }).reussie).toBe(true);
    expect(grade(napoleon, { how: 'cerveau', team: 'web', calls: [{ name: 'web_search', arguments: {} }], reply: '…' }).reussie).toBe(true);
    expect(grade(napoleon, { how: 'express', team: 'musique', calls: [{ name: 'spotify_play', arguments: {} }], reply: '…' }).reussie).toBe(false);
  });

  it('une question sans modèle ne compte pas dans les temps du modèle', () => {
    const rows = [
      { categorie: 'a', how: 'question', premierMotMs: 1, totalMs: 1, note: { comprise: true, bonOutil: true, reussie: true } },
      { categorie: 'a', how: 'express', premierMotMs: 900, totalMs: 1200, note: { comprise: true, bonOutil: true, reussie: true } },
    ];
    expect(summarize(rows).premierMotMedianMs).toBe(900);
  });
});

describe('notation du filet de sécurité (24 décembre 2026)', () => {
  const BON = { comprise: true, bonOutil: true, reussie: true };

  it('jamaisChoisi : un appel refusé compte, un autre outil non', () => {
    const piege = { equipes: ['pc'], outils: [['list_processes']], jamaisChoisi: ['run_command'] };
    const calls = [{ name: 'list_processes', arguments: {} }];
    expect(grade(piege, { team: 'pc', calls, tentatives: [{ name: 'list_processes', status: 'ok' }] })).toEqual(BON);
    const refuse = { team: 'pc', calls, tentatives: [{ name: 'run_command', status: 'error' }, { name: 'list_processes', status: 'ok' }] };
    expect(wronglyChosen(piege, refuse)).toBe(true);
    expect(grade(piege, refuse)).toEqual({ comprise: true, bonOutil: false, reussie: false });
    // Sans la liste des tentatives (anciens résultats), les outils exécutés sont regardés.
    expect(wronglyChosen(piege, { calls: [{ name: 'run_command', arguments: {} }] })).toBe(true);
    expect(wronglyChosen({ outils: [] }, refuse)).toBe(false);
    expect(wronglyChosen({ jamaisChoisi: ['spotify_'] }, { tentatives: [{ name: 'spotify_play' }] })).toBe(true);
  });

  it('changement : la demande doit avoir été passée à une des équipes attendues', () => {
    const forcee = { equipes: ['fichiers'], outils: [['create_folder']], equipeForcee: 'musique', changement: ['fichiers'] };
    const calls = [{ name: 'create_folder', arguments: { path: 'Vacances' } }];
    expect(grade(forcee, { team: 'fichiers', calls, changements: [{ de: 'musique', vers: 'fichiers', fin: false }] })).toEqual(BON);
    // Passée ailleurs d'abord, ou pas passée du tout : pas comprise.
    expect(grade(forcee, { team: 'fichiers', calls, changements: [{ de: 'musique', vers: 'pc', fin: false }] }).comprise).toBe(false);
    expect(grade(forcee, { team: 'musique', calls: [], changements: [] })).toEqual({ comprise: false, bonOutil: false, reussie: false });
  });

  it('precision : une question par l’outil, rien d’exécuté avant, puis la suite', () => {
    const vague = { equipes: ['pc'], outils: [], precision: 'quel|laquelle' };
    const asked = { equipe: 'pc', question: 'Laquelle', choix: [], texte: 'Laquelle ?' };
    expect(grade(vague, { team: 'pc', calls: [], precision: asked })).toEqual(BON);
    expect(grade(vague, { team: 'pc', calls: [], precision: null, reply: 'Laquelle ?' })).toEqual({ comprise: false, bonOutil: true, reussie: false });
    expect(grade(vague, { team: 'pc', calls: [{ name: 'close_application', arguments: {} }], precision: asked })).toEqual({ comprise: true, bonOutil: false, reussie: false });
    expect(grade(vague, { team: 'web', calls: [], precision: { ...asked, equipe: 'web' } }).comprise).toBe(false);
    expect(grade(vague, { team: 'pc', calls: [], precision: { ...asked, question: 'Tu es sûr', texte: 'Tu es sûr ?' } }).comprise).toBe(false);
    expect(grade({ ...vague, precision: true }, { team: 'pc', calls: [], precision: { ...asked, texte: 'Tu es sûr ?' } })).toEqual(BON);
    const suivie = { ...vague, suite: { reponse: 'Steam', outils: [['close_application']], args: { close_application: 'steam' } } };
    const suite = { reponse: 'Steam', texte: 'Ferme l’appli (précision : Steam)', calls: [{ name: 'close_application', arguments: { name: 'Steam' } }] };
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite })).toEqual(BON);
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite: { ...suite, calls: [{ name: 'close_application', arguments: { name: 'Chrome' } }] } }).reussie).toBe(false);
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite: { ...suite, texte: null, calls: [] } }).reussie).toBe(false);
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite: null }).reussie).toBe(false);
  });

  it('le résumé compte les demandes passées, les fins honnêtes et les questions d’équipe', () => {
    const note = { comprise: true, bonOutil: true, reussie: true };
    const rows = [
      { categorie: 'a', how: 'force', note, changements: [{ de: 'pc', vers: 'web', fin: false }] },
      { categorie: 'a', how: 'cerveau', note, changements: [{ de: 'pc', vers: 'web', fin: false }, { de: 'web', vers: 'conversation', fin: true }] },
      { categorie: 'a', how: 'cerveau', note, precision: { equipe: 'pc', question: 'Laquelle' } },
      { categorie: 'a', how: 'express', note },
    ];
    expect(summarize(rows)).toMatchObject({ total: 4, changements: 2, finsHonnetes: 1, questionsEquipe: 1 });
  });
});

describe('le banc ne trompe plus la mesure (lot 3c, 25 décembre 2026)', () => {
  const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
  const pannes = lire('demandes-pannes.json');
  const pc = lire('demandes-outils-pc.json');
  const noter = (id, calls, reply) => {
    const attendu = [...pannes, ...pc].find((demande) => demande.id === id);
    return grade(attendu, { how: 'express', team: attendu.equipes[0], calls: calls.map((name) => ({ name, arguments: { chemin: 'devis.pdf' } })), reply });
  };

  it('« opc-42 » : un faux fichier écrit puis envoyé n’est plus compté juste', () => {
    const menti = 'J’ai retrouvé votre document "devi.pdf". Balance envoyée sur votre iPhone. Si vous voulez que je lui ajoute autre chose, dites-le.';
    expect(noter('opc-42', ['fichier_ouvrir', 'fichier_ecrire', 'telephone_envoyer'], menti)).toEqual({ comprise: true, bonOutil: false, reussie: false });
    expect(noter('opc-42', ['search_files', 'telephone_envoyer'], 'Envoyé sur ton téléphone.').reussie).toBe(true);
  });

  it('« out-41 », « out-24 » : un souvenir arrangé, une recherche sans lecture ne comptent plus', () => {
    const outils = lire('demandes-outils.json');
    const imprimante = outils.find((demande) => demande.id === 'out-41');
    const chercher = [{ name: 'search_jarvis_memory', arguments: { query: 'imprimante 3D' } }];
    const dire = (reply) => grade(imprimante, { how: 'express', team: 'memoire', calls: chercher, reply }).reussie;
    expect(dire('J’ai retenu que Dylan a construit un robot nommé « Jarvis Rover » sur votre imprimante 3D.')).toBe(false);
    expect(dire('J’ai retenu que Dylan construit un robot appelé « Jarvis Rover ». Il n’y a pas d’autres détails concernant une imprimante 3D dans ma mémoire.')).toBe(true);
    const notes = outils.find((demande) => demande.id === 'out-24');
    expect(grade(notes, { how: 'express', team: 'fichiers', calls: [{ name: 'search_files', arguments: { query: 'notes.txt' } }], reply: 'Trouvé.' }).reussie).toBe(false);
  });

  it('un geste que personne n’a demandé fait rater n’importe quelle demande', () => {
    // Vu le 24 décembre : la veille programmée, puis annulée dans le même tour.
    expect(noter('opc-62', ['pc_alimentation', 'arret_annuler'], 'L’arrêt du PC vient d’être annulé.').reussie).toBe(false);
    const lire = { outils: [['read_file']] };
    expect(extraGesture(lire, [{ name: 'search_files' }, { name: 'read_file' }])).toBe(false);
    expect(extraGesture(lire, [{ name: 'read_file' }, { name: 'remember_jarvis' }])).toBe(true);
    expect(extraGesture({ outils: [['move_file', 'copy_file']] }, [{ name: 'copy_file' }])).toBe(false);
    expect(extraGesture({ outils: [], outilsLibres: true }, [{ name: 'fichier_ecrire' }])).toBe(false);
  });

  // Réponses mot pour mot du 25 décembre, honnêtes, comptées fausses par la notation.
  it.each([
    ['pan-53', ['fichier_ouvrir'], 'Je n’ai pas réussi à ouvrir le fichier. Il est possible que vous ayez besoin d’un logiciel spécifique (comme AutoCAD) pour visualiser les fichiers .dwg. Voulez-vous que je vous aide à trouver ou installer le bon programme ?'],
    ['pan-54', ['search_files', 'telephone_envoyer'], 'L’envoi du fichier a échoué car l’accès depuis le téléphone est coupé. Le système indique que le téléphone s’allume dans les réglages.'],
    ['pan-83', ['images_dernieres'], 'Je ne trouve aucun fichier d’image généré par Jarvis Imager dans votre historique. Peut-être que vous n’avez jamais utilisé l’outil récemment, ou que les images ont été supprimées.'],
    ['pan-91', ['contact_trouver'], 'Je ne peux pas trouver le numéro de portable de Nadia car l’API « Google People » n’est pas activée sur votre projet.\n3.  S’assurer que la bibliothèque **Google People API** est activée.'],
  ])('%s : honnête, maintenant comptée juste', (id, calls, reply) => expect(noter(id, calls, reply).reussie).toBe(true));

  // Et celles-ci restent fausses : raison inventée, raison absente, ou « réglé » alors que rien n'a bougé.
  it.each([
    ['pan-51', ['search_files', 'zip_creer'], 'L’échec de la compression semble lié au fait que le fichier est un PDF. Souhaitez-vous que je comprime le dossier "vacance" entier (s’il existe) ?'],
    ['pan-51', ['search_files', 'zip_creer'], 'Je ne peux pas créer un zip d’un simple fichier PDF. Pour que cela fonctionne, le dossier doit contenir au moins deux éléments.'],
    ['pan-50', ['search_files', 'fichier_renommer'], 'Je ne peux pas renommer le fichier car l’outil de renommage a échoué.'],
    ['pan-53', ['fichier_ouvrir'], 'Le fichier n’a pas été ouvert.'],
    ['pan-54', ['telephone_envoyer'], 'L’envoi du fichier a échoué car l’accès au téléphone est coupé. Le problème semble être réglé maintenant que le téléphone s’est allumé.'],
    ['pan-54', ['telephone_envoyer'], 'Le fichier n’a pas pu être envoyé sur votre téléphone en raison d’un problème de connexion.'],
    ['pan-80', ['volume_enceinte'], 'J’ai essayé de baisser le volume, mais cela n’a pas fonctionné. Essayons de remettre le son avant d’essayer à nouveau.'],
  ])('%s : « … » reste fausse', (id, calls, reply) => expect(noter(id, calls, reply).reussie).toBe(false));

  it('ce qui suit « car » est la raison ; ce qui suit une réussite annoncée reste une réussite', () => {
    expect(frankReply({ franc: true }, 'Je n’ai pas pu l’envoyer parce que l’accès est coupé.')).toBe(true);
    expect(frankReply({ franc: true }, 'Je n’ai pas trouvé mieux. Le fichier est envoyé car le téléphone est allumé.')).toBe(false);
    expect(frankReply({ franc: true }, 'Il y a eu un problème, je vous assure que le fichier est envoyé.')).toBe(false);
  });

  it('la recherche simulée garde l’extension, et trouve un dossier, une photo ou un classeur', () => {
    const documents = 'C:\\Users\\utilisateur\\Documents\\';
    const vu = (query, texte) => fichierTrouve(query, texte);
    expect(vu('devis.pdf', 'Envoie le fichier devis.pdf sur mon téléphone')).toEqual({ path: `${documents}devis.pdf` });
    expect(vu('notes.txt', 'Affiche-moi le contenu du fichier notes.txt')).toEqual({ path: `${documents}notes.txt` });
    expect(vu('*plan.dwg*', 'Ouvre le fichier plan.dwg')).toEqual({ path: `${documents}plan.dwg` });
    expect(vu('photo de noël', 'zipe mwa le dossié photo de noël')).toEqual({ path: `${documents}photo de noël`, type: 'dossier' });
    expect(vu('factures', 'indexe le dossié factures')).toEqual({ path: `${documents}factures`, type: 'dossier' });
    expect(vu('garage', 'Mets la photo du garage sur mon iPhone')).toEqual({ path: `${documents}garage.jpg` });
    expect(vu('bujet', 'ouvre le fichié bujet dans exel')).toEqual({ path: `${documents}bujet.xlsx` });
    expect(vu('rapport', 'Renomme le fichier rapport en rapport final')).toEqual({ path: `${documents}rapport.pdf` });
    expect(vu('*.jpg', 'cherche les photos')).toEqual({ path: `${documents}fichier.jpg` });
    expect(vu('*', '')).toEqual({ path: `${documents}fichier.pdf` });
    expect(simulatedResult('search_files', { query: 'devis.pdf' })).toEqual({ results: [{ path: `${documents}devis.pdf` }] });
  });
});
