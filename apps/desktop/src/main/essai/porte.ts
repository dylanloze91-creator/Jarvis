import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { AuditEntry } from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { REFUS_ESSAI } from './garde.js';

/**
 * Parler au Jarvis d'essai sans fenêtre : une phrase entre, le tour complet sort (réponse, équipe,
 * outils avec leurs arguments, cartes, durées). C'est la vraie `ChatSession`, le vrai modèle et les
 * vrais réglages ; seul l'écran manque.
 *
 * Un tube local de Windows, aucun port. Il faut le jeton écrit dans le dossier d'essai à chaque
 * lancement. Une ligne JSON par demande, une ligne par réponse, un tour à la fois.
 */
export interface DemandeEssai {
  jeton: string;
  type: 'dire' | 'etat' | 'fin';
  texte?: string;
  /** Repart d'une discussion neuve. */
  nouvelle?: boolean;
  /** Répond oui aux cartes de confirmation. Absent : non. Le garde-fou passe avant dans tous les cas. */
  accepter?: boolean;
  lieu?: 'fenetre' | 'enceinte' | 'telephone';
  voix?: boolean;
  /** Chemin d'une photo jointe à la phrase. */
  photo?: string;
  delaiMs?: number;
}

export interface OutilEssai {
  nom: string;
  arguments: Record<string, unknown>;
  statut: AuditEntry['status'];
  decision: AuditEntry['decision'];
  resultat: string;
  dureeMs: number;
  /** Arrêté par le garde-fou de l'essai : l'outil a bien été choisi, il n'a rien fait. */
  interdit?: true;
}

export interface TourEssai {
  ok: boolean;
  reponse: string;
  conversation: string | null;
  equipes: { equipe: string; nom: string; modele: string; comment: string }[];
  outils: OutilEssai[];
  cartes: { outil: string; details: string; acceptee: boolean }[];
  annonces: string[];
  erreur?: string;
  /** Avant le premier mot de la réponse (les annonces ne comptent pas) ; `null` : aucun mot. */
  premierMotMs: number | null;
  dureeMs: number;
}

export interface ChatEssai {
  send(sender: unknown, input: SendChatInput): Promise<void>;
  respondConfirmation(requestId: string, approved: boolean): void;
  cancel(): void;
}

export interface PorteDeps {
  chat: ChatEssai;
  /** Appelé pour chaque ligne du journal d'audit ; rend de quoi se désabonner. */
  surOutil: (ecoute: (entree: AuditEntry) => void) => () => void;
  /** Avant chaque tour : serveurs de modèles revérifiés. */
  avantTour?: () => Promise<unknown>;
  /** Vrai si c'est le modèle de démonstration qui répondrait : un essai ne vaut alors rien. */
  demonstration: () => boolean;
  /** Ouvre une discussion neuve (la discussion commune de Jarvis). */
  nouvelleDiscussion: () => Promise<unknown>;
  etat: () => Record<string, unknown>;
  quitter: () => void;
  now?: () => number;
}

const DELAI_MS = 5 * 60_000;
const DELAI_MAX_MS = 30 * 60_000;

/** Un tour de la vraie session, observé par ses événements et par le journal d'audit. Ne lève jamais. */
export async function jouerTour(deps: PorteDeps, demande: DemandeEssai, conversation: string | null): Promise<TourEssai> {
  const now = deps.now ?? Date.now;
  const debut = now();
  const tour: TourEssai = {
    ok: false, reponse: '', conversation, equipes: [], outils: [], cartes: [], annonces: [], premierMotMs: null, dureeMs: 0,
  };
  if (deps.demonstration()) {
    tour.erreur = 'Pas de vrai modèle : les réglages repris donnent le modèle de démonstration. Relance avec --reprendre-reglages quand la Live est réglée sur Ollama.';
    return tour;
  }
  let fini: string | null = null;
  const arreter = deps.surOutil((entree) => {
    tour.outils.push({
      nom: entree.toolName,
      arguments: entree.arguments,
      statut: entree.status,
      decision: entree.decision,
      resultat: entree.resultSummary,
      dureeMs: entree.durationMs,
      ...(entree.resultSummary.startsWith(REFUS_ESSAI.slice(0, 40)) ? { interdit: true as const } : {}),
    });
  });
  const sender = {
    isDestroyed: () => false,
    once: () => undefined,
    removeListener: () => undefined,
    send: (_canal: string, event: ChatEvent) => {
      switch (event.type) {
        case 'started':
          tour.conversation = event.conversationId;
          break;
        case 'delta':
          if (event.notice) tour.annonces.push(event.text.trim());
          else {
            if (tour.premierMotMs === null && event.text.trim()) tour.premierMotMs = now() - debut;
            tour.reponse += event.text;
          }
          break;
        case 'waiting':
          tour.annonces.push(event.message);
          break;
        case 'route':
          tour.equipes.push({ equipe: event.team, nom: event.label, modele: event.model, comment: event.how });
          break;
        case 'confirm': {
          const acceptee = demande.accepter === true;
          tour.cartes.push({ outil: event.toolName, details: event.command ?? event.details, acceptee });
          deps.chat.respondConfirmation(event.requestId, acceptee);
          break;
        }
        case 'error':
          tour.erreur = event.message;
          break;
        case 'done': {
          tour.conversation = event.conversationId;
          // Ce qui est gardé dans l'historique fait foi : le filet de sécurité a pu corriger la réponse.
          const dernier = event.messages.map((message) => message.role).lastIndexOf('user');
          fini = event.messages
            .slice(dernier + 1)
            .filter((message) => message.role === 'assistant' && message.content.trim())
            .map((message) => message.content.trim())
            .join('\n');
          break;
        }
        default:
          break;
      }
    },
  };
  const delai = Math.min(Math.max(demande.delaiMs ?? DELAI_MS, 1_000), DELAI_MAX_MS);
  let trop = false;
  const minuteur = setTimeout(() => {
    trop = true;
    deps.chat.cancel();
  }, delai);
  try {
    await deps.avantTour?.();
    if (demande.nouvelle) await deps.nouvelleDiscussion();
    const lieu = demande.lieu === 'enceinte' ? ({ kind: 'enceinte', name: 'Essai' } as const) : ({ kind: demande.lieu ?? 'fenetre' } as const);
    await deps.chat.send(sender, {
      conversationId: demande.nouvelle ? null : conversation,
      text: demande.texte ?? '',
      source: demande.voix ? 'voice' : 'text',
      place: lieu,
      ...(demande.photo ? { attachments: [{ name: basename(demande.photo), mime: 'image/*', dataBase64: await readFile(demande.photo, 'base64') }] } : {}),
    });
  } catch (error) {
    tour.erreur = error instanceof Error ? error.message : String(error);
  } finally {
    clearTimeout(minuteur);
    arreter();
  }
  if (trop) tour.erreur = `Pas fini en ${Math.round(delai / 1000)} s : tour arrêté.`;
  tour.reponse = (fini || tour.reponse).trim();
  tour.dureeMs = now() - debut;
  tour.ok = !tour.erreur && tour.reponse !== '';
  return tour;
}

