/**
 * Les demandes évidentes sur l'imprimante 3D (outils manquants, lot 4, 25 décembre 2026). Pur, par
 * règles, sans modèle. Sert trois fois : l'ordre direct (`directOrders.ts`), le choix de l'équipe
 * (`orchestra.ts`) et les outils eux-mêmes (`tools/equipes/imprimante.ts`).
 *
 * L'atelier 3D passe toujours avant (`session.ts`) : « imprime-la », « lance l'impression » avec une
 * pièce à l'écran, « le plateau est vide, lance la suivante » restent à lui. « Imprime ce document »
 * n'est pas cette imprimante-là. Phrases pour et contre dans `demande.test.ts`.
 */
import { readSaid, whole, type Said } from '../agent/said.js';
import { foldRequest } from '../agent/teamIntents.js';
import type { PrinterFocus } from './etat.js';

export const PRINTER_STATE_TOOL = 'imprimante_etat';
export const PRINTER_FILES_TOOL = 'imprimante_fichiers';
export const PRINTER_START_TOOL = 'imprimante_lancer';
export const PRINTER_PAUSE_TOOL = 'imprimante_pause';
export const PRINTER_RESUME_TOOL = 'imprimante_reprendre';
export const PRINTER_CANCEL_TOOL = 'imprimante_annuler';
export const PRINTER_PHOTO_TOOL = 'imprimante_photo';

/** « l'impression », et ce que la dictée écrit : « limpression », « l'empression ». */
const PRINT = '(?:(?:l |mon |une |cette |ton |notre )?(?:im?pres+ions?|em?pres+ions?|limpres+ions?)(?: (?:en cours|3 ?d|trois d|actuelle|du moment))?)';
/** « l'imprimante 3D », « limprimante », « l'imprimente ». */
const PRINTER = '(?:(?:l |mon |ma |cette |notre )?(?:im?prim(?:ante?|entes?|antes|mante)|limprim(?:ante?|ente))(?: (?:3 ?d|trois d|en 3 ?d))?)';
const IT = `(?:${PRINT}|${PRINTER})`;
const OF = '(?:de |du |d |sur |pour |a |dans |avec |avant la fin de |a la fin de )';
const PART = '(?:(?:la |ma |cette )?piece (?:en cours|qui s imprime|en train de s imprimer))';

const TIME = [
  `(?:il |i |y )?(?:me |nous )?(?:reste|rest|restes?)(?: t il)?(?: encore)? (?:combien|quoi)(?: de (?:temps|minutes|heures?))?(?: encore)?(?: ${OF}${IT})?`,
  `(?:combien de temps|combien|quel temps)(?: est ce qu| qu)?(?: (?:il |y )?(?:me |nous )?reste(?: t il)?| encore)?(?: encore)?(?: a (?:attendre|imprimer))? ${OF}${IT}`,
  `${IT} (?:(?:se |sera |est )?(?:finit|fini|finie|finira|termine|terminee|prete)|en a|il reste|reste|dure)(?: encore)? (?:quand|a quelle heure|dans combien de temps|pour combien de temps|combien de temps|combien)`,
  `(?:quand|a quelle heure|dans combien de temps)(?: est ce qu| qu)?(?: (?:e|est|sera|elle))?(?: (?:se )?(?:finit|finie?|finira|termine|terminee|prete))? ${IT}(?: (?:(?:se |sera |est |sera t elle )?(?:finit|finie?|finira|termine|terminee|prete)))?`,
  `(?:on |ca )?en a pour combien de temps ${OF}${IT}`,
];
const STATE = [
  `(?:ou|on|ouh|hou) (?:en )?(?:est|et|ai|es) (?:on )?(?:avec )?${IT}`,
  `(?:elle |il )?en est ou (?:avec )?${IT}`,
  `${IT} (?:elle )?(?:en )?est (?:elle )?(?:rendue )?(?:ou|a combien|a quel pourcentage)`,
  `${IT} (?:elle )?en est ou`,
  `(?:comment|ca) (?:avance|va|se passe|ca (?:avance|va|se passe)) ${IT}`,
  `comment (?:se )?(?:porte|passe) ${IT}`,
  `${IT} (?:ca |elle )?(?:avance|se passe bien|va bien)(?: bien)?`,
  `(?:donne moi |dis moi |c est quoi |quel est )?(?:l |le |la )?(?:etat|avancement|statut|progression|pourcentage) ${OF}${IT}`,
  `(?:est ce qu |est ce que )?${IT} (?:elle )?(?:est |a |s est )?(?:elle )?(?:deja |bien |toujours |encore )?(?:finie?|terminee?|prete|allumee?|eteinte?|libre|occupee|arretee|en (?:marche|route|pause))`,
  `(?:est ce qu |est ce que )?${IT} (?:elle )?imprime(?: t elle)?(?: (?:toujours|encore|quelque chose|un truc|quoi|en ce moment))?`,
  `(?:est ce que |est ce qu )?(?:ca|elle) imprime (?:toujours|encore)`,
  `${IT} (?:elle )?fait quoi(?: en ce moment)?|(?:qu est ce qu|que fait|que) (?:elle |il )?(?:fait |imprime )?${PRINTER}(?: en ce moment)?`,
];
const HEAT_NOW = [
  `(?:c est quoi |quelle est |donne moi |dis moi )?(?:la |les )?temperatures? (?:de |du |des |d |sur )(?:la )?(?:buse|plateau|lit|lit chauffant|bed|${PRINTER})(?: de ${PRINTER})?`,
  `(?:a )?(?:quelle temperature|combien de degres) (?:fait |est |il fait |a )?(?:la |le |sur le |dans la )?(?:buse|plateau|lit chauffant|${PRINTER})(?: de ${PRINTER})?`,
  `(?:la buse|le plateau|le lit chauffant|${PRINTER}) (?:elle |il )?(?:est|fait) (?:a )?(?:quelle temperature|combien(?: de degres)?|encore chaud(?:e)?|chaud(?:e)?|froid(?:e)?)`,
  `(?:a combien|combien) (?:est|fait|sont) (?:la buse|le plateau|le lit chauffant)`,
];

