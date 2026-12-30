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
import { looksLikeGoogleIntent } from '../google/intent.js';
import { looksLikeHealthIntent } from '../health/intent.js';
import { looksLikeImageIntent } from '../images/intent.js';
import { extractKnowledgeIntent } from '../knowledge/intent.js';
import { detectStockRequest } from '../market/stockIntent.js';
import { isCurrentTrackQuestion } from '../media/currentTrackIntent.js';
import { isMusicIntent } from '../media/playIntent.js';
import { extractSiteBlockIntent } from '../siteblock/intent.js';
import { looksLikeSpeakerScreenIntent } from '../speaker/screen.js';
import { extractYoutubeUrl } from '../youtube/url.js';
import { attendUneValeur, sorteAttendue, type SorteAttendue } from './attendu.js';
import { demandeValeurTechnique, MARQUEE, pieceElectronique } from './piece.js';
import type { DomaineSavoir } from './sources.js';
import type { Grandeur } from './valeurs.js';
import { sansAccents } from './verification.js';

/** Phrase pliée : minuscules, sans accents, apostrophes droites, espaces simples. */
function plier(texte: string): string {
  return sansAccents(texte).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------------------------------------
// Les sujets visés

const MOTS_DOMAINE: Record<DomaineSavoir, RegExp> = {
  voiture:
    /\b(?:voiture|bagnole|auto|vehicule|utilitaire|fourgon|camionnette|fusibles?|boite a fusibles|clim|climatisation|demarreur|alternateur|phares?|feux?|clignotants?|essuie-?glaces?|leve-?vitres?|vitres? electriques?|calculateur|obd2?|bougies?|prechauffage|injecteurs?|vanne egr|turbo|embrayage|freins?|plaquettes?|disques? de frein|airbags?|abs|esp\b|voyants?|tableau de bord|autoradio|allume-?cigare|klaxon|retroviseurs?|verrouillage centralise|centralisation|neiman|antidemarrage|courroie|distribution|jeu (?:aux |des |de )?soupapes?|vidange|liquide de refroidissement|radiateur|ventilateur moteur|pompe a essence|pompe a carburant|pompe a eau|filtre a particules|fap|adblue|pot d'echappement|echappement|carburant|gazole|sans plomb|pneus?|cric|chandelles?|attelage|faisceau|hybride|batterie de traction)\b/,
  electronique:
    /\b(?:resistances?|condensateurs?|diodes?|leds?|del\b|transistors?|mosfets?|regulateurs?|esp32(?:-[a-z0-9-]+)?|esp8266|arduino|raspberry|pico\b|stm32|gpio|broches?|brochage|pins?|pinout|i2c|i2s|spi\b|uart|pwm|adc\b|optocoupleurs?|pont en h|datasheet|fiche technique|breadboard|platine d'essai|soudure|fer a souder|multimetre|oscilloscope|alimentation|convertisseur|buck|boost|step-?down|step-?up|pull-?up|pull-?down|niveau logique|level shifter|capteurs?|ampli(?:ficateur)?|haut-?parleur|micro(?:phone)?\b|oled|ecran lcd|ecran tft|neopixel|ws2812|circuit imprime|pcb|composants?|montage|section de (?:fil|cable)|(?:fils?|cables?) (?:electriques?|de \d[\d,.]* ?mm\S*)|hc-?sr\d+|dht\d+|bme\d+|mpu-?\d+|lm\d{3,}|ne555|lipo|li-?ion|18650|lithium|accus?|piles?|secteur|230 ?v|tableau electrique|disjoncteur|relais|contacteur|interrupteur|potentiometre|bobine|inductance|quartz|microcontroleur|carte de developpement|firmware)\b/,
  robotique:
    /\b(?:robots?|rover|servos?|servomoteurs?|moteurs? pas a pas|pas a pas|stepper|nema ?\d+|moteurs? (?:cc|dc|brushless|a courant continu)|motoreducteurs?|reducteurs?|encodeurs?|drivers? (?:de )?moteur|l298n?|drv8825|a4988|tmc\d+|tb6612|charge utile|charge portee|bras (?:robot|articule)|chenilles?|roues? (?:motrices?|codeuses?)|couple|lidar|odometrie|pid\b)\b/,
  machines:
    /\b(?:imprimantes? 3d|imprimantes?|impressions? 3d|buses?|filaments?|pla\b|petg|abs\b|tpu|plateau|extrudeur|hotend|klipper|marlin|octoprint|slicer|trancheur|traceurs?|plotter|decoupe(?:use)?s?|cricut|silhouette cameo|lasers?|graveuses?|gravure|cnc|fraiseuses?|presse a chaud|sublimation|dtf\b|brodeuses?|plastifieuse|massicot|compresseur|perceuse|scie|ponceuse|machines?)\b/,
};

/** « Quelle buse pour de l'ABS ? » : le plastique, pas les freins. */
function sansAbsPlastique(t: string): string {
  return /\b(?:buses?|filaments?|bobines?|imprim\w*|impressions?|plateau|extrud\w*|hotend|plastiques?|pla|petg|tpu|3d)\b/.test(t) ? t.replace(/\babs\b/g, ' ') : t;
}

/**
 * Carte 04k — « pourquoi mon impression fait des fils entre les pièces » recevait une réponse inventée : le sujet n'était
 * reconnu qu'avec « 3D » ou « imprimante ». Un défaut de pièce imprimée, demandé en question. Où en est l'impression
 * (« en pause », « arrêtée ») n'en est pas un.
 */
const DEFAUT_IMPRESSION =
  /^(?:.{0,30} )?(?:pourquoi|comment (?:faire pour )?(?:eviter|empecher|corriger|regler)|d'ou (?:vient|viennent)).*(?:\b(?:warping|stringing|sous-extrusion)\b|(?:\b(?:mon|ma|mes|la|les|des|une) |\bl')(?:(?:premieres? )?couches?|impressions?|pieces?)\b(?! (?:que|de|du|des|d'))|\b(?:pla|petg|tpu)\b)/;
const SYMPTOME =
  /\b(?:(?:fait|font|laisse|laissent|a|ont|(?:est|sont) pleines?|eviter|empecher) (?:des|les|de|plein de|toujours des) (?:fils?|cheveux|filaments?|bavures?|trous?|bulles?|grumeaux)|des fils? (?:entre|partout)|gondol\w+|warping|stringing|sous-extrusion|(?:se )?(?:decoll\w+|delamin\w+|recourb\w+)|(?:ne|n') ?(?:colle|collent|accroche|accrochent|adhere|adherent) (?:pas|plus|jamais)|(?:couches?) (?:sont )?decalees?)\b/;
function defautImpression(t: string): boolean {
  return DEFAUT_IMPRESSION.test(t) && SYMPTOME.test(t);
}

/** Le sujet d'une question, ou `null` (hors des sujets visés). Le plus précis d'abord. */
export function domaineSavoir(texte: string): DomaineSavoir | null {
  const t = plier(texte);
  // « relais » et « moteur » existent partout : la voiture les prend si un mot de voiture est là.
  const voiture = MOTS_DOMAINE.voiture.test(sansAbsPlastique(t));
  const robotique = MOTS_DOMAINE.robotique.test(t);
  const machines = MOTS_DOMAINE.machines.test(t);
  const electronique = MOTS_DOMAINE.electronique.test(t);
  if (voiture) return 'voiture';
  if (robotique) return 'robotique';
  if (defautImpression(t)) return 'machines';
  // « machine » seul est faible : l'électronique passe devant si elle est nommée.
  if (machines && !(electronique && /\bmachines?\b/.test(t) && !/\bimprimante|filament|buse|traceur|laser|cnc|decoupe/.test(t))) return 'machines';
  return electronique || pieceElectronique(texte) ? 'electronique' : null;
}

// ---------------------------------------------------------------------------------------------
// La forme d'une question de savoir

const FORMES: readonly RegExp[] = [
  /\bcomment (?:ca |ça )?(?:marche|fonctionne)\b/,
  /\bcomment (?:on |je |faire pour |fait-on pour )?(?:branche[rs]?|cable[rs]?|teste[rs]?|verifie[rs]?|change[rs]?|remplace[rs]?|mesure[rs]?|regle[rs]?|calibre[rs]?|choisi[rst]?|alimente[rs]?|connecte[rs]?|soude[rs]?|demonte[rs]?|nettoie|nettoyer|purge[rs]?|debranche[rs]?|installe[rs]?|monte[rs]?|pose[rs]?|charge[rs]?|recharge[rs]?|utilise[rs]?|configure[rs]?|programme[rs]?|flashe[rs]?|imprime[rs]?|savoir si)\b/,
  /\bpourquoi\b.*\b(?:ne|n')\s?\S+(?: \S+)? (?:plus|pas)\b/,
  /\bpourquoi\b.*\b(?:chauffe|grille|saute|clignote|siffle|vibre|fume|cale|broute|fuit|bave|se decolle|se bouche|s'eteint|redemarre|reboote|plante)\b/,
  /\bquel(?:le)?s? (?:est |sont |serait )?(?:(?:le|la|les|l') ?)?(?:fusible|relais|tension|couple|courant|intensite|section|resistance|puissance|broche|pin|brochage|diametre|pression|temperature|capacite|calibre|type|reference|vitesse|frequence|consommation|autonomie|buse|filament|huile|ampoule|pile|batterie|cable|fil|moteur|driver|capteur|alimentation|difference|prix|voltage|amperage|charge|taille|dimension|protocole|debit|portee|jeu (?:aux |des |de )?soupapes?|disjoncteur|lame|condensateur|transistor|regulateur|servo|connecteur|quantite|volume|contenance|viscosite|indice|outil|materiau|logiciel|firmware|plateau|carte|composant|ecran|micro|ampli)/,
  // Une cause : ce qui arrive tout seul à une chose (« se vide », « perd de l'huile », « fait du bruit »).
  /\bpourquoi (?:est[- ]ce que )?(?:mon|ma|mes|le|la|les|l'|un|une|des) ?\S.*\b(?:s'(?:use|arrete|encrasse|emballe|allume)(?:nt)?|se (?:vide|remplit|remplissent|decharge|deregle|bloque|coupe|fissure|dechire|deforme|raye|tord|decale|coince|decolle|dechargent|bouchent|decollent|vident)|perd(?:ent)?|fait du bruit|font du bruit|grince|couine|patine|surchauffe|deborde|coule|gele|tremble|consomme trop|tire a (?:gauche|droite))\b/,
  // « Pourquoi mon extrudeur claque ? » : ce qui arrive à une chose à soi, d'un des sujets visés, quel que soit le verbe.
  /\bpourquoi (?:est[- ]ce que )?(?:mon|ma|mes) (?!.*\b(?:est|sont|etait|s'appelle|coute|plait|vaut)\b)\S+ \S+/,
  // Une grandeur que les pages techniques donnent, ou une limite.
  /\bquel(?:le)?s? (?:est |sont )?(?:(?:le|la|les) |l')?(?:epaisseur|profondeur|ecartement|rendement|densite|norme|espacement|garde au sol|rapport de reduction)\b/,
  /\bquel(?:le)?s? (?:est |sont )?(?:(?:le|la|les) |l')?(?:hauteur|longueur|largeur|distance|pente|serrage|poids|masse|usure|angle|inductance|impedance|regime)\b.*\b(?:minimale?s?|maximale?s?|minimum|maximum|legale?s?|recommandee?s?|conseillee?s?)\b/,
  // Ce qui se compte dans une fiche technique ; « combien de rappels », « de kilomètres », « de pièces » parlent de ses affaires.
  /\bcombien d(?:e |')(?:broches?|pins?|gpio|pas|micro-?(?:steps?|pas)|dents|volts?|amperes?|watts?|ohms?|bits?|canaux|sorties|entrees|ports?|poles?|phases?|bornes?|cellules?|cylindres?|soupapes?|bougies?|injecteurs?|leds?|servos?|moteurs?|tours|chevaux|vitesses|newtons?|bars?|degres|litres?|huile)\b(?: \S+){0,5} (?:a|ont|fait|font|faut|supporte(?:nt)?|contient|compte|possede)\b/,
  /\ba quoi (?:ca |ça )?sert\b|\bsert a quoi\b|\b(?:fusibles?|relais|broches?|pins?)\b.*\bc'est (?:lequel|laquelle)\b/,
  /\bc'est quoi\b|\bqu'est[- ]ce qu(?:e |')(?:c'est|un|une|le|la|l)\b/,
  /\bcombien (?:(?:ca |ça )?coute(?:nt)?|vaut|valent|(?:ca |ça )?consomme|de (?:volts?|amperes?|watts?|ohms?|temps|couple|broches?)|d'(?:amperes?|ohms?))\b|\b(?:quel est le |a quel )prix\b|\bprix d(?:e |'|u |es )/,
  /\best[- ]ce que (?:ca |ça )existe\b|\b(?:ca |ça )existe\b|\bexiste-t-il\b|\best[- ]ce qu'il existe\b|\by a-t-il\b|\bil existe\b.*\?/,
  /\b(?:quelle (?:est la )?)?difference entre\b/,
  /\bou (?:est|se trouve|se situe|sont|se trouvent|poser|placer|mettre|brancher|trouver)\b/,
  /\best[- ]ce (?:que je peux|qu'on peut|que c'est normal|normal|que c'est grave|grave|que ca craint|dangereux|que c'est dangereux)\b|\b(?:peut-on|puis-je|on peut|je peux)\b.*\?/,
  /\b(?:ne (?:marche|fonctionne|demarre|s'allume|charge|chauffe|tourne|repond) (?:plus|pas))\b/,
  /\bbrochage\b|\bpinout\b|\b(?:consomme|coute|pese)(?:nt)? combien\b/,
  /\b(?:chauffe|grille|saute|clignote|siffle|vibre|fume|cale|se decolle|se bouche|s'eteint|redemarre|plante)\b.*\bpourquoi\b/,
];

/** La vie de tous les jours : où est rangée une chose à soi, une note, une liste, le Wi-Fi, un film, la cuisine. */
const PAS_DU_SAVOIR =
  /\bcombien de temps (?:a|va|dure|durera|prend|prendra|reste|il reste)\b.*\bimpressions? 3d\b|\bcombien d(?:e |')\S+(?: (?!si |quand )\S+)? (?:est-ce que )?(?:j'ai|on a|as-tu|tu as)\b|\bcombien\b.*\b(?:il (?:me |nous |t')?reste|reste-t-il)\b|\bcombien de (?:couches?|filaments?|temps)\b.*\b(?:a|fait|utilise|consomme) (?:l'|mon |ma |cette )imprimante\b|\bcombien de filaments?\b.*\b(?:la|ma|cette) piece\b|\b(?:sur|dans|de) (?:la|ma|cette) piece\W*$|\bpourquoi (?:le|mon) micro\b|\bimpressions? 3d\b.*\b(?:reste|finie?|terminee?|avance|en est|en cours)\b|\b(?:reste|finie?|terminee?|avance|en est)\b.*\bimpressions? 3d\b|\bou (?:est[- ]ce que )?j'ai (?:mis|range|laisse|pose|gare|perdu)\b|\bgaree?\b|\bou (?:est|sont) (?:la |le |les |ma |mon |mes )?(?:facture|carte grise|papiers|cles?)\b|\b(?:dicter|une note|(?:a|dans|sur) (?:la|ma) liste)\b|\bimprimante\b.*\bwi-?fi\b|\b(?:une|quelle|la) serie (?:tele|sur|qui|avec)\b|\b(?:chansons?|livres?|romans?|recettes?)\b|\b(?:un|quel|comme) film\b(?! (?:fep|pfa|chauffant|polyimide|kapton|protecteur|adhesif))|\bmachine a (?:cafe|laver|coudre|pain)\b|\blave-(?:linge|vaisselle)\b|\bcouples? (?:le |les )?(?:plus )?(?:celebres?|connus?|maries?|mythiques?|amoureux|star)\b|\bcouple\b.*\b(?:cinema|celebrites|acteurs)\b|\b(?:temperature|etat) (?:actuelle? )?(?:du plateau |de la buse )?(?:de |sur )(?:l'|mon |ma |cette )imprimante(?: 3d)?\W*$/;

/** Un trajet, un lavage, une course : la voiture y sert, la question ne porte pas sur elle. */
const COMBIEN_DE_ROUTE = /\b(?:combien de (?:temps|kilometres|km|route)|quelle (?:distance|duree)|quel (?:trajet|itineraire))\b/;
const VERS_QUELQUE_PART = /\b(?:pour|avant d[e']|a|met) ?(?:aller|rentrer|arriver|partir|rejoindre|venir|retourner)\b/;
const EN_ROUTE = /\b(?:en (?:voiture|auto|bagnole|caisse|camion|moto)|de route|(?:de|du|le) trajet)\b/;
const DE_LA_TECHNIQUE = /\b(?:(?:re)?charger?|bornes?|electriques?|vidange|prechauffage|freinage|freins?|autonomie|batterie|moteur|huile|pneus?|consomm\w*)\b/;
const LAVER = /\bcombien de temps\b.*\b(?:laver|nettoyer|garer|louer|vendre|acheter|assurer|immatriculer) (?:la |ma |sa |une |cette |notre |l')?(?:voiture|auto|bagnole|caisse|vehicule|camion|moto)\b/;
const estUnTrajet = (t: string): boolean => LAVER.test(t) || (COMBIEN_DE_ROUTE.test(t) && (VERS_QUELQUE_PART.test(t) || (EN_ROUTE.test(t) && !DE_LA_TECHNIQUE.test(t))));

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
    ['courant de charge', 'courant de charge'],
    ['courant de sortie', 'courant de sortie'],
    ['courant de drain', 'courant de drain'],
    ['courant de collecteur', 'courant de collecteur'],
    ['tension de sortie', 'tension de sortie'],
    ['tension de seuil', 'tension de seuil'],
    ['plage de temperature', 'plage de température'],
    ['tour complet', 'tour complet'],
    ['roue libre', 'roue libre'],
    ['pas a pas', 'pas à pas'],
    ['angle de pas', 'angle de pas'],
    ['memoire flash', 'mémoire flash'],
    ['memoire vive', 'mémoire vive'],
    ['quel pas', 'pas'],
    ['diametre interieur', 'diamètre intérieur'],
    ['diametre exterieur', 'diamètre extérieur'],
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
  const sujet = domaineSavoir(brut) !== null || nommeLaFiche(t, contexte.nomsDeLaFiche ?? []);
  const valeur = demandeValeurTechnique(brut, sujet);
  if (!valeur && !(sujet && (defautImpression(t) || FORMES.some((f) => f.test(t))))) return false;
  if (PAS_DU_SAVOIR.test(t) || estUnTrajet(t) || AFFAIRE_DU_PC.test(t) || AFFAIRE_DE_JARVIS.test(t)) return false;

  // Ce que d'autres règles de Jarvis prennent déjà : elles gardent la main.
  const now = contexte.now ?? new Date();
  if (clockReply(brut, now) !== null) return false;
  if (solveArithmetic(brut) !== null) return false;
  if (detectStockRequest(brut) !== null) return false;
  if (isMusicIntent(brut) || isCurrentTrackQuestion(brut)) return false;
  if (looksLikeGoogleIntent(brut)) return false;
  if (extractSiteBlockIntent(brut) !== null) return false;
  if (extractKnowledgeIntent(brut) !== null) return false;
  if (looksLikeImageIntent(brut)) return false;
  if (looksLikeHealthIntent(brut) || looksLikeSpeakerScreenIntent(brut)) return false;
  if (extractYoutubeUrl(brut) !== null) return false;
  if (pourAtelier(brut, [])) return false;
  if (EXPRESS_RULES.some((regle) => expressRuleMatches(regle, brut))) return false;
  // L'actualité reste à la recherche d'actualité, sauf un prix ou une nouveauté d'un sujet visé.
  const actuel = detectCurrentInfoIntent(brut, now);
  // « Il fait combien de pas, le NEMA 17 ? », « quelle plage de température mesure un DHT22 ? » : pas la météo.
  const pasLaMeteo = valeur && actuel?.kind === 'weather' && /^(?:electronique|robotique)$/.test(domaineSavoir(brut) ?? '') && !/\b(?:dehors|demain|aujourd'hui|meteo|exterieure?|ce (?:matin|soir))\b/.test(t);
  if (actuel !== null && !pasLaMeteo && !(PRIX.test(t) || NOUVEAUTE.test(t) || (valeur && MARQUEE.test(t)))) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Les requêtes

/** Français → anglais, pour les fiches techniques (presque toutes en anglais). */
export const EN_ANGLAIS: Record<string, string> = {
  tension: 'voltage', courant: 'current', intensite: 'current', broche: 'pin', broches: 'pins', brochage: 'pinout', couple: 'torque',
  resistance: 'resistor', alimentation: 'power supply', moteur: 'motor', moteurs: 'motors', capteur: 'sensor', relais: 'relay',
  fusible: 'fuse', condensateur: 'capacitor', regulateur: 'regulator', carte: 'board', ecran: 'display', vitesse: 'speed', charge: 'load',
  batterie: 'battery', consommation: 'power consumption', puissance: 'power', frequence: 'frequency', temperature: 'temperature',
  roue: 'wheel', roues: 'wheels', reducteur: 'gearbox', servomoteur: 'servo', maximum: 'maximum', maximale: 'maximum', minimum: 'minimum',
  entree: 'input', sortie: 'output', masse: 'ground', buse: 'nozzle', plateau: 'bed', prix: 'price', dimensions: 'dimensions',
  poids: 'weight', diametre: 'diameter', pas: 'stepper', amplificateur: 'amplifier', microphone: 'microphone', 'haut-parleur': 'speaker',
  cable: 'wire', fil: 'wire', section: 'gauge', autonomie: 'battery life', portee: 'range', robot: 'robot', nouveautes: 'new', nouveaute: 'new',
  'pont en h': 'H-bridge', 'pas a pas': 'stepper', 'moteur pas a pas': 'stepper motor', 'roue libre': 'flyback', 'diode de roue libre': 'flyback diode',
  'courant de charge': 'charging current', 'courant de sortie': 'output current', 'courant de drain': 'drain current', 'courant de collecteur': 'collector current',
  'tension de sortie': 'output voltage', 'tension de seuil': 'threshold voltage', 'plage de temperature': 'temperature range',
  'niveau logique': 'logic level', 'charge utile': 'payload', 'condensateur de decouplage': 'decoupling capacitor', 'tour complet': 'continuous rotation',
  'presse a chaud': 'heat press', 'imprimante 3d': '3D printer', 'traceur de decoupe': 'cutting plotter', encodeur: 'encoder', driver: 'driver',
  roulement: 'bearing', roulements: 'bearing', tarauder: 'tap drill size', taraudage: 'tap drill size', filetage: 'thread', perce: 'drill', percer: 'drill', percage: 'drill',
  'angle de pas': 'step angle', 'diametre interieur': 'inner diameter', 'diametre exterieur': 'outer diameter', 'memoire flash': 'flash memory', 'memoire vive': 'SRAM', memoire: 'memory', densite: 'density', ramollit: 'glass transition temperature',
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
  { sujet: '230 V', motif: /\b(?:230|220|240) ?v(?:olts?)?\b|\bsecteur\b|\btableau electrique\b|\bdisjoncteurs?\b|\bprises? (?:murales?|de courant|electriques?)\b|^(?!.*\b(?:voiture|vehicule|remorque|attelage|diagnostic|obd2?|allume-?cigare|feux?|arduino|esp\w*|raspberry|gpio|usb|jack|rj ?\d*|casque|robot|(?:5|9|12|24) ?v(?:olts?)?|d'air|en main)\b).*\b(?:prises?|interrupteurs?)\b|\bmicro-?ondes?\b|\bdifferentiel\b|\bcompteur electrique\b/, avertissement: 'Attention : le 230 V peut tuer. Courant coupé au disjoncteur et vérifié avant de toucher, ou un électricien.' },
  { sujet: 'batterie au lithium', motif: /\blithium\b|\blipo\b|\bli-?ion\b|\b18650\b|\b21700\b|\blifepo4?\b/, avertissement: 'Attention : une batterie au lithium mal chargée, percée ou en court-circuit peut prendre feu.' },
  { sujet: 'freins', motif: /\bfreins?\b|\bfreinage\b|\bplaquettes?\b|\betriers?\b|\bliquide de frein\b|\bmaitre-?cylindre\b|\babs\b/, avertissement: 'Attention : les freins engagent ta sécurité. Dans le doute, fais vérifier le travail par un professionnel.' },
  { sujet: 'carburant', motif: /\bcarburant\b|\bessence\b|\bgazole\b|\bdiesel\b|\bsans plomb\b|\breservoir\b|\bpompe a (?:essence|carburant)\b|\bdurites? (?:d'essence|de carburant)\b|\brampe d'injection\b/, avertissement: 'Attention : le carburant s’enflamme facilement. Moteur froid, pas d’étincelle, endroit aéré.' },
  { sujet: 'gaz', motif: /\bgaz\b|\bgpl\b|\bbutane\b|\bpropane\b|\bfluide frigorigene\b|\brecharge(?:r)? (?:la |de )?clim/, avertissement: 'Attention : le gaz (GPL, bouteille, fluide de climatisation) demande un professionnel équipé.' },
  { sujet: 'levage', motif: /\bcric\b|\bchandelles?\b|\bpont elevateur\b|\b(?:lever|soulever|monter) (?:la|ma|une) (?:voiture|bagnole|auto)\b|\bsous la voiture\b|\blevage\b/, avertissement: 'Attention : ne te glisse jamais sous une voiture tenue par le cric seul. Chandelles sur un sol dur et plat.' },
];

/** Le sujet dangereux d'une question, avec sa phrase d'avertissement ; `null` : aucun. */
export function sujetDangereux(texte: string): SujetDangereux | null {
  const t = sansAbsPlastique(plier(texte));
  const d = DANGERS.find((x) => x.motif.test(t));
  return d ? { sujet: d.sujet, avertissement: d.avertissement } : null;
}

/** Les sujets de la liste (pour les essais et le rapport). */
export const SUJETS_DANGEREUX: readonly string[] = DANGERS.map((d) => d.sujet);
