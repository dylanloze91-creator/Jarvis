import { describe, expect, it } from 'vitest';
import type { PenseBeteAction } from './actions.js';
import { readPenseBete, resolvePending, type PenseBeteDecision, type PenseBetePending } from './lecture.js';

/** Mercredi 23 décembre 2026, 14 h. */
const NOW = new Date(2026, 11, 23, 14, 0, 0);
const context = { now: NOW, lists: ['Perso', 'rover', "Driver's Ink"], notes: ['Notes rapides', 'rover', 'filament ASA'] };

function read(text: string, extra: Partial<typeof context & { ringing: boolean }> = {}): PenseBeteDecision {
  return readPenseBete(text, { ...context, ...extra });
}

function action(text: string, extra: Partial<typeof context & { ringing: boolean }> = {}): PenseBeteAction {
  const decision = read(text, extra);
  if (decision.kind !== 'act') throw new Error(`« ${text} » : attendu une action, reçu ${JSON.stringify(decision)}`);
  return decision.action;
}

function at(day: number, hour: number, minute = 0, month = 11, year = 2026): number {
  return new Date(year, month, day, hour, minute, 0, 0).getTime();
}

describe('listes de choses à faire : ce qui est pris', () => {
  const adds: Array<[string, string[], string | undefined]> = [
    ['ajoute acheter des inserts M3 à ma liste', ['acheter des inserts M3'], undefined],
    ['Jarvis, ajoute acheter des inserts M3 à ma liste s’il te plaît', ['acheter des inserts M3'], undefined],
    ['ajoute sur ma liste acheter du pain', ['acheter du pain'], undefined],
    ['Ajouté sur ma liste rappeler le garage', ['rappeler le garage'], undefined],
    ['rajoute commander des roues à ma liste rover', ['commander des roues'], 'rover'],
    ['ajoute à ma liste rover commander des roues', ['commander des roues'], 'rover'],
    ['mets vérifier les stocks sur la liste Driver’s Ink', ['vérifier les stocks'], 'Driver’s Ink'],
    ['tu peux ajouter du filament PETG à ma liste ?', ['du filament PETG'], undefined],
    ['est-ce que tu peux me mettre appeler le plombier sur ma liste', ['appeler le plombier'], undefined],
    ['note acheter du scotch dans ma liste', ['acheter du scotch'], undefined],
    ['ajoute du lait, des œufs et du pain à ma liste de courses', ['du lait', 'des œufs', 'du pain'], 'courses'],
    ['ajoute à ma liste de courses du beurre', ['du beurre'], 'courses'],
    ['ajoute à ma liste projets : finir le boîtier', ['finir le boîtier'], 'projets'],
    ['nouvelle tâche : ranger l’atelier', ['ranger l’atelier'], undefined],
    ['ajoute une tâche nettoyer la buse', ['nettoyer la buse'], undefined],
    ['ajoute ça à mes tâches : envoyer la facture', ['envoyer la facture'], undefined],
    ['faudrait que je pense à racheter du vinyle', ['racheter du vinyle'], undefined],
    ['il faut que je pense à commander des vis', ['commander des vis'], undefined],
    ['je dois pas oublier de rendre les clés', ['rendre les clés'], undefined],
    ['Note les informations sur mon PC dans ma liste', ['les informations sur mon PC'], undefined],
  ];
  it.each(adds)('ajoute : %s', (phrase, texts, list) => {
    const result = action(phrase);
    expect(result).toMatchObject({ type: 'task-add', texts });
    expect((result as { list?: string }).list).toBe(list);
  });

  const reads: Array<[string, string | undefined]> = [
    ["qu'est-ce que j'ai à faire ?", undefined],
    ['Qu’est-ce que j’ai à faire', undefined],
    ["j'ai quoi à faire", undefined],
    ["qu'est-ce qu'il me reste à faire ?", undefined],
    ['lis-moi ma liste', undefined],
    ['c’est quoi ma liste', undefined],
    ['ma liste', undefined],
    ['montre ma liste rover', 'rover'],
    ['qu’est-ce qu’il y a sur ma liste de courses', 'courses'],
    ['quelles sont mes tâches', undefined],
    ['dis-moi mes choses à faire', undefined],
  ];
  it.each(reads)('lit : %s', (phrase, list) => {
    const result = action(phrase);
    expect(result.type).toBe('tasks-read');
    expect((result as { list?: string }).list).toBe(list);
  });

  it('les listes, cocher, décocher, supprimer, créer', () => {
    expect(action('quelles sont mes listes').type).toBe('lists-read');
    expect(action('mes listes').type).toBe('lists-read');
    expect(action('coche acheter des inserts')).toMatchObject({ type: 'task-check', query: 'acheter des inserts' });
    expect(action('coche le pain sur ma liste de courses')).toMatchObject({ type: 'task-check', query: 'le pain', list: 'courses' });
    expect(action('raye appeler le garage')).toMatchObject({ type: 'task-check', query: 'appeler le garage' });
    expect(action('décoche appeler le garage')).toMatchObject({ type: 'task-uncheck', query: 'appeler le garage' });
    expect(action('remets appeler le garage sur ma liste')).toMatchObject({ type: 'task-uncheck', query: 'appeler le garage' });
    expect(action('supprime acheter du pain de ma liste')).toMatchObject({ type: 'task-delete', query: 'acheter du pain' });
    expect(action('enlève les roues de la liste rover')).toMatchObject({ type: 'task-delete', query: 'les roues', list: 'rover' });
    expect(action('crée une liste rover')).toEqual({ type: 'list-create', name: 'rover' });
    expect(action('nouvelle liste Driver’s Ink')).toEqual({ type: 'list-create', name: 'Driver’s Ink' });
    expect(action('crée une liste de courses')).toEqual({ type: 'list-create', name: 'courses' });
    expect(action('fais-moi une liste vacances')).toEqual({ type: 'list-create', name: 'vacances' });
    // Essai avec le vrai modèle du 24 décembre : dite en question, la phrase partait au modèle, qui
    // répondait une fois sur trois « je ne peux pas ».
    expect(action('Tu peux me faire une liste de courses ?')).toEqual({ type: 'list-create', name: 'courses' });
    expect(action('tu pourrais me créer une liste rover')).toEqual({ type: 'list-create', name: 'rover' });
    expect(action('faut que tu me fasses une liste de courses')).toEqual({ type: 'list-create', name: 'courses' });
    expect(action('supprime la liste rover')).toEqual({ type: 'list-delete', name: 'rover' });
    expect(action('vide ma liste')).toEqual({ type: 'list-delete', clear: true });
    expect(action('restaure la liste rover')).toEqual({ type: 'list-restore', name: 'rover' });
  });

  it('« j’ai acheté… » ne coche que si la tâche existe (action douce)', () => {
    const decision = read("j'ai acheté les inserts M3");
    expect(decision).toMatchObject({ kind: 'act', soft: true, action: { type: 'task-check', query: 'acheté les inserts M3' } });
    expect(read('les inserts c’est fait')).toMatchObject({ kind: 'act', soft: true, action: { type: 'task-check', query: 'les inserts' } });
  });

  it('il manque quoi ajouter : une question, puis la réponse est la tâche', () => {
    const decision = read('ajoute un truc à ma liste');
    expect(decision.kind).toBe('ask');
    if (decision.kind !== 'ask') return;
    expect(decision.pending.kind).toBe('task-text');
    const answer = resolvePending(decision.pending, 'acheter des piles', context);
    expect(answer).toEqual({ kind: 'act', action: { type: 'task-add', texts: ['acheter des piles'] } });
    expect(resolvePending(decision.pending, 'non laisse tomber', context)).toEqual({ kind: 'say', text: "D'accord, je laisse." });
  });
});

