/**
 * Lire une vente dictée (carte 15b) : « j'ai vendu deux bandeaux, trente euros, à livrer vendredi ». Par règles, sans
 * modèle. Pur.
 *
 * Ce qui est flou n'est jamais deviné : un prix pour plusieurs pièces sans « chacun » ni « en tout », « quelques »,
 * « la semaine prochaine ». `questionVente` dit ce qui manque, `completerVente` lit la réponse, une chose à la fois.
 */
import { originalSlice, toPhrase, trimRequest, type Phrase } from '../pensebete/phrase.js';
import { findWhen } from '../pensebete/temps.js';
import type { ContenuCommande, LigneCommande } from './commandes.js';
import { direEuros, lireMontants, lireNombre, lireSortePrix, NOMBRE, type MontantLu } from './montant.js';

export interface PrixDit {
  centimes: number;
  sorte: 'tout' | 'chacun' | null;
}

/** Une vente en train d'être notée. */
export interface Brouillon {
  lignes: { quantite: number | null; quoi: string; prix: PrixDit | null }[];
  /** Un prix donné après plusieurs articles : peut-être pour le tout, peut-être pour le dernier. */
  prix: PrixDit | null;
  /** Il a dit qu'il ne sait pas encore. */
  sansPrix: boolean;
  client: string | null;
  livraison: ContenuCommande['livraison'];
  /** « La semaine prochaine », « bientôt » : les mots dits, pour demander quel jour. */
  jourFlou: string | null;
  dit: string;
}

export type OrdreCommande =
  | { sorte: 'vente'; brouillon: Brouillon }
  /** « Non, quarante euros », « corrige la commande de Camille : samedi ». `cible` vide : la dernière. */
  | { sorte: 'corriger'; cible: string; change: Changement }
  | { sorte: 'annuler' | 'reprendre' | 'livree'; cible: string }
  | { sorte: 'bilan'; mois: { ecart: number } | { mois: number } }
  | { sorte: 'liste' }
  | { sorte: 'exporter' };

export interface Changement {
  prix?: PrixDit;
  livraison?: ContenuCommande['livraison'];
  jourFlou?: string;
  client?: string;
  lignes?: { quantite: number; quoi: string }[];
  /** « Trois, pas deux » : la quantité seule. */
  quantite?: number;
}

const JOURS_MOIS = /^(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|noel|demain|jarvis|euros?)\b/;
const NOM_ORIGINAL = String.raw`(?:(?:M|Mme|Mr|[Mm]onsieur|[Mm]adame)\.?\s+)?\p{Lu}[\p{L}'’-]*(?:\s+(?:(?:de|du|le|la)\s+)?\p{Lu}[\p{L}'’-]*){0,2}`;
/** « à Camille », « pour M. Dupont », « de la part de Karim ». */
const CLIENT = new RegExp(String.raw`(?<![\p{L}])(?:à|a|pour|de la part de|au nom de|client(?:e)?|de|d['’])\s*(?:client(?:e)?\s+)?(${NOM_ORIGINAL})`, 'gu');

/** Une virgule devient un mot : la forme simple la perd, et elle sépare des articles. */
const COUPE = 'vvv';
const marquer = (text: string): string => text.normalize('NFC').replace(/(?<![\p{L}])(Mr?|Mme)\.\s*(?=\p{Lu})/gu, '$1 ').replace(/€/g, ' euros ').replace(/(\d)\s*\u202f\s*(?=\d{3})/g, '$1 ').replace(/[;:!]|,(?!\d)|\.(?=\s|$)/g, ` ${COUPE} `);
const nettoyer = (text: string): string => text.replace(new RegExp(`(?:^|\\s)${COUPE}(?=\\s|$)`, 'g'), ' ').replace(/\s+/g, ' ').trim();

const QTE = `(?:${NOMBRE}(?: fois)?|une dizaine de|une douzaine de|une vingtaine de|une trentaine de|quelques|plusieurs|des|pas mal de|un paquet de|un lot de)`;
const RONDE: Record<string, number> = { 'une douzaine de': 12 };
const VAGUE = /^(?:une dizaine de|une vingtaine de|une trentaine de|quelques|plusieurs|des|pas mal de|un paquet de|un lot de)$/;

