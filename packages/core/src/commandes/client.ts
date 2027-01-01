/**
 * Un client du carnet est nommé, et la phrase change sa commande avec des mots de tous les jours (carte 15b, 1er janvier 2027) :
 * « décale la commande d'Ondine au 26 janvier », « Ondine prend 12 bandeaux au lieu de 2 », « Ulysse en veut 12 finalement ».
 *
 * Une liste de tournures en oubliait toujours une, et le petit modèle répondait « c'est décalé » sans que rien ne soit écrit.
 * Ici la phrase n'est pas comparée à des tournures : ce qui nomme la commande et les mots du geste sont mis à part, et le
 * reste doit être une valeur comprise en entier. Compris : changé, ou demandé si la commande n'est pas dite. Pas compris,
 * mais la phrase change quand même sa commande : Jarvis dit que rien n'a changé. Aucun modèle n'est derrière. Pur.
 */
import { looksLikePenseBeteIntent } from '../pensebete/intent.js';
import { toPhrase, trimRequest } from '../pensebete/phrase.js';
import type { ContenuCommande } from './commandes.js';
import { demandeUnTexte } from './garde.js';
import { cleArticle, effacer, lireAncien, lireChangement, marquer, MOIS_DITS, PRODUIT, QUANTIEME, SEMAINE, type Changement } from './lecture.js';
import { lireMontants, lireNombre, NOMBRE } from './montant.js';

/** `sur` : la commande est dite, sans doute possible ; sinon Jarvis demande si c'est bien elle. */
export type OrdreDuClient = { sorte: 'corriger'; change: Changement; sur: boolean } | { sorte: 'pas-compris' } | { sorte: 'annuler' | 'livree'; sur: boolean };

/** Les mots du geste : ils disent qu'on change, pas quoi. */
const GESTE = /^(?:decale[rz]?|repousse[rz]?|reporte[rz]?|avance[rz]?|deplace[rz]?|change[rz]?|modifie[rz]?|corrige[rz]?|rectifie[rz]?|remplace[rz]?|passe(?:nt|r|ra|z)?|mets|met|mettre|prend|prends|prendra|prennent|veut|veulent|voudrait|voulait|aimerait|prefere|preferait|demande|livre[rz]?|livree?s?)$/;
/** Ceux qui ne disent rien de plus. */
const PETITS = /^(?:finalement|plutot|maintenant|desormais|dorenavant|du|coup|en|fait|au|final|note|notes|noter|retiens|que|qu|n|ne|elle|il|elles|ils|sa|son|ses|cette|date|jour|doit|devra|faut|faudra|faudrait|dois|etre|sera|seront|est|sont|prevue?s?|se|s|y|mais|alors|jarvis|non|oui|nouveau|nouvelle|vers|jusqu|besoin|a|chez)$/;
const DIRE = /(?:^| )(?:vient (?:juste )?de me (?:dire|demander|rappeler|ecrire|prevenir)|(?:m|nous) a (?:bien |juste )?(?:dit|demande|ecrit|appele|rappele|prevenu|confirme)|a change d avis|(?:pour|et) me (?:dire|demander))(?: qu?e?(?= ))?(?= |$)/;
/** Il revient sur ce qui est noté. */
const REVIENT = /(?:^| )(?:finalement|en fait|du coup|plutot|au lieu|desormais|maintenant|a la place|au final|a change d avis|dorenavant)(?= |$)/;
/** Une différence, une négation ou une supposition : la valeur dite n'est pas la nouvelle. */
const PAS_UNE_VALEUR = /(?:^| )(?:plus|moins|aussi|encore|ajoute[rz]?|rajoute[rz]?|enleve[rz]?|retire[rz]?|supprime[rz]?|double[rz]?|jamais|sans|autres?|supplementaires?|seconde?|deuxieme|si|peut etre|sans doute|je crois|environ|avant que|annule[rzes]*)(?= |$)/;
/** Un autre ordre, qui parle de la commande en passant. */
const AUTRE_ORDRE = /(?:^| )(?:rappelle[rz]?|rappeler|appelle[rz]?|appeler|envoie|envoyer|ecri[st]|ecrire|redige[rz]?|cherche[rz]?|trouve[rz]?|ouvre|ouvrir|lance[rz]?|joue[rz]?|imprime[rz]?|dessine[rz]?|modelise[rz]?|genere[rz]?|cree[rz]?|calcule[rz]?|explique[rz]?|raconte[rz]?|resume[rz]?|traduis|aide[rz]?|montre[rz]?|affiche[rz]?|lis|lire|conseille[rz]?|propose[rz]?|musique|chanson|minuteur|reveil|rappels?|agenda|calendrier|rendez vous|rdv|reunion|liste|courses|mails?|sms|message|photo|image|devis|facture|etiquette|colis|lumieres?|volume|combien|pourquoi|comment|quand|qui)(?= |$)/;
const SIGNAL = /(?:^| )(?:ajoute[rz]?|rajoute[rz]?|enleve[rz]?|retire[rz]?|supprime[rz]?|double[rz]?|augmente[rz]?|baisse[rz]?|annule[rzes]*|au lieu|finalement|en fait|plutot|en plus|de plus|de moins|a la place|ne (?:veut|prend)|n en (?:veut|prend)|decale[rz]?|repousse[rz]?|reporte[rz]?|avance[rz]?|deplace[rz]?|change[rz]?|modifie[rz]?|corrige[rz]?|rectifie[rz]?|remplace[rz]?|passe(?:nt|r|ra|z)?|mets|mettre|prend|prendra|veut|voudrait|prefere)(?= |$)/;
const DATE_DITE = new RegExp(`(?:^| )(?:${SEMAINE.join('|')}|demain|aujourd hui|semaines?|(?:${QUANTIEME}) (?:${MOIS_DITS.join('|')})|(?:le|au) (?:${QUANTIEME}))(?= |$)`);
const UN_NOMBRE = new RegExp(`(?:^| )(?!une? )${NOMBRE}(?= |$)`);

