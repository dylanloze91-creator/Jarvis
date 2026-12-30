/** La prise commune, avec le vrai gardien : trois IA, le même personnage. */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Cles } from '../electron/cles.mjs';
import { histoire } from '../electron/ias/cle.mjs';
import { adresseSure, surCePC } from '../electron/ias/file.mjs';
import { trouverIA } from '../electron/ias/index.mjs';
import { besoinsDe, manques, phraseManques } from '../src/etat/ias.js';
import { fauxJarvis, fausseCle, reglagesIAs } from './faux-ias.mjs';
import { attendre, monde } from './monde.mjs';

const reponse = (m, cle, motif) => attendre(async () => (await m.fil(cle)).find((e) => e.genre === 'lui' && !e.encours && motif.test(e.texte)), String(motif));

test('ce qui manque à une IA pour un poste se dit en français', () => {
  assert.equal(phraseManques('Mistral', 'cle', ['lire', 'coder']), 'Ce poste demande de lire les fichiers du projet et d’écrire du code : Mistral ne sait pas le faire.');
  assert.equal(phraseManques('Mistral', 'cle', ['coder']), 'Ce poste demande d’écrire du code : Mistral ne sait pas le faire.');
  assert.equal(phraseManques('Mistral', 'cle', ['lire', 'coder', 'seul']), 'Ce poste demande de lire les fichiers du projet, d’écrire du code et de se réveiller sans toi : Mistral ne sait pas le faire.');
  assert.equal(phraseManques('Claude Code', 'claude', ['lire', 'coder', 'seul']), null);
  assert.deepEqual(manques('inconnue', ['lire']), ['lire']);
  assert.deepEqual(besoinsDe({ etape: 'poste', reveil: { minute: 1 } }), ['lire', 'coder', 'seul'], 'une fiche d’avant : tout, par prudence');
  assert.deepEqual(besoinsDe({ etape: 'entretien' }), []);
});

test('une clé ne part qu’en https, Jarvis que sur ce PC', () => {
  assert.ok(adresseSure('https://api.exemple.fr/v1') && adresseSure('http://127.0.0.1:9/v1'));
  for (const x of ['http://api.exemple.fr/v1', 'http://127.0.0.1.exemple.fr/', 'http://localhost@exemple.fr/', '']) assert.ok(!adresseSure(x), x);
  assert.ok(!surCePC('https://exemple.fr'));
  assert.equal(trouverIA({ ias: {} }, 'constructor'), null);
});

test('la mémoire renvoyée : depuis le début de cette conversation, sans ce qui n’est pas arrivé, et bornée', () => {
  const fil = [
    { genre: 'patron', texte: 'vieux', uuid: 'a', etat: 'lu' }, { genre: 'bureau', texte: 'neuve', uuid: 'b' }, { genre: 'lui', texte: 'Bonjour' },
    { genre: 'actions', liste: [] }, { genre: 'patron', texte: 'perdu', uuid: 'c', etat: 'perdu' }, { genre: 'patron', texte: 'un', uuid: 'd', etat: 'envoye' }, { genre: 'patron', texte: 'deux', uuid: 'e', etat: 'envoye' },
  ];
  assert.deepEqual(histoire(fil, 'b', 'd'), [{ role: 'user', content: '[Le bureau] neuve' }, { role: 'assistant', content: 'Bonjour' }, { role: 'user', content: 'un' }]);
  assert.equal(histoire(fil, 'b', 'e').at(-1).content, 'un\n\ndeux');
  const long = Array.from({ length: 50 }, (_, i) => ({ genre: i % 2 ? 'lui' : 'patron', texte: 'x'.repeat(5000), uuid: String(i), etat: 'lu' }));
  const h = histoire(long, '0', '48');
  assert.ok(h.length < 14 && h[0].role === 'user');
  assert.equal(histoire([{ genre: 'patron', texte: 'y'.repeat(70_000), uuid: 'z' }], 'z', 'z').length, 1, 'le message lui-même part toujours');
});

