/**
 * Un montant n'est jamais deviné (carte 15f). Deux lectures séparées de la photo doivent dire la même chose, le montant
 * doit être parmi les lignes recopiées, et le compte est refait ici, en centimes. Sinon Jarvis demande. Pur.
 */
import { plainOf } from '../pensebete/phrase.js';
import { direEuros, lireMontants, lireNombre, NOMBRE } from '../commandes/montant.js';
import { lireDateEcrite, type TicketLu } from './ticket.js';

const JOUR_MS = 86_400_000;
/** Un ticket plus vieux est sans doute une année mal lue. */
const VIEUX_MS = 400 * JOUR_MS;
/** L'arrondi de chaque taux de TVA. */
const ARRONDI = 2;
const TAUX = [20, 10, 5.5, 8.5, 2.1];

export interface BrouillonDepense {
  fournisseur: string | null;
  date: number | null;
  /** `null` : à demander. */
  total: number | null;
  /** Les totaux lus, pour les montrer quand Jarvis demande. */
  totauxLus: number[];
  /** Pourquoi le total est demandé. */
  pourquoi: string | null;
  /** Le total est retrouvé par un calcul fait sur d'autres lignes du ticket. */
  prouve: boolean;
  tva: number | null;
  /** Une TVA est écrite, mais pas lue de façon sûre : à demander. */
  tvaDouteuse: boolean;
  /** Hors taxes et TVA lus deux fois pareils : ils vérifient aussi un total donné par l'utilisateur. */
  taxes: { ht: number; tva: number } | null;
  autreMonnaie: string | null;
}

const egaux = <T>(a: T | null, b: T | null): T | null => (a !== null && a === b ? a : null);
const proche = (a: number, b: number): boolean => Math.abs(a - b) <= ARRONDI;
/** 20 % au plus : au-delà, un des deux montants est faux. */
export const tvaPossible = (tva: number, total: number): boolean => tva <= Math.round(total / 6) + ARRONDI;

/** `b` : `null`, la seconde lecture a raté ; tout est alors à demander. */
export function confronter(a: TicketLu, b: TicketLu | null, now: number): BrouillonDepense {
  const lus = [a, ...(b ? [b] : [])];
  const totauxLus = [...new Set(lus.flatMap((one) => (one.total === null ? [] : [one.total])))];
  const memes = b !== null;
  const total = memes ? egaux(a.total, b.total) : null;
  const ht = memes ? egaux(a.ht, b.ht) : null;
  const tva = memes ? egaux(a.tva, b.tva) : null;
  const articles = memes && a.articles.length > 0 && a.articles.join() === b.articles.join() ? a.articles : null;
  const ecrit = (montant: number | null): boolean => montant !== null && lus.every((one) => one.ecrits.has(montant));

  const parTva = total !== null && ht !== null && tva !== null ? proche(ht + tva, total) : null;
  const somme = articles ? articles.reduce((sum, one) => sum + one, 0) : null;
  const parArticles = total !== null && somme !== null ? somme === total || (ht !== null && somme === ht) : null;
  const autreMonnaie = a.autreMonnaie ?? b?.autreMonnaie ?? null;

  let pourquoi: string | null = null;
  if (autreMonnaie) pourquoi = `Ce ticket n’est pas en euros (${autreMonnaie}).`;
  else if (!totauxLus.length) pourquoi = 'Je n’arrive pas à lire le total.';
  else if (total === null) pourquoi = totauxLus.length > 1 ? `Je lis ${totauxLus.map(direEuros).join(' ou ')} pour le total : je ne suis pas sûr.` : `Je crois lire ${direEuros(totauxLus[0]!)} pour le total, une fois sur deux seulement.`;
  else if (!ecrit(total)) pourquoi = `Je crois lire ${direEuros(total)} pour le total, mais je ne retrouve pas ce montant sur le ticket.`;
  else if (parTva === false) pourquoi = `Le compte ne tombe pas juste : ${direEuros(ht!)} hors taxes et ${direEuros(tva!)} de TVA font ${direEuros(ht! + tva!)}, mais je lis ${direEuros(total)}.`;
  else if (parArticles === false && !parTva) pourquoi = `Le compte ne tombe pas juste : les articles font ${direEuros(somme!)}, mais je lis ${direEuros(total)}.`;

  const bon = pourquoi === null ? total : null;
  const tvaVue = lus.some((one) => one.tva !== null) || lus.some((one) => one.ht !== null && one.ht !== one.total);
  const tvaBonne = bon !== null && tva !== null && tvaPossible(tva, bon) && (parTva === true || (ecrit(tva) && TAUX.some((taux) => proche(bon - bon / (1 + taux / 100), tva))));
  const date = memes ? egaux(a.date, b.date) : null;
  const [nomA, nomB] = [a.fournisseur, b?.fournisseur ?? null];
  const memeNom = nomA !== null && nomB !== null && (` ${plainOf(nomA)} `.includes(` ${plainOf(nomB)} `) || ` ${plainOf(nomB)} `.includes(` ${plainOf(nomA)} `));
  return {
    fournisseur: memeNom ? (nomA.length <= nomB.length ? nomA : nomB) : null,
    date: date !== null && date <= now && now - date < VIEUX_MS ? date : null,
    total: bon,
    totauxLus,
    pourquoi,
    prouve: bon !== null && (parTva === true || parArticles === true),
    tva: tvaBonne ? tva : null,
    tvaDouteuse: tvaVue && !tvaBonne,
    taxes: ht !== null && tva !== null ? { ht, tva } : null,
    autreMonnaie,
  };
}

