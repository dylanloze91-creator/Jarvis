/**
 * Où en est VX, dit en français à partir des fichiers qu'il écrit (`docs/specs/jarvis-et-vx.md`). Pur.
 * Rien n'est deviné : un avancement ne se dit que si VX l'a mesuré.
 */
import { sayMoment } from '../pensebete/temps.js';

/** Au-delà, un état qui n'est plus renouvelé vient d'un VX fermé. */
export const VX_STATE_MAX_MS = 60_000;
/** La fin d'un montage automatique ne se raconte pas des jours après. */
const AUTO_END_KEPT_MS = 12 * 60 * 60_000;

export interface EtatVx {
  pid: number;
  /** Quand il a été écrit, en millisecondes. */
  a: number;
  projet: string | null;
  etape: string | null;
  avancement: number | null;
  demande: boolean;
  dureeS: number | null;
  plans: number | null;
  fin: { etat: 'fini' | 'rate'; a: number } | null;
}

/** `null` : illisible, ou d'une autre version. */
export function lireEtatVx(contenu: string): EtatVx | null {
  let lu: Record<string, unknown> | null;
  try {
    lu = JSON.parse(contenu) as Record<string, unknown> | null;
  } catch {
    return null;
  }
  const a = Date.parse(String(lu?.a));
  if (lu?.version !== 1 || !Number.isInteger(lu.pid) || (lu.pid as number) <= 0 || !Number.isFinite(a)) return null;
  const mot = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 200) : null);
  const nombre = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null);
  const fin = lu.fin as { etat?: unknown; a?: unknown } | null | undefined;
  const finA = Date.parse(String(fin?.a));
  const part = nombre(lu.avancement);
  return {
    pid: lu.pid as number,
    a,
    projet: mot(lu.projet),
    etape: mot(lu.etape),
    avancement: part !== null && part <= 1 ? part : null,
    demande: lu.demande === true,
    dureeS: nombre(lu.dureeS),
    plans: nombre(lu.plans),
    fin: (fin?.etat === 'fini' || fin?.etat === 'rate') && Number.isFinite(finA) ? { etat: fin.etat, a: finA } : null,
  };
}

export interface VueVx {
  /** L'application. `null` : fermée. */
  app: EtatVx | null;
  /** Le montage automatique (`Monter.bat`), un programme à part. `null` : jamais vu. */
  auto: { etat: EtatVx; tourne: boolean } | null;
}

/** Sans projet ni détail venu des fichiers : ce qui se dit ailleurs que dans la fenêtre du PC. */
export interface CommentDire {
  maintenant: Date;
  detail: boolean;
  /** VX n'a jamais écrit depuis le démarrage de Jarvis : sa case n'est peut-être pas cochée. */
  jamaisVu?: boolean;
}

export const vxFerme = (jamaisVu = false): string =>
  jamaisVu ? 'VX est fermé, ou sa case « Travailler avec Jarvis » n’est pas cochée.' : 'VX est fermé.';

const compte = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

function duree(secondes: number): string {
  const s = Math.round(secondes);
  if (s < 60) return compte(s, 'seconde');
  return `${compte(Math.floor(s / 60), 'minute')}${s % 60 ? ` ${s % 60}` : ''}`;
}

export function vxOuvert(vue: VueVx, comment: CommentDire): string {
  if (!vue.app) return [vxFerme(comment.jamaisVu), autoEnCours(vue, comment)].filter(Boolean).join(' ').replace(/^VX est fermé/, 'Non, VX est fermé');
  if (!vue.app.projet) return 'Oui, VX est ouvert, sans montage dedans.';
  return comment.detail ? `Oui, VX est ouvert sur « ${vue.app.projet} ».` : 'Oui, VX est ouvert, avec un montage dedans.';
}

function autoEnCours({ auto }: VueVx, { detail }: CommentDire): string {
  if (!auto?.tourne || auto.etat.fin) return '';
  return `Un montage automatique est en cours${detail && auto.etat.etape ? ` : ${auto.etat.etape}` : ''}.`;
}

function autoFini({ auto }: VueVx, { maintenant }: CommentDire): string {
  if (!auto) return '';
  const { etat, tourne } = auto;
  const quand = etat.fin?.a ?? etat.a;
  if ((tourne && !etat.fin) || maintenant.getTime() - quand > AUTO_END_KEPT_MS) return '';
  const heure = sayMoment(new Date(quand), maintenant);
  if (!etat.fin) return `Le dernier montage automatique s’est arrêté avant la fin, ${heure}.`;
  if (etat.fin.etat === 'rate') return `Le dernier montage automatique a raté, ${heure}.`;
  return `Le dernier montage automatique est fini, ${heure}${etat.dureeS ? ` : une vidéo de ${duree(etat.dureeS)}` : ''}.`;
}

/** « Où en est mon montage ? » */
export function ouEnEstVx(vue: VueVx, comment: CommentDire): string {
  const { app } = vue;
  const phrases = [autoEnCours(vue, comment)];
  if (!app) phrases.push(vxFerme(comment.jamaisVu));
  else if (!app.projet) phrases.push('VX est ouvert, sans montage dedans.');
  else {
    phrases.push(comment.detail ? `VX est ouvert sur « ${app.projet} ».` : 'VX est ouvert, avec un montage dedans.');
    if (app.etape) phrases.push(`En ce moment : ${app.etape}${app.avancement === null ? '' : `, ${Math.round(app.avancement * 100)} %`}.`);
    if (app.demande) phrases.push('Il travaille sur une demande de la discussion.');
    if (!app.etape && !app.demande) phrases.push('Rien n’est en cours.');
    if (app.plans && app.dureeS) phrases.push(`Le montage fait ${duree(app.dureeS)}, en ${compte(app.plans, 'plan')}.`);
    if (app.fin && !app.etape?.startsWith('export')) {
      const heure = sayMoment(new Date(app.fin.a), comment.maintenant);
      phrases.push(app.fin.etat === 'fini' ? `Dernier export fini ${heure}.` : `Le dernier export a raté, ${heure}.`);
    }
  }
  phrases.push(autoFini(vue, comment));
  return phrases.filter(Boolean).join(' ');
}

export interface ReponseVx {
  etat: 'fait' | 'question' | 'reponse' | 'echec' | 'refus';
  texte: string;
}

export function lireReponseVx(contenu: string): ReponseVx | null {
  try {
    const lu = JSON.parse(contenu) as { version?: unknown; etat?: unknown; texte?: unknown } | null;
    const etats: readonly unknown[] = ['fait', 'question', 'reponse', 'echec', 'refus'];
    if (lu?.version !== 1 || !etats.includes(lu.etat) || typeof lu.texte !== 'string') return null;
    return { etat: lu.etat as ReponseVx['etat'], texte: lu.texte.trim() };
  } catch {
    return null;
  }
}

/** « C'est fait » seulement quand VX l'a dit. */
export function direReponseVx({ etat, texte }: ReponseVx): string {
  if (etat === 'fait') return `C’est fait dans VX${texte ? ` : ${texte}` : '.'}`;
  if (etat === 'question') return `VX demande : ${texte} Réponds-lui avec « dis à VX… ».`;
  if (etat === 'reponse') return `VX répond : ${texte}`;
  return `VX ne l’a pas fait${texte ? ` : ${texte}` : '.'}`;
}