test('les clés : chiffrées sur le disque, effacées pour de bon', async () => {
  const m = await monde({ sansGardien: true });
  const fichier = join(m.donnees, 'cles.json');
  const coffre = { chiffrer: (t) => Buffer.from(t).reverse().toString('base64'), dechiffrer: (t) => Buffer.from(t, 'base64').reverse().toString() };
  const c = new Cles({ fichier, coffre });
  await c.garder('mistral', 'cle-secrete-1');
  assert.doesNotMatch(await readFile(fichier, 'utf8'), /cle-secrete/);
  assert.deepEqual(await new Cles({ fichier, coffre }).toutes(), { mistral: 'cle-secrete-1' });
  await c.oublier('mistral');
  assert.equal(await readFile(fichier, 'utf8'), '{}');
  assert.deepEqual((await readdir(m.donnees)).filter((f) => f.startsWith('cles')), ['cles.json'], 'pas de copie d’avant');
  const sans = new Cles({ fichier, coffre: null });
  await sans.garder('mistral', 'cle-secrete-2');
  assert.equal(await readFile(fichier, 'utf8'), '{}');
  assert.ok(sans.pasChiffrees.has('mistral') && (await sans.toutes()).mistral);
  await m.ranger();
});

test('une IA à clé : embauchée, elle discute, puis Claude Code prend sa suite sous le même nom', { timeout: 120_000 }, async () => {
  const f = await fausseCle();
  const m = await monde({ reglages: reglagesIAs(f) });
  assert.match((await m.g({ geste: 'modeles', ia: 'mistral' })).refus, /pas encore branché/);
  assert.match((await m.g({ geste: 'embaucher', nom: 'Iris', ia: 'mistral', modele: 'vent-grand' })).refus, /branché/);
  const ia = trouverIA(m.lus, 'mistral');
  assert.match((await ia.brancher('court')).refus, /pas une clé/);
  assert.match((await ia.brancher('une-autre-cle-0000000000')).refus, /refuse la clé/);
  assert.deepEqual(await ia.brancher(` ${f.cle}\n`), { secret: f.cle });
  m.secrets.mistral = f.cle;
  await m.lien.confier();
  assert.deepEqual((await m.g({ geste: 'modeles', ia: 'mistral' })).modeles.map((x) => [x.nom, x.ancien]), [['Vent Grand', false], ['Vent Petit', false], ['vent-2509', true]]);

  const deux = await Promise.all(['Iris', 'Iris'].map((nom) => m.g({ geste: 'embaucher', nom, ia: 'mistral', modele: 'vent-grand' })));
  assert.equal(deux.filter((x) => x.cle).length, 1, 'deux clics ne font pas deux agents');
  const { cle } = deux.find((x) => x.cle);
  await reponse(m, cle, /^Bonjour/);
  await m.repos(cle);
  assert.ok(!(await readdir(m.racine)).some((x) => x.startsWith('copie-')), 'pas de copie du code pour qui ne lit pas');
  assert.match(f.recus[0].messages[0].content, /Tu n’as aucun outil/);
  assert.doesNotMatch(JSON.stringify(await m.fil(cle)), /secret/, 'ce qu’elle pense n’est pas montré');

  await m.g({ geste: 'dire', cle, texte: 'J’ai une idée de sticker' });
  await reponse(m, cle, /commence petit/);
  await m.repos(cle);
  assert.deepEqual(f.recus.at(-1).messages.map((x) => x.role), ['system', 'user', 'assistant', 'user'], 'elle retrouve ce qui s’est dit');
  assert.equal((await m.voir(cle)).gens[cle].jetons, 2400);

  // Un poste qui demande de coder : dit avant, et refusé sans un second oui.
  await m.g({ geste: 'dire', cle, texte: 'Écris ta fiche pour coder' });
  const trop = await attendre(async () => (await m.fil(cle)).find((x) => x.fiche && !x.encours), 'fiche');
  await m.repos(cle);
  assert.match((await m.g({ geste: 'accepter', cle, element: trop.id })).manque, /écrire du code : Mistral|écrire du code : mistral|ne sait pas/);
  await m.g({ geste: 'dire', cle, texte: 'Non, écris ta fiche pour discuter seulement' });
  const bonne = await attendre(async () => (await m.fil(cle)).find((x) => x.fiche && x.id !== trop.id && !x.encours), 'la bonne');
  await m.repos(cle);
  assert.match((await m.g({ geste: 'accepter', cle, element: trop.id, quandMeme: true })).refus, /ne peut pas être acceptée/, 'une fiche remplacée ne compte plus');
  assert.equal((await m.g({ geste: 'accepter', cle, element: bonne.id })).refus, undefined);
  await m.repos(cle);
  const g = (await m.voir(cle)).gens[cle];
  assert.deepEqual([g.poste, g.etape, g.fichier, g.besoins], ['conseiller', 'poste', null, []]);
  assert.match(f.recus.at(-1).messages[0].content, /Ta fiche, que Camille a acceptée[\s\S]*Tu donnes ton avis/);

  // Changer d'IA : le même personnage, sa copie du code, sa fiche dedans, et leurs derniers échanges.
  assert.equal((await m.g({ geste: 'changer', cle, ia: 'claude', modele: 'sonnet' })).refus, undefined);
  await reponse(m, cle, /Bien reçu/);
  await m.repos(cle);
  const apres = (await m.voir(cle)).gens[cle];
  assert.deepEqual([apres.nom, apres.poste, apres.ia, apres.nomModele, apres.fichier], ['Iris', 'conseiller', 'claude', 'Sonnet 9', 'equipe/ROLE-CONSEILLER.md']);
  assert.match(await readFile(join(m.racine, `copie-${cle}`, 'equipe', 'ROLE-CONSEILLER.md'), 'utf8'), /Tu donnes ton avis/);
  assert.match((await m.appels()).findLast((x) => x.recu).recu, /Vos derniers échanges[\s\S]*idée de sticker[\s\S]*autre IA/);
  // Le modèle seul : la même conversation continue.
  await m.g({ geste: 'changer', cle, ia: 'claude', modele: 'haiku' });
  await m.g({ geste: 'dire', cle, texte: 'Toujours là ?' });
  await attendre(async () => (await m.appels()).findLast((x) => x.recu).recu === 'Toujours là ?', 'reçu');
  const a = (await m.appels()).findLast((x) => x.args).args;
  assert.ok(a.includes('--resume') && a[a.indexOf('--model') + 1] === 'haiku');
  await m.repos(cle);

  // Et retour.
  assert.equal((await m.g({ geste: 'changer', cle, ia: 'mistral', modele: 'vent-petit' })).refus, undefined);
  await reponse(m, cle, /commence petit/);
  await m.repos(cle);
  assert.equal(f.recus.at(-1).model, 'vent-petit');
  assert.match(f.recus.at(-1).messages[0].content, /Toujours là \?/);
  assert.match((await m.g({ geste: 'changer', cle, ia: 'jarvis', modele: 'jarvis' })).refus, /a déjà son bureau/);

  // Plus de crédit, une réponse interrompue, une clé retirée.
  f.code = 402;
  await m.g({ geste: 'dire', cle, texte: 'Encore une idée' });
  await attendre(async () => (await m.voir(cle)).gens[cle].maintenant.genre === 'panne', 'panne');
  assert.ok((await m.fil(cle)).some((x) => x.alerte && /plus de crédit/.test(x.texte)));
  assert.equal((await m.fil(cle)).findLast((x) => x.genre === 'patron').etat, 'perdu');
  f.code = 200;
  await m.g({ geste: 'dire', cle, texte: 'parle longtemps' });
  await attendre(async () => (await m.voir(cle)).gens[cle].maintenant.quoi === 'écrit sa réponse', 'elle écrit');
  await m.g({ geste: 'interrompre', cle });
  await m.repos(cle);
  const coupee = (await m.fil(cle)).findLast((x) => x.genre === 'lui');
  assert.ok(coupee.texte.length > 0 && coupee.texte.length < 2300 && !coupee.encours);
  delete m.secrets.mistral;
  await m.g({ geste: 'debrancher', ia: 'mistral' });
  await m.lien.confier();
  await m.g({ geste: 'dire', cle, texte: 'Et là ?' });
  await attendre(async () => (await m.fil(cle)).some((x) => x.alerte && /n’est pas branché/.test(x.texte)), 'dit');

  // La clé n'est écrite nulle part.
  await m.lien.partir();
  for (const x of await readdir(m.donnees, { recursive: true, withFileTypes: true })) if (x.isFile()) assert.ok(!(await readFile(join(x.parentPath, x.name), 'utf8')).includes(f.cle), x.name);
  f.fermer();
  await m.ranger();
});