/** « mé limpression en pose » : la dictée ou une frappe rapide ; toute la phrase doit être comprise. */
const VERB_PUT = '(?:mets|met|mettre|mes|mais|me|passe|passer|place)';
const PAUSE = [
  `${VERB_PUT}(?: moi)?(?: moi)? ${IT} (?:en|sur) (?:mode )?(?:pause|pose|poses|pauses)`,
  `${VERB_PUT} en (?:pause|pose) ${IT}`,
  `(?:fais |faire |mets |met )?(?:une |la )?(?:pause|pose) (?:de |a |sur |dans |pour |d )?${IT}`,
  `(?:suspends?|suspendre|interromps?) ${IT}`,
  `(?:arrete|stoppe|stop) ${IT} (?:un moment|un instant|une minute|deux minutes|le temps que .+)`,
];
const RESUME = [
  `(?:reprends?|reprendre|repren|reprend moi|continue|continuer|poursuis|poursuivre) ${IT}`,
  `(?:remets?|relance|redemarre) ${IT} (?:en (?:route|marche)|qui est en pause|en pause)`,
  `(?:enleve|sors|retire) (?:la pause (?:de|sur) )?${IT}(?: de (?:la )?pause)?`,
  `fais reprendre ${IT}`,
];
const CANCEL = [`(?:annule[rz]?|annules|stoppe[rz]?|stop|arrete[rz]?|arretes|abandonne[rz]?|coupe[rz]?|termine) ${PRINT}`, `(?:arrete[rz]?|stoppe[rz]?|stop) ${PRINTER}`];

const FILES = [
  `(?:quels?|quelle|liste(?: moi)?|montre(?: moi)?|donne(?: moi)?|dis moi|affiche|c est quoi|qu est ce qu|qu est ce que|il y a quoi|y a quoi)(?: (?:il )?y a| sont)?(?: (?:quels|comme))?(?: (?:les |des |mes |la liste des )?(?:derniers )?(?:fichiers?|fichie[sz]?|pieces|gcodes?|modeles))?(?: (?:il y a|y a t il|y a|sont|que j ai|j ai|qui sont|disponibles?|deja))* (?:sur|dans|de|d) ${PRINTER}`,
  `(?:les |la liste des )?(?:fichiers?|fichie[sz]?|gcodes?) (?:qui sont |deja )?(?:sur|dans|de|d) ${PRINTER}`,
];

