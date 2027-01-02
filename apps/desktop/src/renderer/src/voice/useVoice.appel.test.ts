import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * L'appel (carte 18b), avec le vrai `useVoice` : des sons fabriqués, un faux réveil, un faux Whisper, une fausse voix. React
 * est réduit à ce que le crochet utilise : états, références et effets avec leur nettoyage.
 */
type Case = { value?: unknown; deps?: readonly unknown[]; clean?: (() => void) | void };
let cases: Case[] = [];
let rang = 0;
let aRefaire = false;
let effets: (() => void)[] = [];
const change = (avant: readonly unknown[] | undefined, apres: readonly unknown[] | undefined): boolean => !avant || !apres || avant.some((x, i) => !Object.is(x, apres[i]));
const prendre = (): Case => (cases[rang++] ??= {});
vi.mock('react', () => ({
  useRef: (initial: unknown) => (prendreAvec(() => ({ current: initial })).value),
  useState: (initial: unknown) => {
    const une = prendreAvec(() => (typeof initial === 'function' ? (initial as () => unknown)() : initial));
    return [
      une.value,
      (suite: unknown) => {
        const neuf = typeof suite === 'function' ? (suite as (x: unknown) => unknown)(une.value) : suite;
        if (Object.is(neuf, une.value)) return;
        une.value = neuf;
        aRefaire = true;
      },
    ];
  },
  useCallback: (callback: unknown, deps: readonly unknown[]) => memo(() => callback, deps),
  useMemo: memo,
  useEffect: (effet: () => (() => void) | void, deps?: readonly unknown[]) => {
    const une = prendre();
    if ('deps' in une && !change(une.deps, deps)) return;
    une.deps = deps;
    effets.push(() => {
      une.clean?.();
      une.clean = effet();
    });
  },
}));
function prendreAvec(faire: () => unknown): Case {
  const une = prendre();
  if (!('value' in une)) une.value = faire();
  return une;
}
function memo(faire: () => unknown, deps: readonly unknown[]): unknown {
  const une = prendre();
  if (!('value' in une) || change(une.deps, deps)) Object.assign(une, { value: faire(), deps });
  return une.value;
}

let onFrame: (frame: Float32Array, rate: number) => void = () => undefined;
/** Combien tiennent le micro : jamais deux. */
let baux = 0;
let bauxMax = 0;
vi.mock('./audioCapture', () => ({
  computeRms: (frame: Float32Array) => Math.sqrt(frame.reduce((sum, value) => sum + value * value, 0) / frame.length),
  listMicrophones: async () => [],
  microphone: {
    subscribe: () => () => undefined,
    setPreferredDevice: async () => undefined,
    acquire: () => {
      baux += 1;
      bauxMax = Math.max(bauxMax, baux);
      return () => (baux -= 1);
    },
    markWakeScore: () => undefined,
    getStatus: () => ({ phase: 'open' }),
    onFrame: (listener: typeof onFrame) => {
      onFrame = listener;
      return () => undefined;
    },
  },
}));
let transcript = '';
vi.mock('./whisper/pipelineLoader', () => ({
  getWhisperPipeline: async () => undefined,
  subscribeWhisperProgress: () => () => undefined,
  describeWhisperProgress: () => '',
  describeWhisperLoadError: String,
  whisperRunsApart: () => true,
  transcribeWithWhisper: async () => transcript,
}));
const RATE = 16_000;
let wake: () => void = () => undefined;
const dit: string[] = [];
let finDeLaVoix: () => void = () => undefined;
let coupees = 0;
vi.mock('./registries', async () => {
  const { SpeechToTextRegistry } = await import('@jarvis/core');
  const { LocalWhisperSttProvider, localWhisperSttDescriptor } = await import('./localWhisperStt');
  return {
    createSttRegistry: () => new SpeechToTextRegistry().register(localWhisperSttDescriptor, () => new LocalWhisperSttProvider()),
    createTtsRegistry: () => ({
      describe: () => undefined,
      create: () => ({
        managesOwnPlayback: true,
        speak: (text: string, handlers: { onEnd?: () => void }) => {
          dit.push(text);
          finDeLaVoix = () => handlers.onEnd?.();
          return { stop: () => (coupees += 1) };
        },
      }),
    }),
    createWakeWordEngine: () => ({
      managesOwnCapture: false,
      start: (handlers: { onDetected: () => void }) => {
        wake = handlers.onDetected;
        return { stop: () => (wake = () => undefined), pushAudio: () => undefined, getLastAnalyzedWindow: () => null };
      },
    }),
  };
});
vi.mock('./voiceStartup', () => ({ startWakeWhenWindowVisible: async (_window: unknown, start: () => void) => start() }));

