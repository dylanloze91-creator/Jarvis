/**
 * Le lien direct avec VX (`docs/specs/jarvis-et-vx.md`) : un canal nommé de Windows que VX ouvre. Son adresse et
 * sa clé sont dans le dossier partagé. Une connexion par demande, une ligne JSON par message. Tant que VX n'a pas
 * dit `pret`, rien n'est demandé : l'appelant passe alors par les fichiers, sans risque de demander deux fois.
 */
import { readFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { isAbsolute, join } from 'node:path';
import { lireReponseVx, type ReponseVx } from '@jarvis/core';

export const FICHIER_LIEN = 'vx-lien.json';
/** VX répond tout de suite ou pas du tout : au-delà, les fichiers. */
const POIGNEE_MS = 2000;
/** Bien plus qu'une réponse de VX. */
const LIGNE_MAX = 200_000;

export interface LienDirect {
  /** Faux : le lien s'est coupé avant, rien n'est parti. */
  envoyer: (demande: { id: string; texte: string; jusqua: string }) => boolean;
  /** VX a dit qu'il tient la demande. Lien coupé sans cela : on ne sait pas. */
  prise: () => boolean;
  /** Ce que VX a répondu, gardé jusqu'à `lue()`. */
  reponse: () => ReponseVx | null;
  /** Dit à VX que la réponse est arrivée. Sans cela, il la laisse dans un fichier. */
  lue: () => void;
  /** Se résout à la réponse, ou quand le lien se coupe. */
  fini: Promise<void>;
  fermer: () => void;
}

/** Jamais une adresse d'un autre PC (`\\serveur\pipe\…`). */
const canalPermis = (canal: string): boolean => (process.platform === 'win32' ? /^\\\\\.\\pipe\\vx-jarvis-[\w-]{1,64}$/.test(canal) : isAbsolute(canal) && /\/vx-jarvis-[\w-]{1,64}\.sock$/.test(canal));

async function lireCarte(dossier: string, pid: number): Promise<{ canal: string; cle: string } | null> {
  try {
    const lu = JSON.parse(await readFile(join(dossier, FICHIER_LIEN), 'utf8')) as Record<string, unknown> | null;
    if (lu?.version !== 1 || lu.pid !== pid || typeof lu.canal !== 'string' || typeof lu.cle !== 'string') return null;
    return canalPermis(lu.canal) ? { canal: lu.canal, cle: lu.cle } : null;
  } catch {
    return null;
  }
}

/** `null` : pas de lien (VX d'avant, clé refusée, VX occupé). `pid` : le VX dont on vient de lire l'état. */
export async function ouvrirLien(dossier: string, pid: number, avancement: (texte: string) => void, signal: AbortSignal, poigneeMs = POIGNEE_MS): Promise<LienDirect | null> {
  const carte = await lireCarte(dossier, pid);
  if (!carte || signal.aborted) return null;
  return new Promise((rendre) => {
    const canal = connect(carte.canal);
    canal.setEncoding('utf8');
    let pret = false;
    let prise = false;
    let reponse: ReponseVx | null = null;
    let finir: () => void = () => undefined;
    const fini = new Promise<void>((resolve) => (finir = resolve));
    const fermer = (): void => {
      // L'accusé part d'abord ; VX ferme ensuite.
      if (canal.writableEnded) setTimeout(() => canal.destroy(), 1000).unref();
      else canal.destroy();
    };
    const dire = (message: object): void => {
      if (canal.writable) canal.write(`${JSON.stringify(message)}\n`);
    };
    const trop = setTimeout(fermer, poigneeMs);
    signal.addEventListener('abort', surArret, { once: true });
    function surArret(): void {
      if (!pret) fermer();
    }

    const ligne = (texte: string): void => {
      let lu: Record<string, unknown> | null;
      try {
        lu = JSON.parse(texte) as Record<string, unknown> | null;
      } catch {
        return fermer();
      }
      if (!pret) {
        if (lu?.pret !== true) return fermer();
        pret = true;
        clearTimeout(trop);
        rendre({
          envoyer: (demande) => {
            const ouvert = canal.writable;
            dire({ version: 1, ...demande });
            return ouvert;
          },
          prise: () => prise,
          reponse: () => reponse,
          lue: () => void (canal.writable && canal.end(`${JSON.stringify({ recue: true })}\n`)),
          fini,
          fermer,
        });
      } else if (lu?.prise === true) {
        prise = true;
      } else if (typeof lu?.avancement === 'string') {
        prise = true;
        if (!reponse) avancement(lu.avancement.trim().slice(0, 300));
      } else {
        reponse ??= lireReponseVx(texte);
        if (reponse) finir();
      }
    };

    let reste = '';
    canal.on('connect', () => dire({ version: 1, cle: carte.cle }));
    canal.on('data', (morceau: string) => {
      const lignes = (reste + morceau).split('\n');
      reste = lignes.pop()!;
      lignes.forEach(ligne);
      if (reste.length > LIGNE_MAX) fermer();
    });
    canal.on('error', () => undefined);
    canal.on('close', () => {
      clearTimeout(trop);
      signal.removeEventListener('abort', surArret);
      finir();
      rendre(null);
    });
  });
}
