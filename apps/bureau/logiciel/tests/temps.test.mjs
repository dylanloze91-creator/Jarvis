import assert from 'node:assert/strict';
import { appendFile, mkdir, mkdtemp, readFile, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Temps } from '../electron/temps.mjs';
import { aplatir, avancer, debutDeSession, debutDuJour, enCours, lireMission, lireReponses, reperer, sansJeu, septJours, sessionMaintenant, sommes, MIN } from '../src/etat/temps.js';
import { calculer, lireCarte } from '../src/etat/lecture.js';

const T0 = Date.parse('2026-12-29T09:00:00Z');
const a = (min) => T0 + min * MIN;
const iso = (min) => new Date(a(min)).toISOString();
const SECRET = 'phrase-que-personne-ne-doit-voir';
const demande = (min) => ({ type: 'user', timestamp: iso(min), message: { content: SECRET } });
const outil = (min, id, name = 'Bash') => ({ type: 'assistant', timestamp: iso(min), message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input: { command: SECRET } }] } });
const rendu = (min, id) => ({ type: 'user', timestamp: iso(min), message: { content: [{ type: 'tool_result', tool_use_id: id, content: SECRET }] } });
const fin = (min) => ({ type: 'assistant', timestamp: iso(min), message: { stop_reason: 'end_turn', content: [{ type: 'text', text: SECRET }] } });
const session = (...lignes) => { const s = debutDeSession(); for (const l of lignes) avancer(s, reperer(l)); return s; };
const minutes = (morceaux) => Object.fromEntries(Object.entries(sommes(aplatir(morceaux), 0, Infinity)).filter(([, ms]) => ms).map(([g, ms]) => [g, Math.round((ms / MIN) * 10) / 10]));

test('une session de cinq heures dont trois à attendre un essai : deux heures de travail', () => {
  const l = [demande(0)];
  for (let i = 0; i < 12; i++) l.push(outil(i * 10 + 9.5, `c${i}`), rendu(i * 10 + 10, `c${i}`));
  l.push(outil(120.1, 'long'), rendu(300, 'long'), fin(301));
  const s = session(...l);
  const m = minutes(s.morceaux);
  assert.ok(Math.abs(m.travail - 121) < 1 && Math.abs(m.attente - 180) < 1, JSON.stringify(m));
  assert.deepEqual(sessionMaintenant(s, a(400)), { genre: 'repos', depuis: a(301) });
  assert.deepEqual(enCours(s, a(400)), []);
});

test('ni le repos, ni un PC en veille, ni un sous-agent ne deviennent du travail', () => {
  assert.deepEqual(minutes(session(demande(0), fin(5), demande(200), fin(210)).morceaux), { travail: 15 });
  assert.deepEqual(minutes(session(demande(0), fin(500)).morceaux), {}, 'une réponse de huit heures : le PC dormait');
  assert.deepEqual(minutes(session(demande(0), { ...outil(1, 'x'), isSidechain: true }, fin(5)).morceaux), { travail: 5 });
  assert.deepEqual(minutes(session(demande(0), { type: 'user', timestamp: iso(2), message: { content: [{ type: 'text', text: '[Request interrupted by user]' }] } }, demande(10), fin(12)).morceaux), { travail: 4 });
});

test('des commandes en même temps, une question au patron, le quota', () => {
  assert.deepEqual(minutes(session(demande(0), outil(1, 'a'), outil(1, 'b'), rendu(2, 'a'), rendu(11, 'b'), fin(12)).morceaux), { travail: 2, attente: 10 });
  const q = session(demande(0), outil(1, 'a', 'AskUserQuestion'));
  assert.equal(sessionMaintenant(q, a(30)).genre, 'accord');
  avancer(q, reperer(rendu(31, 'a')));
  assert.deepEqual(minutes(q.morceaux), { travail: 1, accord: 30 });
  const s = session(demande(0), { type: 'assistant', timestamp: iso(1), isApiErrorMessage: true, error: 'rate_limit', message: { content: [] } });
  assert.deepEqual(sessionMaintenant(s, a(60)), { genre: 'quota', depuis: a(1) });
  assert.equal(minutes([...s.morceaux, ...enCours(s, a(61))]).quota, 60);
});

