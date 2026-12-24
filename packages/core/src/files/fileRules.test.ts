import { describe, expect, it } from 'vitest';
import {
  describeSize,
  extensionOf,
  fileNameProblem,
  isProgramName,
  isSecretPath,
  renamedFileName,
  writableFileName,
} from './fileRules.js';

describe('nom d’un fichier à écrire', () => {
  it.each([
    ['courses', 'courses.txt'],
    ['liste de courses.txt', 'liste de courses.txt'],
    ['Idées.md', 'Idées.md'],
    ['budget.csv', 'budget.csv'],
    ['notes du 24.12', 'notes du 24.12.txt'],
    [' essai.TXT ', 'essai.TXT'],
  ])('« %s » → %s', (raw, name) => {
    expect(writableFileName(raw)).toEqual({ ok: true, name });
  });

  it.each(['lance.bat', 'x.ps1', 'x.VBS', 'a.exe', 'b.cmd', 'c.js', 'raccourci.lnk', 'cle.reg', 'd.py', 'e.sh', 'f.hta', 'g.url', 'notes.txt:cache.exe'])(
    '« %s » : jamais un programme ni un script',
    (raw) => {
      expect(writableFileName(raw).ok).toBe(false);
    },
  );

  it.each(['page.html', 'dessin.svg', 'rapport.docx', 'photo.png'])('« %s » : pas du texte simple, refusé avec la raison', (raw) => {
    expect(writableFileName(raw)).toMatchObject({ ok: false, reason: expect.stringContaining('je sais écrire du texte') });
  });

  it.each(['', '..', '../secret.txt', 'C:\\x.txt', 'a/b.txt', 'con', 'NUL.txt', 'com1.log', 'a?.txt', 'fin.', 'x\u0007.txt', 'a\u202etxt.txt', 'x'.repeat(130)])(
    'nom refusé : %j',
    (raw) => {
      expect(fileNameProblem(raw)).not.toBeNull();
      expect(writableFileName(raw).ok).toBe(false);
    },
  );
});

describe('programme, script ou raccourci', () => {
  it('la casse, les points et les espaces de la fin ne trompent pas', () => {
    for (const name of ['A.EXE', 'a.exe.', 'a.exe ', 'facture.pdf.exe', 'C:\\Bureau\\outil.lnk', 'x.docx:evil.vbs', 'disque.iso', 'y.scr', 'z.msi', 'w.jar']) {
      expect(isProgramName(name), name).toBe(true);
    }
  });

  it('un document n’en est pas un', () => {
    for (const name of ['devis.pdf', 'budget.xlsx', 'photo.jpg', 'film.mp4', 'exe.txt', 'piece.stl', 'sans extension', 'v1.2']) {
      expect(isProgramName(name), name).toBe(false);
    }
  });
});

describe('renommer', () => {
  it('l’extension d’avant est gardée si elle n’est pas dite', () => {
    expect(renamedFileName('C:/x/rapport.docx', 'bilan')).toEqual({ ok: true, name: 'bilan.docx' });
    expect(renamedFileName('C:/x/rapport.docx', 'bilan v2.1')).toEqual({ ok: true, name: 'bilan v2.1.docx' });
    expect(renamedFileName('C:/x/rapport.docx', 'M. Durand')).toEqual({ ok: true, name: 'M. Durand.docx' });
    expect(renamedFileName('C:/x/notes.txt', 'notes.md')).toEqual({ ok: true, name: 'notes.md' });
    expect(renamedFileName('C:/x/photo.jpg', 'Vacances.JPG')).toEqual({ ok: true, name: 'Vacances.JPG' });
    expect(renamedFileName('C:/x/Projet', 'Projet v1.2', true)).toEqual({ ok: true, name: 'Projet v1.2' });
  });

  it('jamais vers un programme, jamais un nom réservé ni un autre dossier', () => {
    for (const name of ['notes.exe', 'notes.bat', 'nul', 'CON.txt', '..\\notes.txt', 'C:/x.txt']) {
      expect(renamedFileName('C:/x/notes.txt', name).ok, name).toBe(false);
    }
  });
});

describe('fichiers de clés et de mots de passe', () => {
  it('reconnus par leur nom ou leur dossier', () => {
    for (const path of ['C:/p/.env', 'C:/p/.env.local', 'C:\\Users\\x\\.ssh\\config', 'D:/cles/serveur.pem', 'D:/x.kdbx', 'credentials.json', 'secrets.h', 'coffre.bin']) {
      expect(isSecretPath(path), path).toBe(true);
    }
  });

  it('un document ordinaire passe', () => {
    for (const path of ['C:/Users/x/Documents/devis.pdf', 'recette secrète.txt', 'D:/envoi/env.txt', 'photo.jpg']) {
      expect(isSecretPath(path), path).toBe(false);
    }
  });
});

it('tailles dites simplement, extensions lues sans se tromper', () => {
  expect([0, 1, 900, 2_048, 1_300_000, 45_000_000].map(describeSize)).toEqual(['0 octet', '1 octet', '900 octets', '2 Ko', '1,2 Mo', '43 Mo']);
  expect(['a.TXT', '.env', 'a', 'C:\\x.y\\z', 'fin.'].map(extensionOf)).toEqual(['txt', '', '', '', '']);
});
