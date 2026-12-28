/**
 * Le carnet de réponses (`docs/specs/assistant-qui-sait.md`, § 2.2) : chaque réponse trouvée est
 * retenue, pour répondre tout de suite la fois suivante.
 *
 * Partie pure : la forme d'une entrée, la question normalisée, les règles de consultation (une
 * entrée confirmée « ça a marché » répond sans recherche ; une entrée sans retour vaut 6 mois ; un
 * prix ou une nouveauté se recherche à nouveau ; une entrée « c'était faux » n'est plus jamais
 * donnée) et les retouches. Le fichier (`userData/carnet-savoir.json`) est écrit par le bureau.
 *
 * Ce carnet n'est pas le carnet des ratés (`carnet/`) : celui-là note ce qui a raté, celui-ci ce
 * qui a été trouvé. « C'était faux » envoie aussi le raté au premier.
 */
import { NIVEAUX_SOURCE, type Confiance, type NiveauSource, type SourceSavoir } from './sources.js';
import { sansAccents } from './verification.js';

export type RetourCarnet = 'marche' | 'faux';

export interface EntreeCarnet {
  id: string;
  /** La question sous sa forme normalisée (mots utiles, sans accents, triés). */
  question: string;
  /** La question comme elle a été posée, pour la relire dans les réglages. */
  titre: string;
  /** La réponse courte. */
  reponse: string;
  sources: SourceSavoir[];
  /** Niveau de la meilleure source. */
  niveau: NiveauSource;
  confiance: Confiance;
  /** L'élément de la fiche concerné, ou `null`. */
  element: { id: string; nom: string } | null;
  /** Date ISO de la réponse (ou de sa dernière correction). */
  date: string;
  retour: RetourCarnet | null;
  /** Quand il l'a dit (date ISO) : entre deux avis contraires, le dernier compte. Absent des carnets d'avant la 5.0.86. */
  retour_le?: string;
  /** Prix ou nouveauté : la date compte. */
  date_compte: boolean;
  /** Réponse écrite par Claude (renfort) : jamais dans un jeu d'entraînement. */
  ia?: boolean;
  /** Corrigée à la main par l'utilisateur. */
  corrigee?: boolean;
  /** Ce qu'elle disait avant sa correction : une réponse fausse, elle aussi. */
  fausse?: string;
}

export interface CarnetSavoir {
  version: 1;
  entrees: EntreeCarnet[];
}

export function carnetVide(): CarnetSavoir {
  return { version: 1, entrees: [] };
}

/** Le carnet garde 2 000 réponses au plus ; les plus anciennes sans retour partent d'abord. */
export const CARNET_SAVOIR_MAX = 2000;
/** Une entrée sans retour vaut 6 mois. */
export const CARNET_VALIDITE_JOURS = 183;
/** Un prix ou une nouveauté vaut une semaine. */
export const CARNET_VALIDITE_PRIX_JOURS = 7;

const MOTS_VIDES = new Set([
  'jarvis', 'le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'a', 'au', 'aux', 'en', 'et', 'ou', 'sur', 'dans', 'pour', 'par', 'avec',
  'mon', 'ma', 'mes', 'ce', 'cet', 'cette', 'ces', 'ca', 'c', 'est', 'sont', 'qu', 'que', 'qui', 'quoi', 'quel', 'quelle', 'quels', 'quelles',
  'il', 'elle', 'on', 'je', 'j', 'tu', 'me', 'te', 'se', 's', 'y', 't', 'stp', 'plait', 'merci', 'bonjour', 'dis', 'moi', 'donc', 'alors',
]);

/** Mots écrits de plusieurs façons, ramenés à une seule. */
export const SYNONYMES: Record<string, string> = { clim: 'climatisation', alim: 'alimentation', ampli: 'amplificateur', bagnole: 'voiture', auto: 'voiture', vehicule: 'voiture' };

/**
 * La question sous une forme normalisée : mots utiles, sans accents, au singulier simple, triés.
 * « Quel fusible pour la clim de ma voiture ? » et « Le fusible de la climatisation, c'est quoi ? »
 * ne donnent pas la même forme (« quoi » est vide, mais « comment », « pourquoi » comptent) : seules
 * deux questions faites des mêmes mots utiles se retrouvent.
 */
export function normaliserQuestion(question: string): string {
  const mots = sansAccents(question)
    .split(/[^a-z0-9.]+/)
    .map((m) => m.replace(/^\.+|\.+$/g, ''))
    .filter((m) => m && !MOTS_VIDES.has(m))
    .map((m) => SYNONYMES[m] ?? m)
    .map((m) => (m.length > 4 && /[^s]s$/.test(m) ? m.slice(0, -1) : m));
  return [...new Set(mots)].sort().join(' ');
}