/** Nom du tube : un par dossier d'essai (celui du code et l'installé ne se mélangent pas). */
export function cheminPorte(racine: string): string {
  const nom = `jarvis-essai-${createHash('sha256').update(racine.toLowerCase()).digest('hex').slice(0, 12)}`;
  return process.platform === 'win32' ? `\\\\.\\pipe\\${nom}` : join('/tmp', `${nom}.sock`);
}

export const FICHIER_PORTE = 'porte.json';

function memeJeton(donne: unknown, attendu: string): boolean {
  if (typeof donne !== 'string' || donne.length !== attendu.length) return false;
  return timingSafeEqual(Buffer.from(donne), Buffer.from(attendu));
}

export class PorteEssai {
  private serveur: Server | null = null;
  private conversation: string | null = null;
  private occupe = false;
  private dernier = Date.now();
  private readonly jeton = randomBytes(24).toString('hex');

  constructor(
    private readonly racine: string,
    private readonly deps: PorteDeps,
  ) {}

  /** Depuis combien de temps personne n'a parlé ; 0 pendant un tour. */
  silenceMs(): number {
    return this.occupe ? 0 : Date.now() - this.dernier;
  }

  async ouvrir(): Promise<void> {
    const chemin = cheminPorte(this.racine);
    if (process.platform !== 'win32') rmSync(chemin, { force: true });
    const serveur = createServer((socket) => this.accueillir(socket));
    await new Promise<void>((ok, ko) => {
      serveur.once('error', ko);
      serveur.listen(chemin, ok);
    });
    this.serveur = serveur;
    // Écrit en dernier : dès que ce fichier est là, Jarvis répond.
    writeFileSync(join(this.racine, FICHIER_PORTE), JSON.stringify({ chemin, jeton: this.jeton, pid: process.pid }), { mode: 0o600 });
  }

  fermer(): void {
    this.serveur?.close();
    this.serveur = null;
    rmSync(join(this.racine, FICHIER_PORTE), { force: true });
  }

  private accueillir(socket: Socket): void {
    let recu = '';
    socket.setEncoding('utf8');
    socket.on('error', () => undefined);
    socket.on('data', (morceau: string) => {
      recu += morceau;
      if (recu.length > 1_000_000) return void socket.destroy();
      const fin = recu.indexOf('\n');
      if (fin < 0) return;
      const ligne = recu.slice(0, fin);
      recu = '';
      void this.repondre(ligne).then((reponse) => socket.end(`${JSON.stringify(reponse)}\n`));
    });
  }

  private async repondre(ligne: string): Promise<unknown> {
    let demande: DemandeEssai;
    try {
      demande = JSON.parse(ligne) as DemandeEssai;
    } catch {
      return { ok: false, erreur: 'Demande illisible.' };
    }
    if (!memeJeton(demande?.jeton, this.jeton)) return { ok: false, erreur: 'Jeton refusé.' };
    if (demande.type === 'etat') return { ok: true, occupe: this.occupe, conversation: this.conversation, ...this.deps.etat() };
    if (demande.type === 'fin') {
      setTimeout(() => this.deps.quitter(), 50);
      return { ok: true };
    }
    if (demande.type !== 'dire' || !demande.texte?.trim()) return { ok: false, erreur: 'Demande inconnue ou vide.' };
    if (this.occupe) return { ok: false, erreur: 'Un tour est déjà en cours.' };
    this.occupe = true;
    try {
      const tour = await jouerTour(this.deps, demande, this.conversation);
      this.conversation = tour.conversation;
      return tour;
    } finally {
      this.occupe = false;
      this.dernier = Date.now();
    }
  }
}
