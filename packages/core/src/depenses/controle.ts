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
  /** On dirait un avoir ou un remboursement : rien n'est rangé tant qu'il n'a pas dit que c'est une dépense. */
  avoir: boolean;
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
  // Avec une remise, les articles ne font pas le total : ils ne prouvent rien, ni dans un sens ni dans l'autre.
  const parArticles = total !== null && somme !== null && !lus.some((one) => one.remise) ? somme === total || (ht !== null && somme === ht) : null;
  const autreMonnaie = a.autreMonnaie ?? b?.autreMonnaie ?? null;

  const avoir = lus.some((one) => one.avoir);

  let pourquoi: string | null = null;
  if (avoir) pourquoi = `On dirait un avoir ou un remboursement${totauxLus.length === 1 ? ` de ${direEuros(totauxLus[0]!)}` : ''} : de l’argent qui te revient, pas une dépense. Je ne sais pas encore ranger ça.`;
  else if (autreMonnaie) pourquoi = `Ce ticket n’est pas en euros (${autreMonnaie}).`;
  else if (!totauxLus.length) pourquoi = 'Je n’arrive pas à lire le total.';
  else if (total === null) pourquoi = totauxLus.length > 1 ? `Je lis ${totauxLus.map(direEuros).join(' ou ')} pour le total : je ne suis pas sûr.` : `Je crois lire ${direEuros(totauxLus[0]!)} pour le total, une fois sur deux seulement.`;
  else if (!ecrit(total)) pourquoi = `Je crois lire ${direEuros(total)} pour le total, mais je ne retrouve pas ce montant sur le ticket.`;
  else if (lus.some((one) => one.autres.has(total))) pourquoi = `Je lis ${direEuros(total)}, mais sur une ligne qui n’est pas le total à payer (espèces, sous-total, hors taxes…).`;
  else if (lus.some((one) => one.totaux.size > 0 && !one.totaux.has(total))) pourquoi = `Je lis ${direEuros(total)}, mais la ligne du total dit ${[...new Set(lus.flatMap((one) => [...one.totaux]))].map(direEuros).join(' ou ')}.`;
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
    avoir,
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
  if (b.avoir) return { question: 'total', dite: `${b.pourquoi ?? ''} Je le laisse de côté ? Si c’est quand même une dépense, dis-moi son total${b.autreMonnaie ? ' en euros' : ''}.` };
  if (b.total === null) return { question: 'total', dite: `${b.pourquoi ?? 'Il me manque le total.'} Quel est le total${b.autreMonnaie ? ' en euros' : ''} ?` };
  const lu = direDepense(b);
  if (b.date === null) return { question: 'date', dite: `Je lis : ${lu}. La date n’est pas sûre : de quel jour est-il ?` };
  if (b.fournisseur === null) return { question: 'fournisseur', dite: `Je lis : ${lu}. Le nom n’est pas sûr : c’est quel fournisseur ?` };
  if (b.tvaDouteuse) return { question: 'tva', dite: `Je lis : ${lu}. La TVA n’est pas sûre : combien d’euros ? Tu peux dire « je ne sais pas ».` };
  const compte = b.prouve ? 'Le compte tombe juste.' : 'Rien d’autre sur le ticket ne me permet de vérifier ce total : regarde-le bien.';
  return { question: 'ranger', dite: `Je lis : ${lu}${b.tva === null ? ', TVA inconnue' : ''}. ${compte} ${doublon ? `Tu as déjà rangé ${doublon} : je range celui-ci quand même ?` : 'Je range cette dépense ?'}` };
}

/* ------------------------------------------------------------------ */
/* Les réponses                                                        */
/* ------------------------------------------------------------------ */

