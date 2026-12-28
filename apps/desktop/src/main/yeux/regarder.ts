/**
 * Les yeux : regarder une photo et répondre à une question. La partie pure est dans `@jarvis/core`
 * (`yeux/regarder.ts`).
 *
 * 1. Le modèle de vision, local, regarde la photo. Rien n'est déchargé d'ici : Ollama fait lui-même de
 *    la place s'il en manque ; le modèle de vision, lui, repart aussitôt (`keep_alive: 0`).
 * 2. Les références lues (« MAX98357A ») partent en recherche web, jamais la photo ; rien ne part si le
 *    texte lu porte un secret (`texteLuPrive`). Le modèle local propose un fait, Jarvis le retrouve dans la page.
 * 3. Le modèle qui parle écrit la réponse ; sans lui, elle est assemblée à partir de ce qui est sûr.
 */
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  assessHtml,
  chercherReference,
  comparerCablage,
  AUCUNE_REFERENCE,
  colle,
  consigneCablage,
  consigneRelecture,
  consigneReponseYeux,
  consigneVision,
  DEMANDE_RELECTURE,
  demandeCablage,
  demandeReponseYeux,
  demandeVision,
  extractReadableText,
  fetchPublicText,
  FICHIER_REFERENCE_ENCEINTE,
  donneUneMesure,
  finirReponseYeux,
  lireReponseCablage,
  lireReponseVision,
  MODELE_VISION_PROVISOIRE,
  QUESTION_PAR_DEFAUT,
  pieceABrancher,
  questionCablage,
  questionElectrique,
  RELECTURES,
  referenceDemandee,
  referenceEnceinte,
  referencesLues,
  referencesRelues,
  referencesSansPreuve,
  reponseCablage,
  reponseReferenceIllisible,
  reponseYeuxSansModele,
  sansBrocheInventee,
  sansMesureInventee,
  sansReferenceInventee,
  searchWithFallback,
  sujetElectronique,
  texteLuPrive,
  TENSION_INCONNUE,
  textesSurs,
  webProviderOrder,
  type ComparaisonCablage,
  type DepsRechercheReference,
  type LectureCablage,
  type LectureVision,
  type PhotoYeux,
  type RechercheReference,
  type SearchProviderRegistry,
  type Settings,
} from '@jarvis/core';
import { guardUrl } from '../tools/web.js';

/** Durées au plus : la vision (chargement compris), toute la recherche. */
export const VISION_DELAI_MS = 120_000;
export const RECHERCHE_DELAI_MS = 90_000;
/** Contexte du modèle de vision : une photo de 1 600 px au plus y tient. */
export const VISION_NUM_CTX = 4096;

/** Ollama a-t-il refusé parce que la photo et la consigne dépassent le contexte ? */
export function photoTropGrande(error: unknown): boolean {
  return /HTTP 400\b.*exceeds the available context size/i.test(error instanceof Error ? error.message : String(error));
}

/** Le modèle local qui parle, celui de la discussion. Vide : pas de réponse. */
export type Parler = (systeme: string, demande: string, reglages: { temperature: number; maxTokens: number }, signal?: AbortSignal) => Promise<string>;

export interface EntreeRegarder {
  photo: PhotoYeux;
  question: string;
  /** Réponse dite à voix haute : courte, sans liste ni sources. */
  oral: boolean;
  /** Photo d'une webcam : rien de ce qui se lit dans la pièce n'est cherché sur Internet. */
  sansRecherche?: boolean;
  /** Absent (discussion confiée à un service en ligne) : la réponse est assemblée sans modèle, rien ne sort du PC. */
  parler?: Parler;
  avancement?: (message: string) => void;
  signal?: AbortSignal;
}

export interface SortieRegarder {
  texte: string;
  vision: LectureVision;
  recherches: RechercheReference[];
  modeleVision: string;
  /** Présent quand la photo a été comparée à un câblage de référence. */
  cablage?: { lecture: LectureCablage; comparaison: ComparaisonCablage };
  /** Faux : réponse assemblée sans le modèle qui parle. */
  parLeChat: boolean;
  /** La photo montre un secret (clé Wi-Fi, numéro de carte) : la réponse n'entre pas dans la mémoire. */
  prive: boolean;
}

export type Regarder = (entree: EntreeRegarder) => Promise<SortieRegarder>;

/** Quarts de tour, dans le sens des aiguilles d'une montre. */
export type Quart = 0 | 1 | 3;
/** Droite d'abord, puis tournée d'un côté et de l'autre : une photo de téléphone est souvent couchée. */
const SENS: readonly Quart[] = [0, 1, 3];

