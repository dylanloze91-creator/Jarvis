import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ajouter, arreter, autourDeFiche, demander as poser, direReveil, etiquetteFichier, lireFiche, lireBesoins, lireReveil, nouvelle, prochainReveil, repondre, resumer, suivre } from '../src/etat/conversation.js';
import { refusDeCompte, parametres, phraseOutil, traduire, traduireDemande } from '../electron/ias/claude.mjs';
import { Equipe } from '../electron/equipe.mjs';

const recevoir = (c, x, t) => traduire(x).forEach((n) => suivre(c, n, t));
const demander = (c, id, r, t) => poser(c, traduireDemande(id, r), t);
const dit = (texte) => ({ type: 'assistant', message: { content: [{ type: 'text', text: texte }] } });
const lettre = (text) => ({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });

test('le texte arrive au fil de l’eau dans une seule bulle, et ce que dit un aide n’y entre pas', () => {
  const c = nouvelle();
  ajouter(c, { genre: 'patron', texte: 'Salut', t: 1, etat: 'envoye', uuid: 'u1' });
  recevoir(c, { type: 'user', isReplay: true, uuid: 'u1' }, 2);
  assert.equal(c.fil[0].etat, 'lu');
  recevoir(c, lettre('Bon'), 3);
  recevoir(c, lettre('jour'), 4);
  assert.equal(c.fil[1].texte, 'Bonjour');
  const v = c.v;
  recevoir(c, { ...dit('je suis un aide'), parent_tool_use_id: 'x' }, 5);
  assert.equal(c.v, v);
  recevoir(c, dit('Bonjour.'), 6);
  recevoir(c, { type: 'result', subtype: 'success', is_error: false }, 7);
  assert.deepEqual(c.fil.map((e) => [e.genre, e.texte, e.encours]), [['patron', 'Salut', undefined], ['lui', 'Bonjour.', undefined]]);
  assert.equal(c.maintenant.genre, 'repos');
  assert.ok(c.nonLu);
});

test('ce qu’il fait se dit simplement, et le détail exact reste', () => {
  const c = nouvelle();
  recevoir(c, { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Bash', input: { command: 'cd x && git push origin HEAD:y' } }] } }, 1);
  assert.equal(c.maintenant.quoi, 'envoie son travail');
  recevoir(c, { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'a', content: 'refusé', is_error: true }] } }, 2);
  assert.deepEqual(c.fil[0].liste.map((a) => [a.detail, a.etat, a.rendu]), [['cd x && git push origin HEAD:y', 'rate', 'refusé']]);
  assert.equal(phraseOutil('Read', { file_path: 'C:\\dev\\x\\REGLES.md' }), 'lit REGLES.md');
  assert.equal(phraseOutil('mcp__truc__faire', {}), 'se sert d’un outil');
});

test('une demande reste ouverte jusqu’à la réponse ; un arrêt n’en fait jamais un oui', () => {
  const c = nouvelle();
  const e = demander(c, 'r1', { tool_name: 'Write', input: { file_path: 'a.txt', content: 'x'.repeat(9000) } }, 1);
  assert.equal(c.maintenant.genre, 'attend');
  assert.ok(e.exact.endsWith('x'.repeat(9000)), 'l’action se lit en entier, jamais coupée');
  repondre(c, e, 'non', 2);
  assert.equal(c.maintenant.genre, 'travaille');
  const f = demander(c, 'r2', { tool_name: 'Bash', input: { command: 'ls' } }, 3);
  ajouter(c, { genre: 'patron', texte: 'et ça', t: 3, etat: 'envoye' });
  arreter(c, 4);
  assert.equal(f.reponse, 'annulee');
  assert.equal(c.fil.at(-1).etat, 'perdu');
});

test('la limite de l’abonnement se dit avec son heure', () => {
  const c = nouvelle();
  recevoir(c, { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: 100, unifiedWindows: { five_hour: { utilization: 1, resetsAt: 100 } } } }, 1);
  recevoir(c, { type: 'result', subtype: 'success', is_error: true, result: 'limit' }, 2);
  assert.deepEqual([c.maintenant.genre, c.quota, c.limites.cinqHeures.part], ['quota', 100_000, 1]);
});

