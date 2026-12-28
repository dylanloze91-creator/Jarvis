/**
 * Deux retouches sur ce qu'écrit une équipe, par règles (tâche 04e, essai du 28 décembre 2026 avec Qwen 4). Pur.
 */

/**
 * Un modèle redit parfois, après un outil, la phrase d'annonce qu'il a déjà écrite avant. Le début de la
 * réponse attend tant qu'il est mot pour mot cette phrase ; s'il la redit en entier, elle est retirée.
 */
export class RepeatFilter {
  private held = '';
  private open = true;

  constructor(private readonly said: string) {}

  /** Ce qui peut partir maintenant. */
  push(delta: string): string {
    if (!this.open) return delta;
    this.held += delta;
    const text = this.held.trimStart();
    if (this.said.startsWith(text)) return '';
    // Redite seulement si la phrase s'y arrête : « la météo de demain » n'est pas « la météo ».
    const next = text.charAt(this.said.length);
    const again = text.startsWith(this.said) && (next === '\n' || (/[.!?…:]$/u.test(this.said) && /\s/u.test(next)));
    const rest = again ? text.slice(this.said.length).trimStart() : this.held;
    if (!rest) return '';
    this.open = false;
    return rest;
  }

  /** Fin du message. `last` : c'est la réponse finale, une phrase redite vaut mieux que rien. */
  end(last: boolean): string {
    if (!this.open) return '';
    this.open = false;
    return !last && this.held.trim() === this.said ? '' : this.held;
  }
}

/** « Je dois d'abord comprendre ce qu'est une vidéo « VX ». » : il lui manque quelque chose. */
const MISSING =
  /(?<!\p{L})(?:je dois(?: d'abord| encore| mieux)* (?:comprendre|savoir|conna[iî]tre|[ée]claircir|clarifier)|(?:il (?:me|nous) (?:faut|faudrait|manque)|(?<!si )j'(?:ai|aurais) besoin)(?: d'abord)? (?:de (?:mieux )?(?:comprendre|savoir|conna[iî]tre)|[^.,;:\d]{0,40}(?:pr[ée]cisions?|contexte|informations?|d[ée]tails?)))(?!\p{L})/iu;
export const MISSING_QUESTION = 'Tu peux me le dire en une phrase ?';

/** La réponse s'arrête sur ce qui lui manque sans le demander : la question à ajouter. `null` : rien à ajouter. */
export function missingQuestion(reply: string): string | null {
  const text = reply.normalize('NFC').replace(/[’‘]/g, "'").trim();
  if (!text || text.length > 500 || text.includes('?') || /^\s*(?:[-*•]|\d+[.)])\s/mu.test(text) || text.includes('```')) return null;
  const last = text.split(/(?<=[.!…])\s+/u).at(-1)!;
  return MISSING.test(last) ? MISSING_QUESTION : null;
}