test('un poste de l’équipe ne reçoit pas une IA qui ne sait pas le tenir ; le modèle choisi reste', { timeout: 120_000 }, async () => {
  const f = await fausseCle();
  const m = await monde({ reglages: reglagesIAs(f) });
  m.secrets.mistral = f.cle;
  await m.lien.confier();
  await m.regler({ equipe: [{ cle: 'senior', traces: { conversations: join(m.racine, 'rien') }, pilote: { dossier: m.depot, modele: 'opus', consigne: 'Tu es le poste senior.' } }] });
  await m.g({ geste: 'demarrer', cle: 'senior' });
  await reponse(m, 'senior', /Bien reçu/);
  await m.repos('senior');
  assert.match((await m.g({ geste: 'changer', cle: 'senior', ia: 'mistral', modele: 'vent-grand', quandMeme: true })).refus, /ne sait pas le faire. Je ne change rien/);
  assert.equal((await m.g({ geste: 'changer', cle: 'senior', ia: 'claude', modele: 'haiku' })).refus, undefined);
  await m.g({ geste: 'quitter', cle: 'senior', quoi: 'pause', comment: 'maintenant' });
  await m.g({ geste: 'demarrer', cle: 'senior' });
  await m.repos('senior');
  assert.equal((await m.voir('senior')).gens.senior.modele, 'haiku', 'remis au travail, il garde le modèle choisi');
  await m.g({ geste: 'quitter', cle: 'senior', quoi: 'pause', comment: 'maintenant' });
  await m.lien.partir();
  f.fermer();
  await m.ranger();
});

