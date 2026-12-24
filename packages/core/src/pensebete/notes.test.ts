import { describe, expect, it } from 'vitest';
import { findNote, noteEntry, noteFileName, noteReadReply, noteTitleOf, noteWrittenReply, notesListReply, notesSearchReply, searchNotes, tidyNoteName } from './notes.js';

describe('carnet de notes', () => {
  it('le nom du fichier est construit par Jarvis : ni chemin, ni caractère interdit, ni nom réservé de Windows', () => {
    expect(noteFileName('rover')).toBe('rover.txt');
    expect(noteFileName('le rover')).toBe('rover.txt');
    expect(noteFileName('..\\..\\Windows\\system32\\drivers')).toBe('Windows system32 drivers.txt');
    expect(noteFileName('C:/Users/moi/secret')).toBe('C Users moi secret.txt');
    expect(noteFileName('a<b>c:d"e|f?g*h')).toBe('a b c d e f g h.txt');
    expect(noteFileName('CON')).toBe('note CON.txt');
    expect(noteFileName('lpt1')).toBe('note lpt1.txt');
    expect(noteFileName('   ...  ')).toBeNull();
    expect(noteFileName('filament.exe')).toBe('filament exe.txt');
    expect(tidyNoteName('x'.repeat(200)).length).toBeLessThanOrEqual(60);
  });

  it('ne lit que ses propres fichiers', () => {
    expect(noteTitleOf('rover.txt')).toBe('rover');
    expect(noteTitleOf('Notes rapides.txt')).toBe('Notes rapides');
    expect(noteTitleOf('rover.docx')).toBeNull();
    expect(noteTitleOf('sous/rover.txt')).toBeNull();
    expect(noteTitleOf('a..b.txt')).toBeNull();
  });

  it('retrouve une note par son nom dit à la voix', () => {
    const titles = ['Notes rapides', 'rover', 'filament ASA'];
    expect(findNote(titles, 'Rover')).toBe('rover');
    expect(findNote(titles, 'le rover')).toBe('rover');
    expect(findNote(titles, 'ma note rover')).toBe('rover');
    expect(findNote(titles, 'filament asa')).toBe('filament ASA');
    expect(findNote(titles, 'filament')).toBe('filament ASA');
    expect(findNote(titles, 'recettes')).toBeNull();
  });

  it('une entrée datée par ligne, la voix ne lit pas la date', () => {
    const now = new Date(2026, 11, 23, 14, 5);
    const line = noteEntry('  le code du local\nest 4512 ', now);
    expect(line).toBe('23/12/2026 14:05 — le code du local est 4512');
    expect(noteWrittenReply('Notes rapides', 'x', false)).toMatchObject({ text: "C'est noté dans tes notes : x", spoken: "C'est noté dans tes notes." });
    expect(noteWrittenReply('rover', 'x', true).text).toBe("C'est noté dans une nouvelle note « rover » : x");
    expect(noteWrittenReply('rover', '', true).text).toContain("J'ai créé la note « rover »");
    const read = noteReadReply('rover', `${line}\n\n23/12/2026 15:00 — penser aux roulements\n`);
    expect(read.text).toBe('Note « rover » :\n23/12/2026 14:05 — le code du local est 4512\n23/12/2026 15:00 — penser aux roulements');
    expect(read.spoken).toBe('Dans ta note « rover » : le code du local est 4512 ; penser aux roulements.');
    expect(noteReadReply('rover', '').text).toBe('La note « rover » est vide.');
    expect(notesListReply([], []).text).toContain("Tu n'as encore aucune note");
    expect(notesListReply(['Notes rapides', 'rover'], [line]).text).toContain('Tu as aussi une note à part : « rover ».');
  });

  it('cherche dans toutes les notes', () => {
    const notes = [
      { name: 'Notes rapides', content: '23/12/2026 14:05 — le code du portail est 4512\n23/12/2026 14:06 — racheter du filament PETG' },
      { name: 'rover', content: '22/12/2026 10:00 — roulements 608 à commander' },
    ];
    expect(searchNotes(notes, 'filament').map((hit) => hit.line)).toEqual(['racheter du filament PETG']);
    expect(searchNotes(notes, 'code du portail')[0]).toMatchObject({ note: 'Notes rapides', line: 'le code du portail est 4512' });
    expect(searchNotes(notes, 'rover')[0]).toMatchObject({ note: 'rover', line: 'roulements 608 à commander' });
    expect(searchNotes(notes, 'vacances')).toEqual([]);
    expect(notesSearchReply('vacances', []).text).toBe("Je n'ai rien trouvé dans tes notes sur « vacances ».");
    expect(notesSearchReply('filament', searchNotes(notes, 'filament')).spoken).toBe("J'ai trouvé dans tes notes : racheter du filament PETG.");
  });
});
