import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { defaultSettings, parseSettings } from '@jarvis/core';
import { KnowledgeStore, assertIndexableFolder, extractPdfText, isBlockedFolder } from './knowledge.js';

describe('KnowledgeStore', () => {
  it('garde une correction après redémarrage et retrouve la fiche pertinente', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-'));
    const first = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });
    const { noteToRecord } = await import('@jarvis/core');
    await first.applyLearning(
      noteToRecord({ id: 'corr', text: 'Non, le respawn est la touche R', now: 10 }),
    );
    const restarted = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });
    const hits = await restarted.relevantLearning('quelle touche pour respawn');
    expect(hits.map((item) => item.id)).toEqual(['corr']);
    const removed = await restarted.deleteLearning('corr');
    expect(removed).toEqual([]);
  });

  it('garde les fiches écrites en même temps par deux magasins', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-race-'));
    const { noteToRecord } = await import('@jarvis/core');
    const options = {
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    };
    const words = ['zero', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'];
    const left = new KnowledgeStore(options);
    const right = new KnowledgeStore(options);
    await Promise.all(
      words.map((word, i) =>
        Promise.all([
          left.applyLearning(
            noteToRecord({ id: `alpha-${i}`, text: `Retiens fichealpha${word}`, now: i + 1 }),
          ),
          right.applyLearning(
            noteToRecord({ id: `bravo-${i}`, text: `Retiens fichebravo${word}`, now: i + 50 }),
          ),
        ]),
      ),
    );
    const third = new KnowledgeStore(options);
    const ids = (await third.listLearning()).map((item) => item.id).sort();
    expect(ids).toEqual(
      [
        ...Array.from({ length: 8 }, (_, i) => `alpha-${i}`),
        ...Array.from({ length: 8 }, (_, i) => `bravo-${i}`),
      ].sort(),
    );
  }, 15_000);

  it('retrouve une fiche pendant qu’une autre instance réécrit la conversation', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-live-'));
    const { noteToRecord } = await import('@jarvis/core');
    const options = {
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    };
    const first = new KnowledgeStore(options);
    await first.applyLearning(
      noteToRecord({
        id: 'regle',
        text: 'Retiens que les tests de ce projet utilisent node:test, pas jest.',
        now: 1,
      }),
    );
    const second = new KnowledgeStore(options);
    const [hits] = await Promise.all([
      second.relevantLearning('Ajoute un test node:test pour une addition de deux nombres.', 4),
      first.indexConversation('conversation:campagne', 'user: autre\nassistant: ok', defaultSettings),
    ]);
    expect(hits.map((item) => item.id)).toEqual(['regle']);
    const third = new KnowledgeStore(options);
    expect((await third.listLearning()).map((item) => item.id)).toContain('regle');
  });

  // Attendu changé par la carte 04l (demande de l'utilisateur) : l'armoire garde tout. Avant : la fin seulement.
  it('une très longue discussion : son début et sa fin sont gardés', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-memoire-longue-'));
    const store = new KnowledgeStore({ getUserDataPath: () => dir, fetchImpl: async () => new Response('nope', { status: 404 }) });
    const middle = Array.from({ length: 3_000 }, (_, index) => `user: phrase numéro ${index}`).join('\n');
    await store.indexConversation('conversation:longue', `user: le tout premier sujet, les hirondelles\n${middle}\nuser: le dernier sujet, la brouette`, defaultSettings);
    const raw = await readFile(join(dir, 'knowledge-index.json'), 'utf8');
    expect(raw).toContain('la brouette');
    expect(raw).toContain('les hirondelles');
  });

  describe('l’armoire garde toute la discussion (carte 04l)', () => {
    const NOW = new Date(2026, 11, 10, 9, 0).getTime();
    const long = (count: number) => Array.from({ length: count }, (_, i) => ({ at: NOW + i * 600_000, text: `user: question ${i} sur le jardin et les outils\nassistant: réponse ${i}, ${'on en parle un peu '.repeat(12)}`, ...(i % 40 > 30 ? { from: 'le téléphone' } : {}) }));
    const dirs: string[] = [];
    afterAll(() => Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))));
    const open = async (vector: boolean) => {
      const dir = await mkdtemp(join(tmpdir(), 'jarvis-armoire-'));
      dirs.push(dir);
      const asked: string[] = [];
      const store = new KnowledgeStore({
        getUserDataPath: () => dir,
        fetchImpl: async (_url, init) => {
          asked.push(String(init?.body));
          return vector ? new Response(JSON.stringify({ embeddings: [Array.from({ length: 16 }, () => 0.5)] }), { status: 200 }) : new Response('nope', { status: 404 });
        },
      });
      return { store, asked, read: async () => JSON.parse(await readFile(join(dir, 'knowledge-index.json'), 'utf8')) as { chunks: Array<{ title: string; text: string; updatedAt: number; embedding?: number[]; kind: string }> } };
    };

    it('trois cents échanges : le tout premier se retrouve, avec sa date et son appareil', async () => {
      const { store } = await open(false);
      const talk = long(300);
      talk[0]!.text = 'user: la clé de la remise est sous le pot bleu\nassistant: d’accord';
      talk[35]!.text = 'user: Léonie préfère les tulipes\nassistant: noté';
      await store.indexConversation('conversation:c', '', defaultSettings, talk);
      const [first] = await store.search('où est la clé de la remise', defaultSettings, 3);
      expect(first?.text).toContain('sous le pot bleu');
      expect(first?.title).toBe('Discussion du jeudi 10 décembre 2026');
      const [phone] = await store.search('Léonie tulipes', defaultSettings, 1);
      expect(phone?.title).toContain('depuis le téléphone');
    });

    it('vingt questions sur trois cents échanges et plusieurs jours : le bon passage est rendu, daté', async () => {
      const { recallAsked } = await import('@jarvis/core');
      const { store } = await open(false);
      const facts: Array<[number, string, string]> = [
        [0, 'le code du cadenas du cabanon est 7315', 'c’était quoi déjà le code du cadenas'], [2, 'la peinture du couloir sera vert sauge', 'qu’est-ce que j’avais décidé pour la peinture du couloir ?'],
        [5, 'le plombier s’appelle Anselme', 'tu te souviens du plombier ?'], [8, 'on garde le vieux buffet de mamie', 'on avait dit quoi pour le buffet'], [11, 'le chat est allergique au poulet', 'tu te rappelles l’allergie du chat, le poulet ?'],
        [30, 'la haie sera taillée en octobre', 'on avait décidé quoi pour la haie ?'], [45, 'le portail coûte 840 euros', 'on avait dit combien pour le portail'], [60, 'Odile prête sa remorque', 'tu te souviens qui prête sa remorque'],
        [75, 'le potager ira près du puits', 'où est-ce qu’on avait dit de mettre le potager ?'], [90, 'la machine à coudre est réparée', 'tu te souviens de la machine à coudre'], [110, 'le garage ouvre à 7 h 30', 'on avait dit quoi sur le garage'],
        [130, 'le gâteau sera au citron', 'on avait choisi quoi comme gâteau ?'], [150, 'la tente fait quatre places', 'tu te souviens de la tente ?'], [170, 'le vélo a besoin d’une chaîne', 'qu’est-ce que j’avais dit sur le vélo'],
        [190, 'le tapis vient de Nîmes', 'on avait parlé de quoi pour le tapis ?'], [210, 'les volets seront bleus', 'on avait choisi quelle couleur pour les volets'], [230, 'le poêle consomme deux stères', 'tu te souviens du poêle'],
        [250, 'la cousine arrive le 4', 'elle arrive quand déjà ma cousine'], [270, 'le miel vient de chez Barnabé', 'tu te souviens du miel ?'], [299, 'la serre aura six vitres', 'on avait dit combien de vitres pour la serre'],
      ];
      // Trois jours et demi, un échange toutes les seize minutes.
      const talk = long(300).map((one, i) => ({ ...one, at: NOW + i * 960_000 }));
      for (const [i, said] of facts) talk[i]!.text = `user: ${said}\nassistant: d’accord`;
      await store.indexConversation('conversation:c', '', defaultSettings, talk);
      const now = new Date(NOW + 5 * 86_400_000);
      const missed: string[] = [];
      for (const [, said, question] of facts) {
        const asked = recallAsked(question, now);
        const found = asked ? await store.recallTalk(question, asked, defaultSettings) : [];
        if (!found.some((one) => one.text.includes(said) && /^Discussion du /.test(one.title))) missed.push(question);
      }
      expect(missed).toEqual([]);
      // Un sujet dont on n'a jamais parlé : rien, plutôt qu'un faux souvenir.
      const never = 'on avait dit quoi pour la piscine ?';
      expect(await store.recallTalk(never, recallAsked(never, now)!, defaultSettings)).toEqual([]);
      // « Hier » (rien ce jour-là) et un jour où l'on a parlé.
      const yesterday = 'de quoi on a parlé hier ?';
      expect(await store.recallTalk(yesterday, recallAsked(yesterday, now)!, defaultSettings)).toEqual([]);
      const friday = 'de quoi on a parlé vendredi ?';
      const some = await store.recallTalk(friday, recallAsked(friday, now)!, defaultSettings);
      expect(some.length).toBeGreaterThan(1);
      expect(some.every((one) => one.title.includes('vendredi'))).toBe(true);
    });

    it('supprimée pendant que ses vecteurs se calculent : elle ne revient pas', async () => {
      const dir = await mkdtemp(join(tmpdir(), 'jarvis-oubli-'));
      dirs.push(dir);
      let started = (): void => undefined;
      let release = (): void => undefined;
      const waiting = new Promise<void>((done) => (started = done));
      const gate = new Promise<void>((done) => (release = done));
      const store = new KnowledgeStore({ getUserDataPath: () => dir, fetchImpl: async () => (started(), await gate, new Response('nope', { status: 404 })) });
      const putting = store.indexConversation('conversation:a', '', defaultSettings, [{ at: NOW, text: 'user: secret du grenier' }]);
      await waiting;
      await store.forgetConversation('a');
      release();
      await putting;
      expect(await store.listChunks()).toEqual([]);
    });

    it('deux tours rapprochés : le plus ancien, fini en dernier, n’écrase pas le plus récent', async () => {
      const dir = await mkdtemp(join(tmpdir(), 'jarvis-course-'));
      dirs.push(dir);
      let release = (): void => undefined;
      let started = (): void => undefined;
      const waiting = new Promise<void>((done) => (started = done));
      const gate = new Promise<void>((done) => (release = done));
      let calls = 0;
      const store = new KnowledgeStore({
        getUserDataPath: () => dir,
        fetchImpl: async () => {
          if ((calls += 1) === 1) {
            started();
            await gate;
          }
          return new Response('nope', { status: 404 });
        },
      });
      const first = { at: NOW, text: 'user: le début' };
      const old = store.indexConversation('conversation:a', '', defaultSettings, [first]);
      await waiting;
      await store.indexConversation('conversation:a', '', defaultSettings, [first, { at: NOW + 60_000, text: 'user: la suite' }]);
      release();
      await old;
      expect((await store.listChunks()).map((one) => one.text).join()).toContain('la suite');
    });

    it('ménage au démarrage : seules les discussions qui n’existent plus partent', async () => {
      const { store } = await open(false);
      await store.remember('Le portillon grince.', defaultSettings);
      for (const id of ['a', 'b']) await store.indexConversation(`conversation:${id}`, '', defaultSettings, [{ at: NOW, text: `user: sujet ${id}` }]);
      await store.pruneConversations(['b']);
      expect((await store.listChunks()).map((one) => one.source).filter((one) => one.startsWith('conversation:'))).toEqual(['conversation:b']);
      expect(await store.listChunks()).toHaveLength(2);
    });

    it('culture générale : un mot en commun ne fait pas un souvenir', async () => {
      const { recallAsked } = await import('@jarvis/core');
      const { store } = await open(false);
      await store.indexConversation('conversation:a', '', defaultSettings, [{ at: NOW, text: 'user: tout le monde vient dimanche, on prend la Capitale comme journal' }]);
      for (const said of ['qui a gagné la coupe du monde 1998 déjà ?', 'c’est quoi déjà la capitale du Pérou ?']) {
        const asked = recallAsked(said, new Date(NOW + 86_400_000));
        expect(asked ? await store.recallTalk(said, asked, defaultSettings) : []).toEqual([]);
      }
    });

    it('discussion supprimée : ses passages partent, les autres et les souvenirs restent', async () => {
      const { store, read } = await open(false);
      await store.remember('Le portillon grince.', defaultSettings);
      await store.indexConversation('conversation:a', '', defaultSettings, [{ at: NOW, text: 'user: secret du grenier' }]);
      await store.indexConversation('conversation:b', '', defaultSettings, [{ at: NOW, text: 'user: recette du flan' }]);
      await store.forgetConversation('a');
      expect(JSON.stringify(await read())).not.toContain('grenier');
      expect(JSON.stringify(await read())).toContain('flan');
      await store.forgetConversation();
      expect(JSON.stringify(await read())).not.toContain('flan');
      expect(JSON.stringify(await read())).toContain('portillon');
    });

    it('un tour de plus ne recalcule qu’un ou deux vecteurs, et les vieux passages ne rajeunissent pas', async () => {
      const { store, asked, read } = await open(true);
      await store.indexConversation('conversation:c', '', defaultSettings, long(300));
      const before = asked.length;
      expect(before).toBeGreaterThan(50);
      await store.indexConversation('conversation:c', '', defaultSettings, long(301));
      expect(asked.length - before).toBeLessThanOrEqual(2);
      const { chunks } = await read();
      expect(chunks.every((one) => one.embedding)).toBe(true);
      expect(Math.min(...chunks.map((one) => one.updatedAt))).toBe(NOW);
    });

    it('modèle arrêté : une seule tentative, la discussion est rangée quand même', async () => {
      const { store, asked, read } = await open(false);
      await store.indexConversation('conversation:c', '', defaultSettings, long(200));
      expect(asked.length).toBeLessThanOrEqual(2);
      expect((await read()).chunks.length).toBeGreaterThan(30);
    });

    it('plafond dépassé : les plus vieux passages perdent leur vecteur, jamais leurs mots', async () => {
      const { store, read } = await open(true);
      const huge = Array.from({ length: 4_100 }, (_, i) => ({ at: NOW + i * 60_000, text: `user: sujet${i} ${'x'.repeat(1_190)}` }));
      await store.indexConversation('conversation:c', '', defaultSettings, huge);
      const { chunks } = await read();
      expect(chunks).toHaveLength(4_100);
      expect(chunks.filter((one) => one.embedding)).toHaveLength(4_000);
      expect(chunks.find((one) => one.text.includes('sujet0 '))?.embedding).toBeUndefined();
      expect((await store.search('sujet0', defaultSettings, 8)).some((one) => one.text.includes('sujet0 '))).toBe(true);
    }, 60_000);
  });

  it('marque périmée une page web trop ancienne au rechargement', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-learning-stale-'));
    const first = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });
    const { webHitToRecord } = await import('@jarvis/core');
    await first.applyLearning(
      webHitToRecord(
        { title: 'doc', url: 'https://nodejs.org/api/test.html', snippet: 'node:test stable' },
        'old-web',
        1,
      ),
    );
    const raw = JSON.parse(await readFile(join(dir, 'knowledge-index.json'), 'utf8')) as {
      chunks: Array<{ learning?: { lastCheckedAt: number } }>;
    };
    const learning = raw.chunks.find((chunk) => chunk.learning)?.learning;
    if (!learning) throw new Error('fiche absente');
    learning.lastCheckedAt = 1;
    await writeFile(join(dir, 'knowledge-index.json'), JSON.stringify(raw), 'utf8');
    const restarted = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });
    const items = await restarted.listLearning();
    expect(items.find((item) => item.id === 'old-web')?.status).toBe('stale');
  });

  it('mémorise et retrouve un fait en recherche lexicale sans embeddings', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-knowledge-'));
    const store = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });

    await store.remember('Le code Wi-Fi du bureau est Jarvis42', defaultSettings, 'Wi-Fi');
    const hits = await store.search('code wifi bureau', defaultSettings, 4);

    expect(hits[0]?.text).toMatch(/Jarvis42/);
    expect(hits[0]?.kind).toBe('memory');
    const section = JSON.parse(await readFile(join(dir, 'memory', 'projects.json'), 'utf8')) as Array<{
      text: string;
    }>;
    expect(section[0]?.text).toMatch(/Jarvis42/);
    const stats = await store.stats();
    expect(stats.chunks).toBe(1);
    expect(stats.embedded).toBe(0);
  });

  it('indexe un dossier texte et ignore un fichier trop gros conceptuellement via extension', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-knowledge-'));
    const docs = join(dir, 'docs');
    await mkdir(docs);
    await writeFile(join(docs, 'notes.md'), 'Le projet SiteBlock parle à une API locale.', 'utf8');
    await writeFile(join(docs, 'secret.bin'), 'not-text', 'utf8');

    const store = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });
    const result = await store.indexFolder(docs, defaultSettings);
    expect(result.files).toBe(1);
    expect(result.chunks).toBeGreaterThan(0);

    const hits = await store.search('SiteBlock API locale', defaultSettings);
    expect(hits.some((hit) => hit.text.includes('SiteBlock'))).toBe(true);
  });

  it('refuse d’indexer la racine ou un dossier Windows', async () => {
    await expect(assertIndexableFolder('C:\\Windows')).rejects.toThrow(/système/i);
    await expect(assertIndexableFolder('C:\\Program Files\\Jarvis')).rejects.toThrow(/système/i);
    await expect(assertIndexableFolder('/')).rejects.toThrow();
    await expect(assertIndexableFolder('/etc/nginx')).rejects.toThrow(/système/i);
    await expect(assertIndexableFolder('docs')).rejects.toThrow(/absolu/i);
  });

  it('5.0.64 : un segment « dev », « bin » ou « root » au milieu du chemin ne bloque plus', () => {
    expect(isBlockedFolder('C:\\dev\\Jarvis\\docs')).toBe(false);
    expect(isBlockedFolder('C:\\Users\\dylan\\bin')).toBe(false);
    expect(isBlockedFolder('/home/user/dev/projets')).toBe(false);
    expect(isBlockedFolder('C:\\')).toBe(true);
    expect(isBlockedFolder('D:\\ProgramData\\x')).toBe(true);
    expect(isBlockedFolder('/usr/share')).toBe(true);
  });

  it('revue 5.0.64, point 6 : les dossiers système restent bloqués par WSL, UNC et chemin long', () => {
    for (const folder of [
      '/mnt/c/Windows',
      '/mnt/c/Windows/System32/drivers',
      '/mnt/d/Program Files/Jarvis',
      '/mnt/c',
      '\\\\wsl$\\Ubuntu\\etc',
      '\\\\wsl$\\Ubuntu\\etc\\nginx',
      '\\\\wsl$\\Ubuntu\\usr\\share',
      '\\\\wsl.localhost\\Ubuntu\\root',
      '\\\\wsl$\\Ubuntu',
      '\\\\serveur\\partage\\Windows',
      '\\\\serveur\\c$\\Windows\\System32',
      '\\\\serveur\\c$',
      '\\\\serveur',
      '\\\\?\\C:\\Windows',
      '\\\\?\\C:\\',
      '\\\\?\\UNC\\serveur\\partage\\Program Files',
      'C:\\Users\\dylan\\..\\Windows',
      '//wsl$/Ubuntu/etc',
    ]) {
      expect(isBlockedFolder(folder), folder).toBe(true);
    }
  });

  it('revue 5.0.64, point 6 : un dossier d’utilisateur reste indexable par WSL, UNC et chemin long', () => {
    for (const folder of [
      '/mnt/c/dev/Jarvis',
      '/mnt/c/Users/dylan/Documents',
      '\\\\wsl$\\Ubuntu\\home\\dylan\\dev',
      '\\\\wsl.localhost\\Ubuntu\\home\\dylan\\bin',
      '\\\\serveur\\partage\\Projets',
      '\\\\serveur\\c$\\dev\\Jarvis',
      '\\\\?\\C:\\dev\\Jarvis',
      'C:\\dev\\Jarvis\\docs',
    ]) {
      expect(isBlockedFolder(folder), folder).toBe(false);
    }
  });

  it('indexe le texte lisible d’un PDF simple et ignore le binaire', () => {
    const pdf = Buffer.from('BT (Marge nette 12 pour cent) Tj ET', 'latin1');
    expect(extractPdfText(pdf)).toMatch(/Marge nette/);
    expect(extractPdfText(Buffer.from([0, 1, 2, 3]))).toBe('');
  });
});

describe('sans modèle pour les vecteurs (un jeu tourne)', () => {
  it('une discussion déjà apprise garde les siens, et la suite les reçoit après la partie', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jarvis-jeu-'));
    let playing = false;
    const store = new KnowledgeStore({
      getUserDataPath: () => dir,
      fetchImpl: async () => {
        if (playing) throw new Error('un jeu tourne');
        return Response.json({ embeddings: [Array.from({ length: 16 }, () => 0.5)] });
      },
    });
    const settings = parseSettings({ provider: 'ollama' });
    const embedded = async () => (await store.stats()).embedded;
    await store.indexConversation('d1', 'Rosalie range le garage.', settings);
    expect(await embedded()).toBe(1);
    playing = true;
    await store.indexConversation('d1', 'Rosalie range le garage.', settings);
    expect(await embedded()).toBe(1);
    await store.indexConversation('d2', 'Quentin répare la porte.', settings);
    expect(await embedded()).toBe(1);
    expect(await store.fillEmbeddings(settings)).toBe(0);
    playing = false;
    expect(await store.fillEmbeddings(settings)).toBe(1);
    expect(await embedded()).toBe(2);
    await rm(dir, { recursive: true, force: true });
  });
});
