/**
 * Ce qui se dit à Jarvis sur ses initiatives (outils manquants, lot 6) : « je sors », « je suis rentré »,
 * « quoi de neuf ? », « arrête de m'annoncer les impressions ». Lu par règles, avant tout modèle. Pur.
 *
 * Maison ou dehors se lit sur la phrase entière : « je sors les poubelles », « je pars en vacances en
 * août » ou « je suis rentré tard hier » ne changent rien.
 */
import { NOM_DIT_TETE_LARGE } from '../modeles/fiches.js';
import { toPhrase, trimRequest } from '../pensebete/phrase.js';
import type { NewsSort } from './etat.js';

export type InitiativeOrder =
  | { kind: 'mode'; away: boolean }
  | { kind: 'quel-mode' }
  | { kind: 'neuf' }
  /** `sort` absente : « tais-toi avec ça », la dernière nouvelle dite. */
  | { kind: 'annonces'; on: boolean; sort: NewsSort | null; part?: 'report' | 'alerts' }
  /** « Arrête de m'annoncer les rappels » : ceux qu'il a posés sonnent toujours. */
  | { kind: 'rappels' };

const only = (body: string): RegExp => new RegExp(`^(?:${body})$`, 'u');

/** Ce qui peut suivre « je sors » sans en changer le sens : où, pour quoi faire, au revoir. */
const NOW = '(?:maintenant|la|de suite|tout de suite|enfin)';
const FOR = '(?:(?:pour )?(?:un moment|un instant|un peu|deux minutes|cinq minutes|dix minutes|une heure|deux heures|\\d+ (?:minutes?|heures?)|la (?:journee|matinee|soiree)|l apres midi))';
const PLACE =
  '(?:au (?:travail|boulot|bureau|garage|magasin|supermarche|sport|resto|restaurant|cinema|marche|local)|a (?:la (?:boulangerie|poste|pharmacie|salle|banque|gym|mairie)|l (?:atelier|ecole|hopital)|une? (?:rdv|rendez vous))|en ville|en (?:rendez vous|rdv)(?: (?:client|pro|medical))?|bosser|travailler|manger(?: (?:un (?:truc|bout|morceau)|quelque chose|dehors|en ville|au resto|au restaurant))?|courir|marcher|me balader|me promener|dehors|de (?:chez moi|la maison)|chez (?!(?:moi|nous)\\b)[a-z]+(?: [a-z]+)?|faire (?:les|des|mes|quelques|un|une|du) (?:courses?|achats?|magasins?|tour|sport|balade|pose|chantier|livraison))';
const BYE = '(?:a plus(?: tard)?|a tout a l heure|a toute?|a ce soir|a demain|a tantot|salut|bisous?|ciao|bye|bonne (?:journee|soiree|nuit)|au revoir)';
const SO = '(?:(?:bon|bah|ben|allez|aller|voila|ca y est|c est bon|ok|salut|coucou|hello|bonjour|bonsoir|hey|re) )*';
/** « Je vais… » : seulement là où l'on est forcément sorti (« je vais au lit », « je vais au garage » : non). */
const GOES =
  '(?:au (?:travail|boulot|magasin|supermarche|resto|restaurant|cinema|marche)|a (?:la (?:boulangerie|poste|pharmacie|banque|gym|mairie)|l (?:ecole|hopital)|un (?:rdv|rendez vous))|en ville|en (?:rendez vous|rdv)(?: (?:client|pro|medical))?|faire (?:les|des|mes|quelques) courses)';
const AFTER = `(?: (?:${NOW}|${FOR}|${PLACE}|${BYE}))*`;

