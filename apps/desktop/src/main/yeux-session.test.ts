import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent } from '../shared/ipc.js';

/** Les yeux : une photo et une question, dans la vraie session de chat, puis le regard avec un faux Ollama. */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-yeux-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.0', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { creerYeux } = await import('./yeux/yeux.js');
const { creerRegarder, photoTropGrande } = await import('./yeux/regarder.js');

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array<number>(500).fill(7), 0xff, 0xd9]);
const JPEG_B64 = Buffer.from(JPEG).toString('base64');
const VISION = core.MODELE_VISION_PROVISOIRE;

afterAll(() => rmSync(userData, { recursive: true, force: true }));

type Regard = Awaited<ReturnType<ReturnType<typeof creerRegarder>>>;

function monter(options: { yeux?: boolean; webcams?: { nom: string; piece: string }[]; panne?: string; provider?: 'ollama' | 'openai'; regard?: Partial<Regard> | Error; attendre?: Promise<void> } = {}) {
  const settings = core.parseSettings({ provider: options.provider ?? 'ollama', model: 'qwen2.5:7b', apiKey: 'x', ...(options.yeux === undefined ? {} : { yeux: { enabled: options.yeux, ...(options.webcams ? { webcams: options.webcams } : {}) } }) });
  const auModele: string[] = [];
  const historique: string[][] = [];
  const registry = new core.ProviderRegistry();
  for (const descriptor of [core.ollamaDescriptor, core.openAIDescriptor]) {
    registry.register({ ...descriptor }, (config) => ({
      id: descriptor.id,
      label: descriptor.label,
      model: config.model,
      requiresApiKey: false,
      async *streamChat(request) {
        auModele.push(request.messages.at(-1)?.content ?? '');
        historique.push(request.messages.map((x) => x.content));
        yield { type: 'text' as const, delta: 'Réponse du modèle.' };
        yield { type: 'done' as const, finishReason: 'stop' as const };
      },
    }));
  }
  const horloge = { t: 1_000_000 };
  const regards: { question: string; octets: Uint8Array; oral: boolean; parler: boolean; sansRecherche?: boolean }[] = [];
  const prises: string[] = [];
  const films: number[] = [];
  const yeux = creerYeux({
    getSettings: () => settings,
    maintenant: () => horloge.t,
    webcam: {
      noms: async () => [],
      photo: async ({ nom, piece }) => {
        prises.push(nom);
        return options.panne ? { raison: options.panne } : { octets: JPEG, type: 'image/jpeg' as const, prisA: horloge.t, camera: `Webcam « ${piece} »` };
      },
    },
    regarderVideo: async (entree) => {
      films.push(entree.video.images.length);
      return { texte: 'On soude une carte.', prive: false, instants: [], son: 'muet' };
    },
    regarder: async (entree) => {
      regards.push({ question: entree.question, octets: entree.photo.octets, oral: entree.oral, parler: Boolean(entree.parler), ...(entree.sansRecherche ? { sansRecherche: true } : {}) });
      entree.avancement?.('Je cherche « MAX98357A datasheet »…');
      await options.attendre;
      if (options.regard instanceof Error) throw options.regard;
      return { texte: 'Un ampli MAX98357A.', vision: { description: '', texteLu: [], reponse: '', doutes: [], brute: false }, recherches: [], modeleVision: VISION, parLeChat: true, prive: false, ...options.regard };
    },
  });
  const events: ChatEvent[] = [];
  const appris: string[] = [];
  const enregistrees: string[] = [];
  const store = new core.InMemoryConversationStore();
  const session = new ChatSession({
    registry,
    tools: new core.ToolManager(),
    store,
    auditLog: new core.InMemoryAuditLogStore(),
    getSettings: () => settings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async (_id: string, texte: string) => (appris.push(texte), 0) } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    saveAttachment: async ({ name, mime }) => (enregistrees.push(name), { name, mime, path: `C:/images/${name}`, kind: 'image' as const }),
    yeux,
  });
  const sender = { isDestroyed: () => false, send: (_canal: string, event: ChatEvent) => events.push(event) } as unknown as Electron.WebContents;
  let id: string | null = null;
  const dire = async (text: string, photos = 0, extra: object = {}) => {
    events.length = 0;
    await session.send(sender, {
      conversationId: id,
      text,
      ...(photos ? { attachments: Array.from({ length: photos }, (_, i) => ({ name: `carte${i}.jpg`, mime: 'image/jpeg', dataBase64: JPEG_B64 })) } : {}),
      ...extra,
    });
    id = (await store.list())[0]?.id ?? null;
    return id ? (await store.get(id))!.messages : [];
  };
  return { dire, session, events, yeux, prises, films, settings, regards, auModele, historique, appris, enregistrees, horloge };
}

