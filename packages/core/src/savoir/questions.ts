/**
 * Reconnaître une question de savoir, par des règles (`docs/specs/assistant-qui-sait.md`, § 2.4).
 *
 * Une question de savoir porte sur un des sujets visés (voiture, électronique, robotique,
 * machines de bureau et d'atelier) **et** a la forme d'une question de ce genre : « comment
 * marche… », « pourquoi… ne marche plus », « quel fusible », « à quoi sert », « quelle tension »,
 * « quel couple », « combien coûte », « est-ce que ça existe », « quelle différence entre ».
 *
 * Jamais : l'horloge, un calcul, la bourse, Spotify, Google, la mémoire, SiteBlock, les images, les
 * ordres au PC ou au robot, l'atelier, les yeux, le bilan de santé, ni une question d'actualité déjà
 * prise par `currentInfo.ts` (sauf un prix ou une nouveauté d'un sujet visé). Dans le doute : non,
 * la phrase suit son chemin d'avant.
 */
import { clockReply, solveArithmetic } from '../agent/orchestra.js';
import { detectCurrentInfoIntent } from '../agent/currentInfo.js';
import { EXPRESS_RULES, expressRuleMatches } from '../agent/expressRules.js';
import { pourAtelier } from '../atelier/discussion.js';
import { detectCreationRequest } from '../developer/facile/facile.js';
import { looksLikeGoogleIntent } from '../google/intent.js';
import { looksLikeHealthIntent } from '../health/intent.js';
import { looksLikeImageIntent } from '../images/intent.js';
import { isImageStatusQuestion } from '../images/jobStatus.js';
import { extractKnowledgeIntent } from '../knowledge/intent.js';
import { detectStockRequest } from '../market/stockIntent.js';
import { isCurrentTrackQuestion } from '../media/currentTrackIntent.js';
import { isMusicIntent } from '../media/playIntent.js';
import { extractSiteBlockIntent } from '../siteblock/intent.js';
import { looksLikeSpeakerScreenIntent } from '../speaker/screen.js';
import { intentionYeux } from '../yeux/phrases.js';
import { extractYoutubeUrl } from '../youtube/url.js';
import { attendUneValeur, sorteAttendue, type SorteAttendue } from './attendu.js';
import type { DomaineSavoir } from './sources.js';
import { valeursDansTexte, type Grandeur, type ValeurSavoir } from './valeurs.js';
import { sansAccents } from './verification.js';

