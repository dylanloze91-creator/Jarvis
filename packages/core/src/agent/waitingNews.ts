/**
 * 22 décembre 2026 — des nouvelles pendant qu'un modèle lent travaille.
 *
 * Sur le téléphone, « Réfléchis bien, compare-moi deux alimentations de 1000 watts » a donné « Je
 * passe la main à Qwen 4 », puis plus rien pendant plus de 8 minutes. Le journal d'Ollama montre
 * que Qwen 4 (36 Go) a mis plus de 5 minutes à se charger, et que la demande de Jarvis a été
 * coupée à 300 secondes pile (le délai du `fetch` de Node quand aucune réponse n'arrive). Pendant
 * ce temps, rien ne partait vers le téléphone : sa connexion pouvait se couper sans que personne
 * le sache.
 *
 * Désormais, tant qu'aucun texte de réponse n'arrive, la session envoie une nouvelle régulière
 * (« Je charge Qwen 4… », « Je cherche sur Internet… », « Qwen 4 réfléchit… »), et le dit
 * clairement au-delà de 3 minutes. Ces nouvelles ne sont pas des messages : elles ne sont ni
 * enregistrées dans la discussion, ni lues à voix haute, ni montrées au modèle.
 */

/** Au-delà, Jarvis dit que c'est long (décision de l'utilisateur : 3 minutes). */
export const WAITING_OVERDUE_MS = 3 * 60_000;
/** Une nouvelle toutes les 10 secondes de silence : la connexion du téléphone ne reste jamais muette. */
export const WAITING_EVERY_MS = 10_000;
/** Un tour ordinaire (7B, quelques secondes) ne dit rien avant ce délai. */
export const WAITING_QUIET_MS = 15_000;
/** Plafond d'un tour de modèle lent : au-delà, Jarvis arrête et le dit (le bouton Arrêter reste). */
export const HEAVY_TURN_DEADLINE_MS = 20 * 60_000;

export interface WaitingState {
  elapsedMs: number;
  /** Nom du modèle lent, dit tel quel (« Qwen 4 ») ; `null` : un tour ordinaire. */
  label: string | null;
  /** Le modèle est-il chargé dans Ollama ? `null` : on ne sait pas. */
  loaded: boolean | null;
  /** Outil en cours (`web_search_current`, `fetch_page`…), ou `null`. */
  tool: string | null;
  /** Un long texte est lu avant le premier mot : minutes que cela peut prendre. Absent ou 0 : non. */
  readingMinutes?: number;
}

/** « 45 s », « 1 min 05 », « 4 min ». */
export function waitingDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${String(rest).padStart(2, '0')}`;
}

function isWebTool(tool: string): boolean {
  return tool.startsWith('web_') || tool === 'fetch_page';
}

export function isWaitingOverdue(elapsedMs: number): boolean {
  return elapsedMs >= WAITING_OVERDUE_MS;
}

/** La phrase de la nouvelle, en français simple. */
export function waitingNews(state: WaitingState): string {
  const since = waitingDuration(state.elapsedMs);
  const who = state.label ?? 'Jarvis';
  const reads = state.label !== null && state.loaded !== false && !state.tool && (state.readingMinutes ?? 0) > 0;
  if (isWaitingOverdue(state.elapsedMs)) {
    const doing =
      state.tool && isWebTool(state.tool)
        ? `${who} cherche toujours sur Internet`
        : state.label && state.loaded === false
          ? `${state.label} est toujours en train de se charger`
          : reads
            ? `${who} lit toujours ton long texte`
            : `${who} travaille toujours`;
    return `Ça fait plus de 3 minutes (${since}) : ${doing}. La réponse s’affichera ici dès qu’elle arrive.`;
  }
  if (state.tool && isWebTool(state.tool)) return `Je cherche sur Internet… (${since})`;
  if (state.tool) return `Je travaille… (${since})`;
  if (state.label && state.loaded === false) return `Je charge ${state.label}… (${since})`;
  if (reads) return `${who} lit ton texte. Il est long : jusqu’à ${state.readingMinutes} min la première fois, et tu peux l’arrêter… (${since})`;
  if (state.label && state.loaded === true) return `${state.label} réfléchit… (${since})`;
  if (state.label) return `${state.label} travaille… (${since})`;
  return `Je travaille toujours dessus… (${since})`;
}

/** « qwen4:35b-a3b » → « Qwen 4 » ; un autre modèle garde son nom. */
export function heavyModelLabel(model: string): string {
  const match = /^qwen\s*(\d+(?:\.\d+)?)/i.exec(model.trim());
  return match ? `Qwen ${match[1]}` : model.trim();
}
