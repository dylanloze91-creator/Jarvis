/**
 * Les yeux : regarder une vidéo jointe (tâche 07c). La partie pure est dans `@jarvis/core` (`yeux/video.ts`).
 *
 * 1. Chaque image clé est décrite par le modèle de vision local, gardé chargé pendant la série seulement.
 * 2. Le son passe par Whisper, sur ce PC, par morceaux de 20 s.
 * 3. Le modèle local qui parle assemble ; sans lui, la réponse est faite de ce qui a été vu et entendu.
 * Rien n'est cherché sur Internet, rien n'est écrit sur le disque.
 */
import {
  colle,
  consigneImageCle,
  consigneRelecture,
  consigneReponseVideo,
  DEMANDE_RELECTURE,
  demandeImageCle,
  demandeReponseVideo,
  donneUneMesure,
  finirReponseVideo,
  type InstantVu,
  isWhisperHallucination,
  lireReponseVision,
  MODELE_VISION_PROVISOIRE,
  morceauxAudio,
  type PassageEntendu,
  QUESTION_VIDEO_PAR_DEFAUT,
  questionElectrique,
  referencesLues,
  referencesRelues,
  referencesSansPreuve,
  RELECTURES,
  reponseVideoSansModele,
  sansBrocheInventee,
  sansMesureInventee,
  sansReferenceInventee,
  sansSourceInventee,
  TENSION_INCONNUE,
  texteLuPrive,
  type VideoYeux,
} from '@jarvis/core';
import { demanderVision, enBoucle, rendreVision, resteOuvert, VISION_DELAI_MS, type EntreeRegarder } from './regarder.js';