const seul = (corps: string): RegExp => new RegExp(`^(?:${corps})$`, 'u');
const MOTS_VIDES = /^(?:(?:oui|non|euh|bon|alors|ben|bah|jarvis|en fait|plutot|c est|ca fait|il y a|y a|le|la|du|de|total|montant|prix|tva|est|etait|ttc|en tout|pour) )+/;
const FIN = /(?: (?:de tva|ttc|en tout|au total|merci|jarvis|s il te plait|exactement|pile))+$/;
const OUI = seul('(?:(?:merci|jarvis|s il te plait) )*(?:(?:oui|ouais|ok|okay|d accord|vas y|allez|ca marche|nickel|carrement|c est (?:bon|ca|bien ca|juste|exact)|exact|parfait|(?:range|enregistre)(?: (?:la|le|ca|moi ca|cette depense|la depense|ce ticket|le ticket|quand meme))*|garde(?: (?:la|le|ca))?|note(?: (?:la|le|ca))?|quand meme|tu peux(?: (?:la |le )?ranger)?) ?)+(?: ?(?:merci|jarvis|s il te plait))*');
const NON = seul('(?:non|nan|c est (?:faux|pas ca|pas bon|pas (?:le|la) bonn?e? (?:montant|total|date|magasin|nom|prix))|(?:oui |non )?sauf .+|pas (?:bon|du tout)|ne (?:la |le )?range pas(?: ca)?)(?: (?:merci|jarvis|c est (?:faux|pas ca|pas bon)))*');
const LAISSE = seul('(?:(?:non )?(?:laisse(?: tomber| ca)?|annule(?: (?:ca|tout))?|oublie(?: (?:ca|la|le))?|tant pis|pas la peine|abandonne|jette (?:ca|la|le)|ne (?:la |le )?garde(?: rien)?(?: pas)?))(?: (?:merci|jarvis))*');
const INCONNU = seul('(?:(?:je|j) (?:ne )?(?:sais|en sais) (?:pas|rien)|aucune idee|(?:c est )?(?:inconnue?|illisible)|passe|on s en fiche|laisse vide)(?: (?:merci|jarvis))*');
const SANS_TVA = seul('(?:(?:il n y a |y a |il y a )?(?:pas|aucune|sans) (?:de )?tva|zero|0|sans)');

/** Une phrase qui commence ainsi parle d'autre chose : jamais un nom de magasin, ni un montant. */
const AUTRE = /^(?:quel(?:le)?s?|mets|met|stop|pause|allume|eteins|bonjour|bonsoir|salut|tu|je|j|il|elle|on|peux|ouvre|ferme|lance|joue|rappelle|cherche|dis|donne|fais|qu|que|qui|quoi|comment|pourquoi|ou|combien|est ce|arrete|monte|baisse|coupe|reveille|montre|ajoute|note|envoie|annule|exporte|regarde|explique|raconte|repete|et) /;
/** Une réponse mal comprise plutôt qu'une autre demande : Jarvis redit sa question. */
const REPONSE = /^(?:(?:oui|non|nan|ouais|ok|merci|jarvis|attends?|euh|je sais pas|je ne sais pas)(?: |$)|(?:c est|le|la|les) (?:premiere?|deuxieme|second|dernier|bon|bonne|autre)|(?:le |la )?(?:total|montant|tva|date|ticket)(?: |$))/;
const EN_LETTRES = /^(?:(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|et|virgule)(?: |$)){2,}$/;
const redire = (dit: string, estUnOrdre: boolean): 'encore' | null =>
  !estUnOrdre && !AUTRE.test(`${dit} `) && (REPONSE.test(dit) || EN_LETTRES.test(dit) || (/\d/.test(dit) && dit.split(' ').length <= 4)) ? 'encore' : null;

/** Un seul montant, et rien d'autre dans la phrase : « 42,90 », « c'est quarante-deux euros quatre-vingt-dix ». */
export function lireMontantDit(dit: string): number | null {
  const net = `${dit} `.replace(MOTS_VIDES, '').trim().replace(FIN, '').trim();
  const [montant, ...trop] = lireMontants(net);
  if (montant && !trop.length && montant.debut === 0 && montant.fin === net.length) return montant.centimes > 0 ? montant.centimes : null;
  // « 12 50 » : douze euros cinquante. En lettres et sans « euros », « douze cinquante » se lirait 62 : pas deviné.
  const colle = /^(\d{1,4}) (\d{2})$/.exec(net);
  if (colle) return Number(colle[1]) * 100 + Number(colle[2]) || null;
  const nu = new RegExp(`^${NOMBRE}$`).test(net) && !EN_LETTRES.test(net) ? lireNombre(net) : null;
  return nu !== null && nu > 0 ? Math.round(nu * 100) : null;
}