describe('rappels, minuteurs, réveils : ce qui est pris', () => {
  it('rappels avec un moment', () => {
    expect(action("rappelle-moi dans une heure d'appeler le garage")).toEqual({
      type: 'reminder-create', kind: 'rappel', dueAt: at(23, 15), durationMs: 3_600_000, text: 'appeler le garage',
    });
    expect(action('rappel moi demain à 8 h de sortir les poubelles')).toMatchObject({ kind: 'rappel', dueAt: at(24, 8), text: 'sortir les poubelles' });
    expect(action('Rappelle-moi demain à 8h')).toMatchObject({ kind: 'rappel', dueAt: at(24, 8) });
    expect(action('rappelle moi de rappeler Paul à 18h30')).toMatchObject({ dueAt: at(23, 18, 30), text: 'rappeler Paul' });
    expect(action('fait moi penser à acheter du pain ce soir')).toMatchObject({ dueAt: at(23, 19), text: 'acheter du pain', defaultedTime: true });
    expect(action('fais-moi penser à relancer le client lundi matin')).toMatchObject({ dueAt: at(28, 8), text: 'relancer le client' });
    expect(action('tu peux me rappeler dans vingt minutes de couper le four')).toMatchObject({ dueAt: at(23, 14, 20), text: 'couper le four' });
    expect(action('mets un rappel demain à midi pour le dentiste')).toMatchObject({ dueAt: at(24, 12), text: 'le dentiste' });
    expect(action('préviens-moi dans dix minutes')).toMatchObject({ kind: 'rappel', dueAt: at(23, 14, 10) });
    expect(action('rappelle-moi dans une demi-heure que le rover est en charge')).toMatchObject({ dueAt: at(23, 14, 30), text: 'le rover est en charge' });
    expect(action('rappelle-moi à 9 h de prendre mes clés')).toMatchObject({ dueAt: at(24, 9), text: 'prendre mes clés' });
    expect(action('rappelle-moi le 3 janvier à 10h de payer le loyer')).toMatchObject({ dueAt: at(3, 10, 0, 0, 2027), text: 'payer le loyer' });
    expect(action('il faut que je pense à appeler le garage demain à 9h')).toMatchObject({ type: 'reminder-create', dueAt: at(24, 9), text: 'appeler le garage' });
  });

  it('minuteurs', () => {
    expect(action('minuteur 10 minutes')).toEqual({ type: 'reminder-create', kind: 'minuteur', dueAt: at(23, 14, 10), durationMs: 600_000 });
    expect(action('minuterie de dix minute')).toMatchObject({ kind: 'minuteur', durationMs: 600_000 });
    expect(action('mets un minuteur de 5 minutes')).toMatchObject({ kind: 'minuteur', durationMs: 300_000 });
    expect(action('lance un timer de 1h30')).toMatchObject({ kind: 'minuteur', durationMs: 5_400_000 });
    expect(action('mets-moi un minuteur de deux minutes trente')).toMatchObject({ durationMs: 150_000 });
    expect(action('minuteur 12 minutes pour les pâtes')).toMatchObject({ durationMs: 720_000, text: 'les pâtes' });
    expect(action('un quart d’heure de minuteur')).toMatchObject({ kind: 'minuteur', durationMs: 900_000 });
    expect(action('tu peux mettre un minuteur de 45 secondes')).toMatchObject({ durationMs: 45_000 });
    expect(action('je voudrais un minuteur de 3 minutes')).toMatchObject({ durationMs: 180_000 });
  });

  it('réveils', () => {
    expect(action('réveille-moi à 7 h')).toEqual({ type: 'reminder-create', kind: 'reveil', dueAt: at(24, 7) });
    expect(action('réveil moi demain 7h30')).toMatchObject({ kind: 'reveil', dueAt: at(24, 7, 30) });
    expect(action('mets un réveil à sept heures et demie')).toMatchObject({ kind: 'reveil', dueAt: at(24, 7, 30) });
    expect(action('mets une alarme pour 18h')).toMatchObject({ kind: 'reveil', dueAt: at(23, 18) });
    expect(action('réveille-moi dans 20 minutes')).toMatchObject({ kind: 'reveil', dueAt: at(23, 14, 20) });
    expect(action('règle le réveil à 6 h 45 demain')).toMatchObject({ kind: 'reveil', dueAt: at(24, 6, 45) });
  });

  it('lister, annuler, décaler, arrêter', () => {
    expect(action('quels sont mes rappels')).toEqual({ type: 'reminders-read', kind: 'rappel' });
    expect(action('mes rappels')).toEqual({ type: 'reminders-read', kind: 'rappel' });
    expect(action("est-ce que j'ai des rappels ?")).toEqual({ type: 'reminders-read', kind: 'rappel' });
    expect(action('il reste combien de temps sur le minuteur')).toEqual({ type: 'reminders-read', kind: 'minuteur' });
    expect(action('à quelle heure sonne mon réveil')).toEqual({ type: 'reminders-read', kind: 'reveil' });
    expect(action('annule le minuteur')).toEqual({ type: 'reminder-cancel', kind: 'minuteur' });
    expect(action('arrête le réveil')).toEqual({ type: 'reminder-cancel', kind: 'reveil' });
    expect(action('annule le rappel du garage')).toEqual({ type: 'reminder-cancel', kind: 'rappel', query: 'garage' });
    expect(action('supprime tous mes rappels')).toEqual({ type: 'reminder-cancel', kind: 'rappel', all: true });
    expect(action('décale le rappel de dix minutes')).toEqual({ type: 'reminder-postpone', kind: 'rappel', byMs: 600_000 });
    expect(action('décale le rappel du garage de une heure')).toEqual({ type: 'reminder-postpone', kind: 'rappel', byMs: 3_600_000, query: 'garage' });
    expect(action('repousse le réveil à 8 h')).toMatchObject({ type: 'reminder-postpone', kind: 'reveil', dueAt: at(24, 8) });
    expect(read('encore cinq minutes')).toEqual({ kind: 'act', soft: true, action: { type: 'reminder-postpone', byMs: 300_000 } });
    expect(read('rappelle-le-moi dans dix minutes')).toMatchObject({ kind: 'act', soft: true, action: { type: 'reminder-postpone', dueAt: at(23, 14, 10) } });
    expect(action('stop', { ringing: true })).toEqual({ type: 'reminder-ack' });
    expect(action("c'est bon merci", { ringing: true }).type).toBe('reminder-ack');
    expect(action('arrête la sonnerie')).toEqual({ type: 'reminder-ack' });
  });

  it('il manque le moment ou la durée : une question, puis la réponse complète', () => {
    const what = read('rappelle-moi d’appeler le garage');
    expect(what).toMatchObject({ kind: 'ask', pending: { kind: 'reminder-when', text: 'appeler le garage' } });
    if (what.kind !== 'ask') return;
    expect(resolvePending(what.pending, 'demain à 8 heures', context)).toMatchObject({ kind: 'act', action: { type: 'reminder-create', kind: 'rappel', dueAt: at(24, 8), text: 'appeler le garage' } });
    expect(resolvePending(what.pending, 'dans une heure', context)).toMatchObject({ kind: 'act', action: { dueAt: at(23, 15) } });
    expect(resolvePending(what.pending, 'mets-le sur ma liste', context)).toEqual({ kind: 'act', action: { type: 'task-add', texts: ['appeler le garage'] } });
    expect(resolvePending(what.pending, 'quelle heure est-il', context)).toBeNull();

    const timer = read('mets un minuteur');
    expect(timer).toMatchObject({ kind: 'ask', pending: { kind: 'timer-duration' } });
    if (timer.kind !== 'ask') return;
    expect(resolvePending(timer.pending, 'dix minutes', context)).toMatchObject({ kind: 'act', action: { kind: 'minuteur', durationMs: 600_000 } });

    const alarm = read('mets un réveil');
    expect(alarm).toMatchObject({ kind: 'ask', pending: { kind: 'alarm-time' } });
    if (alarm.kind !== 'ask') return;
    expect(resolvePending(alarm.pending, '7 heures', context)).toMatchObject({ kind: 'act', action: { kind: 'reveil', dueAt: at(24, 7) } });

    const bare = read('rappelle-moi');
    expect(bare).toMatchObject({ kind: 'ask', pending: { kind: 'reminder-what' } });
    if (bare.kind !== 'ask') return;
    expect(resolvePending(bare.pending, "d'acheter du pain demain matin", context)).toMatchObject({ kind: 'act', action: { text: 'acheter du pain', dueAt: at(24, 8) } });
  });

  it('une question de Jarvis ne vit que deux minutes', () => {
    const pending: PenseBetePending = { kind: 'reminder-when', text: 'x', askedAt: NOW.getTime() - 121_000 };
    expect(resolvePending(pending, 'dans une heure', context)).toBeNull();
  });
});

