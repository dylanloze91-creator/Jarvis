/**
 * La veille de la semaine (`docs/specs/assistant-qui-sait.md`, § 2.8) : une fois par semaine, Jarvis
 * cherche les nouveautés et les prix sur les « sujets à suivre » de la fiche « mon monde ».
 *
 * Facultative et coupée par défaut (`savoir.veille.enabled`). Sans modèle : des requêtes écrites
 * par des règles, des pages lues, et pour chaque page son titre et, s'il y en a un sur une ligne qui
 * parle du sujet, son prix. Un prix est toujours dit avec sa source et sa date de lecture.
 * 5 nouveautés au plus, et **rien d'envoyé s'il n'y a rien de neuf** (comparaison avec ce qui a déjà
 * été vu les semaines d'avant).
 */
import { siteSavoir } from './sources.js';
import { valeursDansTexte } from './valeurs.js';
import { sansAccents } from './verification.js';

export const VEILLE_MAX_NOUVEAUTES = 5;
export const VEILLE_MAX_SUJETS = 8;
export const VEILLE_PAGES_PAR_SUJET = 2;
/** Adresses déjà vues gardées en mémoire (les plus récentes). */
export const VEILLE_MAX_VUES = 400;
/** Lundi, 9 h, quand rien n'est réglé. */
export const VEILLE_JOUR_DEFAUT = 1;
export const VEILLE_HEURE_DEFAUT = 9;

export interface ReglageVeille {
  enabled?: boolean;
  /** 0 = dimanche … 6 = samedi. */
  day?: number;
  hour?: number;
}

export interface Nouveaute {
  sujet: string;
  titre: string;
  url: string;
  /** Prix lu sur la page (« 249 € »), s'il y en a un sur une ligne qui parle du sujet. */
  prix?: string;
  /** Date de lecture (ISO) : celle du prix. */
  date: string;
}

export interface EtatVeille {
  version: 1;
  /** Dernier passage (ISO), ou `null`. */
  dernier: string | null;
  /** Adresses déjà vues : elles ne sont plus des nouveautés. */
  vues: string[];
  /** Les nouveautés du dernier passage, pour les redire dans la discussion. */
  nouveautes: Nouveaute[];
}

export function etatVeilleVide(): EtatVeille {
  return { version: 1, dernier: null, vues: [], nouveautes: [] };
}

export function lireEtatVeille(text: string): EtatVeille {
  const data = JSON.parse(text) as Partial<EtatVeille>;
  if (!data || typeof data !== 'object') throw new Error('veille illisible');
  const chaine = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
  return {
    version: 1,
    dernier: chaine(data.dernier) && !Number.isNaN(new Date(data.dernier).getTime()) ? data.dernier : null,
    vues: Array.isArray(data.vues) ? data.vues.filter(chaine).slice(-VEILLE_MAX_VUES) : [],
    nouveautes: Array.isArray(data.nouveautes)
      ? data.nouveautes
          .filter((n): n is Nouveaute => Boolean(n) && chaine(n.sujet) && chaine(n.titre) && chaine(n.url) && chaine(n.date))
          .slice(0, VEILLE_MAX_NOUVEAUTES)
          .map((n) => ({ sujet: n.sujet, titre: n.titre, url: n.url, date: n.date, ...(chaine(n.prix) ? { prix: n.prix } : {}) }))
      : [],
  };
}

/** Le dernier rendez-vous de la semaine (jour et heure réglés, heure du PC) avant `maintenant`. */
export function dernierRendezVous(reglage: ReglageVeille | undefined, maintenant: Date): Date {
  const jour = Number.isInteger(reglage?.day) ? reglage!.day! : VEILLE_JOUR_DEFAUT;
  const heure = Number.isInteger(reglage?.hour) ? reglage!.hour! : VEILLE_HEURE_DEFAUT;
  const rdv = new Date(maintenant);
  rdv.setHours(heure, 0, 0, 0);
  rdv.setDate(rdv.getDate() - ((rdv.getDay() - jour + 7) % 7));
  if (rdv.getTime() > maintenant.getTime()) rdv.setDate(rdv.getDate() - 7);
  return rdv;
}

/** Faut-il lancer la veille ? Activée, et pas encore passée depuis le dernier rendez-vous. */
export function veilleDue(reglage: ReglageVeille | undefined, etat: EtatVeille, maintenant: Date): boolean {
  if (reglage?.enabled !== true) return false;
  return !etat.dernier || new Date(etat.dernier).getTime() < dernierRendezVous(reglage, maintenant).getTime();
}

/** La requête d'un sujet : nouveautés et prix de l'année. */
export function requeteVeille(sujet: string, maintenant: Date): string {
  return `${sujet.replace(/\s+/g, ' ').trim()} nouveauté prix ${maintenant.getFullYear()}`;
}