const MOIS = 'janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre';
const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
/** « Hier », « le 12 décembre », « 12/12/2026 ». Sans année : la dernière fois que ce jour est passé. */
export function lireJourPasse(dit: string, original: string, now: number): number | null {
  const net = `${dit} `.replace(/^(?:(?:oui|non|euh|c est|c etait|le ticket|la date|est|du|de|le|un|celui) )+/, '').trim().replace(/ (?:merci|jarvis)$/, '');
  const date = new Date(now);
  const recul = { 'aujourd hui': 0, 'ce matin': 0, hier: 1, 'avant hier': 2 }[net];
  const ilYA = /^il y a (\S+) (jours?|semaines?)$/.exec(net);
  const semaine = SEMAINE.indexOf(net.replace(/ dernier$/, ''));
  // « Lundi » : le dernier passé, jamais aujourd'hui.
  const jours = recul ?? (ilYA ? (lireNombre(ilYA[1]!) ?? NaN) * (ilYA[2]!.startsWith('s') ? 7 : 1) : semaine >= 0 ? (date.getDay() - semaine + 6) % 7 + 1 : undefined);
  if (jours !== undefined) return Number.isFinite(jours) ? new Date(date.getFullYear(), date.getMonth(), date.getDate() - jours).getTime() : null;
  // « Le douze » : ce mois-ci, ou le mois d'avant.
  const seulement = /^(?:\d{1,2}|[a-z]+(?: (?:et )?[a-z]+)?)$/.test(net) ? lireNombre(net) : null;
  if (seulement && seulement <= 31)
    for (const recule of [0, 1]) {
      const lu: Date = new Date(date.getFullYear(), date.getMonth() - recule, seulement);
      if (lu.getDate() === seulement && lu.getTime() <= now) return lu.getTime();
    }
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

const CORRIGE = /^(?:(?:non|euh|en fait|jarvis|si|corrige|change|c est faux) )*(?:pour )?(?:(?<total>(?:le |c est le )?(?:total|montant|prix))|(?<tva>(?:la )?tva)|(?<date>(?:la )?date)|(?<nom>(?:le |c est le )?(?:nom(?: du (?:magasin|fournisseur))?|fournisseur|magasin|vendeur)))(?<lien>(?: (?:c est|est de|est a|est|c etait|vaut|en|a|:))*) (?<reste>.+)$/;

/**
 * « Le total, c'est 42,90 », « la date c'est hier ». `null` : pas une correction (« le magasin ferme à 19 h », « le prix du
 * billet… ») ; `faux` : comprise, mais la valeur non.
 */
export function lireCorrection(text: string, now: number, total: number | null = null): Partial<Pick<BrouillonDepense, 'total' | 'tva' | 'date' | 'fournisseur'>> | 'faux' | null {
  if (/\?\s*$/.test(text)) return null;
  const trouve = CORRIGE.exec(plainOf(text))?.groups;
  if (!trouve) return null;
  const { reste, lien } = trouve as { reste: string; lien: string };
  /** Sans « c'est », seule une valeur bien lue compte. */
  const sinon = lien ? ('faux' as const) : null;
  if (trouve.total) {
    const lu = lireMontantDit(reste);
    return lu === null ? sinon : { total: lu };
  }
  if (trouve.tva) {
    const tva = SANS_TVA.test(reste) ? 0 : lireTvaDite(reste, text, total);
    return tva === null ? sinon : { tva };
  }
  if (trouve.date) {
    const date = lireJourPasse(reste, text, now);
    return date === null ? sinon : { date };
  }
  const dit = /(?:nom(?: du (?:magasin|fournisseur))?|fournisseur|magasin|vendeur)[\s,:]*c['’ ]est\s+(.+)$/iu.exec(text)?.[1];
  if (!dit) return null;
  const nom = /^(?:pas|faux|bon|ferm|ouvert|la m[eê]me|mieux|loin|cher)/iu.test(dit) ? null : nomDit(dit);
  return nom ? { fournisseur: nom } : 'faux';
}

/** En euros, ou un taux (« 20 % ») appliqué au total. « 20 » tout seul peut être l'un ou l'autre : `null`. */
function lireTvaDite(dit: string, original: string, total: number | null): number | null {
  const taux = /(\d+(?:[.,]\d+)?|(?<![a-z])(?:vingt|dix|cinq virgule cinq)) ?(?:%|pour ?cents?)/iu.exec(original);
  if (taux) {
    const valeur = { vingt: 20, dix: 10, 'cinq virgule cinq': 5.5 }[taux[1]!.toLowerCase()] ?? Number(taux[1]!.replace(',', '.'));
    return total !== null && TAUX.includes(valeur) ? Math.round(total - total / (1 + valeur / 100)) : null;
  }
  const montant = lireMontantDit(dit);
  return montant !== null && !/euro|€|centime/iu.test(original) && TAUX.some((one) => one * 100 === montant) ? null : montant;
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
    neuf.avoir = false;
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

const MOTS_AVOIR = new Set(
  'oui non ne nan si ouais ok bah ben mais en fait c est ce n etait bien quand meme vraiment pas une un le la les ca cette de d depense achat avoir remboursement rembourse retour note credit euro euros range ranger enregistre enregistrer garde garder laisse laisser cote tomber merci jarvis s il te plait moi tu peux d accord'.split(' '),
);
const connus = (dit: string): boolean => dit.split(' ').every((mot) => MOTS_AVOIR.has(mot));

/** À « on dirait un avoir, je le laisse de côté ? Sinon, dis-moi son total ». `null` : une autre réponse, ou autre chose. */
function reponseAvoir(b: BrouillonDepense, dit: string): BrouillonDepense | 'laisse' | null {
  const depense: BrouillonDepense = { ...b, avoir: false, pourquoi: 'D’accord, c’est une dépense.' };
  const nomme = /^(?<tete>(?:.* )?(?<mot>depense|achat|avoir|remboursement|rembourse|retour|credit))(?: (?:de )?(?<suite>.+))?$/.exec(dit)?.groups;
  if (nomme && connus(nomme.tete!)) {
    const achat = /depense|achat/.test(nomme.mot!) !== / pas /.test(` ${nomme.tete} `);
    const montant = nomme.suite ? lireMontantDit(nomme.suite) : null;
    if (nomme.suite && montant === null && !connus(nomme.suite)) return null;
    return achat ? (montant === null ? depense : appliquerDit(b, { total: montant })) : 'laisse';
  }
  if (connus(dit) && /(?:^| )(?:laisse|cote)/.test(dit)) return 'laisse';
  // « Range-le quand même » : c'est une dépense ; il reste à dire combien.
  if (connus(dit) && /(?:^| )(?:range|enregistre|garde)/.test(dit)) return / pas /.test(` ${dit} `) ? 'laisse' : depense;
  return OUI.test(dit) ? 'laisse' : NON.test(dit) ? depense : null;
}

/**
 * La réponse à `question`. `ranger` : il est d'accord. `encore` : pas comprise, la question est redite. `quoi` : il dit que
 * c'est faux, sans dire quoi. `null` : la phrase parle d'autre chose.
 */
export function completerDepense(b: BrouillonDepense, question: QuestionDepense, text: string, now: number, estUnOrdre: (text: string) => boolean = () => false): BrouillonDepense | 'ranger' | 'laisse' | 'encore' | 'quoi' | null {
  const dit = plainOf(text).replace(/^(?:(?:ok|hey|bon|euh) )*jarvis /, '');
  if (!dit) return null;
  if (LAISSE.test(dit)) return 'laisse';
  const ordre = estUnOrdre(text);
  // « -24,90 » : un avoir ne devient pas une dépense parce que le signe s'est perdu. « Non - 45 euros » n'est pas un signe.
  if (/(?:^|\s)[-−–]\d|^\s*[-−–]\s?\d|\d[-−–]\s*(?:€|euros?)?\s*$/iu.test(text) && lireMontantDit(dit.replace(/^\D*/, '')) !== null) return 'encore';
  if (b.avoir && question === 'total' && !ordre && !/\?\s*$/.test(text)) {
    const reponse = reponseAvoir(b, dit);
    if (reponse) return reponse;
  }
  const corrige = ordre ? null : lireCorrection(text, now, b.total);
  if (corrige) return corrige === 'faux' ? 'encore' : appliquerDit(b, corrige);
  if (/\?\s*$/.test(text)) return null;
  if (question === 'ranger' || question === 'quoi') {
    if (question === 'ranger' && OUI.test(dit)) return 'ranger';
    if (NON.test(dit)) return 'quoi';
    // « Non, c'est 45 euros » : le total, relu avant de ranger.
    const montant = ordre ? null : lireMontantDit(dit);
    return montant !== null ? appliquerDit(b, { total: montant }) : redire(dit, ordre);
  }
  if (question === 'total' || question === 'tva') {
    if (question === 'tva' && INCONNU.test(dit)) return { ...b, tva: null, tvaDouteuse: false };
    if (question === 'tva' && SANS_TVA.test(dit)) return appliquerDit(b, { tva: 0 });
    const montant = ordre ? null : question === 'total' ? lireMontantDit(dit) : lireTvaDite(dit, text, b.total);
    if (montant !== null) return appliquerDit(b, question === 'total' ? { total: montant } : { tva: montant });
    // « Oui » à « je lis 42,90 ou 47,90 » ne dit pas lequel.
    return OUI.test(dit) || NON.test(dit) || INCONNU.test(dit) || /%|pour ?cent/i.test(text) ? 'encore' : redire(dit, ordre);
  }
  if (question === 'date') {
    const date = ordre ? null : lireJourPasse(dit, text, now);
    if (date !== null) return appliquerDit(b, { date });
    return OUI.test(dit) || NON.test(dit) || INCONNU.test(dit) ? 'encore' : redire(dit, ordre);
  }
  if (question === 'fournisseur') {
    if (OUI.test(dit) || NON.test(dit) || INCONNU.test(dit)) return 'encore';
    const nom = ordre || AUTRE.test(`${dit} `) || /^(?:attends?|pause|stop)$/.test(dit) ? null : nomDit(text);
    return nom ? appliquerDit(b, { fournisseur: nom }) : redire(dit, ordre);
  }
  return null;
}
