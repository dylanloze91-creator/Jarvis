/**
 * Les dépenses rangées (carte 15f) : ce qui est gardé, les totaux, le tableau. Pur, en centimes entiers. Rien n'est effacé
 * pour de bon : une dépense annulée reste, avec sa photo.
 */
import { z } from 'zod';
import { moisDe, type PeriodeCommandes } from '../commandes/commandes.js';
import { direEuros } from '../commandes/montant.js';
import { plainOf } from '../pensebete/phrase.js';

const contenu = {
  fournisseur: z.string().min(1).max(120),
  /** Le jour du ticket. */
  date: z.number(),
  total: z.number().int().min(1),
  /** `null` : inconnue ; 0 : il n'y en a pas. */
  tva: z.number().int().min(0).nullable(),
  etat: z.enum(['rangee', 'annulee']),
};
export const depenseSchema = z.object({
  ...contenu,
  id: z.string().regex(/^[0-9a-f]{12}$/),
  rangeeLe: z.number(),
  /** Le total a été retrouvé par un calcul sur le ticket. */
  prouve: z.boolean(),
  /** Le fichier de la photo, dans le dossier `photos`. */
  photo: z.string().regex(/^[0-9a-f]{12}\.(?:jpg|png)$/),
  /** SHA-256 de la photo : le même fichier envoyé deux fois se reconnaît. */
  empreinte: z.string().regex(/^[0-9a-f]{64}$/),
  avant: z.array(z.object({ ...contenu, jusqua: z.number() })).max(200),
});
export type Depense = z.infer<typeof depenseSchema>;
export const carnetDepensesSchema = z.object({ version: z.literal(1), depenses: z.array(depenseSchema) });
export type CarnetDepenses = z.infer<typeof carnetDepensesSchema>;

export function changerDepense(one: Depense, change: Partial<Pick<Depense, 'fournisseur' | 'date' | 'total' | 'tva' | 'etat' | 'prouve'>>, now: number): Depense {
  const { fournisseur, date, total, tva, etat } = one;
  return { ...one, ...change, avant: [...one.avant, { fournisseur, date, total, tva, etat, jusqua: now }].slice(-200) };
}

const memeJour = (a: number, b: number): boolean => new Date(a).toDateString() === new Date(b).toDateString();

/** Le même ticket repris en photo : même jour, même montant. Deux vrais tickets pareils existent : Jarvis demande. */
export function doublonDe(depenses: readonly Depense[], neuve: { date: number | null; total: number | null }): Depense | undefined {
  return depenses.find((one) => one.etat === 'rangee' && one.total === neuve.total && neuve.date !== null && memeJour(one.date, neuve.date));
}

export interface BilanDepenses {
  centimes: number;
  nombre: number;
  tva: number;
  sansTva: number;
}

/** Le jour du ticket compte, pas celui où il a été rangé. */
export function bilanDepenses(depenses: readonly Depense[], periode: PeriodeCommandes): BilanDepenses {
  const out: BilanDepenses = { centimes: 0, nombre: 0, tva: 0, sansTva: 0 };
  for (const one of depenses) {
    if (one.etat === 'annulee' || one.date < periode.de || one.date >= periode.a) continue;
    out.centimes += one.total;
    out.nombre += 1;
    if (one.tva === null) out.sansTva += 1;
    else out.tva += one.tva;
  }
  return out;
}

const debut = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export function direBilanDepenses({ centimes, nombre, tva, sansTva }: BilanDepenses, nom: string): string {
  if (!nombre) return `Aucune dépense rangée ${nom}.`;
  const taxe = tva || !sansTva ? `, dont ${direEuros(tva)} de TVA` : '';
  const oubli = sansTva ? ` TVA inconnue pour ${sansTva === nombre ? (nombre > 1 ? 'toutes' : 'elle') : sansTva}.` : '';
  return `${debut(nom)} : ${direEuros(centimes)} de dépenses, en ${nombre} ticket${nombre > 1 ? 's' : ''}${taxe}.${oubli}`;
}

/** Ce qui rentre, ce qui sort. */
export function direSolde(ventes: { centimes: number; sansPrix: number }, sorties: BilanDepenses, nom: string): string {
  const reste = ventes.centimes - sorties.centimes;
  const oubli = ventes.sansPrix ? ` Sans compter ${ventes.sansPrix} commande${ventes.sansPrix > 1 ? 's' : ''} dont le prix manque.` : '';
  return `${debut(nom)} : ${direEuros(ventes.centimes)} de ventes notées, ${direEuros(sorties.centimes)} de dépenses rangées. ${reste < 0 ? `Il manque ${direEuros(-reste)}` : `Il reste ${direEuros(reste)}`}.${oubli} C’est ton carnet, pas une comptabilité officielle.`;
}

/** Celles d'un fournisseur, la dernière rangée d'abord. */
export function chercherDepenses(depenses: readonly Depense[], mots: string, etat: Depense['etat']): Depense[] {
  const voulu = plainOf(mots);
  return depenses.filter((one) => one.etat === etat && (!voulu || ` ${plainOf(one.fournisseur)} `.includes(` ${voulu} `))).reverse();
}

export type PeriodeDite = { ecart: number } | { mois: number } | 'jour' | 'semaine' | 'annee';

export function periodeDepenses(dite: PeriodeDite, now: number): PeriodeCommandes {
  const date = new Date(now);
  if (dite === 'annee') return { de: new Date(date.getFullYear(), 0, 1).getTime(), a: new Date(date.getFullYear() + 1, 0, 1).getTime(), nom: 'cette année' };
  if (dite === 'jour' || dite === 'semaine') {
    const recul = dite === 'jour' ? 0 : (date.getDay() + 6) % 7;
    return { de: new Date(date.getFullYear(), date.getMonth(), date.getDate() - recul).getTime(), a: now + 1, nom: dite === 'jour' ? 'aujourd’hui' : 'cette semaine' };
  }
  if ('ecart' in dite) return moisDe(date.getFullYear(), date.getMonth() + dite.ecart, now);
  return moisDe(date.getFullYear() - (dite.mois > date.getMonth() ? 1 : 0), dite.mois, now);
}

/** Une ligne par dépense, qui s'ouvre dans Excel en français. */
export function tableauDepenses(depenses: readonly Depense[]): string {
  // Une cellule qui commence par « = » serait une formule : un texte lu sur une photo reste un texte.
  const texte = (value: string): string => {
    const sur = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[;"\r\n]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
  };
  const deux = (value: number): string => String(value).padStart(2, '0');
  const euros = (centimes: number): string => `${Math.floor(centimes / 100)},${deux(centimes % 100)}`;
  const rangs = [...depenses]
    .sort((a, b) => a.date - b.date)
    .map((one) => {
      const jour = new Date(one.date);
      // Annulée : visible, mais la somme de la colonne reste juste.
      const compte = one.etat === 'rangee';
      return [
        `${deux(jour.getDate())}/${deux(jour.getMonth() + 1)}/${jour.getFullYear()}`, one.fournisseur,
        compte && one.tva !== null ? euros(one.total - one.tva) : '', compte && one.tva !== null ? euros(one.tva) : '', compte ? euros(one.total) : '',
        one.prouve ? 'oui' : 'non', compte ? 'rangée' : 'annulée', one.photo,
      ].map(texte).join(';');
    });
  return `\uFEFF${['Date;Fournisseur;Hors taxes;TVA;Total;Compte vérifié;État;Photo', ...rangs].join('\r\n')}\r\n`;
}