const TITRE = '(?:(?:la|le|l|m|mme|monsieur|madame|ma|mon|cliente?) )*';
const motsDuNom = (client: string): string[] => toPhrase(client).plain.split(' ').filter((mot) => mot.length > 2 && !/^(?:les?|des|mme|monsieur|madame|une?|cliente?)$/.test(mot));

interface Nommee {
  /** La phrase, sans ce qui nomme la commande. */
  plain: string;
  /** « La commande d'Ondine », « les bandeaux d'Ondine » ; sinon seul son nom est dit. */
  explicite: boolean;
}

function mettreAPart(plain: string, client: string, contenu: ContenuCommande): Nommee | null {
  const mots = motsDuNom(client);
  if (!mots.length) return null;
  const nom = `${TITRE}(?:${mots.join('|')})(?: (?:(?:de|du|la|le) )?(?:${mots.join('|')}))*`;
  const articles = contenu.lignes.map((one) => `${cleArticle(one.quoi)}[sx]?`).filter((mot) => mot.length > 6).join('|');
  const chose = `(?:(?:la|le|les|l|sa|cette|ses|ces) )?(?:(?:derniere|toute) )?(?:commande|vente|livraison${articles ? `|${articles}` : ''})`;
  // « La commande d'Ondine », « Ondine, sa commande ».
  const formes: [RegExp, boolean][] = [
    [new RegExp(`(?<=^| )(?:(?:pour|dans|sur|a) )?${chose} (?:de |d |du |des |pour |a |chez )?${nom}(?= |$)`), true],
    [new RegExp(`(?<=^| )(?:(?:pour|chez|a|de|d) )?${nom}(?: vvv)?(?= (?:(?:[a-z]+ ){0,6})(?:sa|la|cette) (?:commande|livraison)(?= |$))`), true],
    [new RegExp(`(?<=^| )(?:(?:pour|chez|a|de|d|celle de|celle d) )?${nom}(?= |$)`), false],
  ];
  for (const [forme, explicite] of formes) {
    const trouve = forme.exec(plain);
    if (!trouve) continue;
    let reste = effacer(plain, { debut: trouve.index, fin: trouve.index + trouve[0].length });
    const sa = explicite ? /(?<=^| )(?:pour |dans |sur )?(?:sa|la|cette) (?:commande|livraison)(?= |$)/.exec(reste) : null;
    if (sa) reste = effacer(reste, { debut: sa.index, fin: sa.index + sa[0].length });
    return { plain: reste, explicite };
  }
  return null;
}

const ANNULER_CLIENT = /^(?:(?:bon|finalement|en fait|du coup|et|vvv|non|a change d avis|elle|il|on|alors) )*(?:annule[rz]?|a annule|annule tout|(?:est |a ete )annulee?|veut (?:tout )?annuler|(?:ne |n en |n )(?:la |le |les )?veut plus(?: de| du tout)?|supprime[rz]?|enleve[rz]?)(?: (?:finalement|du coup|vvv|maintenant|tout))*$/;
const LIVREE_CLIENT = /^(?:(?:bon|ca y est|c est bon|et|vvv|alors|voila|finalement|elle|il) )*(?:(?:j ai|on a) (?:bien |enfin |deja )*(?:livre|depose|remis|rendu|donne)|(?:est |a ete |c est )(?:bien |enfin )?(?:livree?|recuperee?|remise)|a (?:bien |enfin )?(?:recu|recupere))(?: (?:vvv|ce matin|hier|aujourd hui|cet apres midi|ce soir|a l instant))*$/;