/** Une image clé, après la première (qui attend aussi le chargement du modèle). */
export const IMAGE_CLE_DELAI_MS = 60_000;
const IMAGE_NUM_CTX = 2048;
/** Relectures de références pour toute la vidéo. */
const RELECTURES_VIDEO_MAX = 8;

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
  /** La même image, un peu recadrée, pour une relecture indépendante. */
  varier?: (octets: Uint8Array, essai: number) => Uint8Array;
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
    /** L'image de chaque instant : une image que le modèle n'a pas su lire est sautée. */
    const regardees: Uint8Array[] = [];
    let sautees = 0;
    /** Un mot de passe à moitié lu avant une coupure : la réponse reste privée. */
    const restes: string[] = [];
    const sures: string[] = [];
    let relectures = 0;
    try {
      for (const [i, image] of video.images.entries()) {
        continuer();
        avance(`Je regarde la vidéo : image ${i + 1} sur ${video.images.length}…`);
        const reponse = await demanderVision(
          fetchImpl,
          options.ollama(),
          {
            octets: image.octets,
            consigne: consigneImageCle(),
            demande: demandeImageCle(image.t, question),
            numPredict: 160,
            numCtx: IMAGE_NUM_CTX,
            garder: '2m',
            delaiMs: i === 0 ? VISION_DELAI_MS : IMAGE_CLE_DELAI_MS,
          },
          signal,
        ).catch((error: unknown) => {
          // Le modèle tourne en rond sur cette image : les autres restent à voir. Si aucune ne passe, c'est dit.
          if (signal?.aborted || !enBoucle(error) || (i === video.images.length - 1 && !instants.length)) throw error;
          restes.push(resteOuvert(error.recu));
          sautees += 1;
          return null;
        });
        if (reponse === null) continue;
        const lu = lireReponseVision(reponse);
        // Description trop longue, coupée avant sa fin : la phrase commencée, jamais le JSON.
        if (lu.brute && /^\s*\{/u.test(reponse)) lu.description = resteOuvert(reponse) ? `${resteOuvert(reponse).trim()}…` : '';
        if (lu.coupee) restes.push(resteOuvert(reponse));
        regardees.push(image.octets);
        instants.push({ t: image.t, description: lu.description, texteLu: lu.texteLu });
      }
      // Une référence n'est crue que si deux relectures à l'aveugle de son image, recadrée, la retrouvent.
      const vues = new Set<string>();
      for (const [i, vu] of instants.entries()) {
        const nouvelles = referencesLues(vu.texteLu.map(colle), 20).filter((reference) => !vues.has(reference));
        if (!nouvelles.length || relectures >= RELECTURES_VIDEO_MAX) continue;
        nouvelles.forEach((reference) => vues.add(reference));
        let tenues = nouvelles;
        for (let essai = 0; essai < RELECTURES && tenues.length; essai += 1) {
          continuer();
          avance('Je relis ce qui est écrit, pour être sûr…');
          relectures += 1;
          const octets = options.varier?.(regardees[i]!, essai) ?? regardees[i]!;
          const vue = { octets, consigne: consigneRelecture(), demande: DEMANDE_RELECTURE, numPredict: 300, numCtx: IMAGE_NUM_CTX, garder: '2m' as const, delaiMs: IMAGE_CLE_DELAI_MS };
          const relu = await demanderVision(fetchImpl, options.ollama(), vue, signal).catch((error: unknown) => {
            if (signal?.aborted || !enBoucle(error)) throw error;
            // Pas un désaccord : la même référence sera relue sur une autre image.
            nouvelles.forEach((reference) => vues.delete(reference));
            return error.recu;
          });
          const { texteLu } = lireReponseVision(relu);
          restes.push(resteOuvert(relu), ...texteLu);
          tenues = referencesRelues(tenues, texteLu);
        }
        sures.push(...tenues);
      }
    } finally {
      await rendreVision(fetchImpl, options.ollama());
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
          // Sur du bruit ou de la musique, Whisper invente « Merci. » ou « Sous-titres… ».
          if (texte && !isWhisperHallucination(texte)) entendu.push({ t: morceau.t, texte });
        }
        paroles = entendu;
        son = 'transcrit';
      } catch {
        continuer();
      }
    }

    continuer();
    const lus = instants.flatMap((vu) => vu.texteLu);
    const dits = (paroles ?? []).map((passage) => passage.texte);
    const prive = texteLuPrive([...instants.map((vu) => vu.description), ...lus, ...dits, ...restes]);
    // Comme pour une photo : ni référence, ni tension, ni broche, ni source que rien n'appuie.
    const appuyees = [...sures, ...referencesLues([question, ...dits].map(colle), 20)];
    const net = (texte: string): boolean => !referencesSansPreuve([texte], sures).length;
    const appuis = [...lus.filter(net), ...dits];
    const tenir = (dit: string): string =>
      sansSourceInventee(sansBrocheInventee(sansMesureInventee(sansReferenceInventee(dit, appuyees), appuis, question), appuis, []), []);
    const montres = instants.map((vu) => ({ ...vu, description: tenir(vu.description), texteLu: vu.texteLu.filter(net).slice(0, 6) }));

    avance('J’écris la réponse…');
    const ecrite = parler
      ? await parler(consigneReponseVideo(oral), demandeReponseVideo({ question, video, instants: montres, paroles, son }), { temperature: 0.3, maxTokens: oral ? 200 : 700 }, signal).catch(() => '')
      : '';
    continuer();
    const tenue = tenir(ecrite) || reponseVideoSansModele({ instants: montres, paroles });
    const retiree = questionElectrique(question) && !donneUneMesure(tenue) && sansMesureInventee(ecrite, appuis, question) !== ecrite.trim();
    const manque = sautees ? `Je n’ai pas réussi à lire ${sautees === 1 ? 'une image' : `${sautees} images`} de la vidéo.` : '';
    const texte = [tenue, retiree ? TENSION_INCONNUE : '', manque].filter(Boolean).join('\n\n');
    return {
      texte: finirReponseVideo({ texte, question, video, images: instants.length, son, modeleVision: modele, oral }),
      prive: prive || texteLuPrive([texte]),
      instants: montres,
      son,
    };
  };
}
