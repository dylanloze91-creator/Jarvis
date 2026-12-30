import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ATTENTE_IDEE_MS, IDEE_ATTENDUE, IDEE_PAS_GARDEE, IdeesService } from './service.js';

let dir = '';
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'jarvis-idees-'))));
afterEach(() => rm(dir, { recursive: true, force: true }));

// Phrases inventées.
function build(file = join(dir, 'idees', 'idees.json')) {
  const log: string[] = [];
  const clock = { now: new Date(2026, 11, 30, 9, 0).getTime() };
  const service = new IdeesService({ file: () => file, now: () => clock.now, log: (line) => log.push(line) });
  return { service, log, clock, file };
}

describe('la boîte à idées, sur le disque', () => {
  it('une idée dictée est gardée mot pour mot, relue dans le fichier, et rien d’autre n’est fait', async () => {
    const { service, file } = build();
    expect(await service.answer('Jarvis, idée : éteindre les lumières quand je pars', 'fenetre:1')).toBe('C’est gardé dans tes idées.');
    expect(await service.answer('j’ai une idée pour Zéphyr : un mode nuit, euh, réglable', 'fenetre:1')).toBe('C’est gardé dans tes idées, pour Zéphyr.');
    const ecrit = JSON.parse(await readFile(file, 'utf8')) as { idees: Array<{ texte: string; projet: string | null; etat: string }> };
    expect(ecrit.idees.map((one) => [one.texte, one.projet, one.etat])).toEqual([
      ['éteindre les lumières quand je pars', null, 'neuve'],
      ['un mode nuit, euh, réglable', 'Zéphyr', 'neuve'],
    ]);
    // Un autre service relit le même fichier : rien n'est perdu au redémarrage.
    expect((await build(file).service.toutes()).length).toBe(2);
  });

  it('une phrase ordinaire suit son chemin, et ne crée pas de fichier', async () => {
    const { service } = build();
    for (const said of ['t’as une idée de cadeau ?', 'aucune idée', 'c’est une bonne idée', 'éteins les lumières']) expect(await service.answer(said, 'fenetre:1')).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });

  it('« j’ai une idée » : la phrase suivante est l’idée, sur le même appareil, pendant deux minutes', async () => {
    const { service, clock } = build();
    expect(await service.answer('Jarvis, j’ai une idée', 'enceinte:salon:1')).toBe(IDEE_ATTENDUE);
    // Un autre appareil ne répond pas à sa place.
    expect(await service.answer('mets du jazz', 'fenetre:1')).toBeNull();
    expect(await service.answer('Mettre un crochet derrière la porte.', 'enceinte:salon:1')).toBe('C’est gardé dans tes idées.');
    expect((await service.toutes()).map((one) => one.texte)).toEqual(['Mettre un crochet derrière la porte.']);
    // La suivante n'est plus une idée.
    expect(await service.answer('mets du jazz', 'enceinte:salon:1')).toBeNull();
    // Trop tard : la phrase suit son chemin.
    await service.answer('j’ai une idée', 'fenetre:1');
    clock.now += ATTENTE_IDEE_MS + 1;
    expect(await service.answer('quelle heure est-il', 'fenetre:1')).toBeNull();
    // « Laisse tomber » : rien n'est gardé.
    await service.answer('j’ai une idée', 'fenetre:1');
    expect(await service.answer('Non, laisse tomber', 'fenetre:1')).toBe('D’accord, je ne garde rien.');
    expect((await service.toutes()).length).toBe(1);
  });

  it('un fichier illisible n’est jamais remplacé par une liste vide : il est mis de côté', async () => {
    const { service, file } = build();
    await mkdir(join(dir, 'idees'), { recursive: true });
    await writeFile(file, '{"version":1,"idees":[{"id":"a","texte":"Une idée d’avant","date":"2026-12-01T08:00:00.000Z","projet":null,"etat":"gardee"}]}');
    await service.answer('idée : une seconde', 'fenetre:1');
    expect((await service.toutes()).map((one) => one.texte)).toEqual(['Une idée d’avant', 'une seconde']);
    await writeFile(file, 'pas du json');
    await service.answer('idée : une troisième', 'fenetre:1');
    const gardes = await readdir(join(dir, 'idees'));
    // L'abîmé est toujours là, sous un autre nom, et la copie de secours a servi.
    expect(gardes.length).toBeGreaterThan(2);
    expect((await service.toutes()).map((one) => one.texte)).toContain('Une idée d’avant');
  });

  it('le disque refuse : c’est dit, jamais « c’est gardé », et le journal ne porte pas l’idée', async () => {
    // Le « fichier » est un dossier : l'écriture échoue.
    const { service, log } = build(dir);
    expect(await service.answer('idée : un secret bien à moi', 'fenetre:1')).toBe(IDEE_PAS_GARDEE);
    expect(log.join('\n')).not.toContain('secret');
  });
});
