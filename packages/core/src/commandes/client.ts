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
import { ASPECT, demandeUnTexte, EN_AUTRE, PART, VEUT } from './garde.js';
import { cleArticle, effacer, lireAncien, lireChangement, marquer, MOIS_DITS, motsDuClient, PRODUIT, QUANTIEME, SEMAINE, type Changement } from './lecture.js';
import { lireMontants, lireNombre, NOMBRE } from './montant.js';

/** `sur` : la commande est dite, sans doute possible ; sinon Jarvis demande si c'est bien elle. */
export type OrdreDuClient = { sorte: 'corriger'; change: Changement; sur: boolean } | { sorte: 'pas-compris' } | { sorte: 'annuler' | 'livree'; sur: boolean };

/** Les mots du geste : ils disent qu'on change, pas quoi. */
const GESTE = /^(?:decale[rz]?|repousse[rz]?|reporte[rz]?|avance[rz]?|deplace[rz]?|change[rz]?|modifie[rz]?|corrige[rz]?|rectifie[rz]?|remplace[rz]?|passe(?:nt|r|ra|z)?|mets|met|mettre|prend|prends|prendra|prennent|veut|veulent|voudrait|voulait|aimerait|prefere|preferait|demande|garde|gardera|souhaite|souhaiterait|paye|payera|paiera|baisse[rz]?|augmente[rz]?|monte[rz]?|livre[rz]?|livree?s?)$/;
/** Ceux qui ne disent rien de plus. */
const PETITS = /^(?:finalement|plutot|maintenant|desormais|dorenavant|du|coup|en|fait|au|final|note|notes|noter|retiens|que|qu|n|ne|elle|il|elles|ils|sa|son|ses|cette|date|jour|doit|devra|faut|faudra|faudrait|dois|etre|sera|seront|est|sont|prevue?s?|se|s|y|mais|alors|jarvis|non|oui|nouveau|nouvelle|vers|jusqu|besoin|a|chez|m|ce|tiens|peut|pourra|peux|lui|seule?|seulement)$/;
const DIRE = /(?:^| )(?:vient (?:juste )?(?:de|d) (?:me |m )?(?:dire|demander|rappeler|ecrire|prevenir|appeler|telephoner)|a (?:appele|rappele|telephone)|(?:m|nous) a (?:bien |juste )?(?:dit|demande|ecrit|appele|rappele|prevenu|confirme)|a change d avis|(?:pour|et) me (?:dire|demander))(?: qu?e?(?= ))?(?= |$)/;
/** Il revient sur ce qui est noté. */
const REVIENT = /(?:^| )(?:finalement|en fait|du coup|plutot|au lieu|desormais|maintenant|a la place|au final|a change d avis|dorenavant)(?= |$)/;
/** Une différence, une négation ou une supposition : la valeur dite n'est pas la nouvelle. */
const PAS_UNE_VALEUR = /(?:^| )(?:plus(?! que )|moins|aussi|encore|ajoute[rz]?|rajoute[rz]?|enleve[rz]?|retire[rz]?|supprime[rz]?|double[rz]?|jamais|sans|autres?|supplementaires?|seconde?|deuxieme|si|peut etre|sans doute|je crois|environ|avant que|annule[rzes]*)(?= |$)/;
/** Un autre ordre, qui parle de la commande en passant. */
const AUTRE_ORDRE = /^(?:re)?fai[st](?= )|(?:^| )(?:(?:dis|redis|dire|dites|demande[rz]?) (?:a|au|aux|lui|leur)|previen[st]|prevenir|programme[rz]?|alarmes?|minuterie|rappelle[rz]?|rappeler|appelle[rz]?|appeler|envoie|envoyer|ecri[st]|ecrire|redige[rz]?|cherche[rz]?|trouve[rz]?|ouvre|ouvrir|lance[rz]?|joue[rz]?|imprime[rz]?|dessine[rz]?|modelise[rz]?|genere[rz]?|cree[rz]?|calcule[rz]?|explique[rz]?|raconte[rz]?|resume[rz]?|traduis|aide[rz]?|montre[rz]?|affiche[rz]?|lis|lire|conseille[rz]?|propose[rz]?|musique|chanson|minuteur|reveil|rappels?|agenda|calendrier|rendez vous|rdv|reunion|liste|courses|mails?|sms|messages?|photo|image|devis|facture|etiquette|colis|lumieres?|volume|combien|pourquoi|comment|quand|qui)(?= |$)/;
const SIGNAL = /(?:^| )(?:ajoute[rz]?|rajoute[rz]?|enleve[rz]?|retire[rz]?|supprime[rz]?|double[rz]?|augmente[rz]?|baisse[rz]?|annule[rzes]*|au lieu|finalement|en fait|plutot|en plus|de plus|de moins|a la place|ne (?:veut|prend)|n en (?:veut|prend)|decale[rz]?|repousse[rz]?|reporte[rz]?|avance[rz]?|deplace[rz]?|change[rz]?|modifie[rz]?|corrige[rz]?|rectifie[rz]?|remplace[rz]?|passe(?:nt|r|ra|z)?|mets|mettre|prend|prendra|veut|voudrait|prefere|livree?s?|paye|baisse[rz]?|oublie|laisse tomber)(?= |$)/;
/** Ce qui peut entourer « en rouge » ou « la moitié » sans parler d'autre chose que de l'article. */
const AUTOUR = /^(?:un|peu|bien|pas|tout|toute|tous|toutes|et|ou|les|la|le|leur|plus|du|de|changer|avoir|autant|trop|assez|cette|fois|quand|meme)$/;
/** « Je garde la commande », « garde-moi 3 bandeaux » : c'est lui qui garde, pas le client. */
const LUI_GARDE = /(?:^|(?:^| )(?:je|on|tu|nous|jarvis|et|alors|bon) )(?:(?:la|le|les|l|m|me|te|lui|en) )*garde[rz]?(?= |$)/;
const PAS_UN_CHOIX = /^(?:tu (?:crois|penses|sais)|est ce|d apres toi|a ton avis|retiens|souviens|note)(?= )|(?:^| )(?:conseils?|avis|savoir|idees?|photos?|combien|comment)(?= |$)/;
const DATE_DITE = new RegExp(`(?:^| )(?:${SEMAINE.join('|')}|demain|aujourd hui|semaines?|(?:${QUANTIEME}) (?:${MOIS_DITS.join('|')})|(?:le|au) (?:${QUANTIEME}))(?= |$)`);
const UN_NOMBRE = new RegExp(`(?:^| )(?!une? )${NOMBRE}(?= |$)`);