const LEAVES = only(
  `${SO}(?:je (?:sors|sort|pars|part|file|decolle|bouge|me sauve|me casse|m en vais|m absente)|j y vais|je quitte la maison|je suis (?:dehors|parti|partie|sorti|sortie)|je vais ${GOES}|je (?:ne )?suis (?:plus|pas) (?:a la maison|chez moi))${AFTER}`,
);
/** « J'y vais », « je file » tout seuls peuvent vouloir dire autre chose : il faut un lieu ou un au revoir. */
const VAGUE = only(`${SO}(?:j y vais|je bouge|je file|je decolle)(?: ${NOW})*`);
/** « Je vais bosser » dit seul : il part. « Je vais bosser un peu », ou collé à un ordre : il s'y met, devant le PC. */
const GOES_TO_WORK = only(`${SO}je vais bosser(?: (?:${BYE}))*`);
const RETURNS = only(
  `${SO}(?:je suis (?:bien )?(?:rentre|rentree|de retour|revenu|revenue|rentrer|a la maison|chez moi)|me (?:re )?(?:voila|revoila)(?: (?:rentre|rentree|de retour|a la maison))?|c est moi je suis rentree?|je rentre a l instant)(?: (?:maintenant|la|enfin|a la maison|chez moi|du (?:travail|boulot|magasin|garage|sport)|des courses|a l instant|de (?:la )?(?:ville|pose|chantier)))*`,
);
const MODE = '(?:(?:passe|mets toi|met toi|repasse|bascule|active|mets|met)(?: toi)?(?: en| le)? )?(?:en )?(?:le )?mode';
const AWAY_MODE = only(`${MODE} (?:exterieur|dehors|absent|absence|sortie)(?: maintenant)?`);
const HOME_MODE = only(`${MODE} (?:maison|interieur|a la maison|chez moi|present)(?: maintenant)?`);
const WHICH_MODE = only(
  '(?:tu es|t es|on est|je suis|tu es passe) (?:en|dans) quel mode|(?:tu es|t es|je suis|on est) en mode (?:maison|exterieur|dehors)(?: ou (?:en mode )?(?:maison|exterieur|dehors))?|(?:c est )?quel mode(?: (?:est actif|maintenant|en ce moment))?|(?:tu crois que |pour toi )?je suis (?:a la maison|dehors) ou (?:a la maison|dehors)',
);

const WHEN = '(?: (?:jarvis|aujourd hui|ce matin|ce soir|cet apres midi|pour moi|chez toi|de ton cote|depuis (?:ce matin|hier|tout a l heure)|(?:pendant|en|durant) mon absence|pendant (?:que j etais pas la|que je n etais pas la)))*';
const NEW = only(
  `(?:alors |et |bon |bonjour |bonsoir |salut |coucou |hello )*(?:quoi (?:de |2 )?(?:neuf|nouveau)|(?:il y a |y a |t as |tu as )?(?:quoi de neuf|du nouveau|du neuf|des nouvelles)|qu est ce (?:qui|qu il) (?:m attend|y a de neuf)|(?:il y a )?quoi (?:qui )?m attend|(?:qu est ce que )?j ai (?:rate|loupe|manque) (?:quelque chose|un truc|quoi|des choses)|qu est ce que j ai (?:rate|loupe|manque)|(?:il |qu est ce qu il )?s est passe (?:quelque chose|quoi|un truc)(?= pendant)|fais (?:moi )?le point(?: de la journee)?)${WHEN}`,
);