const SHOW = '(?:montre|montrer|fais voir|affiche|afficher|envoie|envoyer|prends|prendre|prend|fais|fait|fai|fe|faire|donne|donner|je veux voir|je peux voir|jette un oeil (?:a|sur))';
const TO_ME = '(?: moi)?(?: moi)?';
const WHERE = '(?: (?:sur|a|vers) (?:mon |le |l )?(?:telephone|telefone|tel|iphone|portable|mobile|pc|ecran))?';
const PHOTO = [
  `(?:me )?${SHOW}${TO_ME} (?:une |la )?(?:photo|foto|image|capture|vue) (?:de |d |du )(?:la camera (?:de )?)?(?:${IT}|${PART}|plateau)${WHERE}`,
  `(?:me )?${SHOW}${TO_ME} (?:la )?(?:camera|webcam|cam) (?:de |d )?${IT}${WHERE}`,
  `(?:me )?(?:montre|montrer|fais voir|affiche|je veux voir|je peux voir|jette un oeil (?:a|sur))${TO_ME} (?:${IT}|${PART}|ou en est ${IT})${WHERE}`,
  `(?:une )?(?:photo|foto) (?:de |d )${IT}${WHERE}`,
];

/** Une lecture de l'imprimante, dite sans rien d'autre. */
const any = (patterns: readonly string[]): RegExp => whole(patterns.join('|'));
const TIME_ASKED = any(TIME);
const STATE_ASKED = any(STATE);
const HEAT_ASKED = any(HEAT_NOW);
const PAUSE_ASKED = any(PAUSE);
const RESUME_ASKED = any(RESUME);
const CANCEL_ASKED = any(CANCEL);
const FILES_ASKED = any(FILES);
const PHOTO_ASKED = any(PHOTO);
const PIECE_THEN_PHOTO = whole(`(?:(?:ok|et|bon) )*(?:${IT}|la piece (?:en cours|qui s imprime)) (?:tu peux )?${SHOW}${TO_ME} (?:en )?(?:une |la )?(?:photo|foto|image)`);
/** « il reste combien de temps ? » sans dire de quoi : pas à cette règle. */
const NAMES_IT = new RegExp(`(?:^| )(?:${IT}|buse|plateau|lit chauffant|${PART}|imprime)(?: |$)`, 'u');

/** « Relance la dernière impression », « réimprime le dernier fichier ». */
const LAST_AGAIN = whole(
  `(?:relance[rz]?|refais|refaire|recommence[rz]?|reimprime[rz]?|lance|imprime) (?:moi )?(?:encore )?(?:(?:la |le )?(?:meme|derniere?|precedente?) (?:impression|fichier|piece|gcode)(?: sur ${PRINTER})?|la meme chose sur ${PRINTER})`,
);
const LAUNCH = '(?:lance|lancer|lances|imprime|imprimer|imprimes|demarre|demarrer|relance|relancer|reimprime|reimprimer|envoie|tire)';
/** « le fichier X sur l'imprimante », « l'impression du fichier X », « X.gcode ». */
const START = new RegExp(
  `^${LAUNCH} (?:moi )?(?:(${PRINT}) (?:du |de la |de l |de |d |des )?)?((?:le |la |l |ce |cette )?(?:fichier|fichie[sz]?|gcode|g code|piece) )?((?:le |la |l )?.+?)( point gcode| gcode| g code)?( (?:sur|avec|a|dans) ${PRINTER})?$`,
  'u',
);
const NOT_A_FILE_NAME = /^(?:l |le |la |les )?(?:im?pres+ions?|suivante?|version \w+|ca|cela|ce|cette|tout|une?|des?|en|sur|encore|maintenant|imprimante|fichier|piece|document|page|pages|mail|photo|image|feuille|recette|billets?|facture|pdf)(?: |$)/u;
/** Un document, une photo : pour une imprimante à papier. */
const PAPER = /(?:^| )(?:documents?|pages?|mails?|photos?|images?|feuilles?|recettes?|billets?|factures?|devis|contrats?|cv|papiers?|couleur|recto|verso|pdf|docx?|word|excel|jpe?g|png|a4|exemplaires?|copies)(?: |$)/u;

export interface PrinterAsk {
  tool: string;
  arguments: Record<string, unknown>;
}

/** Ce que la question veut savoir : tout, le temps restant ou les températures. */
export function printerFocus(request: string): PrinterFocus {
  const text = foldRequest(request).replace(/[^a-z0-9]+/gu, ' ').trim();
  if (/(?:^| )(?:temperatures?|degres|buse|chaude?|froide?)(?: |$)/u.test(text)) return 'temperatures';
  return /(?:^| )(?:combien de (?:temps|minutes|heures?)|quand|reste|a quelle heure)(?: |$)/u.test(text) ? 'temps' : 'tout';
}