test('en ce moment : il travaille, il attend, ou on ne sait plus', () => {
  const pense = session(demande(0));
  assert.deepEqual(sessionMaintenant(pense, a(3)), { genre: 'travail', depuis: a(0) });
  assert.equal(sessionMaintenant(pense, a(40)).genre, 'inconnu');
  const essai = session(demande(0), outil(1, 'x'));
  assert.equal(sessionMaintenant(essai, a(1.5)).genre, 'travail');
  assert.equal(sessionMaintenant(essai, a(20)).genre, 'attente');
  assert.equal(sessionMaintenant(essai, a(600)).genre, 'inconnu');
});

test('deux sessions en même temps ne comptent qu’une fois ; un jeu n’est pas du travail', () => {
  assert.deepEqual(minutes([{ de: a(0), a: a(10), genre: 'travail' }, { de: a(5), a: a(20), genre: 'attente' }, { de: a(2), a: a(8), genre: 'travail' }]), { travail: 10, attente: 10 });
  assert.deepEqual(minutes(sansJeu([{ de: a(0), a: a(60), genre: 'travail' }], [{ de: a(10), a: a(30) }, { de: a(50), a: a(90) }])), { travail: 30, jeu: 30 });
});

const etape = (id, de, a2, plus = {}) => ({ id, actor: 'CODER', label: id, status: a2 === null ? 'running' : 'done', model: 'qwen4:35b', startedAt: a(de), ...(a2 === null ? {} : { finishedAt: a(a2) }), ...plus });
const mission = (steps, plus = {}) => ({ id: 'm', status: 'finished', verdict: 'success', request: 'Ajoute un bouton.', summary: 'Tout est vert. Le reste.', createdAt: a(0), updatedAt: a(60), answers: [], steps, ...plus });
const lire = (m, plus = {}) => lireMission(m, { modele: 'qwen4', ecrit: a(60), maintenant: a(60), ...plus });

test('une mission : le modèle suivi travaille, les essais et les autres modèles non', () => {
  const m = lire(mission([etape('plan-1', 0, 5), etape('edit-1', 5, 20), etape('test-1', 20, 28, { actor: 'TESTER', model: undefined }), etape('review-1', 28, 30, { model: 'ornith:9b' })]));
  assert.deepEqual(minutes(m.morceaux), { travail: 20, attente: 10 });
  assert.equal(m.maintenant, null);
  assert.equal(m.mission.resultat, 'reussie');
  assert.deepEqual(lire(mission([], { verdict: 'failed', status: 'failed' })).mission.raison, 'Tout est vert.');
  assert.equal(lire(mission([], { verdict: null })).mission.resultat, 'a-verifier');
});

test('une mission en cours : son étape, depuis quand ; coupée net, elle ne travaille plus', () => {
  const m = mission([etape('plan-1', 0, 5), etape('edit-1', 5, null)], { status: 'task', verdict: null });
  assert.deepEqual(lire(m, { ecrit: a(10), maintenant: a(20) }).maintenant, { genre: 'travail', depuis: a(5), quoi: 'edit-1', mission: 'Ajoute un bouton.' });
  const morte = lire(m, { ecrit: a(10), maintenant: a(300) });
  assert.equal(morte.maintenant.genre, 'inconnu');
  assert.equal(morte.mission.resultat, 'coupee');
  assert.deepEqual(minutes(morte.morceaux), { travail: 10 }, 'comptée jusqu’à sa dernière trace');
  assert.equal(lire(m, { ecrit: a(10), maintenant: a(20), derniere: false }).maintenant.genre, 'inconnu', 'une plus récente existe');
  const question = mission([etape('goal', 0, null, { status: 'waiting' })], { status: 'waiting-answers', verdict: null });
  const q = lire(question, { ecrit: a(4), maintenant: a(90), reponses: [a(4)] });
  assert.deepEqual([q.maintenant.genre, q.maintenant.depuis], ['accord', a(4)]);
  assert.deepEqual(minutes(q.morceaux), { travail: 4, accord: 86 });
});