describe('plusieurs rappels demandés : rien poser, laisser le modèle', () => {
  // Même appel, deux départs : la phrase à deux rappels ne pose rien, la phrase à un seul pose le rappel.
  it('deux réveils demandés : la règle rapide ne pose rien', () => {
    expect(read('mets un réveil à 7 heures et un autre à 7 heures 30')).toEqual({ kind: 'none' });
    expect(read('mets un réveil à 7 heures 30')).toMatchObject({ kind: 'act', action: { type: 'reminder-create', kind: 'reveil', dueAt: at(24, 7, 30) } });
  });

  it('deux minuteurs demandés : la règle rapide ne pose rien', () => {
    expect(read('un minuteur de 5 minutes et un autre de 10 minutes')).toEqual({ kind: 'none' });
    expect(read('mets un minuteur de 5 minutes')).toMatchObject({ kind: 'act', action: { type: 'reminder-create', kind: 'minuteur', durationMs: 300_000 } });
  });

  it('« et à » répété avec une heure', () => {
    expect(read('réveille-moi à 6 heures et à 6 heures 15')).toEqual({ kind: 'none' });
    expect(read('réveille-moi à 6 heures 15')).toMatchObject({ kind: 'act', action: { type: 'reminder-create', kind: 'reveil', dueAt: at(24, 6, 15) } });
  });

  it('nombres en lettres : même détection', () => {
    expect(read('un minuteur de cinq minutes et un autre de dix minutes')).toEqual({ kind: 'none' });
    expect(read('minuterie de dix minutes')).toMatchObject({ kind: 'act', action: { type: 'reminder-create', kind: 'minuteur', durationMs: 600_000 } });
  });

  it('« et demie » et « 1 heure et » restent un seul rappel', () => {
    expect(action('mets un réveil à 7 heures et demie')).toMatchObject({ type: 'reminder-create', kind: 'reveil', dueAt: at(24, 7, 30) });
    expect(action('mets un minuteur de 1 heure et 10 minutes')).toMatchObject({ type: 'reminder-create', kind: 'minuteur', durationMs: 4_200_000 });
  });

  it('une heure qui fait partie du message reste un seul rappel', () => {
    expect(action('rappelle-moi à 18 heures que le train part à 19 heures')).toMatchObject({
      type: 'reminder-create', kind: 'rappel', dueAt: at(23, 18), text: 'le train part à 19 heures',
    });
    expect(action('rappelle-moi de rappeler Paul à 18h30')).toMatchObject({ type: 'reminder-create', kind: 'rappel', dueAt: at(23, 18, 30), text: 'rappeler Paul' });
  });

  it('note avec deux heures : lecture inchangée', () => {
    expect(action('note que le plombier passe à 8 heures et à 10 heures')).toEqual({ type: 'note-write', text: 'le plombier passe à 8 heures et à 10 heures' });
    expect(action('note que le filament ASA s’imprime à 250 degrés')).toEqual({ type: 'note-write', text: 'le filament ASA s’imprime à 250 degrés' });
  });
});

