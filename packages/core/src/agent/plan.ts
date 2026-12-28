/**
 * « Mets du jazz et monte le volume à 70 » : les demandes en plusieurs étapes (outils manquants, lot 5a,
 * 25 décembre 2026). Un petit modèle à qui on demande deux choses en fait souvent une, puis dit que tout
 * est fait. Jarvis découpe donc la demande et joue **une étape à la fois**, par le chemin habituel
 * (ordre direct, équipe, carte, garde), regarde le résultat, puis passe à la suivante.
 *
 * - Le découpage est fait par règles quand il est évident : chaque morceau commence par un ordre. Dans
 *   le doute seulement, le cerveau écrit le plan ; ses lignes doivent reprendre les mots de la demande.
 * - Une étape ratée ou refusée arrête le plan : Jarvis dit ce qui est fait et ce qui ne l'est pas.
 * - Une question pendant une étape met le plan en pause ; la réponse le reprend.
 *
 * Pur, sans modèle. « Du pain et du lait », « Simon et Garfunkel », « le dossier Devis et factures » :
 * une seule demande.
 */
import { readVx } from '../vx/phrases.js';
import type { ChatMessage, ChatPlan, PlanStep, PlanStepState } from '../types.js';
import { isReadOnlyTool } from './claimGuard.js';
import { programOrderDoneBy } from './directOrders.js';
import { tellMeWhenDone } from './orchestra.js';
import { foldRequest, HOW_TO } from './teamIntents.js';
import { backToImage } from '../images/again.js';

/** Au-delà, une demande n'est plus faite d'une traite : Jarvis propose les premières étapes. */
export const PLAN_MAX_STEPS = 4;
/** Une demande plus longue est un texte (un mail dicté, un collage), pas une suite d'ordres. */
const MAX_LENGTH = 400;

/* ------------------------------------------------------------------ */
/* Les verbes                                                          */
/* ------------------------------------------------------------------ */

/** L'ordre ne s'écrit pas comme « il … » : après « et », c'en est toujours un. */
const PLAIN_ORDERS = 'mets|met|joins|remets|fais|refais|lis|dis|ecris|eteins|eteint|reponds|traduis|previens|prends|reduis|inscris|va|vas|viens|retiens|reviens';
/** « Il ouvre », « ouvre » : pareil. Un ordre, sauf dans « un chat qui dort et ouvre un œil ». */
const TWIN_ORDERS =
  'ouvre|rouvre|ferme|referme|lance|relance|arrete|coupe|stoppe|monte|remonte|baisse|augmente|diminue|regle|allume|rallume|passe|joue|cherche|recherche|trouve|retrouve|affiche|montre|copie|recopie|colle|deplace|renomme|range|supprime|efface|vide|enleve|retire|cree|ajoute|rajoute|note|enregistre|sauvegarde|envoie|envoi|imprime|telecharge|compresse|zippe|decompresse|resume|explique|compare|calcule|donne|redonne|regarde|verifie|rappelle|annule|bloque|debloque|active|desactive|dessine|genere|annonce|programme|prepare|demarre|redemarre|coche|decoche|repete|continue|reprends|change|remplace|selectionne|choisis|installe|mute|demande|tamise|suspends';
const VERBS = `${PLAIN_ORDERS}|${TWIN_ORDERS}`;
/** Les mêmes, après « tu peux » : « tu peux mettre du jazz et monter le son ? ». */
const INFINITIVES =
  'mettre|remettre|faire|refaire|lire|dire|ecrire|eteindre|repondre|traduire|prevenir|prendre|ouvrir|rouvrir|fermer|lancer|relancer|arreter|couper|monter|remonter|baisser|augmenter|diminuer|regler|allumer|passer|jouer|chercher|rechercher|trouver|retrouver|afficher|montrer|copier|coller|deplacer|renommer|ranger|supprimer|effacer|vider|enlever|retirer|creer|ajouter|rajouter|noter|enregistrer|envoyer|imprimer|telecharger|compresser|zipper|resumer|donner|regarder|verifier|rappeler|annuler|bloquer|debloquer|activer|desactiver|dessiner|generer|annoncer|programmer|demarrer|redemarrer|cocher|tamiser|suspendre';
/** « Que tu mettes du jazz et que tu montes le son ». */
const SUBJUNCTIVES =
  'mettes|remettes|fasses|lises|dises|ecrives|eteignes|repondes|ouvres|fermes|lances|relances|arretes|coupes|montes|baisses|augmentes|diminues|regles|allumes|passes|joues|cherches|trouves|retrouves|affiches|montres|copies|deplaces|renommes|supprimes|crees|ajoutes|notes|enregistres|envoies|imprimes|resumes|donnes|verifies|annules|bloques|debloques|actives|desactives|tamises';

const START_ORDER = new RegExp(`^(?:${VERBS})(?![a-z])`, 'u');
/** Une question courte qui peut être une étape (« … et quelle heure est-il ? »). */
const START_QUESTION = /^(?:quelle heure|il est quelle heure|quel temps|quelle temperature|il fait (?:quel|combien)|c'est quoi (?:la meteo|le cours|le programme)|quel (?:jour|est le cours)|combien (?:fait|vaut|coute)|qu'est-ce qui (?:joue|passe)|ou en est|il reste combien|(?:est-ce que )?(?:les lumieres?|l'impression|l'imprimante) (?:sont|est))(?![a-z])/u;
/** « Copie-le », « copie le sur le bureau » : le verbe et ce qu'il reprend. */
const CLITIC = new RegExp(`^(?:${VERBS})(?:-(?:moi-)?(?:le|la|les|lui|leur|y|en|moi|ca)|[- ](?:le|la|les|ca)(?= (?:sur|dans|a|au|aux|en|moi|vers|avec|chez|par|de|du)(?![a-z])| ?$| ?[,.]))(?![a-z])`, 'u');
/** Des noms aussi : « et note », « et commande », « et montre » ne sont des ordres que suivis de leur objet. */
const ALSO_NOUN = /^(?:note|montre|joue|coupe|passe|copie|ferme|recherche|commande|regle|vide|colle|baisse|monte|active|cree|explique|compare|annonce|programme|change|demande|resume|envoi|range|va|vas|met|viens|fais|dis|choisis)(?![a-z])/u;
const OBJECT = /^[a-z]+(?:[- ](?:moi|nous|lui|leur|toi))? (?:le|la|les|l'|un|une|des|du|de|d'|deux|trois|mon|ma|mes|ton|ta|tes|son|sa|ses|ce|cet|cette|ces|ca|a|au|aux|sur|dans|en|vers|tout|toute|tous|toutes|plus|moins|que|quel|quelle|combien|si|\d)/u;

