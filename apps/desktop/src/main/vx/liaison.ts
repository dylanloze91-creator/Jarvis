/**
 * Jarvis lit où en est VX et lui transmet une demande (`docs/specs/jarvis-et-vx.md`) : de petits fichiers
 * dans le dossier partagé, écrits à côté puis renommés, et pour une demande le lien direct (`lienDirect.ts`)
 * quand VX l'a ouvert. Règles seules, Qwen 4 n'est jamais tenu ici : VX en
 * a besoin pour répondre. Ce que VX écrit reste dans ce dossier et dans la réponse privée de la discussion.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { direReponseVx, lireEtatVx, lireReponseVx, ouEnEstVx, VX_REQUEST_MAX, VX_STATE_MAX_MS, vxFerme, vxOuvert, type EtatVx, type ReponseVx, type VueVx } from '@jarvis/core';
import { ouvrirLien, type LienDirect } from './lienDirect.js';
import { programmeVivant } from './tourTete.js';

export const FICHIER_ETAT = 'vx-etat.json';
export const FICHIER_MONTAGE_AUTO = 'vx-montage.json';
/** Une demande ne vaut que dix minutes, et Jarvis n'attend pas plus. */
export const DEMANDE_MAX_MS = 10 * 60_000;
/** VX rouvre un fichier pendant qu'on le lit : un seul raté ne veut pas dire « fermé ». */
const ABSENCES = 3;
/** Lien coupé sans que VX ait dit tenir la demande : le temps d'une réponse déjà en route, pas dix minutes. */
const SANS_PRISE_MS = 10_000;

export interface LiaisonVxDeps {
  dossier: () => string;
  /** Le réglage `vx.enabled`. */
  active: () => boolean;
  vivant?: (pid: number) => boolean;
  maintenant?: () => number;
  /** Essais. */
  toutesLesMs?: number;
  etatToutesLesMs?: number;
  demandeMaxMs?: number;
  sansPriseMs?: number;
}

export interface AttenteVx {
  signal: AbortSignal;
  /** Une phrase plus récente a remplacé ce tour : la demande reste chez VX, sa réponse se lira plus tard. */
  remplace: () => boolean;
  avancement: (message: string) => void;
}

/** `question` : VX attend une réponse ; `rate` : pas fait, ou on ne sait pas. */
export interface RetourVx {
  etat: 'fait' | 'question' | 'reponse' | 'rate';
  texte: string;
}