describe('une vidéo jointe', () => {
  const video = { nom: 'v.mp4', duree: 8, tronquee: false, images: [0, 5].map((t) => ({ t, jpegBase64: JPEG_B64 })) };

  it('est regardée ; seule sa première image reste en mémoire', async () => {
    const m = monter({ yeux: true });
    const messages = await m.dire('résume', 0, { video });
    expect(m.films).toEqual([2]);
    expect(messages[0]).toMatchObject({ content: 'résume', yeux: { camera: 'Vidéo jointe' } });
    expect(messages[1]!.content).toBe('On soude une carte.');
    expect(JSON.stringify(messages)).not.toContain(JPEG_B64.slice(0, 40));
    expect(m.yeux.lire(messages[0]!.yeux!.photoId)).toBeTruthy();
    expect(readdirSync(userData)).toEqual([]);
  });

  it('phrase de webcam ou demande en deux temps : une vidéo jointe est regardée une fois, la webcam reste éteinte', async () => {
    const m = monter({ yeux: true, webcams: [{ nom: 'C922', piece: 'bureau' }] });
    await m.dire('regarde le bureau, qu’est-ce qui se passe ?', 0, { video });
    await m.dire('mets la vidéo en résumé et dis-moi à quel moment la lumière s’allume', 0, { video });
    expect(m.films).toEqual([2, 2]);
    expect(m.prises).toEqual([]);
  });

  it('yeux coupés, ou vidéo abîmée : rien n’est regardé, et c’est dit', async () => {
    const coupes = monter({});
    expect((await coupes.dire('résume', 0, { video })).at(-1)!.content).toContain('allume « Les yeux »');
    const m = monter({ yeux: true });
    expect((await m.dire('résume', 0, { video: { ...video, images: [] } })).at(-1)!.content).toContain('aucune image');
    expect([...coupes.films, ...m.films]).toEqual([]);
  });
});

describe('« regarde le bureau »', () => {
  const webcams = [{ nom: 'C922', piece: 'bureau' }];

  it('une photo de la webcam cochée, regardée comme une photo jointe, sans recherche ni disque', async () => {
    const m = monter({ yeux: true, webcams });
    const messages = await m.dire('regarde le bureau et dis-moi si la lampe est allumée');
    expect(m.prises).toEqual(['C922']);
    expect(m.regards).toEqual([{ question: 'regarde le bureau et dis-moi si la lampe est allumée', octets: JPEG, oral: false, parler: true, sansRecherche: true }]);
    expect(messages[0]).toMatchObject({ role: 'user', yeux: { camera: 'Webcam « bureau »' } });
    expect(messages[1]).toMatchObject({ role: 'assistant', content: 'Un ampli MAX98357A.' });
    expect(readdirSync(userData)).toEqual([]);
    expect(m.auModele).toEqual([]);
  });

  it('coupé, aucune webcam cochée ou une chambre : rien ne s’ouvre, le chemin d’avant', async () => {
    for (const options of [{}, { yeux: false, webcams }, { yeux: true }, { yeux: true, webcams: [{ nom: 'C922', piece: 'chambre' }] }]) {
      const m = monter(options);
      await m.dire(options.webcams?.[0]?.piece === 'chambre' ? 'regarde la chambre' : 'regarde le bureau');
      expect(m.prises).toEqual([]);
      expect(m.regards).toEqual([]);
      expect(m.auModele).toHaveLength(1);
    }
  });

  it('depuis le téléphone ou une enceinte : refusé et dit', async () => {
    for (const kind of ['telephone', 'enceinte'] as const) {
      const m = monter({ yeux: true, webcams });
      const messages = await m.dire('regarde le bureau', 0, { place: { kind, name: 'X', id: 'x' }, device: { kind, name: 'X', id: 'x' } });
      expect(m.prises).toEqual([]);
      expect(messages.at(-1)!.content).toBe(core.WEBCAM_SEULEMENT_ICI);
    }
  });

  it('une panne est dite ; une webcam décochée n’est plus jamais ouverte', async () => {
    const m = monter({ yeux: true, webcams, panne: 'Cette webcam n’est pas branchée.' });
    expect((await m.dire('regarde le bureau')).at(-1)!.content).toBe('Je n’ai pas pu prendre la photo. Cette webcam n’est pas branchée.');
    m.settings.yeux = { enabled: true, webcams: [] };
    expect(await m.yeux.prendre(webcams[0]!)).toEqual({ raison: expect.stringContaining('plus permise') });
    expect(m.prises).toHaveLength(1);
  });
});