describe('un second rappel = un second moment, pas un petit mot', () => {
  it.each([
    'rappelle-moi à 9 heures de téléphoner à Léa et à un ami',
    'rappelle-moi à 9 heures d’aller à la poste et à une réunion',
    'rappelle-moi à 9 heures d’écrire à Paul et à deux collègues',
    'rappelle-moi à 18 heures d’acheter du pain et de 12 œufs',
    'rappelle-moi à 18 heures de prendre le sac et à deux mains',
    'rappelle-moi dans 10 minutes de sortir les pâtes et de 2 œufs',
    'rappelle-moi demain à 9 heures d’appeler Léa et un autre ami',
    'rappelle-moi à 9 heures de poser 3 jours lundi et mardi',
    'mets un réveil à vingt et une heures',
    'mets un réveil à 7 heures et 30 minutes',
    'mets un minuteur de vingt et une minutes',
  ])('un seul rappel : %s', (phrase) => {
    expect(action(phrase)).toMatchObject({ type: 'reminder-create' });
  });

  it.each([
    'mets un réveil à 7 heures et un autre à midi',
    'mets un réveil à 7 heures et un autre pour 8 heures',
    'mets un réveil à 7 heures et un second à 8 heures',
    'mets un réveil à 7 heures et mets un autre à 8 heures',
    'mets un réveil à 7 heures et un autre demain à 8 heures',
    'mets un réveil à 7 heures, un autre à 8 heures',
    'mets un réveil à 7 heures et un autre à 8',
    'réveille-moi à 7 heures et 9 heures',
    'réveille-moi à 7 heures puis à midi et demi',
    'mets un réveil à 7 heures et également à 8 heures',
    'mets un réveil à 7 heures et le même à 8 heures',
    'mets un réveil à 7 heures avec un rappel à 8 heures',
    'un minuteur de 5 minutes et un autre dans 10 minutes',
    'rappelle-moi à 18 heures d’appeler Paul et à 19 heures de sortir le chien',
  ])('deux demandés, rien de posé : %s', (phrase) => {
    expect(read(phrase)).toEqual({ kind: 'none' });
  });
});