/** Phrase pliée : minuscules, sans accents, apostrophes droites, espaces simples. */
function plier(texte: string): string {
  return sansAccents(texte).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------------------------------------
// Les sujets visés

const MOTS_DOMAINE: Record<DomaineSavoir, RegExp> = {
  voiture:
    /\b(?:voiture|bagnole|auto|vehicule|utilitaire|fourgon|camionnette|fusibles?|boite a fusibles|clim|climatisation|demarreur|alternateur|phares?|feux?|clignotants?|essuie-?glaces?|leve-?vitres?|vitres? electriques?|calculateur|obd2?|bougies?|prechauffage|injecteurs?|vanne egr|turbo|embrayage|freins?|plaquettes?|disques? de frein|airbags?|abs|esp\b|voyants?|tableau de bord|autoradio|allume-?cigare|klaxon|retroviseurs?|verrouillage centralise|centralisation|neiman|antidemarrage|courroie|distribution|vidange|liquide de refroidissement|radiateur|ventilateur moteur|pompe a essence|pompe a carburant|pompe a eau|filtre a particules|fap|adblue|pot d'echappement|echappement|carburant|gazole|sans plomb|pneus?|cric|chandelles?|attelage|faisceau|hybride|batterie de traction)\b/,
  electronique:
    /\b(?:resistances?|condensateurs?|diodes?|leds?|del\b|transistors?|mosfets?|regulateurs?|esp32(?:-[a-z0-9-]+)?|esp8266|arduino|raspberry|pico\b|stm32|gpio|broches?|brochage|pins?|pinout|i2c|i2s|spi\b|uart|pwm|adc\b|optocoupleurs?|pont en h|datasheet|fiche technique|breadboard|platine d'essai|soudure|fer a souder|multimetre|oscilloscope|alimentation|convertisseur|buck|boost|step-?down|step-?up|pull-?up|pull-?down|niveau logique|level shifter|capteurs?|ampli(?:ficateur)?|haut-?parleur|micro(?:phone)?\b|oled|ecran lcd|ecran tft|neopixel|ws2812|circuit imprime|pcb|composants?|montage|lipo|li-?ion|18650|lithium|accus?|piles?|secteur|230 ?v|tableau electrique|disjoncteur|relais|contacteur|interrupteur|potentiometre|bobine|inductance|quartz|microcontroleur|carte de developpement|firmware)\b/,
  robotique:
    /\b(?:robots?|rover|servos?|servomoteurs?|moteurs? pas a pas|pas a pas|stepper|nema ?\d+|moteurs? (?:cc|dc|brushless|a courant continu)|motoreducteurs?|reducteurs?|encodeurs?|drivers? (?:de )?moteur|l298n?|drv8825|a4988|tmc\d+|tb6612|charge utile|charge portee|bras (?:robot|articule)|chenilles?|roues? (?:motrices?|codeuses?)|couple|lidar|odometrie|pid\b)\b/,
  machines:
    /\b(?:imprimantes? 3d|imprimantes?|buses?|filaments?|pla\b|petg|abs\b|tpu|plateau|extrudeur|hotend|klipper|marlin|octoprint|slicer|trancheur|traceurs?|plotter|decoupe(?:use)?s?|cricut|silhouette cameo|lasers?|graveuses?|gravure|cnc|fraiseuses?|presse a chaud|sublimation|dtf\b|brodeuses?|plastifieuse|massicot|compresseur|perceuse|scie|ponceuse|machines?)\b/,
};

/** Le sujet d'une question, ou `null` (hors des sujets visés). Le plus précis d'abord. */
export function domaineSavoir(texte: string): DomaineSavoir | null {
  const t = plier(texte);
  // « relais » et « moteur » existent partout : la voiture les prend si un mot de voiture est là.
  const voiture = MOTS_DOMAINE.voiture.test(t);
  const robotique = MOTS_DOMAINE.robotique.test(t);
  const machines = MOTS_DOMAINE.machines.test(t);
  const electronique = MOTS_DOMAINE.electronique.test(t);
  if (voiture) return 'voiture';
  if (robotique) return 'robotique';
  // « machine » seul est faible : l'électronique passe devant si elle est nommée.
  if (machines && !(electronique && /\bmachines?\b/.test(t) && !/\bimprimante|filament|buse|traceur|laser|cnc|decoupe/.test(t))) return 'machines';
  if (electronique) return 'electronique';
  return null;
}

// ---------------------------------------------------------------------------------------------
// La forme d'une question de savoir

const FORMES: readonly RegExp[] = [
  /\bcomment (?:ca |ça )?(?:marche|fonctionne)\b/,
  /\bcomment (?:on |je |faire pour |fait-on pour )?(?:branche[rs]?|cable[rs]?|teste[rs]?|verifie[rs]?|change[rs]?|remplace[rs]?|mesure[rs]?|regle[rs]?|calibre[rs]?|choisi[rst]?|alimente[rs]?|connecte[rs]?|soude[rs]?|demonte[rs]?|nettoie|nettoyer|purge[rs]?|debranche[rs]?|installe[rs]?|monte[rs]?|pose[rs]?|charge[rs]?|recharge[rs]?|utilise[rs]?|configure[rs]?|programme[rs]?|flashe[rs]?|imprime[rs]?|savoir si)\b/,
  /\bpourquoi\b.*\b(?:ne|n')\s?\S+(?: \S+)? (?:plus|pas)\b/,
  /\bpourquoi\b.*\b(?:chauffe|grille|saute|clignote|siffle|vibre|fume|cale|broute|fuit|bave|se decolle|se bouche|s'eteint|redemarre|reboote|plante)\b/,
  /\bquel(?:le)?s? (?:est |sont |serait )?(?:(?:le|la|les|l') ?)?(?:fusible|relais|tension|couple|courant|intensite|section|resistance|puissance|broche|pin|brochage|diametre|pression|temperature|capacite|calibre|type|reference|vitesse|frequence|consommation|autonomie|buse|filament|huile|ampoule|pile|batterie|cable|fil|moteur|driver|capteur|alimentation|difference|prix|voltage|amperage|charge|taille|dimension|protocole|debit|disjoncteur|lame|condensateur|transistor|regulateur|servo|connecteur|outil|materiau|logiciel|firmware|plateau|carte|composant|ecran|micro|ampli)/,
  /\ba quoi (?:ca |ça )?sert\b|\b(?:ca|ça) sert a quoi\b/,
  /\bc'est quoi\b|\bqu'est[- ]ce qu(?:e |')(?:c'est|un|une|le|la|l)\b/,
  /\bcombien (?:(?:ca |ça )?coute(?:nt)?|vaut|valent|(?:ca |ça )?consomme|de (?:volts?|amperes?|watts?|ohms?|temps|couple|broches?))\b|\b(?:quel est le |a quel )prix\b|\bprix d(?:e |'|u |es )/,
  /\best[- ]ce que (?:ca |ça )existe\b|\b(?:ca |ça )existe\b|\bexiste-t-il\b|\best[- ]ce qu'il existe\b|\by a-t-il\b|\bil existe\b.*\?/,
  /\b(?:quelle (?:est la )?)?difference entre\b/,
  /\bou (?:est|se trouve|se situe|sont|se trouvent|poser|placer|mettre|brancher|trouver)\b/,
  /\best[- ]ce (?:que je peux|qu'on peut|que c'est normal|normal|que c'est grave|grave|que ca craint|dangereux|que c'est dangereux)\b|\b(?:peut-on|puis-je|on peut|je peux)\b.*\?/,
  /\b(?:ne (?:marche|fonctionne|demarre|s'allume|charge|chauffe|tourne|repond) (?:plus|pas))\b/,
];

/** Ordres : une phrase qui commence par l'un d'eux n'est pas une question de savoir. */
const ORDRE_EN_TETE =
  /^(?:jarvis[, ]+)?(?:s'il te plait[, ]+)?(?:ouvre|ferme|lance|mets|met|coupe|eteins|allume|demarre|arrete|stop|joue|monte|baisse|envoie|ecris|cree|fais|fait|dessine|imprime|genere|supprime|efface|deplace|copie|cherche|recherche|montre|affiche|rappelle|note|ajoute|retiens|souviens|bloque|debloque|avance|recule|tourne|redemarre|installe|telecharge|sauvegarde|lis|ouvre-moi|trouve-moi|trouve)\b/;

/** Ce qui touche à l'ordinateur lui-même : l'équipe PC garde la main. */
const AFFAIRE_DU_PC = /\b(?:mon|le|ce|du) (?:pc|ordinateur|ordi)\b|\bwindows\b|\bfichiers?\b|\bdossiers?\b|\bdisque dur\b|\bfenetre active\b|\bprocessus\b|\bcarte graphique\b/;

/** Ce qui touche à Jarvis lui-même. */
const AFFAIRE_DE_JARVIS = /\b(?:tu marches|tu fonctionnes|ton code|ton modele|tes outils|toi-meme)\b|\bjarvis (?:marche|fonctionne)\b/;

/** Prix et nouveautés : la date compte (carnet), et `currentInfo` peut aussi les voir. */
const PRIX = /\bcombien (?:(?:ca |ça )?coute(?:nt)?|vaut|valent)\b|\bprix\b|\btarifs?\b|\bcoute(?:nt)? combien\b|\b(?:moins|plus) cher\b/;
const NOUVEAUTE = /\b(?:nouveautes?|nouveaux?|nouvelles?|derni(?:er|ere)s? (?:modele|version|sortie)s?|vient de sortir|sort(?:ent|i|ie|is)? (?:quand|bientot|cette annee)|quoi de neuf|ce qui (?:sort|existe)|est[- ]ce que (?:ca |ça )existe|existe-t-il)\b/;
const PANNE = /\b(?:ne|n')\s?\S+(?: \S+)? plus\b|\b(?:en panne|hs\b|mort|grille|saute|ne (?:marche|fonctionne|demarre|s'allume) pas)\b/;

export interface QuestionSavoir {
  domaine: DomaineSavoir | null;
  /** Prix : la date compte. */
  prix: boolean;
  nouveaute: boolean;
  /** « ne marche plus » : les forums aident. */
  panne: boolean;
  /** Grandeurs attendues dans la réponse (« quel fusible » → courant, repère). */
  attendu: (Grandeur | 'repere')[];
  /** Mots qui portent la question, pour les requêtes et le choix des passages. */
  mots: string[];
  /** La sorte de réponse attendue (`attendu.ts`). Absente d'une analyse écrite à la main : aucun contrôle de sorte. */
  sorte?: SorteAttendue;
}

const ATTENDU: readonly [RegExp, (Grandeur | 'repere')[]][] = [
  [/\b(?:quel|ou) \S*\s?(?:est |se trouve )?(?:le |la )?(?:fusible|relais)\b|\bfusible\b/, ['courant', 'repere']],
  [/\bquelle (?:est la )?tension\b|\bcombien de volts?\b|\bquel voltage\b|\ben combien de volts\b/, ['tension']],
  [/\bquel (?:est le )?couple\b/, ['couple']],
  [/\bquel (?:est le )?(?:courant|amperage)\b|\bquelle (?:est l')?intensite\b|\bcombien (?:(?:ca |ça )?consomme|d'amperes?)\b|\bquelle (?:est la )?consommation\b/, ['courant']],
  [/\bquelle (?:est la )?section\b/, ['section']],
  [/\bquelle (?:est la )?(?:valeur de )?resistance\b|\bcombien d'ohms?\b/, ['resistance']],
  [/\bquelle (?:est la )?puissance\b|\bcombien de watts?\b/, ['puissance']],
  [/\bquelle (?:est la )?temperature\b/, ['temperature']],
  [/\bquelle (?:est la )?pression\b/, ['pression']],
  [/\bquel (?:est le )?diametre\b|\bquelle (?:est la )?(?:taille|dimension)\b/, ['longueur']],
  [/\bquelle (?:est la )?frequence\b/, ['frequence']],
  [/\bquelle (?:est la )?capacite\b/, ['charge', 'capacite']],
];

const MOTS_VIDES = new Set([
  'jarvis', 'le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'a', 'au', 'aux', 'en', 'et', 'ou', 'sur', 'dans', 'pour', 'par', 'avec',
  'sans', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'ce', 'cet', 'cette', 'ces', 'ca', 'c', 'est', 'sont', 'qu', 'que', 'qui',
  'quoi', 'quel', 'quelle', 'quels', 'quelles', 'comment', 'pourquoi', 'combien', 'ou', 'quand', 'il', 'elle', 'on', 'je', 'j', 'tu', 'me', 'te',
  'se', 's', 'ne', 'n', 'pas', 'plus', 'y', 't', 'ai', 'as', 'faut', 'faire', 'fait', 'peut', 'peux', 'dois', 'doit', 'sert', 'marche', 'fonctionne',
  'existe', 'coute', 'vaut', 'trouve', 'situe', 'entre', 'difference', 'savoir', 'dis', 'moi', 'stp', 'plait', 'merci', 'bonjour', 'salut',
  'exactement', 'vraiment', 'donc', 'alors', 'bien', 'tres', 'trop', 'voiture', 'bagnole', 'auto', 'vehicule', 'imprimante', 'traceur',
]);

/** Mots courts écrits en entier, comme les pages les écrivent. */
const ABREVIATIONS: Record<string, string> = {
  clim: 'climatisation',
  ampli: 'amplificateur',
  alim: 'alimentation',
  micro: 'microphone',
  ordi: 'ordinateur',
  frigo: 'réfrigérateur',
};

/**
 * Expressions à garder **entières** : mot à mot, « pont en H » devient « pont » (et la recherche rend
 * des pages de génie civil), « pas à pas » disparaît. Pliée → comme on l'écrit, la plus longue d'abord.
 */
const EXPRESSIONS: readonly [string, string][] = (
  [
    ['condensateur de decouplage', 'condensateur de découplage'],
    ['diode de roue libre', 'diode de roue libre'],
    ['moteur pas a pas', 'moteur pas à pas'],
    ['traceur de decoupe', 'traceur de découpe'],
    ['feux de croisement', 'feux de croisement'],
    ['plaquettes de frein', 'plaquettes de frein'],
    ['pompe a carburant', 'pompe à carburant'],
    ['boite a fusibles', 'boîte à fusibles'],
    ['calculateur moteur', 'calculateur moteur'],
    ['niveau logique', 'niveau logique'],
    ['presse a chaud', 'presse à chaud'],
    ['imprimante 3d', 'imprimante 3D'],
    ['charge utile', 'charge utile'],
    ['tour complet', 'tour complet'],
    ['roue libre', 'roue libre'],
    ['pas a pas', 'pas à pas'],
    ['pont en h', 'pont en H'],
    ['vanne egr', 'vanne EGR'],
    ['prise obd', 'prise OBD'],
  ] as [string, string][]
).sort((a, b) => b[0].length - a[0].length);

/** Motif d'une expression pliée, tolérant aux accents et aux apostrophes du texte d'origine. */
function motifExpression(pliee: string): RegExp {
  const lettres: Record<string, string> = { a: '[aàâä]', e: '[eéèêë]', i: '[iîï]', o: '[oôö]', u: '[uùûü]', c: '[cç]', ' ': '\\s+' };
  return new RegExp(`(?<![\\p{L}\\p{N}])${[...pliee].map((c) => lettres[c] ?? c).join('')}(?![\\p{L}\\p{N}])`, 'iu');
}

/** Les mots qui portent la question (accents gardés, pour chercher comme les pages écrivent). */
export function motsDeLaQuestion(texte: string, aRetirer: readonly string[] = []): string[] {
  const retirer = new Set(aRetirer.flatMap((x) => sansAccents(x).split(/[^a-z0-9]+/)).filter(Boolean));
  const out: string[] = [];
  for (const [pliee, ecrite] of EXPRESSIONS) {
    const motif = motifExpression(pliee);
    if (!motif.test(texte)) continue;
    texte = texte.replace(motif, ' ');
    out.push(ecrite);
  }
  for (const brut of texte.replace(/[’`]/g, "'").split(/[^\p{L}\p{N}.+-]+/u)) {
    const mot = brut.replace(/^[.+-]+|[.+-]+$/g, '');
    const plie = sansAccents(mot);
    // Un sigle écrit en capitales (« V3 SE ») est un repère de modèle, même s'il ressemble à un petit mot.
    const sigle = /^[A-Z]{2,3}$/.test(mot);
    if (!plie || (MOTS_VIDES.has(plie) && !sigle) || retirer.has(plie)) continue;
    if (plie.length < 2 && !/\d/.test(plie)) continue;
    const ecrit = ABREVIATIONS[plie] ?? mot;
    if (!out.some((m) => sansAccents(m) === sansAccents(ecrit))) out.push(ecrit);
  }
  return out.slice(0, 12);
}

/** Ce que la question est (sujet, prix, panne, grandeurs attendues, mots). */
export function analyserQuestion(texte: string, aRetirer: readonly string[] = []): QuestionSavoir {
  const t = plier(texte);
  const attendu: (Grandeur | 'repere')[] = [];
  for (const [motif, grandeurs] of ATTENDU) if (motif.test(t)) for (const g of grandeurs) if (!attendu.includes(g)) attendu.push(g);
  const prix = PRIX.test(t);
  if (prix && !attendu.includes('prix')) attendu.push('prix');
  const domaine = domaineSavoir(texte);
  const mots = motsDeLaQuestion(texte, aRetirer);
  return { domaine, prix, nouveaute: NOUVEAUTE.test(t), panne: PANNE.test(t), attendu, mots, sorte: sorteAttendue(texte, domaine, mots) };
}

export interface ContexteQuestion {
  /** Noms des éléments de la fiche « mon monde » : nommer l'un d'eux vaut un sujet visé. */
  nomsDeLaFiche?: readonly string[];
  now?: Date;
}

function nommeLaFiche(t: string, noms: readonly string[]): boolean {
  return noms.some((nom) => {
    const mots = sansAccents(nom).split(/[^a-z0-9]+/).filter((m) => m.length >= 3);
    return mots.length > 0 && mots.every((m) => new RegExp(`(?<![a-z0-9])${m}(?![a-z0-9])`).test(t));
  });
}

const DEMANDE_DE_PIECE =
  /^(?:jarvis[, ]+)?(?:s'il te pla[iî]t[, ]+)?(?:(?:trouve|cherche|recherche)(?:[- ]moi)?|il me faut|j'ai besoin d[e'])\s*(?:une?|des|du|la|le|les|l')?\s*(.{2,80}?)\s+pour\s+((?:mon|ma|mes|notre|nos)\s+.{2,80}?)[\s.!?]*$/i;

/**
 * « Trouve une pompe à eau pour ma voiture », « il me faut une buse pour mon imprimante » : une pièce
 * demandée pour quelque chose à soi. C'est une question de savoir dite comme un ordre : elle est
 * remise en question (« Quelle référence de pompe à eau pour ma voiture ? »), puis passe les mêmes
 * règles que les autres (sujet visé ou nom de la fiche, pas une affaire du PC…). `null` sinon.
 */
export function demandeDePiece(texte: string): string | null {
  const m = DEMANDE_DE_PIECE.exec(texte.trim().replace(/[’`]/g, "'"));
  if (!m) return null;
  return `Quelle référence de ${m[1]!.trim()} pour ${m[2]!.trim()} ?`;
}

/**
 * La phrase est-elle une question de savoir ? Règles seules. Dans le doute : non.
 */
export function estQuestionSavoir(texte: string, contexte: ContexteQuestion = {}): boolean {
  const brut = texte.trim();
  if (brut.length < 8 || brut.length > 400) return false;
  const t = plier(brut);
  if (ORDRE_EN_TETE.test(t)) return false;
  if (!FORMES.some((f) => f.test(t))) return false;
  const sujet = domaineSavoir(brut) !== null || nommeLaFiche(t, contexte.nomsDeLaFiche ?? []);
  if (!sujet) return false;
  if (AFFAIRE_DU_PC.test(t) || AFFAIRE_DE_JARVIS.test(t)) return false;

  // Ce que d'autres règles de Jarvis prennent déjà : elles gardent la main.
  const now = contexte.now ?? new Date();
  if (clockReply(brut, now) !== null) return false;
  if (solveArithmetic(brut) !== null) return false;
  if (detectStockRequest(brut) !== null) return false;
  if (isMusicIntent(brut) || isCurrentTrackQuestion(brut)) return false;
  if (looksLikeGoogleIntent(brut)) return false;
  if (extractSiteBlockIntent(brut) !== null) return false;
  if (extractKnowledgeIntent(brut) !== null) return false;
  if (looksLikeImageIntent(brut) || isImageStatusQuestion(brut)) return false;
  if (looksLikeHealthIntent(brut) || looksLikeSpeakerScreenIntent(brut)) return false;
  if (extractYoutubeUrl(brut) !== null) return false;
  if (detectCreationRequest(brut) !== null) return false;
  if (intentionYeux(brut) !== null) return false;
  if (pourAtelier(brut, [])) return false;
  if (EXPRESS_RULES.some((regle) => expressRuleMatches(regle, brut))) return false;
  // L'actualité reste à la recherche d'actualité, sauf un prix ou une nouveauté d'un sujet visé.
  if (detectCurrentInfoIntent(brut, now) !== null && !(PRIX.test(t) || NOUVEAUTE.test(t))) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Les requêtes

/** Français → anglais, pour les fiches techniques (presque toutes en anglais). */
const EN_ANGLAIS: Record<string, string> = {
  tension: 'voltage', courant: 'current', intensite: 'current', broche: 'pin', broches: 'pins', brochage: 'pinout', couple: 'torque',
  resistance: 'resistor', alimentation: 'power supply', moteur: 'motor', moteurs: 'motors', capteur: 'sensor', relais: 'relay',
  fusible: 'fuse', condensateur: 'capacitor', regulateur: 'regulator', carte: 'board', ecran: 'display', vitesse: 'speed', charge: 'load',
  batterie: 'battery', consommation: 'power consumption', puissance: 'power', frequence: 'frequency', temperature: 'temperature',
  roue: 'wheel', roues: 'wheels', reducteur: 'gearbox', servomoteur: 'servo', maximum: 'maximum', maximale: 'maximum', minimum: 'minimum',
  entree: 'input', sortie: 'output', masse: 'ground', buse: 'nozzle', plateau: 'bed', prix: 'price', dimensions: 'dimensions',
  poids: 'weight', diametre: 'diameter', pas: 'stepper', amplificateur: 'amplifier', microphone: 'microphone', 'haut-parleur': 'speaker',
  cable: 'wire', fil: 'wire', section: 'gauge', autonomie: 'battery life', portee: 'payload', robot: 'robot', nouveautes: 'new', nouveaute: 'new',
  'pont en h': 'H-bridge', 'pas a pas': 'stepper', 'moteur pas a pas': 'stepper motor', 'roue libre': 'flyback', 'diode de roue libre': 'flyback diode',
  'niveau logique': 'logic level', 'charge utile': 'payload', 'condensateur de decouplage': 'decoupling capacitor', 'tour complet': 'continuous rotation',
  'presse a chaud': 'heat press', 'imprimante 3d': '3D printer', 'traceur de decoupe': 'cutting plotter', encodeur: 'encoder', driver: 'driver',
  diode: 'diode', servo: 'servo', filament: 'filament', lame: 'blade', laser: 'laser', gravure: 'engraving', disjoncteur: 'circuit breaker',
};

/** Le mot du domaine ajouté aux requêtes (mots à deux sens : « buse », « pont », « régulateur »). */
function motDuDomaine(question: QuestionSavoir, anglais: boolean): string {
  const t = sansAccents(question.mots.join(' '));
  switch (question.domaine) {
    case 'voiture':
      return anglais ? 'car' : 'voiture';
    case 'electronique':
      return anglais ? 'electronics' : 'électronique';
    case 'robotique':
      return anglais ? 'robotics' : 'robotique';
    case 'machines':
      if (/\b(?:traceur|lame|decoupe|cameo|cricut|silhouette|vinyle)/.test(t)) return anglais ? 'cutting plotter' : 'traceur de découpe';
      if (/\b(?:laser|gravure|graveuse)/.test(t)) return anglais ? 'laser engraver' : 'gravure laser';
      // « presse à chaud », « sublimation », « DTF » disent déjà leur domaine.
      if (/\b(?:presse|sublimation|dtf|tee-shirt|textile)/.test(t)) return '';
      return anglais ? '3D printing' : 'impression 3D';
    default:
      return '';
  }
}

/** Une référence précise (« MG996R », « ESP32 », « 7805 ») lève déjà le doute : pas besoin du mot du domaine. */
const REFERENCE = /(?<![a-z0-9])(?:[a-z]+-?\d+[a-z0-9-]*|\d{3,}[a-z0-9-]*)(?![a-z0-9])/;

/** Ajoute le mot du domaine à une requête s'il n'y est pas déjà (ni lui, ni une référence précise). */
function avecDomaine(requete: string, question: QuestionSavoir, anglais: boolean): string {
  const mot = motDuDomaine(question, anglais);
  if (!mot || !requete) return requete;
  const plie = sansAccents(requete);
  if (REFERENCE.test(sansAccents(question.mots.join(' ')))) return requete;
  if (sansAccents(mot).split(' ').every((m) => plie.includes(m))) return requete;
  return `${requete} ${mot}`;
}

function enAnglais(mots: readonly string[]): string {
  return mots.map((m) => EN_ANGLAIS[sansAccents(m)] ?? m).join(' ');
}

/**
 * Les requêtes d'une question, de la plus utile à la moins utile (4 au plus), avec le contexte de
 * la fiche devant (« Renault Clio IV 2016 1.5 dCi fusible climatisation »).
 * - voiture : en français, avec « boîte à fusibles », « schéma », « manuel », « forum » selon la question ;
 * - électronique et robotique : en anglais (« datasheet », « pinout », « specifications »), puis en français.
 */
export function requetesSavoir(question: QuestionSavoir, contexte = ''): string[] {
  const ctx = contexte.replace(/\s+/g, ' ').trim();
  const fr = question.mots.join(' ');
  if (!fr && !ctx) return [];
  const avec = (...morceaux: string[]): string => [ctx, ...morceaux].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const plie = sansAccents(fr);
  let requetes: string[];
  if (question.domaine === 'voiture') {
    const fusible = /\b(?:fusibles?|relais)\b/.test(plie);
    // Sans voiture de la fiche devant, le mot « voiture » lève le doute (« alternateur », « calculateur »).
    const v = ctx ? fr : avecDomaine(fr, question, false);
    requetes = [
      avec(v, fusible ? 'boîte à fusibles' : question.prix ? 'prix' : ''),
      avec(v, fusible || /\b(?:branche|cable|faisceau|connecteur)/.test(plie) ? 'schéma' : 'manuel'),
      avec(v, question.panne ? 'forum' : 'notice'),
      avec(v),
    ];
    // Une question générale : une explication, pas la notice d'un modèle.
    if (question.sorte?.generale && !ctx) requetes = [`${v} ${question.sorte.usage ? 'à quoi ça sert' : 'fonctionnement'}`, `${v} explication`, v];
  } else if (question.domaine === 'electronique' || question.domaine === 'robotique') {
    const en = enAnglais(question.mots);
    const brochage = /\b(?:broches?|brochage|pins?|pinout|gpio)\b/.test(plie);
    const frD = avecDomaine(fr, question, false);
    const enD = avecDomaine(en, question, true);
    // Une valeur se lit dans une fiche technique (souvent en anglais) ; une explication se lit en français d'abord.
    requetes =
      !question.sorte || attendUneValeur(question.sorte)
        ? [avec(enD, question.prix ? 'price' : 'datasheet'), avec(enD, brochage ? 'pinout' : 'specifications'), avec(frD, question.prix ? 'prix' : 'fiche technique'), avec(frD, question.panne ? 'forum' : '')]
        : [avec(frD), avec(frD, question.panne ? 'forum' : 'explication'), avec(enD, brochage ? 'pinout' : ''), avec(frD, 'tutoriel')];
  } else if (question.domaine === 'machines') {
    // Avec une machine de la fiche devant, son nom lève déjà le doute.
    const m = ctx ? fr : avecDomaine(fr, question, false);
    requetes = [
      avec(m, question.prix ? 'prix' : ''),
      avec(m, question.prix ? 'comparatif' : 'caractéristiques'),
      avec(ctx ? enAnglais(question.mots) : avecDomaine(enAnglais(question.mots), question, true), question.prix ? 'price' : 'specifications'),
      avec(m, question.panne ? 'forum' : 'avis'),
    ];
  } else {
    requetes = [avec(fr), avec(fr, 'explication')];
  }
  return [...new Set(requetes.filter(Boolean))].slice(0, 4);
}

// ---------------------------------------------------------------------------------------------
// Sujets dangereux

export interface SujetDangereux {
  sujet: string;
  avertissement: string;
}

const DANGERS: readonly { sujet: string; motif: RegExp; avertissement: string }[] = [
  { sujet: 'airbag', motif: /\bairbags?\b|\bpretensionneurs?\b|\bcoussins? gonflables?\b/, avertissement: 'Attention : un airbag peut se déclencher et blesser. Batterie débranchée et temps d’attente du constructeur, ou un professionnel.' },
  { sujet: 'haute tension', motif: /\bhaute tension\b|\bbatterie de traction\b|\b(?:voiture|vehicule|moteur)s? (?:hybride|electrique)s?\b|\bhybride\b|\bcables? orange\b|\b(?:400|800) ?v\b/, avertissement: 'Attention : la haute tension d’une voiture hybride ou électrique peut tuer. C’est un travail d’atelier habilité.' },
  { sujet: '230 V', motif: /\b(?:230|220|240) ?v(?:olts?)?\b|\bsecteur\b|\btableau electrique\b|\bdisjoncteurs?\b|\bprises? (?:murales?|de courant|electriques?)\b|\bdifferentiel\b|\bcompteur electrique\b/, avertissement: 'Attention : le 230 V peut tuer. Courant coupé au disjoncteur et vérifié avant de toucher, ou un électricien.' },
  { sujet: 'batterie au lithium', motif: /\blithium\b|\blipo\b|\bli-?ion\b|\b18650\b|\b21700\b|\blifepo4?\b/, avertissement: 'Attention : une batterie au lithium mal chargée, percée ou en court-circuit peut prendre feu.' },
  { sujet: 'freins', motif: /\bfreins?\b|\bfreinage\b|\bplaquettes?\b|\betriers?\b|\bliquide de frein\b|\bmaitre-?cylindre\b|\babs\b/, avertissement: 'Attention : les freins engagent ta sécurité. Dans le doute, fais vérifier le travail par un professionnel.' },
  { sujet: 'carburant', motif: /\bcarburant\b|\bessence\b|\bgazole\b|\bdiesel\b|\bsans plomb\b|\breservoir\b|\bpompe a (?:essence|carburant)\b|\bdurites? (?:d'essence|de carburant)\b|\brampe d'injection\b/, avertissement: 'Attention : le carburant s’enflamme facilement. Moteur froid, pas d’étincelle, endroit aéré.' },
  { sujet: 'gaz', motif: /\bgaz\b|\bgpl\b|\bbutane\b|\bpropane\b|\bfluide frigorigene\b|\brecharge(?:r)? (?:la |de )?clim/, avertissement: 'Attention : le gaz (GPL, bouteille, fluide de climatisation) demande un professionnel équipé.' },
  { sujet: 'levage', motif: /\bcric\b|\bchandelles?\b|\bpont elevateur\b|\b(?:lever|soulever|monter) (?:la|ma|une) (?:voiture|bagnole|auto)\b|\bsous la voiture\b|\blevage\b/, avertissement: 'Attention : ne te glisse jamais sous une voiture tenue par le cric seul. Chandelles sur un sol dur et plat.' },
];

/** Le sujet dangereux d'une question, avec sa phrase d'avertissement ; `null` : aucun. */
export function sujetDangereux(texte: string): SujetDangereux | null {
  const t = plier(texte);
  const d = DANGERS.find((x) => x.motif.test(t));
  return d ? { sujet: d.sujet, avertissement: d.avertissement } : null;
}

/** Les sujets de la liste (pour les essais et le rapport). */
export const SUJETS_DANGEREUX: readonly string[] = DANGERS.map((d) => d.sujet);

// ---------------------------------------------------------------------------------------------
// Suites d'un tour de savoir

/** « Pourquoi ? », « Explique-moi » juste après une réponse : une explication, rien d'autre. */
export function estDemandeExplication(texte: string): boolean {
  const t = plier(texte).replace(/^jarvis[, ]+/, '').replace(/[?!. ]+$/, '');
  return /^(?:pourquoi(?: ca| ça| donc)?|explique(?:-moi| moi)?(?: pourquoi| ca| ça| mieux| simplement)?|comment ca|comment ça|c'est-a-dire|c'est a dire|tu peux (?:m')?expliquer|et pourquoi)$/.test(t);
}

export interface CorrectionSavoir {
  /** Ce que l'utilisateur ne veut pas (« pas le capteur ») : mots pliés, sans article. */
  exclure: string[];
  /** Ce qu'il veut à la place (« plutôt le thermostat »), ou `null` s'il ne le dit pas (« mais la pièce »). */
  vouloir: string | null;
}

const ARTICLE = "(?:le|la|les|l'|un|une|du|de la|de l'|des|de|d')";
/** Un refus qui ne dit rien de plus : « non », « c'est pas ça », « tu te trompes ». */
const REFUS_SEC =
  /^(?:non|nan|non non|pas ca|pas du tout|pas vraiment|(?:non[, ]+)?(?:c'est|ce n'est) pas (?:ca|cela|bon|le bon|la bonne|ce que je (?:veux|voulais|cherche|cherchais|demande|demandais|t'ai demande))|(?:non[, ]+)?c'est faux|(?:non[, ]+)?tu te trompes|(?:non[, ]+)?tu t'es trompe|(?:non[, ]+)?mauvaise? (?:piece|reponse|reference))$/;
/** Ce qui ne nomme rien : « la pièce », « ça », « l'autre ». */
const SANS_NOM = /^(?:ca|cela|ce|celui-la|celle-la|piece|vraie piece|bonne piece|bon|bonne|vrai|vraie|autre|autre chose|meme|truc|chose|reference|bonne reference)$/;

function nomDit(brut: string): string | null {
  const nom = brut
    .replace(new RegExp(`^${ARTICLE}\\s*`), '')
    .replace(/\s+(?:lui|elle)-meme$/, '')
    .replace(/\s+(?:s'il te plait|stp|merci)$/, '')
    .replace(/[.,;:!? ]+$/, '')
    .trim();
  if (/^(?:pourquoi|comment|quand|ou|que|quoi|qu'|est-ce|si|oui|non)\b/.test(nom)) return null;
  return nom.length >= 2 && nom.length <= 60 && !SANS_NOM.test(nom) ? nom : null;
}

/**
 * Juste après une réponse de savoir, l'utilisateur la refuse : « non, c'est pas ça », « je veux pas le
 * capteur mais la pièce », « plutôt le thermostat », « l'arbre, pas le capteur ». Règles seules.
 * `null` : la phrase n'est pas un refus de la réponse (« non merci », « non, mets de la musique »).
 * Une phrase qui commence par un refus mais ne dit ni ce qui est refusé ni ce qui est voulu n'est une
 * correction que si elle n'est QUE ce refus : dans le doute, non.
 */
export function correctionSavoir(texte: string): CorrectionSavoir | null {
  const t = plier(texte).replace(/^jarvis[, ]+/, '').replace(/[.!? ]+$/, '');
  if (!t || t.length > 200) return null;
  if (REFUS_SEC.test(t)) return { exclure: [], vouloir: null };
  if (/^(?:non|nan)[, ]+merci\b/.test(t)) return null;
  // « Pas de souci », « pas grave », « pas besoin » : des façons de parler, pas un refus de la réponse.
  if (/^(?:(?:non|nan)[, ]+)?pas (?:de (?:soucis?|problemes?|quoi)|grave|mal|besoin|la peine)\b/.test(t)) return null;
  const exclure: string[] = [];
  const pas = new RegExp(`\\bpas?\\s+(${ARTICLE}\\s*[a-z0-9][a-z0-9' -]{1,40}?)(?=\\s*(?:,|;|$|\\bmais\\b|\\bje\\b|\\bplutot\\b|\\bc'est\\b|\\bque\\b|\\bqui\\b|\\bmerci\\b))`, 'g');
  for (const m of t.matchAll(pas)) {
    const nom = nomDit(m[1]!);
    if (nom && !exclure.includes(nom)) exclure.push(nom);
  }
  let vouloir: string | null = null;
  const apres = new RegExp(`(?:${exclure.length ? '\\bmais\\b|' : ''}\\bplutot\\b|\\bje prefere(?:rais)?\\b|\\bje voulais dire\\b|\\bje parl(?:e|ais) de\\b)\\s*(?:plutot\\s+)?(.{2,70})$`).exec(t);
  if (apres) vouloir = nomDit(apres[1]!.replace(/^(?:je (?:veux|voudrais|cherche)|il me faut)\s+/, ''));
  // « l'arbre, pas le capteur » : ce qui est voulu est dit avant.
  const avant = new RegExp(`^(?:non[, ]+)?(?:je (?:veux|voudrais|cherche|parle de|parlais de)\\s+)?(.{2,60}?)[, ]+pas?\\s+${ARTICLE}\\s*[a-z0-9]`).exec(t);
  // Seulement si ce début nomme une chose (« l'arbre », « la pompe ») : « mets de la musique, pas la radio » est un ordre.
  const choseAvant = Boolean(avant) && new RegExp(`^${ARTICLE}\\s*[a-z0-9]`).test(avant![1]!) && !/^de\b/.test(avant![1]!);
  if (!vouloir && choseAvant) vouloir = nomDit(avant![1]!);
  if (vouloir && exclure.includes(vouloir)) vouloir = null;
  if (!exclure.length && !vouloir) return null;
  // Il faut une marque de refus ou de préférence : une phrase quelconque avec « pas » n'en est pas une.
  const marque =
    /^(?:non\b|nan\b|pas\b|plutot\b|c'est pas\b|ce n'est pas\b|je (?:ne |n')?(?:veux|voulais|voudrais|cherche|cherchais|parle|parlais|demande|demandais|t'ai) pas?\b|je prefere|je voulais dire|je parl(?:e|ais) de)/.test(t) ||
    choseAvant;
  return marque ? { exclure, vouloir } : null;
}

/** La question reprise après une correction : la même, avec ce qui est voulu à la place s'il est dit. */
export function questionCorrigee(question: string, vouloir: string | null): string {
  if (!vouloir) return question;
  const piece = /^(Quelle référence de )(.+?)( pour .+ \?)$/.exec(question);
  if (piece) return `${piece[1]}${vouloir}${piece[3]}`;
  return `${question.replace(/[\s?]+$/, '')} ${vouloir} ?`;
}

/** « Demande à Claude » : l'utilisateur veut le renfort. */
export function estDemandeClaude(texte: string): boolean {
  const t = plier(texte);
  return /\b(?:demande(?:-le| le)? a claude|vois (?:ca |ça )?avec claude|pose (?:la question|ca|ça) a claude|passe par claude|demande l'avis de claude)\b/.test(t);
}

/** Les mesures que l'utilisateur dit avoir faites (« j'ai 0,25 V », « je mesure 12,4 volts »). */
export function mesuresDites(texte: string): ValeurSavoir[] {
  const out: ValeurSavoir[] = [];
  for (const m of texte.matchAll(/(?:j['’]ai(?: mesur[ée]| relev[ée]| trouv[ée])?|je (?:mesure|lis|trouve|releve|relève)|(?:ca|ça|il|le multim[eè]tre) (?:affiche|indique|donne))\s+([^.;!?]{1,40})/giu)) {
    for (const v of valeursDansTexte(m[1]!)) if (v.genre === 'mesure' && !out.some((x) => x.cle === v.cle)) out.push(v);
  }
  return out;
}