describe('une photo jointe et une question', () => {
  it('va aux yeux, sans équipe ni outil, et reste en mémoire', async () => {
    const m = monter({ yeux: true });
    const messages = await m.dire("c'est quoi ce composant ?", 1);
    expect(m.regards).toEqual([{ question: "c'est quoi ce composant ?", octets: JPEG, oral: false, parler: true }]);
    expect(messages.map((x) => [x.role, x.content])).toEqual([
      ['user', "c'est quoi ce composant ?"],
      ['assistant', 'Un ampli MAX98357A.'],
    ]);
    expect(messages[0]).toMatchObject({ yeux: { camera: 'Photo jointe' } });
    expect(messages[0]!.pending).toBeUndefined();
    expect(m.yeux.lire(messages[0]!.yeux!.photoId)?.octets).toEqual(JPEG);
    // Rien sur le disque, rien en base64 dans l'historique, rien au modèle de la discussion.
    expect(m.enregistrees).toEqual([]);
    expect(readdirSync(userData)).toEqual([]);
    expect(JSON.stringify(messages)).not.toContain(JPEG_B64.slice(0, 40));
    expect(m.auModele).toEqual([]);
    expect(m.events.map((e) => e.type)).toEqual(['started', 'route', 'tool_start', 'tool_progress', 'tool_result', 'delta', 'done']);
    // La suite de la discussion est un tour ordinaire.
    await m.dire('merci');
    expect(m.auModele).toHaveLength(1);
  });

  it('« fais-en un sticker » reste à Imager ; yeux coupés ou jamais réglés : le chemin d’avant', async () => {
    for (const [yeux, phrase] of [[true, 'fais-en un sticker'], [false, "c'est quoi ?"], [undefined, "c'est quoi ?"]] as const) {
      const m = monter(yeux === undefined ? {} : { yeux });
      await m.dire(phrase, 1);
      expect(m.regards, phrase).toEqual([]);
      expect(m.enregistrees, phrase).toEqual(['carte0.jpg']);
    }
    expect(core.parseSettings({})).not.toHaveProperty('yeux');
  });

  it('plusieurs photos : la première est regardée, et c’est dit', async () => {
    const m = monter({ yeux: true });
    const messages = await m.dire("c'est quoi ?", 2);
    expect(m.regards).toHaveLength(1);
    expect(messages.at(-1)!.content).toContain('Je n’ai regardé que la première photo');
  });

  it('une panne est dite telle quelle, jamais une réponse inventée', async () => {
    const m = monter({ yeux: true, regard: new Error('Ollama est arrêté') });
    const messages = await m.dire("c'est quoi ?", 1);
    expect(messages.at(-1)!.content).toBe('Je n’ai pas pu regarder la photo : Ollama est arrêté.');
    expect(m.events).toContainEqual(expect.objectContaining({ type: 'tool_result', status: 'error' }));
  });

  it('une photo qui montre un secret : la réponse est marquée privée et n’entre pas dans la mémoire', async () => {
    const m = monter({ yeux: true, regard: { prive: true, texte: 'La clé est 8F3A22.' } });
    const messages = await m.dire("c'est quoi la clé ?", 1);
    expect(messages.at(-1)).toMatchObject({ private: true, content: 'La clé est 8F3A22.' });
    m.auModele.length = 0;
    await m.dire('merci');
    expect(m.appris.join('\n')).not.toContain('8F3A22');
  });

  it('discussion confiée à un service en ligne : rien de la photo ne lui est donné', async () => {
    const m = monter({ yeux: true, provider: 'openai' });
    await m.dire("c'est quoi ?", 1);
    expect(m.regards[0]!.parler).toBe(false);
    expect(m.auModele).toEqual([]);
    await m.dire('merci');
    expect(m.historique.at(-1)).toEqual(['merci']);
  });

  it('arrêtée en route : ni réponse ni échec, et la discussion n’est pas bloquée', async () => {
    let finir = (): void => undefined;
    const m = monter({ yeux: true, attendre: new Promise<void>((ok) => (finir = ok)) });
    const tour = m.dire("c'est quoi ?", 1);
    await vi.waitFor(() => expect(m.regards).toHaveLength(1));
    m.session.cancel();
    finir();
    const messages = await tour;
    expect(messages.map((x) => x.role)).toEqual(['user']);
    expect(m.events.map((e) => e.type)).not.toContain('error');
    expect((await m.dire('bonjour')).at(-1)!.content).toBe('Réponse du modèle.');
  });

  it('le même secret demandé depuis le téléphone : à lire sur le PC', async () => {
    const m = monter({ yeux: true, regard: { prive: true, texte: 'La clé est 8F3A22.' } });
    await m.dire("c'est quoi la clé ?", 1, { place: { kind: 'telephone' } });
    expect(m.events.filter((e) => e.type === 'delta')).toEqual([{ type: 'delta', text: core.PRIVATE_ANSWER_ELSEWHERE, whole: true }]);
  });

  it('une photo est oubliée au bout de 30 minutes', async () => {
    const m = monter({ yeux: true });
    const [question] = await m.dire("c'est quoi ?", 1);
    m.horloge.t += 31 * 60_000;
    expect(m.yeux.lire(question!.yeux!.photoId)).toBeNull();
  });
});