const VENDU =
  '(?:(?:et |bon |alors |ca y est |hier |ce matin |tout a l heure |aujourd hui )*(?:j ai|je viens de|on a|on vient de|je lui ai|je leur ai) (?:encore |aussi |juste )?(?:vendu|vendre)(?: vvv)?|(?:note|notes|ajoute|enregistre|rajoute|mets)(?: moi)? une (?:nouvelle |autre )?(?:commande|vente)|(?:une )?(?:nouvelle |autre )?(?:commande|vente)(?= (?:vvv|de|d|pour|a) )|(?:j ai|on a) (?:recu |eu |pris )?une (?:nouvelle |autre )?(?:commande|vente))';
const TETE_VENTE = new RegExp(`^${VENDU}(?= |$)`, 'u');
/** « Camille m'a commandé… » : le nom d'abord, avec sa majuscule. */
const COMMANDE_PAR = new RegExp(String.raw`^\s*(?:[Jj]arvis[\s,]+)?(?:[Bb]on[\s,]+|[Aa]lors[\s,]+|[Ii]l y a\s+)?(${NOM_ORIGINAL}|(?:[Uu]ne?|[Ll]e|[Ll]a|[Mm]on|[Mm]a) client(?:e)?)\s+(?:m['’]a|m['’]en a|nous a|vient de me|vient de nous)\s+(?:command(?:é|er|e)|achet(?:é|er|e)|pris|prendre)(?![\p{L}])`, 'u');

/** Ce qu'on vend sans que ce soit une commande d'atelier : sa voiture, des actions, un repas. */
const PAS_UNE_COMMANDE = /(?:^| )(?:actions?|bitcoins?|cryptos?|voitures?|motos?|maisons?|appart(?:ement)?s?|terrains?|pizzas?|burgers?|sushis?|cafes?|bieres?|verres?|repas|menus?|places? de concert|ame)(?= |$)/;

const JOUR_FLOU = /(?:^| )((?:(?:a livrer|livraison|pour|dans|d ici|vers) )?(?:(?:la |en )?(?:semaine|fin de semaine) prochaine|la semaine|la fin (?:de la semaine|du mois)|fin (?:de semaine|du mois|de mois|(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))|debut (?:de semaine|du mois|(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))|le mois prochain|ce week end|le week end(?: prochain)?|bientot|rapidement|quand (?:je peux|j ai le temps)|(?:quelques|deux ou trois) jours|la rentree|noel))(?= |$)/;
const LIVRER = /(?:(?:a|faut|il faut|dois|doit|je dois|je le|a les) (?:le |la |les |lui )?(?:livrer|rendre|poser|remettre)|livraison(?: prevue)?|livre|livrable|prete?s?|a finir)(?: (?:pour|le|prevue?s?|avant|d ici))*$/;
const POUR = /(?:^| )(?:pour|avant|d ici|le|pour le)$/;
/** « Le 15 », sans le mois : le prochain 15. */
const LE_JOUR = /(?:^| )le (\d{1,2}|premier|1er)(?= |$)(?! (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|\d))/;

interface Morceau {
  debut: number;
  fin: number;
}

/** Remplace un morceau par des espaces, à la même longueur : les places ne bougent pas. */
const effacer = (plain: string, { debut, fin }: Morceau): string => plain.slice(0, debut) + '#'.repeat(fin - debut) + plain.slice(fin);

interface JourLu {
  livraison: ContenuCommande['livraison'];
  flou: string | null;
  morceau: Morceau;
}