const TITRE = '(?:(?:la|le|l|m|mme|monsieur|madame|ma|mon|cliente?) )*';

/** Ce qui nomme la commande : elle-même, sa livraison, un de ses articles, ou le client seul. */
interface Nommee {
  /** La phrase, sans ce qui la nomme. */
  plain: string;
  par: 'commande' | 'livraison' | 'article' | 'nom';
  /** L'article dit. */
  quoi?: string;
}

function mettreAPart(plain: string, client: string, contenu: ContenuCommande): Nommee | null {
  const mots = motsDuClient(client);
  if (!mots.length) return null;
  const nom = `${TITRE}(?:${mots.join('|')})(?: (?:(?:de|du|la|le) )?(?:${mots.join('|')}))*`;
  const de = '(?:de |d |du |des |pour |a |chez )?';
  const avant = '(?<=^| )(?:(?:pour|dans|sur|a) )?';
  const la = '(?:(?:la|le|les|l|sa|cette|ses|ces) )';
  const formes: [RegExp, Nommee['par'], string?][] = [
    [new RegExp(`${avant}${la}?(?:(?:derniere|toute) )?(?:commande|vente) ${de}${nom}(?= |$)`), 'commande'],
    [new RegExp(`${avant}${la}?livraison ${de}${nom}(?= |$)`), 'livraison'],
    ...contenu.lignes.map(({ quoi }): [RegExp, Nommee['par'], string] => [new RegExp(`${avant}${la}${cleArticle(quoi)}[sx]? (?:de |d |du |des |pour )${nom}(?= |$)`), 'article', quoi]),
    [new RegExp(`(?<=^| )(?:(?:pour|chez|a|de|d|celle de|celle d) )?${nom}(?= |$)`), 'nom'],
  ];
  for (const [forme, par, quoi] of formes) {
    const trouve = forme.exec(plain);
    if (!trouve) continue;
    let reste = effacer(plain, { debut: trouve.index, fin: trouve.index + trouve[0].length });
    // « Ondine, sa commande », « Ondine annule sa commande ».
    const sa = par === 'nom' ? /(?<=^| )(?:pour |dans |sur )?(?:sa|la|cette) (commande|livraison)(?= |$)/.exec(reste) : null;
    if (!sa) return { plain: reste, par, ...(quoi ? { quoi } : {}) };
    reste = effacer(reste, { debut: sa.index, fin: sa.index + sa[0].length });
    return { plain: reste, par: sa[1] as 'commande' | 'livraison' };
  }
  return null;
}