/** Le prix d'une page pour un sujet : sur une ligne qui porte un mot du sujet, et s'il n'y en a qu'un. */
export function prixDeLaPage(texte: string, sujet: string): string | null {
  // Les mots du sujet, ramenés à leur début (« imprimantes » retrouve « imprimante »).
  const mots = sansAccents(sujet).split(/[^a-z0-9]+/).filter((m) => m.length >= 3).map((m) => (m.length > 6 ? m.slice(0, 6) : m.replace(/s$/, '')));
  const prix = new Set<string>();
  for (const ligne of texte.split(/\r?\n/).slice(0, 400)) {
    const plie = sansAccents(ligne);
    if (mots.length && !mots.some((m) => plie.includes(m))) continue;
    for (const v of valeursDansTexte(ligne)) if (v.grandeur === 'prix' && (v.nombre ?? 0) >= 5) prix.add(v.affichage);
  }
  return prix.size === 1 ? [...prix][0]! : null;
}

export interface DepsVeille {
  chercher(requete: string, signal?: AbortSignal): Promise<string[]>;
  lire(url: string, signal?: AbortSignal): Promise<string | { texte: string } | null>;
}

/**
 * Un passage de veille : pour chaque sujet, une recherche et deux pages lues au plus. Rend le nouvel
 * état et les nouveautés (5 au plus, jamais une adresse déjà vue).
 */
export async function passerVeille(sujets: readonly string[], etat: EtatVeille, deps: DepsVeille, maintenant: Date, signal?: AbortSignal): Promise<{ etat: EtatVeille; nouveautes: Nouveaute[] }> {
  const vues = new Set(etat.vues);
  const nouveautes: Nouveaute[] = [];
  const lues: string[] = [];
  for (const sujet of sujets.map((s) => s.trim()).filter(Boolean).slice(0, VEILLE_MAX_SUJETS)) {
    if (signal?.aborted) break;
    const adresses = await deps.chercher(requeteVeille(sujet, maintenant), signal).catch(() => [] as string[]);
    let pages = 0;
    for (const url of adresses) {
      if (pages >= VEILLE_PAGES_PAR_SUJET || signal?.aborted) break;
      if (vues.has(url) || lues.includes(url) || !/^https?:\/\//.test(url)) continue;
      const lu = await deps.lire(url, signal).catch(() => null);
      const texte = lu === null ? '' : typeof lu === 'string' ? lu : lu.texte;
      if (!texte) continue;
      pages += 1;
      lues.push(url);
      const titre = (texte.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? siteSavoir(url)).slice(0, 140);
      const prix = prixDeLaPage(texte, sujet);
      if (nouveautes.length < VEILLE_MAX_NOUVEAUTES) nouveautes.push({ sujet, titre, url, date: maintenant.toISOString(), ...(prix ? { prix } : {}) });
    }
  }
  return {
    nouveautes,
    etat: { version: 1, dernier: maintenant.toISOString(), vues: [...etat.vues, ...lues].slice(-VEILLE_MAX_VUES), nouveautes },
  };
}

function jour(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', ...(timeZone ? { timeZone } : {}) }).format(new Date(iso));
}

/** Le court résumé pour la notification. `null` : rien de neuf, rien n'est envoyé. */
export function resumeVeille(nouveautes: readonly Nouveaute[]): string | null {
  if (nouveautes.length === 0) return null;
  const lignes = nouveautes.slice(0, VEILLE_MAX_NOUVEAUTES).map((n) => `- ${n.sujet} : ${n.titre.slice(0, 80)}${n.prix ? ` (${n.prix}, ${siteSavoir(n.url)})` : ''}`);
  return [`Veille de Jarvis : ${nouveautes.length} nouveauté${nouveautes.length > 1 ? 's' : ''}`, ...lignes].join('\n');
}

/** Le détail, dans la discussion : chaque nouveauté avec sa source, et chaque prix avec sa source et sa date. */
export function detailVeille(etat: EtatVeille, timeZone?: string): string {
  if (!etat.dernier) return 'La veille n’est pas encore passée.';
  const quand = jour(etat.dernier, timeZone);
  if (etat.nouveautes.length === 0) return `Veille du ${quand} : rien de neuf sur tes sujets.`;
  const lignes = etat.nouveautes.map(
    (n) => `- **${n.sujet}** : ${n.titre}${n.prix ? `. Prix lu : ${n.prix} (${siteSavoir(n.url)}, le ${jour(n.date, timeZone)})` : ''} — ${n.url}`,
  );
  return [`Veille du ${quand} : ${etat.nouveautes.length} nouveauté${etat.nouveautes.length > 1 ? 's' : ''} sur tes sujets.`, ...lignes, 'Un prix lu sur une page peut avoir changé : regarde la page avant d’acheter.'].join('\n');
}

/** « Montre-moi la veille », « quoi de neuf sur mes sujets ? ». */
export function estDemandeVeille(texte: string): boolean {
  const t = sansAccents(texte).replace(/[’`]/g, "'");
  return /\b(?:montre(?:-moi| moi)? la veille|la veille de la semaine|resultats? de la veille|quoi de neuf sur mes sujets|nouveautes sur mes sujets|ou en est la veille)\b/.test(t);
}
