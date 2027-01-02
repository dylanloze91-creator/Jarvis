/**
 * Lire une vente dictée (carte 15b) : « j'ai vendu deux bandeaux, trente euros, à livrer vendredi ». Par règles, sans
 * modèle. Pur.
 *
 * Ce qui est flou n'est jamais deviné : un prix pour plusieurs pièces sans « chacun » ni « en tout », « quelques »,
 * « la semaine prochaine ». `questionVente` dit ce qui manque, `completerVente` lit la réponse, une chose à la fois.
 */
import { originalSlice, toPhrase, trimRequest, type Phrase } from '../pensebete/phrase.js';
import { findWhen } from '../pensebete/temps.js';
import { direCommande, type ContenuCommande, type LigneCommande } from './commandes.js';
import { CENTS, CHACUN, direEuros, EURO, lireMontants, lireNombre, lireSortePrix, NOMBRE, TOUT, type MontantLu } from './montant.js';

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
  /** Un mot de la phrase n'a pas été compris : Jarvis relit et demande avant de noter. */
  doute: boolean;
  /** « Hier j'ai vendu… » : jours avant aujourd'hui. */
  ilYA: number;
  /** « La semaine prochaine », « bientôt » : les mots dits, pour demander quel jour. */
  jourFlou: string | null;
  dit: string;
}

export type OrdreCommande =
  /** `souhait` : « Zélie veut… » ; si elle a déjà une commande, c'en est peut-être un changement. */
  | { sorte: 'vente'; brouillon: Brouillon; souhait?: true }
  /** « Non, quarante euros », « corrige la commande de Camille : samedi ». `cible` vide : la dernière. */
  | { sorte: 'corriger'; cible: string; derniere?: true; change: Changement }
  /** « Non, … 35 euros … » : une correction, mais pas comprise. Jarvis le dit ; elle ne part jamais à un modèle. */
  | { sorte: 'pas-compris' }
  /** « Non, c'est faux », juste après une commande : quoi ? */
  | { sorte: 'faux' }
  | { sorte: 'annuler' | 'reprendre' | 'livree'; cible: string; derniere?: true }
  | { sorte: 'bilan'; mois: { ecart: number } | { mois: number } | 'jour' | 'semaine' }
  /** `etat` absent : ce qui reste à livrer. */
  | { sorte: 'liste'; etat?: 'livree' | 'annulee' }
  | { sorte: 'exporter' };

export interface Changement {
  prix?: PrixDit;
  livraison?: ContenuCommande['livraison'];
  jourFlou?: string;
  client?: string;
  lignes?: { quantite: number; quoi: string }[];
  /** « Le nombre, c'est trois » : la quantité seule. */
  quantite?: number;
  /** « Non, 35 » : le prix ou le nombre ? `pas` : ce qu'il remplace, quand il l'a dit (« trois, pas deux »). */
  nombre?: number;
  pas?: number;
  /** « Le logo, c'est 55 euros » : l'article nommé, quand la commande en a plusieurs. */
  article?: string;
  /** « Non, en tout » : le même prix, compté autrement. */
  sorte?: 'tout' | 'chacun';
}

/** Ce qu'il remplace : « 35 euros, pas 30 », « vendredi, pas samedi », « Karim, pas Camille ». */
interface Ancien extends Morceau {
  sorte: 'prix' | 'quantite' | 'nombre' | 'jour' | 'nom';
  valeur: number | null;
  /** « Pas deux logos » : le nom dit. */
  quoi: string | null;
  /** « Pas 30 en tout » : le prix d'avant ne dit plus comment compter le nouveau. */
  compte: boolean;
}

const JOURS_MOIS = /^(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|noel|demain|jarvis|euros?)\b/;
const NOM_ORIGINAL = String.raw`(?:(?:M|Mme|Mr|[Mm]onsieur|[Mm]adame)\.?\s+)?\p{Lu}[\p{L}'’-]*(?:\s+(?:(?:de|du|le|la)\s+)?\p{Lu}[\p{L}'’-]*){0,2}`;
/** « à Camille », « pour M. Dupont », « de la part de Karim ». */
const CLIENT = new RegExp(String.raw`(?<![\p{L}])(?:[àÀA]|a|[Pp]our|[Dd]e la part de|[Aa]u nom de|client(?:e)?)\s+(?:client(?:e)?\s+)?(${NOM_ORIGINAL}|(?:la|le|ma|mon) (?:voisine?|collègue|amie?)(?!\p{L}))`, 'gu');

/** « Commande de Marc » : « de » ne dit un client que là ; « un logo d'Audi » est un article. */
const CLIENT_EN_TETE = new RegExp(String.raw`^\s*(?:de|d['’]|pour|à)\s*(${NOM_ORIGINAL})`, 'u');

/** Une virgule devient un mot : la forme simple la perd, et elle sépare des articles. */
const COUPE = 'vvv';
export const marquer = (text: string): string => text.normalize('NFC').replace(/(?<![\p{L}])(Mr?|Mme)\.\s*(?=\p{Lu})/gu, '$1 ').replace(/€/g, ' euros ').replace(/(\d)\s*\u202f\s*(?=\d{3})/g, '$1 ').replace(/[;:!]|,(?!\d)|\.(?=\s|$)/g, ` ${COUPE} `);
const nettoyer = (text: string): string => text.replace(new RegExp(`(?:^|\\s)${COUPE}(?=\\s|$)`, 'g'), ' ').replace(/\s+/g, ' ').trim();

const ENVIRON = '(?:une|deux|trois|quelques) (?:petite )?(?:dizaine|quinzaine|vingtaine|trentaine|quarantaine|cinquantaine|soixantaine|centaine)s? (?:de|d)|quelques|plusieurs|des|pas mal de|un paquet de|un lot de|(?:un|une|deux|trois|quatre|cinq|\\d+) (?:ou|a) (?:deux|trois|quatre|cinq|six|\\d+)';
const QTE = `(?:${ENVIRON}|une douzaine de|${NOMBRE}(?: fois)?)`;
const RONDE: Record<string, number> = { 'une douzaine de': 12 };
const VAGUE = new RegExp(`^(?:${ENVIRON})$`);

const MOMENT = '(?:hier(?: (?:matin|soir|apres midi))?|avant hier|ce matin|ce midi|cet apres midi|ce soir|tout a l heure|aujourd hui|a l instant)';
const VENDU =
  `(?:(?:et|bon|alors|voila|ca y est|vvv|au fait|(?:note|notes|noter|retiens)(?: moi)?(?: que)?|${MOMENT}) )*(?:(?:j ai|je viens de|on a|on vient de|je lui ai|je leur ai) (?:encore |aussi |juste )?(?:vendu|vendre)|(?:note|notes|noter|ajoute|ajouter|enregistre|enregistrer|rajoute|mets)(?: moi)? (?:une|la) (?:nouvelle |autre )?(?:commande|vente)|(?:une )?(?:nouvelle |autre )?(?:commande|vente)(?= (?:vvv|de|d|pour|a) |$)|(?:j ai|on a) (?:recu |eu |pris )?une (?:nouvelle |autre )?(?:commande|vente))`;
const TETE_VENTE = new RegExp(`^${VENDU}(?= |$)`, 'u');
/** « Camille m'a commandé… » : le nom d'abord, avec sa majuscule. */
const COMMANDE_PAR = new RegExp(String.raw`^\s*(?:[Jj]arvis[\s,]+)?(?:(?:[Bb]on|[Aa]lors|[Vv]oilà|[Hh]ier|[Aa]ujourd['’]hui|[Cc]e matin|[Cc]e midi|[Cc]e soir|[Cc]et après-midi|[Nn]ote(?: que)?)[\s,:]+)*(${NOM_ORIGINAL}|(?:[Uu]ne?|[Ll]e|[Ll]a|[Mm]on|[Mm]a) (?:client(?:e)?|voisine?|collègue|ami(?:e)?))\s+(?:m['’]a|m['’]en a|nous a|vient de me|vient de nous)\s+(?:command(?:é|er|e)|achet(?:é|er|e)|pris|prendre)(?![\p{L}])`, 'u');

/** « Zélie veut 20 stickers à 3 euros pièce » : peut-être une commande, relue avant d'être notée. « Elle veut » ne dit pas qui. */
const SOUHAIT_PAR = new RegExp(String.raw`^\s*(?:[Jj]arvis[\s,]+)?(?:(?:[Bb]on|[Aa]lors|[Vv]oilà|[Nn]ote que)[\s,]+)*(?!(?:Il|Elle|Ils|Elles|On|Je|Tu|Qui|Ça)(?!\p{L}))(${NOM_ORIGINAL})\s+(?:veut|voudrait|prend|prendra|aimerait)(?!\p{L})`, 'u');

/** Ce qu'on vend sans que ce soit une commande d'atelier : sa voiture, des actions, un repas. */
const PAS_UNE_COMMANDE = /(?:^| )(?:actions?|bitcoins?|cryptos?|voitures?|motos?|maisons?|appart(?:ement)?s?|terrains?|pizzas?|burgers?|sushis?|cafes?|bieres?|verres?|repas|sandwichs?|menus?|cadeaux?|rendez vous|billets?|etf|peu|places? de concert|ame)(?= |$)/;

/** Rien de tout ça n'est dans le nom d'un article : si c'est là, un bout de la phrase a été mal lu. */
const MAL_LU = /(?:^| )(?:lieu|pas|ou|non|commandes?|ventes?|plutot|finalement|euros?|centimes?|livre[rsz]?|livraison|acompte|avance|remise|reduction|port|frais|paye[es]?|payer|entre|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|semaine|jours?|mois|demain|hier|chacune?|chaque|seule?s?|lots? de|et|je|tu|il|elle|on|que|qui|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|quarante|cinquante|soixante|cent)(?= |$)/;
/** « Deux bandeaux, un rouge et un noir » : le détail des deux, pas deux de plus. */
const DETAIL = /^(?:rouge|noir|blanc|bleu|vert|jaune|gris|dore|argente|rose|orange|violet|grand|petit|autre|gros|mat|brillant|pour)e?s?(?: |$)/;
/** Ce qui reste d'une phrase entièrement comprise. */
const LIAISON = /^(?:et|vvv|a|au|pour|de|d|le|la|les|l|avec|aussi|plus|en|c|est|ca|fait|alors|voila|bon|merci|jarvis|client|cliente|euh|il|elle|faut|dois|je|lui|bien|du|coup|s|te|plait|stp|chez|moi|vendue?s?|prix|total|tout|qui|sera|encore|donc|bah|ben|disons)$/;

const JOUR_FLOU = /(?:^| )((?:(?:a livrer|livraison|pour|dans|d ici|vers) )?(?:(?:la |en )?(?:semaine|fin de semaine) prochaine|(?:cette|la|cette fin de|milieu de|mi) semaine|(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) en huit|(?:mi|en) (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)|un mois|(?:sous )?(?:huit|quinze) jours|la fin (?:de la semaine|du mois)|fin (?:de semaine|du mois|de mois|(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))|debut (?:de semaine|du mois|(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))|le mois prochain|ce week end|le week end(?: prochain)?|bientot|rapidement|quand (?:je peux|j ai le temps)|(?:quelques|deux ou trois) jours|la rentree|noel))(?= |$)/;
const LIVRER = /(?:(?:a|faut|il faut|dois|doit|je dois|je le|a les) (?:le |la |les |lui )?(?:livrer|rendre|poser|remettre)|livraison(?: prevue)?|livre|livrable|prete?s?|a finir)(?: (?:pour|le|prevue?s?|avant|d ici))*$/;
const POUR = /(?:^| )(?:pour|avant|d ici|le|pour le)$/;
export const SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export const MOIS_DITS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
export const QUANTIEME = '(?:\\d{1,2}|premier|1er|vingt et un|vingt (?:deux|trois|quatre|cinq|six|sept|huit|neuf)|trente et un|trente|vingt|deux|trois|quatre|cinq|six|sept|huit|neuf|dix sept|dix huit|dix neuf|dix|onze|douze|treize|quatorze|quinze|seize)';
/** « Le 15 », « le quinze janvier », « samedi 9 », « le 15/01 ». */
const DATE = new RegExp(`(?:^| )(?:(?<js>${SEMAINE.join('|')}) (?:le )?|le )(?<q>${QUANTIEME})(?: (?:(?<m>${MOIS_DITS.join('|')})|(?<mm>\\d{2})(?= |$)))?(?= |$)(?! ?(?:h|heures?|euros?|bandeaux?|stickers?|logos?)(?: |$))`, 'g');

export interface Morceau {
  debut: number;
  fin: number;
}

/** Remplace un morceau par des espaces, à la même longueur : les places ne bougent pas. */
export const effacer = (plain: string, { debut, fin }: Morceau): string => plain.slice(0, debut) + '#'.repeat(fin - debut) + plain.slice(fin);

interface JourLu {
  livraison: ContenuCommande['livraison'];
  flou: string | null;
  ilYA: number;
  morceaux: Morceau[];
}

