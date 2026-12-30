import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDEE_A_DIRE, IDEE_PAS_GARDEE, IdeesService } from './service.js';

let dir = '';
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'jarvis-idees-'))));
afterEach(() => rm(dir, { recursive: true, force: true }));

// Phrases inventées.
function build(dossier = join(dir, 'idees'), equipe: string | null = null) {
  const file = join(dossier, 'idees.json');
  const log: string[] = [];
  const clock = { now: new Date(2026, 11, 30, 9, 0).getTime() };
  const service = new IdeesService({ dir: () => dossier, teamDir: () => equipe, now: () => clock.now, log: (line) => log.push(line) });
  return { service, log, clock, file };
}

describe('la boîte à idées, sur le disque', () => {
  it('une idée dictée est gardée mot pour mot, relue dans le fichier, et rien d’autre n’est fait', async () => {
    const { service, file } = build();
    expect(await service.answer('Jarvis, idée : éteindre les lumières quand je pars')).toBe('C’est gardé dans tes idées.');
    expect(await service.answer('j’ai une idée pour Zéphyr : un mode nuit, euh, réglable')).toBe('C’est gardé dans tes idées, pour Zéphyr.');
    const ecrit = JSON.parse(await readFile(file, 'utf8')) as Array<{ texte: string; projet: string | null; etat: string }>;
    expect(ecrit.map((one) => [one.texte, one.projet, one.etat])).toEqual([
      ['éteindre les lumières quand je pars', null, 'neuve'],
      ['un mode nuit, euh, réglable', 'Zéphyr', 'neuve'],
    ]);
    // Un autre service relit le même fichier : rien n'est perdu au redémarrage.
    expect((await build(join(dir, 'idees')).service.toutes()).length).toBe(2);
  });

  it('une phrase ordinaire suit son chemin, et ne crée pas de fichier', async () => {
    const { service } = build();
    for (const said of ['t’as une idée de cadeau ?', 'aucune idée', 'c’est une bonne idée', 'éteins les lumières']) expect(await service.answer(said)).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });

  it('« j’ai une idée » tout court : Jarvis dit comment la donner, et la phrase suivante n’est jamais avalée', async () => {
    const { service } = build();
    expect(await service.answer('Jarvis, j’ai une idée')).toBe(IDEE_A_DIRE);
    expect(await service.answer('J’ai une idée pour Zéphyr')).toContain('idée pour Zéphyr');
    for (const said of ['stop', 'arrête la musique', 'éteins tout', 'je sors', 'quelle heure est-il', 'Mettre un crochet derrière la porte.']) expect(await service.answer(said), said).toBeNull();
    expect(await service.toutes()).toEqual([]);
    expect(await service.answer('idée : mettre un crochet derrière la porte')).toBe('C’est gardé dans tes idées.');
  });

  it('deux idées dites en même temps sont gardées toutes les deux', async () => {
    const { service } = build();
    await Promise.all(['idée : la première', 'idée : la seconde', 'idée : la troisième'].map((said) => service.answer(said)));
    expect((await service.toutes()).map((one) => one.texte).sort()).toEqual(['la première', 'la seconde', 'la troisième']);
  });

  it('un fichier abîmé : la copie de secours est reprise, et l’abîmé est mis de côté, jamais effacé', async () => {
    const { service, file } = build();
    await mkdir(join(dir, 'idees'), { recursive: true });
    await writeFile(file, '[{"id":"a","texte":"Une idée d’avant","date":"2026-12-01T08:00:00.000Z","projet":null,"etat":"gardee"}]');
    await service.answer('idée : une seconde');
    expect((await service.toutes()).map((one) => one.texte)).toEqual(['une seconde', 'Une idée d’avant']);
    await writeFile(file, 'pas du json');
    expect(await service.answer('idée : une troisième')).toBe('C’est gardé dans tes idées.');
    expect((await readdir(join(dir, 'idees'))).length).toBeGreaterThan(2);
    expect((await service.toutes()).map((one) => one.texte)).toEqual(['une troisième', 'Une idée d’avant']);
  });

  it('le disque refuse : c’est dit, jamais « c’est gardé », et le journal ne porte pas l’idée', async () => {
    // Le dossier du carnet est un fichier : l'écriture échoue.
    await writeFile(join(dir, 'pris'), 'x');
    const { service, log } = build(join(dir, 'pris'));
    expect(await service.answer('idée : un secret bien à moi')).toBe(IDEE_PAS_GARDEE);
    expect(log.join('\n')).not.toContain('secret');
  });

  // Points 3 et 4 de la carte : garder, écarter, donner à l'équipe. Idées inventées.
  it('garder et écarter : l’idée quitte les neuves, rien n’est supprimé', async () => {
    const { service, file } = build();
    await service.answer('idée : ranger les vis par taille');
    await service.answer('idée : un minuteur pour le thé');
    const neuves = await service.neuves();
    const vis = neuves.find((one) => one.texte.includes('vis'));
    const the = neuves.find((one) => one.texte.includes('thé'));
    expect(await service.decider(vis!.id, 'garder')).toEqual({ ok: true, text: 'Gardée.' });
    expect((await service.decider(the!.id, 'ecarter')).ok).toBe(true);
    expect(await service.neuves()).toEqual([]);
    const ecrit = JSON.parse(await readFile(file, 'utf8')) as Array<{ texte: string; etat: string }>;
    expect(ecrit.map((one) => [one.texte, one.etat])).toEqual([['ranger les vis par taille', 'gardee'], ['un minuteur pour le thé', 'ecartee']]);
    // Un second choix sur la même idée ne fait rien.
    expect((await service.decider(vis!.id, 'ecarter')).ok).toBe(false);
  });

  it('donner à l’équipe : écrite dans le fichier de l’équipe, relue, puis notée « passée » ; les autres n’y vont pas', async () => {
    const equipe = join(dir, 'equipe');
    await mkdir(equipe);
    const { service, file } = build(join(dir, 'idees'), equipe);
    await service.answer('idée pour VX : un bouton pour tout annuler');
    await service.answer('idée : une autre, pas donnée');
    const donnee = (await service.neuves()).find((one) => one.texte.includes('bouton'))!;
    expect(await service.decider(donnee.id, 'donner')).toEqual({ ok: true, text: 'Donnée à l’équipe.' });
    const lu = JSON.parse(await readFile(join(equipe, 'idees-pour-l-equipe.json'), 'utf8')) as Array<{ texte: string; projet: string | null }>;
    expect(lu.map((one) => [one.texte, one.projet])).toEqual([['un bouton pour tout annuler', 'VX']]);
    const ecrit = JSON.parse(await readFile(file, 'utf8')) as Array<{ texte: string; etat: string }>;
    expect(ecrit.find((one) => one.texte.includes('bouton'))!.etat).toBe('passee');
    expect((await service.neuves()).map((one) => one.texte)).toEqual(['une autre, pas donnée']);
  });

  it('deux idées données au même instant : les deux sont dans le fichier de l’équipe ; donner puis écarter la même : un seul choix (relecture)', async () => {
    const equipe = join(dir, 'equipe');
    await mkdir(equipe);
    const { service } = build(join(dir, 'idees'), equipe);
    await service.answer('idée : une lampe sur l’établi');
    await service.answer('idée : un crochet pour le casque');
    await service.answer('idée : un tiroir à câbles');
    const [lampe, crochet, tiroir] = await service.neuves();
    const ensemble = await Promise.all([service.decider(lampe!.id, 'donner'), service.decider(crochet!.id, 'donner')]);
    expect(ensemble.map((one) => one.ok)).toEqual([true, true]);
    const lu = JSON.parse(await readFile(join(equipe, 'idees-pour-l-equipe.json'), 'utf8')) as Array<{ texte: string }>;
    expect(lu.map((one) => one.texte).sort()).toEqual(['un crochet pour le casque', 'une lampe sur l’établi']);
    const [donne, ecarte] = await Promise.all([service.decider(tiroir!.id, 'donner'), service.decider(tiroir!.id, 'ecarter')]);
    expect([donne.ok, ecarte.ok]).toEqual([true, false]);
  });

  it('pas de dossier de l’équipe : c’est dit, l’idée reste à trier, aucun dossier n’est créé', async () => {
    const { service } = build(join(dir, 'idees'), join(dir, 'absent'));
    await service.answer('idée : repeindre le garage');
    const [idee] = await service.neuves();
    const out = await service.decider(idee!.id, 'donner');
    expect(out.ok).toBe(false);
    expect(out.text).toContain('dossier de l’équipe');
    expect((await service.neuves()).length).toBe(1);
    expect(await readdir(dir)).toEqual(['idees']);
  });

  describe('le tri du soir (point 2) : il propose, il ne change rien', () => {
    const dicte = async (service: IdeesService, clock: { now: number }, ...phrases: string[]) => {
      for (const phrase of phrases) {
        await service.answer(`idée : ${phrase}`);
        clock.now += 60_000;
      }
    };

    it('les propositions vérifiées sont gardées à côté du carnet, le texte dit ne bouge pas', async () => {
      const { service, clock, file } = build();
      await dicte(service, clock, 'une étagère pour les bobines sous le bureau', 'que le minuteur dise le temps qui reste', 'ranger les bobines sur une étagère');
      const avant = await readFile(file, 'utf8');
      const vus: string[] = [];
      const fait = await service.trier(async (system, user) => {
        vus.push(system, user);
        return '[{"n":1,"titre":"Étagère à bobines","projet":"Atelier","comme":null},{"n":2,"titre":"Minuteur bavard","projet":null,"comme":null},{"n":3,"titre":"Étagère bis","projet":"Atelier","comme":1}]';
      });
      expect(fait).toEqual({ lues: 3, proposees: 3 });
      // Les plus anciennes d'abord, numérotées.
      expect(vus[1]).toContain('1. une étagère pour les bobines sous le bureau');
      expect(await readFile(file, 'utf8')).toBe(avant);
      const vue = await service.aTrier();
      expect(vue.map((one) => one.texte).sort()).toEqual(['que le minuteur dise le temps qui reste', 'ranger les bobines sur une étagère', 'une étagère pour les bobines sous le bureau']);
      expect(vue.find((one) => one.texte.startsWith('ranger'))?.propose).toEqual({ titre: 'Étagère bis', projet: 'Atelier', commeTexte: 'une étagère pour les bobines sous le bureau' });
      expect(vue.every((one) => one.etat === 'neuve')).toBe(true);
    });

    it('une idée déjà lue par le tri n’est pas redonnée ; sans idée neuve, le modèle n’est pas appelé', async () => {
      const { service, clock } = build();
      await dicte(service, clock, 'un tiroir pour les forets');
      let appels = 0;
      const ask = async () => {
        appels += 1;
        return '[{"n":1,"titre":"Tiroir à forets","projet":null,"comme":null}]';
      };
      await service.trier(ask);
      expect(await service.trier(ask)).toEqual({ lues: 0, proposees: 0 });
      expect(appels).toBe(1);
      await dicte(service, clock, 'une lampe au-dessus de l’établi');
      expect(await service.trier(ask)).toEqual({ lues: 1, proposees: 1 });
    });

    it.each([
      ['une réponse illisible', async () => 'Je ne vois pas comment trier.'],
      ['une panne du modèle', async () => Promise.reject(new Error('modèle absent'))],
    ])('%s : aucune proposition, le carnet intact, aucun texte d’idée au journal', async (_nom, ask) => {
      const { service, clock, file, log } = build();
      await dicte(service, clock, 'un tiroir pour les forets');
      const avant = await readFile(file, 'utf8');
      expect(await service.trier(ask)).toEqual({ lues: 1, proposees: 0 });
      expect(await readFile(file, 'utf8')).toBe(avant);
      expect((await service.aTrier())[0]!.propose).toBeUndefined();
      expect(log.join(' ')).not.toContain('forets');
    });

    it('une idée triée par l’utilisateur sort des propositions', async () => {
      const { service, clock } = build();
      await dicte(service, clock, 'un tiroir pour les forets', 'une lampe au-dessus de l’établi');
      await service.trier(async () => '[{"n":1,"titre":"Tiroir","projet":null,"comme":null},{"n":2,"titre":"Lampe","projet":null,"comme":null}]');
      const [premiere] = await service.aTrier();
      await service.decider(premiere!.id, 'ecarter');
      await dicte(service, clock, 'des crochets au mur');
      await service.trier(async () => '[{"n":1,"titre":"Crochets","projet":null,"comme":null}]');
      const fichier = JSON.parse(await readFile(join(dir, 'idees', 'tri.json'), 'utf8')) as Record<string, unknown>;
      expect(Object.keys(fichier)).toHaveLength(2);
      expect(fichier[premiere!.id]).toBeUndefined();
    });
  });
});
