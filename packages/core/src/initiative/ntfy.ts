/**
 * L'appli de notifications ntfy (outils manquants, lot 6) : l'adresse, et la demande à envoyer. Pur.
 *
 * L'adresse `https://<serveur>/<sujet>` est un secret : qui la connaît lit tout ce qui y passe. Elle est
 * gardée au coffre comme les clés, et n'apparaît ni dans un journal, ni au téléphone, ni dans une
 * réponse. Le serveur n'est pas à l'utilisateur : le texte n'y nomme ni fichier, ni adresse, ni contenu.
 * Seule exception, voulue par l'utilisateur (carte 11c) : le topo de l'équipe, tiré d'un rapport déjà public.
 */

export const NTFY_TOPIC = /^[-_A-Za-z0-9]{1,64}$/;

export type NtfyAddress = { ok: true; server: string; topic: string; address: string } | { ok: false; error: string };

export function checkNtfyAddress(raw: string): NtfyAddress {
  const text = raw.trim();
  const bad = (error: string): NtfyAddress => ({ ok: false, error });
  if (!text) return bad('Il n’y a pas d’adresse ntfy.');
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return bad('Ce n’est pas une adresse complète : elle ressemble à https://ntfy.sh/ton-sujet.');
  }
  if (url.protocol !== 'https:') return bad('Il faut une adresse qui commence par https.');
  if (url.username || url.password || url.search || url.hash) return bad('L’adresse doit s’arrêter après le sujet, sans rien d’autre.');
  const topic = url.pathname.replace(/^\/|\/$/g, '');
  if (!topic) return bad('Il manque le sujet, après le nom du serveur.');
  if (!NTFY_TOPIC.test(topic)) return bad('Le sujet ne peut contenir que des lettres sans accent, des chiffres, des tirets, et 64 caractères au plus.');
  return { ok: true, server: `${url.origin}/`, topic, address: `${url.origin}/${topic}` };
}

export interface NtfyMessage {
  title: string;
  text: string;
  /** Une question : l'adresse Tailscale où répondre, sans le jeton, et le jeton. */
  answer?: { origin: string; token: string };
  /** Le topo de l'équipe : texte entier (déjà borné par `fitsNotification`), et la page qu'ouvre son bouton. */
  topo?: { open: string | null };
}

/** Chemins de réponse sur le serveur du téléphone. */
export const ANSWER_PAGE_PREFIX = '/r/';
export const ANSWER_API_PREFIX = '/api/reponse/';
/** 128 bits en base64 pour adresse : 22 caractères. */
export const ANSWER_TOKEN = /^[A-Za-z0-9_-]{22}$/;
export const ANSWER_TTL_MS = 10 * 60_000;

/** La demande à envoyer au serveur : publication en JSON, la seule forme où les accents passent partout. */
export function ntfyRequest(to: Extract<NtfyAddress, { ok: true }>, message: NtfyMessage): { url: string; body: string } {
  const { answer, topo } = message;
  const origin = answer?.origin.replace(/\/+$/, '');
  const button = (label: string, reply: 'oui' | 'non'): object => ({
    action: 'http',
    label,
    url: `${origin}${ANSWER_API_PREFIX}${answer!.token}`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ r: reply }),
    clear: true,
  });
  return {
    url: to.server,
    body: JSON.stringify({
      topic: to.topic,
      title: message.title.slice(0, 80),
      message: topo ? message.text : message.text.slice(0, 300),
      ...(topo?.open ? { click: topo.open, actions: [{ action: 'view', label: 'Ouvrir Jarvis', url: topo.open }] } : {}),
      ...(answer ? { click: `${origin}${ANSWER_PAGE_PREFIX}${answer.token}`, actions: [button('Oui', 'oui'), button('Non', 'non')] } : {}),
    }),
  };
}