/** Une date chiffrée ; `null` dans `at` : elle n'existe pas, ou son jour de la semaine ne va pas avec. */
function lireDate(plain: string, now: Date): (Morceau & { at: Date | null }) | null {
  DATE.lastIndex = 0;
  const trouve = DATE.exec(plain);
  if (!trouve) return null;
  const { js, q, m, mm } = trouve.groups!;
  const jour = q === 'premier' || q === '1er' ? 1 : (lireNombre(q!) ?? 0);
  const dit = m ? MOIS_DITS.indexOf(m) : mm ? Number(mm) - 1 : null;
  const place = { debut: trouve.index + (trouve[0].startsWith(' ') ? 1 : 0), fin: trouve.index + trouve[0].length };
  let at = new Date(now.getFullYear(), dit ?? now.getMonth() + (jour < now.getDate() ? 1 : 0), jour, 9);
  if (dit !== null && at.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) at = new Date(now.getFullYear() + 1, dit, jour, 9);
  const vrai = jour >= 1 && jour <= 31 && (dit === null || (dit >= 0 && dit < 12)) && at.getDate() === jour && (!js || SEMAINE[at.getDay()] === js);
  return { ...place, at: vrai ? at : null };
}

/**
 * Le jour de livraison. « Ce matin », « hier » disent quand il a vendu, pas quand il livre : ils sont mis de côté et la
 * lecture continue. Deux jours de livraison, ou un jour impossible : flou, donc demandé.
 */
function lireJour(depart: string, now: Date): JourLu | null {
  let plain = depart;
  const lu: JourLu = { livraison: null, flou: null, ilYA: 0, morceaux: [] };
  const prendre = (morceau: Morceau): void => {
    lu.morceaux.push(morceau);
    plain = effacer(plain, morceau);
  };
  const vendu = /(?:^| )(avant hier|hier)(?: (?:matin|soir|apres midi|midi))?(?= |$)/.exec(plain);
  if (vendu) {
    lu.ilYA = vendu[1] === 'hier' ? 1 : 2;
    prendre({ debut: vendu.index + (vendu[0].startsWith(' ') ? 1 : 0), fin: vendu.index + vendu[0].length });
  }
  const vague = JOUR_FLOU.exec(plain);
  if (vague) {
    const debut = vague.index + vague[0].length - vague[1]!.length;
    lu.flou = vague[1]!;
    prendre({ debut: avantLivrer(plain, debut), fin: vague.index + vague[0].length });
  }
  for (let tour = 0; tour < 4; tour += 1) {
    const date = lireDate(plain, now);
    const quand = date ? null : findWhen(plain, now);
    if (!date && !quand) break;
    let debut: number;
    let fin: number;
    let at: Date | null;
    let heure = false;
    if (date) {
      ({ debut, fin, at } = date);
      const suite = findWhen(plain.slice(fin), now);
      if (at && suite?.kind === 'heure' && suite.spans.length === 1 && suite.spans[0]![0] <= 2) {
        at = new Date(at.getFullYear(), at.getMonth(), at.getDate(), suite.at.getHours(), suite.at.getMinutes());
        heure = true;
        fin += suite.spans[0]![1];
      }
    } else {
      debut = Math.min(...quand!.spans.map(([one]) => one));
      fin = Math.max(...quand!.spans.map(([, one]) => one));
      at = quand!.past ? null : quand!.at;
      heure = quand!.kind === 'heure' || quand!.kind === 'duree';
      // Une heure seule (« à 14 h ») ne dit pas quel jour.
      if (quand!.kind === 'heure' && quand!.spans.length === 1 && !/(?:demain|aujourd|soir|matin|midi)|(?:di|che) /.test(`${plain.slice(debut, fin)} `)) at = null;
      if (avantLivrer(plain, debut) === debut && /^(?:aujourd hui|ce matin|ce midi|cet |cette |ce soir)/.test(plain.slice(debut, fin))) {
        prendre({ debut, fin });
        continue;
      }
    }
    if (!at) lu.flou ??= plain.slice(debut, fin);
    else {
      const livraison = { at: heure ? at.getTime() : new Date(at.getFullYear(), at.getMonth(), at.getDate(), 9).getTime(), heure };
      if (lu.livraison && lu.livraison.at !== livraison.at) lu.flou ??= plain.slice(debut, fin);
      lu.livraison ??= livraison;
    }
    prendre({ debut: avantLivrer(plain, debut), fin });
  }
  if (lu.flou) lu.livraison = null;
  return lu.morceaux.length ? lu : null;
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
    return { nom: nom.replace(/\s+/g, ' ').replace(/^M (?=\p{Lu})/u, 'M. ').replace(/^mon /, 'le ').replace(/^ma /, 'la ').trim(), morceau: { debut: debutPlain, fin: finPlain } };
  }
  return null;
}

/** « deux bandeaux », « 3 stickers de 10 cm » dans un bout de phrase libre. */
function lireArticles(phrase: Phrase, plain: string, depuis: number): { quantite: number | null; quoi: string; debut: number; fin: number }[] {
  const articles: { quantite: number | null; quoi: string; debut: number; fin: number }[] = [];
  const debut = new RegExp(`(?:^|[ #])(?:(?:et|plus|${COUPE}|de|d|avec|aussi) )*(${QTE}) (?!(?:et|${COUPE}) )(?=[a-z])`, 'gu');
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
    if (quoi) articles.push({ quantite: VAGUE.test(simple) ? null : (RONDE[simple] ?? entier(lireNombre(simple))), quoi, debut: place, fin });
  });
  return articles;
}

const entier = (value: number | null): number | null => (value !== null && Number.isInteger(value) && value >= 1 && value <= 100_000 ? value : null);

interface Lu {
  articles: ReturnType<typeof lireArticles>;
  montants: MontantLu[];
  jour: JourLu | null;
  client: string | null;
  /** Les mots que rien n'explique. */
  reste: string[];
}