const PRINTS = '(?:(?:de |d |des |les |l |mes |toutes les |la fin des |la fin de l |quand (?:une |l |les |mes |mon |ma |cette )?|mon |ma |cette )*(?:impressions?(?: 3d)?|imprimante(?: 3d)?|pieces?(?: imprimees?)?)(?: (?:est|sont|a|soit|soient))?(?: (?:finies?|terminees?|fini|termine|finit|finissent))?)';
const WORK = `(?:(?:de |d |des |les |le |tes |la fin des |la fin du |la fin de )*(?:longs? travaux|long travail|travail de ${NOM_DIT_TETE_LARGE}|${NOM_DIT_TETE_LARGE}|reponses? de ${NOM_DIT_TETE_LARGE})|quand (?:${NOM_DIT_TETE_LARGE}|tu|t) (?:a|as) (?:fini|termine)(?: (?:un|de) (?:long travail|travailler))?)`;
const TASKS = '(?:(?:de |d |des |les |mes |ma |la |ce )*(?:taches?(?: qui trainent)?|choses a faire|liste(?: de choses a faire)?|qui traine|trucs qui trainent))';
const STOCKS = '(?:(?:de |d |des |les |mes |la |le |du |quand )*(?:bourse|actions?|valeurs?(?: que je suis)?|cryptos?|points? (?:de la )?(?:bourse|semaine)|alertes? (?:de |d )?(?:bourse|actions?|cryptos?))(?: (?:bougent|bouge))?)';
const STOCK_REPORT = '(?:(?:de |d |des |les |le |du |quand )*(?:points?|rapports?) (?:de la |de |du )?(?:bourse|semaine|dimanche))';
const STOCK_ALERTS = '(?:(?:de |d |des |les |mes )*alertes?(?: (?:de |d |sur )?(?:la |les |mes )?(?:bourse|actions?|cryptos?|valeurs?))|quand (?:une |mes |les )?(?:action|actions|crypto|cryptos|valeur|valeurs) (?:bouge|bougent)(?: beaucoup)?)';
const REMINDERS = '(?:(?:des |les |mes |de )*(?:rappels?|reveils?|minuteurs?))';
const THAT = '(?:(?:avec |de )?(?:ca|cela|tout ca|ces (?:annonces?|nouvelles?|trucs?)|ce genre de (?:chose|choses|truc|trucs|nouvelle|nouvelles|annonce|annonces)))';
const AGAIN = '(?: (?:maintenant|stp|a chaque fois|tout le temps|a voix haute|tout seul))*';

const STOP_VERB =
  '(?:(?:arrete|arreter|arretes|cesse|cesser|evite|eviter) (?:un peu )?(?:de |d )?(?:(?:toujours |tout le temps )?(?:me |m )?(?:annoncer|annonce|prevenir(?: pour)?|parler (?:de |d )?|dire|signaler|deranger (?:avec |pour ))|avec )|(?:ne )?(?:me |m )(?:annonces?|previens|parles?|deranges?|signales?|dis) (?:plus|pas) (?:de |d |pour |avec )?|(?:plus|pas) (?:d |de )?(?:annonces?|notifications?|nouvelles?) (?:pour |sur |de |d |quand )?|(?:tais toi|la ferme|lache moi|fous moi la paix|oublie moi|fiche moi la paix) (?:avec |sur )|(?:coupe|desactive|stop|stoppe|arrete|enleve) (?:(?:toutes )?les |tes |ces )?annonces? (?:de |d |des |pour |sur |quand )?)';
const START_VERB =
  '(?:(?:recommence|recommencer|remets toi|continue) a (?:me |m )?(?:annoncer|prevenir (?:pour )?|dire|signaler|parler (?:de |d )?)|(?:annonce|previens|dis(?= moi quand )|signale|avertis) moi (?:de nouveau |a nouveau |encore |toujours |aussi )?(?:pour )?|(?:tu (?:me |m ))(?:annonces?|previens|dis(?= quand )|signales?) (?:de nouveau |encore )?|(?:reactive|active|remets) (?:les )?annonces? (?:de |d |des |pour |sur |quand )?|(?:me |m )(?:annoncer|prevenir|dire(?= quand )) (?:pour )?)';

/** De quoi parle-t-on ? */
function sortSaid(rest: string): NewsSort | 'rappels' | 'ca' | null {
  if (only(PRINTS + AGAIN).test(rest)) return 'impression';
  if (only(WORK + AGAIN).test(rest)) return 'travail';
  if (only(TASKS + AGAIN).test(rest)) return 'taches';
  if (only(`(?:${STOCKS}|${STOCK_REPORT}|${STOCK_ALERTS})${AGAIN}`).test(rest)) return 'bourse';
  if (only(REMINDERS + AGAIN).test(rest)) return 'rappels';
  return only(THAT + AGAIN).test(rest) ? 'ca' : null;
}

