/** Le gardien pour de vrai, dans son propre programme, avec un faux Claude Code et un vrai dépôt git. */
import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Lien, joindre } from '../electron/lien.mjs';
import { avecEmbauches } from '../electron/reglages.mjs';
import { preparer } from './faux-depot.mjs';

const attendre = async (f, quoi, ms = 15_000) => {
  for (const fin = Date.now() + ms; Date.now() < fin; ) {
    const x = await f();
    if (x) return x;
    await new Promise((r) => setTimeout(r, 60));
  }
  assert.fail(`trop long : ${quoi}`);
};

async function monde(options) {
  const m = await preparer(options);
  Object.assign(process.env, { FAUX_CLAUDE: m.racine, BUREAU_BATTEMENT: '400' });
  const lien = new Lien(m.donnees);
  const g = (q) => lien.demander(q);
  const voir = (cle) => g({ geste: 'attendre', v: -1, ouverte: cle });
  const fil = async (cle) => (await voir(cle)).fil.change;
  const repos = (cle) => attendre(async () => ['repos', 'panne'].includes((await voir(cle)).gens[cle]?.maintenant.genre) && voir(cle), 'au repos');
  const embaucher = async (nom = 'Nora') => {
    const { cle, refus } = await g({ geste: 'embaucher', nom, modele: 'sonnet' });
    assert.equal(refus, undefined);
    await attendre(async () => (await fil(cle)).some((e) => e.genre === 'lui' && !e.encours), 'son bonjour');
    await repos(cle);
    return cle;
  };
  const pid = async () => (await joindre(m.donnees, { geste: 'bonjour' })).pid;
  let dernier = null;
  const suivi = async () => (dernier = await pid());
  /** Windows ne laisse pas effacer le dossier d'un programme qui finit : on attend sa fin. */
  const ranger = async () => {
    await pid().then((p) => (dernier = p), () => {});
    if (dernier) await attendre(() => !vit(dernier), 'le gardien s’arrête');
    await rm(m.racine, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  };
  return { ...m, lien, g, ranger, voir, fil, repos, embaucher, pid: suivi };
}
const vit = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('embaucher, discuter, dire oui à sa fiche, le retirer, le faire revenir', { timeout: 120_000 }, async () => {
  const m = await monde();
  assert.deepEqual((await m.g({ geste: 'modeles' })).modeles.map((x) => x.nom), ['Opus 9', 'Sonnet 9', 'Haiku 9', 'Zephyr 1', 'Opus 8']);
  assert.match((await m.g({ geste: 'embaucher', nom: '<b>', modele: 'sonnet' })).refus, /petit nom/);
  assert.match((await m.g({ geste: 'embaucher', nom: 'Nora', modele: 'inconnu' })).refus, /modèle/);
  const cle = await m.embaucher();
  assert.match((await m.g({ geste: 'embaucher', nom: 'nora', modele: 'sonnet' })).refus, /déjà/);
  const debut = (await m.appels()).filter((x) => x.args?.includes('--session-id')).at(-1);
  assert.ok(debut.args.includes('--restricted'), 'avant le oui, aucun outil qui écrit');
  assert.equal(debut.args[debut.args.indexOf('--tools') + 1], 'Read,Glob,Grep,AskUserQuestion');
  assert.equal(debut.cwd, join(m.racine, `copie-${cle}`), 'dans sa copie, à lui');
  assert.equal(debut.electron, null);
  assert.match(debut.args[debut.args.indexOf('--append-system-prompt') + 1], /Tu parles avec Camille/, 'son nom vient du rapport de l’équipe');

  // Deuxième serrure : même si un outil qui agit se présentait, le bureau le refuse sans déranger.
  await m.g({ geste: 'dire', cle, texte: 'Envoie ton travail' });
  await attendre(async () => (await m.appels()).find((x) => x.reponse), 'le refus');
  assert.equal((await m.appels()).findLast((x) => x.reponse).reponse.behavior, 'deny');
  assert.ok(!(await m.fil(cle)).some((e) => e.genre === 'accord'));
  await m.repos(cle);

  await m.g({ geste: 'dire', cle, texte: 'Écris ta fiche' });
  const e = await attendre(async () => (await m.fil(cle)).find((x) => x.fiche), 'sa fiche');
  assert.equal(e.fiche.poste, 'relecteur des textes');
  assert.equal(e.fiche.manque, null);
  await m.repos(cle);
  assert.deepEqual((await m.fil(cle)).filter((x) => x.genre === 'patron').map((x) => x.etat), ['lu', 'lu']);
  assert.equal((await m.g({ geste: 'accepter', cle, element: e.id })).refus, undefined);
  assert.match(await readFile(join(m.racine, `copie-${cle}`, 'equipe', 'ROLE-RELECTEUR-DES-TEXTES.md'), 'utf8'), /Tu relis les textes[\s\S]*Réveil : ne se réveille pas seul/);
  await attendre(async () => (await m.fil(cle)).some((x) => x.genre === 'lui' && /première petite tâche/.test(x.texte) && !x.encours), 'prêt');
  const apres = (await m.appels()).filter((x) => x.args).at(-1);
  assert.ok(!apres.args.includes('--restricted') && apres.args.includes('--resume'), 'la même conversation, avec ses outils');
  assert.match(apres.args[apres.args.indexOf('--append-system-prompt') + 1], /reste sur ce PC/);
  const { equipe } = await avecEmbauches({ equipe: [] }, m.donnees);
  assert.equal(equipe[0].poste, 'relecteur des textes');

  // Le retirer : sa fiche n'est pas encore envoyée, ça se dit d'abord.
  await m.repos(cle);
  assert.deepEqual((await m.g({ geste: 'quitter', cle, quoi: 'retirer' })).reste, { fichiers: 1, envois: 0 });
  assert.equal((await m.voir(cle)).gens[cle].etape, 'poste');
  await m.g({ geste: 'quitter', cle, quoi: 'retirer', comment: 'maintenant' });
  assert.equal((await avecEmbauches({ equipe: [] }, m.donnees)).equipe.length, 0, 'sa place est libre');
  assert.match((await m.g({ geste: 'dire', cle, texte: 'coucou' })).refus, /plus là/);
  await m.g({ geste: 'revenir', cle });
  await m.repos(cle);
  assert.ok((await m.fil(cle)).some((x) => x.fiche), 'il revient avec son histoire');

  // Le bureau se ferme, personne ne travaille : plus rien ne reste.
  const pid = await m.pid();
  await m.lien.partir();
  await attendre(() => !vit(pid), 'le gardien s’arrête');
  await m.ranger();
});

test('un accord se demande avec l’action exacte, et rien ne passe sans un clic', { timeout: 120_000 }, async () => {
  const m = await monde();
  const cle = await m.embaucher();
  await m.g({ geste: 'dire', cle, texte: 'Écris ta fiche' });
  const f = await attendre(async () => (await m.fil(cle)).find((x) => x.fiche && !x.encours), 'fiche');
  await m.repos(cle);
  await m.g({ geste: 'accepter', cle, element: f.id });
  await attendre(async () => (await m.fil(cle)).some((x) => /première petite/.test(x.texte ?? '')), 'prêt');
  await m.repos(cle);
  const demande = async (n) => {
    await m.g({ geste: 'dire', cle, texte: `Envoie ton travail (${n})` });
    return attendre(async () => (await m.fil(cle)).find((x) => x.genre === 'accord' && !x.reponse), 'la demande');
  };
  const reponses = async () => (await m.appels()).filter((x) => x.reponse).map((x) => x.reponse);

  const a = await demande(1);
  assert.equal(a.exact, 'git push origin HEAD:essai');
  assert.equal((await m.voir(cle)).gens[cle].demande, true);
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal((await reponses()).length, 0, 'jamais accepté d’office');
  // Il demande d'abord ce que ça veut dire : ce n'est pas un accord.
  await m.g({ geste: 'dire', cle, texte: 'ça veut dire quoi ?' });
  await attendre(async () => (await reponses()).length === 1, 'réponse');
  assert.equal((await reponses())[0].behavior, 'deny');
  assert.match((await reponses())[0].message, /ça veut dire quoi/);
  await m.repos(cle);
  assert.equal((await m.fil(cle)).findLast((x) => x.genre === 'patron').etat, 'lu');
  assert.match((await m.g({ geste: 'repondre', cle, element: a.id, oui: true })).refus, /n’attend plus/);

  const b = await demande(2);
  await m.g({ geste: 'repondre', cle, element: b.id, oui: true });
  await attendre(async () => (await reponses()).length === 2, 'réponse');
  assert.deepEqual((await reponses())[1], { behavior: 'allow', updatedInput: { command: 'git push origin HEAD:essai', description: 'Push' } });
  await m.repos(cle);

  await m.g({ geste: 'dire', cle, texte: 'Occupe-toi des titres' });
  const q = await attendre(async () => (await m.fil(cle)).find((x) => x.genre === 'question' && !x.reponse), 'question');
  await m.g({ geste: 'repondre', cle, element: q.id, choix: { 'Je corrige aussi les titres ?': 'Non' } });
  await attendre(async () => (await m.fil(cle)).some((x) => x.texte === 'Compris : Non.' && !x.encours), 'compris');

  // Le bureau fermé pendant qu'il attend une réponse : il continue, et on le retrouve.
  await m.repos(cle);
  const c = await demande(3);
  const pid = await m.pid();
  await m.lien.partir();
  await new Promise((r) => setTimeout(r, 1500));
  assert.ok(vit(pid));
  const autre = new Lien(m.donnees);
  assert.equal((await autre.demander({ geste: 'attendre', v: -1, ouverte: cle })).fil.change.find((x) => x.id === c.id).reponse, undefined);
  assert.equal(await m.pid(), pid, 'le même gardien');
  await autre.demander({ geste: 'repondre', cle, element: c.id, oui: false });
  await autre.demander({ geste: 'quitter', cle, quoi: 'pause', comment: 'maintenant' });
  await autre.partir();
  await attendre(() => !vit(pid), 'fini');
  await m.ranger();
});

test('un programme mort, une conversation perdue, une clé payante, une interruption : dit, et rien n’est perdu', { timeout: 120_000 }, async () => {
  const m = await monde();
  const cle = await m.embaucher('Zoé');
  await m.g({ geste: 'dire', cle, texte: 'meurs' });
  await attendre(async () => (await m.voir(cle)).gens[cle].maintenant.genre === 'panne', 'panne');
  assert.ok((await m.fil(cle)).some((x) => x.alerte && /arrêté tout seul/.test(x.texte)));

  // Sa conversation a disparu : une neuve, qui reçoit leurs derniers échanges, et c'est dit.
  const session = (await m.appels()).findLast((x) => x.args?.includes('--session-id')).args;
  await rm(join(m.racine, `${session[session.indexOf('--session-id') + 1]}.session`));
  await m.g({ geste: 'dire', cle, texte: 'Tu es là ?' });
  await attendre(async () => (await m.fil(cle)).some((x) => x.texte === 'Bien reçu.' && !x.encours), 'il répond');
  assert.ok((await m.fil(cle)).some((x) => x.genre === 'note' && /neuve/.test(x.texte)));
  assert.match((await m.appels()).findLast((x) => x.recu).recu, /Vos derniers échanges[\s\S]*Toi : Bonjour[\s\S]*Tu es là \?$/);
  await m.repos(cle);

  await m.g({ geste: 'dire', cle, texte: 'parle longtemps' });
  await attendre(async () => (await m.voir(cle)).gens[cle].maintenant.quoi === 'écrit sa réponse', 'il écrit');
  await m.g({ geste: 'interrompre', cle });
  await m.repos(cle);

  await m.g({ geste: 'quitter', cle, quoi: 'pause', comment: 'maintenant' });
  await writeFile(join(m.racine, 'cle-payante'), '');
  const avant = (await m.appels()).filter((x) => x.recu).length;
  await m.g({ geste: 'dire', cle, texte: 'Bonjour' });
  await attendre(async () => (await m.fil(cle)).some((x) => /clé payante/.test(x.texte)), 'refus');
  assert.equal((await m.appels()).filter((x) => x.recu).length, avant, 'rien n’est parti');
  assert.equal((await m.fil(cle)).findLast((x) => x.genre === 'patron').etat, 'perdu', 'son texte est gardé, et marqué pas arrivé');
  await rm(join(m.racine, 'cle-payante'));

  // Le tuyau ne répond qu'à qui a le mot de passe.
  await writeFile(join(m.donnees, 'agents', 'gardien.cle'), 'x'.repeat(64));
  assert.deepEqual(await joindre(m.donnees, { geste: 'bonjour' }), { refus: 'non' });
  assert.doesNotMatch(await readFile(join(m.donnees, 'agents', 'gardien.txt'), 'utf8'), /Bonjour|Zoé|meurs/, 'le journal ne dit pas ce qui s’écrit');
  process.kill(Number(/prêt \((\d+)\)/.exec(await readFile(join(m.donnees, 'agents', 'gardien.txt'), 'utf8'))[1]));
  await m.ranger();
});

test('un agent de l’équipe reprend ici sa place, pas pendant que sa fenêtre travaille', { timeout: 120_000 }, async () => {
  const m = await monde();
  const traces = join(m.racine, 'traces');
  const pilote = { dossier: m.depot, modele: 'opus', consigne: 'Tu es le poste senior. Lis ta fiche.' };
  const r = JSON.parse(await readFile(join(m.donnees, 'reglages.json'), 'utf8'));
  await writeFile(join(m.donnees, 'reglages.json'), JSON.stringify({ ...r, equipe: [{ cle: 'senior', traces: { conversations: traces }, pilote }] }));
  const { mkdir } = await import('node:fs/promises');
  await mkdir(traces);
  await writeFile(join(traces, 'autre.jsonl'), '{}');
  assert.match((await m.g({ geste: 'demarrer', cle: 'senior' })).refus, /fenêtre PowerShell/);
  assert.equal((await m.g({ geste: 'demarrer', cle: 'senior', force: true })).refus, undefined);
  await attendre(async () => (await m.fil('senior')).some((x) => x.genre === 'lui' && !x.encours), 'il répond');
  assert.match((await m.appels()).findLast((x) => x.recu).recu, /^\[Le bureau\] Tu es le poste senior/);
  const a = (await m.appels()).findLast((x) => x.args).args;
  assert.equal(a[a.indexOf('--permission-mode') + 1], 'auto');
  assert.ok(a.includes('CronCreate,CronDelete,CronList,ScheduleWakeup'), 'un seul réveil : celui du bureau');
  await m.repos('senior');
  // Une conversation neuve : le même agent, avec leurs derniers échanges.
  await m.g({ geste: 'dire', cle: 'senior', texte: 'Garde ça en tête' });
  await m.repos('senior');
  await m.g({ geste: 'neuve', cle: 'senior' });
  await attendre(async () => /Garde ça en tête/.test((await m.appels()).findLast((x) => x.recu).recu), 'résumé transmis');
  await m.repos('senior');
  await m.g({ geste: 'quitter', cle: 'senior', quoi: 'pause' });
  assert.match((await m.g({ geste: 'dire', cle: 'senior', texte: 'ho' })).refus, /pause/);
  await m.lien.partir();
  await m.ranger();
});
