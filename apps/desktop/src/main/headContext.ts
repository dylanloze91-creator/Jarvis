/**
 * Le grand contexte de la tête sur ce PC (28 décembre 2026) : la mémoire du PC décide (`modelNumCtx`).
 * Si Ollama dit qu'il n'a pas assez de mémoire au moment de charger, Jarvis reprend la taille d'avant
 * jusqu'à son prochain lancement : la changer d'une demande à l'autre rechargerait le modèle à chaque fois.
 */
import { totalmem } from 'node:os';
import { OLLAMA_RECOMMENDED_NUM_CTX, isOutOfMemory } from '@jarvis/core';
import { patientFetch } from './developer/models/patientFetch.js';

/** Au-delà, la discussion ne tiendrait pas dans la petite taille : l'erreur est dite, rien n'est coupé en silence. */
const RETRY_MAX_CHARS = 10_000;

export class HeadContext {
  private short = false;

  constructor(
    private readonly send: typeof fetch = patientFetch,
    private readonly total: () => number = totalmem,
    private readonly log: (line: string) => void = (line) => console.info(line),
  ) {}

  /** Mémoire du PC pour choisir la taille ; 0 une fois qu'Ollama en a manqué. */
  readonly ramBytes = (): number => (this.short ? 0 : this.total());

  readonly fetch: typeof fetch = async (input, init) => {
    const response = await this.send(input, init);
    const body = typeof init?.body === 'string' ? init.body : '';
    // La taille dépend du modèle choisi comme tête : toute taille au-dessus de l'habituelle peut être reprise.
    const wanted = Number(/"num_ctx":(\d+)/.exec(body)?.[1] ?? 0);
    if (response.ok || wanted <= OLLAMA_RECOMMENDED_NUM_CTX) return response;
    const raw = await response.text().catch(() => '');
    if (isOutOfMemory(raw)) {
      this.short = true;
      this.log(`[tête] pas assez de mémoire pour un contexte de ${wanted} : retour à ${OLLAMA_RECOMMENDED_NUM_CTX}.`);
      if (spokenChars(body) <= RETRY_MAX_CHARS) return this.send(input, { ...init, body: smaller(body) });
    }
    return new Response(raw, { status: response.status, statusText: response.statusText });
  };
}

/** Un seul pour tout Jarvis : la mémoire qui a manqué à une mission manque aussi à la discussion, et l'inverse. */
export const headContext = new HeadContext();

/** Longueur de la discussion, sans la consigne ni les outils. */
function spokenChars(body: string): number {
  const { messages = [] } = JSON.parse(body) as { messages?: Array<{ role?: string; content?: string }> };
  return messages.reduce((total, message) => total + (message.role === 'system' ? 0 : (message.content?.length ?? 0)), 0);
}

function smaller(body: string): string {
  const request = JSON.parse(body) as { options?: Record<string, unknown> };
  return JSON.stringify({ ...request, options: { ...request.options, num_ctx: OLLAMA_RECOMMENDED_NUM_CTX } });
}
