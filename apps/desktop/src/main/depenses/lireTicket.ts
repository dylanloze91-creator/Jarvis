/**
 * La prise vers « Les yeux » pour un ticket (carte 15f) : deux lectures séparées de la même photo, la seconde un peu
 * recadrée. Ce qui est vraiment écrit se relit ; ce qui est inventé change. Aucun modèle nouveau : celui des yeux, local.
 * Un autre lecteur (PaddleOCR-VL) se brancherait ici, en rendant deux `TicketLu`.
 */
import { consigneTicket, DEMANDE_TICKET, lireReponseTicket, type TicketLu } from '@jarvis/core';
import { demanderVision, enBoucle, photoTropGrande, rendreVision, VISION_DELAI_MS, VISION_NUM_CTX, type Quart } from '../yeux/regarder.js';

export interface LecturesTicket {
  a: TicketLu;
  /** `null` : la seconde lecture a raté. */
  b: TicketLu | null;
}
export type LireTicket = (octets: Uint8Array, avance: (message: string) => void, signal?: AbortSignal) => Promise<LecturesTicket | null>;

const JETONS = 1_600;
/** Droite, puis couchée d'un côté ou de l'autre. */
const SENS: readonly Quart[] = [0, 1, 3];

export function creerLireTicket(options: { ollama: () => string; varier: (octets: Uint8Array, essai: number, quart?: Quart) => Uint8Array; fetchImpl?: typeof fetch }): LireTicket {
  const fetchImpl = options.fetchImpl ?? fetch;
  return async (octets, avance, signal) => {
    let contexte = VISION_NUM_CTX;
    const lire = async (vue: Uint8Array): Promise<TicketLu | null> => {
      const demander = (): Promise<string> =>
        demanderVision(fetchImpl, options.ollama(), { octets: vue, consigne: consigneTicket(), demande: DEMANDE_TICKET, numPredict: JETONS, numCtx: contexte, garder: '2m', delaiMs: VISION_DELAI_MS }, signal);
      try {
        return lireReponseTicket(await demander());
      } catch (error) {
        if (signal?.aborted) throw error;
        // Le modèle a tourné en rond : cette vue ne se lit pas, une autre peut-être.
        if (enBoucle(error)) return null;
        if (contexte !== VISION_NUM_CTX || !photoTropGrande(error)) throw error;
        contexte = VISION_NUM_CTX * 2;
        return lireReponseTicket(await demander());
      }
    };
    try {
      let garde: LecturesTicket | null = null;
      for (const quart of SENS) {
        avance(quart ? 'Je tourne la photo…' : 'Je lis le ticket…');
        const a = await lire(quart ? options.varier(octets, 1, quart) : octets);
        // Un avoir se lit très bien sans total : inutile de tourner la photo.
        if (a?.total == null && !a?.avoir) {
          if (a && !garde) garde = { a, b: null };
          continue;
        }
        avance('Je le relis, pour être sûr…');
        return { a, b: await lire(options.varier(octets, 0, quart)) };
      }
      return garde;
    } finally {
      await rendreVision(fetchImpl, options.ollama());
    }
  };
}
