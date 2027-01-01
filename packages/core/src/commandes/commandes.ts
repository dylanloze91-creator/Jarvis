/**
 * Les commandes de l'utilisateur (carte 15b) : ce qui est gardé, les totaux, le tableau. Pur, en centimes entiers.
 *
 * Rien n'est effacé pour de bon : une commande annulée reste, et chaque correction garde la version d'avant.
 */
import { z } from 'zod';
import { matchScore } from '../pensebete/taches.js';
import { plainOf } from '../pensebete/phrase.js';
import { sayClock, sayDay } from '../pensebete/temps.js';
import { direEuros } from './montant.js';

const ligneSchema = z.object({
  quantite: z.number().int().min(1).max(100_000),
  quoi: z.string().min(1).max(200),
  /** `lot` : pour toute la ligne ; `chacun` : pour une pièce ; `null` : le prix n'est pas dit. */
  prix: z.object({ centimes: z.number().int().min(0), sorte: z.enum(['lot', 'chacun']) }).nullable(),
});
export type LigneCommande = z.infer<typeof ligneSchema>;

const contenuSchema = z.object({
  lignes: z.array(ligneSchema).min(1).max(20),
  /** Un prix donné pour toute la commande ; il remplace ceux des lignes. */
  total: z.number().int().min(0).nullable(),
  client: z.string().min(1).max(120).nullable(),
  /** Jour de livraison, heure du PC ; `heure` : elle a été dite. */
  livraison: z.object({ at: z.number(), heure: z.boolean() }).nullable(),
});
export type ContenuCommande = z.infer<typeof contenuSchema>;

export const commandeSchema = contenuSchema.extend({
  id: z.string().min(1).max(40),
  priseLe: z.number(),
  etat: z.enum(['prise', 'livree', 'annulee']),
  /** Les mots dits. */
  dit: z.string().max(1_000),
  rappel: z.string().max(40).nullable(),
  avant: z.array(contenuSchema.extend({ etat: z.enum(['prise', 'livree', 'annulee']), jusqua: z.number() })).max(200),
  /** La discussion où elle a été dite ou changée en dernier, et quand : une correction peut y revenir plus tard. */
  discussion: z.object({ id: z.string().max(200), le: z.number() }).optional(),
});
export type Commande = z.infer<typeof commandeSchema>;
export const carnetCommandesSchema = z.object({ version: z.literal(1), commandes: z.array(commandeSchema) });
export type CarnetCommandes = z.infer<typeof carnetCommandesSchema>;

/** `null` : il manque un prix, rien n'est deviné. */
export function totalCommande(commande: ContenuCommande): number | null {
  if (commande.total !== null) return commande.total;
  let somme = 0;
  for (const { quantite, prix } of commande.lignes) {
    if (!prix) return null;
    somme += prix.sorte === 'chacun' ? prix.centimes * quantite : prix.centimes;
  }
  return somme;
}

/** Change une commande en gardant la version d'avant. */
export function changerCommande(commande: Commande, change: Partial<ContenuCommande & Pick<Commande, 'etat' | 'rappel' | 'discussion'>>, now: number): Commande {
  const { lignes, total, client, livraison, etat } = commande;
  return { ...commande, ...change, avant: [...commande.avant, { lignes, total, client, livraison, etat, jusqua: now }].slice(-200) };
}

const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;

export function direLignes(lignes: readonly LigneCommande[]): string {
  const dites = lignes.map((ligne) => {
    const prix = !ligne.prix ? '' : ligne.prix.sorte === 'chacun' ? ` à ${direEuros(ligne.prix.centimes)} pièce` : lignes.length > 1 ? ` (${direEuros(ligne.prix.centimes)}${ligne.quantite > 1 ? ' en tout' : ''})` : '';
    return `${ligne.quantite} ${ligne.quoi}${prix}`;
  });
  return dites.length > 1 ? `${dites.slice(0, -1).join(', ')} et ${dites.at(-1)}` : dites[0]!;
}

/** « vendredi 2 janvier », « demain, vendredi 2 janvier » : le nombre du jour est toujours dit, pour qu'une erreur s'entende. */
export function direJourLivraison(at: number, now: number): string {
  const date = new Date(at);
  const entier = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(date.getFullYear() !== new Date(now).getFullYear() && date.getTime() - now > 300 * 86_400_000 ? { year: 'numeric' } : {}) }).replace(/ 1 /, ' 1er ');
  const court = sayDay(date, new Date(now));
  return ["aujourd'hui", 'demain', 'hier'].includes(court) ? `${court.replace("'", '’')}, ${entier}` : entier;
}

/** « 2 bandeaux pour Camille, 30 € en tout, à livrer vendredi 2 janvier ». */
export function direCommande(commande: ContenuCommande, now: number): string {
  const total = totalCommande(commande);
  const seule = commande.lignes.length === 1 ? commande.lignes[0]! : null;
  const prix = total === null ? 'prix pas encore donné' : seule && seule.quantite === 1 ? direEuros(total) : `${direEuros(total)} en tout`;
  const jour = commande.livraison ? `, à livrer ${direJourLivraison(commande.livraison.at, now)}${commande.livraison.heure ? ` à ${sayClock(new Date(commande.livraison.at))}` : ''}` : '';
  return `${direLignes(commande.lignes)}${commande.client ? ` pour ${commande.client}` : ''}, ${prix}${jour}`;
}