test('Jarvis : un code, on lui parle, ses demandes d’accord arrivent ici, et fermé c’est dit', { timeout: 120_000 }, async () => {
  const j = await fauxJarvis();
  const m = await monde({ reglages: reglagesIAs(null, j) });
  const ia = trouverIA(m.lus, 'jarvis');
  assert.match((await ia.brancher('12')).refus, /six chiffres/);
  assert.match((await ia.brancher('000000')).refus, /Code faux/);
  assert.deepEqual(await ia.brancher('123 456'), { secret: j.jeton });
  m.secrets.jarvis = j.jeton;
  await m.lien.confier();
  await m.g({ geste: 'demarrer', cle: 'jarvis' });
  await m.repos('jarvis');
  assert.equal(j.recus.length, 0, 's’asseoir ne lui envoie rien');

  await m.g({ geste: 'dire', cle: 'jarvis', texte: 'Quelle heure est-il ?' });
  await reponse(m, 'jarvis', /^Il est 9 h 30, et ta liste est vide\.$/);
  await m.repos('jarvis');
  assert.deepEqual(j.recus[0], { text: 'Quelle heure est-il ?', conversationId: null, source: 'text' }, 'mot pour mot, rien d’ajouté');
  assert.equal((await m.fil('jarvis')).find((x) => x.genre === 'patron').etat, 'lu');

  const demande = async () => {
    await m.g({ geste: 'dire', cle: 'jarvis', texte: 'Crée un dossier Vacances' });
    return attendre(async () => (await m.fil('jarvis')).find((x) => x.genre === 'accord' && !x.reponse), 'la demande');
  };
  const a = await demande();
  assert.equal(a.exact, 'Créer le dossier « Vacances » dans Documents.');
  assert.equal(j.accords.length, 0);
  await m.g({ geste: 'dire', cle: 'jarvis', texte: 'ça veut dire quoi ?' });
  await reponse(m, 'jarvis', /je n’ai rien fait/);
  await attendre(async () => j.recus.at(-1).text === 'ça veut dire quoi ?', 'sa question part ensuite');
  assert.deepEqual(j.accords, [{ requestId: 'd1', approved: false }]);
  assert.equal(j.recus.at(-1).conversationId, 'c1', 'la même discussion');
  await m.repos('jarvis');
  const b = await demande();
  await m.g({ geste: 'repondre', cle: 'jarvis', element: b.id, oui: true });
  await reponse(m, 'jarvis', /C’est fait/);
  assert.equal(j.accords.at(-1).approved, true);
  await m.repos('jarvis');

  j.partagee = 'commune';
  await m.g({ geste: 'dire', cle: 'jarvis', texte: 'Et maintenant ?' });
  await attendre(async () => j.recus.at(-1).conversationId === 'commune', 'la discussion commune de Jarvis');
  await m.repos('jarvis');
  assert.match((await m.g({ geste: 'dire', cle: 'jarvis', texte: 'x'.repeat(4001) })).refus, /trop long pour Jarvis/);
  assert.match((await m.g({ geste: 'changer', cle: 'jarvis', ia: 'claude', modele: 'sonnet' })).refus, /se choisit chez lui/);

  j.fermer();
  await m.g({ geste: 'dire', cle: 'jarvis', texte: 'Tu es là ?' });
  await attendre(async () => (await m.fil('jarvis')).some((x) => x.alerte && /Jarvis ne répond pas|perdu Jarvis/.test(x.texte)), 'dit');
  assert.equal((await m.fil('jarvis')).findLast((x) => x.genre === 'patron').etat, 'perdu');

  await m.g({ geste: 'debrancher', ia: 'jarvis' });
  assert.equal((await m.voir('jarvis')).gens.jarvis, undefined);
  await m.g({ geste: 'demarrer', cle: 'jarvis' });
  assert.ok((await m.fil('jarvis')).some((x) => /9 h 30/.test(x.texte ?? '')), 'rebranché, la discussion est là');
  await m.lien.partir();
  await m.ranger();
});