export type QuestionDepense = 'total' | 'date' | 'fournisseur' | 'tva' | 'ranger' | 'quoi';

export const direDate = (at: number): string => new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');

/** « Papeterie du Port, 12 décembre 2026, 42,90 €, dont 7,15 € de TVA ». */
export function direDepense(one: { fournisseur: string | null; date: number | null; total: number | null; tva: number | null }): string {
  return [one.fournisseur, one.date === null ? null : direDate(one.date), one.total === null ? null : direEuros(one.total), one.tva === null ? null : one.tva === 0 ? 'sans TVA' : `dont ${direEuros(one.tva)} de TVA`].filter(Boolean).join(', ');
}

/** Une chose à la fois, la plus importante d'abord. `doublon` : une dépense déjà rangée qui lui ressemble. */
export function questionDepense(b: BrouillonDepense, doublon: string | null): { question: QuestionDepense; dite: string } {
  if (b.total === null) return { question: 'total', dite: `${b.pourquoi ?? 'Il me manque le total.'} Quel est le total${b.autreMonnaie ? ' en euros' : ''} ?` };
  const lu = direDepense(b);
  if (b.date === null) return { question: 'date', dite: `Je lis : ${lu}. La date n’est pas sûre : de quel jour est-il ?` };
  if (b.fournisseur === null) return { question: 'fournisseur', dite: `Je lis : ${lu}. Le nom n’est pas sûr : c’est quel fournisseur ?` };
  if (b.tvaDouteuse) return { question: 'tva', dite: `Je lis : ${lu}. La TVA n’est pas sûre : combien ? Tu peux dire « je ne sais pas ».` };
  const compte = b.prouve ? 'Le compte tombe juste.' : 'Rien d’autre sur le ticket ne me permet de vérifier ce total : regarde-le bien.';
  return { question: 'ranger', dite: `Je lis : ${lu}${b.tva === null ? ', TVA inconnue' : ''}. ${compte} ${doublon ? `Tu as déjà rangé ${doublon} : je range celui-ci quand même ?` : 'Je range cette dépense ?'}` };
}

/* ------------------------------------------------------------------ */
/* Les réponses                                                        */
/* ------------------------------------------------------------------ */

const seul = (corps: string): RegExp => new RegExp(`^(?:${corps})$`, 'u');
const MOTS_VIDES = /^(?:(?:oui|non|euh|bon|alors|ben|bah|jarvis|en fait|plutot|c est|ca fait|il y a|y a|le|la|du|de|total|montant|prix|tva|est|etait|ttc|en tout|pour) )+/;
const FIN = /(?: (?:de tva|ttc|en tout|au total|merci|jarvis|s il te plait|exactement|pile))+$/;
const OUI = seul('(?:(?:oui|ouais|ok|okay|d accord|vas y|c est (?:bon|ca|bien ca|juste|exact)|exact|parfait|range(?: (?:la|le|ca|moi ca|cette depense|quand meme))*|enregistre(?: (?:la|le|ca))?|garde(?: (?:la|le|ca))?|note(?: (?:la|le|ca))?|quand meme|tu peux(?: (?:la |le )?ranger)?|merci|jarvis|s il te plait) ?)+');
const NON = seul('(?:non|nan|c est (?:faux|pas ca|pas bon)|pas (?:bon|du tout)|ne (?:la |le )?range pas(?: ca)?)(?: (?:merci|jarvis|c est (?:faux|pas ca|pas bon)))*');
const LAISSE = seul('(?:(?:non )?(?:laisse(?: tomber| ca)?|annule(?: (?:ca|tout))?|oublie(?: (?:ca|la|le))?|stop|arrete|tant pis|rien|abandonne|jette (?:ca|la|le)))(?: (?:merci|jarvis))*');
const INCONNU = seul('(?:(?:je|j) (?:ne )?(?:sais|en sais) (?:pas|rien)|aucune idee|(?:c est )?(?:inconnue?|illisible)|passe|on s en fiche|laisse vide)(?: (?:merci|jarvis))*');
const SANS_TVA = seul('(?:(?:il n y a |y a |il y a )?(?:pas|aucune|sans) (?:de )?tva|zero|0|sans)');