test('l’heure du ménage n’est pas l’heure de l’arrêt', () => {
  const m = mission([etape('edit-1', 0, 600, { status: 'skipped' })], { status: 'cancelled', verdict: 'stopped' });
  assert.deepEqual(minutes(lire(m, { reponses: [a(3), a(9)] }).morceaux), { travail: 9 });
  assert.deepEqual(minutes(lire(m).morceaux), {}, 'sans trace : rien, plutôt que dix heures');
  const repondue = mission([etape('goal', 0, 120)], { answers: [{ question: 'q', answer: 'r' }] });
  assert.deepEqual(minutes(lire(repondue, { reponses: [a(5)] }).morceaux), { travail: 5, accord: 115 });
});

test('une mission par la commande : chaque réponse à la seconde, les essais entre deux', () => {
  const r = [{ t: a(0), ms: 4 * MIN, modele: 'qwen4:35b' }, { t: a(4), ms: 6 * MIN, modele: 'qwen4:35b' }, { t: a(15), ms: 2 * MIN, modele: 'ornith' }];
  assert.deepEqual(minutes(lireReponses(r, 'qwen4')), { travail: 10, attente: 7 });
});

test('les jours à l’heure de l’équipe, changement d’heure compris', () => {
  const f = 'Europe/Paris';
  assert.equal(new Date(debutDuJour(Date.parse('2026-12-29T23:30:00Z'), f)).toISOString(), '2026-12-29T23:00:00.000Z');
  assert.equal(new Date(debutDuJour(Date.parse('2026-10-25T12:00:00Z'), f)).toISOString(), '2026-10-24T22:00:00.000Z');
  assert.equal(new Date(debutDuJour(Date.parse('2026-03-29T12:00:00Z'), f)).toISOString(), '2026-03-28T23:00:00.000Z');
  const j = septJours(Date.parse('2026-10-27T12:00:00Z'), f);
  assert.equal(j.length, 7);
  assert.ok(j.every((x, i) => !i || x.a === j[i - 1].de));
});

const jsonl = (...l) => l.map((x) => JSON.stringify(x)).join('\n') + '\n';
test('les vrais fichiers : lus à la suite, gardés sans un mot de texte, absents = inconnu', async () => {
  const base = await mkdtemp(join(tmpdir(), 'temps-'));
  const conv = join(base, 'conv');
  const missions = join(base, 'essai', 'code', 'projects', 'jarvis', 'missions');
  const commande = join(base, 'commande', 'une');
  await mkdir(conv, { recursive: true });
  await mkdir(join(missions, 'm1'), { recursive: true });
  await mkdir(join(commande, 'essai-1'), { recursive: true });
  const f = join(conv, 's.jsonl');
  const entiere = jsonl(demande(0), outil(2, 'a'), rendu(12, 'a'));
  await writeFile(f, `pas du json\n${entiere}${JSON.stringify(fin(14)).slice(0, 40)}`);
  await writeFile(join(missions, 'm1.json'), JSON.stringify(mission([etape('edit-1', 5, null)], { status: 'task', verdict: null })));
  await writeFile(join(missions, 'm1', 'reflexion.txt'), `=== ${iso(9)} · qwen4:35b · think=true\n${SECRET}\n\n`);
  await writeFile(join(missions, 'abime.json'), '{');
  await writeFile(join(commande, 'mission.json'), JSON.stringify({ demande: { texte: 'Corrige ceci.' }, essais: [{ debut: iso(-60), dureeMs: 20 * MIN, resultat: 'rate', raison: 'Un essai rouge.' }] }));
  await writeFile(join(commande, 'essai-1', 'reponses.jsonl'), jsonl({ le: iso(-60), dureeMs: 5 * MIN, modele: 'qwen4:35b', demande: { messages: [SECRET] } }));
  for (const x of [f, join(missions, 'm1.json'), join(missions, 'm1', 'reflexion.txt'), join(commande, 'essai-1', 'reponses.jsonl')]) await utimes(x, a(12) / 1000, a(12) / 1000);
  let t = a(13);
  const fichier = join(base, 'temps.json');
  const equipe = [
    { cle: 'dev', traces: { conversations: conv } }, { cle: 'absent', traces: { conversations: '%RIEN_DE_TEL%/x' } }, { cle: 'sans' },
    { cle: 'robot', traces: { modele: 'qwen4', missions: [join(base, 'essai', '*', 'projects', '*', 'missions')], commandes: join(base, 'commande', '*') } },
  ];
  const lecteur = new Temps({ fichier, horloge: () => t });
  const un = (await lecteur.lire(equipe)).postes;
  assert.deepEqual(minutes(un.dev.morceaux), { travail: 3, attente: 10 });
  assert.equal(un.dev.maintenant.genre, 'travail');
  assert.deepEqual(un.absent, { source: false });
  assert.equal('sans' in un, false);
  assert.deepEqual(minutes(un.robot.morceaux), { travail: 13 });
  assert.deepEqual([un.robot.maintenant.genre, un.robot.maintenant.depuis], ['travail', a(5)]);
  assert.deepEqual(un.robot.missions.map((m) => m.resultat), ['en-cours', 'ratee']);

  // La suite de la conversation, dans une autre ouverture du bureau ; et une partie de jeu.
  await writeFile(f, `pas du json\n${entiere}`);
  await appendFile(f, jsonl(fin(14)));
  t = a(20);
  const rouvert = new Temps({ fichier, horloge: () => t });
  await rouvert.noterJeu(true);
  t = a(20.5);
  await rouvert.noterJeu(true);
  const deux = (await rouvert.lire(equipe)).postes;
  assert.deepEqual(minutes(deux.dev.morceaux), { travail: 4, attente: 10 });
  assert.deepEqual(deux.dev.maintenant, { genre: 'repos', depuis: a(14) });
  assert.equal(deux.robot.maintenant.genre, 'jeu');
  assert.equal(minutes(deux.robot.morceaux).jeu, 0.5);
  assert.ok(!(await readFile(fichier, 'utf8')).includes(SECRET) && !JSON.stringify([un, deux]).includes(SECRET));
});