/** Ce qui suit est un contenu dicté : « note que… », « écris : … », « annonce que… ». */
const DICTATES = /(?:^| )(?:note|notes|ecris|ecrire|annonce|dis|retiens|retenir|rappelle|rappeler|previens|reponds|repondre|dessine|dessiner|genere|generer|demande|traduis|traduire|resume|cherche sur internet)(?![a-z])/u;
const DICTATED_THAT = /(?: que | qu'| disant | pour dire | pour lui dire |: ?|« ?|")/u;
const IMAGE = /(?:^| )(?:dessine|dessiner|genere|generer|imagine)(?![a-z])|(?:^| )(?:fais|cree|creer|faire)(?:[- ]moi)? (?:une |un )?(?:image|photo|dessin|logo|affiche|sticker|illustration)/u;
/** « Un chat qui dort et ouvre un œil » : le second verbe est celui du chat. */
const DESCRIBES = / (?:qui|que|qu'il|qu'elle|dont|ou|quand|lorsque|pendant que|si|comment|pourquoi)(?![a-z])/u;
/** Moment ou condition en tête : tout ce qui suit en dépend, rien ne se fait maintenant. */
const DEFERRED =
  /^(?:(?:et |puis |ensuite )?(?:demain|apres-demain|ce soir|cet aprem|cet apres-midi|cette nuit|tout a l'heure|plus tard|tous les|toutes les|chaque|quand|lorsque|des que|si |a chaque fois|a (?:\d|midi|minuit)|dans (?:\d|un|une|deux|trois|quatre|cinq|dix|quinze|vingt|trente)|le (?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d)|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?![a-z]))/u;
/** Chercher, puis « dis-moi » ou « résume » ce qu'on a trouvé : une seule réponse. */
const LOOKS_UP = /^(?:tu peux )?(?:cherche|chercher|recherche|rechercher|trouve|trouver|regarde|regarder|lis|lire|verifie|verifier|va|vas|consulte|ouvre)(?![a-z])/u;
const TELLS = /^(?:dis|donne|resume|explique|compare|traduis|montre|affiche)(?![a-z])/u;
const OWN_QUESTION = /^(?:dis|donne)(?:-moi| moi)? (?:quelle heure|l'heure|quel jour)(?![a-z])/u;
/** Résumer puis traduire, comparer puis choisir : une seule réponse, par le même modèle. */
const THINKS = /^(?:tu peux )?(?:compare|comparer|resume|resumer|explique|expliquer|raconte|raconter|traduis|traduire|calcule|calculer|ecris|ecrire|redige|rediger|reformule|reformuler|corrige|corriger)(?![a-z])/u;
/** « Dis-lui que… », « mets Paul en copie » : la suite d'un message, pas une étape. */
const IN_MESSAGE =
  /^(?:(?:dis|demande|explique|ecris|reponds|donne|montre|rappelle|souhaite|annonce)-?(?: )?(?:lui|leur)(?![a-z])|(?:mets|ajoute|rajoute|joins)(?![a-z]).*(?:en copie|en cc|en cci|en piece jointe|en objet|comme objet|a la fin|au debut)(?![a-z]))/u;
/** « Puis tu montes le son » : le même ordre, dit autrement. */
const YOU_DO = /^tu (?!me |m'|te |t'|peux|as |es |sais|veux|vas |crois|penses|connais)/u;
const FILES = /(?:^| )(?:fichiers?|dossiers?|documents?|devis|factures?|cv|pdf|photos?|bail|contrat|tableau|classeur|excel|word)(?![a-z])/u;

const HOUSE_THING = / (?:son|volume|musique|enceintes?|minuteur|alarme|reveil|pc|ordi|ordinateur|lumieres?|lampes?|leds?|impression|imprimante)(?![a-z])/u;

const LEAD_IN = /^(?:(?:bon|alors|ok|okay|hey|et|euh+|dis(?=,| jarvis| tu )|jarvis|s'il te plait|stp|d'abord|premierement|deja|tu peux d'abord)[ ,.!:]+)+/u;
const ASKS_TO = /^(?:est-ce que )?(?:tu (?:peux|pourrais|veux bien|voudrais)|peux-tu|pourrais-tu|il faut|il faudrait|faudrait|je veux|je voudrais|j'aimerais) (?:s'il te plait )?(?:me |m')?/u;
const ASKS_THAT = /^(?:je veux|je voudrais|j'aimerais|il faut|il faudrait|faudrait|j'ai besoin) que tu (?:me |m')?/u;

const START_INFINITIVE = new RegExp(`^(?:me |m'|le |la |les |l')?(?:${INFINITIVES})(?![a-z])`, 'u');
const START_SUBJUNCTIVE = new RegExp(`^(?:me |m'|le |la |les |l')?(?:${SUBJUNCTIVES})(?![a-z])`, 'u');

/** Vouloir une chose tout de suite est une demande ; « je veux refaire la terrasse » est un projet. */
const WANTS_NOW = /^(?:je veux bien|je veux|je voudrais|j'aimerais) (?:un|une|du|de la|des|le|la|les|que|savoir|voir|ecouter|entendre|connaitre)(?![a-z])/u;

/** La phrase commence par un ordre donné à Jarvis : « mets… », « tu peux mettre… », « je veux que tu… ». */
export function startsWithOrder(text: string): boolean {
  const plain = foldRequest(text).replace(LEAD_IN, '');
  if (START_ORDER.test(plain) || ASKS_THAT.test(plain) || WANTS_NOW.test(plain)) return true;
  return /^(?:est-ce que )?(?:tu (?:peux|pourrais|veux bien|voudrais)|peux-tu|pourrais-tu)(?![a-z])/u.test(plain);
}

/* ------------------------------------------------------------------ */
/* Le découpage                                                        */
/* ------------------------------------------------------------------ */

/** Ce qui peut séparer deux ordres. Groupe 1 : le mot de liaison, s'il y en a un. */
const LINK =
  /\s*[,;.]?\s+(?:(et (?:puis|ensuite|enfin|apr[eè]s(?: [cç]a)?|aussi|en m[eê]me temps|que)|puis(?: ensuite| apr[eè]s)?|ensuite|enfin|apr[eè]s(?: [cç]a)?|et)\s*,?\s+)?/giu;

interface Cut {
  at: number;
  /** Où commence le morceau suivant. */
  next: number;
  sure: boolean;
}

/**
 * « Éteins la lumière et la musique » : un seul verbe pour deux appareils de deux équipes (lot 4). Seulement
 * les lumières avec autre chose : « ouvre Word et Excel » reste une seule demande.
 */
const LIGHTS_NAMED = "(?:toutes? )?(?:la|les|l') ?(?:lumieres?|leds?|lampes?|eclairages?)(?: du bureau)?";
const OTHER_NAMED = "(?:la|le|les|l') ?(?:musique|son|spotify|pc|ordi|ordinateur|imprimante(?: 3 ?d)?|teles?|television|chauffage|clim|aspirateur|volets?|ventilateur)";
const ONE_VERB = new RegExp(`^((?:(?:tu peux |jarvis,? )?(?:eteins|eteint|eteindre|allume|allumer|rallume|coupe|couper))) (${LIGHTS_NAMED}|${OTHER_NAMED}) et (${LIGHTS_NAMED}|${OTHER_NAMED})[ .!?]*$`, 'u');

function oneVerbTwoThings(said: string): string[] | null {
  const plain = foldRequest(said);
  const found = plain.length === said.length ? ONE_VERB.exec(plain) : null;
  if (!found) return null;
  const [, verb = '', first = '', second = ''] = found;
  if (new RegExp(`^${LIGHTS_NAMED}$`, 'u').test(first) === new RegExp(`^${LIGHTS_NAMED}$`, 'u').test(second)) return null;
  const order = said.slice(0, verb.length);
  const at = plain.lastIndexOf(second);
  return [said.slice(0, verb.length + 1 + first.length), `${order.replace(/^jarvis,? /iu, '')} ${said.slice(at, at + second.length)}`];
}

/** Les passages entre guillemets, et tout ce qui suit « : » : un contenu, jamais découpé. */
function dictated(text: string): (at: number) => boolean {
  const spans: [number, number][] = [];
  for (const found of text.matchAll(/«[^»]*»|"[^"]*"|“[^”]*”/gu)) spans.push([found.index, found.index + found[0].length]);
  const colon = /(?<!\d)\s?:(?!\d|\\|\/)/u.exec(text);
  if (colon) spans.push([colon.index, text.length]);
  return (at) => spans.some(([from, to]) => at >= from && at < to);
}

export interface SplitOptions {
  /** Ce morceau, seul, est-il une demande que les règles reconnaissent ? Lève le doute. */
  known?: (piece: string) => boolean;
  /**
   * Un morceau qui n'a pas l'air d'un ordre et qui en est un (« je sors ») : dit avant ou après une vraie
   * demande, il devient sa propre étape. Absent : rien ne change.
   */
  aside?: (piece: string) => boolean;
}

/** « Éteins la lumière et ferme Word, je sors » : la demande, découpée comme d'habitude, et l'autre à part. */
function asideSteps(said: string, options: SplitOptions, inside: (at: number) => boolean): string[] | null {
  if (!options.aside) return null;
  for (const link of said.matchAll(LINK)) {
    if (link.index === 0 || inside(link.index) || (!link[1] && !/[,;.]/u.test(link[0]) && !/[!?]\s*$/u.test(said.slice(0, link.index)))) continue;
    const before = clean(said.slice(0, link.index));
    const after = clean(said.slice(link.index + link[0].length));
    const last = options.aside(after);
    if (!last && !options.aside(before)) continue;
    const order = last ? before : after;
    const plain = foldRequest(order);
    // « Dis à Camille que je mange, je sors » : peut-être la suite du message.
    if (!startsWithOrder(order) || (last && (DICTATES.test(plain) || / (?:message|mail|sms|texto)s? /u.test(plain)) && DICTATED_THAT.test(plain))) return null;
    const split = splitRequest(order, { known: options.known });
    const steps = split && 'steps' in split ? split.steps : [order];
    return last ? [...steps, after] : [before, ...steps];
  }
  return null;
}

/**
 * Les étapes d'une demande. `steps` : au moins deux, dans l'ordre, avec les mots de l'utilisateur.
 * `doubt` : il y a peut-être plusieurs demandes, au cerveau de le dire. `null` : une seule demande.
 */
export function splitRequest(text: string, options: SplitOptions = {}): { steps: string[] } | { doubt: true } | null {
  const said = text.trim();
  if (!said || said.length > MAX_LENGTH || said.startsWith('/')) return null;
  // « Reviens à mon dessin, fais-la la nuit » : une seule demande, l'image d'avant (tâche 04a).
  if (backToImage(said)) return null;
  const shared = oneVerbTwoThings(said);
  if (shared) return { steps: shared };
  const whole = foldRequest(said).replace(LEAD_IN, '');
  if ((HOW_TO.test(whole) && !START_QUESTION.test(whole)) || DEFERRED.test(whole) || /^(?:comment|pourquoi|est-ce qu'|si)(?![a-z])/u.test(whole)) return null;
  const that = ASKS_THAT.exec(whole);
  const to = that ? null : ASKS_TO.exec(whole);
  const inside = dictated(said);
  const apart = asideSteps(said, options, inside);
  if (apart) return { steps: apart };
  const cuts: Cut[] = [];
  let from = 0;
  let maybe = false;
  for (const link of said.matchAll(LINK)) {
    const at = link.index;
    const next = at + link[0].length;
    if (at === 0 || next >= said.length || next <= from || inside(at)) continue;
    const word = link[1]?.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '') ?? '';
    const sentence = /[.;!?]/u.test(link[0]) || /[!?]\s*$/u.test(said.slice(0, at));
    if (!word && !/[,;.]/u.test(link[0]) && !sentence) continue;
    const rest = said.slice(next);
    // « Et Ferme la fenêtre » : une majuscule au milieu de la phrase est un nom.
    if (/^\p{Lu}/u.test(rest) && !sentence) continue;
    const plain = foldRequest(rest);
    const strong = sentence || /puis|ensuite|enfin|apres|en meme temps/u.test(word);
    const first = foldRequest(said.slice(from, at)).replace(LEAD_IN, '');
    const verdict = judge(plain, first, { strong, to: to !== null, that: that !== null, known: options.known, rest, word });
    if (verdict === 'non') continue;
    if (verdict === 'doute') {
      maybe = true;
      continue;
    }
    cuts.push({ at, next, sure: true });
    from = next;
  }
  if (!cuts.length) return maybe ? { doubt: true } : null;
  const pieces: string[] = [];
  let start = 0;
  for (const cut of [...cuts, { at: said.length, next: said.length, sure: true }]) {
    pieces.push(clean(said.slice(start, cut.at)));
    start = cut.next;
  }
  // « Il fait froid, monte le son et ferme Chrome » : ce qui précède le premier ordre reste avec lui.
  while (pieces.length > 1 && !startsAnOrder(pieces[0]!, to !== null, that !== null)) {
    const [lead, next, ...others] = pieces as [string, string, ...string[]];
    pieces.splice(0, pieces.length, `${lead}, ${next}`, ...others);
    if (!others.length) return null;
    // Une seule fois : deux morceaux d'affilée sans ordre ne sont pas un plan.
    if (!startsAnOrder(next, to !== null, that !== null)) return null;
    break;
  }
  const lead = to ? /^(?:peux|pourrais)/u.test(to[0]) ? 'tu peux ' : `${to[0].replace(/(?:me |m')$/u, '').trim()} ` : that ? `${that[0].replace(/(?:me |m')$/u, '').trim()} ` : '';
  const steps = pieces
    .map((piece) => piece.replace(/^\s*jarvis\s*[,!.]?\s+/iu, ''))
    .map((piece, index) => (index > 0 ? asOrder(piece) : piece))
    .map((piece, index) => (index > 0 && lead && !START_ORDER.test(foldRequest(piece)) && !START_QUESTION.test(foldRequest(piece)) ? `${lead}${piece}` : piece))
    // « Et préviens-moi quand tu as fini » : la fin du plan le dit déjà.
    .filter((piece, index) => index === 0 || !tellMeWhenDone(piece));
  return steps.length > 1 ? { steps } : null;
}

/** « Tu montes le son » → « monte le son » ; « tu mets du jazz » → « mets du jazz ». */
function asOrder(piece: string): string {
  if (!YOU_DO.test(foldRequest(piece))) return piece;
  const said = piece.replace(/^tu\s+/iu, '');
  return said.replace(/^(\p{L}+e)s(?=[\s-])/u, '$1');
}

const clean = (piece: string): string => piece.replace(/^[\s,;.:]+/u, '').replace(/[\s,;.]+$/u, '').trim();

function startsAnOrder(piece: string, to: boolean, that: boolean): boolean {
  const plain = foldRequest(piece).replace(LEAD_IN, '');
  if (START_ORDER.test(plain) || START_QUESTION.test(plain)) return true;
  if (to) return START_INFINITIVE.test(plain.replace(ASKS_TO, ''));
  return that && START_SUBJUNCTIVE.test(plain.replace(ASKS_THAT, ''));
}

function judge(
  plain: string,
  first: string,
  how: { strong: boolean; to: boolean; that: boolean; known: SplitOptions['known']; rest: string; word: string },
): 'oui' | 'doute' | 'non' {
  if (how.word === 'et que') return how.that && START_SUBJUNCTIVE.test(plain.replace(/^tu (?:me |m')?/u, '')) ? 'oui' : 'non';
  if (IN_MESSAGE.test(plain)) return 'non';
  const order = START_ORDER.test(plain);
  if (!order) {
    if (how.strong && YOU_DO.test(plain) && (START_SUBJUNCTIVE.test(plain.slice(3)) || START_ORDER.test(plain.slice(3)))) return DESCRIBES.test(first) ? 'doute' : 'oui';
    if (how.to && START_INFINITIVE.test(plain) && !DESCRIBES.test(first)) return 'oui';
    if (START_QUESTION.test(plain) && startsAnOrder(first, false, false) && !DICTATES.test(first)) return 'oui';
    // « … puis dans dix minutes éteins le PC » : un ordre plus loin dans le morceau.
    return how.strong && new RegExp(` (?:${VERBS}) `, 'u').test(plain) ? 'doute' : 'non';
  }
  const clitic = CLITIC.test(plain);
  if (ALSO_NOUN.test(plain) && !clitic && !OBJECT.test(plain) && !/^\S+\s*(?:\p{Lu}|[«"“:])/u.test(how.rest) && !how.known?.(clean(how.rest))) return 'non';
  // Un contenu dicté se poursuit : « note que la porte grince et ferme mal ».
  // « Dis à la cuisine que c'est prêt et baisse le son » : au cerveau de dire où finit le message.
  if (DICTATES.test(first) && DICTATED_THAT.test(first)) return how.strong || HOUSE_THING.test(plain) || how.known?.(clean(how.rest)) ? 'doute' : 'non';
  if (IMAGE.test(first) && !clitic) return how.strong ? 'oui' : 'doute';
  if (THINKS.test(first) && TELLS.test(plain) && !how.strong) return 'non';
  if (LOOKS_UP.test(first) && TELLS.test(plain) && !how.strong) {
    // « Cherche mon fichier budget et lis-le » : deux gestes. « Cherche la météo et dis-moi… » : un seul.
    // « Ouvre la calculatrice et dis-moi quelle heure il est » : la question n'a rien à voir avec ce qui s'ouvre.
    if (OWN_QUESTION.test(plain)) return 'oui';
    return clitic && /^(?:resume|explique|traduis|montre|affiche)/u.test(plain) && FILES.test(first) ? 'oui' : 'non';
  }
  if (clitic || how.strong) return 'oui';
  if (DESCRIBES.test(first) && new RegExp(`^(?:${TWIN_ORDERS})(?![a-z])`, 'u').test(plain)) return how.known?.(clean(how.rest)) ? 'oui' : 'doute';
  if (DICTATES.test(first)) return how.known?.(clean(how.rest)) ? 'oui' : 'doute';
  return 'oui';
}

/* ------------------------------------------------------------------ */
/* Le plan écrit par le cerveau, dans le doute                         */
/* ------------------------------------------------------------------ */

export const PLAN_SYSTEM_PROMPT = [
  'Tu découpes la demande d’un utilisateur en étapes.',
  'Réponds avec une étape par ligne, dans l’ordre, 4 lignes au plus, sans numéro et sans rien d’autre.',
  'Garde les mots de la demande : n’ajoute rien, n’oublie rien.',
  'Si c’est une seule chose à faire (un texte à noter, un message à écrire, une image à dessiner), réponds seulement : UNE',
  'Exemple. Demande : « note que le toit fuit puis dans une heure éteins le PC »',
  'note que le toit fuit',
  'dans une heure éteins le PC',
].join('\n');

const SMALL = new Set('le la les l un une des du de d a au aux et puis ensuite enfin apres ca en y ce cet cette mon ma mes ton ta tes son sa ses me moi te toi se lui leur sur dans pour par avec que qui tu je j il elle on est fait faire aussi stp plait jarvis'.split(' '));
const contentWords = (text: string): string[] =>
  foldRequest(text)
    .replace(/[^a-z0-9]+/gu, ' ')
    .split(' ')
    .filter((word) => word && !SMALL.has(word));

/** Le plan du cerveau. `null` : une seule demande, ou une réponse qui n'est pas la demande découpée. */
export function parsePlan(reply: string, request: string): string[] | null {
  const lines = reply
    .replace(/<think>[\s\S]*?<\/think>/gu, '')
    .split(/\r?\n/u)
    .map((line) => line.replace(/^\s*(?:[-*•–]|(?:étape\s*)?\d+\s*[.):-])\s*/iu, '').replace(/^«\s*|\s*»$|^"|"$/gu, '').trim())
    .filter(Boolean);
  if (lines.length < 2 || lines.length > 8 || lines.some((line) => /^une?$/iu.test(line))) return null;
  const wanted = contentWords(request);
  const known = new Set(wanted);
  const written = lines.map(contentWords);
  // Une ligne qui apporte ses propres mots n'est pas un morceau de la demande.
  if (written.some((words) => !words.length || words.filter((word) => !known.has(word)).length > (words.length > 4 ? 1 : 0))) return null;
  if (written.some((words) => words.some((word) => /\d/u.test(word) && !known.has(word)))) return null;
  // Rien d'oublié : une étape perdue serait « fait » à tort.
  const kept = new Set(written.flat());
  if (wanted.filter((word) => !kept.has(word)).length > Math.floor(wanted.length / 5)) return null;
  return lines.map(clean);
}

/* ------------------------------------------------------------------ */
/* Une étape                                                           */
/* ------------------------------------------------------------------ */

/** Le résultat du tour d'une étape. */
export interface StepTurn {
  tools: { name: string; status: 'ok' | 'error' | 'denied'; content: string }[];
  reply: string;
  /** Fait autrement que par un outil (l'atelier 3D, une mission proposée) : la réponse fait foi. */
  answered?: boolean;
  /** Jarvis attend une réponse. */
  question: boolean;
  error?: string | null;
  cancelled?: boolean;
}

const NOTHING_FOUND = /^(?:Résultat : )?(?:0 résultat|aucun|rien trouvé|je n['’]ai rien trouvé|je n['’]ai pas trouvé)/iu;
const GAVE_UP = /^échec|je n['’]ai (?:rien fait|pas (?:pu|réussi|trouvé|fait|de quoi|compris))|je ne (?:peux|sais) pas|aucun outil|n['’]a pas marché/iu;
/** Répondre suffit : « dis-moi », « cherche », « écris un poème ». Le reste est un geste, qui demande un outil réussi. */
const ASKS_ONLY =
  /^(?:dis|donne|redonne|lis|cherche|recherche|trouve|retrouve|regarde|verifie|montre|affiche|resume|explique|compare|calcule|traduis|ecris|raconte|reponds|fais|refais|imprime|dessine|genere|va|vas|viens|quel|quelle|combien|il |c'est|qu'est|ou|est-ce|les lumieres? sont|l'impr[a-z]+ est)(?![a-z])/u;

/** Chercher de tête n'est pas chercher : il faut un outil. */
const MUST_LOOK = /^(?:cherche|recherche|trouve|retrouve|verifie)(?![a-z])/u;

const asksOnly = (step: string): boolean => ASKS_ONLY.test(foldRequest(step).replace(LEAD_IN, '').replace(ASKS_TO, '')) || asksVx(step);

/** « Mon montage est fini ? », « demande à VX s'il y a une musique » : la réponse doit se dire. */
function asksVx(step: string): boolean {
  const order = readVx(step);
  return order !== null && (order.kind !== 'demande' || order.question === true);
}

/** Rien à faire sur le PC : chaque étape demande une réponse (la tête sait toutes les tenir). */
export function answersOnly(steps: readonly string[]): boolean {
  return steps.every(asksOnly);
}

/** Où en est une étape après son tour. `last` : rien ne dépend d'elle. */
export function stepVerdict(step: string, turn: StepTurn, last: boolean): PlanStepState {
  if (turn.question) return 'question';
  if (turn.cancelled) return 'saute';
  const tool = turn.tools.at(-1);
  if (tool?.status === 'denied') return 'refuse';
  const asks = asksOnly(step);
  const acted = turn.tools.filter((call) => !isReadOnlyTool(call.name));
  // Un outil réussi ne vaut que pour ce qu'il fait : un fichier écrit n'ouvre pas le bloc-notes.
  if (acted.length) return acted.at(-1)!.status === 'ok' && programOrderDoneBy(step, acted.at(-1)!.name) ? 'fait' : 'rate';
  // Le modèle n'a pas répondu : son message d'erreur n'est pas une réponse, même à « regarde si… ».
  if (turn.error) return 'rate';
  if (tool) {
    if (tool.status !== 'ok') return 'rate';
    // Chercher sans rien trouver : l'étape suivante n'aurait rien à copier.
    if (!last && NOTHING_FOUND.test(tool.content.trim())) return 'rate';
    if (GAVE_UP.test(turn.reply)) return 'rate';
    return asks || turn.answered ? 'fait' : 'rate';
  }
  if (GAVE_UP.test(turn.reply) || !turn.reply.trim()) return 'rate';
  if (!last && !turn.answered && MUST_LOOK.test(foldRequest(step).replace(LEAD_IN, '').replace(ASKS_TO, ''))) return 'rate';
  // « D'accord, je ferme Chrome » sans avoir rien appelé : pas fait.
  return asks || turn.answered ? 'fait' : 'rate';
}

/**
 * « Copie-le sur le bureau » : reprend ce que l'étape d'avant a trouvé ou fait. Dictée, la phrase perd son
 * trait d'union (« copie le sur le bureau ») : il faut alors que rien ne suive, ou un petit mot. « Ouvre le
 * bloc-notes » nomme autre chose : ce « le » n'est pas le fichier d'avant.
 */
const TAKES_IT = new RegExp(
  `^(?:tu peux )?((?:${VERBS}))(?:-(?:moi-)?(?:le|la|les)(?:[- ]moi)?(?![a-z'])| (?:moi[- ])?(?:le|la|les)(?: moi)?(?=$|[,.!?]| (?:sur|dans|a|au|aux|en|vers|par|pour|avec|chez|sous|aussi|ensuite|apres|maintenant|tout|vite|stp|s'il)(?![a-z])))`,
  'u',
);

/** Les fichiers cités par un résultat d'outil. */
export function pathsIn(content: string): string[] {
  const found = [...content.matchAll(/(?:[A-Za-z]:\\|\\\\)[^\n"<>|?*«»→]+/gu)].map((match) => match[0].replace(/\s+(?:\(|—|-\s|·).*$/u, '').replace(/[\s.,;:}\]]+$/u, '').replace(/\\\\/gu, '\\'));
  return [...new Set(found)];
}

/** Le fichier dont parle « -le » : celui que la dernière étape a créé, copié ou trouvé seul. */
function fileAtHand(before: readonly (StepTurn | null)[]): string | null {
  for (const turn of [...before].reverse()) {
    const tool = turn?.tools.filter((call) => call.status === 'ok').at(-1);
    const paths = pathsIn(tool?.content ?? '');
    if (!tool || !paths.length) continue;
    // « Copié : A → B » : c'est B. Une recherche à plusieurs résultats ne dit pas lequel.
    if (!isReadOnlyTool(tool.name)) return paths.at(-1)!;
    return paths.length === 1 ? paths[0]! : null;
  }
  return null;
}

/**
 * L'étape prête à partir : « copie-le sur le bureau » devient « copie « C:\…\devis.pdf » sur le bureau »
 * quand une étape d'avant a trouvé **un seul** fichier, ou en a fait un. Sinon la phrase reste telle quelle.
 */
export function resolveStep(step: string, before: readonly (StepTurn | null)[]): string {
  const pronoun = TAKES_IT.exec(foldRequest(step));
  const file = pronoun ? fileAtHand(before) : null;
  if (!pronoun || !file) return step;
  const at = step.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').indexOf(pronoun[0]!);
  if (at !== 0 || pronoun[0]!.startsWith('tu peux') || step.normalize('NFC').length !== step.length) return step;
  const verb = step.slice(0, pronoun[1]!.length);
  const rest = step.slice(pronoun[0]!.length).trim();
  return `${verb} « ${file} »${rest ? ` ${rest}` : ''}`;
}

/** Une étape qui reprend un fichier de l'étape d'avant reste dans l'équipe Fichiers. */
export function stepKeepsFiles(step: string, before: readonly (StepTurn | null)[]): boolean {
  if (!TAKES_IT.test(foldRequest(step))) return false;
  return before.some((turn) => turn?.tools.some((tool) => tool.status === 'ok' && pathsIn(tool.content).length > 0));
}

/** Ce que l'équipe d'une étape doit savoir du plan. */
export function stepNote(steps: readonly PlanStep[], index: number, before: readonly (StepTurn | null)[]): string {
  const previous = before.filter((turn) => turn?.tools.some((tool) => tool.status === 'ok')).at(-1);
  const result = previous?.tools.filter((tool) => tool.status === 'ok').at(-1)?.content.trim().slice(0, 500);
  return [
    `ÉTAPE ${index + 1} SUR ${steps.length} d’une même demande.`,
    `Fais seulement ceci : « ${steps[index]!.text} ». Les autres étapes ne sont pas pour toi : n’en parle pas.`,
    ...(index > 0 && result ? [`Résultat de l’étape d’avant : ${result}`] : []),
    'Réponds en une phrase.',
  ].join(' ');
}

/* ------------------------------------------------------------------ */
/* Ce que Jarvis dit                                                   */
/* ------------------------------------------------------------------ */

const COUNT = ['zéro', 'une', 'deux', 'trois', 'quatre'];
const NUMBER_WORDS = (count: number): string => COUNT[count] ?? String(count);

/** La phrase du début, dite et écrite. */
export function planOpening(steps: number): string {
  return `D’accord, je fais ça en ${NUMBER_WORDS(Math.min(steps, PLAN_MAX_STEPS))} étapes.`;
}

const quoted = (steps: readonly PlanStep[]): string => steps.map((step) => `« ${step.text} »`).join(', ');

/** Pourquoi une étape n'est pas faite, sans répéter le mot « échec ». */
const why = (reply: string): string => reply.replace(/^Échec\s*:\s*/iu, '').trim();

/** « La première étape est faite. », « Les deux premières étapes sont faites. » */
function doneSoFar(count: number): string[] {
  if (count === 0) return [];
  return [count === 1 ? 'La première étape est faite.' : `Les ${NUMBER_WORDS(count)} premières étapes sont faites.`];
}

/**
 * La fin : ce qui est fait (les phrases de chaque étape), et ce qui ne l'est pas. Jamais « c'est fait »
 * tout court quand une étape manque. `from` : première étape de ce tour (un plan repris ne redit pas le
 * début). `spoken` : à l'oral, « C'est fait. » remplace les phrases des gestes ; une réponse demandée
 * (« et dis-moi la météo ») se dit toujours.
 */
export function planClosing(
  plan: ChatPlan,
  replies: readonly string[],
  how: { from?: number; refusal?: string; spoken?: boolean } = {},
): string {
  const said = plan.steps.map((step, index) => ({ step, index, reply: (replies[index] ?? '').trim() }));
  const now = said.filter(({ step, index }) => step.state === 'fait' && index >= (how.from ?? 0));
  const all = plan.steps.every((step) => step.state === 'fait');
  const answers = now.filter(({ step }) => asksOnly(step.text)).map(({ reply }) => reply);
  const done = how.spoken
    ? [...(all ? (answers.length < now.length || !now.length ? ['C’est fait.'] : []) : doneSoFar(plan.steps.filter((step) => step.state === 'fait').length)), ...answers].filter(Boolean)
    : now.map(({ step, reply }) => reply || `« ${step.text} » : fait.`);
  if (all) return done.join('\n') || 'C’est fait.';
  const stopped = said.find(({ step }) => step.state === 'rate' || step.state === 'refuse' || step.state === 'question' || step.state === 'saute');
  const left = plan.steps.filter((step) => step.state === 'attente');
  if (stopped?.step.state === 'question') return [...done, stopped.reply].join('\n');
  if (!stopped) return [...done, planContinues(left)].join('\n');
  const { step, index, reply } = stopped;
  const because = step.state === 'refuse' ? (how.refusal ?? 'tu as refusé.') : step.state === 'saute' ? 'arrêtée.' : why(reply) || 'ça n’a pas marché.';
  return [
    ...done,
    `Je me suis arrêté à l’étape ${index + 1} sur ${plan.steps.length}, « ${step.text} » : ${because}`,
    ...(left.length ? [`Pas fait : ${quoted(left)}.`] : []),
  ].join('\n');
}

/** « Non » à la question d'une étape, ou à « Je continue ? » : ce qui reste n'est pas fait, et c'est dit. */
export function planDropped(plan: ChatPlan): string {
  const left = plan.steps.filter((step) => step.state !== 'fait');
  return left.length ? `D’accord, je m’arrête là. Pas fait : ${quoted(left)}.` : 'D’accord.';
}

/** Plus de quatre étapes : Jarvis propose les premières, puis la suite. */
export function planTooLong(steps: readonly PlanStep[]): string {
  const first = steps.slice(0, PLAN_MAX_STEPS).map((step) => `« ${step.text} »`);
  return `Ça fait ${steps.length} choses, j’en fais ${NUMBER_WORDS(PLAN_MAX_STEPS)} à la fois. Je commence par ${first.slice(0, -1).join(', ')} et ${first.at(-1)} ?`;
}

function planContinues(left: readonly PlanStep[]): string {
  return `Il reste ${quoted(left)}. Je continue ?`;
}

const SAYS_YES = /^(?:oui|ouais|ok|okay|vas[- ]y|allez|d'accord|continue|go|c'est (?:bon|parti|ca)|fais[- ]le|la suite|je veux bien|bien sur|yes)(?![a-z])/u;
export function saysContinue(text: string): boolean {
  const said = foldRequest(text).replace(LEAD_IN, '').replace(/[ .!]+$/u, '');
  return SAYS_YES.test(said) && said.split(' ').length <= 5;
}
const SAYS_NO = /^(?:non|nan|laisse(?: tomber)?|stop|arrete|annule|c'est bon|ca suffit|pas la peine|tant pis)(?![a-z])/u;
export function saysStop(text: string): boolean {
  const said = foldRequest(text).replace(LEAD_IN, '');
  return SAYS_NO.test(said) && said.split(' ').length <= 4;
}

/* ------------------------------------------------------------------ */
/* Le déroulé                                                          */
/* ------------------------------------------------------------------ */

/** Un plan en cours : ses étapes, et ce que chacune a donné. */
export interface PlanRun {
  plan: ChatPlan;
  turns: (StepTurn | null)[];
}

export interface PlanStepCall {
  index: number;
  /** Ce qui part par le chemin habituel : l'étape, ou la réponse de l'utilisateur à sa question. */
  text: string;
  /** Ce que l'équipe doit savoir du plan. */
  note: string;
  /** L'étape reprend un fichier trouvé juste avant : elle reste dans l'équipe Fichiers. */
  files: boolean;
  answer: boolean;
}

export function newPlan(id: string, steps: readonly string[]): PlanRun {
  return {
    plan: { id, state: 'cours', steps: steps.map((text) => ({ text, state: 'attente' as const })), ...(steps.length > PLAN_MAX_STEPS ? { until: 0 } : {}) },
    turns: steps.map(() => null),
  };
}

/** Réponse de l'utilisateur à « Je continue ? » : quatre étapes de plus. */
export function extendPlan(run: PlanRun): void {
  run.plan.until = Math.min(run.plan.steps.length, (run.plan.until ?? 0) + PLAN_MAX_STEPS);
}

/**
 * Joue les étapes l'une après l'autre jusqu'à la fin, une question, un raté ou un refus. `answer` : la
 * phrase de l'utilisateur qui répond à la question de l'étape en pause. Rend l'indice de la première
 * étape jouée. La session et le banc du cerveau passent tous deux par ici.
 */
export async function runPlan(
  run: PlanRun,
  how: { step(call: PlanStepCall): Promise<StepTurn>; onChange?(): void | Promise<void>; answer?: string },
): Promise<number> {
  const { plan, turns } = run;
  const start = Math.max(0, plan.steps.findIndex((step) => step.state !== 'fait'));
  let answer = how.answer;
  plan.state = 'cours';
  for (let index = start; index < plan.steps.length; index += 1) {
    if (plan.until !== undefined && index >= plan.until) {
      plan.state = 'pause';
      await how.onChange?.();
      return start;
    }
    const step = plan.steps[index]!;
    step.state = 'cours';
    await how.onChange?.();
    const before = turns.slice(0, index);
    const turn = await how.step({
      index,
      text: answer ?? resolveStep(step.text, before),
      note: stepNote(plan.steps, index, before),
      files: answer === undefined && stepKeepsFiles(step.text, before),
      answer: answer !== undefined,
    });
    answer = undefined;
    turns[index] = turn;
    step.state = stepVerdict(step.text, turn, index === plan.steps.length - 1);
    if (step.state !== 'fait') {
      plan.state = step.state === 'question' ? 'pause' : 'arrete';
      await how.onChange?.();
      return start;
    }
  }
  plan.state = 'fini';
  await how.onChange?.();
  return start;
}

/* ------------------------------------------------------------------ */
/* Dans la discussion                                                  */
/* ------------------------------------------------------------------ */

/**
 * Ce que les modèles et les règles lisent d'une discussion qui contient des plans : chaque étape est un
 * échange ordinaire ; la demande entière et la réponse finale, qui les répètent, sont retirées. Un petit
 * modèle qui lisait « Je me suis arrêté à l'étape 2 » l'imitait. Ce qui n'a pas été fait reste écrit.
 * Ce que Jarvis ajoute de lui-même (`news`) n'est pas non plus une réponse à imiter.
 */
export function withoutPlans(all: readonly ChatMessage[]): ChatMessage[] {
  const messages = all.filter((message) => !message.news);
  const plans = new Map(messages.flatMap((message) => (message.plan ? [[message.plan.id, message.plan] as const] : [])));
  if (!plans.size) return messages.filter((message) => !message.planTalk);
  const kept = messages.filter((message) => !message.plan && !message.planTalk);
  for (const plan of plans.values()) {
    const left = plan.state === 'arrete' ? plan.steps.filter((step) => step.state === 'attente') : [];
    if (!left.length) continue;
    const at = kept.findLastIndex((message) => message.step?.plan === plan.id && message.role === 'assistant' && message.content.trim() !== '');
    if (at >= 0) kept[at] = { ...kept[at]!, content: `${kept[at]!.content}\nPas fait : ${quoted(left)}.` };
  }
  return kept;
}

/**
 * Un message que l'écran ne montre pas : la phrase et la réponse d'une étape, que le plan coché et la
 * réponse finale disent déjà. Les outils, les pièces 3D et les cartes de mission restent.
 */
export function hiddenStep(message: ChatMessage): boolean {
  return message.step !== undefined && !message.step.answer && (message.role === 'user' || message.role === 'assistant') && !message.chatMission && !message.atelier;
}

/** « ✓ mets du jazz » : l'état d'une étape, à l'écran. */
export const PLAN_STEP_MARKS: Readonly<Record<PlanStepState, { mark: string; label: string }>> = {
  attente: { mark: '○', label: 'pas encore fait' },
  cours: { mark: '…', label: 'en cours' },
  fait: { mark: '✓', label: 'fait' },
  rate: { mark: '✗', label: 'raté' },
  refuse: { mark: '✗', label: 'refusé' },
  question: { mark: '?', label: 'attend ta réponse' },
  saute: { mark: '–', label: 'arrêté' },
};