const rate = (dit: string): RetourVx => ({ etat: 'rate', texte: dit });
const rendre = (reponse: ReponseVx): RetourVx => ({ etat: reponse.etat === 'refus' || reponse.etat === 'echec' ? 'rate' : reponse.etat, texte: direReponseVx(reponse) });
const attendre = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class LiaisonVx {
  private vu = false;
  /** Demandes prises par VX dont personne n'a lu la réponse. */
  private readonly enSuspens = new Set<string>();

  constructor(private readonly deps: LiaisonVxDeps) {}

  active(): boolean {
    return this.deps.active();
  }

  /** « VX est ouvert ? » et « où en est mon montage ? ». `detail` : dans la fenêtre du PC. */
  async question(quoi: 'ouvert' | 'etat', detail: boolean): Promise<string> {
    const vue = await this.vue();
    const comment = { maintenant: new Date(this.maintenant()), detail, jamaisVu: !this.vu };
    if (quoi === 'ouvert') return vxOuvert(vue, comment);
    return [ouEnEstVx(vue, comment), ...(detail ? await this.reponsesOubliees() : [])].join(' ');
  }

  /** Passe la demande par le lien direct, sinon par un fichier, et rapporte la réponse de VX. « Fait » seulement si VX l'a dit. */
  async demander(texte: string, attente: AttenteVx): Promise<RetourVx> {
    if (!texte.trim()) return rate('Qu’est-ce que je dis à VX ? Par exemple : « dis à VX de raccourcir l’intro ».');
    if (texte.length > VX_REQUEST_MAX) return rate('C’est trop long pour VX : redis-le plus court.');
    const depart = await this.app();
    if (!depart) return rate(`${vxFerme(!this.vu)} Je ne lui ai rien transmis.`);
    if (!depart.projet) return rate('Aucun montage n’est ouvert dans VX. Je ne lui ai rien transmis.');
    if (attente.signal.aborted) return rate('Arrêté : je n’ai rien transmis à VX.');

    const lien = await ouvrirLien(this.deps.dossier(), depart.pid, (message) => attente.avancement(message ? `VX : ${message}` : 'VX réfléchit…'), attente.signal);
    if (attente.signal.aborted) {
      lien?.fermer();
      return rate('Arrêté : je n’ai rien transmis à VX.');
    }
    try {
      return await this.transmettre(texte.trim(), attente, depart, lien);
    } finally {
      // Une réponse pas encore lue ira dans un fichier.
      lien?.fermer();
    }
  }

  private async transmettre(texte: string, attente: AttenteVx, depart: EtatVx, ouvert: LienDirect | null): Promise<RetourVx> {
    const id = randomUUID();
    const fichier = join(this.deps.dossier(), 'demandes', `${id}.json`);
    const depose = Date.now();
    const max = this.deps.demandeMaxMs ?? DEMANDE_MAX_MS;
    const jusqua = new Date(depose + max).toISOString();
    const lien = ouvert?.envoyer({ id, texte, jusqua }) ? ouvert : null;
    if (!lien) {
      try {
        await mkdir(join(this.deps.dossier(), 'demandes'), { recursive: true });
        await writeFile(`${fichier}.tmp`, JSON.stringify({ version: 1, texte, jusqua }));
        await rename(`${fichier}.tmp`, fichier);
      } catch {
        await rm(`${fichier}.tmp`, { force: true }).catch(() => undefined);
        return rate('Je n’ai pas pu écrire dans le dossier partagé avec VX : la demande n’est pas partie.');
      }
    }
    attente.avancement('Demande transmise à VX, j’attends sa réponse…');
    // Une fois partie par le lien, la demande est à VX : elle n'est jamais redéposée, ni dite « retirée ».
    const retirer = async (): Promise<boolean> => !lien && (await this.retirer(fichier));
    const lire = async (): Promise<ReponseVx | null> => {
      const directe = lien?.reponse() ?? null;
      if (directe) lien!.lue();
      return directe ?? (await this.reponse(id));
    };
    let coupe = !lien;
    let coupeA = 0;
    void lien?.fini.then(() => {
      coupe = true;
      coupeA = Date.now();
    });

    const prise = (): boolean => !lien || lien.prise();
    let absences = 0;
    let etatLu = depose;
    for (;;) {
      const reponse = await lire();
      if (reponse) return rendre(reponse);
      if (attente.signal.aborted) {
        if (attente.remplace()) {
          this.enSuspens.add(id);
          return rate('Demande laissée à VX. Pour savoir ce qu’il a répondu, demande-moi où en est ton montage.');
        }
        if (await retirer()) return rate('Arrêté : VX n’avait pas encore pris la demande, je l’ai retirée.');
        this.enSuspens.add(id);
        return rate(`Je n’attends plus, mais ${prise() ? 'VX avait déjà pris la demande' : 'la demande est partie, et je ne sais pas si VX l’a prise'}. Pour l’arrêter aussi, clique sur « Arrêter » dans VX.`);
      }
      if (Date.now() - depose >= max) {
        if (await retirer()) return rate('VX n’a pas pris la demande : je l’ai retirée, rien n’a changé.');
        this.enSuspens.add(id);
        return rate(`${prise() ? 'VX a pris la demande, mais il n’a pas encore répondu' : 'VX n’a pas dit s’il a pris la demande'}. Je ne sais pas si c’est fait : regarde dans VX.`);
      }
      if (lien && coupeA && !lien.prise() && Date.now() - coupeA >= (this.deps.sansPriseMs ?? SANS_PRISE_MS)) {
        // Jamais redemandée toute seule : VX la fait peut-être.
        this.enSuspens.add(id);
        return rate('Le lien avec VX s’est coupé juste après ta demande. Je ne sais pas s’il la fait : regarde ton montage avant de me la redemander.');
      }
      if (Date.now() - etatLu >= (this.deps.etatToutesLesMs ?? 2000)) {
        etatLu = Date.now();
        const app = await this.app();
        absences = app ? 0 : absences + 1;
        if (absences >= ABSENCES || (app && app.pid !== depart.pid)) {
          if (await retirer()) return rate('VX s’est fermé avant de prendre la demande : rien n’a changé.');
          const derniere = await lire();
          if (derniere) return rendre(derniere);
          return rate('VX s’est fermé avant de répondre. Je ne sais pas si c’est fait : regarde ton montage en le rouvrant.');
        }
      }
      const pause = attendre(this.deps.toutesLesMs ?? 300);
      await (coupe ? pause : Promise.race([pause, lien!.fini]));
    }
  }

  private maintenant(): number {
    return (this.deps.maintenant ?? Date.now)();
  }

  private async lire(nom: string): Promise<EtatVx | null> {
    return lireEtatVx(await readFile(join(this.deps.dossier(), nom), 'utf8').catch(() => ''));
  }

  private tourne(etat: EtatVx): boolean {
    return Math.abs(this.maintenant() - etat.a) < VX_STATE_MAX_MS && (this.deps.vivant ?? programmeVivant)(etat.pid);
  }

  /** L'application ouverte, ou `null`. */
  private async app(): Promise<EtatVx | null> {
    const etat = await this.lire(FICHIER_ETAT);
    if (etat) this.vu = true;
    return etat && this.tourne(etat) ? etat : null;
  }

  private async vue(): Promise<VueVx> {
    const [app, auto] = await Promise.all([this.app(), this.lire(FICHIER_MONTAGE_AUTO)]);
    if (auto) this.vu = true;
    return { app, auto: auto && { etat: auto, tourne: this.tourne(auto) } };
  }

  /** Vrai : la demande était encore là, VX ne la fera pas. */
  private async retirer(fichier: string): Promise<boolean> {
    return rm(fichier, { maxRetries: 3 }).then(
      () => true,
      () => false,
    );
  }

  private async reponse(id: string): Promise<ReponseVx | null> {
    const fichier = join(this.deps.dossier(), 'reponses', `${id}.json`);
    const lue = lireReponseVx(await readFile(fichier, 'utf8').catch(() => ''));
    if (lue) await rm(fichier, { force: true, maxRetries: 3 }).catch(() => undefined);
    return lue;
  }

  /** Ce que VX a répondu pendant que l'utilisateur parlait d'autre chose. */
  private async reponsesOubliees(): Promise<string[]> {
    const dites: string[] = [];
    for (const id of this.enSuspens) {
      const reponse = await this.reponse(id);
      if (!reponse) continue;
      this.enSuspens.delete(id);
      dites.push(`Pour ta demande d’avant : ${direReponseVx(reponse)}`);
    }
    return dites;
  }
}
