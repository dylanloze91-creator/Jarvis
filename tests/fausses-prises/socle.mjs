/**
 * Le socle des fausses prises (carte 15g) : le protocole MCP écrit à la main, une ligne JSON par
 * message. Sans aucune bibliothèque, pour ne pas essayer celle de Jarvis avec elle-même.
 */
import { createInterface } from 'node:readline';

export const texte = (contenu) => ({ content: [{ type: 'text', text: contenu }] });
export const erreur = (contenu) => ({ ...texte(contenu), isError: true });

/** `outils()` est relu à chaque demande ; `appeler(nom, args)` rend le résultat MCP. */
export function servir({ nom, version = '1.0.0', outils, appeler, parPage = 50 }) {
  const envoyer = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  createInterface({ input: process.stdin }).on('line', async (ligne) => {
    let recu;
    try {
      recu = JSON.parse(ligne);
    } catch {
      return;
    }
    const { id, method, params = {} } = recu;
    if (id === undefined) return;
    if (method === 'initialize') {
      return envoyer({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: { listChanged: true } }, serverInfo: { name: nom, version } } });
    }
    if (method === 'ping') return envoyer({ id, result: {} });
    if (method === 'tools/list') {
      const debut = Number(params.cursor ?? 0);
      const liste = outils();
      return envoyer({ id, result: { tools: liste.slice(debut, debut + parPage), ...(debut + parPage < liste.length ? { nextCursor: String(debut + parPage) } : {}) } });
    }
    if (method === 'tools/call') {
      try {
        return envoyer({ id, result: await appeler(params.name, params.arguments ?? {}) });
      } catch (souci) {
        return envoyer({ id, error: { code: -32000, message: String(souci?.message ?? souci) } });
      }
    }
    envoyer({ id, error: { code: -32601, message: `inconnu : ${method}` } });
  });
  return { changement: () => envoyer({ method: 'notifications/tools/list_changed' }) };
}