test('la fiche se lit, ou dit ce qui lui manque', () => {
  const corps = '# Ton poste\nTu relis les textes et tu signales les fautes, sans jamais les corriger toi-même. Le vérificateur te contrôle.';
  const m = (tete) => `Avant.\n\n\`\`\`fiche\n${tete}\n${corps}\n\`\`\`\nAprès.`;
  assert.deepEqual(lireFiche(m('poste: relecteur\nréveil: aucun')), { poste: 'relecteur', reveil: null, besoins: ['lire', 'coder'], texte: corps, manque: null });
  assert.deepEqual(lireFiche(m('Poste : relecteur\nReveil : chaque heure à la minute 12')).reveil, { minute: 12 });
  assert.match(lireFiche(m('réveil: aucun')).manque, /nom du poste/);
  assert.match(lireFiche(m('poste: relecteur\nréveil: souvent')).manque, /réveil/);
  assert.deepEqual(lireFiche(m('poste: relecteur\nréveil: chaque jour à 9 h\nbesoin: discuter')).besoins, ['seul']);
  assert.deepEqual([lireBesoins('Discuter.'), lireBesoins('lire'), lireBesoins('je ne sais pas')], [[], ['lire'], ['lire', 'coder']]);
  const TOUT = ['lire', 'coder'];
  for (const [ligne, besoins] of [
    ['discuter, lire et écrire du code', TOUT], ['lire et coder', TOUT], ['discuter et lire', ['lire']], ['discuter (parler suffit)', []], ['lire (il faut lire les fichiers du projet)', ['lire']],
    ['Lire les fichiers, corriger les fautes', TOUT], ['discuter surtout, parfois programmer', TOUT], ['pas seulement discuter : coder', TOUT], ['parler avec toi, rien de plus que discuter', TOUT], ['Discuter seulement', []], ['', TOUT],
  ]) assert.deepEqual(lireBesoins(ligne), besoins, ligne);
  const besoinsDe = (tete) => lireFiche(m(`poste: x\nréveil: aucun\n${tete}`)).besoins;
  assert.deepEqual(besoinsDe('besoin:\n- discuter\n- coder'), TOUT, 'en liste, dessous');
  assert.deepEqual(besoinsDe('besoin: discuter\nbesoin: coder'), TOUT);
  assert.deepEqual(besoinsDe('Besoins : lire'), ['lire']);
  assert.equal(lireFiche('Pas de fiche.'), null);
  assert.deepEqual(autourDeFiche(m('poste: x\nréveil: aucun')), ['Avant.', 'Après.']);
  assert.equal(etiquetteFichier('Relecteur d’été'), 'RELECTEUR-D-ETE');
});

test('les réveils : lus, dits, et le prochain tombe juste', () => {
  assert.deepEqual(lireReveil('chaque jour à 9 h 05'), { minute: 5, heures: [9] });
  assert.deepEqual(lireReveil('toutes les heures, à la minute 7.'), { minute: 7 });
  for (const non of ['chaque heure à la minute 75', 'chaque jour à 26 h', 'quand il veut']) assert.equal(lireReveil(non), undefined, non);
  const t = new Date(2026, 11, 30, 9, 5, 30).getTime();
  assert.equal(prochainReveil({ minute: 5, heures: [9] }, t), new Date(2026, 11, 31, 9, 5).getTime());
  assert.equal(prochainReveil({ minute: 40 }, t), new Date(2026, 11, 30, 9, 40).getTime());
  assert.equal(direReveil({ minute: 5, heures: [9] }), 'se réveille à 9 h 05');
});

test('le résumé ne garde que ce qu’ils se sont dit', () => {
  const c = nouvelle();
  ajouter(c, { genre: 'bureau', texte: 'mot du logiciel', t: 1 });
  ajouter(c, { genre: 'patron', texte: 'Relis l’accueil', t: 1, etat: 'lu' });
  ajouter(c, { genre: 'patron', texte: 'jamais arrivé', t: 1, etat: 'perdu' });
  ajouter(c, { genre: 'lui', texte: 'C’est relu.', t: 1 });
  assert.equal(resumer(c), 'Le patron : Relis l’accueil\n\nToi : C’est relu.');
});

test('jamais une clé payante, jamais un outil qui agit avant le oui', () => {
  assert.equal(refusDeCompte({ subscriptionType: 'Claude Max', apiProvider: 'firstParty' }), null);
  assert.match(refusDeCompte({ subscriptionType: 'x', apiKeySource: 'ANTHROPIC_API_KEY' }), /clé payante/);
  assert.match(refusDeCompte({ apiProvider: 'bedrock' }), /autre fournisseur/);
  assert.match(refusDeCompte({}), /pas connecté/);
  const a = parametres({ etape: 'entretien', modele: 'x', session: 's', neuve: true, consigne: '', auto: true });
  assert.ok(a.includes('--restricted') && a.includes('manual') && !a.includes('auto'));
  assert.doesNotMatch(a.join(' '), /bypass|dangerously|--bare/);
});

test('le réveil part une fois, jamais en pause, et pas pendant qu’il travaille', async () => {
  const donnees = await mkdtemp(join(tmpdir(), 'bureau-'));
  let t = new Date(2026, 11, 30, 9, 0).getTime();
  const e = new Equipe({ donnees, noter() {}, horloge: () => t });
  const dits = [];
  const c = nouvelle();
  const p = { cle: 'a', etape: 'poste', reveil: { minute: 5 }, prochain: t + 5 * 60_000, dossier: donnees };
  e.agents.set('a', { p, c, prevenir: (x) => dits.push(x), peutEtreDormir() {} });
  const apres = async (minutes) => {
    t += minutes * 60_000;
    e.battre();
    await new Promise((r) => setTimeout(r, 40));
    return dits.length;
  };
  assert.equal(await apres(4), 0);
  assert.equal(await apres(2), 1);
  assert.equal(await apres(1), 1);
  c.maintenant = { genre: 'travaille', depuis: t };
  assert.equal(await apres(60), 1, 'il travaille déjà');
  c.maintenant = { genre: 'repos', depuis: t };
  p.pause = true;
  assert.equal(await apres(180), 1, 'en pause');
  p.pause = false;
  assert.equal(await apres(1), 2, 'trois réveils manqués n’en font qu’un');
  await e.garder();
  await rm(donnees, { recursive: true, force: true });
});