const { parseSettings } = await import('@jarvis/core');
const { useVoice } = await import('./useVoice');
const { usePhraseEnAppel } = await import('@/nuee/phraseEnAppel');
const { useAccordEnAppel } = await import('@/nuee/accordEnAppel');
/** Les cartes du côté développement. */
const refuses: string[] = [];
let code: (etat: { confirmation: object | null }) => void = () => undefined;

const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE));
const speech = (seconds: number, fort = 0.15) => silence(seconds).map((_, i) => (i % 3840 < 2880 ? fort * Math.sin(i / 5) : 0));
const settle = () => new Promise((resolve) => setImmediate(resolve));
const envoye: [string, { followUp?: boolean } | undefined][] = [];
let voix: ReturnType<typeof useVoice>;
let reglages: ReturnType<typeof parseSettings>;
/** Le vrai `usePhraseEnAppel` derrière la vraie voix, branchés comme dans `App.tsx` ; seule la discussion est imitée. */
let enAppel: ReturnType<typeof usePhraseEnAppel> | null = null;
const discussion = { busy: false, confirmation: null as object | null, items: [], cancel: () => void ((annules += 1), (discussion.busy = false), (discussion.confirmation = null)) };
let annules = 0;
function rendre(): void {
  do {
    aRefaire = false;
    rang = 0;
    voix = useVoice({ settings: reglages, voiceKeyConfigured: false, onTranscript: (text, meta) => void (enAppel?.prendre(text) || envoye.push([text, meta])), onStop: () => enAppel?.stop() });
    const accordCode = useAccordEnAppel(voix, discussion.confirmation as never);
    enAppel = usePhraseEnAppel({ accordCode, enAppel: voix.appel !== null, chat: { ...discussion } as never, envoyer: (dite) => envoye.push([dite, undefined]), arrete: () => voix.noteAssistantReply('') });
    const aFaire = effets;
    effets = [];
    for (const effet of aFaire) effet();
  } while (aRefaire);
}
async function entendre(...sons: Float32Array[]): Promise<void> {
  for (const son of sons)
    for (let i = 0; i < son.length; i += 1024) {
      onFrame(son.slice(i, i + 1024), RATE);
      await settle();
      if (aRefaire) rendre();
    }
}
async function geste(faire: () => void): Promise<void> {
  faire();
  rendre();
  await settle();
  rendre();
}
const dire = (texte: string): Promise<void> => {
  transcript = texte;
  return entendre(speech(2), silence(2));
};
function ouvrir(ecoute: boolean): void {
  cases = [];
  effets = [];
  envoye.length = 0;
  dit.length = 0;
  baux = 0;
  bauxMax = 0;
  coupees = 0;
  annules = 0;
  enAppel = null;
  refuses.length = 0;
  Object.assign(discussion, { busy: false, confirmation: null });
  reglages = parseSettings({ voice: { enabled: ecoute, ttsEnabled: true } });
  vi.stubGlobal('window', {
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    jarvis: { voice: { setListening: () => undefined, sendLevel: () => undefined, log: () => undefined }, window: {}, developer: { onEvent: (ecouter: typeof code) => ((code = ecouter), () => undefined), respondConfirmation: async (id: string, oui: boolean) => void refuses.push(`${id} ${oui}`) } },
  });
  rendre();
}