export interface OptionsRegarder {
  getSettings: () => Settings;
  searchRegistry: SearchProviderRegistry;
  /** Adresse du serveur Ollama habituel. */
  ollama: () => string;
  fetchImpl?: typeof fetch;
  /** Recherche web branchée autrement (essais). */
  recherche?: Omit<DepsRechercheReference, 'modele'>;
  maintenant?: () => number;
  /** La même photo, un peu recadrée ou réduite, pour une relecture indépendante. */
  varier?: (octets: Uint8Array, essai: number, quart?: Quart) => Uint8Array;
  /** Dossiers où chercher la copie de Jarvis (câblage de l'enceinte). */
  racines?: () => string[];
}

/** Lit la référence de l'enceinte dans la première copie de Jarvis trouvée ; null si aucune. */
export async function lireReferenceEnceinte(racines: readonly string[]): Promise<{ texte: string; chemin: string } | null> {
  for (const racine of racines) {
    if (!racine) continue;
    const chemin = join(racine, FICHIER_REFERENCE_ENCEINTE);
    try {
      return { texte: await readFile(chemin, 'utf8'), chemin };
    } catch {
      // essayer la suivante
    }
  }
  return null;
}

function signalAvec(delaiMs: number, signal?: AbortSignal): AbortSignal {
  const delai = AbortSignal.timeout(delaiMs);
  return signal ? AbortSignal.any([signal, delai]) : delai;
}

export interface DemandeVision {
  octets: Uint8Array;
  consigne: string;
  demande: string;
  numPredict: number;
  numCtx: number;
  /** `keep_alive` d'Ollama : 0, le modèle repart aussitôt. */
  garder: 0 | '2m';
  delaiMs: number;
}

/** Une image et une question au modèle de vision local ; sa réponse brute. */
export async function demanderVision(fetchImpl: typeof fetch, ollama: string, vue: DemandeVision, signal?: AbortSignal): Promise<string> {
  const model = MODELE_VISION_PROVISOIRE;
  const res = await fetchImpl(`${ollama.replace(/\/+$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      format: 'json',
      keep_alive: vue.garder,
      messages: [
        { role: 'system', content: vue.consigne },
        { role: 'user', content: vue.demande, images: [Buffer.from(vue.octets).toString('base64')] },
      ],
      options: { temperature: 0, num_ctx: vue.numCtx, num_predict: vue.numPredict },
    }),
    signal: signalAvec(vue.delaiMs, signal),
  });
  const payload = (await res.json().catch(() => ({}))) as { error?: unknown; message?: { content?: string } };
  if (res.status === 404) throw new Error(`le modèle de vision « ${model} » n’est pas installé dans Ollama`);
  if (!res.ok) throw new Error(`Ollama a répondu HTTP ${res.status}${typeof payload.error === 'string' ? ` : ${payload.error.slice(0, 200)}` : ''}`);
  return payload.message?.content ?? '';
}

/** Le modèle de vision, gardé entre deux lectures, quitte la carte. */
export async function rendreVision(fetchImpl: typeof fetch, ollama: string): Promise<void> {
  await fetchImpl(`${ollama.replace(/\/+$/, '')}/api/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODELE_VISION_PROVISOIRE, keep_alive: 0 }),
    signal: AbortSignal.timeout(5_000),
  }).catch(() => undefined);
}