function memeElement(a: EntreeCarnet['element'], b: { id: string } | null): boolean {
  return (a?.id ?? null) === (b?.id ?? null);
}

function ageJours(entree: EntreeCarnet, maintenant: Date): number {
  return (maintenant.getTime() - new Date(entree.date).getTime()) / 86_400_000;
}

/** La date comme on la dit (« 12 novembre 2026 »). */
export function direDate(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', ...(timeZone ? { timeZone } : {}) }).format(new Date(iso));
}

export type ConsultationCarnet =
  /** Le carnet répond : pas de recherche. */
  | { kind: 'reponse'; entree: EntreeCarnet; texte: string }
  /** Il faut chercher : rien au carnet, entrée trop ancienne, prix ancien, ou entrée dite fausse. */
  | { kind: 'rechercher'; raison: 'absent' | 'ancien' | 'prix' | 'faux'; ancienne?: EntreeCarnet };

const MOT: Record<Confiance, string> = { sur: 'sûr', probable: 'probable', 'pas-sur': 'pas sûr' };

/**
 * Avant toute recherche : le carnet répond-il ?
 * - entrée « ça a marché » pour le même élément : réponse immédiate, « D'après ton carnet, vérifié le … » ;
 * - entrée sans retour, de moins de 6 mois : donnée en disant qu'elle vient du carnet et sa confiance ;
 * - au-delà, ou pour un prix ou une nouveauté de plus d'une semaine : nouvelle recherche ;
 * - entrée « c'était faux » : jamais redonnée.
 */
export function consulterCarnet(
  carnet: CarnetSavoir,
  question: string,
  element: { id: string } | null,
  maintenant: Date,
  options: { dateCompte?: boolean; timeZone?: string } = {},
): ConsultationCarnet {
  const forme = normaliserQuestion(question);
  if (!forme) return { kind: 'rechercher', raison: 'absent' };
  const memes = carnet.entrees.filter((e) => e.question === forme && memeElement(e.element, element)).sort((a, b) => b.date.localeCompare(a.date));
  if (memes.length === 0) return { kind: 'rechercher', raison: 'absent' };
  const bonnes = memes.filter((e) => e.retour !== 'faux');
  if (bonnes.length === 0) return { kind: 'rechercher', raison: 'faux', ancienne: memes[0]! };
  // Une entrée confirmée passe devant une plus récente sans retour.
  const entree = bonnes.find((e) => e.retour === 'marche') ?? bonnes[0]!;
  const age = ageJours(entree, maintenant);
  if ((entree.date_compte || options.dateCompte) && age > CARNET_VALIDITE_PRIX_JOURS) return { kind: 'rechercher', raison: 'prix', ancienne: entree };
  if (entree.retour !== 'marche' && age > CARNET_VALIDITE_JOURS) return { kind: 'rechercher', raison: 'ancien', ancienne: entree };
  const quand = direDate(entree.date, options.timeZone);
  const texte =
    entree.retour === 'marche'
      ? `D’après ton carnet, vérifié le ${quand} : ${entree.reponse}`
      : `D’après ton carnet (réponse du ${quand}, ${MOT[entree.confiance]}, pas encore confirmée par toi) : ${entree.reponse}`;
  return { kind: 'reponse', entree, texte };
}

/** Ajoute une réponse trouvée. Une ancienne entrée de la même question (même élément, pas « faux ») est remplacée. */
export function ajouterAuCarnet(carnet: CarnetSavoir, entree: EntreeCarnet): CarnetSavoir {
  const autres = carnet.entrees.filter((e) => !(e.question === entree.question && memeElement(e.element, entree.element) && e.retour !== 'faux'));
  let entrees = [...autres, entree];
  if (entrees.length > CARNET_SAVOIR_MAX) {
    const parAge = [...entrees].sort((a, b) => a.date.localeCompare(b.date));
    const aRetirer = new Set<string>();
    for (const e of [...parAge.filter((x) => x.retour === null), ...parAge.filter((x) => x.retour !== null)]) {
      if (entrees.length - aRetirer.size <= CARNET_SAVOIR_MAX) break;
      if (e.id !== entree.id) aRetirer.add(e.id);
    }
    entrees = entrees.filter((e) => !aRetirer.has(e.id));
  }
  return { version: 1, entrees };
}

/** « Ça a marché » ou « C'était faux » (ou aucun retour). */
export function marquerRetour(carnet: CarnetSavoir, id: string, retour: RetourCarnet | null, maintenant = new Date()): CarnetSavoir {
  return {
    version: 1,
    entrees: carnet.entrees.map((e) => {
      if (e.id !== id) return e;
      const { retour_le: _avant, ...reste } = e;
      return { ...reste, retour, ...(retour ? { retour_le: maintenant.toISOString() } : {}) };
    }),
  };
}

