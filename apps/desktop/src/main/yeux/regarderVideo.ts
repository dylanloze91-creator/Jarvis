/**
 * Les yeux : regarder une vidéo jointe (tâche 07c). La partie pure est dans `@jarvis/core` (`yeux/video.ts`).
 *
 * 1. Chaque image clé est décrite par le modèle de vision local, gardé chargé pendant la série seulement.
 * 2. Le son passe par Whisper, sur ce PC, par morceaux de 20 s.
 * 3. Le modèle local qui parle assemble ; sans lui, la réponse est faite de ce qui a été vu et entendu.
 * Rien n'est cherché sur Internet, rien n'est écrit sur le disque.
 */
import {
  consigneImageCle,
  consigneReponseVideo,
  demandeImageCle,
  demandeReponseVideo,
  finirReponseVideo,
  lireReponseVision,
  MODELE_VISION_PROVISOIRE,
  morceauxAudio,
  QUESTION_VIDEO_PAR_DEFAUT,
  reponseVideoSansModele,
  sansMesureInventee,
  sansReferenceInventee,
  sansSourceInventee,
  texteLuPrive,
  type InstantVu,
  type PassageEntendu,
  type VideoYeux,
} from '@jarvis/core';
import { demanderVision, rendreVision, VISION_DELAI_MS, type EntreeRegarder } from './regarder.js';

/** Une image clé, après la première (qui attend aussi le chargement du modèle). */
export const IMAGE_CLE_DELAI_MS = 60_000;
const IMAGE_NUM_CTX = 2048;

export type EntreeRegarderVideo = Omit<EntreeRegarder, 'photo' | 'sansRecherche'> & { video: VideoYeux };

export interface SortieRegarderVideo {
  texte: string;
  prive: boolean;
  instants: InstantVu[];
  son: 'transcrit' | 'muet' | 'echec';
}

export type RegarderVideo = (entree: EntreeRegarderVideo) => Promise<SortieRegarderVideo>;

export interface OptionsRegarderVideo {
  ollama: () => string;
  fetchImpl?: typeof fetch;
  /** Whisper, sur ce PC. Absent : la vidéo est regardée sans le son, et c'est dit. */
  transcrire?: (pcm: Float32Array) => Promise<string>;
}

export function creerRegarderVideo(options: OptionsRegarderVideo): RegarderVideo {
  const fetchImpl = options.fetchImpl ?? fetch;
  const modele = MODELE_VISION_PROVISOIRE;

  return async function regarderVideo({ video, question: posee, oral, parler, avancement, signal }) {
    const question = posee.trim() || QUESTION_VIDEO_PAR_DEFAUT;
    const avance = avancement ?? (() => undefined);
    const continuer = (): void => {
      if (signal?.aborted) throw new Error('Arrêté.');
    };

    const instants: InstantVu[] = [];
    try {
      for (const [i, image] of video.images.entries()) {
        continuer();
        avance(`Je regarde la vidéo : image ${i + 1} sur ${video.images.length}…`);
        const brut = await demanderVision(
          fetchImpl,
          options.ollama(),
          {
            octets: image.octets,
            consigne: consigneImageCle(),
            demande: demandeImageCle(image.t, question),
            numPredict: 160,
            numCtx: IMAGE_NUM_CTX,
            garder: i < video.images.length - 1 ? '2m' : 0,
            delaiMs: i === 0 ? VISION_DELAI_MS : IMAGE_CLE_DELAI_MS,
          },
          signal,
        );
        const lu = lireReponseVision(brut);
        instants.push({ t: image.t, description: lu.description, texteLu: lu.texteLu.slice(0, 6) });
      }
    } finally {
      if (instants.length < video.images.length) await rendreVision(fetchImpl, options.ollama());
    }

    let paroles: PassageEntendu[] | null = null;
    let son: SortieRegarderVideo['son'] = video.audio?.length || video.sonIllisible ? 'echec' : 'muet';
    if (video.audio?.length && options.transcrire) {
      try {
        const morceaux = morceauxAudio(video.audio);
        const entendu: PassageEntendu[] = [];
        for (const [i, morceau] of morceaux.entries()) {
          continuer();
          avance(`J’écoute le son : morceau ${i + 1} sur ${morceaux.length}…`);
          const texte = (await options.transcrire(morceau.pcm)).trim();
          if (texte) entendu.push({ t: morceau.t, texte });
        }
        paroles = entendu;
        son = 'transcrit';
      } catch {
        continuer();
      }
    }

    continuer();
    avance('J’écris la réponse…');
    const ecrite = parler
      ? await parler(consigneReponseVideo(oral), demandeReponseVideo({ question, video, instants, paroles, son }), { temperature: 0.3, maxTokens: oral ? 200 : 700 }, signal).catch(() => '')
      : '';
    continuer();
    // Comme pour une photo : ni référence, ni tension, ni source que rien n'appuie. Un texte compte s'il se lit sur deux images.
    const lus = instants.flatMap((vu) => [...new Set(vu.texteLu)]);
    const surs = [...new Set(lus.filter((texte, i) => lus.indexOf(texte) !== i))];
    const appuis = [...surs, ...(paroles ?? []).map((passage) => passage.texte)];
    const tenir = (dit: string): string => sansSourceInventee(sansMesureInventee(sansReferenceInventee(dit, [question, ...appuis]), appuis, question), []);
    const texte =
      tenir(ecrite) ||
      reponseVideoSansModele({ instants: instants.map((vu) => ({ ...vu, description: tenir(vu.description), texteLu: vu.texteLu.filter((lu) => surs.includes(lu)) })), paroles });
    return {
      texte: finirReponseVideo({ texte, video, images: instants.length, son, modeleVision: modele, oral }),
      prive: texteLuPrive([...instants.flatMap((vu) => [vu.description, ...vu.texteLu]), ...(paroles ?? []).map((passage) => passage.texte), texte]),
      instants,
      son,
    };
  };
}