export function creerRegarder(options: OptionsRegarder): Regarder {
  const fetchImpl = options.fetchImpl ?? fetch;
  const maintenant = options.maintenant ?? Date.now;
  const modeleVision = MODELE_VISION_PROVISOIRE;

  const voirAvec = (octets: Uint8Array, consigne: string, demande: string, numPredict: number, numCtx: number, garder: 0 | '2m', signal?: AbortSignal): Promise<string> =>
    demanderVision(fetchImpl, options.ollama(), { octets, consigne, demande, numPredict, numCtx, garder, delaiMs: VISION_DELAI_MS }, signal);

  const rechercheParDefaut: Omit<DepsRechercheReference, 'modele'> = {
    chercher: async (query) => {
      const settings = options.getSettings();
      const config = { provider: settings.searchProvider, apiKey: settings.searchApiKey };
      const r = await searchWithFallback(options.searchRegistry, webProviderOrder(options.searchRegistry, config), config, { query, limit: 6 });
      return r.results.map((x) => x.url);
    },
    lire: async (url, signal) => {
      const fetched = await fetchPublicText(url, { timeoutMs: 12_000, maxRedirects: 5, readLimit: 2_000_000, ...(signal ? { signal } : {}), guard: guardUrl });
      if (!fetched.ok) return null;
      const page = extractReadableText(fetched.text, 60_000);
      const a = assessHtml(fetched.text, page.text);
      if (a.antiBot || a.invalidHtml || a.empty || !page.text) return null;
      return page.title ? `${page.title}\n${page.text}` : page.text;
    },
  };

  return async function regarder(entree) {
    const question = entree.question.trim() || QUESTION_PAR_DEFAUT;
    const avance = entree.avancement ?? (() => undefined);
    let garde = false;
    let contexte = VISION_NUM_CTX;
    /** Une très grande photo dépasse le contexte habituel : un seul nouvel essai, avec le double, plus lent. */
    const voir = async (consigne: string, demande: string, numPredict: number, garder: 0 | '2m' = 0, octets = entree.photo.octets): Promise<string> => {
      garde = garder !== 0;
      try {
        return await voirAvec(octets, consigne, demande, numPredict, contexte, garder, entree.signal);
      } catch (error) {
        if (entree.signal?.aborted || contexte !== VISION_NUM_CTX || !photoTropGrande(error)) throw error;
        avance('La photo est très grande : je la regarde plus lentement…');
        contexte = VISION_NUM_CTX * 2;
        return voirAvec(octets, consigne, demande, numPredict, contexte, garder, entree.signal);
      }
    };

    avance('Je regarde la photo…');
    let note = '';

    // « Mon câblage de l'enceinte est bon ? » : comparaison à la référence, sans le modèle qui parle.
    if (questionCablage(question) && referenceDemandee(question) === 'enceinte') {
      const racines = options.racines?.() ?? [options.getSettings().developer?.repoPath ?? '', process.cwd(), resolve(process.cwd(), '..', '..')];
      const source = await lireReferenceEnceinte(racines);
      if (source) {
        avance('Je suis les fils et je compare à la référence de l’enceinte…');
        const reference = referenceEnceinte(source.texte);
        const lecture = lireReponseCablage(await voir(consigneCablage(reference), demandeCablage(question), 900));
        const comparaison = comparerCablage(reference, lecture.fils);
        return {
          texte: reponseCablage({ comparaison, lecture, modeleVision, oral: entree.oral }),
          vision: { description: lecture.description, texteLu: [], reponse: '', doutes: lecture.doutes, brute: lecture.brute },
          recherches: [],
          modeleVision,
          cablage: { lecture, comparaison },
          parLeChat: false,
          prive: false,
        };
      }
      note = `Je n'ai pas trouvé la référence de l'enceinte (\`${FICHIER_REFERENCE_ENCEINTE}\`) : je regarde sans comparer.`;
    }

    let vision: LectureVision;
    let relectures: string[][] = [];
    /** Tout ce qui a été relu, dans tous les sens : un secret vu une seule fois suffit à ne rien chercher. */
    const toutRelu: string[] = [];
    let sures: string[] = [];
    let lues: string[] = [];
    try {
      vision = lireReponseVision(await voir(consigneVision(), demandeVision(question), 700, '2m'));
      lues = referencesLues(vision.texteLu.map(colle), 20);
      // Une référence, lue ou seulement citée, n'est crue que si toutes les relectures à l'aveugle d'un même sens la retrouvent.
      const citees = [...lues, ...referencesSansPreuve([vision.description, vision.reponse], lues)];
      const premiere = vision.texteLu;
      for (const quart of citees.length ? SENS : []) {
        avance(quart ? 'Je relis en tournant la photo…' : 'Je relis ce qui est écrit, pour être sûr…');
        const dansCeSens: string[][] = [];
        let retrouvees = citees;
        for (let i = 0; i < RELECTURES && retrouvees.length; i += 1) {
          const octets = options.varier?.(entree.photo.octets, i, quart) ?? entree.photo.octets;
          const relu = lireReponseVision(await voir(consigneRelecture(), DEMANDE_RELECTURE, 500, i + 1 < RELECTURES ? '2m' : 0, octets)).texteLu;
          dansCeSens.push(relu);
          toutRelu.push(...relu);
          retrouvees = referencesRelues(retrouvees, relu);
        }
        sures = retrouvees;
        // Du texte lu de travers n'est pas un texte de la photo : seul un sens qui redit la première lecture compte.
        if (quart === 0 || sures.length || textesSurs(premiere, dansCeSens).length > textesSurs(premiere, relectures).length) relectures = dansCeSens;
        // Retrouvée une fois puis perdue : c'est un désaccord, on s'arrête là. Sans tourner la photo, inutile d'insister.
        if (dansCeSens.length > 1 || !options.varier) break;
      }
    } finally {
      if (garde) await rendreVision(fetchImpl, options.ollama());
    }

    // Les références sûres de la photo ; celles de la question seulement s'il n'y en a aucune.
    const demandees = referencesLues([question]);
    // Un nom qui ressemble à un secret (« Livebox-4A2C ») est lu, mais ne part jamais en recherche.
    const cherchables = referencesLues(sures, undefined, true);
    const references = sures.length ? cherchables : demandees;
    const prive = texteLuPrive([...vision.texteLu, vision.description, vision.reponse, ...toutRelu]);
    const appuyees = [...sures, ...demandees];
    // « C'est bien un BME280 ? » alors que la photo porte BMP280 : la référence demandée n'est pas lue non plus.
    const nonLue = referencesSansPreuve(demandees, sures)[0];
    const douteuses = [...lues.filter((lue) => !sures.includes(lue)), ...referencesSansPreuve([vision.description, vision.reponse], [...appuyees, ...lues])];
    if (douteuses.length) {
      const surs = textesSurs(vision.texteLu, relectures).filter((texte) => !referencesSansPreuve([texte], sures).length);
      if (!sures.length && !demandees.length && pieceABrancher(question, [vision.description, vision.reponse])) {
        return {
          texte: finirReponseYeux({ texte: reponseReferenceIllisible(surs), question, recherches: [], modeleVision, oral: entree.oral, prive }),
          vision: { description: '', texteLu: surs, reponse: '', doutes: ['référence illisible'], brute: vision.brute },
          recherches: [],
          modeleVision,
          parLeChat: false,
          prive,
        };
      }
      vision = {
        ...vision,
        description: sansReferenceInventee(vision.description, appuyees),
        reponse: sansReferenceInventee(vision.reponse, appuyees),
        texteLu: vision.texteLu.filter((texte) => !referencesSansPreuve([texte], sures).length),
        doutes: [...vision.doutes.filter((doute) => !referencesSansPreuve([doute], appuyees).length), sures.length ? 'Une partie du texte n’est pas lisible de façon sûre.' : 'Je n’ai pas réussi à lire la référence de façon sûre.'],
      };
    }
    const recherches: RechercheReference[] = [];
    const parler = entree.parler;
    if (!prive && parler && !entree.sansRecherche) {
      const fin = maintenant() + RECHERCHE_DELAI_MS;
      const deps: DepsRechercheReference = {
        ...(options.recherche ?? rechercheParDefaut),
        modele: (systeme, demande, signal) => parler(systeme, demande, { temperature: 0, maxTokens: 600 }, signal),
        maintenant,
      };
      for (const reference of references) {
        if (entree.signal?.aborted) break;
        recherches.push(await chercherReference({ reference, question, fin }, deps, avance, entree.signal));
      }
    }

    avance('J’écris la réponse…');
    const ecrite = parler
      ? await parler(
          consigneReponseYeux(entree.oral, { electronique: sujetElectronique({ question, texteLu: vision.texteLu, references }), sourcee: recherches.some((r) => r.faits.length > 0) }),
          demandeReponseYeux({ question, vision, recherches }),
          { temperature: 0.3, maxTokens: entree.oral ? 200 : 600 },
          entree.signal,
        ).catch(() => '')
      : '';
    if (entree.signal?.aborted) throw new Error('Arrêté.');
    const faits = recherches.flatMap((r) => r.faits.map((f) => f.fait));
    const appuis = [...vision.texteLu, ...faits];
    // Ni référence, ni tension, ni broche que rien n'appuie, quoi qu'ait écrit le modèle.
    const tenir = (dit: string): string => sansBrocheInventee(sansMesureInventee(sansReferenceInventee(dit, [...appuyees, ...appuis]), appuis, question), vision.texteLu, faits);
    const tenue = tenir(ecrite);
    const assemblee = reponseYeuxSansModele({ vision: { ...vision, reponse: tenir(vision.reponse), description: tenir(vision.description), doutes: vision.doutes.map(tenir).filter(Boolean) }, recherches });
    const devinee = !sures.length && !demandees.length && pieceABrancher(question, [vision.description, vision.reponse]);
    const texte = tenue || assemblee;
    const retiree = questionElectrique(question) && !donneUneMesure(texte) && [ecrite, vision.reponse].some((dit) => sansMesureInventee(dit, appuis, question) !== dit.trim() && sansMesureInventee(dit, appuis, question) !== dit);
    return {
      texte: finirReponseYeux({
        texte: [note, texte, devinee ? AUCUNE_REFERENCE : '', retiree ? TENSION_INCONNUE : ''].filter(Boolean).join('\n\n'),
        question,
        recherches,
        modeleVision,
        oral: entree.oral,
        prive,
        ...(sures.length ? { lue: cherchables[0] ?? '' } : {}),
        ...(nonLue ? { dite: nonLue } : {}),
      }),
      vision,
      recherches,
      modeleVision,
      parLeChat: Boolean(tenue),
      prive,
    };
  };
}