/**
 * L'utilisateur corrige la réponse : sa confirmation est la source la plus sûre sur ses propres
 * affaires. L'entrée devient « ça a marché », datée d'aujourd'hui.
 */
export function corrigerEntree(carnet: CarnetSavoir, id: string, reponse: string, maintenant: Date): CarnetSavoir {
  const texte = reponse.replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (!texte) return carnet;
  return {
    version: 1,
    entrees: carnet.entrees.map((e) => (e.id === id ? { ...e, ...(e.corrigee ? {} : { fausse: e.reponse }), reponse: texte, retour: 'marche', retour_le: maintenant.toISOString(), corrigee: true, date: maintenant.toISOString(), ia: false } : e)),
  };
}

export function supprimerEntree(carnet: CarnetSavoir, id: string): CarnetSavoir {
  return { version: 1, entrees: carnet.entrees.filter((e) => e.id !== id) };
}

// ---------------------------------------------------------------------------------------------
// Lecture du fichier

function texte(x: unknown, max: number): string {
  return typeof x === 'string' ? x.slice(0, max) : '';
}

/** Lecteur du fichier : lève une erreur si ce n'est pas un carnet ; une entrée abîmée est ignorée. */
export function lireCarnetSavoir(text: string): CarnetSavoir {
  const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!data || typeof data !== 'object' || !Array.isArray((data as { entrees?: unknown }).entrees)) throw new Error('carnet illisible');
  const entrees: EntreeCarnet[] = [];
  for (const brut of (data as { entrees: unknown[] }).entrees) {
    if (!brut || typeof brut !== 'object') continue;
    const e = brut as Record<string, unknown>;
    const id = texte(e.id, 80);
    const question = texte(e.question, 400);
    const reponse = texte(e.reponse, 1000);
    const date = texte(e.date, 40);
    if (!id || !question || !reponse || Number.isNaN(new Date(date).getTime())) continue;
    const niveau = (NIVEAUX_SOURCE as readonly string[]).includes(String(e.niveau)) ? (e.niveau as NiveauSource) : 'site';
    const confiance: Confiance = e.confiance === 'sur' || e.confiance === 'probable' ? e.confiance : 'pas-sur';
    const sources: SourceSavoir[] = [];
    if (Array.isArray(e.sources)) {
      for (const s of e.sources.slice(0, 8)) {
        if (!s || typeof s !== 'object') continue;
        const o = s as Record<string, unknown>;
        const url = texte(o.url, 600);
        if (!url) continue;
        sources.push({ url, titre: texte(o.titre, 200) || url, niveau: (NIVEAUX_SOURCE as readonly string[]).includes(String(o.niveau)) ? (o.niveau as NiveauSource) : 'site' });
      }
    }
    const el = e.element && typeof e.element === 'object' ? (e.element as Record<string, unknown>) : null;
    const element = el && texte(el.id, 80) ? { id: texte(el.id, 80), nom: texte(el.nom, 120) } : null;
    entrees.push({
      id,
      question,
      titre: texte(e.titre, 400) || question,
      reponse,
      sources,
      niveau,
      confiance,
      element,
      date,
      retour: e.retour === 'marche' || e.retour === 'faux' ? e.retour : null,
      date_compte: e.date_compte === true,
      ...(texte(e.retour_le, 40) && !Number.isNaN(new Date(texte(e.retour_le, 40)).getTime()) ? { retour_le: texte(e.retour_le, 40) } : {}),
      ...(e.ia === true ? { ia: true } : {}),
      ...(e.corrigee === true ? { corrigee: true } : {}),
      ...(texte(e.fausse, 1000) ? { fausse: texte(e.fausse, 1000) } : {}),
    });
  }
  return { version: 1, entrees };
}

/** Le carnet en texte lisible, pour l'exporter. */
export function exporterCarnet(carnet: CarnetSavoir, timeZone?: string): string {
  const lignes = ['# Carnet de réponses de Jarvis', ''];
  for (const e of [...carnet.entrees].sort((a, b) => b.date.localeCompare(a.date))) {
    const retour = e.retour === 'marche' ? 'ça a marché' : e.retour === 'faux' ? 'c’était faux' : 'pas de retour';
    lignes.push(`## ${e.titre}`, '', e.reponse, '', `- ${direDate(e.date, timeZone)} · ${MOT[e.confiance]} · ${retour}${e.element ? ` · ${e.element.nom}` : ''}${e.ia ? ' · écrite par Claude' : ''}`);
    for (const s of e.sources) lignes.push(`- ${s.titre}${/^https?:/.test(s.url) ? ` : ${s.url}` : ''}`);
    lignes.push('');
  }
  return lignes.join('\n');
}
