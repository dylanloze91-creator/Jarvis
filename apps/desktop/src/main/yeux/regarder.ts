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
  consigneCablage,
  consigneReponseYeux,
  consigneVision,
  demandeCablage,
  demandeReponseYeux,
  demandeVision,
  extractReadableText,
  fetchPublicText,
  FICHIER_REFERENCE_ENCEINTE,
  finirReponseYeux,
  lireReponseCablage,
  lireReponseVision,
  MODELE_VISION_PROVISOIRE,
  QUESTION_PAR_DEFAUT,
  questionCablage,
  referenceDemandee,
  referenceEnceinte,
  referencesLues,
  reponseCablage,
  reponseYeuxSansModele,
  searchWithFallback,
  sujetElectronique,
  texteLuPrive,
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

export interface OptionsRegarder {
  getSettings: () => Settings;
  searchRegistry: SearchProviderRegistry;
  /** Adresse du serveur Ollama habituel. */
  ollama: () => string;
  fetchImpl?: typeof fetch;
  /** Recherche web branchée autrement (essais). */
  recherche?: Omit<DepsRechercheReference, 'modele'>;
  maintenant?: () => number;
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

export function creerRegarder(options: OptionsRegarder): Regarder {
  const fetchImpl = options.fetchImpl ?? fetch;
  const maintenant = options.maintenant ?? Date.now;
  const modeleVision = MODELE_VISION_PROVISOIRE;

  async function voirAvec(photo: PhotoYeux, consigne: string, demande: string, numPredict: number, numCtx: number, signal?: AbortSignal): Promise<string> {
    const res = await fetchImpl(`${options.ollama().replace(/\/+$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: modeleVision,
        stream: false,
        format: 'json',
        keep_alive: 0,
        messages: [
          { role: 'system', content: consigne },
          { role: 'user', content: demande, images: [Buffer.from(photo.octets).toString('base64')] },
        ],
        options: { temperature: 0, num_ctx: numCtx, num_predict: numPredict },
      }),
      signal: signalAvec(VISION_DELAI_MS, signal),
    });
    const payload = (await res.json().catch(() => ({}))) as { error?: unknown; message?: { content?: string } };
    if (res.status === 404) throw new Error(`le modèle de vision « ${modeleVision} » n’est pas installé dans Ollama`);
    if (!res.ok) throw new Error(`Ollama a répondu HTTP ${res.status}${typeof payload.error === 'string' ? ` : ${payload.error.slice(0, 200)}` : ''}`);
    return payload.message?.content ?? '';
  }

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
    /** Une très grande photo dépasse le contexte habituel : un seul nouvel essai, avec le double, plus lent. */
    const voir = async (consigne: string, demande: string, numPredict: number): Promise<string> => {
      try {
        return await voirAvec(entree.photo, consigne, demande, numPredict, VISION_NUM_CTX, entree.signal);
      } catch (error) {
        if (entree.signal?.aborted || !photoTropGrande(error)) throw error;
        avance('La photo est très grande : je la regarde plus lentement…');
        return voirAvec(entree.photo, consigne, demande, numPredict, VISION_NUM_CTX * 2, entree.signal);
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

    const vision = lireReponseVision(await voir(consigneVision(), demandeVision(question), 700));

    // Les références lues sur la photo ; celles de la question seulement si la photo n'en montre aucune.
    const lues = referencesLues(vision.texteLu, undefined, true);
    const references = lues.length ? lues : referencesLues([question]);
    const recherches: RechercheReference[] = [];
    const parler = entree.parler;
    const prive = texteLuPrive([...vision.texteLu, vision.description, vision.reponse]);
    if (prive) {
      vision.doutes.push('Je n’ai rien cherché sur Internet : la photo semble montrer une information privée.');
    } else if (parler && !entree.sansRecherche) {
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
          consigneReponseYeux(entree.oral, { electronique: sujetElectronique({ question, texteLu: vision.texteLu, references }) }),
          demandeReponseYeux({ question, vision, recherches }),
          { temperature: 0.3, maxTokens: entree.oral ? 200 : 600 },
          entree.signal,
        ).catch(() => '')
      : '';
    if (entree.signal?.aborted) throw new Error('Arrêté.');
    const texte = ecrite.trim() || reponseYeuxSansModele({ vision, recherches });
    return {
      texte: finirReponseYeux({ texte: [note, texte].filter(Boolean).join('\n\n'), question, recherches, modeleVision, oral: entree.oral }),
      vision,
      recherches,
      modeleVision,
      parLeChat: Boolean(ecrite.trim()),
      prive,
    };
  };
}