describe('carnet de notes : ce qui est pris', () => {
  it('écrire', () => {
    expect(action('note que le filament ASA s’imprime à 250 degrés')).toEqual({ type: 'note-write', text: 'le filament ASA s’imprime à 250 degrés' });
    expect(action('Note : penser à graisser les axes')).toEqual({ type: 'note-write', text: 'penser à graisser les axes' });
    expect(action('tu peux noter que la buse de 0,6 est dans le tiroir')).toEqual({ type: 'note-write', text: 'la buse de 0,6 est dans le tiroir' });
    expect(action('prends note que le colis arrive jeudi')).toEqual({ type: 'note-write', text: 'le colis arrive jeudi' });
    expect(action('écris dans mes notes que le code du portail a changé')).toEqual({ type: 'note-write', text: 'le code du portail a changé' });
    expect(action('ajoute à ma note rover : penser aux roulements')).toEqual({ type: 'note-write', text: 'penser aux roulements', note: 'rover' });
    expect(action('ajoute à ma note rover penser aux roulements')).toEqual({ type: 'note-write', text: 'penser aux roulements', note: 'rover' });
    expect(action('ajoute penser aux roulements à ma note rover')).toEqual({ type: 'note-write', text: 'penser aux roulements', note: 'rover' });
    expect(action('dans ma note filament ASA ajoute sécher 4 heures à 80')).toEqual({ type: 'note-write', text: 'sécher 4 heures à 80', note: 'filament ASA' });
    expect(action('crée une note recettes')).toEqual({ type: 'note-write', text: '', note: 'recettes' });
    expect(action('nouvelle note : idée de sticker pour le rover')).toEqual({ type: 'note-write', text: 'idée de sticker pour le rover' });
  });

  it('« note-moi un truc » : Jarvis écoute, la phrase suivante est la note', () => {
    for (const phrase of ['note-moi un truc', 'Note moi un truc', 'tu peux me noter quelque chose', 'prends note', "j'ai un truc à noter", 'note ça', 'note']) {
      const decision = read(phrase);
      expect(decision, phrase).toMatchObject({ kind: 'ask', pending: { kind: 'note-content' } });
    }
    const decision = read('note-moi un truc');
    if (decision.kind !== 'ask') return;
    expect(resolvePending(decision.pending, 'le code du local est 4512', context)).toEqual({ kind: 'act', action: { type: 'note-write', text: 'le code du local est 4512' } });
    // Même une phrase qui ressemble à autre chose est la note attendue.
    expect(resolvePending(decision.pending, 'mets de la musique plus souvent le matin', context)).toMatchObject({ kind: 'act', action: { type: 'note-write' } });
    expect(resolvePending(decision.pending, 'rien', context)).toEqual({ kind: 'say', text: "D'accord, je laisse." });
  });

  it('relire, chercher, lister, supprimer', () => {
    expect(action('relis-moi mes notes sur le rover')).toEqual({ type: 'note-read', note: 'rover' });
    expect(action('relis ma note rover')).toEqual({ type: 'note-read', note: 'rover' });
    expect(action('lis ma dernière note')).toEqual({ type: 'note-read' });
    expect(action('relis-moi mes notes')).toEqual({ type: 'notes-list' });
    expect(action('mes notes')).toEqual({ type: 'notes-list' });
    expect(action("qu'est-ce que j'ai noté")).toEqual({ type: 'notes-list' });
    expect(action('cherche dans mes notes le code du portail')).toEqual({ type: 'notes-search', query: 'code du portail' });
    expect(action('cherche filament dans mes notes')).toEqual({ type: 'notes-search', query: 'filament' });
    expect(action("qu'est-ce que j'ai noté sur le filament")).toEqual({ type: 'notes-search', query: 'filament' });
    expect(action("est-ce que j'ai noté quelque chose sur le portail")).toEqual({ type: 'notes-search', query: 'portail' });
    expect(action('supprime la note rover')).toEqual({ type: 'note-delete', note: 'rover' });
    expect(action('restaure la note rover')).toEqual({ type: 'note-restore', note: 'rover' });
  });
});

