import { describe, expect, it } from 'vitest';
import { addTasks, changeTask, createList, emptyTaskBook, findList, listRemovalQuestion, liveLists, normalizeTaskBook, readLists, readTasks, removeList, restoreList, stateOf, taskBookSchema } from './taches.js';

const NOW = 1_800_000_000_000;
function ids(): () => string {
  let n = 0;
  return () => `id${(n += 1)}`;
}

describe('listes de choses à faire', () => {
  it('ajoute à la liste par défaut, sans doublon, et lit', () => {
    const id = ids();
    let book = emptyTaskBook(NOW);
    const first = addTasks(book, { texts: ['acheter des inserts M3.'] }, NOW, id);
    expect(first.reply).toMatchObject({ ok: true, changed: true, text: "C'est ajouté à ta liste : acheter des inserts M3." });
    book = first.book;
    const again = addTasks(book, { texts: ['Acheter des inserts m3'] }, NOW, id);
    expect(again.reply.changed).toBeFalsy();
    expect(again.reply.text).toContain('est déjà sur ta liste');
    book = addTasks(book, { texts: ['appeler le garage'] }, NOW, id).book;
    const read = readTasks(book);
    expect(read.text).toBe('2 choses à faire sur ta liste :\n- acheter des inserts M3\n- appeler le garage');
    expect(read.spoken).toBe('Tu as 2 choses à faire sur ta liste : acheter des inserts M3 et appeler le garage.');
    expect(taskBookSchema.parse(JSON.parse(JSON.stringify(book)))).toEqual(book);
  });

  it('crée la liste nommée à la demande et la retrouve malgré la casse, les accents et « de »', () => {
    const id = ids();
    const made = addTasks(emptyTaskBook(NOW), { texts: ['des roues'], list: 'rover' }, NOW, id);
    expect(made.reply.text).toBe("C'est ajouté à la nouvelle liste « rover » : des roues.");
    expect(findList(made.book, 'Rover')?.name).toBe('rover');
    expect(findList(made.book, 'du rover')?.name).toBe('rover');
    expect(findList(made.book, 'la liste rover')?.name).toBe('rover');
    expect(findList(made.book, 'courses')).toBeNull();
    expect(findList(made.book, undefined)?.id).toBe('perso');
    expect(findList(made.book, 'perso')?.id).toBe('perso');
    expect(readLists(made.book).text).toBe('Tu as 2 listes : Perso (vide) et rover (1 à faire).');
    expect(readTasks(made.book).text).toBe('Ta liste est vide. Tu as aussi 1 dans « rover ».');
    expect(createList(made.book, 'Rover', NOW, id).reply.text).toBe('La liste « rover » existe déjà.');
  });

  it('coche, remet, retire : rien n’est perdu', () => {
    const id = ids();
    let book = addTasks(emptyTaskBook(NOW), { texts: ['acheter des inserts M3', 'appeler le garage'] }, NOW, id).book;
    const checked = changeTask(book, { change: 'check', query: 'acheté les inserts' }, NOW + 1);
    expect(checked.reply).toMatchObject({ ok: true, changed: true, text: "C'est coché : acheter des inserts M3." });
    expect(checked.reply.spoken).toContain('Il en reste 1.');
    book = checked.book;
    expect(stateOf(book.lists[0]!.items[0]!)).toBe('done');
    expect(changeTask(book, { change: 'check', query: 'les piles' }, NOW).reply.ok).toBe(false);
    book = changeTask(book, { change: 'uncheck', query: 'inserts' }, NOW + 2).book;
    expect(stateOf(book.lists[0]!.items[0]!)).toBe('open');
    const gone = changeTask(book, { change: 'delete', query: 'garage' }, NOW + 3);
    expect(gone.reply.text).toContain('Dis « remets appeler le garage sur ma liste » pour la reprendre.');
    expect(gone.book.lists[0]!.items).toHaveLength(2);
    expect(stateOf(gone.book.lists[0]!.items[1]!)).toBe('gone');
    expect(stateOf(changeTask(gone.book, { change: 'uncheck', query: 'garage' }, NOW + 4).book.lists[0]!.items[1]!)).toBe('open');
  });

  it('plusieurs tâches possibles : Jarvis demande laquelle', () => {
    const id = ids();
    const book = addTasks(emptyTaskBook(NOW), { texts: ['acheter du pain', 'acheter du lait'] }, NOW, id).book;
    const result = changeTask(book, { change: 'check', query: 'acheter' }, NOW);
    expect(result.reply.ok).toBe(false);
    expect(result.reply.text).toContain("J'en trouve plusieurs");
    expect(changeTask(book, { change: 'check', query: 'le pain' }, NOW).reply.ok).toBe(true);
  });

  it('supprimer une liste : question d’abord, liste reprenable ensuite ; la liste par défaut se vide seulement', () => {
    const id = ids();
    let book = addTasks(emptyTaskBook(NOW), { texts: ['des roues', 'un servo'], list: 'rover' }, NOW, id).book;
    expect(listRemovalQuestion(book, 'rover', false)).toMatchObject({ question: 'Tu veux vraiment supprimer la liste « rover » ? Il y reste 2 choses à faire. Oui ou non ?' });
    expect(listRemovalQuestion(book, 'courses', false)).toEqual({ error: 'Je ne trouve pas la liste « courses ».' });
    book = removeList(book, { name: 'rover', clear: false }, NOW + 1).book;
    expect(liveLists(book).map((list) => list.name)).toEqual(['Perso']);
    expect(book.lists).toHaveLength(2);
    const back = restoreList(book, 'rover');
    expect(back.reply.text).toBe("J'ai repris la liste « rover ».");
    expect(liveLists(back.book).find((list) => list.name === 'rover')?.items).toHaveLength(2);
    // La liste par défaut : vidée, jamais supprimée.
    book = addTasks(back.book, { texts: ['ranger'] }, NOW, id).book;
    expect(listRemovalQuestion(book, undefined, false)).toMatchObject({ question: 'Tu veux vraiment vider ta liste ? Il y reste une chose à faire. Oui ou non ?' });
    const cleared = removeList(book, { clear: false }, NOW + 2);
    expect(liveLists(cleared.book).some((list) => list.id === 'perso')).toBe(true);
    expect(stateOf(cleared.book.lists[0]!.items[0]!)).toBe('gone');
  });

  it('un fichier sans liste par défaut en retrouve une', () => {
    const book = normalizeTaskBook({ version: 1, lists: [{ id: 'a', name: 'rover', createdAt: 1, items: [] }] }, NOW);
    expect(book.lists.map((list) => list.id)).toEqual(['perso', 'a']);
  });
});