function lireContenu(phrase: Phrase, depuis: number, now: Date, clientApres = 0): Lu {
  let plain = phrase.plain;
  const montants = lireMontants(plain).filter((one) => one.debut >= depuis - 1);
  for (const one of montants) plain = effacer(plain, one);
  // Toute la phrase : « ce matin j'ai vendu… » se lit aussi.
  const jour = lireJour(plain, now);
  for (const one of jour?.morceaux ?? []) plain = effacer(plain, one);
  const client = lireClient(phrase, plain, clientApres);
  if (client) plain = effacer(plain, client.morceau);
  // Un second nom : à qui est la commande ?
  const autre = client && lireClient(phrase, plain, clientApres);
  const articles = lireArticles(phrase, plain, depuis);
  for (const one of articles) plain = effacer(plain, one);
  const reste = plain.slice(depuis).split(/[ #]+/).filter((mot) => mot && !LIAISON.test(mot));
  return { articles, montants, jour, client: client?.nom ?? null, reste: autre ? [...reste, 'nom'] : reste };
}

/** Tout est compris : aucun mot en trop, et aucun nom d'article qui en a avalé. */
const toutCompris = ({ articles, reste }: Lu): boolean => !reste.length && !articles.some((one) => MAL_LU.test(plainDe(one.quoi)) || DETAIL.test(plainDe(one.quoi)));
const plainDe = (text: string): string => toPhrase(text).plain;

/** « Bandeaux à 30 et un… » : un prix sans « euros » resté dans le nom. Aucun prix n'est alors sûr. */
const PRIX_RESTE = new RegExp(`(?:^| )a ${NOMBRE}(?= (?:et|ou)(?: |$)|$)`);

/** Chaque prix va à l'article qu'il suit ; un seul prix après plusieurs articles reste à part. */
function assembler(lu: Lu, dit: string): Brouillon {
  const { jour, client, reste } = lu;
  let { articles, montants } = lu;
  const prixPerdu = articles.some((one) => PRIX_RESTE.test(plainDe(one.quoi)));
  if (prixPerdu) {
    montants = [];
    articles = articles.map((one) => ({ ...one, quoi: one.quoi.replace(/(?:^|\s+)à\s+[^à]*$/u, '') })).filter((one) => one.quoi);
  }
  const lignes: Brouillon['lignes'] = articles.map(({ quantite, quoi }) => ({ quantite, quoi, prix: null }));
  let prix: PrixDit | null = null;
  // « 45 euros moins 10 euros de remise » : plus de prix que d'articles, aucun n'est le bon. Il sera demandé.
  for (const { centimes, sorte, debut } of montants.length > Math.max(1, articles.length) ? [] : montants) {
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
  return { lignes, prix, sansPrix: false, client, livraison: jour?.livraison ?? null, jourFlou: jour?.flou ?? (reste.some((mot) => /^livr/.test(mot)) && !jour?.livraison ? 'livrer' : null), ilYA: jour?.ilYA ?? 0, doute: prixPerdu || !toutCompris(lu), dit: dit.trim().slice(0, 1_000) };
}

export type QuestionCommande =
  | { sorte: 'quoi' }
  | { sorte: 'quantite'; ligne: number }
  /** `ligne` -1 : le prix de toute la commande. */
  | { sorte: 'prix'; ligne: number }
  | { sorte: 'tout-ou-chacun'; ligne: number }
  | { sorte: 'jour' }
  /** « J'ai compris : …. C'est bien ça ? » */
  | { sorte: 'relire' };

/** Ce qui manque ou reste flou, une chose à la fois ; `null` : tout est clair. */
export function questionVente(brouillon: Brouillon, now = new Date()): { question: QuestionCommande; dite: string } | null {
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
  if (brouillon.doute) return { question: { sorte: 'relire' }, dite: `J’ai compris : ${direCommande(contenuVente(brouillon), now.getTime())}. C’est bien ça ?` };
  return null;
}

const SAIT_PAS = /^(?:(?:euh|bah|ben|non|bon) )*(?:je (?:ne )?sais pas(?: encore)?|pas encore(?: fixe| decide| de prix)?|on verra|plus tard|aucune? idee|a voir|je te (?:dirai|le dirai)(?: plus tard)?|pas de (?:date|jour|prix)|sans (?:date|prix)|pas de prix pour l instant|peu importe|n importe)(?: (?:jarvis|merci|pour l instant))*$/;
const LAISSE = /^(?:(?:non|bon|euh) )*(?:laisse(?: tomber| ca)?|annule(?: tout| ca| la commande)?|oublie(?: ca)?|stop|arrete|rien)(?: (?:jarvis|merci))*$/;

const NON = /^(?:non|nan|pas du tout|pas exactement|c est faux|c est pas ca|ce n est pas ca)(?: .*)?$/;
const OUI = /^(?:(?:oui|ouais|ok|exact|exactement|parfait|voila|c est (?:bien )?(?:ca|bon)|tout a fait|d accord|note(?: la| le| ca)?|merci|jarvis) ?)+$/;

/**
 * Le premier jour que « la semaine prochaine », « fin janvier »… peuvent désigner ; `null` : ces mots n'en disent pas.
 * `semaine` : une semaine précise, où « le 5 » reste une date.
 */
function auPlusTot(flou: string, now: Date): { jour: Date; semaine: boolean } | null {
  const [a, m, j] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const apres = (jours: number): { jour: Date; semaine: boolean } => ({ jour: new Date(a, m, j + jours), semaine: true });
  if (/semaine prochaine/.test(flou)) return apres(7 - ((now.getDay() + 6) % 7));
  if (/ en huit/.test(flou)) return apres(7);
  if (/^(?:(?:a livrer|livraison|pour) )?dans (?:huit jours|quinze jours|un mois)/.test(flou)) return apres(/huit/.test(flou) ? 4 : /quinze/.test(flou) ? 11 : 25);
  const mois = (dans: number, quantieme: number): { jour: Date; semaine: boolean } => ({ jour: new Date(Math.max(new Date(a, m + dans, quantieme).getTime(), new Date(a, m, j).getTime())), semaine: false });
  if (/le mois prochain/.test(flou)) return mois(1, 1);
  const quand = /(?:^| )(mi|en|debut|fin)(?: du)?(?: de)? (mois|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)$/.exec(flou);
  if (!quand) return null;
  const [, partie, nom] = quand;
  const quantieme = partie === 'fin' ? 20 : partie === 'mi' ? 10 : 1;
  if (nom === 'mois') return mois(partie === 'debut' && j > 10 ? 1 : 0, quantieme);
  return mois((MOIS_DITS.indexOf(nom!) - m + 12) % 12, quantieme);
}

/**
 * La réponse à « quel jour exactement ? » se compte à partir de ce qu'il avait déjà dit : après « la semaine prochaine »,
 * « jeudi » est celui de la semaine prochaine. Une date entière, « demain », « ce jeudi » restent tels quels.
 */
export function recaler(flou: string, livraison: NonNullable<ContenuCommande['livraison']>, text: string, now: Date): NonNullable<ContenuCommande['livraison']> {
  const debut = auPlusTot(flou, now);
  const dit = toPhrase(marquer(text)).plain;
  if (!debut || livraison.at >= debut.jour.getTime()) return livraison;
  if (new RegExp(`(?:^| )(?:demain|aujourd hui|ce (?:${SEMAINE.join('|')})|${MOIS_DITS.join('|')})(?= |$)`).test(dit)) return livraison;
  if (!debut.semaine && / prochain(?= |$)/.test(dit)) return livraison;
  const jour = new Date(livraison.at);
  DATE.lastIndex = 0;
  const date = DATE.exec(dit)?.groups;
  if (date) {
    if (date.js || date.mm || debut.semaine) return livraison;
    const quantieme = jour.getDate();
    while (jour < debut.jour) jour.setMonth(jour.getMonth() + 1);
    // Un « 31 » qui n'existe pas ce mois-là : laissé tel qu'il a été dit.
    if (jour.getDate() !== quantieme) return livraison;
  } else {
    if (!dit.split(' ').includes(SEMAINE[jour.getDay()]!)) return livraison;
    while (jour < debut.jour) jour.setDate(jour.getDate() + 7);
  }
  return { ...livraison, at: jour.getTime() };
}

/**
 * La réponse à `question` ; `laisse` : il abandonne ; `encore` : une réponse, mais pas comprise ; `null` : la phrase parle
 * d'autre chose. Chaque mot doit être compris : « rappelle-moi de payer 50 euros » n'est pas un prix de vente.
 */
export function completerVente(brouillon: Brouillon, question: QuestionCommande, text: string, now: Date): Brouillon | 'laisse' | 'encore' | null {
  const dit = trimRequest(toPhrase(marquer(text))).text.replace(new RegExp(` ?${COUPE}(?= |$)`, 'g'), '').trim().replace(/^(?:(?:euh|bah|ben|bon|alors|c est|ca fait|disons|je dirais) )+/, '');
  if (LAISSE.test(dit) || (question.sorte === 'relire' && NON.test(dit))) return 'laisse';
  if (!dit || dit.split(' ').length > 20 || /\?\s*$/.test(text)) return null;
  const reponse = lireReponse(brouillon, question, text, dit, now) ?? lireRetouche(brouillon, question, text, now);
  if (reponse === 'encore') return reponse;
  if (reponse) {
    const neuf = reponse.livraison && reponse.livraison.at !== brouillon.livraison?.at;
    return brouillon.jourFlou && neuf ? { ...reponse, livraison: recaler(brouillon.jourFlou, reponse.livraison!, text, now) } : reponse;
  }
  // Courte, avec un nombre ou « tout » : c'était sans doute la réponse. Redemander vaut mieux que perdre la vente.
  return dit.split(' ').length <= (/^(?:non|pas|en fait|c est)(?= )/.test(dit) ? 12 : 6) && /(?:^| )(?:tout|tous|chacune?|chaque|piece|euros?|\d+)(?= |$)/.test(dit) && !/(?:^| )(?:minutes?|heures?|combien|font|fois|degres?|dollars?|dois|cent|du tout|volume|minuteur|rappelle|mets|met|monte|baisse)(?= |$)/.test(dit) ? 'encore' : null;
}

/**
 * « Non, c'est 35 euros, pas 30 », « non, trois bandeaux » pendant une question : la vente en cours change, et ce qui
 * manque encore est demandé. Sinon la vente serait perdue.
 */
function lireRetouche(brouillon: Brouillon, question: QuestionCommande, text: string, now: Date): Brouillon | 'encore' | null {
  const phrase = toPhrase(marquer(text));
  const { text: dit, offset } = trimRequest(phrase);
  const lu = lireCorrection(phrase, dit, offset, now, contenuVente(brouillon));
  if (lu?.sorte === 'pas-compris') return 'encore';
  if (lu?.sorte !== 'corriger') {
    // « C'est pour Paul » : le client seul, oublié dans la vente.
    const pour = /^(?:c est )?(?:pour|a) /.test(dit) ? lireChangement(phrase, offset, now) : null;
    return pour?.client && Object.keys(pour).length === 1 ? { ...brouillon, client: pour.client } : null;
  }
  if (lu.change.article || lu.change.sorte) return 'encore';
  const { prix, quantite, nombre, pas, lignes: neuves, client, livraison, jourFlou } = lu.change;
  const lignes = brouillon.lignes.map((one) => ({ ...one }));
  const seule = lignes.length === 1 ? lignes[0]! : null;
  let commun = brouillon.prix;
  if (neuves) {
    if (!seule || neuves.length > 1 || cleArticle(neuves[0]!.quoi) !== cleArticle(seule.quoi)) return 'encore';
    Object.assign(seule, neuves[0]);
  }
  const combien = quantite ?? (nombre !== undefined && seule && pas === seule.quantite && pas !== (seule.prix?.centimes ?? 0) / 100 ? nombre : undefined);
  if (combien !== undefined) {
    if (!seule) return 'encore';
    seule.quantite = combien;
  } else if (nombre !== undefined) return 'encore';
  if (prix) {
    const place = question.sorte === 'prix' || question.sorte === 'tout-ou-chacun' ? question.ligne : seule ? 0 : -1;
    if (place < 0) commun = prix;
    else lignes[place]!.prix = prix;
  }
  return { ...brouillon, lignes, prix: commun, client: client ?? brouillon.client, livraison: livraison ?? (jourFlou ? null : brouillon.livraison), jourFlou: livraison ? null : (jourFlou ?? brouillon.jourFlou) };
}

/** « bandeaux rouges » → « bandeau » : le premier mot, sans pluriel. */
export const cleArticle = (quoi: string): string => toPhrase(quoi).plain.split(' ')[0]!.replace(/[sx]$/, '');

function lireReponse(brouillon: Brouillon, question: QuestionCommande, text: string, dit: string, now: Date): Brouillon | null {
  const phrase = toPhrase(marquer(text));
  const lignes = brouillon.lignes.map((one) => ({ ...one }));
  const lu = lireContenu(phrase, 0, now);
  // « En tout, à livrer samedi » : le jour dit avec la réponse n'est pas perdu.
  const jour = lu.jour && !lu.jour.ilYA ? { livraison: lu.jour.livraison, jourFlou: lu.jour.flou } : {};
  const politesse = (mots: readonly string[]): boolean => mots.every((mot) => /^(?:oui|non|ouais|ok|quarante|euh|ah|jarvis|merci|par)$/.test(mot));
  switch (question.sorte) {
    case 'relire':
      if (OUI.test(dit)) return { ...brouillon, doute: false };
      return null;
    case 'quoi': {
      if (!lu.articles.length || !toutCompris(lu)) return null;
      const neuf = assembler(lu, `${brouillon.dit} — ${text.trim()}`.slice(0, 1_000));
      return { ...neuf, ilYA: brouillon.ilYA, doute: brouillon.doute, client: neuf.client ?? brouillon.client, prix: neuf.prix ?? (neuf.lignes.length === 1 && neuf.lignes[0]!.prix ? null : brouillon.prix), livraison: neuf.livraison ?? brouillon.livraison, jourFlou: neuf.jourFlou ?? brouillon.jourFlou };
    }
    case 'quantite': {
      const nom = plainDe(lignes[question.ligne]!.quoi).split(' ')[0]!;
      const nombre = new RegExp(`^(?:(?:il y en a|il y en avait|j en ai (?:vendu|fait)|exactement) )?(${NOMBRE})(?: ${nom}| exactement| en tout| jarvis)*$`).exec(dit);
      const quantite = /^une douzaine$/.test(dit) ? 12 : nombre ? entier(lireNombre(nombre[1]!)) : null;
      if (quantite === null) return null;
      lignes[question.ligne]!.quantite = quantite;
      return { ...brouillon, lignes };
    }
    case 'prix': {
      if (SAIT_PAS.test(dit)) return { ...brouillon, sansPrix: true };
      const nu = lu.montants.length ? null : new RegExp(`^(${NOMBRE})(?: (.+))?$`).exec(dit);
      const sorteNue = nu?.[2] ? lireSortePrix(nu[2]) : null;
      const centimes = lu.montants.length === 1 ? lu.montants[0]!.centimes : nu ? Math.round((lireNombre(nu[1]!) ?? NaN) * 100) : NaN;
      if (!Number.isFinite(centimes) || (nu?.[2] && !sorteNue) || (!nu && (lu.articles.length || !politesse(lu.reste)))) return null;
      const prix = { centimes, sorte: nu ? sorteNue : lu.montants[0]!.sorte };
      if (question.ligne < 0) return { ...brouillon, ...(nu ? {} : jour), prix };
      lignes[question.ligne]!.prix = prix;
      return { ...brouillon, ...(nu ? {} : jour), lignes };
    }
    case 'tout-ou-chacun': {
      let plain = phrase.plain;
      for (const one of lu.jour?.morceaux ?? []) plain = effacer(plain, one);
      const court = plain.replace(new RegExp(`#+|(?:^| )(?:${COUPE}|oui|non|euh|merci|jarvis|a livrer|c est|ca fait|bah|ben)(?= |$)`, 'g'), ' ').replace(/ +/g, ' ').trim();
      const nu = new RegExp(`^(${NOMBRE})(?: ?(?:euros?|balles))? (.+)$`).exec(court);
      const sorte = (/(?:^| )c est tout$/.test(dit) || dit === 'tout' && /c.est tout/iu.test(text) ? null : lireSortePrix(court.replace(/ et(?: c est)?$/, '').replace(/^((?:pour )?(?:les|tous les) [a-z\d]+) [a-z]+$/, '$1'))) ?? (nu ? lireSortePrix(nu[2]!) : null);
      if (!sorte) return null;
      const dite = nu && !lireSortePrix(court) ? lireNombre(nu[1]!) : null;
      const ancien = question.ligne < 0 ? brouillon.prix! : lignes[question.ligne]!.prix!;
      const prix = { centimes: lu.montants.length === 1 ? lu.montants[0]!.centimes : dite !== null ? Math.round(dite * 100) : ancien.centimes, sorte };
      if (question.ligne >= 0) lignes[question.ligne]!.prix = prix;
      else if (sorte === 'chacun') return { ...brouillon, ...jour, prix: null, lignes: lignes.map((one) => ({ ...one, prix })) };
      else return { ...brouillon, ...jour, prix };
      return { ...brouillon, ...jour, lignes };
    }
    case 'jour': {
      if (SAIT_PAS.test(dit)) return { ...brouillon, jourFlou: null, livraison: null };
      if (!lu.jour || lu.jour.ilYA || lu.articles.length || lu.montants.length || !politesse(lu.reste)) return null;
      return { ...brouillon, livraison: lu.jour.livraison, jourFlou: lu.jour.flou };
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
const ANNULER = seul(`(?:annules?|annuler|supprime|supprimer|efface|effacer|enleve|enlever|retire|retirer) ${CIBLE}`);
const REPRENDRE = seul(`(?:remets|remettes|remettre|reactive|reactiver|reprends|reprendre|retablis|retablir|restaure) ${CIBLE}`);
const LIVREE = seul(`(?:j ai (?:livre|rendu|pose|remis) ${CIBLE}|(?:marque|note) ${CIBLE.replace('cible', 'cible3')} (?:comme )?livree|${CIBLE.replace('cible', 'cible2')} (?:est |a ete )(?:livree|rendue|posee|remise))`);
const CORRIGER = new RegExp(`^(?:corrige|corriger|change|changer|modifie|modifier|rectifie|passe|mets|decale|decaler|repousse|avance) (?:(?:la date|le jour|le prix|la livraison) (?:de|d) )?${LA_COMMANDE}(?: (?:de|d|du|des|pour)(?: (?:la|le|les|l))? (?<cible>[^:]{1,60}?))?(?= (?:vvv|c est|c etait|a|pour|en|au|le) )(?: (?:vvv|c est|c etait|en|au))* ?`, 'u');
/** Juste après l'avoir notée. */
const REPRISE = /^(?:(?:ah |euh |oups |mince |attends |pardon |mais |bah |ben )*(?:non|nan|en fait|en realite|pardon|plutot|finalement|c etait|correction|(?:je me suis|tu t es) trompee?|erreur|oups|c est faux|c est pas (?:ca|le bon prix)|si)(?: |$))(?:(?:vvv|non|en fait|plutot|pardon|c est|c etait|ce n est|ce n etait|j (?:ai|avais) dit|je t ai dit|je voulais dire|je (?:l|les) ai(?= vendu)|(?:il|elle) (?:m|l) a paye|a livrer|(?:la )?livraison|pour(?! (?:cent|le|la|les) )|il y en a|j en ai vendu) )*/;
const QUAND_MOIS = `(?:ce mois ci|ce mois|du mois|le mois dernier|du mois dernier|aujourd hui|cette semaine|(?:en|de|du mois de|d) (?<mois>${MOIS_DITS.join('|')}))`;
const BILAN = seul(
  `(?:(?:dis moi |donne moi |alors |et )*(?:(?:combien (?:est ce que )?(?:j ai|ai je|on a) (?:vendu|gagne|encaisse|fait(?: de (?:ventes?|chiffre(?: d affaires)?))?)|(?:j ai|on a) (?:vendu|gagne|encaisse) (?:pour )?combien|(?:c est |quel est |donne moi )?(?:le |mon )?total(?: de(?:s| mes)? (?:ventes|commandes))?|(?:quel est )?(?:le |mon )?chiffre d affaires|(?:mes|les) ventes)(?: ${QUAND_MOIS}))|combien (?:est ce que )?j ai (?:vendu|gagne))`,
);
const TOTAL_NU = seul('(?:quel est |c est quoi |donne moi )?(?:le |mon )?total (?:de(?:s| mes)|de toutes mes) (?:ventes|commandes)');
const LISTE = seul(
  '(?:(?:dis moi |donne moi |montre moi |montre |lis(?: moi)? |liste(?: moi)? |quelles sont |c est quoi )?(?:mes|les) commandes(?: (?:en cours|a livrer|en attente|a faire|qui restent|du moment))?|(?:quelles commandes|qu est ce que?|quoi)(?: (?:il me reste|qu il me reste|je dois|j ai|est ce que j ai|est ce que je dois))?(?: a)? livrer(?: (?:cette semaine|demain|bientot|en ce moment|aujourd hui))?|(?:j ai|il me reste) (?:quoi|quelles commandes) a livrer|j ai des commandes(?: (?:en cours|a livrer))?)',
);
const LISTE_DITE = seul(
  '(?:ou en sont|ou j en suis (?:de|dans|avec)) (?:mes|les) commandes|(?:fais|donne|dis|montre|lis)(?: moi)? (?:la |une )?liste (?:de mes|des|de toutes mes) commandes|(?:quelles commandes (?:tu as|t as|as tu)|(?:tu as|t as) (?:note|enregistre) quoi comme commandes?)(?: (?:notees|enregistrees))?|(?:est ce qu )?(?:il )?y a (?:encore )?des commandes (?:en cours|a livrer|en attente)|(?:je dois|il faut que je) livrer? qui|qui (?:est ce que )?(?:je dois|il me reste a) livrer|quelles commandes (?:me|il me) restent?(?: a livrer)?',
);
const UNE_EN_COURS = seul('(?:est ce que )?(?:j ai|il me reste|on a) (?:encore |toujours )?une commande (?:en cours|a livrer|en attente)');
/** Les mots d'une question sur ses commandes : « quelles commandes j'ai en cours ? », « j'ai quoi comme commandes ? ». */
const MOTS_LISTE = /^(?:dis|rappelle|deja|ne|on|tu|t|as|a|donne|montre|lis|liste|moi|quelles?|sont|est|ce|que|qu|qui|c|quoi|combien|de|d|des|mes|les|toutes|comme|j|ai|je|dois|il|y|a|me|reste|restent|encore|toujours|en|cours|livrer|preparer|faire|attente|du|au|moment|actuellement|maintenant|la|aujourd|hui|cette|semaine|demain|bientot|alors|et|jarvis|bon|carnet|ton|mon|dans|commandes)$/;

/** Chaque mot doit être compris : « quelles commandes Linux… », « mes commandes Amazon » parlent d'autre chose. */
function lireListe(net: string, question: boolean): OrdreCommande | null {
  if (LISTE.test(net) || LISTE_DITE.test(net) || (question && UNE_EN_COURS.test(net))) return { sorte: 'liste' };
  // « Toutes les commandes sont annulées ? » : celles qui restent répondent.
  const pasLivrees = / (?:(?:non|pas)(?: encore)? (?:livrees|annulees)|a livrer)$/.test(net) || /(?:^| )toutes (?:mes|les) commandes sont /.test(net);
  const etat = pasLivrees ? undefined : / annulees$/.test(net) ? 'annulee' as const : / livrees$/.test(net) ? 'livree' as const : undefined;
  const mots = net.replace(/ (?:(?:non|pas)(?: encore)? |deja )?(?:livrees|annulees)$/, '').split(' ');
  const aLui = /(?:^| )(?:mes|j ai|on a|je dois|il me reste|en cours|a livrer|(?:mon|ton) carnet)(?= |$)/.test(net) || etat !== undefined || pasLivrees;
  const demande = /(?:^| )(?:quelles?|quoi|combien|mes|il me reste|j ai encore des|on a encore des|est ce que|qu est ce que|toutes (?:mes|les) commandes sont|(?:dis|donne|montre) moi)(?= |$)/.test(net) || (etat !== undefined && mots.length <= 4);
  if (!mots.includes('commandes') || !aLui || !demande || !mots.every((mot) => MOTS_LISTE.test(mot))) return null;
  return etat ? { sorte: 'liste', etat } : { sorte: 'liste' };
}
const EXPORTER = seul('(?:exporte|exporter|sors|sortir|fais|faire|prepare)(?: moi)? (?:(?:un|le) (?:tableau|export|fichier)(?: excel| csv)? (?:de|des|avec) )?(?:mes|les|toutes mes) (?:commandes|ventes)(?: (?:en|dans un|sur) (?:tableau|excel|csv|fichier)(?: excel)?)?|(?:fais|fait|exporte|prepare)(?: moi)? (?:un|le) (?:tableau|export) (?:de mes|des|de toutes mes|avec mes) (?:commandes|ventes)');

const DE_QUOI = '(?:(?<champ>le prix|le montant|le nombre|la quantite)(?: de [a-z]+)? )';
const SORTE_NUE = '(?: (?<sorte>en tout|au total|chacune?|chaque|piece|la piece|l unite))';
const NOMBRE_NU = new RegExp(`^${DE_QUOI}?(?:(?:c est|est|de|c etait|a) )*(?<n>${NOMBRE})(?: seule?)?${SORTE_NUE}?$`);

/**
 * « … pas 30 euros », « pas deux bandeaux », « pas samedi », « pas pour Camille », où que ce soit dans la phrase. Ce bout
 * est mis à part ; le reste de la phrase se lit comme une correction ordinaire, quelle que soit la chose corrigée.
 */
const ANCIEN = new RegExp(
  `(?:^| )(?:(?:et |mais )?pas|et non(?: pas)?|au lieu (?:de|d)|plutot (?:que|qu)) ` +
    `(?:(?:pour )?(?:le )?(?<jour>${SEMAINE.join('|')}|(?:apres )?demain|(?<=le )${QUANTIEME}(?: (?:${MOIS_DITS.join('|')}))?)` +
    `|(?:a |de |pour )?(?<n>${NOMBRE})(?: ?(?<euro>${EURO})(?: (?<cents>${CENTS})(?= (?:mais|c|et|en|${COUPE})(?: |$)|$))?|(?= (?:${CHACUN}|${TOUT})(?: |$))| (?<quoi>(?!(?:${NOMBRE}|(?:mais|c|et|en|au|a|pour|plutot|le|la|il|sur|${COUPE})(?= |$)))[a-z]+))?(?: (?<compte>${CHACUN}|${TOUT}))?` +
    `|(?:a |pour )?(?<nom>[a-z]+))(?= |$)(?: (?:mais|plutot))?`,
);

export function lireAncien(phrase: Phrase, depuis: number): Ancien | null {
  const debut = Math.max(0, depuis - 1);
  const trouve = ANCIEN.exec(phrase.plain.slice(debut));
  if (!trouve) return null;
  const { jour, n, euro, cents, quoi, nom, compte } = trouve.groups!;
  const place = debut + trouve.index + (trouve[0].startsWith(' ') ? 1 : 0);
  const morceau = { debut: place, fin: debut + trouve.index + trouve[0].length, quoi: quoi ?? nom ?? null, compte: compte !== undefined };
  if (jour) return { ...morceau, sorte: 'jour', valeur: null };
  if (n) {
    const euros = lireNombre(n);
    const centimes = cents ? lireNombre(cents) : 0;
    const valeur = euros === null || centimes === null ? null : Math.round(euros * 100 + centimes) / 100;
    return valeur === null ? null : { ...morceau, sorte: euro ? 'prix' : quoi ? 'quantite' : 'nombre', valeur };
  }
  // Un nom porte sa majuscule : « c'est pas grave » n'en est pas un.
  const lettre = phrase.original[phrase.map[morceau.debut + phrase.plain.slice(morceau.debut, morceau.fin).lastIndexOf(nom!)]!]!;
  return /\p{Lu}/u.test(lettre) ? { ...morceau, sorte: 'nom', valeur: null } : null;
}

/** Un nombre dit sans unité : sa place (prix ou quantité) ne se devine pas. */
function lireNombreNu(suite: string): Changement | null {
  const trouve = NOMBRE_NU.exec(suite);
  if (!trouve) return null;
  const { champ, n, sorte } = trouve.groups!;
  const valeur = lireNombre(n!);
  if (valeur === null || valeur <= 0) return null;
  const prix = { centimes: Math.round(valeur * 100), sorte: sorte ? lireSortePrix(sorte) : null };
  // Un prix dit comme tel, « 35 chacun », « 35,50 » : c'est un prix.
  if (sorte || champ === 'le prix' || champ === 'le montant' || !Number.isInteger(valeur)) return { prix };
  if (!entier(valeur)) return null;
  if (champ) return { quantite: valeur };
  return { nombre: valeur };
}

/** La réponse à « 35 : le prix, ou le nombre ? » ; `null` : la phrase ne le dit pas. */
export function choisirPrixOuNombre(text: string, nombre: number): Changement | null {
  const dit = trimRequest(toPhrase(marquer(text))).text.replace(new RegExp(` ?${COUPE}(?= |$)`, 'g'), '').trim().replace(/^(?:(?:euh|bah|ben|bon|alors|non|oui|c est|c etait) )+/, '');
  if (/^(?:(?:le )?(?:prix|montant)|(?:en|des) euros)$/.test(dit)) return { prix: { centimes: nombre * 100, sorte: null } };
  if (/^(?:(?:le )?nombre|(?:la )?quantite)(?: de [a-z]+)?$/.test(dit)) return { quantite: nombre };
  const sorte = lireSortePrix(dit);
  if (sorte) return { prix: { centimes: nombre * 100, sorte } };
  const [montant, ...trop] = lireMontants(dit);
  if (montant && !trop.length && montant.debut === 0 && montant.fin === dit.length) return { prix: { centimes: montant.centimes, sorte: montant.sorte } };
  return null;
}

/** « Le logo, c'est », « 55 euros pour le logo », « le prix du logo » : un article de cette commande, mis à part. */
function lireArticleNomme(phrase: Phrase, depuis: number, contenu: ContenuCommande): (Morceau & { quoi: string; un: boolean; prix: boolean }) | null {
  const debut = Math.max(0, depuis - 1);
  for (const { quoi } of contenu.lignes) {
    const trouve = new RegExp(`(?:^| )(?:pour )?(?:(?:le |au )?(?<prix>prix|montant) (?:du |de la |des |de l |de )|(?<un>le |la |l |mon |ma |ce |cette |du |au )|les |mes |des )${cleArticle(quoi)}[sx]?(?= |$)(?: vvv)?(?: (?:il |elle )?(?:c est|c etait|est|etait|coute|fait|ca fait))?(?<a> (?:a|au prix de)(?= \\d| [a-z]+))?`).exec(phrase.plain.slice(debut));
    if (trouve) return { quoi, un: Boolean(trouve.groups!.un), prix: Boolean(trouve.groups!.prix ?? trouve.groups!.a), debut: debut + trouve.index + (trouve[0].startsWith(' ') ? 1 : 0), fin: debut + trouve.index + trouve[0].length };
  }
  return null;
}

export function lireChangement(entiere: Phrase, depuis: number, now: Date, clientApres = depuis, contenu: ContenuCommande | null = null): Changement | null {
  const nomme = contenu && lireArticleNomme(entiere, depuis, contenu);
  if (nomme) {
    const change = lireChangement({ ...entiere, plain: effacer(entiere.plain, nomme) }, depuis, now, clientApres);
    if (!change || change.lignes || change.client || change.livraison || change.jourFlou) return null;
    if (change.nombre !== undefined && change.pas === undefined && nomme.prix) return { article: nomme.quoi, prix: { centimes: change.nombre * 100, sorte: nomme.un ? 'chacun' : null } };
    // « 55 euros le logo » : pièce. « Les logos, 55 euros » : ça se demande.
    if (change.prix && !change.prix.sorte && nomme.un && change.pas === undefined) change.prix = { ...change.prix, sorte: 'chacun' };
    return { ...change, article: nomme.quoi };
  }
  return lireValeur(entiere, depuis, now, clientApres, contenu);
}

function lireValeur(dite: Phrase, depuis: number, now: Date, clientApres: number, contenu: ContenuCommande | null): Changement | null {
  // D'abord ce qu'il remplace, mis à part ; le reste se lit alors comme s'il n'avait dit que la bonne valeur.
  const ancien = lireAncien(dite, depuis);
  const phrase = ancien ? { ...dite, plain: effacer(dite.plain, ancien) } : dite;
  const pas = ancien?.valeur != null && !ancien.compte ? { pas: ancien.valeur } : {};
  const suite = phrase.plain.slice(depuis).replace(new RegExp(`#+|(?:^| )${COUPE}(?= |$)`, 'g'), ' ').replace(/ +/g, ' ').trim().replace(/^(?:(?:c est|c etait|plutot|mais) )+/, '');
  // « 35 », « trois », « le prix c'est 35 ».
  const nu = lireNombreNu(suite);
  if (nu?.nombre !== undefined && ancien?.sorte === 'prix') return { prix: { centimes: nu.nombre * 100, sorte: null }, ...pas };
  if (nu?.nombre !== undefined && ancien?.sorte === 'quantite') return { quantite: nu.nombre, ...(ancien.quoi && contenu && contenu.lignes.length > 1 ? { article: ancien.quoi } : {}) };
  if (nu) return { ...nu, ...(nu.quantite === undefined ? pas : {}) };
  const sorte = suite === 'tout' ? null : lireSortePrix(suite);
  if (sorte) return { sorte };
  // « Karim, pas Paul », « le client c'est Karim ».
  const nom = new RegExp(`^(?:(?:[Ll]e client,? )?(?:c['’]est )?)?(${NOM_ORIGINAL})$`, 'u').exec(nettoyer(originalSlice({ ...phrase, original: phrase.original }, depuis, ancien && ancien.debut >= depuis + 3 ? ancien.debut : undefined).replace(new RegExp(` ${COUPE}`, 'g'), '')));
  if (nom && !JOURS_MOIS.test(plainDe(nom[1]!)) && (ancien ? ancien.sorte === 'nom' && ancien.debut > depuis : contenu?.client || /^le client /.test(suite))) return { client: nom[1]! };
  const lu = lireContenu(phrase, depuis, now, clientApres);
  // Chaque mot doit être compris : « finalement réveille-moi demain » ne parle pas de la commande.
  if (lu.montants.length > 1 || !toutCompris(lu) || lu.jour?.ilYA) return null;
  const change: Changement = {};
  const [montant] = lu.montants;
  if (montant) Object.assign(change, { prix: { centimes: montant.centimes, sorte: montant.sorte } }, ancien?.sorte === 'quantite' ? {} : pas);
  if (lu.jour?.livraison) change.livraison = lu.jour.livraison;
  else if (lu.jour?.flou) change.jourFlou = lu.jour.flou;
  if (lu.client) change.client = lu.client;
  if (lu.articles.length) {
    if (lu.articles.some((one) => one.quantite === null)) return null;
    change.lignes = lu.articles.map(({ quantite: combien, quoi }) => ({ quantite: combien!, quoi }));
  }
  return Object.keys(change).length ? change : null;
}

/** Sans « non » : « c'est 35 euros », « le prix c'est 35 », « mets 35 euros », « 35, pas 30 ». */
const REDITE = /^(?:(?:mets|met|note)(?: (?:le|la|ca|plutot))?|(?:passe|change|corrige|modifie)(?: (?:le|la|ca)))?(?:^| |$)(?:(?:vvv|c est|c etait|ce n est|ce n etait|j (?:ai|avais) dit|je t ai dit|je voulais dire|je (?:l|les) ai(?= vendu)|j en ai vendu|(?:il|elle) (?:m|l) a paye) )*/;
/** Une phrase à lui, ou un autre ordre, qui parle d'argent sans parler de la commande. */
const AUTRE_CHOSE = /(?:^| )(?:rappelle|rappeler|mets|met|lance|joue|ajoute|appelle|appeler|envoie|cherche|ouvre|achete|acheter|paye|payer|paie|coute|coutent|gagne|depense|doit|dois|combien|calcule|convertis|vais|veux|voudrais|liste|note|dis|raconte|explique|vendu|commande)(?= |$)/;

/** Ce qu'il vend d'habitude : « non, trois stickers » parle d'une commande, « non, trois baguettes » non. */
export const PRODUIT = /^(?:bandeau|sticker|autocollant|logo|covering|pare|lettrage|decor|vitrine|plaque|flocage|adhesif)/;

/**
 * La correction dite juste après une commande ; `null` : la phrase parle d'autre chose. `contenu` : cette commande, pour
 * savoir de quels articles, prix et client il peut parler.
 */
function lireCorrection(phrase: Phrase, dit: string, offset: number, now: Date, contenu: ContenuCommande | null): OrdreCommande | null {
  if (dit.split(' ').length > 16) return null;
  const reprise = REPRISE.exec(`${dit} `);
  const depuis = (entete: string): number => offset + Math.min(entete.length, dit.length);
  const debut = depuis(reprise ? reprise[0] : REDITE.exec(`${dit} `)![0]);
  let change = lireChangement(phrase, debut, now, reprise ? 0 : debut, contenu);
  // « Non, mets 35 euros ».
  if (!change && reprise) {
    const verbe = REDITE.exec(`${dit.slice(reprise[0].length)} `)![0].trimStart();
    const ensuite = verbe ? lireChangement(phrase, depuis(reprise[0] + verbe), now, 0, contenu) : null;
    if (ensuite?.prix) change = ensuite;
  }
  const ancien = lireAncien(phrase, offset);
  const connu = (quoi: string): boolean => !contenu || contenu.lignes.some((one) => cleArticle(one.quoi) === cleArticle(quoi));
  // « Pas 30 minutes », « trois baguettes », « pas Lyon » : rien de cette commande.
  if (ancien?.sorte === 'quantite' && !connu(ancien.quoi!)) return PRODUIT.test(ancien.quoi!) ? { sorte: 'pas-compris' } : null;
  if (change?.lignes?.some((one) => !connu(one.quoi) && !PRODUIT.test(plainDe(one.quoi)))) return null;
  if (ancien?.sorte === 'nom' && contenu && !(contenu.client && plainDe(contenu.client).split(' ').includes(ancien.quoi!))) return null;
  const existe = !contenu || !ancien || ancien.sorte !== 'nombre' || contenu.lignes.some((one) => one.quantite === ancien.valeur) || ancienPrix(contenu, ancien.valeur!) !== null;
  // « Dix euros de plus » : une différence, pas un prix.
  const ecart = /(?:^| )(?:euros?|balles) (?:de|en) (?:plus|moins)(?= |$)/.test(phrase.plain);
  if (change && !ecart) {
    // Sans « non » ni « pas … », un prix ou un nombre nommé seulement : « un bandeau 25 euros » est une autre vente.
    const suite = phrase.plain.slice(debut);
    const articleSeul = new RegExp(`^(?:${COUPE} )?(?:pas|${NOMBRE})(?= |$)`).test(suite);
    const redit = /^(?:c est|mets|j en ai vendu) /.test(dit) && contenu !== null && !change.prix;
    const jour = /^(?:a livrer|(?:la )?livraison|repousse|decale|avance) /.test(dit);
    const seuls = !change.client && ((!change.lignes && !change.livraison && !change.jourFlou && (change.prix || change.quantite !== undefined || change.sorte)) || (redit && change.lignes?.length === 1) || (jour && !change.lignes && !change.prix));
    if (reprise || (ancien && existe && (!change.lignes || articleSeul)) || seuls || (change.article && change.nombre !== undefined)) return { sorte: 'corriger', cible: '', change };
  }
  // Rien n'est perdu : une correction pas comprise se dit, un modèle ne peut pas la faire et pourrait dire qu'elle est faite.
  const argent = lireMontants(phrase.plain).length > 0 || /(?:^| )(?:prix|montant|quantite)(?= |$)/.test(dit);
  const article = contenu?.lignes.some((one) => new RegExp(`(?:^| )${cleArticle(one.quoi)}[sx]?(?= |$)`).test(dit)) ?? false;
  if (AUTRE_CHOSE.test(dit.replace(/(?:^| )(?:j en ai vendu|je (?:l|les) ai(?= vendu)|(?:il|elle) (?:m|l) a paye|j (?:ai|avais) dit|je t ai dit|(?:la |cette |ma )?commande)(?= |$)/g, ' '))) return null;
  // « Non, pas Netflix », « pas demain » : un nom ou un jour seul peut parler de tout.
  const precis = ancien !== null && existe && (ancien.sorte === 'nombre' || ancien.sorte === 'prix' || ancien.sorte === 'quantite' || (ancien.sorte === 'jour' && Boolean(contenu?.livraison)));
  // « Change 30 euros par 35 euros », « le client c'est… », « repousse à… » : dites après une commande, elles parlent d'elle.
  const deElle = contenu !== null && ((/^(?:change|remplace|modifie|corrige) /.test(dit) && lireMontants(phrase.plain).length > 1) || /^(?:le client c est|je (?:l|les) ai vendue?s?) /.test(dit) || (/^(?:repousse|decale|avance) /.test(dit) && contenu.livraison !== null));
  if (deElle) return { sorte: 'pas-compris' };
  return (precis && reprise) || ((ancien || reprise || ecart) && argent) || (reprise && article) ? { sorte: 'pas-compris' } : null;
}

/** « Non, c'est faux », « tu t'es trompé » : il n'a pas dit quoi. */
const FAUX = /^(?:(?:ah|euh|oups|mais|bah|ben|non|nan) )*(?:(?:c est|c etait|tout est) (?:tout |completement )?(?:faux|pas (?:ca|bon|juste|correct))|(?:ce n est|ce n etait) pas (?:ca|bon|juste|correct)|faux|pas (?:bon|juste)|(?:tu t es|t es|tu as|t as) (?:trompee?|mal (?:compris|note|entendu))|il y a une erreur)(?: du tout)?$/;

/**
 * La phrase désigne-t-elle cette commande par ce qu'elle contient : le prix, le nombre, le jour ou le client remplacé,
 * un article ou le client nommé ? C'est ce qui permet de la corriger plus tard dans la discussion, sans deviner.
 */
export function viseCommande(text: string, contenu: ContenuCommande): boolean {
  const phrase = toPhrase(marquer(text));
  const { offset } = trimRequest(phrase);
  const ancien = lireAncien(phrase, offset);
  if (ancien?.valeur != null) {
    if (ancien.sorte !== 'quantite' && ancienPrix(contenu, ancien.valeur) !== null) return true;
    if (ancien.sorte !== 'prix' && contenu.lignes.some((one) => one.quantite === ancien.valeur && (!ancien.quoi || cleArticle(one.quoi) === cleArticle(ancien.quoi)))) return true;
    // « 35 euros, pas 80 » : une autre commande que celle à 30.
    return false;
  }
  if (ancien?.sorte === 'jour' && contenu.livraison && phrase.plain.slice(ancien.debut, ancien.fin).includes(SEMAINE[new Date(contenu.livraison.at).getDay()]!)) return true;
  return nommeCommande(text, contenu);
}

/** Le client seul est nommé. */
export function nommeClient(text: string, contenu: ContenuCommande): boolean {
  return contenu.client !== null && nommeCommande(text, { ...contenu, lignes: [] });
}

/**
 * « Combien me doit Igor ? », « la commande de Paul », « qu'a commandé Nadège ? » : une question sur ce que ce client a
 * commandé ici. « Combien Paul a payé son vélo ? », « le prix de l'or rose » n'en sont pas.
 */
export function demandeSaCommande(text: string, contenu: ContenuCommande): boolean {
  if (contenu.client === null) return false;
  const dit = toPhrase(text.replace(/[?!.]/gu, ' ')).plain.replace(/(?: |^)(?:jarvis|deja)(?= |$)/g, '').trim();
  const nom = contenu.client.split(/\s+/u).map(plainDe).filter((mot) => mot.length > 2 && !/^(?:les?|la|mme|des|monsieur|madame|une?)$/.test(mot)).join('|');
  if (!nom) return false;
  const n = `(?:(?:la|le|l|m|mme|monsieur|madame) )?(?:[a-z]+ )?(?:${nom})(?: [a-z]+)?`;
  return new RegExp(`(?:^| )(?:me|m|nous) (?:doit|doivent)(?: .*)? ${n}$|(?:^| )${n} (?:me|m|nous) (?:doit|doivent)|(?:^| )(?:commandes?|vente) (?:de|d|pour|a) ${n}(?: .*)?$|(?:^| )${n} (?:m )?a (?:command|pris|achet)[a-z]*(?: (?:quoi|combien))?$|(?:^| )(?:m )?a (?:command|achet|pris)[a-z]* ${n}$|(?:^| )prix pour ${n}$|^(?:et |alors )?(?:(?:elle|il) a paye combien ${n}|${n} a paye combien|combien (?:est ce que )?(?:a paye ${n}|${n} (?:(?:elle|il) )?a paye))$|(?:^| )(?:livrer|livraison|livre)(?: (?:de|d|a|pour|chez))? ${n}$`).test(dit);
}

/** `payee` : le carnet ne note pas les paiements, et le dit. */
export type EtatDemande = 'prise' | 'livree' | 'annulee' | 'payee';
const MOTS_ETAT = /^(?:\d+|livraison|en|niveau|devenue?|passee?|alors|et|donc|du|coup|bon|jarvis|euh|dis|moi|verifie|regarde|confirme|si|es|sure?|certaine?|est|ce|que|qu|c|ca|y|elle|il|la|le|l|de|d|pour|a|au|commande|vente|celle|cette|tu|t|on|as|je|j|ai|ete|bien|deja|toujours|vraiment|encore|enfin|pas|n|ne|maintenant|carnet|dans|mon|ton|sa|client|cliente|monsieur|madame|mme|m|ou|non|finalement|annulee?s?|annuler|supprimee?|effacee?|livree?s?|payee?s?|reglee?s?|sont|ont|les|encours|livrer|active|valable|maintenue|tient)$/;

/**
 * « Elle est annulée ? », « c'est bien annulé ? », « la commande de Bruno est livrée ? » : l'état demandé, et les mots qui
 * nomment la commande. Le carnet le sait ; un modèle répondait « non » pour une commande annulée. Chaque mot doit être
 * compris : « le match est annulé ? » n'en parle pas (`noms` ne désigne alors aucune commande). `explicite` : il dit
 * « la commande », « celle de » ; sinon « Marie a annulé ? », « l'impression est en cours ? » peuvent parler d'autre chose.
 */
export function demandeSonEtat(text: string): { etat: EtatDemande; noms: string[]; explicite: boolean } | null {
  const dit = toPhrase(text.replace(/[?!.,]/gu, ' ')).plain.trim().replace(/(^| )en cours(?= |$)/g, '$1encours');
  // « Gaël, sa commande elle en est où ? » : son état, sans dire lequel.
  const ou = /(?:^| )(?:en (?:est|es|sont) ou|ou (?:en|est|qu) (?:en )?(?:est|es|sont)|(?:est |qu est(?: ce qu elle est)? )devenue?)(?= |$)/.test(dit);
  if (!ou && !/\?\s*$/u.test(text) && !/^(?:(?:alors|et|bon|jarvis|euh) )*(?:est ce que |tu (?:l )?as bien |(?:c est|elle est) bien |(?:verifie|regarde|confirme|dis)(?: moi)? (?:que|si) )/.test(dit)) return null;
  if (dit.split(' ').length > 14 || /(?:^| )(?:quand|combien|pourquoi|comment|qui|ma commande)(?= |$)/.test(dit)) return null;
  const explicite = /(?:^| )(?:commande|vente|celle)(?= |$)/.test(dit);
  const etat = /(?:^| )(?:annulee?s?|annuler)(?= |$)/.test(dit) || (explicite && /(?:^| )(?:supprimee?|effacee?)(?= |$)/.test(dit)) ? 'annulee'
    : /(?:^| )(?:livree?|(?:sont|ont)(?: ete| deja| bien| pas)* livree?s)(?= |$)/.test(dit) ? 'livree'
      : /(?:^| )(?:payee?s?|reglee?s?)(?= |$)/.test(dit) ? 'payee'
        : /(?:^| )(?:encours|a livrer|active|valable|maintenue|tient)(?= |$)/.test(dit) || ou ? 'prise' : null;
  // « Tu peux l'annuler ? », « annule la commande d'Igor ? » sont des ordres.
  if (!etat || /(?:^| )(?:peux|pourrais|veux|faut|vas|va)(?= |$)|^(?:jarvis )?annule (?:la|cette|sa) /.test(dit)) return null;
  const noms = dit.split(' ').filter((mot) => !MOTS_ETAT.test(mot));
  // « Ils sont annulés ? » : des trains, peut-être. Au pluriel, il faut un nom ; « c'est en cours ? » parle de tout.
  const pluriel = /(?:^| )(?:sont|ont|les)(?= |$)/.test(dit);
  return noms.length || explicite || (!pluriel && (etat !== 'prise' || /(?:^| )elle(?= |$)/.test(dit))) ? { etat, noms, explicite } : null;
}

/**
 * « Tu peux me dire si elle est annulée ? », « peux-tu vérifier que la commande est livrée ? » : la même question que sans
 * ces mots. Il faut un verbe qui demande : « tu peux me rappeler que… », « je voudrais que… » sont des ordres. Rend la
 * question nue ; une autre phrase est rendue telle quelle.
 */
export function questionNue(text: string): string {
  const nue = text.trim().replace(
    /^(?:(?:jarvis|et|alors|bon|dis|s['’]il te pla[iî]t)[\s,]+)*(?:(?:est-ce que )?tu (?:peux|pourrais|saurais|sais)|(?:peux|pourrais|sais|saurais)[\s-]tu|j['’]aimerais|je (?:voudrais|veux))\s+(?:(?:bien|juste|encore|aussi|me|m['’]|nous)\s*)*(?:(?:dire|redire|v[ée]rifier|confirmer|regarder|voir|savoir|assurer)(?:\s+(?:pour moi|dans (?:le|ton|mon) carnet|s['’]il te pla[iî]t))*\s+(?:si\s+|s['’](?=ils?\b)|(?=(?:où|combien|quand|quelles?|ce que|qui)\s))|(?:v[ée]rifier|confirmer|regarder|assurer)(?:\s+(?:pour moi|dans (?:le|ton|mon) carnet))*\s+qu(?:e\s+|['’]\s*)|rappeler\s+(?=(?:où|combien|quand|quelles?|ce que|qui)\s)|(?=(?:où|combien|quand|quelles?)\s)|si\s+)/iu,
    '',
  );
  return nue === text.trim() || !nue ? text : `${nue.replace(/[\s.?!]+$/u, '')} ?`;
}

const AVANT_GESTE = '(?:(?:non|nan|oui|ouais|ok|finalement|en fait|bon|alors|du coup|et|ah|euh|heu|mince|zut|oups|attends|bah|ben|mais|pardon|plutot|allez|vas y|jarvis|stp|merci|vvv|je me suis trompee?|c etait une erreur|tu peux|tu pourrais|il faut|faut|il faudrait) )*';
const APRES_GESTE = '(?: (?:dans (?:le|ton|mon) carnet|au carnet|en (?:cours|place|route)|comme avant|maintenant|finalement|quand meme|alors|du coup|jarvis|stp|s il te plait|merci|vvv))*';
const REMETTRE = '(?:remets?|remettre|retablis|retablir|reactiver?|restaurer?|recuperer?|reprends?|reprendre)';
const GESTE = new RegExp(
  `^${AVANT_GESTE}(?:(?<reprendre>${REMETTRE} (?:moi )?(?:la|celle la|celle ci|celle que j ai annulee|la commande|la vente)|(?:me )?la ${REMETTRE}|(?:annule|annuler|enleve|retire|oublie) (?:l |cette |son )annulation|desannule(?: la)?|(?:je )?(?:ne )?(?:l )?annule (?:pas|plus)(?: la)?)|(?<annuler>annuler? (?:la|celle la|celle ci)|l annuler)|(?<verbe>${REMETTRE}|annuler?) celle (?:de|d|du|des|pour|a) (?<cible>.{1,60}?))${APRES_GESTE}$`,
);

/**
 * « Remets-la », « annule celle de Gaël » : le geste, et les mots qui nomment la commande. Sans « la commande », c'est la
 * discussion qui dit laquelle. `large` : « reprends-la » se dit aussi d'une histoire.
 */
export function lireGeste(text: string): { geste: 'annuler' | 'reprendre'; noms: string[]; large: boolean } | null {
  const phrase = trimRequest(toPhrase(marquer(text.replace(/[.!?]+\s*$/u, '')))).text;
  const lu = GESTE.exec(phrase.replace(/^jarvis /, ''))?.groups;
  if (!lu) return null;
  const noms = (lu.cible ?? '').split(' ').filter((mot) => mot && !/^(?:le|la|les|l|de|du|des|monsieur|madame|mme|m|vvv|\d+)$/.test(mot));
  if (lu.cible && !noms.length) return null;
  return { geste: lu.annuler || (lu.verbe && /^annule/.test(lu.verbe)) ? 'annuler' : 'reprendre', noms, large: /(?:^| )repren/.test(phrase) && !/commande|vente/.test(phrase) };
}

/** « Oui », « vas-y », « oui, c'est celle-là » : la réponse à « tu parles de cette commande ? ». */
export const ditOui = (text: string): boolean =>
  /^(?:(?:oui|ouais|ok|okay|d accord|vas y|bien sur|exact|exactement|voila|c est (?:bien )?(?:ca|elle|celle la|celle ci)|celle la|je confirme|s il te plait|stp|merci|jarvis) ?)+$/.test(toPhrase(text).plain.trim());

const PAYER = '(?:payee?s?|payer|reglee?s?|regler)';
const DEJA = '(?:(?:bien|deja|enfin|tout|juste|aussi|finalement|a l instant|ce matin|hier|tout de suite) )*';
const REGLEMENT = '(?:(?:le |son |l |un |les |des )(?:paiement|argent|sous|virement|cheque|reglement|especes))';
const PAIEMENT = new RegExp(
  `^(?:(?:bon|ca y est|c est bon|au fait|et|alors|donc|voila|jarvis|oui|non|vvv|(?:note|noter|retiens|marque|sache|je te dis)(?: bien)? que?|tu peux noter que?) )*(?:` +
    `(?<qui>(?:[a-z]+ ){0,3}?[a-z]+) (?:(?:vvv )?c est ${DEJA}payee?|(?<moi>m |nous )?(?:l )?a ${DEJA}${PAYER}|(?<moi3>m |nous )a ${DEJA}(?:fait|donne|envoye|remis) ${REGLEMENT}|vient ${DEJA}(?:de |d )(?<moi2>me |nous )?${PAYER})` +
    `|(?:c est|elle est) ${DEJA}payee?|elle est ${DEJA}reglee|marque la (?:comme )?${PAYER}` +
    `|(?<celle>celle|les?|la|l) (?:(?:de|d|du) )?(?<quoi>(?:[a-z]+ ){0,2}?[a-z]+) (?:est|sont) ${DEJA}${PAYER}` +
    `|(?<la>(?:marque |note |mets )?la commande(?: (?:de|d|du|pour) (?<de>(?:[a-z]+ ){0,2}?[a-z]+))? (?:(?:est|a ete|comme|en) )*${DEJA}${PAYER})` +
    `|(?:j ai|on a) ${DEJA}(?:recu|encaisse|eu) (?<paiement>${REGLEMENT})(?: (?:de|d|du) (?<par>(?:[a-z]+ ){0,2}?[a-z]+))?` +
    `)(?<suite>(?: .*)?)$`,
);
const MOTS_PAIEMENT = /^(?:vvv|sa|la|le|les|ses|son|mes|commande|facture|solde|reste|total|tout|par|virement|cheque|carte|paypal|en|liquide|especes?|cash|ce|cet|matin|midi|soir|apres|hier|aujourd|hui|a|l|instant|deja|ca|y|c|bon|fois|est|moitie|un|une|acompte|au|fait|maintenant|aussi|jarvis|de|du|des|pour|bien|d|avance|comptant|heure|livraison|et|merci|euros?|\d+|centimes)$/;

/**
 * « Lina a payé », « la commande de Paul est réglée », « j'ai reçu son virement » : il dit un paiement, et le carnet n'en note
 * pas. Un modèle le rangeait dans la mémoire, puis disait « oui, c'est retenu ». `noms` : ceux qui nomment la commande, vides
 * pour « il », « elle ». « On a payé » : c'est lui qui paie. Un prix après « elle a payé » corrige : `null`.
 */
export function lirePaiement(text: string): { noms: string[] } | null {
  if (/\?\s*$/u.test(text)) return null;
  const lu = PAIEMENT.exec(toPhrase(marquer(text.replace(/[.!]+\s*$/u, ''))).plain.trim())?.groups;
  if (!lu || (lu.qui && /(?:^| )(?:on|je|tu|nous|vous|qui|ca)$/.test(lu.qui) && !(lu.moi ?? lu.moi2 ?? lu.moi3))) return null;
  const qui = (lu.qui ?? lu.quoi ?? lu.de ?? lu.par ?? '').split(' ').filter((mot) => mot && !/^(?:il|elle|ils|elles|on|le|la|les|l|client|cliente|monsieur|madame|mme|m|lui|vvv|commande|de|d|du)$/.test(mot));
  const suite = (lu.suite ?? '').trim();
  if (!qui.length && !lu.la && lireMontants(suite).length) return null;
  return { noms: [...qui, ...suite.split(' ').filter((mot) => mot && !MOTS_PAIEMENT.test(mot) && lireNombre(mot) === null)] };
}

/** Les mots qui nomment ce client, sans « la », « Mme ». Un nom de deux lettres (« Jo ») compte s'il n'y en a pas d'autre. */
export function motsDuClient(client: string): string[] {
  const mots = plainDe(client).split(' ').filter((mot) => mot.length > 1 && !/^(?:les?|la|mme|mr|des?|du|monsieur|madame|une?|cliente?|et|au|en|el|ou)$/.test(mot));
  const longs = mots.filter((mot) => mot.length > 2);
  return longs.length ? longs : mots;
}

const motsDe = (contenu: ContenuCommande): { client: string[]; articles: string[] } => ({
  client: contenu.client ? plainDe(contenu.client).split(' ') : [],
  articles: contenu.lignes.flatMap((one) => plainDe(one.quoi).split(' ').map((mot) => mot.replace(/[sx]$/, ''))),
});

/** Ces mots désignent-ils cette commande : tous dans le nom du client ou de l'article ? `parClient` : le client en est. */
export function designe(noms: readonly string[], contenu: ContenuCommande, parClient = false): boolean {
  const { client, articles } = motsDe(contenu);
  return noms.length > 0 && noms.every((mot) => client.includes(mot) || articles.includes(mot.replace(/[sx]$/, ''))) && (!parClient || noms.some((mot) => client.includes(mot)));
}

/** « Bruno Vasse », quand il y a aussi Bruno Mallet : celles dont le plus de mots du nom sont dits. */
export function mieuxNommees<T extends ContenuCommande>(text: string, commandes: readonly T[]): T[] {
  const dits = toPhrase(text.replace(/[?!.,]/gu, ' ')).plain.split(' ');
  const score = (one: T): number => motsDe(one).client.filter((mot) => dits.includes(mot)).length;
  const haut = Math.max(0, ...commandes.map(score));
  return commandes.filter((one) => score(one) === haut);
}

const SANS_SUJET = /^(?:blague|histoire|devinette|heure|temps|meteo|capitale|commandes?|ventes?|carnet|prix|client|cliente|date|jour|livraison|total|nombre|monde|fois|question|autre|peu|meme|plus|semaine|matin|soir)$/;

/**
 * La phrase apporte-t-elle un autre sujet (un train, un colis, maman) ? « Il est annulé ? » en parle alors, pas de la
 * commande. Dans le doute, oui : la question part au modèle, dont la réponse est relue.
 */
export function apporteUnSujet(text: string, commandes: readonly ContenuCommande[]): boolean {
  const dit = toPhrase(text.replace(/[?!.,]/gu, ' ')).plain;
  const siens = commandes.flatMap((one) => { const { client, articles } = motsDe(one); return [...client, ...articles]; });
  // « J'ai prêté 20 euros à Nico » : quelqu'un d'autre.
  const quelquun = [...text.matchAll(/(?<!\p{L})(?:à|chez|avec|pour|par)\s+(\p{Lu}[\p{L}'’-]+)/gu)].some(([, nom]) => !siens.includes(plainDe(nom!)) && !JOURS_MOIS.test(plainDe(nom!)));
  return quelquun || /(?:^| )(?:maman|papa)(?= |$)/.test(dit)
    || [...dit.matchAll(/(?<=^| )(?:le|la|l|un|une|mon|ma|mes|les|des|du|ce|cet|cette|ton|ta|son|sa|au)(?= ([a-z0-9]+))/g)].some(([, nom]) => !SANS_SUJET.test(nom!) && !siens.includes(nom!) && !siens.includes(nom!.replace(/[sx]$/, '')));
}

/** « Paul me doit 30 euros », « il me doit combien Nico ? » : la dette d'un autre que ses clients. */
export function detteDunAutre(text: string, commandes: readonly ContenuCommande[]): boolean {
  if (!/(?<!\p{L})doi(?:t|vent)(?!\p{L})/iu.test(text)) return false;
  const siens = commandes.flatMap((one) => motsDe(one).client);
  const noms = [...text.matchAll(/(?<!\p{L})\p{Lu}\p{L}+/gu)].map(([nom]) => plainDe(nom)).filter((nom) => !/^(?:ils?|elles?|on|combien|et|jarvis|qui|alors|donc|dis|est|ca|la|le|les|monsieur|madame|mme|bon|euh|non|oui|en|qu|que)$/.test(nom));
  return noms.length > 0 && !noms.some((nom) => siens.includes(nom));
}

/** « On me doit combien ? », « qui n'a pas payé ? » : tout ce qui est vendu. Les paiements, eux, ne sont pas notés. */
export const demandeLesDus = (text: string): boolean =>
  /^(?:(?:alors|et|bon|jarvis|donc) )*(?:(?:on|les clients|les gens) me doi(?:t|vent) combien|combien (?:on|les clients|les gens) me doi(?:t|vent)|qui (?:est ce qui )?(?:me doit (?:encore )?(?:de l argent|quelque chose|des sous)|(?:n )?a pas (?:encore )?(?:paye|regle))|(?:il me reste combien|combien il me reste|il reste combien) a encaisser)(?: (?:encore|en tout|au total|jarvis))*$/.test(toPhrase(text.replace(/[?!.,]/gu, ' ')).plain.trim());

const SANS_NOM = /^(?:(?:et|alors|du coup|donc|bon|jarvis|dis moi) )*(?:(?:ca|cela) (?:me |nous )?fait combien|combien (?:ca|cela) (?:me )?fait|combien|(?:il|elle|ils|elles) (?:me |m )?doi(?:t|vent) combien|combien (?:il|elle|ils|elles) (?:me |m )?doi(?:t|vent)|(?:je|on) (?:le |la |les |lui )?livre (?:quand|quel jour)|quand (?:est ce que |c est que )?(?:je|on) (?:le |la |les |lui |dois |doit )*livrer?|c est (?:a livrer |pour )(?:quand|quel jour)|(?:il|elle|ils|elles) en (?:a|ont|veut|voulait) (?:pris |commande |achete |voulu )?combien|combien (?:il|elle|ils|elles) en (?:a pris|ont pris|veut|voulait|a commande)|(?:il|elle|ils|elles) (?:a|ont) (?:pris|commande|achete) quoi|(?:c est )?quoi (?:le total|la commande)|(?:quel est |c est quoi )le (?:total|prix total|jour de livraison))(?: (?:au total|en tout|deja|maintenant|du coup|la|alors|la commande|la livraison))*$/;

/** « Combien au total ? », « je livre quand ? » : une question sur la commande dont on parle, sans la nommer. */
export function demandeSansNom(text: string): boolean {
  const dit = toPhrase(text.replace(/[?!.]/gu, ' ')).plain.trim();
  return dit !== 'combien' && SANS_NOM.test(dit);
}

/** « Mets à jour la commande », sans dire quoi. */
export const demandeMiseAJour = (text: string): boolean => /^(?:(?:jarvis|et|bon|alors) )*(?:mets|met|corrige|modifie|change|tu peux (?:mettre|corriger|modifier|changer))(?: a jour)? (?:la commande|le carnet|la vente|mon carnet)$/.test(toPhrase(text.replace(/[?!.]/gu, ' ')).plain.trim());

/** Le client ou un article de cette commande est nommé. */
export function nommeCommande(text: string, contenu: ContenuCommande): boolean {
  const mots = ` ${trimRequest(toPhrase(marquer(text))).text} `;
  const client = contenu.client ? motsDuClient(contenu.client) : [];
  return client.some((mot) => mots.includes(` ${mot} `)) || contenu.lignes.some((one) => new RegExp(` ${cleArticle(one.quoi)}[sx]? `).test(mots));
}

const EN_VEUT = new RegExp(`^(?:(?:non|finalement|en fait|du coup|ah|bon|et) )*(il|elle|ils|elles|le client|la cliente|(?:[a-z]+ ){0,2}[a-z]+) en (?:veut|veulent|voudrait|voudraient|prend|prendra|prennent|aimerait)(?: (?:plutot|finalement|juste|en fait))? (${NOMBRE})(?: (?:en fait|finalement|plutot|maintenant|du coup|en tout|pas ${NOMBRE}|au lieu de ${NOMBRE}))*$`);

/** « Elle en veut 4 en fait », « finalement Igor en veut trois » : le nouveau nombre. « Maman en veut 3 » ne parle pas du client. */
export function lireEnVeut(text: string, contenu: ContenuCommande | null = null): number | null {
  const lu = EN_VEUT.exec(toPhrase(text).plain.replace(/(?: |^)(?:jarvis|euh)(?= |$)/g, '').trim());
  if (!lu || !(/^(?:ils?|elles?|le client|la cliente)$/.test(lu[1]!) || (contenu && nommeClient(lu[1]!, contenu)))) return null;
  return entier(lireNombre(lu[2]!));
}

/** « Non, … », « en fait, … » : il revient sur quelque chose. */
export const revientDessus = (text: string): boolean => REPRISE.test(`${trimRequest(toPhrase(marquer(text))).text} `);

/** « Non, c'est faux », sans dire quoi. */
export const ditFaux = (text: string): boolean => FAUX.test(trimRequest(toPhrase(text)).text.replace(/^jarvis /, ''));

/** « Oui », « c'est ça » ; « non », « laisse » : la réponse à « tu parles de cette commande ? ». `null` : autre chose. */
export function lireOuiNon(text: string): 'oui' | 'non' | null {
  const dit = toPhrase(text).plain.replace(/(?: |^)(?:jarvis|merci|euh)(?= |$)/g, '').trim();
  if (/^(?:oui|ouais|ouai|yes|si|exact|exactement|voila|tout a fait|c est (?:ca|elle|bien (?:ca|elle))|celle la|celle ci)(?: (?:oui|voila|c est ca|c est elle|c est bien ca|celle la|exactement|s il te plait|corrige(?: la)?|vas y))*$/.test(dit)) return 'oui';
  return /^(?:non|nan|laisse(?: tomber)?|pas (?:celle la|du tout)|rien|oublie)(?: (?:non|laisse(?: tomber)?|pas (?:celle la|du tout)|rien|c est bon|oublie))*$/.test(dit) ? 'non' : null;
}

export type ChampCommande = 'prix' | 'nombre' | 'jour' | 'client';

/** La réponse à « qu'est-ce qui est faux ? » : le nom de ce qui l'est, sans la bonne valeur. */
export function lireChampFaux(text: string): ChampCommande | null {
  const dit = toPhrase(text).plain.replace(/^(?:(?:euh|bah|ben|non|oui|c est|c etait|juste) )+/, '').replace(/ (?:est |qui est |n est )?(?:faux|fausse|pas bon|pas bonne|pas le bon|pas la bonne)$/, '');
  if (/^(?:le |les )?(?:prix|montant|tarif)$/.test(dit)) return 'prix';
  if (/^(?:le |la )?(?:nombre|quantite)$/.test(dit)) return 'nombre';
  if (/^(?:le |la )?(?:jour|date|livraison|date de livraison|jour de livraison)$/.test(dit)) return 'jour';
  return /^(?:le |la )?(?:client|cliente|nom)$/.test(dit) ? 'client' : null;
}

/** « C'est 35 euros », « 35 » : la bonne valeur, dite après « qu'est-ce qui est faux ? » (`champ` : ce qu'il a nommé). */
export function lireBonneValeur(text: string, champ: ChampCommande | null, now: Date, contenu: ContenuCommande): OrdreCommande | null {
  const nu = text.trim().replace(/^(?:non|oui|euh|en fait|c['’]est|c['’]était)[\s,]+/iu, '').replace(/^c['’]est\s+/iu, '');
  const essais = [...(champ === 'prix' ? [`non, le prix c'est ${nu}`] : champ === 'nombre' ? [`non, la quantité c'est ${nu}`] : champ === 'client' ? [`non, le client c'est ${nu}`] : []), `non, ${nu}`];
  for (const essai of essais) {
    const lu = lireCommande(essai, now, contenu);
    if (lu?.sorte === 'corriger') return lu;
  }
  return null;
}

const nomme = (text: string, simple: string): string => {
  // Le nom tel qu'il est écrit importe peu : la recherche ignore accents et majuscules.
  void text;
  return simple.replace(new RegExp(` ?${COUPE}`, 'g'), '').trim();
};

/**
 * Ce que dit cette phrase des commandes ; `null` : elle n'en parle pas. `juste` : une commande vient d'être notée ici, une
 * correction (« non, quarante euros ») parle d'elle. Son contenu, s'il est donné, dit de quels articles.
 */
export function lireCommande(dite: string, now: Date, juste: boolean | ContenuCommande = false): OrdreCommande | null {
  // « Nouvelle commande Ulysse : 3 bandeaux », « commande Ulysse, 3 bandeaux » : le « pour » manque.
  const text = dite.replace(/^((?:jarvis,? )?(?:une )?(?:nouvelle |autre )(?:commande|vente)|(?:jarvis,? )?(?:commande|vente)(?= \p{L}+(?: \p{L}+)?\s?[:,] ))\s+(?=\p{L}[^\n]*[:,\s](?:\d|une? |deux |trois |quatre |cinq |six |dix ))(?!(?:de|d|pour|à|a|au|du|des)[\s'’])/iu, '$1 pour ');
  if (!text.trim() || text.length > 1_000 || text.trimStart().startsWith('/')) return null;
  const phrase = toPhrase(marquer(text));
  const { text: dit, offset, asked } = trimRequest(phrase);
  const net = dit.replace(new RegExp(` ${COUPE}(?= |$)`, 'g'), '').replace(new RegExp(`^${COUPE} `), '').trim();
  if (!net) return null;

  const mois = BILAN.exec(net);
  if (mois) return { sorte: 'bilan', mois: mois.groups?.mois ? { mois: MOIS_DITS.indexOf(mois.groups.mois) } : / aujourd hui$/.test(net) ? 'jour' : / cette semaine$/.test(net) ? 'semaine' : { ecart: / mois dernier$/.test(net) ? -1 : 0 } };
  if (TOTAL_NU.test(net)) return { sorte: 'bilan', mois: { ecart: 0 } };
  const liste = lireListe(net, /\?\s*$/.test(text));
  if (liste) return liste;
  if (EXPORTER.test(net)) return { sorte: 'exporter' };
  // « Tu peux annuler la commande de Gaël ? » est un ordre.
  const question = /\?\s*$/.test(text);
  if (question && !asked) return null;

  const derniere = / derniere (?:commande|vente)/.test(net) ? { derniere: true as const } : {};
  for (const [forme, sorte] of [[ANNULER, 'annuler'], [REPRENDRE, 'reprendre'], [LIVREE, 'livree']] as const) {
    const trouve = forme.exec(net);
    if (trouve && !(question && sorte === 'livree')) return { sorte, ...derniere, cible: nomme(text, trouve.groups?.cible ?? trouve.groups?.cible2 ?? trouve.groups?.cible3 ?? '') };
  }
  if (question) return null;
  // « Au 26 » est un jour, comme « au 26 janvier ».
  const auJour = (plain: string): string => plain.replace(new RegExp(`(?<= )au(?= ${QUANTIEME}(?: (?:${MOIS_DITS.join('|')}|${COUPE}|finalement|plutot))?$)`), 'le');
  const corrige = CORRIGER.exec(auJour(dit));
  if (corrige) {
    const change = lireChangement({ ...phrase, plain: auJour(phrase.plain) }, offset + corrige[0].length, now);
    return change ? { sorte: 'corriger', ...derniere, cible: nomme(text, corrige.groups?.cible ?? ''), change } : null;
  }
  if (juste) {
    if (/^(?:non )?(?:annule|efface|supprime|retire)(?: la| le| ca| tout)?$/.test(net)) return { sorte: 'annuler', cible: '' };
    if (FAUX.test(net)) return { sorte: 'faux' };
    const veut = lireEnVeut(text, juste === true ? null : juste);
    if (veut !== null && (juste === true || juste.lignes.length === 1)) return { sorte: 'corriger', cible: '', change: { quantite: veut } };
    const correction = lireCorrection(phrase, dit, offset, now, juste === true ? null : juste);
    if (correction) return correction;
  }

  // « Camille m'a commandé… » se lit sur les mots d'origine, pour son nom.
  const commandee = COMMANDE_PAR.exec(text);
  const souhait = commandee ? null : SOUHAIT_PAR.exec(text);
  const par = commandee ?? souhait;
  let depuis: number;
  let client: string | null = null;
  if (par) {
    depuis = toPhrase(marquer(par[0])).plain.length;
    client = /client/i.test(par[1]!) ? null : par[1]!.replace(/\s+/g, ' ').replace(/^mon /i, 'le ').replace(/^ma /i, 'la ');
  } else {
    // Sur la phrase entière : la politesse retirée en tête peut être « note », « alors ».
    const tete = TETE_VENTE.exec(dit) ?? TETE_VENTE.exec(phrase.plain);
    if (!tete) return null;
    depuis = (TETE_VENTE.test(dit) ? offset : 0) + tete[0].length;
  }
  const nommee = !par && /(?:^| )(?:commande|vente)$/.test(phrase.plain.slice(0, depuis));
  if (nommee) {
    // « Commande de Marc, … » : le nom juste après.
    const place = phrase.map[depuis] ?? phrase.original.length;
    const nom = CLIENT_EN_TETE.exec(phrase.original.slice(place));
    if (nom && !JOURS_MOIS.test(plainDe(nom[1]!))) {
      client = nom[1]!.replace(/\s+/g, ' ').replace(/^M (?=\p{Lu})/u, 'M. ').trim();
      const fin = phrase.map.findIndex((one) => one >= place + nom[0].length);
      depuis = fin < 0 ? phrase.plain.length : fin;
    }
  }
  const lu = lireContenu(phrase, depuis, now, client ? depuis : 0);
  // « Je note la commande de Marc » sans rien d'autre parle d'une commande déjà là.
  if (nommee && / la (?:nouvelle |autre )?(?:commande|vente)$/.test(phrase.plain.slice(0, depuis).trimEnd()) && !lu.articles.length) return null;
  const brouillon = assembler(lu, text);
  if (client) {
    // « Camille m'a commandé un bandeau pour Marc » : à qui ?
    if (brouillon.client && brouillon.client !== client) brouillon.doute = true;
    brouillon.client = client;
  }
  if (PAS_UNE_COMMANDE.test(brouillon.lignes.map((one) => toPhrase(one.quoi).plain).join(' '))) return null;
  // « J'ai vendu ma voiture », « Camille m'a pris la tête » : pas d'article compté, ce n'est pas une commande.
  // « Note une commande », « une commande pour Léa » : seule, ou avec un nom. Tout autre reste parle d'autre chose.
  const reste = phrase.plain.slice(depuis).replace(new RegExp(`(?: |^)${COUPE}(?= |$)`, 'g'), '').trim();
  if (!brouillon.lignes.length && /(?:recu|eu|pris) une (?:nouvelle |autre )?(?:commande|vente)$/.test(phrase.plain.slice(0, depuis).trimEnd()) && reste) return null;
  if (!brouillon.lignes.length && (!nommee || (reste !== '' && !(brouillon.client && !lu.reste.length) && !lu.montants.length))) return null;
  // « Julie m'a acheté un pull » : un cadeau, peut-être. Sans prix, rien ; avec, Jarvis relit et demande.
  if (souhait) {
    if (!lu.montants.length || !toutCompris(lu) || !brouillon.lignes.length || !brouillon.lignes.every((one) => PRODUIT.test(plainDe(one.quoi)))) return null;
    return { sorte: 'vente', brouillon: { ...brouillon, doute: true }, souhait: true };
  }
  if (par && !/command/i.test(par[0])) {
    if (!lu.montants.length) return null;
    brouillon.doute = true;
  }
  // Le détail de couleur d'articles déjà comptés : « deux bandeaux, un rouge et un noir ».
  const [premier, ...suivants] = brouillon.lignes;
  if (suivants.length > 1 && suivants.reduce((somme, one) => somme + (one.quantite ?? 0), 0) === premier!.quantite) brouillon.doute = true;
  return { sorte: 'vente', brouillon };
}

/** Le prix qui valait `euros` avant : celui d'un seul article, ou de toute la commande (`ligne` -1). Deux possibles : aucun. */
function ancienPrix({ lignes, total }: ContenuCommande, euros: number): { ligne: number; sorte: 'lot' | 'chacun' } | null {
  const centimes = Math.round(euros * 100);
  if (total !== null) return total === centimes ? { ligne: -1, sorte: 'lot' } : null;
  const places = lignes.flatMap((one, index) => (one.prix?.centimes === centimes ? [index] : []));
  if (places.length === 1) return { ligne: places[0]!, sorte: lignes[places[0]!]!.prix!.sorte };
  // « 70 euros, pas 60 » quand 60 est la somme de deux à 30.
  const somme = lignes.reduce((total_, one) => total_ + (one.prix ? one.prix.centimes * (one.prix.sorte === 'chacun' ? one.quantite : 1) : Number.NaN), 0);
  return !places.length && somme === centimes ? { ligne: -1, sorte: 'lot' } : null;
}

/** « 2 bandeaux », « 1 bandeau » : le premier mot suit le nombre. */
function accorder(quoi: string, avant: number, apres: number): string {
  if (avant > 1 === apres > 1) return quoi;
  return quoi.replace(/^[\p{L}'’-]+/u, (mot) => (apres > 1 ? (/[sxz]$/i.test(mot) ? mot : `${mot}${/eau$/i.test(mot) ? 'x' : 's'}`) : mot.replace(/(?<=eau)x$|(?<=[^su])s$/i, '')));
}

/** Applique une correction ; `flou` : ce qu'il faut encore demander avant (« 40 € en tout, ou chacun ? »). */
export function corrigerCommande(contenu: ContenuCommande, change: Changement): { contenu: ContenuCommande } | { flou: string; /** Le prix dont la question parle : « en tout » ou « chacun » y répond. */ prix?: number } {
  let { lignes, total } = contenu;
  if (change.jourFlou) return { flou: 'Quel jour exactement ? Redis la correction avec le jour.' };
  const placeDe = (quoi: string): number => lignes.findIndex((one) => cleArticle(one.quoi) === cleArticle(quoi));
  // L'article dont il parle ; -1 : la commande entière. Une commande d'un article n'a que lui.
  let place = lignes.length === 1 ? 0 : change.article ? placeDe(change.article) : -1;
  let quantite = change.quantite;
  if (change.lignes) {
    if (change.lignes.length > 1) return { flou: 'Pour plusieurs articles, annule la commande et redis-la en entier.' };
    // « Trois bandeaux » corrige la ligne des bandeaux ; un autre article ne la remplace jamais.
    const neuve = change.lignes[0]!;
    place = placeDe(neuve.quoi);
    if (place < 0) return { flou: lignes.length > 1 ? `Je ne trouve pas « ${neuve.quoi} » dans cette commande. Annule-la et redis-la en entier.` : `Cette commande a « ${lignes[0]!.quoi} », pas « ${neuve.quoi} ». Annule-la et redis-la en entier, ou dis une nouvelle vente.` };
    quantite = neuve.quantite;
    if (neuve.quoi.includes(' ')) lignes = lignes.map((one, index) => (index === place ? { ...one, quoi: neuve.quoi } : one));
  }
  let prix = change.prix;
  if (change.nombre !== undefined) {
    // « Trois, pas deux », « 35, pas 30 » : ce qu'il remplace dit où le mettre. Les deux, ou aucun : demandé.
    const estNombre = change.pas !== undefined && lignes.some((one) => one.quantite === change.pas);
    const estPrix = change.pas !== undefined && ancienPrix(contenu, change.pas) !== null;
    if (estNombre === estPrix) return { flou: `${change.nombre} : le prix, ou le nombre ?` };
    if (estNombre) {
      quantite = change.nombre;
      if (place < 0 && lignes.filter((one) => one.quantite === change.pas).length === 1) place = lignes.findIndex((one) => one.quantite === change.pas);
    } else prix = { centimes: change.nombre * 100, sorte: null };
  }
  if (change.sorte) {
    if (place < 0 || !lignes[place]!.prix) return { flou: 'Quel prix, et pour quel article ? Redis-le avec les euros.' };
    prix = { centimes: lignes[place]!.prix!.centimes, sorte: change.sorte };
  }
  if (quantite !== undefined) {
    if (place < 0) return { flou: 'De quel article ? Redis-le avec son nom, « trois bandeaux » par exemple.' };
    const avant = lignes[place]!;
    // « Un bandeau, 30 euros », puis « non, deux » : 30 € en tout, ou chacun ? Ça ne se devine pas.
    if (avant.quantite === 1 && quantite > 1 && avant.prix && !prix) return { flou: `${direEuros(avant.prix.centimes)} en tout, ou chacun ?`, prix: avant.prix.centimes };
    lignes = lignes.map((one, index) => (index === place ? { ...one, quantite, quoi: accorder(one.quoi, one.quantite, quantite) } : one));
  }
  if (prix) {
    const { centimes } = prix;
    // « 35 euros, pas 30 » : le prix remplacé dit lequel, et s'il était en tout ou pièce.
    const vieux = change.pas === undefined ? null : ancienPrix(contenu, change.pas);
    if (place < 0 && vieux) place = vieux.ligne;
    const sorte = prix.sorte ?? (vieux && (vieux.ligne < 0 || vieux.ligne === place) ? (vieux.sorte === 'chacun' ? 'chacun' : 'tout') : null);
    const plusieurs = place < 0 || lignes[place]!.quantite > 1;
    if (plusieurs && !sorte) return { flou: `${direEuros(centimes)} en tout, ou chacun ?`, prix: centimes };
    if (place < 0) {
      total = sorte === 'tout' ? centimes : null;
      if (sorte === 'chacun') lignes = lignes.map((one) => ({ ...one, prix: { centimes, sorte: 'chacun' as const } }));
    } else {
      // Un prix pour toute la commande ne se partage pas entre ses articles.
      if (total !== null) return { flou: `Le prix est noté pour toute la commande, ${direEuros(total)}. Redis le nouveau total, « non, ${direEuros(total).replace(' €', ' euros')} en tout » par exemple.` };
      lignes = lignes.map((one, index) => (index === place ? { ...one, prix: { centimes, sorte: sorte === 'chacun' && plusieurs ? 'chacun' : 'lot' } } : one));
    }
  }
  return { contenu: { lignes, total, client: change.client ?? contenu.client, livraison: change.livraison ?? contenu.livraison } };
}