describe('ce qui n’est jamais pris', () => {
  const never = [
    // Mémoire sur l'utilisateur
    "retiens que j'aime le café",
    'souviens-toi que je préfère le thé',
    'note dans ta mémoire que je suis allergique aux noix',
    'rappelle-moi dans ta mémoire ce que tu sais sur le rover',
    'Rappelle-moi ce que tu sais de mes projets',
    "qu'est-ce que tu sais sur moi",
    'mémorise mon adresse',
    // Agenda Google
    'ajoute un rendez-vous demain 14 h',
    'ajoute un rendez-vous demain à 14 h avec le dentiste',
    "qu'est-ce que j'ai demain",
    "qu'est-ce que j'ai à faire demain",
    'c’est quoi le programme demain',
    // Musique
    'mets de la musique',
    'mets du jazz',
    'ajoute cette chanson à ma playlist',
    'arrête la musique',
    'pause',
    // PC et fichiers
    'liste les processus',
    'liste les fichiers du bureau',
    'cherche un fichier',
    'cherche le fichier facture.pdf',
    'ouvre le bloc-notes',
    'quelle fenêtre est active',
    // Horloge, calcul, discussion
    'quelle heure est-il',
    'on est quel jour',
    'combien font 12 fois 37',
    'bonjour',
    'merci',
    'stop',
    "c'est bon",
    // Atelier 3D, imprimante
    'fais-moi une boîte de 80 par 50 par 30',
    'ajoute un trou de 8',
    'imprime-la',
    // Questions au modèle
    'fais-moi une liste des capitales d’Europe',
    'donne-moi la liste des meilleurs films de 2025',
    'Tu peux me faire une liste des meilleurs films de 2025 ?',
    'tu peux me faire une liste de 10 idées de cadeaux',
    'tu peux me faire la liste des processus',
    'tu peux me faire une liste de lecture',
    'c’est quoi un minuteur',
    'rappelle-moi la capitale de l’Australie',
    'quelle note a eu le film',
    'préviens-moi quand le téléchargement est fini',
    'rappelle Maman',
    'écris une fonction Python qui trie une liste',
    'le minuteur de la machine à laver est cassé',
    'j’ai fini',
  ];
  it.each(never)('pas pris : %s', (phrase) => {
    expect(read(phrase)).toEqual({ kind: 'none' });
  });
});

