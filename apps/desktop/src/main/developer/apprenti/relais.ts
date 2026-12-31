import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AUTEUR_APPRENTI } from '@jarvis/core';

/** Un échange avec le modèle : ce que Jarvis a envoyé, ce que l'apprenti a répondu. */
export interface Echange {
  le: string;
  dureeMs: number;
  modele: string;
  demande: { auteur: 'jarvis'; messages: unknown; outils: string[] };
  reponse: { auteur: typeof AUTEUR_APPRENTI; texte: string; reflexion: string; appels: unknown[]; jetons: number | null; coupee: boolean };
}

interface Morceau {
  message?: { content?: string; thinking?: string; tool_calls?: unknown[] };
  done?: boolean;
  eval_count?: number;
}

function lireReponse(texte: string): Echange['reponse'] {
  const reponse: Echange['reponse'] = { auteur: AUTEUR_APPRENTI, texte: '', reflexion: '', appels: [], jetons: null, coupee: true };
  for (const ligne of texte.split('\n')) {
    if (!ligne.trim()) continue;
    let morceau: Morceau;
    try {
      morceau = JSON.parse(ligne) as Morceau;
    } catch {
      continue;
    }
    reponse.texte += morceau.message?.content ?? '';
    reponse.reflexion += morceau.message?.thinking ?? '';
    reponse.appels.push(...(morceau.message?.tool_calls ?? []));
    if (morceau.done) {
      reponse.coupee = false;
      reponse.jetons = morceau.eval_count ?? null;
    }
  }
  return reponse;
}

/**
 * Relais local entre Jarvis Développeur et Ollama : il laisse tout passer tel quel et note chaque
 * réponse de l'apprenti. La boucle de mission n'a ainsi rien à savoir des traces.
 */
export class Relais {
  private serveur: Server | null = null;
  url = '';

  constructor(
    private readonly ollama: string,
    private readonly noter: (echange: Echange) => void,
  ) {}

  /** Ollama est tombé pendant la mission : ce n'est pas un échec de l'apprenti. */
  panne: string | null = null;

  async ouvrir(): Promise<this> {
    this.serveur = createServer((req, res) => void this.passer(req, res));
    await new Promise<void>((resolve, reject) => {
      this.serveur!.once('error', reject);
      this.serveur!.listen(0, '127.0.0.1', resolve);
    });
    this.url = `http://127.0.0.1:${(this.serveur.address() as AddressInfo).port}`;
    return this;
  }

  async fermer(): Promise<void> {
    const serveur = this.serveur;
    this.serveur = null;
    if (!serveur) return;
    serveur.closeAllConnections();
    await new Promise<void>((resolve) => serveur.close(() => resolve()));
  }

  private async passer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const morceaux: Buffer[] = [];
    for await (const morceau of req) morceaux.push(morceau as Buffer);
    const corps = Buffer.concat(morceaux);
    const debut = Date.now();
    const chat = req.url?.startsWith('/api/chat') ? corps.toString('utf8') : null;
    const recu: Buffer[] = [];
    let note = false;
    const noter = (): void => {
      if (chat === null || note) return;
      note = true;
      const envoye = JSON.parse(chat) as { model?: string; messages?: unknown; tools?: Array<{ function?: { name?: string } }> };
      this.noter({
        le: new Date(debut).toISOString(),
        dureeMs: Date.now() - debut,
        modele: envoye.model ?? '',
        demande: { auteur: 'jarvis', messages: envoye.messages ?? [], outils: (envoye.tools ?? []).map((o) => o.function?.name ?? '') },
        reponse: lireReponse(Buffer.concat(recu).toString('utf8')),
      });
    };
    const { host: _hote, connection: _lien, 'transfer-encoding': _envoi, ...entetes } = req.headers;
    const vers = request(new URL(req.url ?? '/', this.ollama), {
      method: req.method,
      headers: { ...entetes, 'content-length': corps.length },
    });
    vers.on('response', (reponse) => {
      res.writeHead(reponse.statusCode ?? 502, reponse.headers);
      reponse.on('data', (morceau: Buffer) => {
        if (chat !== null) recu.push(morceau);
        res.write(morceau);
      });
      reponse.on('end', () => {
        noter();
        res.end();
      });
      reponse.on('error', () => res.destroy());
    });
    vers.on('error', (erreur) => {
      if (!res.destroyed) this.panne = erreur.message;
      noter();
      if (res.headersSent) res.destroy();
      else res.writeHead(502, { 'content-type': 'application/json' }).end('{"error":"Ollama ne répond pas"}');
    });
    // La mission s'arrête (durée atteinte) : le modèle s'arrête aussi.
    res.on('close', () => {
      if (!res.writableEnded) {
        noter();
        vers.destroy();
      }
    });
    vers.end(corps);
  }
}