/** Une question sur l'imprimante, entière : son état, ses fichiers, une photo. */
function reading(plain: string): PrinterAsk | null {
  // « Et la pièce en cours, montre-moi une photo » (tâche 04d).
  if (PIECE_THEN_PHOTO.test(plain)) return { tool: PRINTER_PHOTO_TOOL, arguments: {} };
  if (!NAMES_IT.test(plain)) return null;
  // La photo d'abord : « montre-moi où en est l'impression » veut une image.
  if (PHOTO_ASKED.test(plain)) return { tool: PRINTER_PHOTO_TOOL, arguments: / (?:telephone|telefone|tel|iphone|portable|mobile)$/u.test(plain) ? { ou: 'telephone' } : {} };
  if (TIME_ASKED.test(plain) || STATE_ASKED.test(plain) || HEAT_ASKED.test(plain)) return { tool: PRINTER_STATE_TOOL, arguments: {} };
  return FILES_ASKED.test(plain) ? { tool: PRINTER_FILES_TOOL, arguments: {} } : null;
}

function starting(said: Said): PrinterAsk | null {
  const { plain } = said;
  if (LAST_AGAIN.test(plain)) return { tool: PRINTER_START_TOOL, arguments: { fichier: 'dernier' } };
  const match = START.exec(plain);
  if (!match) return null;
  const [, print, file, name = '', ending, on] = match;
  const typed = /\.\s?(?:gcode|gco)\b/iu.test(said.original);
  // Sans « .gcode », sans l'imprimante et sans « l'impression de » : ce peut être un programme, une pièce, un papier.
  if (!(ending || typed || (file && (print || on)) || (print && on))) return null;
  if (!name.trim() || NOT_A_FILE_NAME.test(name) || PAPER.test(name) || name.split(' ').length > 8) return null;
  const at = plain.indexOf(name, plain.length - (name.length + (ending?.length ?? 0) + (on?.length ?? 0)));
  const spoken = said.from(at, at + name.length).trim();
  return spoken ? { tool: PRINTER_START_TOOL, arguments: { fichier: spoken } } : null;
}

/**
 * L'ordre ou la question, complet et sans ambiguïté ; `null` : au modèle de l'équipe, ou à personne ici.
 * Lancer, reprendre et annuler montrent leur carte : la règle n'enlève aucun accord.
 */
export function printerOrder(said: Said): PrinterAsk | null {
  const { plain } = said;
  if (plain.length > 160) return null;
  if (PAUSE_ASKED.test(plain)) return { tool: PRINTER_PAUSE_TOOL, arguments: {} };
  if (RESUME_ASKED.test(plain)) return { tool: PRINTER_RESUME_TOOL, arguments: {} };
  if (CANCEL_ASKED.test(plain)) return { tool: PRINTER_CANCEL_TOOL, arguments: {} };
  return reading(plain) ?? starting(said);
}

/* ------------------------------------------------------------------ */
/* L'équipe                                                            */
/* ------------------------------------------------------------------ */