/** « Décale d'une semaine », « avance de deux jours » : compté à partir du jour noté. */
function lireDecalage(plain: string, contenu: ContenuCommande, now: Date): { debut: number; fin: number; livraison: NonNullable<ContenuCommande['livraison']> } | null {
  const sens = /(?:^| )(?:decale[rz]?|repousse[rz]?|reporte[rz]?)(?= |$)/.test(plain) ? 1 : /(?:^| )avance[rz]?(?= |$)/.test(plain) ? -1 : 0;
  const trouve = new RegExp(`(?<=[ #])(?:de |d )(${NOMBRE}) (jours?|semaines?)(?= |$)`).exec(plain);
  if (!sens || !trouve || !contenu.livraison) return null;
  const jours = (lireNombre(trouve[1]!) ?? 0) * (/^sem/.test(trouve[2]!) ? 7 : 1) * sens;
  const at = new Date(contenu.livraison.at);
  at.setDate(at.getDate() + jours);
  if (!jours || !Number.isInteger(jours) || at.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) return null;
  return { debut: trouve.index, fin: trouve.index + trouve[0].length, livraison: { ...contenu.livraison, at: at.getTime() } };
}

/** Ce que la phrase veut changer à la commande de ce client ; `null` : elle ne la change pas, ou ne le nomme pas. */
export function lireOrdreDuClient(text: string, now: Date, contenu: ContenuCommande): OrdreDuClient | null {
  if (!contenu.client || text.length > 400 || text.trimStart().startsWith('/')) return null;
  const phrase = toPhrase(marquer(text));
  const { text: dit, offset, asked } = trimRequest(phrase);
  if ((/\?\s*$/u.test(text) && !asked) || dit.split(' ').length > 30 || /^demande (?:a|au|lui) /.test(dit)) return null;
  const fin = offset + dit.length;
  // « Au 26 janvier » se lit comme « le 26 janvier » ; même longueur, les places ne bougent pas.
  const entiere = phrase.plain.slice(0, fin).replace(new RegExp(`(?<= )au(?= (?:${QUANTIEME})(?: (?:${MOIS_DITS.join('|')}|vvv)| finalement|$))`, 'g'), 'le');
  const nommee = mettreAPart(entiere, contenu.client, contenu);
  if (!nommee) return null;
  const { explicite } = nommee;
  let plain = '#'.repeat(offset) + nommee.plain.slice(offset);

  const nu = plain.replace(/#+|(?:^| )vvv(?= |$)/g, ' ').replace(/ +/g, ' ').trim();
  // « Annule celle de Gaël », après une réunion avec lui : la discussion dit laquelle (`lireGeste`).
  if (/(?:^| )(?:celle|annule la) /.test(entiere) && !explicite && ANNULER_CLIENT.test(nu)) return null;
  if (ANNULER_CLIENT.test(nu)) return { sorte: 'annuler', sur: explicite };
  if (LIVREE_CLIENT.test(nu)) return { sorte: 'livree', sur: explicite };

  // « Mets un logo dans sa commande » : un de plus, pas un à la place.
  const change = PAS_UNE_VALEUR.test(nu) || /(?:^| )dans (?:(?:la|sa|cette) )?commande(?= |$)/.test(entiere) ? null : lireNeuve();
  if (change) {
    const vieux = change.pas ?? lireAncien({ ...phrase, plain: nommee.plain }, offset)?.valeur ?? undefined;
    const ancien = vieux !== undefined && contenu.lignes.some((one) => one.quantite === vieux || one.prix?.centimes === vieux * 100);
    const connu = change.lignes?.some((one) => contenu.lignes.some((la) => cleArticle(la.quoi) === cleArticle(one.quoi))) ?? false;
    // « Ulysse veut trois pizzas » n'est pas sa commande.
    if (change.lignes && !connu && !explicite) return change.lignes.every((one) => PRODUIT.test(toPhrase(one.quoi).plain)) ? { sorte: 'pas-compris' } : null;
    return { sorte: 'corriger', change, sur: explicite || ((connu || change.quantite !== undefined) && ancien) || (connu && REVIENT.test(nu)) };
  }
  // Il change la commande, mais pas avec des mots compris : c'est dit, jamais laissé à un modèle.
  if (AUTRE_ORDRE.test(nu) || demandeUnTexte(text) || looksLikePenseBeteIntent(text)) return null;
  const chiffre = UN_NOMBRE.test(nu) || DATE_DITE.test(nu) || lireMontants(nu).length > 0;
  const article = contenu.lignes.some((one) => new RegExp(`(?:^| )${cleArticle(one.quoi)}[sx]?(?= |$)`).test(nu));
  return (explicite && (SIGNAL.test(nu) || chiffre)) || (article && chiffre && SIGNAL.test(nu)) ? { sorte: 'pas-compris' } : null;

  function lireNeuve(): Changement | null {
    let geste = explicite;
    const retirer = (forme: RegExp): RegExpExecArray | null => {
      const trouve = forme.exec(plain);
      if (trouve) plain = effacer(plain, { debut: trouve.index + (trouve[0].startsWith(' ') ? 1 : 0), fin: trouve.index + trouve[0].length });
      return trouve;
    };
    while (retirer(DIRE));
    const decalage = lireDecalage(plain, contenu, now);
    if (decalage) plain = effacer(plain, decalage);
    // « De 2 à 12 », « du 15 au 26 », « de vendredi à lundi » : ce qu'il remplace.
    const avant = retirer(new RegExp(`(?<=[ #])(?:de|du) (?:(?<n>${NOMBRE})|(?:${SEMAINE.join('|')}))(?: (?:${MOIS_DITS.join('|')}))?(?= (?:a|le|au) )`));
    // « En veut 12 » : des pièces, pas des euros.
    const pieces = /(?:^| |#)en (?:veut|veulent|voudrait|voulait|prend|prendra|prennent|aimerait|faut|faudrait)(?= )/.test(plain);
    const champ = retirer(/(?<=[ #])(?:(?:le|la|au|les) )?(?:prix|montant|tarif|nombre|quantite)(?: (?:de|d|du)(?=[ #]))?(?=[ #])/)?.[0];
    const nie = /(?:^| |#)(?:ne|n) /.test(plain);
    if (nie && !/(?:^| )que? /.test(plain) && !lireAncien({ ...phrase, plain }, offset)) return null;
    // Les mots du geste, sauf « au lieu de » et « plutôt que », qui disent ce qui est remplacé.
    plain = plain.replace(/[^ #]+/g, (mot, place: number, tout: string) => {
      const suite = tout.slice(place).replace(/[ #]+/g, ' ');
      if (/^(?:en tout|au total)(?: |$)/.test(suite)) return mot;
      if (/^(?:au lieu d|a la place d|plutot qu|a livrer|du coup pas)/.test(suite) || (mot === 'lieu') || (/^(?:que|qu)$/.test(mot) && /plutot $/.test(tout.slice(0, place)))) return mot;
      if (GESTE.test(mot)) {
        // « Ondine passe vendredi » : elle vient.
        geste ||= !/^passe/.test(mot) || new RegExp(`^${mot} (?:a|de|le) (?!.*(?:heures?|${SEMAINE.join('|')}))`).test(suite);
        return '#'.repeat(mot.length);
      }
      if (mot === 'c' && new RegExp(`^c (?:est|sera) (?:pour|le|a livrer|plutot|finalement|${NOMBRE})`).test(suite)) geste = true;
      // « À 45 euros », « à vendredi » : le petit mot reste, la valeur s'y lit.
      if (mot === 'a' || mot === 'au') return mot;
      return PETITS.test(mot) ? '#'.repeat(mot.length) : mot;
    });
    if (!geste) return null;
    if (decalage) return /^[ #]*$/.test(plain.replace(/(?:^| )(?:vvv|c|a|la|le)(?= |$)/g, ' ')) ? { livraison: decalage.livraison } : null;
    if (/^[ #v]*$/.test(plain)) return null;
    const lu = lireChangement({ ...phrase, plain }, offset, now, offset, contenu);
    if (!lu || lu.sorte) return null;
    // Son propre nom n'est pas un nouveau client.
    if (lu.client && motsDuNom(lu.client).some((mot) => motsDuNom(contenu.client!).includes(mot))) return null;
    const pas = avant?.groups?.n ? (lireNombre(avant.groups.n) ?? undefined) : undefined;
    const sortie: Changement = { ...lu, ...(pas !== undefined && lu.pas === undefined && !lu.livraison ? { pas } : {}) };
    if (sortie.nombre !== undefined && (pieces || (champ && /nombre|quantite/.test(champ)))) {
      const { nombre, ...reste } = sortie;
      return { ...reste, quantite: nombre! };
    }
    if (sortie.nombre !== undefined && champ) {
      const { nombre, ...reste } = sortie;
      return { ...reste, prix: { centimes: nombre! * 100, sorte: null } };
    }
    return sortie;
  }
}