export interface PeriodeCommandes {
  de: number;
  a: number;
  /** « ce mois-ci », « en novembre ». */
  nom: string;
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function moisDe(annee: number, mois: number, now: number): PeriodeCommandes {
  const aujourdhui = new Date(now);
  const debut = new Date(annee, mois, 1);
  const ceMois = debut.getFullYear() === aujourdhui.getFullYear() && debut.getMonth() === aujourdhui.getMonth();
  const nomMois = MOIS[debut.getMonth()]!;
  return { de: debut.getTime(), a: new Date(annee, mois + 1, 1).getTime(), nom: ceMois ? 'ce mois-ci' : `en ${nomMois}${debut.getFullYear() === aujourdhui.getFullYear() ? '' : ` ${debut.getFullYear()}`}` };
}

export interface BilanCommandes {
  centimes: number;
  /** Commandes comptées. */
  nombre: number;
  /** Prises, mais sans prix : elles ne sont pas dans le total. */
  sansPrix: number;
}

/** Le jour de la vente compte, pas celui de la livraison. Une commande annulée ne compte pas. */
export function bilanCommandes(commandes: readonly Commande[], periode: PeriodeCommandes): BilanCommandes {
  const out: BilanCommandes = { centimes: 0, nombre: 0, sansPrix: 0 };
  for (const commande of commandes) {
    if (commande.etat === 'annulee' || commande.priseLe < periode.de || commande.priseLe >= periode.a) continue;
    const total = totalCommande(commande);
    if (total === null) out.sansPrix += 1;
    else {
      out.nombre += 1;
      out.centimes += total;
    }
  }
  return out;
}

export function direBilan({ centimes, nombre, sansPrix }: BilanCommandes, nom: string): string {
  const oubli = sansPrix ? ` Il manque le prix de ${pluriel(sansPrix, 'commande')} : ${sansPrix > 1 ? 'elles ne sont pas comptées' : 'elle n’est pas comptée'}.` : '';
  if (!nombre) return `Aucune vente comptée ${nom}.${oubli}`;
  return `${nom.charAt(0).toUpperCase()}${nom.slice(1)} : ${direEuros(centimes)}, en ${pluriel(nombre, 'commande')}.${oubli}`;
}

/** Celles à livrer : la plus proche d'abord, sans date à la fin. */
export function commandesALivrer(commandes: readonly Commande[]): Commande[] {
  return commandes.filter((one) => one.etat === 'prise').sort((a, b) => (a.livraison?.at ?? Infinity) - (b.livraison?.at ?? Infinity) || a.priseLe - b.priseLe);
}

/** « La commande de Camille », « la commande des bandeaux » : la dernière notée d'abord. */
export function chercherCommandes(commandes: readonly Commande[], mots: string, etats: readonly Commande['etat'][]): Commande[] {
  const voulu = plainOf(mots);
  const possibles = commandes.filter((one) => etats.includes(one.etat)).reverse();
  if (!voulu) return possibles;
  const parClient = possibles.filter((one) => one.client && ` ${plainOf(one.client)} `.includes(` ${voulu} `));
  return parClient.length ? parClient : possibles.filter((one) => matchScore(voulu, one.lignes.map((ligne) => ligne.quoi).join(' ')) > 0);
}

const ETATS: Record<Commande['etat'], string> = { prise: 'à livrer', livree: 'livrée', annulee: 'annulée' };

/** Le tableau : une ligne par article, qui s'ouvre dans Excel en français (point-virgule, virgule des décimales, BOM). */
export function tableauCsv(commandes: readonly Commande[]): string {
  // Une cellule qui commence par « = » serait une formule : un texte dicté reste un texte.
  const texte = (value: string): string => {
    const sur = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[;"\r\n]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
  };
  const jour = (at: number): string => {
    const date = new Date(at);
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  };
  const euros = (centimes: number): string => `${Math.floor(centimes / 100)},${String(centimes % 100).padStart(2, '0')}`;
  const rangs = [...commandes]
    .sort((a, b) => a.priseLe - b.priseLe)
    .flatMap((one) =>
      one.lignes.map((ligne, index) => {
        const total = totalCommande(one);
        return [
          jour(one.priseLe), one.client ?? '', String(ligne.quantite), ligne.quoi,
          ligne.prix ? euros(ligne.prix.centimes) : '', ligne.prix ? (ligne.prix.sorte === 'chacun' ? 'pièce' : 'en tout') : '',
          // Le total de la commande une seule fois : une somme de la colonne reste juste.
          index === 0 && total !== null && one.etat !== 'annulee' ? euros(total) : '',
          one.livraison ? jour(one.livraison.at) : '', ETATS[one.etat],
        ].map(texte).join(';');
      }),
    );
  return `\uFEFF${['Vendue le;Client;Quantité;Article;Prix;Prix pour;Total de la commande;À livrer le;État', ...rangs].join('\r\n')}\r\n`;
}