test('Jarvis ne reçoit pas la réponse : rien n’est dit accepté, et on peut répondre encore', { timeout: 120_000 }, async () => {
  const j = await fauxJarvis();
  const m = await monde({ reglages: reglagesIAs(null, j) });
  m.secrets.jarvis = j.jeton;
  await m.lien.confier();
  await m.g({ geste: 'demarrer', cle: 'jarvis' });
  await m.repos('jarvis');
  const demande = async () => {
    await m.g({ geste: 'dire', cle: 'jarvis', texte: 'Crée un dossier Vacances' });
    return attendre(async () => (await m.fil('jarvis')).find((x) => x.genre === 'accord' && !x.reponse), 'la demande');
  };
  const relire = async (id) => (await m.fil('jarvis')).find((x) => x.id === id);
  const repondre = (id, oui) => m.g({ geste: 'repondre', cle: 'jarvis', element: id, oui });

  // Il ne reconnaît plus le bureau : c'est sûr, il ne l'a pas.
  const a = await demande();
  for (const oui of [true, false]) {
    j.confirme = () => 401;
    await repondre(a.id, oui);
    const e = await relire(a.id);
    assert.equal(e.reponse, undefined, 'ni acceptée, ni refusée');
    assert.match(e.echec, /n’est pas arrivée à Jarvis. Rien n’a été accepté. .*Rebranche-le/);
    assert.equal((await m.voir('jarvis')).gens.jarvis.demande, true, 'elle attend toujours');
  }
  assert.equal(j.accords.length, 0);
  // Écrire pendant ce temps ne la règle pas non plus.
  await m.g({ geste: 'dire', cle: 'jarvis', texte: 'ça veut dire quoi ?' });
  assert.match((await relire(a.id)).echec, /Rien n’a été accepté/);
  j.confirme = null;
  await repondre(a.id, true);
  assert.deepEqual([(await relire(a.id)).reponse, (await relire(a.id)).echec], ['oui', undefined]);
  await reponse(m, 'jarvis', /C’est fait/);
  await attendre(async () => j.recus.at(-1).text === 'ça veut dire quoi ?', 'son message part ensuite');
  await m.repos('jarvis');

  // Reçue, mais sa réponse se perd en route : la même repart, sans rien accepter deux fois.
  let n = 0;
  j.confirme = () => (++n === 1 ? 'coupe' : null);
  const b = await demande();
  await repondre(b.id, true);
  assert.equal((await relire(b.id)).reponse, 'oui');
  await m.repos('jarvis');
  assert.equal((await m.voir('jarvis')).gens.jarvis.maintenant.genre, 'repos', 'son tour fini ne se rouvre pas');

  // Toujours perdue : on ne sait pas, et on le dit.
  j.confirme = () => 500;
  const c = await demande();
  await repondre(c.id, true);
  const e = await relire(c.id);
  assert.deepEqual([e.reponse, /Je ne sais pas si ta réponse est arrivée/.test(e.texte)], ['incertaine', true]);

  await m.lien.partir();
  j.fermer();
  await m.ranger();
});