describe('le regard', () => {
  const PAGE = ['MAX98357A Class D Amplifier', 'The MAX98357A is a digital input Class D power amplifier.', 'It operates from a 2.5V to 5.5V supply.'].join('\n');
  const LU = { description: 'Une petite carte violette.', texte_lu: ['MAX98357A', 'VIN'], reponse: 'Un ampli audio.', doutes: ['photo un peu floue'] };
  const photo = { octets: JPEG, type: 'image/jpeg' as const, prisA: 0, camera: 'Photo jointe' };

  async function regarder(entree: { question: string; vision?: object; relectures?: string[][]; horsLigne?: boolean; ecrit?: string; repond?: (corps: { options: { num_ctx: number } }) => { status: number; error: string; avant?: string } | null; parler?: boolean; racines?: string[] }) {
    const appels: { chemin: string; corps: Record<string, unknown> }[] = [];
    const cherche: string[] = [];
    const server = createServer((req, res) => {
      let data = '';
      req.on('data', (c: Buffer) => (data += c.toString()));
      req.on('end', () => {
        const corps = JSON.parse(data || '{}') as Record<string, unknown>;
        appels.push({ chemin: req.url ?? '', corps });
        const refus = entree.repond?.(corps as never);
        if (refus) {
          res.statusCode = refus.status;
          const avant = refus.avant ? `${JSON.stringify({ message: { content: refus.avant } })}\n` : '';
          return res.end(`${avant}${JSON.stringify({ error: refus.error })}\n`);
        }
        const vu = (entree.vision ?? LU) as { texte_lu?: string[] };
        const relecture = JSON.stringify(corps).includes('Tu recopies le texte');
        // Au-delà des relectures données, la dernière se répète.
        const rang = Math.min(appels.filter((appel) => JSON.stringify(appel.corps).includes('Tu recopies le texte')).length, entree.relectures?.length ?? 1) - 1;
        res.end(JSON.stringify({ message: { content: JSON.stringify(relecture ? { texte_lu: entree.relectures?.[rang] ?? vu.texte_lu ?? [] } : vu) } }));
      });
    });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    const etapes: string[] = [];
    try {
      const regard = creerRegarder({
        getSettings: () => core.parseSettings({}),
        searchRegistry: core.createDefaultSearchRegistry(),
        varier: (_octets, essai, quart) => new Uint8Array([0xff, 0xd8, essai, quart ?? 0]),
        ollama: () => `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
        racines: () => entree.racines ?? [],
        recherche: {
          chercher: async (q) => {
            if (entree.horsLigne) throw new Error('hors ligne');
            cherche.push(q);
            return ['https://www.analog.com/max98357a', 'https://exemple.fr/autre'];
          },
          lire: async (u) => (u.includes('analog') ? PAGE : 'Une page sur autre chose.'),
        },
      });
      const r = await regard({
        photo,
        question: entree.question,
        oral: false,
        avancement: (m) => etapes.push(m),
        ...(entree.parler === false
          ? {}
          : {
              parler: async (systeme: string, demande: string) =>
                systeme.includes('"faits"')
                  ? JSON.stringify({ faits: [{ fait: "S'alimente de 2,5 à 5,5 V", extrait: 'It operates from a 2.5V to 5.5V supply.' }, { fait: 'Donne 10 W', extrait: 'It operates from a 2.5V' }] })
                  : entree.ecrit ?? `Réponse écrite (${demande.includes("d'après analog.com") ? 'avec la source' : 'sans source'}).`,
            }),
      });
      return { r, appels, cherche, etapes };
    } finally {
      await new Promise<void>((ok) => server.close(() => ok()));
    }
  }

  it('photo au modèle de vision seul, aucun modèle déchargé, seuls les faits retrouvés dans la page sont gardés', async () => {
    const { r, appels, cherche } = await regarder({ question: 'je peux le brancher en 5 V ?' });
    expect(appels.map((a) => [a.chemin, a.corps.model, a.corps.keep_alive])).toEqual([['/api/chat', VISION, '2m'], ['/api/chat', VISION, '2m'], ['/api/chat', VISION, 0]]);
    expect((appels[0]!.corps.messages as { images?: string[] }[])[1]!.images).toEqual([JPEG_B64]);
    expect(cherche.every((q) => q.startsWith('MAX98357A'))).toBe(true);
    expect(r.recherches[0]!.faits.map((f) => f.fait)).toEqual(["S'alimente de 2,5 à 5,5 V"]);
    expect(r.texte).toContain('Réponse écrite (avec la source).');
    expect(r.texte).toContain(core.RAPPEL_SECURITE);
    expect(r.texte).toContain('https://www.analog.com/max98357a');
  });

  it('référence inventée, que les relectures ne retrouvent pas : dite illisible, rien n’est cherché', async () => {
    const { r, cherche, appels } = await regarder({
      question: 'C’est quoi cette carte ?',
      vision: { description: 'Une carte électronique violette, un SHT35.', texte_lu: ['SHT35', 'VDD', 'GND'], reponse: 'C’est le SHT35, de 2,4 à 5,5 V.', doutes: [] },
      relectures: [['MAX9???7A', 'GND']],
    });
    expect(cherche).toEqual([]);
    expect(r.texte).toContain('pas à lire sa référence');
    expect(r.texte).not.toMatch(/SHT35|5,5|https?:/u);
    expect(JSON.stringify(r.vision)).not.toContain('SHT35');
    expect(appels.at(-1)).toMatchObject({ chemin: '/api/generate', corps: { keep_alive: 0 } });
  });

  const carte = { description: 'Une carte électronique violette.', texte_lu: ['SHT35', 'GND'], reponse: 'C’est le SHT35, de 2,4 à 5,5 V.', doutes: [] };

  it('chaque relecture porte sur une image différente ; un second désaccord suffit à douter', async () => {
    const { r, appels, cherche } = await regarder({ question: 'C’est quoi cette carte ?', vision: carte, relectures: [['SHT35', 'GND'], ['MAX98', 'GND']] });
    const images = appels.slice(0, 3).map((a) => (a.corps.messages as { images?: string[] }[])[1]!.images![0]);
    expect(new Set(images).size).toBe(3);
    expect(cherche).toEqual([]);
    expect(r.texte).toContain('pas à lire sa référence');
  });

  const couchee = { description: 'Une carte noire, une ESP32-S3-N16R8.', texte_lu: ['ESP32-S3-N16R8', 'CE SRRC'], reponse: 'C’est une ESP32-S3-N16R8.', doutes: [] };
  const sens = (appel: { corps: Record<string, unknown> }): number => Buffer.from((appel.corps.messages as { images: string[] }[])[1]!.images[0]!, 'base64')[3]!;

  it('photo couchée : la référence est retrouvée en tournant, deux fois dans le même sens', async () => {
    const { r, appels, cherche } = await regarder({ question: 'Tu peux lire la référence ?', vision: couchee, relectures: [['CE SRRC'], [], ['ESP32-S3-N16R8', 'CE SRRC'], ['ESP32-S3-N16R8']], ecrit: 'C’est une ESP32-S3-N16R8.' });
    expect(appels.slice(1, 5).map(sens)).toEqual([0, 1, 3, 3]);
    expect(r.texte).toContain('ESP32-S3-N16R8');
    expect(r.texte).not.toContain('pas à lire sa référence');
    expect(cherche[0]).toContain('ESP32-S3-N16R8');
  });

  describe('Ollama coupe un modèle qui tourne en rond (essai du 28 décembre 2026)', () => {
    const coupure = 'prediction aborted, token repeat limit reached';
    type Corps = { messages: { images?: string[] }[] };
    const vue = (corps: unknown): Buffer => Buffer.from((corps as Partial<Corps>).messages?.[1]?.images?.[0] ?? '', 'base64');
    /** La vue tournée d'un côté (quart 1) échoue, celle de l'autre côté se lit. */
    const relectures = [['CE SRRC'], ['CE SRRC'], ['ESP32-S3-N16R8', 'CE SRRC'], ['ESP32-S3-N16R8']];

    it('une relecture coupée : les autres sens sont essayés, la référence est donnée', async () => {
      for (const erreur of [{ status: 500, error: coupure }, { status: 200, error: coupure, avant: '{"texte_lu": ["CE SRRC", "ESP32-S3-N1' }]) {
        const { r, appels, cherche } = await regarder({ question: 'C’est quoi comme carte, tu peux lire la référence ?', vision: couchee, relectures, ecrit: 'C’est une ESP32-S3-N16R8.', repond: (corps) => (vue(corps)[3] === 1 ? erreur : null) });
        expect(r.texte).toContain('ESP32-S3-N16R8');
        expect(r.texte).not.toMatch(/HTTP|aborted|pas à lire sa référence/u);
        expect(appels.slice(1, 5).map(sens)).toEqual([0, 1, 3, 3]);
        expect(cherche[0]).toContain('ESP32-S3-N16R8');
      }
    });

    it('toutes les relectures coupées : ce qui a été vu est dit, sans référence non prouvée', async () => {
      const { r, cherche } = await regarder({ question: 'C’est quoi cette carte ?', vision: couchee, repond: (corps) => (vue(corps).equals(Buffer.from(JPEG_B64, 'base64')) ? null : { status: 500, error: coupure }) });
      expect(r.texte).toContain('je n’ai pas pu relire la photo pour vérifier');
      expect(r.texte).not.toMatch(/N16R8|HTTP|aborted|ne disent pas la même chose/u);
      expect(cherche).toEqual([]);
    });

    it('première lecture coupée : un seul autre essai, puis une phrase en français', async () => {
      const { r, appels } = await regarder({ question: 'c’est quoi ?', repond: (corps) => (vue(corps).equals(Buffer.from(JPEG_B64, 'base64')) ? { status: 500, error: coupure } : null) });
      expect(r.vision.texteLu).toContain('MAX98357A');
      expect(appels.filter((appel) => appel.chemin === '/api/chat')).toHaveLength(4);
      await expect(regarder({ question: 'c’est quoi ?', repond: () => ({ status: 500, error: coupure }) })).rejects.toThrow('je n’arrive pas à lire cette image, reprends-la de plus près et bien droite');
      await expect(regarder({ question: 'c’est quoi ?', repond: () => ({ status: 500, error: 'llama runner process has terminated' }) })).rejects.toThrow(/^Ollama n’a pas réussi à regarder l’image \(erreur 500\)$/u);
    });

    it('retrouvée une fois, puis relecture coupée : ce n’est pas dit comme un désaccord', async () => {
      const { r } = await regarder({ question: 'C’est quoi cette carte ?', vision: couchee, relectures: [['ESP32-S3-N16R8']], repond: (corps) => (vue(corps)[2] === 1 || (vue(corps)[3] === 1 || vue(corps)[3] === 3) ? { status: 500, error: coupure } : null) });
      expect(r.texte).toContain('je n’ai pas pu relire la photo pour vérifier');
    });

    it('la réponse était entière avant la coupure : elle compte, son secret aussi', async () => {
      const entiere = { status: 200, error: coupure, avant: JSON.stringify({ texte_lu: ['Mot de passe : Soleil2024!', 'CE SRRC'] }) };
      const { r, cherche } = await regarder({ question: 'Tu peux lire la référence ?', vision: couchee, relectures, repond: (corps) => (vue(corps)[3] === 1 ? entiere : null) });
      expect(r.prive).toBe(true);
      expect(cherche).toEqual([]);
      const premiere = await regarder({ question: 'c’est quoi ?', repond: (corps) => (vue(corps).equals(Buffer.from(JPEG_B64, 'base64')) ? { status: 200, error: coupure, avant: JSON.stringify(LU) } : null) });
      expect(premiere.r.vision.texteLu).toContain('MAX98357A');
    });

    it('un secret vu dans la première lecture ratée : rien n’est cherché', async () => {
      const { r, cherche } = await regarder({ question: 'c’est quoi ?', repond: (corps) => (vue(corps).equals(Buffer.from(JPEG_B64, 'base64')) ? { status: 200, error: coupure, avant: '{"description": "Étiquette, mot de passe : Soleil2024!' } : null) });
      expect(r.prive).toBe(true);
      expect(cherche).toEqual([]);
    });

    it('un secret vu juste avant la coupure : rien n’est cherché', async () => {
      for (const debut of ['', '"CE SRRC", ', '"0.96\\" OLED", ']) {
        const { r, cherche } = await regarder({ question: 'c’est bien un BME280 ?', vision: { ...couchee, texte_lu: ['CE SRRC'] }, relectures: [['CE SRRC']], repond: (corps) => (vue(corps)[3] === 1 ? { status: 200, error: coupure, avant: `{"texte_lu": [${debut}"Clé WPA : 8F3A22C19B` } : null) });
        expect(r.prive, debut).toBe(true);
        expect(cherche).toEqual([]);
      }
    });
  });

  it('citée dans la réponse sans être dans le texte lu : crue seulement si elle est relue', async () => {
    const citee = { ...couchee, texte_lu: ['CE SRRC'] };
    expect((await regarder({ question: 'C’est quoi cette carte ?', vision: citee, relectures: [['ESP32-S3-N16R8']], ecrit: 'C’est une ESP32-S3-N16R8.' })).r.texte).not.toContain('pas à lire sa référence');
    expect((await regarder({ question: 'C’est quoi cette carte ?', vision: citee, relectures: [['CE SRRC']] })).r.texte).toContain('pas à lire sa référence');
  });

  it('retrouvée une seule fois en tournant : le doute reste', async () => {
    const { cherche, r } = await regarder({ question: 'C’est quoi cette carte ?', vision: carte, relectures: [['GND'], ['SHT35'], ['GND']] });
    expect(cherche).toEqual([]);
    expect(r.texte).toContain('pas à lire sa référence');
  });

  it('« c’est bien un SHT35 ? » : jamais « oui » si ce n’est pas lu, et c’est dit en premier', async () => {
    const { r } = await regarder({ question: 'c’est bien un SHT35 ?', vision: { ...carte, texte_lu: ['GND'], description: 'Une carte.', reponse: 'Oui.' }, ecrit: 'Oui, c’est bien un SHT35, mais je ne peux pas le confirmer. La carte est violette.' });
    expect(r.texte.startsWith('Je n’ai pas lu « SHT35 » sur la photo')).toBe(true);
    expect(r.texte).not.toMatch(/oui/iu);
    expect(r.texte).toContain('La carte est violette.');
  });

  it('« c’est bien un BME 280 ? », avec une espace : jamais « oui » non plus', async () => {
    const { r } = await regarder({ question: 'C’est bien un BME 280 ?', vision: { ...carte, texte_lu: ['GND'], description: 'Une carte.', reponse: 'Oui.' }, ecrit: 'Oui, c’est bien ça. La carte est violette.' });
    expect(r.texte.startsWith('Je n’ai pas lu « BME280 » sur la photo')).toBe(true);
    expect(r.texte).not.toMatch(/oui/iu);
  });

  it('un secret vu dans une seule relecture, même écartée : rien n’est cherché', async () => {
    const droite = await regarder({ question: 'Tu peux lire la référence ?', vision: couchee, relectures: [['Clé WPA : 8F3A22C19B'], ['ESP32-S3-N16R8', 'CE SRRC']] });
    expect(droite.r.prive).toBe(true);
    expect(droite.cherche).toEqual([]);
    const tournee = await regarder({ question: 'c’est bien un BME280 ?', vision: { ...couchee, texte_lu: ['CE SRRC'] }, relectures: [['CE SRRC'], ['Mot de passe : Soleil2024!'], ['CE SRRC']] });
    expect(tournee.r.prive).toBe(true);
    expect(tournee.cherche).toEqual([]);
  });

  it('la photo porte une autre référence que celle demandée : jamais « oui »', async () => {
    const { r } = await regarder({ question: 'c’est bien un BME280 ?', vision: { ...carte, texte_lu: ['BMP280'], description: 'Un BMP280.', reponse: 'Oui.' }, ecrit: 'Oui, c’est bien un BME280.' });
    expect(r.texte).toContain('Je n’ai pas lu « BME280 » sur la photo : j’y lis « BMP280 ».');
    expect(r.texte).not.toMatch(/oui|c’est bien un BME280/iu);
  });

  it('un mot privé sur la photo ne coupe pas la vérification', async () => {
    const { r, cherche } = await regarder({ question: 'C’est quoi cette carte ?', vision: { ...carte, texte_lu: ['SHT35', 'Serial'] }, relectures: [['Serial']] });
    expect(cherche).toEqual([]);
    expect(r.texte).not.toContain('SHT35');
    expect(r.texte).toContain('rien cherché sur Internet');
  });

  it('« BME 280 » lu à chaque fois, ou un nom d’appareil : jamais déclaré illisible', async () => {
    const espace = await regarder({ question: 'C’est quoi cette carte ?', vision: { ...carte, description: 'Un module BME280.', texte_lu: ['BME 280'], reponse: 'Un BME280.' } });
    expect(espace.r.texte).not.toContain('pas à lire sa référence');
    expect(espace.cherche[0]).toContain('BME280');
    const box = await regarder({ question: 'c’est quoi ?', vision: { ...carte, description: 'Une Livebox-4A2C et son connecteur.', texte_lu: ['Livebox-4A2C'], reponse: 'Une box.' } });
    expect(box.r.texte).not.toContain('pas à lire sa référence');
    expect(box.cherche).toEqual([]);
  });

  it('référence écrite dans la question, pas lue : cherchée, mais dite non lue', async () => {
    const { r } = await regarder({ question: 'C’est bien un MAX98357A ?', vision: { ...carte, texte_lu: [], reponse: 'Oui.' } });
    expect(r.texte).toContain('Je n’ai pas lu « MAX98357A » sur la photo');
    expect(r.vision.texteLu).toEqual([]);
  });

  it('tension affirmée sans aucun fait : retirée, et le manque est dit', async () => {
    const { r } = await regarder({ question: 'je peux le brancher en 12 V ?', horsLigne: true, ecrit: 'Oui, il supporte 12 V.' });
    expect(r.texte).not.toContain('12 V');
    expect(r.texte).toContain(core.TENSION_INCONNUE);
  });

  it('une valeur vérifiée n’est jamais suivie de « aucune valeur sûre »', async () => {
    const { r } = await regarder({ question: 'je peux le brancher en 5 V ?', vision: { ...LU, reponse: 'Il prend 12 V.' }, ecrit: 'Oui, 5 V convient : il accepte de 2,5 à 5,5 V.' });
    expect(r.texte).toContain('Oui, 5 V convient');
    expect(r.texte).not.toContain(core.TENSION_INCONNUE);
  });

  it('recherche en échec : jamais « j’ai cherché »', async () => {
    const { r } = await regarder({ question: 'c’est quoi ?', horsLigne: true });
    expect(r.texte).toContain('Je n’ai pas réussi à chercher « MAX98357A »');
    expect(r.texte).not.toContain('J’ai cherché');
  });

  it('recherche prétendue, sans aucune source : retirée de la réponse', async () => {
    const { r } = await regarder({ question: 'c’est quoi ?', vision: { description: 'Une imprimante 3D.', texte_lu: ['Creality'], reponse: '', doutes: [] }, ecrit: 'C’est une Creality, confirmée par la recherche web. D’après <site> fiables, elle est noire.' });
    expect(r.texte).toContain('C’est une Creality. Elle est noire.');
    expect(r.texte).not.toMatch(/recherche|<site>/u);
  });

  it('étiquette de box : rien ne part sur Internet, et c’est dit', async () => {
    const { r, cherche } = await regarder({ question: 'c’est quoi ?', vision: { ...LU, texte_lu: ['Livebox-4A2C', 'Clé WiFi : 8F3A22C19B'] }, parler: false });
    expect(cherche).toEqual([]);
    expect(r.prive).toBe(true);
    expect(r.texte).toContain('rien cherché sur Internet');
  });

  it('un mot de passe sans étiquette ne part pas en recherche', async () => {
    const { cherche } = await regarder({ question: 'c’est quoi ?', vision: { ...LU, texte_lu: ['Soleil2024!', '8F3A22C19B', 'X7K9P2QM4T'] } });
    expect(cherche).toEqual([]);
  });

  it('sans le modèle qui parle : réponse assemblée, rien d’inventé', async () => {
    const { r } = await regarder({ question: 'c’est quoi ?', parler: false });
    expect(r.parLeChat).toBe(false);
    expect(r.texte).toContain('Un ampli audio.');
    expect(r.texte).toContain('photo un peu floue');
  });

  it('câblage de l’enceinte : comparé à la vraie référence, sans recherche', async () => {
    const { r, cherche } = await regarder({
      question: "mon câblage du micro de l'enceinte est bon ?",
      racines: [fileURLToPath(new URL('../../../../', import.meta.url))],
      vision: { description: 'Une ESP32-S3 et un micro INMP441.', fils: [{ couleur: 'vert', module: 'INMP441', broche: 'WS', carte: 'GPIO7', sur: true }], doutes: [] },
    });
    expect(cherche).toEqual([]);
    expect(r.cablage!.comparaison.liaisons.find((l) => l.liaison.broche === 'WS')!.etat).toBe('different');
    expect(r.texte).toContain(core.RAPPEL_CABLAGE);
  });

  it('photo trop grande : un seul nouvel essai avec un contexte double ; modèle absent : dit clairement', async () => {
    const trop = { status: 400, error: 'request (4248 tokens) exceeds the available context size (4096 tokens), try increasing it' };
    const { appels, r } = await regarder({ question: 'c’est quoi ?', repond: (corps) => (corps.options.num_ctx <= 4096 ? trop : null) });
    expect(appels.map((a) => (a.corps.options as { num_ctx: number }).num_ctx)).toEqual([4096, 8192, 8192, 8192]);
    expect(r.vision.texteLu).toContain('MAX98357A');
    expect(photoTropGrande(new Error('Ollama a répondu HTTP 500 : panne'))).toBe(false);
    await expect(regarder({ question: 'x', repond: () => ({ status: 404, error: 'model not found' }) })).rejects.toThrow('n’est pas installé');
  });
});