/** Le jour de livraison. « J'ai vendu ce matin… » dit quand il a vendu, pas quand il livre. */
function lireJour(plain: string, now: Date): JourLu | null {
  const vague = JOUR_FLOU.exec(plain);
  if (vague) {
    const debut = vague.index + vague[0].length - vague[1]!.length;
    return { livraison: null, flou: vague[1]!, morceau: { debut: avantLivrer(plain, debut), fin: vague.index + vague[0].length } };
  }
  const quantieme = LE_JOUR.exec(plain);
  const quand = quantieme ? null : findWhen(plain, now);
  if (!quantieme && !quand) return null;
  let debut: number;
  let fin: number;
  let at: Date;
  let heure = false;
  if (quantieme) {
    debut = quantieme.index + (quantieme[0].startsWith(' ') ? 1 : 0);
    fin = quantieme.index + quantieme[0].length;
    const jour = /^\d/.test(quantieme[1]!) && quantieme[1] !== '1er' ? Number(quantieme[1]) : 1;
    const base = new Date(now.getFullYear(), now.getMonth() + (jour < now.getDate() ? 1 : 0), jour, 9);
    if (jour < 1 || jour > 31 || base.getDate() !== jour) return null;
    at = base;
    const suite = findWhen(plain.slice(fin), now);
    if (suite?.kind === 'heure' && suite.spans.length === 1 && suite.spans[0]![0] <= 2) {
      at = new Date(base.getFullYear(), base.getMonth(), base.getDate(), suite.at.getHours(), suite.at.getMinutes());
      heure = true;
      fin += suite.spans[0]![1];
    }
  } else {
    debut = Math.min(...quand!.spans.map(([one]) => one));
    fin = Math.max(...quand!.spans.map(([, one]) => one));
    at = quand!.at;
    heure = quand!.kind === 'heure' || quand!.kind === 'duree';
    const dit = plain.slice(debut, fin);
    const annonce = avantLivrer(plain, debut);
    // « Aujourd'hui », « ce matin » sans « à livrer » ni « pour » : le jour de la vente.
    if (annonce === debut && !/^(?:pour|avant|d ici) /.test(dit) && /^(?:aujourd hui|ce matin|ce midi|cet |cette )/.test(dit)) return { livraison: null, flou: null, morceau: { debut, fin } };
    if (quand!.past) return { livraison: null, flou: dit, morceau: { debut: annonce, fin } };
  }
  return { livraison: { at: heure ? at.getTime() : new Date(at.getFullYear(), at.getMonth(), at.getDate(), 9).getTime(), heure }, flou: null, morceau: { debut: avantLivrer(plain, debut), fin } };
}

/** Le début de « à livrer pour … », s'il précède. */
function avantLivrer(plain: string, debut: number): number {
  const avant = plain.slice(0, debut).trimEnd();
  const trouve = LIVRER.exec(avant) ?? POUR.exec(avant);
  return trouve ? trouve.index + (trouve[0].startsWith(' ') ? 1 : 0) : debut;
}

/** Le nom du client, tel qu'il est écrit. La dictée met une majuscule aux noms. */
function lireClient(phrase: Phrase, plain: string, depuis = 0): { nom: string; morceau: Morceau } | null {
  for (const trouve of phrase.original.matchAll(CLIENT)) {
    const nom = trouve[1]!;
    if (JOURS_MOIS.test(toPhrase(nom).plain)) continue;
    const place = trouve.index;
    const fin = place + trouve[0].length;
    const debutPlain = phrase.map.findIndex((one) => one >= place);
    let finPlain = phrase.map.findIndex((one) => one >= fin);
    if (finPlain < 0) finPlain = plain.length;
    // Déjà pris par un prix ou une date.
    if (debutPlain < depuis || plain.slice(debutPlain, finPlain).includes('#')) continue;
    return { nom: nom.replace(/\s+/g, ' ').replace(/^M (?=\p{Lu})/u, 'M. ').trim(), morceau: { debut: debutPlain, fin: finPlain } };
  }
  return null;
}