/** Un seul montant, et rien d'autre dans la phrase : « 42,90 », « c'est quarante-deux euros quatre-vingt-dix ». */
export function lireMontantDit(dit: string): number | null {
  const net = `${dit} `.replace(MOTS_VIDES, '').trim().replace(FIN, '').trim();
  const [montant, ...trop] = lireMontants(net);
  if (montant && !trop.length && montant.debut === 0 && montant.fin === net.length) return montant.centimes > 0 ? montant.centimes : null;
  const nu = new RegExp(`^${NOMBRE}$`).test(net) ? lireNombre(net) : null;
  return nu !== null && nu > 0 ? Math.round(nu * 100) : null;
}

const MOIS = 'janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre';
/** « Hier », « le 12 décembre », « 12/12/2026 ». Sans année : la dernière fois que ce jour est passé. */
export function lireJourPasse(dit: string, original: string, now: number): number | null {
  const net = `${dit} `.replace(/^(?:(?:oui|non|euh|c est|c etait|le ticket|la date|est|du|de|le|un|celui) )+/, '').trim().replace(/ (?:merci|jarvis)$/, '');
  const date = new Date(now);
  const recul = { 'aujourd hui': 0, 'ce matin': 0, hier: 1, 'avant hier': 2 }[net];
  if (recul !== undefined) return new Date(date.getFullYear(), date.getMonth(), date.getDate() - recul).getTime();
  const jour = new RegExp(`^(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) )?(?<j>\\d{1,2}|premier|1er|[a-z]+(?: (?!${MOIS})[a-z]+){0,2}) (?<m>${MOIS})(?: (?<a>\\d{4}))?$`).exec(net)?.groups;
  const court = /(?<!\d)(\d{1,2})\/(\d{1,2})(?!\/|\d)/.exec(original);
  let at: number | null = null;
  const essayer = (j: number, m: number, annee?: number): number | null => {
    for (const a of annee ? [annee] : [date.getFullYear(), date.getFullYear() - 1]) {
      const lu = new Date(a, m, j);
      if (lu.getDate() === j && lu.getMonth() === m && lu.getTime() <= now) return lu.getTime();
    }
    return null;
  };
  if (jour) {
    const j = /premier|1er/.test(jour.j!) ? 1 : lireNombre(jour.j!);
    if (j) at = essayer(j, MOIS.split('|').indexOf(jour.m!), jour.a ? Number(jour.a) : undefined);
  } else if (/\d[/.-]\d{1,2}[/.-]\d/.test(original)) at = lireDateEcrite(original);
  else if (court) at = essayer(Number(court[1]), Number(court[2]) - 1);
  return at !== null && at <= now ? at : null;
}

const CORRIGE = /^(?:(?:non|euh|en fait|jarvis|si|corrige|change|mets|c est faux) )*(?:pour )?(?:(?<total>(?:le |c est le )?(?:total|montant|prix))|(?<tva>(?:la )?tva)|(?<date>(?:la )?date)|(?<nom>(?:le |c est le )?(?:nom(?: du (?:magasin|fournisseur))?|fournisseur|magasin|vendeur)))(?: (?:c est|est(?: de)?|c etait|a|en|vaut|:|le))* (?<reste>.+)$/;