/** « La femme de Paul veut… », « comme Paul » : le client n'est pas celui qui veut. */
const PAS_LE_SUJET = /(?:^| )(?:de|d|du|en|comme|avec|et|chez|pour|memes? [a-z]+ qu?e?) (?:(?:la|le|l|m|mme|monsieur|madame) )*$/;
const avantLeNom = (plain: string, client: string): string => plain.slice(0, Math.max(0, plain.search(new RegExp(`(?<=^| )(?:${motsDuClient(client).join('|')})(?= |$)`))));

const FIN_GESTE = '(?: (?:finalement|du coup|vvv|maintenant|tout|du carnet|de|ce matin|hier(?: (?:matin|soir))?|aujourd hui|cet apres midi|ce soir|a l instant|tout a l heure|enfin|comme prevu))*$';
const ANNULER_CLIENT = new RegExp(`^(?:(?:bon|finalement|en fait|du coup|et|vvv|non|a change d avis|elle|il|on|alors|que|qu) )*(?:(?:l )?annule[rz]?|annulait|a (?:tout )?annule|annule tout|vient d annuler|(?:est |a ete )annulee?|veut (?:tout )?annuler|(?:ne |n en |n )(?:la |le |les )?veut plus(?: du tout)?|supprime[rz]?|enleve[rz]?|oublie|laisse(?: tout)? tomber)${FIN_GESTE}`);
const LIVREE_CLIENT = new RegExp(`^(?:(?:bon|ca y est|c est bon|et|vvv|alors|voila|finalement|elle|il) )*(?:(?:je (?:l |les )?ai|j ai|on a|on l a) (?:bien |enfin |deja )*(?:livree?s?|deposee?s?|remise?s?|rendue?s?|donnee?s?)|(?:est |sont |a (?:bien )?ete |c est )(?:bien |enfin )?(?:livree?s?|recuperee?s?|remise?s?)|a (?:bien |enfin )?(?:recu|recupere)|est (?:venue?|passee?) (?:chercher|recuperer|prendre))${FIN_GESTE}`);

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
  const entiere = phrase.plain.slice(0, fin).replace(new RegExp(`(?<= )au(?= (?:${QUANTIEME})(?: (?:${MOIS_DITS.join('|')}|vvv)| finalement|$))`, 'g'), 'le')
    // « Un seul bandeau » : le nombre contre l'article, même longueur.
    .replace(/(?<= |^)(une?) (seule?)(?= )/g, '$2 $1');
  // « Nouvelle commande Ulysse », « avance sur le logo » : rien de celle qui est notée.
  if (/(?:^| )(?:(?:nouvelle|nouveau|autre) (?:commande|vente)|avance[rz]? sur)(?= |$)/.test(entiere) || LUI_GARDE.test(entiere.slice(offset).trim())) return null;
  const nommee = mettreAPart(entiere, contenu.client, contenu);
  if (!nommee) return null;
  const { par, quoi: article, plain: sansElle } = nommee;
  const explicite = par !== 'nom';
  const plusieurs = contenu.lignes.length > 1;
  let plain = '#'.repeat(offset) + nommee.plain.slice(offset);
  const net = (texte: string): string => texte.replace(/#+|(?:^| )vvv(?= |$)/g, ' ').replace(/ +/g, ' ').trim();
  const nu = net(plain);

  // Un autre ordre qui parle d'elle en passant : un rappel, un message, une image. « Dis à » : la politesse de tête compte.
  const sansDire = (texte: string): string => net(texte.replace(DIRE, ' ').replace(/(?:^| )venue? (?:chercher|recuperer)(?= |$)/, ' venu'));
  if (AUTRE_ORDRE.test(sansDire(nu)) || AUTRE_ORDRE.test(sansDire(entiere)) || demandeUnTexte(text) || (looksLikePenseBeteIntent(text) && !/^(?:tu peux )?note[rz]? /.test(dit))) return null;

  // « Ulysse a récupéré ses bandeaux », « Ulysse annule les stickers » : l'article ne dit toute la commande que s'il est seul.
  const ditArticle = contenu.lignes.find((one) => new RegExp(`(?:^| )(?:les|ses|son|sa|le|la|l|d|de) ${cleArticle(one.quoi)}[sx]?(?= |$)`).test(nu));
  const sansArticle = ditArticle ? nu.replace(new RegExp(`(?:^| )(?:les|ses|son|sa|le|la|l|d|de) ${cleArticle(ditArticle.quoi)}[sx]?(?= |$)`), '').trim() : nu;
  const gestes = [sansArticle, net(sansArticle.replace(DIRE, ' '))];
  const geste = gestes.some((un) => ANNULER_CLIENT.test(un)) ? 'annuler' : gestes.some((un) => LIVREE_CLIENT.test(un)) ? 'livree' : null;
  if (geste) {
    // « Annule celle de Gaël », après une réunion avec lui : la discussion dit laquelle (`lireGeste`).
    if (geste === 'annuler' && /(?:^| )celle /.test(entiere)) return null;
    if (plusieurs && (ditArticle || par === 'article')) return { sorte: 'pas-compris' };
    return { sorte: geste, sur: par === 'commande' || (geste === 'livree' && (explicite || ditArticle !== undefined)) };
  }

  const change = PAS_UNE_VALEUR.test(nu) || /(?:^| )dans (?:(?:la|sa|cette) )?commande(?= |$)/.test(entiere) || (/(?:^| )(?:baisse|augmente|monte)[rz]?(?= )/.test(nu) && !new RegExp(` a ${NOMBRE}`).test(nu)) ? null : lireNeuve();
  if (change) {
    const vieux = change.pas ?? lireAncien({ ...phrase, plain: nommee.plain }, offset)?.valeur ?? undefined;
    const ancien = vieux !== undefined && contenu.lignes.some((one) => one.quantite === vieux || one.prix?.centimes === vieux * 100);
    // « Ulysse a commandé 3 bandeaux » : peut-être une autre commande.
    if (/(?:^| )a (?:commande|pris)(?= )/.test(nu) && !ancien) return null;
    // La livraison a un jour ; son prix n'est pas celui des bandeaux.
    if (par === 'livraison' && Object.keys(change).some((cle) => cle !== 'livraison' && cle !== 'jourFlou')) return { sorte: 'pas-compris' };
    for (const { quoi } of change.lignes ?? []) {
      const memes = contenu.lignes.filter((one) => cleArticle(one.quoi) === cleArticle(quoi));
      // « Ulysse veut trois pizzas » n'est pas sa commande ; « 2 heures de travail », « 5 cm » non plus.
      if (!memes.length && !PRODUIT.test(toPhrase(quoi).plain)) return explicite || contenu.lignes.some((one) => new RegExp(`(?:^| )${cleArticle(one.quoi)}[sx]?(?= |$)`).test(nu)) ? { sorte: 'pas-compris' } : null;
      // Des ronds et des carrés : lesquels ?
      if (memes.length > 1 || (!memes.length && !explicite)) return { sorte: 'pas-compris' };
    }
    // « Mets 3 bandeaux à la commande d'Ulysse » : trois de plus, ou trois en tout ? Et « 35 euros pièce », de quel article ?
    if (change.lignes && !ancien && /(?:^| )(?:mets|met|mettre) .* a (?:la |sa )?commande(?= |$)/.test(entiere)) return { sorte: 'pas-compris' };
    if (plusieurs && par !== 'article' && change.prix?.sorte === 'chacun' && !change.lignes && !change.article && !ancien) return { sorte: 'pas-compris' };
    // « Les bandeaux d'Ulysse, c'est 35 euros » : eux seuls.
    if (par === 'article' && plusieurs) {
      if (change.lignes || change.client || change.article) return { sorte: 'pas-compris' };
      if (change.livraison || change.jourFlou) return { sorte: 'corriger', change, sur: false };
      if (contenu.lignes.filter((one) => cleArticle(one.quoi) === cleArticle(article!)).length > 1) return { sorte: 'pas-compris' };
      change.article = article!;
    }
    const connu = change.lignes !== undefined || change.quantite !== undefined;
    return { sorte: 'corriger', change, sur: !/(?:^| )gard(?:e|era)(?= |$)/.test(nu) && (explicite || (connu && (ancien || (change.lignes !== undefined && REVIENT.test(nu))))) };
  }
  // Il change la commande, mais pas avec des mots compris : c'est dit, jamais laissé à un modèle.
  const chiffre = UN_NOMBRE.test(nu) || DATE_DITE.test(nu) || lireMontants(nu).length > 0 || / (?:de|en) (?:plus|moins)(?= |$)/.test(nu);
  const nomme = contenu.lignes.some((one) => new RegExp(`(?:^| )${cleArticle(one.quoi)}[sx]?(?= |$)`).test(nu));
  // « Ondine veut les bandeaux en rouge », « n'en prend que la moitié » : la réponse ne dépend pas de ce qu'un modèle en dirait.
  const reste = nu.replace(ASPECT, ' ').replace(PART, ' ').split(' ').filter((mot) => mot && !PETITS.test(mot) && !GESTE.test(mot) && !AUTOUR.test(mot) && !VEUT.test(mot));
  const veut = VEUT.test(nu) && !EN_AUTRE.test(nu) && !PAS_UN_CHOIX.test(dit) && !PAS_LE_SUJET.test(avantLeNom(entiere.slice(offset), contenu.client)) &&
    (nomme || / en (?:veut|veulent|voudr|voul|pren|repren|aimer|gard|souhait)/.test(` ${nu}`) || ((ASPECT.test(nu) || PART.test(nu)) && !reste.length));
  return veut || (explicite && (SIGNAL.test(nu) || chiffre)) || (nomme && chiffre && SIGNAL.test(nu)) ? { sorte: 'pas-compris' } : null;

  function lireNeuve(): Changement | null {
    let geste = explicite;
    const retirer = (forme: RegExp): RegExpExecArray | null => {
      const trouve = forme.exec(plain);
      if (trouve) plain = effacer(plain, { debut: trouve.index + (trouve[0].startsWith(' ') ? 1 : 0), fin: trouve.index + trouve[0].length });
      return trouve;
    };
    while (retirer(DIRE));
    if (retirer(/(?<=[ #]|^)(?:(?:m |m en |en )?a (?:commande|pris)|j ai fait un prix|n en (?:veut|prend|prendra) plus que)(?= )/)) geste = true;
    const decalage = lireDecalage(plain, contenu, now);
    if (decalage) plain = effacer(plain, decalage);
    // « De 2 à 12 », « du 15 au 26 », « de vendredi à lundi » : ce qu'il remplace.
    const avant = retirer(new RegExp(`(?<=[ #])(?:de|du) (?:(?<n>${NOMBRE})|(?:${SEMAINE.join('|')}))(?: (?:${MOIS_DITS.join('|')}))?(?= (?:a|le|au) )`));
    // « En veut 12 » : des pièces, pas des euros.
    const pieces = /(?:^| |#)en (?:veut|veulent|voudrait|voulait|prend|prendra|prennent|aimerait|faut|faudrait|a commande|a pris)(?= )/.test(sansElle);
    const champ = retirer(/(?<=[ #])(?:(?:le|la|au|les) )?(?:prix|montant|tarif|nombre|quantite)(?: (?:de|d|du)(?=[ #]))?(?=[ #])/)?.[0];
    const nie = /(?:^| |#)(?:ne|n) /.test(plain);
    if (nie && !/(?:^| |#)(?:que|qu) /.test(plain) && !lireAncien({ ...phrase, plain }, offset)) return null;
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
      if (mot === 'sera' || mot === 'seront') geste = true;
      if (mot === 'c' && new RegExp(`^c (?:est|sera) (?:pour|le|a livrer|plutot|finalement|demain|${SEMAINE.join('|')}|${NOMBRE})`).test(suite)) geste = true;
      // « À 45 euros », « à vendredi » : le petit mot reste, la valeur s'y lit.
      if (mot === 'a' || mot === 'au') return mot;
      return PETITS.test(mot) ? '#'.repeat(mot.length) : mot;
    });
    if (!geste) return null;
    if (decalage) return /^[ #]*$/.test(plain.replace(/(?:^| )(?:vvv|c|a|la|le)(?= |$)/g, ' ')) ? { livraison: decalage.livraison } : null;
    if (/^[ #v]*$/.test(plain)) return null;
    const lu = lireChangement({ ...phrase, plain }, offset, now, offset, contenu);
    if (!lu || lu.sorte) return null;
    // Son propre nom n'est pas un nouveau client, ni « à Lyon » ; « livre-la à Paul » non plus.
    if (lu.client && !new RegExp(`(?:^| |#)(?:pour |client(?:e)? (?:c est )?|c est (?:pour )?)(?:${motsDuClient(lu.client).join('|') || '#'})(?= |$)`).test(sansElle.replace(/(?:^| )(?:m|mme|monsieur|madame)(?= )/g, ''))) return null;
    if (lu.client && /(?:^| )livre/.test(sansElle)) return null;
    if (lu.client && motsDuClient(lu.client).some((mot) => motsDuClient(contenu.client!).includes(mot))) return null;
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
