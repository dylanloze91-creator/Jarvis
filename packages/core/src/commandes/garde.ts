/**
 * Le carnet des commandes ne change que par ses règles (carte 15b, 31 décembre 2026). Un modèle qui voit la vente dans la
 * discussion répondait « 70 € au total, je le note » sans que rien ne soit écrit. Dès qu'une vente est dans la discussion,
 * **chaque réponse** d'un modèle est relue face au carnet :
 * - elle redit la commande avec un autre prix, un autre nombre ou un autre jour : fausse ;
 * - elle annonce un changement : fausse si elle nomme la commande, ou si la phrase d'avant en parlait (`suiteDeCommande`) ;
 * ce qui est écrit est dit à la place. Une histoire, un prix trouvé sur Internet ou un rappel posé sortent tels quels.
 */
import type { AgentEvent } from '../agent/agent.js';
import { isReadOnlyTool, readRequest } from '../agent/claimGuard.js';
import { isThanks } from '../vitesse/contexteTete.js';
import { direCommande, totalCommande, type ContenuCommande } from './commandes.js';
import { apporteUnSujet, cleArticle, detteDunAutre, nommeClient, nommeCommande, revientDessus } from './lecture.js';
import { lireMontants, lireNombre } from './montant.js';
import { plainOf, toPhrase } from '../pensebete/phrase.js';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const NOTE = String.raw`(?:not|reten|retien|enregistr|mémoris|inscri|pris (?:bonne )?note|prends (?:bonne )?note)`;
const CHANGE = String.raw`(?:corrig|modifi|chang|rectifi|ajust|ajout|rajout|actualis|remplac|annul|supprim|effac|précisé|passée?s? à |enlev|retir|remis|remets(?! à)|rétabli|réactiv|restaur|rouvert|réouvert|relancée|revenue|rappelée?s?(?!\p{L})|(?<=est |a été |maintenant )reprise|mis(?:e|es)? |mets |déplac|décal|repouss|report|avanc|marqu|valid|confirm|effectu|réglé|livré|payé|pris(?:e|es)? en compte|prends en compte|(?:en )?tiens compte|occupe|fait(?:e|es|s)?(?=[\s.,!:]|$)(?! (?:pour|partie|que|de|avec)(?!\p{L})))`;
const PETITS = String.raw`(?:(?:bien|donc|aussi|tout|déjà|maintenant|désormais|tout de suite|y|en|le|la|les|l['’]|m['’]en) ?)*`;
const annonceDe = (mots: string): RegExp => new RegExp(
  String.raw`(?<!\p{L})(?:(?:je l['’]ai|je les ai|je (?:lui|leur) (?:en )?ai|j['’]ai|j['’]en|je viens de|je vais|je l['’]|j['’]|je m['’]en|je) ?${PETITS}${mots}|(?:c['’]est|est|sont|sera|a été|ont été|a bien été|voilà,?) ${PETITS}${mots}|(?:commande|vente|prix|livraison|quantité|date|devis|total|correction|modification|changement)s? ${PETITS}${mots})|^\P{L}*(?:(?:oui|ok|bon|parfait|d['’]accord|très bien|voilà|super|et)\P{L}+)*(?:bien )?${mots}`,
  'iu',
);
const ANNONCE_NOTE = annonceDe(NOTE);
const ANNONCE_CHANGE = new RegExp(String.raw`${annonceDe(CHANGE).source}|(?<!\p{L})(?:commande|prix|livraison|quantité|total)[^.!?]{0,40} passe(?:nt)? (?:à|au|de)|(?:carnet|devis|commande) (?:est |sont )?${PETITS}à jour`, 'iu');
const NIE = /(?<!\p{L})(?:ne|n['’])[^.!?]{0,30}(?:pas|rien|aucun)(?!\p{L})|(?<!\p{L})(?:rien|aucune?|jamais|pas (?:encore|été|pu))(?!\p{L})/iu;
/** « Dis-moi le prix et je le note », « si tu veux, je le change » : une offre. */
const OFFRE = /(?<!\p{L})(?:dis-(?:le-)?moi|donne-moi|redis|précise|si tu|si vous|dès que|quand tu|tu veux|veux-tu|souhaites-tu|je peux)(?!\p{L})/iu;

/** « Ajoute une petite carte » : un conseil, à faire par lui. */
const A_LUI_DE_FAIRE = /^\P{L}*(?:ajoute|rajoute|note|change|corrige|modifie|retire|enlève|mets|décale|repousse|avance|livre|confirme|valide|marque|remplace|remets|annule)(?!\p{L})/iu;

/** Morceau par morceau : « c'est noté, il n'y a pas de souci », « c'est corrigé, autre chose ? » annoncent bien. */
function annonces(reponse: string, lesquelles: RegExp): boolean {
  return reponse.split(/(?<=[.!?\n])\s*/u).some((phrase) => {
    const morceaux = phrase.split(/[,;:]\s+/u);
    return morceaux.some((morceau, place) => !/\?\s*$/u.test(morceau) && !A_LUI_DE_FAIRE.test(morceau) && lesquelles.test(morceau) && !NIE.test(morceau) && !morceaux.slice(0, place + 1).some((un) => OFFRE.test(un)));
  });
}

/** La réponse dit-elle qu'une commande a été notée ou changée ? */
export const annonceUnChangement = (reponse: string): boolean => annonces(reponse, ANNONCE_NOTE) || annonces(reponse, ANNONCE_CHANGE);

const simple = (texte: string): string => ` ${toPhrase(texte.replace(/[*_#`]/gu, ' ').replace(/€/gu, ' euros ')).plain.trim()} `;
const NOMBRES = String.raw`(?:\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quarante|cinquante|cent)`;

function montantsDe(reponse: string): number[] {
  const mots = simple(reponse);
  return [
    ...lireMontants(mots.trim()).map((one) => one.centimes),
    ...[...mots.matchAll(new RegExp(`(?<= )((?:${NOMBRES} )+)(?=(?:la piece|piece|chacune?|l unite|la paire) )|(?<= prix (?:est|passe|sera|est maintenant) (?:de|a) )((?:${NOMBRES} )+)`, 'g'))]
      .concat([...mots.matchAll(new RegExp(`(?<= )${NOMBRES} a ((?:${NOMBRES} )+)`, 'g'))])
      .flatMap((one) => { const lu = lireNombre((one[1] ?? one[2])!.trim()); return lu === null ? [] : [Math.round(lu * 100)]; }),
  ];
}

const uniques = (commandes: readonly ContenuCommande[]): number[] => {
  const totaux = commandes.map(totalCommande);
  return [
    ...totaux.filter((one) => one !== null),
    totaux.reduce<number>((somme, one) => somme + (one ?? 0), 0),
    ...commandes.flatMap((one) => one.lignes.flatMap((ligne) => (ligne.prix ? [ligne.prix.centimes, ligne.prix.centimes * ligne.quantite] : []))),
  ];
};

/** Un nombre d'articles qui n'est celui d'aucune : « 3 beaux logos », « la quantité est de 3 ». */
function autreNombre(reponse: string, commandes: readonly ContenuCommande[]): boolean {
  const lignes = commandes.flatMap((one) => one.lignes);
  const mots = simple(reponse).trim().split(' ');
  const quantite = /(?<= )(?:quantite|nombre) (?:[a-z]+ ){0,3}(?:de|a|est) ([a-z0-9]+) /.exec(simple(reponse));
  if (quantite && lireNombre(quantite[1]!) !== null && !lignes.some((one) => one.quantite === lireNombre(quantite[1]!))) return true;
  const fait = new RegExp(` ca (?:en )?fait (${NOMBRES}) (?!euros|centimes|pour cent|${NOMBRES})`).exec(simple(reponse));
  if (fait && !lignes.some((one) => one.quantite === lireNombre(fait[1]!)) && !uniques(commandes).includes(lireNombre(fait[1]!)! * 100)) return true;
  return mots.some((mot, place) => {
    if (!new RegExp(`^${NOMBRES}$`).test(mot)) return false;
    const nombre = lireNombre(mot);
    const memes = lignes.filter((one) => [mots[place + 1], nombre === 1 ? undefined : mots[place + 2]].some((suivant) => suivant !== undefined && cleArticle(one.quoi) === cleArticle(suivant)));
    return nombre !== null && memes.length > 0 && !memes.some((one) => one.quantite === nombre);
  });
}

/** Un autre jour de livraison que celui du carnet. */
function autreJour(reponse: string, commandes: readonly ContenuCommande[]): boolean {
  const vrais = commandes.flatMap((one) => (one.livraison ? [JOURS[new Date(one.livraison.at).getDay()]!] : []));
  return reponse.split(/(?<=[.!?\n])\s*/u).some((phrase) => {
    const jours = [...simple(phrase).matchAll(new RegExp(`(?<= )(?:${JOURS.join('|')})(?= )`, 'g'))].map(([jour]) => jour);
    return /(?<!\p{L})(?:livr\p{L}*|command\p{L}*|report\p{L}*|décal\p{L}*|repouss\p{L}*)(?!\p{L})/iu.test(phrase) && jours.length > 0 && !jours.some((jour) => vrais.includes(jour));
  });
}

const autrePrix = (reponse: string, commandes: readonly ContenuCommande[]): boolean => {
  const vrais = uniques(commandes);
  return montantsDe(reponse).some((montant) => !vrais.includes(montant));
};

/** La réponse cite-t-elle un prix, un nombre d'articles ou un jour qui n'est celui d'aucune de ces commandes ? */
export function reditAutrement(reponse: string, commandes: readonly ContenuCommande[]): boolean {
  const dite = sansConseil(reponse);
  return autrePrix(dite, commandes) || autreNombre(dite, commandes) || autreJour(dite, commandes);
}

/** « Tu peux proposer 25 € pièce », « beaucoup prennent 40 € » : un conseil, pas ce qui est au carnet. */
const sansConseil = (reponse: string): string => reponse.split(/(?<=[.!?\n])\s*/u).filter((phrase) => !/(?<!\p{L})(?:tu (?:peux|pourrais)|propose|demande-lui|beaucoup|en général|souvent|en moyenne|environ|d['’]habitude|prix correct)(?!\p{L})/iu.test(phrase)).join(' ');

const EN_COURS = /(?<!\p{L})(?:(?:te|vous|me|nous) (?:doit|doivent|devait)|en (?:cours|attente)|à (?:livrer|préparer|encaisser)|(?:doit|dois|devez) livrer|reste(?:nt)? à|(?:(?:est|encore|toujours) (?:active|valable|maintenue|prévue|d['’]actualité)|de nouveau (?:active|valable|en cours|là)))(?!\p{L})/iu;
/** « Oui, elle est à livrer », « ta commande est toujours en cours » : quand tout est annulé, c'est faux sans rien nommer. */
const EN_COURS_NETTE = /(?<!\p{L})(?:commande|vente|elle)(?!\p{L})[^.!?\n]{0,25}(?:en cours|à (?:livrer|préparer)|(?:est|encore|toujours|de nouveau) (?:active|valable|maintenue))(?!\p{L})/iu;
const PAS_LIVREE = /(?<!\p{L})(?:en cours|à (?:livrer|préparer)|pas (?:encore )?(?:été )?livrée?s?)(?!\p{L})/iu;
const PAS_ANNULEE = /(?<!\p{L})(?:n['’](?:est|a|ont|était|avait)|ne|pas|jamais|non)(?!\p{L})[^.!?]{0,25}annul/iu;
const ANNULEE = /(?<!\p{L})(?:commande|vente|celle)(?!\p{L})[^.!?]{0,40}annulée?s?(?!\p{L})|(?<!\p{L})(?:elle|c['’]) ?est (?:bien |déjà )?annulée?(?!\p{L})/iu;

/** Une commande annulée dite due, en cours ou « pas annulée » ; une livrée dite à livrer ; une autre, dite annulée. */
function autreEtat(reponse: string, commandes: CommandesIci['commandes'], toutes: CommandesIci['commandes']): boolean {
  const nommees = commandes.filter((one) => nommeClient(reponse, one));
  const dont = nommees.length ? nommees : commandes;
  const phrases = reponse.split(/(?<=[.!?\n])\s*/u).filter((phrase) => !/\?\s*$/u.test(phrase));
  const morceaux = phrases.flatMap((phrase) => phrase.split(/[,;]\s+/u).map((morceau) => ({ morceau, phrase })));
  const vivantes = dont.filter((one) => one.etat !== 'annulee');
  const sansClient = (one: ContenuCommande): ContenuCommande => ({ ...one, client: null });
  // Un client qui a aussi une commande en cours : la phrase doit nommer l'article de l'annulée, que l'autre n'a pas.
  const parle = (une: ContenuCommande, phrase: string): boolean => {
    const autres = vivantes.filter((autre) => autre !== une && (autre.client === une.client || !nommees.length));
    return !autres.length || (nommeCommande(phrase, sansClient(une)) && !autres.some((autre) => nommeCommande(phrase, sansClient(autre))));
  };
  // « L'année en cours », « ton frère te doit 50 euros » : rien de la commande n'est dit.
  const delle = (phrase: string): boolean => nommees.length > 0 || dont.some((one) => nommeCommande(phrase, one)) || /(?<!\p{L})(?:commandes?|ventes?|elle)(?!\p{L})/iu.test(phrase) || montantsDe(phrase).some((montant) => uniques(dont).includes(montant));
  const ditFaux = (une: ContenuCommande, mots: RegExp): boolean => morceaux.some(({ morceau, phrase }) => mots.test(morceau) && (mots === PAS_LIVREE || !NIE.test(morceau)) && delle(phrase) && parle(une, phrase));
  return dont.some((une) => {
    if (une.etat === 'annulee') return phrases.some((phrase) => PAS_ANNULEE.test(phrase) && parle(une, phrase)) || (!/annul/iu.test(reponse) && ditFaux(une, EN_COURS));
    return une.etat === 'livree' && !/(?<!pas |encore )livrée/iu.test(reponse) && dont.every((one) => one.etat === 'livree') && ditFaux(une, PAS_LIVREE);
  }) || (vivantes.length === dont.length && dont.length > 0 && morceaux.some(({ morceau }) => ANNULEE.test(morceau) && !NIE.test(morceau) && !OFFRE.test(morceau) && !toutes.some((one) => one.etat === 'annulee' && nommeClient(morceau, one))));
}

/** « Une vente n'a jamais été créée dans ton carnet », « je ne trouve pas sa commande » : il y en a une. « Aucune en cours » peut être vrai. */
const JAMAIS = /(?<!\p{L})(?:(?:commande|vente)s?(?!\p{L})[^.!?]{0,40}(?<!\p{L})(?:jamais (?:été )?(?:créé|noté|enregistré|existé|eu lieu)|n['’]existe|n['’]a pas été (?:créé|noté|enregistré)|n['’](?:est|apparaît) pas dans (?:ton|le|mon|ce) carnet)|(?:aucune?|pas (?:trouvé )?(?:de|la|sa|cette)|trouve pas (?:de|la|sa|cette)|vois pas (?:de|la|sa|cette)) (?:commandes?|ventes?)(?!\p{L}))/iu;
const dejaLa = (reponse: string): boolean => reponse.split(/(?<=[.!?\n])\s*/u).some((phrase) => JAMAIS.test(phrase) && !/oubli|annul|livr|en cours|en attente|pa[iy]|autre|nouvelle/iu.test(phrase));

/** « C'est noté comme payé », « reste 40 € impayés », « ce paiement est retenu » : le carnet ne sait rien des paiements. */
const PAIEMENT_DIT = /(?<!\p{L})(?:not|enregistr|marqu|reten|mémoire)\p{L}*(?!\p{L})[^.!?\n]{0,30}(?<!\p{L})(?:payée?s?|réglée?s?)(?!\p{L})|(?<!\p{L})(?:reste|montant|solde)(?!\p{L})[^.!?\n]{0,40}impayé|(?<!\p{L})(?:paiement|règlement)(?!\p{L})[^.!?\n]{0,20}(?<!\p{L})(?:est|a été) (?:bien |donc |maintenant )*(?:noté|retenu|enregistré|pris en compte|validé|confirmé)/iu;
const paiementInvente = (reponse: string): boolean => reponse.split(/(?<=[.!?\n])\s*/u).some((phrase) => PAIEMENT_DIT.test(phrase) && !/\?\s*$/u.test(phrase) && !/(?<!\p{L})(?:ne (?:note|suis|gère|garde)|n['’]enregistre|que le (?:paiement|règlement)|tant que|quand|dès que)(?!\p{L})/iu.test(phrase));

/** « La commande de Bruno est annulée, … » quand elle l'est : vrai, ce n'est pas un changement annoncé. */
function sansAnnulationVraie(reponse: string, commandes: CommandesIci['commandes']): string {
  const partout = commandes.filter((one) => nommeClient(reponse, one));
  return reponse.replace(/[^.!?,;\n]*annulée?s?(?!\p{L})[^.!?,;\n]*[.!?,;\n]*\s*/giu, (morceau) => {
    const ici = commandes.filter((one) => nommeClient(morceau, one));
    const dont = ici.length ? ici : partout.length ? partout : commandes;
    return dont.length && dont.every((one) => one.etat === 'annulee') ? '' : morceau;
  });
}

/** Une question, ou un texte à écrire (« un message pour Igor ») : la réponse peut parler de la commande librement. */
export function demandeUneReponse(dit: string): boolean {
  const lu = readRequest(dit);
  const poli = /(?<!\p{L})(?:(?:tu|vous) (?:peux|pourrais|veux|pouvez|pourriez)|(?:peux|pourrais)-tu)(?!\p{L})/iu.test(dit);
  return demandeUnTexte(dit) || (!poli && (/\?\s*$/u.test(dit) || lu.question));
}

/** Un texte à écrire pour quelqu'un : « votre commande est bien enregistrée » s'adresse à lui. */
export const demandeUnTexte = (dit: string): boolean =>
  readRequest(dit).drafting || /(?<!\p{L})(?:prépar|fai[st]|écri|rédig|tap)\p{L}*[^.!?]{0,20}(?<!\p{L})(?:message|mail|e-mail|sms|texto|facture|devis|lettre|mot|reçu)(?!\p{L})/iu.test(dit);

/** « C'est corrigé ? », « tu as bien changé le prix ? » : le carnet répond, pas un modèle. */
export const demandeSiCestFait = (dit: string): boolean =>
  /^(?:(?:alors|et|donc|jarvis) )*c est (?:bien )?(?:bon|juste) pour (?:le prix|la quantite|le nombre|la date|le jour|la commande)$/.test(plainOf(dit).trim()) && /\?\s*$/u.test(dit) ||
  /^(?:(?:alors|et|donc|du coup|bon|jarvis|euh) )*(?:c est|ca y est c est|tu (?:l |les )?as|est ce que (?:c est|tu (?:l |les )?as)) (?:bien |bon |vraiment |deja |enfin )*(?:corrigee?s?|notee?s?|changee?s?|modifiee?s?|enregistree?s?|mise? a jour|pris en compte|rectifiee?s?|fait)(?: (?:le prix|la quantite|le nombre|la date|le jour|la commande(?: (?:de|d) [a-z ]{2,30})?|la vente|dans (?:le|ton|mon) carnet|cette fois|alors|jarvis))*$/.test(plainOf(dit).trim());

/** « Tu es sûr ? », juste après une commande. */
export const demandeSiCestSur = (dit: string): boolean => /\?/.test(dit) && /^(?:(?:alors|et|donc|bon|jarvis|euh) )*(?:(?:tu es|t es|c est) (?:bien |vraiment )?(?:sure?|certaine?|bon)|sur|vraiment)$/.test(plainOf(dit).trim());

/** « C'est corrigé », « j'ai annulé », « la commande est à jour » : sans outil qui a agi, c'est faux, quoi qu'il ait dit. */
const CHANGE_NET = new RegExp(String.raw`^\P{L}*(?:(?:oui|ok|bon|parfait|d['’]accord|très bien|voilà|super|top)\P{L}+)*(?:(?:et |voilà )?(?:c['’]est|je l['’]ai|je les ai|j['’]ai) ${PETITS}(?:corrig|modifi|rectifi|annul|supprim|effac|décal|repouss|report|rétabli|réactiv|remise?(?!\p{L}| à | en )|mis à jour|passée?s? à )|je (?:la |l['’])(?:remets|rétablis|réactive)(?! (?:à|sur) )|(?:la|sa|cette|votre) (?:commande|vente|livraison)[^.!?]{0,30} est ${PETITS}(?:corrig|modifi|annul|supprim|effac|décal|report|repouss|livré|payé|réglé|confirm|marqu|à jour|au nom|remis|rétabli|réactiv|restaur|rappelée|de retour))`, 'iu');

const AILLEURS = /(?<= )(?:volume|le son|lumieres?|lampes?|musique|chanson|morceau|minuteurs?|reveils?|rappels?|rappelle|alarmes?|listes?|courses|images?|meteo|mails?|pain|colis|internet)(?= )/;
const AUTRE_SUJET = /^ (?:(?:jarvis|et|bon|alors|dis) )*(?:cherche|trouve|lis|raconte|explique|parle|donne moi|montre|lance|joue|ouvre|ferme|allume|eteins|bonjour|salut|coucou|bonsoir|bonne|ca va|comment|bravo|bien joue|super|genial|excellent|je vais|je sors|je pars|j ai|encore une|t es|tu es|sinon|qui|pourquoi|c est quoi)(?= )|(?<= )(?:ma commande|mon (?:paquet|train|vol|match)|mes commandes|(?:mon|ma|mes) (?:freres?|soeurs?|pere|mere|fils|filles?|potes?|copains?|copines?|femme|mari|cousine?s?|parents|enfants?)|maman|papa|j attends|amazon|le (?:train|match|film)|rendez vous|en general|en moyenne|idees?|achetee?|commande une?|colis)(?= )/;

/**
 * La phrase parle-t-elle de la commande ? `nette` : « il en veut un de plus », « le prix », « décale à lundi » ; `courte` :
 * « ok », « vas-y », qui ne vaut que si rien d'autre n'a été fait depuis.
 */
export function suiteDeCommande(dit: string): 'nette' | 'courte' | null {
  const mots = simple(dit.replace(/[?!.]/gu, ' '));
  if (/^ (?:non |nan |bon |jarvis )*(?:oui|ouais|non|ok|okay|top|allez|alors|nickel|impec|impeccable|go|yes|carrement|ca roule|bah (?:oui|si)|ben (?:oui|si)|d accord|vas y|fais (?:le|la|ca)|on fait comme ca|c est ca|ca marche|parfait|exact|exactement|voila|je confirme|confirme|comme ca|si|entendu|bien sur|enfin bref|tu (?:as|peux) (?:compris|repeter)|et pour|c est bon|(?:tu es|t es) sure?)(?: [a-z0-9]+){0,3} $/.test(mots) && !AILLEURS.test(mots)) return 'courte';
  if (AILLEURS.test(mots) || AUTRE_SUJET.test(mots)) return null;
  const nombre = new RegExp(`(?<= )${NOMBRES}(?= )`).test(mots);
  const jour = new RegExp(`(?<= )(?:demain|${JOURS.join('|')})(?= )`).test(mots);
  const ordre = mots.replace(/^ (?:(?:tu (?:peux|pourrais)|peux tu|il faut|faut)(?= ))?/, '').replace(/^ ?(?:(?:la|le|les|l) )?/, ' ');
  return /(?<= )(?:ils?|elles?|le client|la cliente|lui|l autre)(?= ).*(?<= )(?:en|la|l|les|prefere|payee?|paye|regle|annule|doit|livree?s?|desistee?|appelle|prix|euros|avis|remise|plus)(?= )/.test(mots)
    || /(?<= )(?:lui (?:ai|fais|fait|offre|mets)|la meme (?:chose )?pour|pareil pour|reduc|reduction|ristourne|rabais|precise que|(?:c est|je (?:l |les )(?:ai )?) ?(?:bien )?(?:livree?s?|payee?|reglee?)|vire (?:la|le)|efface (?:la|le)|jette (?:la|le))(?= )/.test(mots)
    || ((nombre || jour || / pas /.test(mots)) && /(?<= )(?:finalement|en fait|plutot|pret|prete)(?= )/.test(mots))
    || /(?<= )(?:de plus|de moins|en plus|au lieu de|remise|balles|la piece|la paire|chacune?|euros)(?= )/.test(mots)
    || /^(?: [a-z0-9]+){0,4} (?:prix|quantite|nombre|total|livraison|commande|vente|date|client)(?: [a-z0-9]+){0,3} $/.test(mots)
    || (new RegExp(`^ (?:(?:non|en fait|finalement|plutot|bon|et|jarvis) )*(?:(?:decale|repousse|reporte|avance|change|corrige|modifie|rectifie|annule|rajoute|ajoute|retire|enleve|supprime|livre|passe|compte|note|baisse|monte|efface)r?|mets|mettre)(?: (?:le|la|les|ca|l))?(?: |$)`).test(ordre) && (nombre || jour || ordre.trim().split(' ').length <= 3))
    || (nombre && (revientDessus(dit) || /(?<= )je prefere(?= )/.test(mots) || mots.trim().split(' ').length <= 2))
    ? 'nette' : null;
}

/** Ce qu'un client veut ; « veut venir », « préfère rester » n'en est pas. */
export const VEUT = /(?:^| )(?:veut|veulent|voudrait|voudraient|voulait|voudra|prend|prends|prendra|prendrait|prennent|prefere|preferent|preferait|aimerait|souhaite|souhaiterait|garde|gardera|choisit|a choisi|demande|refuse)(?! (?:(?:pas|bien|plutot|finalement|juste|me|m|te|t|se|s|nous|lui|y|en|le|la|les|l) )*(?!(?:payer|recevoir|changer|ajouter|retirer|enlever|decaler|avancer|commander|prendre|reprendre|garder|avoir|mettre|noir|premier|dernier|papier|sticker)(?= |$))[a-z]{2,}(?:er|ir|oir|dre|tre|ire|rire)(?= |$))(?= |$)/;

/** « En rouge », « plus grand », « la taille » : une façon de faire l'article, que le carnet ne range pas à part. */
export const ASPECT = /(?:^| )(?:en (?:plus )?(?:rouge|bleu|noir|blanc|vert|jaune|orange|rose|violet|gris|marron|beige|dore|argente?|or|argent|chrome|carbone|couleurs?|mat|brillant|satine|transparent|holographique|reflechissant|vinyle|petit|grand|[a-z]+ (?:mat|brillant|clair|fonce))s?|plus (?:petit|grand|large|long|court|fin|epais|clair|fonce)e?s?|(?:la|les|une|d|l) (?:autre )?(?:couleur|taille|police|finition|ecriture)s?|(?:le|du) (?:mat|brillant|texte|rouge|bleu|noir|blanc))(?= |$)/;
/** Une part de ce qui est noté : « la moitié », « le reste ». Le carnet ne la calcule pas. */
export const PART = /(?:^| )(?:la moitie|le double|le triple|le tiers|le reste|la totalite|le meme|la meme|les memes|pareil)(?= |$)/;
/** « Ondine en veut à Paul », « en prend soin » : rien de sa commande. */
export const EN_AUTRE = /(?:^| )(?:(?:m|t|s|lui|nous|vous) en (?:veut|voulait|voudra)|en (?:veut|voulait|voudra) a(?! l unite)|en prend(?:ra)? (?:soin|note|conscience|plein|pour son)|prend(?:ra)? (?:le plus grand |grand )?soin)(?= |$)/;
/** Il change quelque chose, peut-être : « réduit à 5 », « s'est trompée », « hésite ». */
const BOUGE = /(?<= )(?:finalement|en fait|plutot|du coup|d avis|pa(?:ie|ye)[a-z]*|reglera|reduit|reduira|en (?:re)?(?:prend|prendra|veut|voudrait|commandera|rajoute|ajoute|enleve|retire)|en a (?:trop|assez)|trompee?|hesite|reflechi|a choisi|redemande|se desiste|opte|annulerait|repasse a|double|exige|repousse|revient sur|insiste|decide de prendre)(?= )/;

/**
 * La phrase nomme un client du carnet et touche à sa commande : `nette`, elle la nomme, ou un de ses articles, ou dit comment le
 * client la veut ; `peut-etre`, elle peut en parler. Aucune règle ne l'a prise : ce qu'un modèle y répond est relu de près.
 */
export function toucheSaCommande(dit: string, commandes: readonly ContenuCommande[]): 'nette' | 'peut-etre' | null {
  if (dit.length > 400) return null;
  const siennes = commandes.filter((one) => nommeClient(dit, one));
  if (!siennes.length || demandeUneReponse(dit)) return null;
  const mots = simple(dit.replace(/[?!.,;]/gu, ' '));
  if (/(?<= )(?:commandes?|ventes?|livraison)(?= )/.test(mots) || siennes.some((one) => nommeCommande(dit, { ...one, client: null }))) return 'nette';
  return BOUGE.test(mots) || (VEUT.test(mots) && !EN_AUTRE.test(mots) && (ASPECT.test(mots) || PART.test(mots))) ? 'peut-etre' : null;
}

/** La phrase, d'un bout à l'autre, sans les politesses : « c'est fait », « terminée », « j'ai tout arrangé », « elle passe en priorité ». */
const SEMBLE_FAIT = [
  /(?<!\p{L})(?:je (?:l['’]|les |lui |leur |te |t['’]|m['’]en |m['’]y |me |te l['’]|te les )*(?:ai|suis)|j['’](?:y |en )?ai) (?:(?:bien|donc|tout|déjà|aussi|maintenant|désormais|simplement|juste|mise?) )*(?!(?:compris|entendu|lu|vu|eu|été|hâte|dit|cru|pensé|oublié|aimé|adoré|appris|connu|trouvé|cherché|regardé|vérifié|reconnu|su|pu|voulu|ri|souri|mangé|ravi|désolée?|là|sûre?|content|besoin|envie|accès)(?!\p{L}))\p{L}+(?:é|ée|és|ées|i|ie|is|it|ite|u|ue|us|ert)(?!\p{L})|(?<!\p{L})je viens (?:de |d['’])\p{L}+/iu,
  /(?<!\p{L})(?:y aura|aura|auront|sera|seront|recevra|comptera|passe(?:nt|ra|ront)?|devien(?:t|nent)|désormais|dorénavant|en ordre|pris ça en compte|c['’]est (?:bien |déjà |maintenant )*(?:dans|au|sur|parti|bon|fait)|à jour|donc|alors|je (?:la |le |les |lui |leur |te |l['’]|t['’]|m['’](?:en )?)*(?:note|retire|réduis|change|corrige|modifie|mets|passe|enlève|ajoute|occupe|décale|annule|prends|prépare|garde|range|inscris|marque|fais|avance|supprime|valide|confirme|ajuste|remplace))(?!\p{L})/iu,
  /(?<!\p{L}|(?:tu (?:l['’])?|elle |il |on |vous |t['’])(?:as?|avez) (?:bien |déjà )?)(?!(?:adoré|aimé|pensé|oublié|trouvé|cherché|regardé|vérifié|idée|année|journée|soirée|quantité|qualité|côté|été|santé|vérité|beauté|clé|marché|café|prévue?s?|ravie?s?|désolée?|pressée?s?|liberté|difficulté|priorité|volonté|réalité|moitié|préférée?s?|fiancée?|bébé|réussie?s?|méritée?s?|soignée?s?|entrée|durée)(?!\p{L}))\p{L}{3,}ée?s?(?!\p{L})/iu,
];
const RIEN_FAIT = /(?<!\p{L})(?:rien|aucun\p{L}*|ne|n['’]\p{L}+)(?!\p{L})[^.!?]{0,30}(?<!\p{L})(?:rien|pas|changé|noté|écrit|plus|aucun\p{L}*)(?!\p{L})/iu;
export const CARNET_PAS_TOUCHE = 'Dans ton carnet, rien n’a changé.';

/**
 * Faut-il dire, après la réponse, que le carnet n'a pas bougé ? Trier les mensonges du modèle par ses mots en laisse toujours
 * passer (« commande clôturée »), et resserrer le tri remplace des réponses justes. Alors, dans le doute, on ne remplace pas :
 * on ajoute ce qui est vrai.
 */
export function aPreciser(reponse: string, ici: CommandesIci, lu = false): boolean {
  const { commandes, dit = '' } = ici;
  if (!commandes.length || demandeUneReponse(dit) || AILLEURS.test(simple(dit))) return false;
  const mots = simple(dit.slice(0, 400));
  // « Finalement en rouge », « elle les veut en noir », juste après la vente : elle, sans la nommer.
  const suite = ici.calme === true && !AUTRE_SUJET.test(mots) && !/(?<= )(?:je|j|mon|ma|mes|on|nous|tu)(?= )/.test(mots) && (ASPECT.test(mots) || PART.test(mots) || BOUGE.test(mots));
  if (!suite && !commandes.some((one) => nommeClient(dit, one))) return false;
  const touche = toucheSaCommande(dit, commandes) ?? (suite ? 'peut-etre' : null);
  const nombres = new Set(commandes.flatMap((one) => [...one.lignes.flatMap((ligne) => [ligne.quantite, (ligne.prix?.centimes ?? 0) / 100]), ...uniques([one]).map((centimes) => centimes / 100), ...(one.livraison ? [new Date(one.livraison.at).getDate()] : [])]));
  return sansConseil(reponse).split(/(?<=[.!?\n])\s*/u).filter((phrase) => !/\?\s*$/u.test(phrase) ).some((phrase) => {
    const morceaux = phrase.split(/[,;:]\s+/u).filter((morceau) => !RIEN_FAIT.test(morceau) && !OFFRE.test(morceau) && !/(?<!\p{L})(?:esp[éè]r\p{L}*|n['’]oublie|pense à|si|il faut|tu (?:peux|devrais|pourrais))(?!\p{L})/iu.test(morceau));
    const dite = morceaux.join(', ');
    if (!dite) return false;
    if (!ici.retenu && annonceUnChangement(dite)) return true;
    if (lu) return false;
    const autre = [...dite.matchAll(/\d+(?:[.,]\d+)?/gu)].some(([nombre]) => !nombres.has(Number(nombre.replace(',', '.'))));
    const parle = DU_CARNET.test(dite) || ASPECT.test(simple(dite)) || commandes.some((one) => nommeCommande(dite, { ...one, client: null }));
    // « Ce sera pour une autre fois », « c'est une bonne nouvelle alors » : il faut qu'il soit question de la commande.
    const fait = (texte: string): boolean => SEMBLE_FAIT.some((forme, place) => forme.test(texte) && (place !== 1 || touche === 'nette' || parle));
    const semble = autre || fait(dite);
    return touche === 'nette' ? semble : semble && (touche === 'peut-etre' || DU_CARNET.test(dite)) && (autre || parle || morceaux.some((morceau) => morceau.split(' ').length <= 8 && fait(morceau)));
  });
}

/** « Et si elle en prend 4, ça ferait combien ? » : un calcul, pas ce qui est au carnet. */
const HYPOTHESE = /(?<!\p{L})(?:si|s['’]il|imagine|suppos\p{L}*|serait|ferait|feraient|co[ûu]terai(?:t|ent)|vaudrait)(?!\p{L})/iu;
const DU_CARNET = /(?<!\p{L})(?:commandes?|ventes?|devis|carnet|au total|en tout|à livrer|livraison|la pièce|pièce|chacune?|quantité|prix|te doit)(?!\p{L})/iu;

export const CARNET_INCHANGE = 'Rien n’a changé dans tes commandes : je n’ai pas compris ce qu’il faut corriger. Redis-le avec le nom, « change la commande de Paul : 35 euros » par exemple.';
export const VENTE_PAS_NOTEE = 'Cette vente n’est pas notée : il me manquait une réponse. Redis-la-moi en entier, avec le prix en tout ou chacun.';

export interface CommandesIci {
  /** Celles de la discussion, annulées comprises. */
  commandes: readonly (ContenuCommande & { etat?: string })[];
  /** Toutes celles de la discussion, quand `commandes` n'a que celles qu'il nomme. */
  toutes?: CommandesIci['commandes'];
  /** Rien d'autre n'a été dit depuis, il y a peu. */
  calme?: boolean;
  /** Rien d'autre n'a été fait depuis (musique, rappel…). */
  present?: boolean;
  /** Une vente commencée, dont la question est restée sans réponse : elle n'est pas au carnet. */
  inachevee?: boolean;
  /** Un autre sujet est venu depuis : « elle me doit combien ? » parle peut-être d'une autre. */
  sujet?: boolean;
  /** La mémoire vient de garder sa phrase : « c'est noté » est vrai, « la commande est changée » ne l'est pas. */
  retenu?: boolean;
  /** Ce qu'il a dit. */
  dit?: string;
  now?: number;
  /** La réponse a été remplacée alors qu'il parlait de la commande : on en reparle. */
  refuse?(): void;
}

/** La phrase parle de la commande, ou en parle peut-être : tout est relu avant de sortir. */
function lien({ commandes, toutes = commandes, sujet, dit = '', calme = false, present = calme }: CommandesIci): { suite: boolean; calme: boolean } {
  if (detteDunAutre(dit, toutes) || (sujet && /(?<!\p{L})doi(?:t|vent)(?!\p{L})/iu.test(dit) && !toutes.some((one) => nommeClient(dit, one)))) return { suite: false, calme: false };
  const sorte = suiteDeCommande(dit);
  const deLui = commandes.some((one) => nommeClient(dit, one)) && /(?<= )(?:payee?|reglee?|livree?s?|annulee?|desistee?|pas|change|rappelee?)(?= )/.test(simple(dit)) && !AUTRE_SUJET.test(simple(dit)) && !AILLEURS.test(simple(dit));
  return { suite: deLui || toucheSaCommande(dit, commandes) === 'nette' || sorte === 'nette' || (sorte === 'courte' && present), calme: calme && !AUTRE_SUJET.test(simple(dit)) && !AILLEURS.test(simple(dit)) };
}

/** Cette réponse dit-elle quelque chose de faux sur les commandes de la discussion ? `agi` : un outil a vraiment agi. */
export function reponseFausse(dite: string, ici: CommandesIci, agi = false): boolean {
  const { commandes, dit = '' } = ici;
  const toutes = ici.toutes ?? commandes;
  // « Mon avion est cloué au sol » : « c'est annulé » parle du vol.
  const reponse = apporteUnSujet(dit, toutes) && !/(?<!\p{L})(?:commandes?|ventes?)(?!\p{L})/iu.test(dite) && !toutes.some((one) => nommeClient(dite, one)) ? dite.replace(/[^.!?,;\n]*annulée?s?(?!\p{L})[^.!?,;\n]*[.!?,;\n]*\s*/giu, '') : dite;
  const nommees = commandes.filter((one) => nommeCommande(reponse, one));
  const autrement = commandes.length > 0 && reditAutrement(reponse, nommees.length ? nommees : commandes);
  // Un message à écrire, un calcul : seul « c'est noté, 3 logos » en tête ment.
  if ((demandeUnTexte(dit) && !/racont|histoire|blague|poème/iu.test(dit)) || (HYPOTHESE.test(dit) && !(toucheSaCommande(dit, commandes) !== null && !/^\P{L}*(?:et |donc |alors |bon )*(?:si|s['’]il|imagine|suppos\p{L}*)(?!\p{L})/iu.test(dit)))) return (autrement || ici.inachevee === true) && /^\P{L}*(?:(?:oui|ok|bon|parfait|d['’]accord|très bien)\P{L}+)*(?:c['’]est (?:bien )?(?:not|corrig|chang|modifi|fait|enregistr)|je (?:le |la )?note|j['’]ai (?:bien )?(?:not|corrig|chang|modifi))/iu.test(reponse);
  const client = commandes.some((one) => nommeClient(reponse, one));
  const montant = montantsDe(reponse).length > 0;
  const duCarnet = DU_CARNET.test(reponse);
  const article = nommees.length > 0 && commandes.some((one) => nommeCommande(reponse, { ...one, client: null }));
  const parle = (client && (article || duCarnet || montant)) || (article && duCarnet && annonceUnChangement(reponse));
  const deLui = client || commandes.some((one) => nommeClient(dit, one));
  // Un outil a agi : ranger le paiement dans la mémoire n'en fait pas une chose du carnet.
  if (commandes.length > 0 && !demandeUnTexte(dit) && !AILLEURS.test(simple(dit)) && (deLui || lien(ici).suite) && (paiementInvente(reponse) || (!agi && dejaLa(reponse)))) return true;
  if (agi) return parle && commandes.length > 0 && (autrePrix(reponse, nommees) || autreNombre(reponse, nommees)) && annonces(reponse, ANNONCE_CHANGE);
  const { suite, calme } = lien(ici);
  if (autrement && (parle || (suite && (article || client || duCarnet || annonceUnChangement(reponse))) || (calme && (article || duCarnet)) || (article && montant && autreNombre(reponse, commandes) && autrePrix(reponse, commandes)))) return true;
  const autreChose = detteDunAutre(dit, toutes) || AUTRE_SUJET.test(simple(dit)) || AILLEURS.test(simple(dit));
  if (commandes.length > 0 && (client || parle || commandes.some((one) => nommeClient(dit, one)) || (!autreChose && toutes.every((one) => one.etat === 'annulee') && EN_COURS_NETTE.test(reponse)) || (!autreChose && (suite || calme))) && autreEtat(reponse, commandes, toutes)) return true;
  const annonce = sansAnnulationVraie(reponse, toutes);
  // « J'ai mangé avec Ondine », « la commande est mise à jour » : rien ne l'a changée non plus.
  if (!ici.calme && commandes.some((one) => nommeClient(dit, one)) && annonce.split(/(?<=[.!?\n])\s*/u).some((phrase) => /(?<!\p{L})(?:commande|livraison|quantité)(?!\p{L})/iu.test(phrase) && annonces(phrase, ANNONCE_CHANGE))) return true;
  if (!autreChose && commandes.length > 0 && annonces(annonce, CHANGE_NET)) return true;
  // « C'est noté » tout seul, juste après : il peut parler d'autre chose ; avec un prix, un jour ou l'article, non.
  const precise = montant || article || client || duCarnet || new RegExp(` (?:${JOURS.join('|')}) `).test(simple(reponse));
  if (!(suite || parle || (calme && precise) || (ici.inachevee && ici.present))) return !autreChose && article && autrement && annonces(reponse, ANNONCE_NOTE);
  // « Oui, c'est noté » répond juste à une question, ou à « merci », tant qu'aucun chiffre ne change.
  const juste = !ici.inachevee && (ici.retenu || demandeUneReponse(dit) || isThanks(dit));
  return annonces(annonce, ANNONCE_CHANGE) || (!juste && annonces(annonce, ANNONCE_NOTE));
}

/** Ce qui est écrit, à la place de ce qui a été inventé. */
export function direLeCarnet(reponse: string, { commandes, dit = '', inachevee, now = Date.now() }: CommandesIci): string {
  if (inachevee) return VENTE_PAS_NOTEE;
  const nommees = commandes.filter((one) => nommeCommande(reponse, one));
  const dont = (nommees.length ? nommees : commandes).slice(0, 3);
  const dites = dont.map((one) => `${direCommande(one, now)}${one.etat === 'annulee' ? ' (annulée)' : one.etat === 'livree' ? ' (livrée)' : ''}`).join(' ; ');
  if (dites && (demandeUneReponse(dit) || isThanks(dit))) return `Dans ton carnet, il y a : ${dites}.`;
  if (dont.length === 1 && dont[0]!.etat === 'annulee') return `Rien n’a changé dans tes commandes : ${dites}. Dis « remets la commande » pour la reprendre.`;
  return dont.length === 1 ? `Rien n’a changé dans tes commandes, il y a toujours : ${dites}. Redis-moi juste ce qui est bon, « non, 35 euros » par exemple.` : CARNET_INCHANGE;
}

const FIN_DE_PHRASE = /[.!?…\n]["»”)]*\s/gu;

/**
 * Relit la réponse d'un modèle avant qu'elle sorte. Un outil qui a vraiment agi dans ce tour
 * excuse les annonces qui ne changent pas les chiffres d'une commande. Les phrases qui
 * n'annoncent rien et ne parlent d'aucune commande sortent au fil de l'eau ; à la première qui le fait, le reste attend la fin.
 */
export async function* sansFausseCorrection(run: AsyncGenerator<AgentEvent>, recu: CommandesIci): AsyncGenerator<AgentEvent> {
  let ici = recu;
  /** Déjà sorti pour ce message ; en attente de lecture. */
  let sorti = '';
  let attente = '';
  const relie = lien(ici);
  const sur = relie.suite || relie.calme || ici.inachevee === true;
  let tenir = sur;
  let agi = false;
  let remplace = false;
  /** Il a lu : la réponse parle de ce qu'il a trouvé, seul un changement annoncé compte. */
  let lu = false;
  const douteuse = (phrase: string): boolean => annonceUnChangement(phrase) || DU_CARNET.test(phrase) || /annul/iu.test(phrase) || EN_COURS.test(phrase) || ici.commandes.some((one) => nommeCommande(phrase, one));
  const sortir = (texte: string): AgentEvent[] => {
    sorti += texte;
    return texte ? [{ type: 'assistant_delta', delta: texte }] : [];
  };
  const verite = (texte: string): string => {
    if (!remplace && (relie.suite || (ici.present && ici.commandes.some((one) => nommeCommande(texte, one))))) ici.refuse?.();
    remplace = true;
    return direLeCarnet(texte, ici);
  };
  /** Ce qui était retenu, ou la vérité à la place. */
  const rendre = (): AgentEvent[] => {
    const texte = attente;
    attente = '';
    if (!texte) return [];
    if (!reponseFausse(sorti + texte, ici, agi)) return sortir(texte);
    const vrai = verite(sorti + texte);
    return remplaceDeja(vrai) ? [] : sortir(vrai);
  };
  const remplaceDeja = (vrai: string): boolean => sorti.endsWith(vrai);
  try {
    for await (const event of run) {
      if (event.type === 'assistant_delta') {
        attente += event.delta;
        if (tenir) continue;
        let fin = 0;
        for (const { index, 0: signe } of attente.matchAll(FIN_DE_PHRASE)) {
          if ((tenir = douteuse(attente.slice(fin, index + signe.length)))) break;
          fin = index + signe.length;
        }
        const pret = attente.slice(0, fin);
        attente = attente.slice(fin);
        yield* sortir(pret);
        continue;
      }
      if (event.type === 'assistant_message' && (attente || !sorti || event.message.content !== sorti)) {
        const dit = event.message.content || sorti + attente;
        if (reponseFausse(dit, ici, agi)) {
          attente = '';
          // Un outil suit : le modèle reparle après.
          const vrai = event.message.toolCalls?.length ? '' : verite(dit);
          const content = `${sorti}${vrai && !remplaceDeja(vrai) ? vrai : ''}`;
          if (content !== sorti) yield* sortir(vrai);
          yield { ...event, message: { ...event.message, content } };
          sorti = '';
          tenir = !agi && sur;
          continue;
        }
      }
      yield* rendre();
      if (event.type === 'assistant_message') {
        if (!remplace && !agi && !event.message.toolCalls?.length && aPreciser(event.message.content || sorti, ici, lu)) {
          const content = `${(event.message.content || sorti).trimEnd()} ${CARNET_PAS_TOUCHE}`;
          yield { type: 'assistant_delta', delta: ` ${CARNET_PAS_TOUCHE}` };
          ici.refuse?.();
          yield { ...event, message: { ...event.message, content } };
          sorti = '';
          continue;
        }
        sorti = '';
        tenir = !agi && sur;
      }

      if (event.type === 'tool_result' && event.outcome.status === 'ok') {
        // Il a cherché ou agi : la réponse parle de ce qu'il a trouvé ou fait.
        if (isReadOnlyTool(event.outcome.name)) {
          lu = true;
          ici = { ...ici, calme: false };
        }
        else agi = true;
        tenir = !agi && relie.suite;
      }
      yield event;
    }
  } catch (error) {
    yield* rendre();
    throw error;
  }
  yield* rendre();
}

/** Appelle `seulementDit` à la fin d'un tour où aucun outil n'a agi : on n'a fait que parler, ou lire. */
export async function* siRienFait(run: AsyncGenerator<AgentEvent>, seulementDit: () => void): AsyncGenerator<AgentEvent> {
  let agi = false;
  for await (const event of run) {
    if (event.type === 'tool_result' && event.outcome.status === 'ok' && !isReadOnlyTool(event.outcome.name)) agi = true;
    yield event;
  }
  if (!agi) seulementDit();
}
