import { describe, expect, it } from 'vitest';
import { allowsOverwrite, canOverwrite, overwriteQuestion } from './overwriteGuard.js';

const DEST = 'D:/Archives/notes.txt';

describe('écraser un fichier : seulement si l’utilisateur le demande ou l’accepte', () => {
  it.each([
    'déplace notes.txt dans Archives et écrase l’ancien',
    'copie-le dans Archives, tu peux remplacer celui qui y est',
    'Remplace le fichier notes.txt par celui du Bureau',
    'ecrase le vieux notes.txt',
    'copie-le par-dessus',
    'déplace notes.txt (précision : remplace-le)',
    'déplace notes.txt dans Archives (précision : oui, remplace « notes.txt »)',
  ])('oui : « %s »', (request) => {
    expect(allowsOverwrite(request, DEST)).toBe(true);
  });

  it.each([
    'déplace notes.txt dans Archives',
    'déplace notes.txt dans Archives sans écraser l’ancien',
    'copie notes.txt dans Archives mais ne remplace rien',
    "copie notes.txt dans Archives, n'écrase pas celui qui y est",
    'déplace notes.txt dans Archives (précision : oui)',
    // L'accord ne vaut que pour le fichier nommé dans la question.
    'range tout dans Archives (précision : oui, remplace « autre.txt »)',
    'déplace le dossier Remplacements dans Archives',
    'déplace C:/a-remplacer/notes.txt dans Archives',
    'copie écrase.txt dans le dossier « à remplacer »',
    undefined,
  ])('non : « %s »', (request) => {
    expect(allowsOverwrite(request, DEST)).toBe(false);
  });

  it('la question nomme le fichier et le dossier, jamais le chemin entier', () => {
    expect(overwriteQuestion('D:\\Mes documents\\Archives\\notes.txt').question).toBe('Un fichier notes.txt existe déjà dans Archives. Je le remplace ?');
    expect(overwriteQuestion('D:\\notes.txt').question).toBe('Un fichier notes.txt existe déjà à cet endroit. Je le remplace ?');
    expect(overwriteQuestion('D:/Archives/Vacances/', true).question).toBe('Un dossier Vacances existe déjà dans Archives. Je le remplace ?');
  });

  it('« oui » donne une phrase que la garde accepte', () => {
    const { yes } = overwriteQuestion(DEST);
    expect(allowsOverwrite(`déplace notes.txt dans Archives (précision : ${yes})`, DEST)).toBe(true);
  });

  it('les outils qui savent écraser', () => {
    expect(['move_file', 'copy_file', 'delete_file', 'create_folder'].map(canOverwrite)).toEqual([true, true, false, false]);
  });
});