describe('confirmation de vive voix', () => {
  const pending: PenseBetePending = { kind: 'confirm', action: { type: 'list-delete', name: 'rover' }, askedAt: NOW.getTime() };
  it('oui supprime, non garde, autre chose n’est pas une réponse', () => {
    expect(resolvePending(pending, 'oui', context)).toEqual({ kind: 'act', action: { type: 'list-delete', name: 'rover', confirmed: true } });
    expect(resolvePending(pending, 'Oui vas-y', context)).toMatchObject({ kind: 'act' });
    expect(resolvePending(pending, 'non', context)).toEqual({ kind: 'say', text: "D'accord, je ne touche à rien." });
    expect(resolvePending(pending, 'quelle heure est-il', context)).toBeNull();
  });
});

describe('« Je l’arrête ? » : la réponse (carte 04n)', () => {
  const deux: PenseBetePending = { kind: 'timer-stop', askedAt: context.now.getTime(), timers: [{ id: 'a', name: 'minuteur de 10 minutes (pâtes)' }, { id: 'b', name: 'minuteur de 1 heure' }] };
  it.each([['celui de dix minutes', 'a'], ['les pâtes', 'a'], ['arrête celui des pâtes', 'a'], ['le deuxième', 'b'], ['celui d’une heure', 'b']])('« %s »', (phrase, id) => {
    expect(resolvePending(deux, phrase, context)).toEqual({ kind: 'act', action: { type: 'reminder-cancel', id } });
  });
  it('les deux, aucun, ou une autre phrase', () => {
    expect(resolvePending(deux, 'les deux', context)).toEqual({ kind: 'act', action: { type: 'reminder-cancel', kind: 'minuteur', all: true } });
    expect(resolvePending(deux, 'aucun', context)).toMatchObject({ kind: 'say' });
    for (const phrase of ['mets un minuteur de 10 minutes de plus', 'il reste dix minutes de film', 'les pâtes sont trop salées', 'le troisième', 'minuteur']) expect(resolvePending(deux, phrase, context), phrase).toBeNull();
  });
  const un: PenseBetePending = { ...deux, timers: [deux.timers[0]!] };
  it.each(['oui', 'oui tu peux', 'ouais vas-y', 'oui c’est bon', 'oui s’il te plaît', 'ok merci', 'arrête-le', 'oui arrête le minuteur', 'stop'])('oui : « %s »', (phrase) => {
    expect(resolvePending(un, phrase, context)).toEqual({ kind: 'act', action: { type: 'reminder-cancel', id: 'a' } });
  });
  it.each(['non', 'non c’est bon', 'non merci ça ira', 'c’est bon', 'ça ira', 'non laisse tourner', 'pas encore'])('non : « %s »', (phrase) => {
    expect(resolvePending(un, phrase, context)).toMatchObject({ kind: 'say' });
  });
  it('« les deux » quand il y en a trois : il redemande ; « tous » les arrête', () => {
    const trois: PenseBetePending = { ...deux, timers: [...deux.timers, { id: 'c', name: 'minuteur de 3 minutes' }] };
    expect(resolvePending(trois, 'les deux', context)).toMatchObject({ kind: 'ask' });
    expect(resolvePending(trois, 'tous', context)).toMatchObject({ kind: 'act', action: { all: true } });
  });
  it('trop tard : la question ne vaut plus', () => {
    expect(resolvePending({ ...deux, askedAt: deux.askedAt - 3 * 60_000 }, 'les deux', context)).toBeNull();
  });
});