test('ce que ses cartes ont donné : bonnes du premier coup, renvoyées', () => {
  const reglages = { fuseau: 'UTC', minutesSansNouvelles: 75, equipe: [{ cle: 'dev', nom: 'A', poste: 'senior', signatures: ['senior'] }, { cle: 'essai', nom: 'B', poste: 'testeur', signatures: ['testeur'], juge: true }] };
  const carte = (id, statut, ...l) => lireCarte(`${id}-x.md`, `---\nstatut: ${statut}\npour: senior\n---\n# ${id} — T\n\n${l.join('\n')}`, { fuseau: 'UTC', maintenant: a(60) });
  const e = calculer({ cartes: [
    carte('10', 'validee', '- 29/12, 8 h (senior) : à vérifier.', '- 29/12, 9 h (testeur) : validée.'),
    carte('11', 'validee', '- 29/12, 6 h (senior) : à vérifier.', '- 29/12, 7 h (testeur) : à corriger. Raté.', '- 29/12, 8 h (senior) : à vérifier.', '- 29/12, 9 h (testeur) : validée.'),
    carte('12', 'a-verifier', '- 29/12, 9 h (senior) : à vérifier.'),
  ], rapport: { patron: 'Zoé', rubriques: [] } }, reglages, a(60));
  assert.deepEqual(e.personnes[0].bilan, { rendues: 3, jugees: 2, premierCoup: 1, renvoyees: 1, aJuge: 0 });
  assert.deepEqual(e.personnes[1].bilan, { rendues: 0, jugees: 0, premierCoup: 0, renvoyees: 0, aJuge: 2 });
});

const ligne = (min, content, plus = {}) => ({ type: 'user', timestamp: iso(min), message: { content }, ...plus });
const locales = [
  ['une commande locale', ligne(3, '<command-name>/model</command-name>\n<command-message>model</command-message>')],
  ['sa sortie', ligne(3, '<local-command-stdout>Set model</local-command-stdout>')],
  ['une ligne isMeta', ligne(3, [{ type: 'text', text: 'Caveat: …' }], { isMeta: true })],
  ['un résumé de compactage', ligne(3, 'This session is being continued…', { isCompactSummary: true })],
  ['une commande tapée avec « ! »', ligne(3, '<bash-input>dir</bash-input>')],
];