/** « deux bandeaux », « 3 stickers de 10 cm » dans un bout de phrase libre. */
function lireArticles(phrase: Phrase, plain: string, depuis: number): { quantite: number | null; quoi: string; debut: number }[] {
  const articles: { quantite: number | null; quoi: string; debut: number }[] = [];
  const debut = new RegExp(`(?:^|[ #])(?:(?:et|plus|${COUPE}|de|d|avec|aussi) )*(${QTE}) (?=[a-z])`, 'gu');
  // L'espace d'avant compte : l'article peut commencer là.
  debut.lastIndex = Math.max(0, depuis - 1);
  const places: { q: string; place: number; suite: number }[] = [];
  for (let trouve = debut.exec(plain); trouve; trouve = debut.exec(plain)) {
    const place = trouve.index + trouve[0].lastIndexOf(trouve[1]!);
    const avant = plain.slice(depuis, trouve.index + trouve[0].length - trouve[1]!.length - 1);
    // Un nombre au milieu d'un article (« un logo de 20 centimètres ») n'en commence pas un autre.
    const libre = !places.length || new RegExp(`(?:(?:^| )(?:et|plus|${COUPE})(?: (?:de|d|avec|aussi))?|#) ?$`).test(avant);
    if (libre) places.push({ q: trouve[1]!, place, suite: place + trouve[1]!.length });
    debut.lastIndex = trouve.index + trouve[0].length - 1;
  }
  places.forEach(({ q, suite, place }, index) => {
    const borne = places[index + 1]?.place ?? plain.length;
    const texte = plain.slice(suite, borne);
    const arret = new RegExp(`#| ${COUPE}(?= |$)`).exec(texte)?.index ?? texte.length;
    const fin = suite + texte.slice(0, arret).replace(/(?: (?:et|plus|a|pour|de|d|avec|aussi|au|le|la|vvv))+ ?$/, '').length;
    let quoi = nettoyer(originalSlice(phrase, suite, fin)).replace(/^(?:de |d['’])/, '');
    quoi = quoi.replace(/^(?:fois )?(?:le |la |les )/i, '').slice(0, 200).trim();
    const simple = q.replace(/ fois$/, '');
    if (quoi) articles.push({ quantite: VAGUE.test(simple) ? null : (RONDE[simple] ?? entier(lireNombre(simple))), quoi, debut: place });
  });
  return articles;
}

const entier = (value: number | null): number | null => (value !== null && Number.isInteger(value) && value >= 1 && value <= 100_000 ? value : null);

interface Lu {
  articles: ReturnType<typeof lireArticles>;
  montants: MontantLu[];
  jour: JourLu | null;
  client: string | null;
}

function lireContenu(phrase: Phrase, depuis: number, now: Date, clientApres = 0): Lu {
  let plain = phrase.plain;
  const montants = lireMontants(plain).filter((one) => one.debut >= depuis - 1);
  for (const one of montants) plain = effacer(plain, one);
  // Toute la phrase : « ce matin j'ai vendu… » se lit aussi.
  const jour = lireJour(plain, now);
  if (jour) plain = effacer(plain, jour.morceau);
  const client = lireClient(phrase, plain, clientApres);
  if (client) plain = effacer(plain, client.morceau);
  return { articles: lireArticles(phrase, plain, depuis), montants, jour, client: client?.nom ?? null };
}

/** Chaque prix va à l'article qu'il suit ; un seul prix après plusieurs articles reste à part. */
function assembler({ articles, montants, jour, client }: Lu, dit: string): Brouillon {
  const lignes: Brouillon['lignes'] = articles.map(({ quantite, quoi }) => ({ quantite, quoi, prix: null }));
  let prix: PrixDit | null = null;
  for (const { centimes, sorte, debut } of montants) {
    const place = articles.findLastIndex((one) => one.debut < debut);
    const seul = montants.length === 1 && lignes.length > 1 && place === lignes.length - 1;
    if (seul || (place >= 0 && lignes[place]!.prix) || place < 0) prix ??= { centimes, sorte };
    else lignes[place]!.prix = { centimes, sorte };
  }
  // « Trente euros les deux bandeaux » : le prix d'abord, un seul article.
  if (prix && lignes.length === 1 && !lignes[0]!.prix) {
    lignes[0]!.prix = prix;
    prix = null;
  }
  return { lignes, prix, sansPrix: false, client, livraison: jour?.livraison ?? null, jourFlou: jour?.flou ?? null, dit: dit.trim().slice(0, 1_000) };
}

export type QuestionCommande =
  | { sorte: 'quoi' }
  | { sorte: 'quantite'; ligne: number }
  /** `ligne` -1 : le prix de toute la commande. */
  | { sorte: 'prix'; ligne: number }
  | { sorte: 'tout-ou-chacun'; ligne: number }
  | { sorte: 'jour' };

/** Ce qui manque ou reste flou, une chose à la fois ; `null` : tout est clair. */
export function questionVente(brouillon: Brouillon): { question: QuestionCommande; dite: string } | null {
  const { lignes, prix, sansPrix, jourFlou } = brouillon;
  if (!lignes.length) return { question: { sorte: 'quoi' }, dite: 'Qu’est-ce que tu as vendu, et combien ?' };
  const sansQuantite = lignes.findIndex((one) => one.quantite === null);
  if (sansQuantite >= 0) return { question: { sorte: 'quantite', ligne: sansQuantite }, dite: `Combien de ${lignes[sansQuantite]!.quoi} exactement ?` };
  if (prix && prix.sorte !== 'tout') return { question: { sorte: 'tout-ou-chacun', ligne: -1 }, dite: `${direEuros(prix.centimes)} pour le tout, ou chacun ?` };
  if (!prix) {
    const flou = lignes.findIndex((one) => one.prix && one.prix.sorte === null && one.quantite! > 1);
    if (flou >= 0) return { question: { sorte: 'tout-ou-chacun', ligne: flou }, dite: `${direEuros(lignes[flou]!.prix!.centimes)} en tout${lignes.length > 1 ? ` pour les ${lignes[flou]!.quantite} ${lignes[flou]!.quoi}` : ''}, ou chacun ?` };
    if (!sansPrix) {
      const manque = lignes.findIndex((one) => !one.prix);
      if (manque >= 0 && lignes.every((one) => !one.prix)) return { question: { sorte: 'prix', ligne: lignes.length > 1 ? -1 : 0 }, dite: 'À combien ?' };
      if (manque >= 0) return { question: { sorte: 'prix', ligne: manque }, dite: `Et ${lignes[manque]!.quantite} ${lignes[manque]!.quoi}, à combien ?` };
    }
  }
  if (jourFlou) return { question: { sorte: 'jour' }, dite: 'À livrer quel jour exactement ?' };
  return null;
}

const SAIT_PAS = /^(?:(?:euh|bah|ben|non|bon) )*(?:je (?:ne )?sais pas(?: encore)?|pas encore(?: fixe| decide| de prix)?|on verra|plus tard|aucune? idee|a voir|je te (?:dirai|le dirai)(?: plus tard)?|pas de (?:date|jour|prix)|sans (?:date|prix)|pas de prix pour l instant|peu importe|n importe)(?: (?:jarvis|merci|pour l instant))*$/;
const LAISSE = /^(?:(?:non|bon|euh) )*(?:laisse(?: tomber| ca)?|annule(?: tout| ca| la commande)?|oublie(?: ca)?|stop|arrete|rien)(?: (?:jarvis|merci))*$/;

/** La réponse à `question` ; `laisse` : il abandonne ; `null` : la phrase parle d'autre chose. */
export function completerVente(brouillon: Brouillon, question: QuestionCommande, text: string, now: Date): Brouillon | 'laisse' | null {
  const phrase = toPhrase(marquer(text));
  const dit = trimRequest(toPhrase(text)).text.replace(/^(?:(?:euh|bah|ben|bon|alors|c est|ca fait|disons|je dirais) )+/, '');
  if (LAISSE.test(dit)) return 'laisse';
  // Une vraie réponse est courte et n'est pas une question.
  if (!dit || dit.split(' ').length > 16 || /\?\s*$/.test(text)) return null;
  const lignes = brouillon.lignes.map((one) => ({ ...one }));
  switch (question.sorte) {
    case 'quoi': {
      const lu = lireContenu(phrase, 0, now);
      if (!lu.articles.length) return null;
      const neuf = assembler(lu, `${brouillon.dit} — ${text.trim()}`);
      return { ...neuf, client: neuf.client ?? brouillon.client, prix: neuf.prix ?? (neuf.lignes.length === 1 && neuf.lignes[0]!.prix ? null : brouillon.prix), livraison: neuf.livraison ?? brouillon.livraison, jourFlou: neuf.jourFlou ?? brouillon.jourFlou };
    }
    case 'quantite': {
      const nombre = new RegExp(`^(?:(?:il y en a|j en ai (?:vendu|fait)|environ) )?(${NOMBRE})(?: .*)?$`).exec(dit);
      // « Une douzaine », « une dizaine » : encore flou.
      if (/^(?:une|environ|a peu pres|entre) /.test(dit) && !/^une(?: seule)?$/.test(dit)) return null;
      const quantite = nombre && lireMontants(phrase.plain).length === 0 && dit.split(' ').length <= 6 ? entier(lireNombre(nombre[1]!)) : null;
      if (quantite === null) return null;
      lignes[question.ligne]!.quantite = quantite;
      return { ...brouillon, lignes };
    }
    case 'prix': {
      if (SAIT_PAS.test(dit)) return { ...brouillon, sansPrix: true };
      const [montant, ...autres] = lireMontants(phrase.plain);
      const nu = montant ? null : new RegExp(`^(${NOMBRE})(?: (.+))?$`).exec(dit);
      const centimes = montant?.centimes ?? (nu ? Math.round((lireNombre(nu[1]!) ?? NaN) * 100) : NaN);
      const sorte = montant ? montant.sorte : nu?.[2] ? lireSortePrix(nu[2]) : null;
      if (autres.length || !Number.isFinite(centimes) || (nu?.[2] && !sorte)) return null;
      if (question.ligne < 0) return { ...brouillon, prix: { centimes, sorte } };
      lignes[question.ligne]!.prix = { centimes, sorte };
      return { ...brouillon, lignes };
    }
    case 'tout-ou-chacun': {
      // « Non, 40 euros en tout » corrige et répond à la fois.
      const [montant] = lireMontants(phrase.plain);
      const sorte = montant?.sorte ?? lireSortePrix(dit);
      if (!sorte) return null;
      if (question.ligne < 0) {
        const centimes = montant?.centimes ?? brouillon.prix!.centimes;
        if (sorte === 'tout') return { ...brouillon, prix: { centimes, sorte } };
        return { ...brouillon, prix: null, lignes: lignes.map((one) => ({ ...one, prix: { centimes, sorte } })) };
      }
      lignes[question.ligne]!.prix = { centimes: montant?.centimes ?? lignes[question.ligne]!.prix!.centimes, sorte };
      return { ...brouillon, lignes };
    }
    case 'jour': {
      if (SAIT_PAS.test(dit)) return { ...brouillon, jourFlou: null, livraison: null };
      const jour = lireJour(phrase.plain, now);
      if (!jour) return null;
      return { ...brouillon, livraison: jour.livraison, jourFlou: jour.flou };
    }
  }
}

/** Le brouillon, une fois tout clair. */
export function contenuVente(brouillon: Brouillon): ContenuCommande {
  const lignes = brouillon.lignes.map(
    (one): LigneCommande => ({ quantite: one.quantite!, quoi: one.quoi, prix: brouillon.prix || !one.prix ? null : { centimes: one.prix.centimes, sorte: one.prix.sorte === 'chacun' ? 'chacun' : 'lot' } }),
  );
  return { lignes, total: brouillon.prix?.centimes ?? null, client: brouillon.client, livraison: brouillon.livraison };
}

const seul = (corps: string): RegExp => new RegExp(`^(?:${corps})$`, 'u');
const LA_COMMANDE = '(?:la |ma |cette |l autre )?(?:toute )?(?:derniere )?(?:commande|vente)';
const CIBLE = `${LA_COMMANDE}(?: (?:de|d|du|des|pour|a|avec)(?: (?:la|le|les|l))? (?<cible>.{1,60}?))?`;
const ANNULER = seul(`(?:annule|annuler|supprime|supprimer|efface|effacer|enleve|enlever|retire|retirer) ${CIBLE}`);
const REPRENDRE = seul(`(?:remets|remettre|reprends|reprendre|retablis|retablir|restaure) ${CIBLE}`);
const LIVREE = seul(`(?:(?:j ai (?:livre|rendu|pose|remis)|marque|note) ${CIBLE}(?: comme livree| livree)?|${CIBLE.replace('cible', 'cible2')} (?:est |a ete )(?:livree|rendue|posee|remise))`);
const CORRIGER = new RegExp(`^(?:corrige|corriger|change|changer|modifie|modifier|rectifie|passe|mets) ${LA_COMMANDE}(?: (?:de|d|du|des|pour)(?: (?:la|le|les|l))? (?<cible>[^:]{1,60}?))?(?: (?:vvv|c est|c etait|a(?= \\w)|pour|en|au))+ `, 'u');
/** Juste après l'avoir notée. */
const REPRISE = /^(?:(?:ah |euh |oups |mince |attends |pardon )*(?:non|nan|en fait|pardon|plutot|finalement|c etait|correction|je me suis trompee?|erreur)(?: |$))(?:(?:vvv|non|en fait|plutot|pardon|c est|c etait|a livrer|livraison|pour|mets|il y en a|j en ai vendu) )*/;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const QUAND_MOIS = `(?:ce mois ci|ce mois|du mois|le mois dernier|du mois dernier|(?:en|de|du mois de|d) (?<mois>${MOIS.join('|')}))`;
const BILAN = seul(
  `(?:(?:dis moi |donne moi |alors |et )*(?:(?:combien (?:est ce que )?(?:j ai|ai je|on a) (?:vendu|gagne|encaisse|fait(?: de (?:ventes?|chiffre(?: d affaires)?))?)|(?:j ai|on a) (?:vendu|gagne|encaisse) (?:pour )?combien|(?:c est |quel est |donne moi )?(?:le |mon )?total(?: de(?:s| mes)? (?:ventes|commandes))?|(?:quel est )?(?:le |mon )?chiffre d affaires|(?:mes|les) ventes)(?: ${QUAND_MOIS})))`,
);
const TOTAL_NU = seul('(?:quel est |c est quoi |donne moi )?(?:le |mon )?total (?:de(?:s| mes)|de toutes mes) (?:ventes|commandes)');
const LISTE = seul(
  '(?:(?:dis moi |donne moi |montre moi |montre |lis(?: moi)? |liste(?: moi)? |quelles sont |c est quoi )?(?:mes|les) commandes(?: (?:en cours|a livrer|en attente|a faire|qui restent|du moment))?|(?:quelles commandes|qu est ce que|quoi)(?: (?:il me reste|je dois|j ai|est ce que j ai|est ce que je dois))?(?: a)? livrer(?: (?:cette semaine|demain|bientot|en ce moment))?|(?:j ai|il me reste) (?:quoi|quelles commandes) a livrer|j ai des commandes(?: (?:en cours|a livrer))?)',
);
const EXPORTER = seul('(?:exporte|exporter|sors|sortir|fais|faire|prepare)(?: moi)? (?:(?:un|le) (?:tableau|export|fichier)(?: excel| csv)? (?:de|des|avec) )?(?:mes|les|toutes mes) (?:commandes|ventes)(?: (?:en|dans un|sur) (?:tableau|excel|csv|fichier)(?: excel)?)?|(?:fais|fait|exporte|prepare)(?: moi)? (?:un|le) (?:tableau|export) (?:de mes|des|de toutes mes|avec mes) (?:commandes|ventes)');

function lireChangement(phrase: Phrase, depuis: number, now: Date, clientApres = depuis): Changement | null {
  const lu = lireContenu(phrase, depuis, now, clientApres);
  const change: Changement = {};
  const [montant] = lu.montants;
  if (lu.montants.length > 1) return null;
  if (montant) change.prix = { centimes: montant.centimes, sorte: montant.sorte };
  if (lu.jour?.livraison) change.livraison = lu.jour.livraison;
  else if (lu.jour?.flou) change.jourFlou = lu.jour.flou;
  if (lu.client) change.client = lu.client;
  if (lu.articles.length && lu.articles.every((one) => one.quantite !== null)) change.lignes = lu.articles.map(({ quantite, quoi }) => ({ quantite: quantite!, quoi }));
  else if (!lu.articles.length) {
    const nu = new RegExp(`^(${NOMBRE})(?: (?:vvv )?(?:et )?pas ${NOMBRE})?$`).exec(phrase.plain.slice(depuis).replace(/(?: vvv)+$/, '').trim());
    const quantite = nu && !montant ? entier(lireNombre(nu[1]!)) : null;
    if (quantite) change.quantite = quantite;
  }
  return Object.keys(change).length ? change : null;
}

const nomme = (text: string, simple: string): string => {
  // Le nom tel qu'il est écrit importe peu : la recherche ignore accents et majuscules.
  void text;
  return simple.replace(new RegExp(` ?${COUPE}`, 'g'), '').trim();
};

/**
 * Ce que dit cette phrase des commandes ; `null` : elle n'en parle pas. `juste` : une commande vient d'être notée ici, une
 * correction (« non, quarante euros ») parle d'elle.
 */
export function lireCommande(text: string, now: Date, juste = false): OrdreCommande | null {
  if (!text.trim() || text.length > 1_000 || text.trimStart().startsWith('/')) return null;
  const phrase = toPhrase(marquer(text));
  const { text: dit, offset } = trimRequest(phrase);
  const net = dit.replace(new RegExp(` ${COUPE}(?= |$)`, 'g'), '').replace(new RegExp(`^${COUPE} `), '').trim();
  if (!net) return null;

  const mois = BILAN.exec(net);
  if (mois) return { sorte: 'bilan', mois: mois.groups?.mois ? { mois: MOIS.indexOf(mois.groups.mois) } : { ecart: / mois dernier$/.test(net) ? -1 : 0 } };
  if (TOTAL_NU.test(net)) return { sorte: 'bilan', mois: { ecart: 0 } };
  if (LISTE.test(net)) return { sorte: 'liste' };
  if (EXPORTER.test(net)) return { sorte: 'exporter' };
  if (/\?\s*$/.test(text)) return null;

  for (const [forme, sorte] of [[ANNULER, 'annuler'], [REPRENDRE, 'reprendre'], [LIVREE, 'livree']] as const) {
    const trouve = forme.exec(net);
    if (trouve) return { sorte, cible: nomme(text, trouve.groups?.cible ?? trouve.groups?.cible2 ?? '') };
  }
  const corrige = CORRIGER.exec(dit);
  if (corrige) {
    const change = lireChangement(phrase, offset + corrige[0].length, now);
    return change ? { sorte: 'corriger', cible: nomme(text, corrige.groups?.cible ?? ''), change } : null;
  }
  if (juste) {
    if (/^(?:non )?(?:annule|efface|supprime|retire)(?: la| le| ca| tout)?$/.test(net)) return { sorte: 'annuler', cible: '' };
    const reprise = REPRISE.exec(`${dit} `);
    const change = reprise && dit.split(' ').length <= 16 ? lireChangement(phrase, offset + Math.min(reprise[0].length, dit.length), now, 0) : null;
    if (change) return { sorte: 'corriger', cible: '', change };
  }

  // « Camille m'a commandé… » se lit sur les mots d'origine, pour son nom.
  const par = COMMANDE_PAR.exec(text);
  let depuis: number;
  let client: string | null = null;
  if (par) {
    depuis = toPhrase(marquer(par[0])).plain.length;
    client = /client/i.test(par[1]!) ? null : par[1]!.replace(/\s+/g, ' ');
  } else {
    const tete = TETE_VENTE.exec(dit);
    if (!tete) return null;
    depuis = offset + tete[0].length;
  }
  const lu = lireContenu(phrase, depuis, now);
  const brouillon = assembler(lu, text);
  if (client) brouillon.client = client;
  const nommee = /(?:^| )(?:commande|vente)(?= )/.test(dit.slice(0, 60)) && !par;
  if (PAS_UNE_COMMANDE.test(brouillon.lignes.map((one) => toPhrase(one.quoi).plain).join(' '))) return null;
  // « J'ai vendu ma voiture », « Camille m'a pris la tête » : pas d'article compté, ce n'est pas une commande.
  // « Note une commande », « une commande pour Léa » : seule, ou avec un nom. Tout autre reste parle d'autre chose.
  const reste = phrase.plain.slice(depuis).replace(new RegExp(`(?: |^)${COUPE}(?= |$)`, 'g'), '').trim();
  if (!brouillon.lignes.length && (!nommee || (reste !== '' && !(brouillon.client && reste.split(' ').length <= 5) && !lu.montants.length))) return null;
  // Sans le mot « commande », ni prix, ni jour, ni vente dite : trop peu (« Paul m'a pris un café »).
  if (par && !lu.montants.length && !lu.jour) return null;
  return { sorte: 'vente', brouillon };
}

/** Applique une correction ; `flou` : ce qu'il faut encore demander avant (« 40 € en tout, ou chacun ? »). */
export function corrigerCommande(contenu: ContenuCommande, change: Changement): { contenu: ContenuCommande } | { flou: string } {
  let { lignes, total } = contenu;
  if (change.jourFlou) return { flou: 'Quel jour exactement ? Redis la correction avec le jour.' };
  if (change.lignes) {
    // « Trois bandeaux » corrige la ligne des bandeaux ; sinon c'est un autre article, à la place du seul.
    const cle = (quoi: string): string => toPhrase(quoi).plain.split(' ')[0]!.replace(/[sx]$/, '');
    const neuves = change.lignes;
    if (neuves.length === 1 && lignes.length > 1) {
      const place = lignes.findIndex((one) => cle(one.quoi) === cle(neuves[0]!.quoi));
      if (place < 0) return { flou: `Je ne trouve pas « ${neuves[0]!.quoi} » dans cette commande. Annule-la et redis-la en entier.` };
      lignes = lignes.map((one, index) => (index === place ? { ...one, quantite: neuves[0]!.quantite } : one));
    } else if (neuves.length === 1) lignes = [{ ...lignes[0]!, ...neuves[0]! }];
    else return { flou: 'Pour plusieurs articles, annule la commande et redis-la en entier.' };
  }
  if (change.quantite !== undefined) {
    if (lignes.length > 1) return { flou: 'De quel article ? Redis-le avec son nom, « trois bandeaux » par exemple.' };
    lignes = [{ ...lignes[0]!, quantite: change.quantite }];
  }
  if (change.prix) {
    const { centimes, sorte } = change.prix;
    const plusieurs = lignes.length > 1 || lignes[0]!.quantite > 1;
    if (plusieurs && !sorte) return { flou: `${direEuros(centimes)} en tout, ou chacun ? Redis-le avec « en tout » ou « chacun ».` };
    if (lignes.length > 1) {
      total = sorte === 'tout' ? centimes : null;
      if (sorte === 'chacun') lignes = lignes.map((one) => ({ ...one, prix: { centimes, sorte: 'chacun' as const } }));
    } else {
      total = null;
      lignes = [{ ...lignes[0]!, prix: { centimes, sorte: sorte === 'chacun' ? 'chacun' : 'lot' } }];
    }
  }
  return { contenu: { lignes, total, client: change.client ?? contenu.client, livraison: change.livraison ?? contenu.livraison } };
}
