import { describe, expect, it } from 'vitest';
import { dropOrAgree, dropsTheSubject, asksWhereFileIs, filesNamed, namedFiles, onlyItsReply, unusableReply, whereFileReply } from './projectChatReply.js';

const FILES = ['apps/desktop/src/renderer/tasses.ts', 'packages/core/src/tasses.ts', 'packages/core/src/tasses.test.ts', 'packages/core/src/mes-tasses.ts'];

describe('répondre à une question dans la discussion d’un projet (tâche 03g)', () => {
  it('les fichiers nommés, retrouvés par leur nom exact', () => {
    expect(namedFiles('Compare tasses.ts et src\\main\\store.ts, puis lis README.md.')).toEqual(['tasses.ts', 'src/main/store.ts', 'README.md']);
    expect(namedFiles('Que fait three.js. Et la voix ?')).toEqual(['three.js']);
    expect(filesNamed('Tasses.ts', FILES)).toEqual(['packages/core/src/tasses.ts', 'apps/desktop/src/renderer/tasses.ts']);
  });

  it.each(['où est rangé le fichier tasses.ts ?', 'Où est tasses.ts ?', 'ou se trouve tasses.ts', 'Dis-moi où est le fichier tasses.ts', 'dans quel dossier est tasses.ts ?', 'il est où le fichier tasses.ts ?', 'tasses.ts est où ?', 'où est rangé le fichier tasses.ts stp ?', 'tu sais où est tasses.ts ?', 'peux-tu me dire où est tasses.ts ?', 'où est-ce que se trouve tasses.ts ?', 'où est le fichier ./tasses.ts dans le projet ?'])('un endroit : %s', (text) =>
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
    for (const denied of ['Ce fichier n’existe pas dans le projet.', 'Il n’existe pas.', 'Je ne trouve pas ce fichier.', 'Je ne vois pas de fichier tasses.ts.', 'Je n’ai pas trouvé `tasses.ts` dans le projet.', 'Le fichier « tasses.ts » est introuvable.'])
      expect(unusableReply(denied, ['packages/core/src/tasses.ts']), denied).not.toBeNull();
    for (const good of ['Dans tasses.ts, je n’ai pas trouvé de fonction de tri.', 'tasses.ts ne figure pas dans la liste des fichiers protégés.', 'La clé demandée n’est pas présente dans tasses.ts.', 'Le fichier tasses.ts renvoie une erreur si la tasse est introuvable.', 'Il compte. Il n’existe pas de tri dans tasses.ts.'])
      expect(unusableReply(good, ['packages/core/src/tasses.ts']), good).toBeNull();
    expect(onlyItsReply('Le fil s’écrit :\nUtilisateur : bonjour\nJarvis : salut\nVoilà.')).toContain('Voilà');
    expect(onlyItsReply('vinfos\nUtilisateur : trie')).toBe('vinfos');
    for (const good of ['Vitest.', 'Zod', 'La mémoire.', 'Pas encore.', 'Terminé.', 'Bien sûr !', 'exactement', 'Oui.', '12', 'src/index.ts', 'Il compte les tasses.', 'Bonjour !']) expect(unusableReply(good), good).toBeNull();
    expect(unusableReply('Le fichier tasses.ts compte. Le dossier thé n’existe pas.', ['packages/core/src/tasses.ts'])).toBeNull();
    expect(unusableReply('Le fichier bols.ts n’existe pas dans le projet.')).toBeNull();
  });
});

describe('« laisse tomber » et appels d’outils écrits (retour du 29 décembre, tâche 03g)', () => {
  it.each(['non mais laisse tomber', 'Laisse tomber.', 'euh en fait oublie ça', 'bon tant pis, merci', 'ok laisse, pas grave', 'non c’est pas grave'])('« %s » : on laisse', (text) => {
    expect(dropsTheSubject(text)).toBe(true);
  });
  it.each(['laisse tomber le tri par date et fais-le par nom', 'oublie pas les tests', 'laisse le bouton à gauche', 'non', 'on laisse le tri ?', 'pourquoi il laisse tomber les accents ?'])('« %s » : une vraie phrase', (text) => {
    expect(dropsTheSubject(text)).toBe(false);
  });
  it('« oui tant pis » devant une mission proposée : ni oui, ni non', () => {
    for (const text of ['oui tant pis', 'ok pas grave', 'D’accord, tant pis']) expect([text, dropOrAgree(text)]).toEqual([text, true]);
    for (const text of ['tant pis', 'non pas grave', 'ok laisse tomber', 'oui']) expect([text, dropOrAgree(text)]).toEqual([text, false]);
  });
  it('un appel d’outil écrit en texte n’est jamais montré', () => {
    const call = '{"name": "dev_search_code", "arguments": {"query": "tri"}}';
    for (const reply of [`vinfos ${call}`, call, `Je regarde le code du tri pour toi, une seconde. ${call}`, '```json\n' + call + '\n```', `<tool_call>${call}`, 'vinfos : le journal est trié'])
      expect([reply, unusableReply(reply)]).toEqual([reply, expect.any(String)]);
  });
  it('un exemple dans une explication reste montré', () => {
    expect(unusableReply('Le modèle demande un outil en écrivant un petit objet JSON, comme celui-ci :\n```json\n{"name": "dev_read_file", "arguments": {"path": "a.ts"}}\n```')).toBeNull();
    expect(unusableReply('Un outil se demande avec `{"name": "dev_read_file", "arguments": {}}`, que toolLoop.ts relit ensuite.')).toBeNull();
    expect(unusableReply('La balise <tool_call> est lue par toolLoop.ts.')).toBeNull();
    expect(unusableReply('Le fichier commence par {"name": "jarvis", "version": "5.0.86"}.')).toBeNull();
  });
});