/** « Le total, c'est 42,90 », « la date c'est hier ». `null` : pas une correction ; `faux` : comprise, mais la valeur non. */
export function lireCorrection(text: string, now: number): Partial<Pick<BrouillonDepense, 'total' | 'tva' | 'date' | 'fournisseur'>> | 'faux' | null {
  const trouve = CORRIGE.exec(plainOf(text))?.groups;
  if (!trouve) return null;
  const reste = trouve.reste!;
  if (trouve.total) {
    const total = lireMontantDit(reste);
    return total === null ? 'faux' : { total };
  }
  if (trouve.tva) {
    const tva = SANS_TVA.test(reste) ? 0 : lireMontantDit(reste);
    return tva === null ? 'faux' : { tva };
  }
  if (trouve.date) {
    const date = lireJourPasse(reste, text, now);
    return date === null ? 'faux' : { date };
  }
  const nom = nomDit(text.replace(/^.*?(?:nom(?: du (?:magasin|fournisseur))?|fournisseur|magasin|vendeur)\s*(?:[,:]|est\b)?/iu, ''));
  return nom ? { fournisseur: nom } : 'faux';
}

function nomDit(text: string): string | null {
  const nom = text.replace(/^[\s,:]*(?:(?:non|oui|euh|c['’]est|c['’]était|chez|le magasin|la boutique)[\s,:]+)*/iu, '').replace(/[\s.!,]+$/u, '').replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]{2}/u.test(nom) && nom.length <= 60 && nom.split(' ').length <= 6 && !nom.includes('?') ? nom : null;
}

/** Une valeur dite par l'utilisateur remplace ce qui est lu ; une TVA devenue impossible est redemandée. */
export function appliquerDit(b: BrouillonDepense, change: Exclude<ReturnType<typeof lireCorrection>, 'faux' | null>): BrouillonDepense {
  const neuf = { ...b, ...change };
  if (change.total !== undefined && change.total !== null) {
    neuf.pourquoi = null;
    neuf.prouve = neuf.prouve && change.total === b.total;
    if (b.taxes && !b.autreMonnaie && proche(b.taxes.ht + b.taxes.tva, change.total)) {
      neuf.prouve = true;
      if (neuf.tvaDouteuse && tvaPossible(b.taxes.tva, change.total)) Object.assign(neuf, { tva: b.taxes.tva, tvaDouteuse: false });
    }
    neuf.autreMonnaie = null;
  }
  if (change.tva !== undefined) neuf.tvaDouteuse = false;
  if (neuf.tva !== null && neuf.total !== null && !tvaPossible(neuf.tva, neuf.total)) return { ...neuf, tva: null, tvaDouteuse: true };
  return neuf;
}

/**
 * La réponse à `question`. `ranger` : il est d'accord. `encore` : pas comprise, la question est redite. `quoi` : il dit que
 * c'est faux, sans dire quoi. `null` : la phrase parle d'autre chose.
 */
export function completerDepense(b: BrouillonDepense, question: QuestionDepense, text: string, now: number, estUnOrdre: (text: string) => boolean = () => false): BrouillonDepense | 'ranger' | 'laisse' | 'encore' | 'quoi' | null {
  const dit = plainOf(text).replace(/^(?:(?:ok|hey|bon|euh) )*jarvis /, '');
  if (!dit) return null;
  if (LAISSE.test(dit)) return 'laisse';
  const corrige = lireCorrection(text, now);
  if (corrige) return corrige === 'faux' ? 'encore' : appliquerDit(b, corrige);
  if (question === 'ranger') return OUI.test(dit) ? 'ranger' : NON.test(dit) ? 'quoi' : null;
  if (/\?\s*$/.test(text)) return null;
  if (question === 'total' || question === 'tva') {
    if (question === 'tva' && INCONNU.test(dit)) return { ...b, tva: null, tvaDouteuse: false };
    if (question === 'tva' && SANS_TVA.test(dit)) return appliquerDit(b, { tva: 0 });
    const montant = lireMontantDit(dit);
    if (montant !== null) return appliquerDit(b, question === 'total' ? { total: montant } : { tva: montant });
    // « Oui » à « je lis 42,90 ou 47,90 » ne dit pas lequel.
    return OUI.test(dit) || NON.test(dit) || INCONNU.test(dit) || /\d/.test(dit) ? 'encore' : null;
  }
  if (question === 'date') {
    const date = lireJourPasse(dit, text, now);
    if (date !== null) return appliquerDit(b, { date });
    return OUI.test(dit) || NON.test(dit) || INCONNU.test(dit) || /\d/.test(dit) ? 'encore' : null;
  }
  if (question === 'fournisseur') {
    if (OUI.test(dit) || NON.test(dit) || INCONNU.test(dit)) return 'encore';
    const nom = estUnOrdre(text) ? null : nomDit(text);
    return nom ? appliquerDit(b, { fournisseur: nom }) : null;
  }
  return NON.test(dit) ? 'laisse' : null;
}