test('une ligne que Claude Code écrit seul n’est pas du travail', () => {
  for (const [quoi, l] of locales) {
    const s = session(demande(0), fin(2), l);
    assert.equal(sessionMaintenant(s, a(4)).genre, 'repos', quoi);
    avancer(s, reperer(demande(17)));
    avancer(s, reperer(fin(18)));
    assert.deepEqual(minutes(s.morceaux), { travail: 3 }, quoi);
  }
  // le modèle répond à l'une d'elles (commande maison, relance automatique) : ce temps-là est à lui
  assert.deepEqual(minutes(session(demande(0), fin(2), locales[0][1], locales[2][1], fin(8)).morceaux), { travail: 7 });
  // ajoutée au milieu d'une réponse : rien n'est perdu
  assert.deepEqual(minutes(session(demande(0), ligne(0.1, 'rappel', { isMeta: true }), fin(5)).morceaux), { travail: 5 });
});

test('une demande restée sans réponse ne compte pas : seule une ligne du modèle prouve qu’il travaillait', () => {
  const s = session(demande(0), demande(10));
  assert.deepEqual(sessionMaintenant(s, a(12)), { genre: 'travail', depuis: a(10) });
  avancer(s, reperer(fin(12)));
  assert.deepEqual(minutes(s.morceaux), { travail: 2 });
});

test('Qwen 4 sous tous ses noms, et lui seul', () => {
  const dix = (nom) => minutes(lire(mission([etape('edit-1', 0, 10, { model: nom })])).morceaux);
  const parCommande = (nom) => minutes(lireReponses([{ t: a(0), ms: 10 * MIN, modele: nom }], 'qwen4'));
  for (const nom of ['qwen4:35b-a3b', 'qwen4-code:latest', 'Qwen/Qwen4-35B-A3B', 'hf.co/unsloth/Qwen4-35B-A3B-GGUF:Q4_K_M', 'qwen-4:35b']) {
    assert.deepEqual(dix(nom), { travail: 10 }, nom);
    assert.deepEqual(parCommande(nom), { travail: 10 }, nom);
  }
  for (const nom of ['qwen2.5:7b', 'qwen4.5:9b', 'qwen40:1b', 'ornith:9b']) {
    assert.deepEqual(dix(nom), { attente: 10 }, nom);
    assert.deepEqual(parCommande(nom), { attente: 10 }, nom);
  }
});

// Les dossiers des réglages livrés, rejoués dans un dossier d'essai : ce sont ceux où Jarvis écrit vraiment sur le PC.
test('les réglages livrés trouvent les missions des fenêtres d’essai et du Jarvis installé', async () => {
  const base = await mkdtemp(join(tmpdir(), 'traces-'));
  const { equipe } = JSON.parse(await readFile(new URL('../reglages.json', import.meta.url), 'utf8'));
  const { traces } = equipe.find((x) => x.cle === 'jarvis');
  const ici = (motif) => motif.replace('C:\\dev\\jarvis-data', join(base, 'data')).replace('%APPDATA%', join(base, 'appdata'));
  const lieux = ['data/essai-fenetre', 'data/essai-fenetre-2', 'data/jarvis-essai/code', 'data/jarvis-essai/installe'].map((d) => `${d}/donnees`).concat('appdata/@jarvis/desktop');
  for (const [i, lieu] of lieux.entries()) {
    const d = join(base, lieu, 'developer', 'projects', 'jarvis', 'missions');
    await mkdir(d, { recursive: true });
    await writeFile(join(d, `m${i}.json`), JSON.stringify(mission([etape('edit-1', 5, 10)], { id: `m${i}`, request: lieu, createdAt: a(i) })));
    await utimes(join(d, `m${i}.json`), a(12) / 1000, a(12) / 1000);
  }
  const lecteur = new Temps({ fichier: join(base, 'temps.json'), horloge: () => a(13) });
  const lu = await lecteur.lire([{ cle: 'jarvis', traces: { modele: 'qwen4', missions: traces.missions.map(ici), commandes: ici(traces.commandes) } }]);
  assert.deepEqual((lu.postes.jarvis.missions ?? []).map((m) => m.quoi).sort(), [...lieux].sort());
});