const TALKS_3D = /\b(?:l'|mon |une |ma |cette )?(?:imprimante|imprimente|limprimante)s?\b|\bimpression 3 ?d\b|\bg-?code\b|\bklipper\b|\b(?:mainsail|moonraker)\b/u;
const ACTS_ON_IT = /\b(?:pause|pose|repren[dsz]*|reprendre|continue|ann?ule[rz]?|arr?ete[rz]?|stoppe|l[ae]nce[rz]?|relance[rz]?|imprime|avance|avancement|reste|temps|finie?|terminee?|temperatures?|chauffe|buse|plateau|fichiers?|fichie[sz]?|ph?oto|foto|camera|montre|etat|ou en est|en est ou|allumee?|eteinte?|libre|occupee)\b/u;
const PRINT_NOW = /\b(?:l'|cette |mon )(?:impression|empression)\b|\blimpression\b/u;
/** Une impression (idée), une imprimante à papier, un achat, une explication : autre chose. */
const OTHER_PRINTER =
  /\b(?:j'ai l'impression|donne l'impression|l'impression (?:que|qu'|d'avoir|d'etre)|premiere impression|ton impression|bonne impression|mauvaise impression|cartouches?|encre|papier|jet d'encre|laser|documents?|pages?|scanner|pdf|recto|acheter|achat|prix|coute|quelle imprimante|meilleure imprimante|compare|marque|c'est quoi|comment (?:marche|fonctionne|ca marche)|explique|pourquoi|tutos?|tutoriels?|videos?|sur (?:internet|le web|google|youtube)|comment (?:nettoyer|changer|remplacer|regler|calibrer|deboucher|entretenir|reparer|demonter|faire))\b/u;

/** Vrai : la demande va à l'équipe Imprimante sans demander au cerveau (le modèle choisit l'outil). */
export function looksLikePrinterIntent(text: string): boolean {
  const folded = foldRequest(text);
  if (folded.length > 200) return false;
  if (printerOrder(readSaid(text))) return true;
  if (OTHER_PRINTER.test(folded)) return false;
  return (TALKS_3D.test(folded) || PRINT_NOW.test(folded)) && ACTS_ON_IT.test(folded);
}

const ASKS_STATE = /\b(?:en est (?:ou|elle|on)|ou en est|avance|avancement|reste|combien|quelle temperature|temperatures?|degres|fini(?:e|t)?|terminee?|prete|toujours|encore|chaude?|froide?|allumee?|eteinte?|occupee|libre|etat)\b/u;
const GIVES_AN_ORDER = /\b(?:pause|pose|repren[dsz]*|reprendre|continue|ann?ule[rz]?|arr?ete[rz]?|stoppe|l[ae]nce[rz]?|relance[rz]?|coupe|eteins|allume|mets|met|imprime[rz]?(?= (?:le|la|les|un|une|ce|cette))|fichiers?|fichie[sz]?|ph?oto|foto|camera|previens|dis moi quand|quand (?:c'est|elle|ca))\b/u;

/**
 * Une question sur ce que fait l'imprimante, même mal dite : l'état est lu avant que le modèle réponde
 * (`forcedReads.ts`), et un avancement donné sans l'avoir lu est arrêté (`claimGuard.ts`).
 */
export function asksPrinterState(text: string): boolean {
  if (printerOrder(readSaid(text))?.tool === PRINTER_STATE_TOOL) return true;
  const folded = foldRequest(text);
  return looksLikePrinterIntent(text) && ASKS_STATE.test(folded) && !GIVES_AN_ORDER.test(folded);
}

/**
 * Un ordre pour l'imprimante, même mal dit : « L'impression est en pause » sans l'outil n'est alors pas vrai
 * (mesure du 25 décembre 2026, « mé limpression en pose » ; `claimGuard.ts`).
 */
export function asksPrinterAction(text: string): boolean {
  if (printerOrder(readSaid(text))?.tool === PRINTER_FILES_TOOL) return false;
  return looksLikePrinterIntent(text) && !asksPrinterState(text) && GIVES_AN_ORDER.test(foldRequest(text));
}

/* ------------------------------------------------------------------ */
/* Ce que Jarvis ne fait pas sur l'imprimante                           */
/* ------------------------------------------------------------------ */

const HOT = '(?:la buse|le plateau|buse|plateau|le lit chauffant|le lit)';
const HEATS = new RegExp(
  `^(?:(?:pre ?chauffe[rz]?|chauffe[rz]?|fais (?:pre ?)?chauffer|coupe[rz]? la chauffe (?:de |du )|refroidis) (?:moi )?(?:la |le )?(?:${HOT}|${PRINTER})(?: .*)?|` +
    `(?:mets|met|regle|monte|baisse|passe|augmente) (?:moi )?(?:la temperature (?:de |du |d )?(?:la )?(?:buse|plateau|lit|${PRINTER})(?: .*)?|${HOT} a (?:\\d+|cent|cinquante|soixante|deux cent).*))$`,
  'u',
);
const POWERS = whole(`(?:allume[rz]?|rallume[rz]?|eteins|eteindre|eteint|redemarre[rz]?|demarre[rz]?|debranche|reinitialise) (?:moi )?(?:${PRINTER}|klipper|la carte de ${PRINTER})`);

export const PRINTER_CANNOT_HEAT = 'Je ne règle pas les températures de l’imprimante : je peux seulement les lire. Rien n’a changé.';
export const PRINTER_CANNOT_POWER = 'Je n’allume, n’éteins et ne redémarre pas l’imprimante : je n’ai rien fait. Je peux lire son état, lancer, mettre en pause ou annuler une impression.';

/** « Chauffe le plateau à 60 », « éteins l'imprimante » : dit tout de suite, sans modèle. `null` : autre chose. */
export function printerCannot(plain: string): string | null {
  if (POWERS.test(plain)) return PRINTER_CANNOT_POWER;
  return HEATS.test(plain) ? PRINTER_CANNOT_HEAT : null;
}