describe('un appel avec Jarvis (18b)', () => {
  beforeEach(() => ouvrir(true));

  it('il parle tout de suite sans « Jarvis », et sa phrase part sans vérification', async () => {
    await dire('quelle heure est-il');
    expect(envoye).toEqual([]);
    await geste(voix.appeler);
    expect(voix.appel).toMatchObject({ coupe: false });
    await dire('quelle heure est-il');
    expect(envoye).toEqual([['quelle heure est-il', undefined]]);
  });

  it('la conversation continue : réponse dite, puis il enchaîne ; un seul micro', async () => {
    await geste(voix.appeler);
    for (const phrase of ['fais-moi un support', 'plus large, dix centimètres', 'et combien de temps']) {
      await dire(phrase);
      await geste(() => voix.noteAssistantReply(`Réponse à ${phrase}.`));
      expect(voix.speakingText).toContain(phrase);
      await geste(finDeLaVoix);
      expect(voix.speakingText).toBeNull();
      await entendre(silence(20));
    }
    expect(envoye.map(([texte]) => texte)).toEqual(['fais-moi un support', 'plus large, dix centimètres', 'et combien de temps']);
    expect(dit).toHaveLength(3);
    expect(bauxMax).toBe(1);
  });

  it('jamais une écoute sans fin : une minute sans un mot, et « Jarvis » redevient nécessaire ; l’appel reste', async () => {
    await geste(voix.appeler);
    await entendre(silence(62));
    expect(voix.inVoiceConversation).toBe(false);
    expect(voix.appel).not.toBeNull();
    await dire('ce que dit la télé');
    expect(envoye).toEqual([]);
    await geste(wake);
    await dire('Jarvis, mets du jazz');
    expect(envoye).toEqual([['mets du jazz', undefined]]);
  });

  it('raccrocher coupe vraiment : plus rien ne part, la voix se tait, la réponse en route ne se dit pas', async () => {
    await geste(voix.appeler);
    await dire('raconte');
    await geste(() => voix.raccrocher({ reponseEnRoute: true }));
    expect(voix.appel).toBeNull();
    // Une mission proposée parle deux fois pour un même tour.
    await geste(() => voix.noteAssistantReply('Une longue histoire.'));
    await geste(() => voix.noteAssistantReply('Et sa fin.'));
    expect(dit).toEqual([]);
    await geste(voix.tourFini);
    await dire('et après');
    expect(envoye).toHaveLength(1);
    // Une réponse suivante, à une question tapée, se dit comme avant.
    await geste(() => voix.noteAssistantReply('Autre réponse.'));
    expect(dit).toEqual(['Autre réponse.']);
  });

  it('écoute permanente coupée : le micro s’ouvre pour l’appel, se ferme au micro coupé et en raccrochant', async () => {
    ouvrir(false);
    expect(baux).toBe(0);
    await geste(voix.appeler);
    expect(baux).toBe(1);
    await dire('bonjour');
    expect(envoye).toHaveLength(1);
    await geste(() => voix.noteAssistantReply('Bonjour.'));
    await geste(finDeLaVoix);
    await geste(() => voix.couperMicro(true));
    expect(baux).toBe(0);
    await dire('rien ne doit partir');
    expect(envoye).toHaveLength(1);
    await geste(() => voix.couperMicro(false));
    expect(baux).toBe(1);
    await dire('me revoilà');
    expect(envoye).toHaveLength(2);
    await geste(() => voix.raccrocher());
    expect(baux).toBe(0);
    expect(voix.state).toBe('idle');
    expect(bauxMax).toBe(1);
  });

  it('raccrocher pendant qu’il parle : la réponse à la question suivante se dit', async () => {
    await geste(voix.appeler);
    await dire('raconte');
    await geste(() => voix.noteAssistantReply('Il était une fois…'));
    await geste(() => voix.raccrocher());
    await geste(() => voix.noteAssistantReply('Il est midi.'));
    expect(dit.at(-1)).toBe('Il est midi.');
    await geste(finDeLaVoix);
    expect(voix.speakingText).toBeNull();
    expect(voix.state).toBe('sleeping');
  });

  it('un rappel sonne au milieu, ou Jarvis lisait à l’ouverture : l’appel réécoute ensuite', async () => {
    await geste(() => voix.speak('Une réponse à une question tapée.'));
    await geste(voix.appeler);
    expect(voix.speakingText).toBeNull();
    await geste(finDeLaVoix);
    await dire('première');
    await geste(() => voix.noteAssistantReply('Oui.'));
    await geste(finDeLaVoix);
    await geste(() => voix.speak('Rappel : sortir le bac.'));
    await geste(finDeLaVoix);
    expect(voix.speakingText).toBeNull();
    await dire('deuxième');
    expect(envoye.map(([texte]) => texte)).toEqual(['première', 'deuxième']);
  });

  it('sur des haut-parleurs, il ne se coupe pas lui-même ; une voix par-dessus la sienne le coupe', async () => {
    await geste(voix.appeler);
    await dire('raconte');
    await geste(() => voix.noteAssistantReply('Il était une fois un marchand de nuages très occupé.'));
    const avant = coupees;
    await entendre(speech(8, 0.05), silence(0.3), speech(6, 0.05));
    expect(coupees).toBe(avant);
    expect(envoye).toHaveLength(1);
    transcript = 'attends, plus court';
    await entendre(speech(2, 0.2), silence(2));
    expect(coupees).toBeGreaterThan(avant);
    expect(envoye.at(-1)?.[0]).toBe('attends, plus court');
  });

  // Renvoi du 1er janvier : un « Stop. » d'un tiers de seconde était manqué une fois sur deux, selon où tombaient les trames.
  /** « Stop » : le souffle du s, la fermeture du t, un dixième de seconde de voyelle, le p. Les durées d'une voix de synthèse. */
  const stopCourt = (decalage: number): Float32Array[] => [silence(1.5 + decalage), son(0.08, 0.02), silence(0.07), son(0.1, 0.08), silence(0.05), son(0.02, 0.05), silence(2.5)];
  const son = (seconds: number, fort: number) => silence(seconds).map((_, i) => fort * Math.sin(i * 1.3));
  const colle = (sons: readonly Float32Array[]): Float32Array => {
    const tout = new Float32Array(sons.reduce((n, un) => n + un.length, 0));
    sons.reduce((place, un) => (tout.set(un, place), place + un.length), 0);
    return tout;
  };
  it.each([0, 8, 16, 24, 32, 40, 48, 56])('un seul « Stop » court suffit, où qu’il tombe (décalé de %i ms)', async (ms) => {
    await geste(voix.appeler);
    await dire('raconte');
    await geste(() => voix.noteAssistantReply('Il était une fois un marchand de nuages très occupé.'));
    const avant = coupees;
    transcript = 'Stop.';
    await entendre(colle(stopCourt(ms / 1000)));
    expect(coupees).toBeGreaterThan(avant);
    expect(voix.speakingText).toBeNull();
    expect(envoye).toHaveLength(1);
  });

  // Renvoi du 2 janvier : « 12 × 14 = 168. » commence doucement, il se coupait puis se répondait.
  it('après un calcul sur haut-parleurs, il ne se coupe pas ; et s’il se coupe, ses propres mots ne partent pas', async () => {
    const enMontant = (haut: number, bas: number) => speech(2.2, haut).map((x, i) => x * Math.min(1, Math.max(bas, bas + ((1 - bas) * (i / RATE - 0.45)) / 0.4)));
    await geste(voix.appeler);
    await dire('douze fois quatorze');
    await geste(() => voix.noteAssistantReply('12 × 14 = 168.'));
    const avant = coupees;
    await entendre(enMontant(0.05, 0.4));
    expect(coupees).toBe(avant);
    await geste(finDeLaVoix);

    ouvrir(true);
    await geste(voix.appeler);
    await dire('douze fois quatorze');
    await geste(() => voix.noteAssistantReply('12 × 14 = 168.'));
    transcript = '12 fois';
    await entendre(enMontant(0.15, 0.05).slice(0, RATE * 1.1), silence(2));
    expect(voix.speakingText).toBeNull();
    expect(envoye).toHaveLength(1);
    await dire('et douze fois quinze');
    expect(envoye).toHaveLength(2);
  });

  it('elle le corrige par-dessus sa voix avec ses mots à lui : ça part', async () => {
    await geste(voix.appeler);
    await dire('rappelle-moi demain à neuf heures');
    await geste(() => voix.noteAssistantReply('C’est noté, je te rappelle demain à 9 h.'));
    await entendre(speech(1.5, 0.03));
    transcript = 'demain à 10 heures';
    await entendre(speech(1.2, 0.15), silence(2));
    expect(envoye.at(-1)?.[0]).toBe('demain à 10 heures');
    await geste(() => voix.noteAssistantReply('C’est parti pour un minuteur de 10 min.'));
    await entendre(speech(1.5, 0.03));
    transcript = 'annule le minuteur de 10 minutes';
    await entendre(speech(1.5, 0.15), silence(2));
    expect(envoye.at(-1)?.[0]).toBe('annule le minuteur de 10 minutes');
  });

  it('des touches de clavier pendant qu’il parle ne le coupent pas', async () => {
    await geste(voix.appeler);
    await dire('raconte');
    await geste(() => voix.noteAssistantReply('Il était une fois un marchand de nuages très occupé.'));
    const avant = coupees;
    await entendre(silence(1.5), colle(Array.from({ length: 30 }, () => [son(0.02, 0.3), silence(0.1)]).flat()), silence(1));
    expect(coupees).toBe(avant);
  });

  it('un bruit fort l’a coupé et rien n’a été dit : le micro ne reste pas ouvert sans fin', async () => {
    await geste(voix.appeler);
    await dire('raconte');
    await geste(() => voix.noteAssistantReply('Il était une fois un marchand de nuages.'));
    await entendre(speech(2, 0.03));
    transcript = 'il était une fois un marchand';
    await entendre(speech(1.5, 0.3), silence(2));
    expect(envoye).toHaveLength(1);
    await entendre(silence(62));
    expect(voix.inVoiceConversation).toBe(false);
  });

  it('« stop » le fait taire sans finir l’appel ; « merci c’est bon » rend l’écoute au mot de réveil', async () => {
    await geste(voix.appeler);
    await dire('raconte');
    await geste(() => voix.noteAssistantReply('Il était une fois…'));
    // Plus fort que lui, après une seconde où le micro apprend ce qu'il reçoit de lui.
    await entendre(silence(1.2));
    await dire('stop');
    expect(coupees).toBeGreaterThan(0);
    await dire('plutôt la météo');
    expect(envoye.map(([texte]) => texte)).toEqual(['raconte', 'plutôt la météo']);
    await geste(() => voix.noteAssistantReply('Soleil.'));
    await geste(finDeLaVoix);
    await dire('merci c’est bon');
    expect(voix.inVoiceConversation).toBe(false);
    expect(voix.appel).not.toBeNull();
  });

  it.each(['stop', 'Stop !', 'Jarvis stop', 'stop Jarvis', 'arrête Jarvis', 'annule, Jarvis', 'tais-toi', 'Tais-toi.', 'annule', 'arrête', 'laisse tomber', 'stop arrête', 'non, stop', 'arrête tout'])('« %s » pendant qu’il travaille arrête le tour, carte affichée ou non, et le micro réécoute', async (mot) => {
    for (const carte of [null, { requestId: 'c1', toolName: 'delete_file' }]) {
      ouvrir(true);
      await geste(voix.appeler);
      await dire('cherche-moi tout sur les bandeaux');
      Object.assign(discussion, { busy: true, confirmation: carte });
      rendre();
      // Il a dit qu'il attend son accord ; « stop » par-dessus cette phrase a son essai plus bas.
      expect(dit).toHaveLength(carte ? 1 : 0);
      if (carte) await geste(finDeLaVoix);
      await dire(mot);
      expect(annules).toBe(1);
      expect(envoye).toHaveLength(1);
      await dire('plutôt la météo');
      expect(envoye.map(([texte]) => texte)).toEqual(['cherche-moi tout sur les bandeaux', 'plutôt la météo']);
    }
  });

  // Renvoi du 1er janvier, 19 h 57 : « Stop. » pendant qu'il travaille en silence était pris ou perdu selon le découpage, jamais à mi-volume.
  /** Une voyelle : la hauteur d'une voix (120 Hz), et son timbre par-dessus. */
  const voyelle = (seconds: number, fort: number) => silence(seconds).map((_, i) => { const t = (2 * Math.PI * 120 * i) / RATE; return fort * (Math.sin(t) + 0.7 * Math.sin(4 * t) + 0.5 * Math.sin(5 * t)) / 1.5; });
  /** Un bruit sans hauteur, toujours le même : toux, souffle, clic. */
  const bruit = (seconds: number, fort: number) => { let x = 7; return silence(seconds).map(() => { x = (x * 48_271) % 2_147_483_647; return fort * ((x / 2_147_483_647) * 2 - 1); }); };
  const stopReel = (decalage: number, fort: number) => colle([silence(0.5 + decalage), bruit(0.07, fort / 6), silence(0.06), voyelle(0.11, fort), silence(0.05), bruit(0.015, fort / 3), silence(2.5)]);
  it.each([0, 8, 16, 24, 32, 40, 48, 56])('« Stop » court pendant qu’il travaille sans parler, à voix pleine ou basse (décalé de %i ms)', async (ms) => {
    for (const fort of [0.3, 0.1, 0.05]) {
      ouvrir(true);
      await geste(voix.appeler);
      await dire('cherche-moi tout sur les bandeaux');
      discussion.busy = true;
      rendre();
      await entendre(silence(45));
      transcript = 'Stop.';
      await entendre(stopReel(ms / 1000, fort));
      expect(annules, `force ${fort}`).toBe(1);
    }
  });

  it('pendant qu’il travaille, ni une toux, ni des touches, ni une porte n’ouvrent une phrase ; l’appel redort après une minute', async () => {
    await geste(voix.appeler);
    await dire('cherche-moi tout sur les bandeaux');
    await geste(() => voix.noteAssistantReply(''));
    transcript = 'Sous-titres réalisés par la communauté';
    const porte = silence(0.3).map((_, i) => 0.5 * Math.exp((-i / RATE) * 18) * Math.sin((2 * Math.PI * 60 * i) / RATE));
    await entendre(colle([silence(1), bruit(0.25, 0.4), silence(0.2), bruit(0.2, 0.3), silence(1), ...Array.from({ length: 30 }, () => [bruit(0.02, 0.3), silence(0.12)]).flat(), porte, silence(3)]));
    expect(envoye).toHaveLength(1);
    await entendre(silence(62));
    expect(voix.inVoiceConversation).toBe(false);
  });

  it('« stop » sans travail en cours, ou hors d’un appel, n’annule rien ; « merci c’est bon » laisse finir', async () => {
    await geste(voix.appeler);
    await dire('stop');
    expect(annules).toBe(0);
    discussion.busy = true;
    rendre();
    await dire('merci c’est bon');
    expect(annules).toBe(0);
    ouvrir(true);
    await geste(wake);
    await dire('Jarvis, cherche les bandeaux');
    discussion.busy = true;
    rendre();
    await dire('stop');
    expect(annules).toBe(0);
  });

  // Décision de Dylan, 2 janvier : une carte qui attend son accord se dit à voix haute, pendant un appel.
  const SUPPRIMER = 'J’ai besoin de ton accord pour supprimer un fichier, regarde l’écran.';
  const carte = (toolName = 'delete_file', requestId = 'c1') => geste(() => void Object.assign(discussion, { busy: true, confirmation: { requestId, toolName, details: 'Supprimer C:\\prive\\secret.txt ?', command: 'C:\\prive\\secret.txt' } }));

  it('une carte s’ouvre : il le dit une seule fois, sans chemin ni commande, puis réécoute longtemps et « stop » la refuse', async () => {
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await carte();
    expect(dit).toEqual([SUPPRIMER]);
    await geste(finDeLaVoix);
    // Le tour attend toujours : pas de retour en veille au bout d'une minute, et rien n'est redit.
    await entendre(silence(90));
    expect(dit).toHaveLength(1);
    await dire('oui vas-y');
    expect(discussion.confirmation).not.toBeNull();
    expect(dit).toHaveLength(1);
    await dire('stop');
    expect(annules).toBe(1);
    await carte('google_gmail_send', 'c2');
    expect(dit.at(-1)).toBe('J’ai besoin de ton accord pour envoyer un mail, regarde l’écran.');
  });

  it('jamais par-dessus lui : sa phrase finit d’abord', async () => {
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    transcript = 'et après mets du jazz';
    await entendre(speech(1));
    expect(voix.entend).toBe(true);
    await carte();
    await entendre(speech(1));
    expect(dit).toEqual([]);
    await entendre(silence(2));
    expect(dit).toEqual([SUPPRIMER]);
  });

  it('jamais par-dessus sa propre phrase, ni l’inverse : la réponse arrivée pendant l’annonce la suit', async () => {
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await geste(() => voix.sayWhileWorking('Je cherche.'));
    await carte();
    expect(dit).toEqual(['Je cherche.']);
    await geste(finDeLaVoix);
    expect(dit).toEqual(['Je cherche.', SUPPRIMER]);
    const avant = coupees;
    await geste(() => void Object.assign(discussion, { busy: false, confirmation: null }));
    await geste(() => voix.noteAssistantReply('C’est à la corbeille.'));
    expect(coupees).toBe(avant);
    expect(dit).toHaveLength(2);
    await geste(finDeLaVoix);
    expect(dit.at(-1)).toBe('C’est à la corbeille.');
    await geste(finDeLaVoix);
    await dire('merci, et la météo');
    expect(envoye).toHaveLength(2);
    await entendre(silence(1));
  });

  it('« stop » pendant l’annonce la coupe et refuse la carte ; un bruit qui la coupe ne rend pas l’appel sourd', async () => {
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await carte();
    await entendre(silence(1.2));
    await dire('stop');
    expect(voix.speakingText).toBeNull();
    expect(annules).toBe(1);

    ouvrir(true);
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await carte();
    await entendre(silence(1.2));
    await dire('...');
    expect(voix.speakingText).toBeNull();
    await entendre(silence(90));
    expect(dit).toHaveLength(1);
    await dire('stop');
    expect(annules).toBe(1);
  });

  it('répondue avant d’avoir été dite, ou appel raccroché : rien ne se dit ; hors d’un appel non plus', async () => {
    await geste(wake);
    await dire('Jarvis, supprime ce fichier');
    await carte();
    expect(dit).toEqual([]);

    ouvrir(true);
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await geste(() => voix.sayWhileWorking('Je cherche.'));
    await carte();
    await geste(() => void (discussion.confirmation = null));
    await geste(finDeLaVoix);
    expect(dit).toEqual(['Je cherche.']);
    await geste(() => voix.sayWhileWorking('Je cherche encore.'));
    await carte('run_command', 'c3');
    await geste(() => voix.raccrocher({ reponseEnRoute: true }));
    expect(dit).toEqual(['Je cherche.', 'Je cherche encore.']);
  });

  it('une carte du côté développement se dit aussi, même si l’appel dormait ; il réécoute, mais une minute au plus', async () => {
    await geste(voix.appeler);
    await entendre(silence(62));
    expect(voix.inVoiceConversation).toBe(false);
    for (let i = 0; i < 3; i++) await geste(() => code({ confirmation: { requestId: 'd1', toolName: 'dev_delete_file', command: 'src/prive.ts' } }));
    expect(dit).toEqual(['J’ai besoin de ton accord pour supprimer un fichier du projet, regarde l’écran.']);
    await geste(finDeLaVoix);
    expect(voix.inVoiceConversation).toBe(true);
    await entendre(silence(62));
    expect(voix.inVoiceConversation).toBe(false);
    expect(dit).toHaveLength(1);
  });

  it('micro coupé : il le dit quand même, et le micro reste fermé ; voix éteinte dans les réglages : il se tait', async () => {
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await geste(() => voix.couperMicro(true));
    await carte();
    expect(dit).toEqual([SUPPRIMER]);
    await geste(finDeLaVoix);
    expect(baux).toBe(0);
    expect(voix.state).toBe('idle');

    ouvrir(true);
    reglages = parseSettings({ voice: { enabled: true, ttsEnabled: false } });
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await carte();
    expect(dit).toEqual([]);
  });

  it('carte du côté développement, annoncée, discussion au repos : « stop » la refuse, « oui vas-y » ne part pas', async () => {
    const attend = { confirmation: { requestId: 'd2', toolName: 'dev_sans_cage' } };
    for (const mot of ['stop', 'annule', 'oui vas-y']) {
      ouvrir(true);
      await geste(voix.appeler);
      await geste(() => code(attend));
      await geste(finDeLaVoix);
      await dire(mot);
      expect(refuses, mot).toEqual(mot === 'oui vas-y' ? [] : ['d2 false']);
      expect(envoye).toEqual([]);
      if (mot === 'oui vas-y') expect(enAppel?.note).toContain('Une carte attend');
      await entendre(silence(62));
      expect(voix.inVoiceConversation).toBe(false);
    }
    // Il a dit autre chose depuis : « stop » ne répond plus à la carte.
    ouvrir(true);
    await geste(voix.appeler);
    await geste(() => code(attend));
    await geste(finDeLaVoix);
    await dire('quelle heure est-il');
    expect(envoye).toHaveLength(1);
    await geste(() => voix.noteAssistantReply('Il est midi.'));
    await geste(finDeLaVoix);
    await dire('stop');
    expect(refuses).toEqual([]);
  });

  it('un bruit n’avale pas la réponse : arrivée derrière l’annonce, ou pendant qu’il l’écoute, elle se dit ensuite', async () => {
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await carte();
    await entendre(silence(1.2));
    await geste(() => void Object.assign(discussion, { busy: false, confirmation: null }));
    await geste(() => voix.noteAssistantReply('C’est à la corbeille.'));
    await dire('...');
    expect(dit).toEqual([SUPPRIMER, 'C’est à la corbeille.']);

    ouvrir(true);
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    transcript = '...';
    await entendre(speech(1));
    await geste(() => voix.noteAssistantReply('C’est fait.'));
    expect(dit).toEqual([]);
    await entendre(silence(2));
    expect(dit).toEqual(['C’est fait.']);
    await geste(finDeLaVoix);
    await entendre(silence(62));
    expect(voix.inVoiceConversation).toBe(false);
  });

  it('un rappel qui sonne pendant l’annonce la suit ; aucune des deux n’est perdue', async () => {
    await geste(voix.appeler);
    await dire('supprime ce fichier');
    await carte();
    await geste(() => voix.speak('Rappel : sortir le bac.'));
    expect(dit).toEqual([SUPPRIMER]);
    await geste(finDeLaVoix);
    expect(dit).toEqual([SUPPRIMER, 'Rappel : sortir le bac.']);
  });
});