function announcements(said: string): InitiativeOrder | null {
  for (const [verb, on] of [[STOP_VERB, false], [START_VERB, true]] as const) {
    const lead = new RegExp(`^${verb} ?`, 'u').exec(said);
    if (!lead) continue;
    const rest = said.slice(lead[0].length).trim();
    const sort = sortSaid(rest);
    // « Annonce-moi ça », « dis-moi quand tu as fini » : une demande pour cette fois, pas un réglage.
    if (!sort || (on && (sort === 'ca' || sort === 'rappels' || rest.startsWith('quand t')))) continue;
    if (sort === 'rappels') return { kind: 'rappels' };
    const part = only(STOCK_REPORT + AGAIN).test(rest) ? ('report' as const) : only(STOCK_ALERTS + AGAIN).test(rest) ? ('alerts' as const) : null;
    return { kind: 'annonces', on, sort: sort === 'ca' ? null : sort, ...(part ? { part } : {}) };
  }
  return null;
}

/**
 * Une phrase courte et entière ; dans le doute, `null` : elle suit le chemin habituel. `beside` : dite à côté
 * d'un ordre (« lance Spotify, je vais bosser », « ajoute du pain et rentrée »), où ces mots disent autre chose.
 */
export function readInitiative(text: string, beside = false): InitiativeOrder | null {
  if (!text.trim() || text.trimStart().startsWith('/')) return null;
  const phrase = toPhrase(text);
  // « Jsuis rentré », « chuis dehors » : écrit comme on parle.
  const said = trimRequest(phrase).text.replace(/\b(?:jsuis|j suis|chuis|chui|jsui)\b/, 'je suis');
  if (!said || said.split(' ').length > 16) return null;
  if (AWAY_MODE.test(said)) return { kind: 'mode', away: true };
  if (HOME_MODE.test(said)) return { kind: 'mode', away: false };
  if (WHICH_MODE.test(said)) return { kind: 'quel-mode' };
  // Une question (« je sors ? ») n'annonce pas un départ.
  if (!/\?\s*$/.test(text)) {
    if (!beside && GOES_TO_WORK.test(said)) return { kind: 'mode', away: true };
    if (LEAVES.test(said) && (!VAGUE.test(said) || /^(?:(?:ok|jarvis) )*(?:bon|allez|aller) (?:jarvis )?j y vais$/.test(phrase.plain))) return { kind: 'mode', away: true };
    // « Rentré ! » : avec son accent, sinon « rentre » est un ordre.
    if (RETURNS.test(said) || (!beside && /^rentree?$/.test(said) && /rentrée?/iu.test(text.normalize('NFC')))) return { kind: 'mode', away: false };
  }
  if (NEW.test(said)) return { kind: 'neuf' };
  // « Dis-moi quand… » : le « dis-moi » du début est ici le verbe, pas une politesse.
  return announcements(said) ?? announcements(phrase.plain.replace(/^(?:(?:ok|hey|bon|alors|et) )*(?:jarvis )?/, ''));
}

const YES = only(
  '(?:oui|ouais|ouai|ok|okay|d accord|vas y|allez y|allez|go|yes|volontiers|bien sur|carrement|avec plaisir|lance|lance la|lance la suivante|fais le)(?: (?:oui|ok|vas y|allez|go|lance|lance la|lance la suivante|fais le|merci|stp|c est bon|le plateau est vide|bien sur|carrement))*',
);
const NO = only(
  '(?:non|nan|no|pas maintenant|pas la|laisse|laisse tomber|plus tard|c est bon|pas la peine|attends|surtout pas)(?: (?:non|merci|pas maintenant|pas la|laisse|laisse tomber|plus tard|c est bon|pas la peine|stp|ca ira|attends))*',
);

/** La réponse à la question d'une nouvelle. `null` : ce n'en est pas une. */
export function readYesNo(text: string): boolean | null {
  const said = trimRequest(toPhrase(text)).text;
  if (NO.test(said)) return false;
  return YES.test(said) ? true : null;
}

const GREETS = /^(?:(?:bon|ah|eh|he|hey|coucou|hello|yo) )*(?:bonjour|salut|coucou|hello|bonsoir|yo|re|me (?:re)?voila|wesh)\b/u;

/** « Bonjour », « salut Jarvis » : en discret, c'est là qu'il fait le point. */
export function greets(text: string): boolean {
  return GREETS.test(toPhrase(text).plain.replace(/\bjarvis\b ?/g, ''));
}
