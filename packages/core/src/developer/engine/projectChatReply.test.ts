import { describe, expect, it } from 'vitest';
import { asksWhereFileIs, filesNamed, namedFiles, onlyItsReply, unusableReply, whereFileReply } from './projectChatReply.js';

const FILES = ['apps/desktop/src/renderer/tasses.ts', 'packages/core/src/tasses.ts', 'packages/core/src/tasses.test.ts', 'packages/core/src/mes-tasses.ts'];

describe('répondre à une question dans la discussion d’un projet (tâche 03g)', () => {
  it('les fichiers nommés, retrouvés par leur nom exact', () => {
    expect(namedFiles('Compare tasses.ts et src\\main\\store.ts, puis lis README.md.')).toEqual(['tasses.ts', 'src/main/store.ts', 'README.md']);
    expect(namedFiles('Que fait three.js. Et la voix ?')).toEqual(['three.js']);
    expect(filesNamed('Tasses.ts', FILES)).toEqual(['packages/core/src/tasses.ts', 'apps/desktop/src/renderer/tasses.ts']);
  });

  it.each(['où est rangé le fichier tasses.ts ?', 'Où est tasses.ts ?', 'ou se trouve tasses.ts', 'Dis-moi où est le fichier tasses.ts', 'dans quel dossier est tasses.ts ?'])('un endroit : %s', (text) =>
    expect(asksWhereFileIs(text)).toBe('tasses.ts'),
  );
  it.each(['Que fait le fichier tasses.ts ?', 'Où est écrit le raccourci clavier ?', 'où est le bug dans tasses.ts ?', 'Où est appelé tasses.ts et pourquoi ?'])('pas un endroit : %s', (text) =>
    expect(asksWhereFileIs(text)).toBeNull(),
  );
  it('un endroit se dit, un absent aussi', () => {
    expect(whereFileReply('tasses.ts', ['a/tasses.ts'])).toBe('Il est là : a/tasses.ts');
    expect(whereFileReply('tasses.ts', filesNamed('tasses.ts', FILES))).toContain('- packages/core/src/tasses.ts');
    expect(whereFileReply('tasses.ts', [])).toMatch(/ne trouve aucun/);
  });

  it('un mot sans suite, ou un fichier nié à tort, n’est pas une réponse', () => {
    expect(unusableReply('vinfos')).toBe('« vinfos »');
    expect(unusableReply(onlyItsReply('vinfos\n\nUtilisateur : Je veux autre chose'))).not.toBeNull();
    expect(unusableReply('Le fichier tasses.ts n’existe pas dans le projet.', ['packages/core/src/tasses.ts'])).toContain('packages/core');
    for (const good of ['Oui.', '12', 'src/index.ts', 'Il compte les tasses.', 'Bonjour !']) expect(unusableReply(good), good).toBeNull();
    expect(unusableReply('Le fichier tasses.ts compte. Le dossier thé n’existe pas.', ['packages/core/src/tasses.ts'])).toBeNull();
    expect(unusableReply('Le fichier bols.ts n’existe pas dans le projet.')).toBeNull();
  });
});
