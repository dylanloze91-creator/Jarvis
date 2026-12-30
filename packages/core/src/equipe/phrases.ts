/**
 * Piloter l'équipe en parlant à Jarvis (carte 11a) : lire la phrase. Pur, par règles, avant tout modèle.
 *
 * La phrase est lue en entier, jamais par un mot trouvé dedans : « l'équipe de France », « mon équipe au boulot » ou
 * « l'équipe avance bien » dans une histoire ne sont pas pour nous. Dans le doute, `null` : elle suit son chemin d'avant.
 * Une réponse (« oui », « non », « plus tard ») n'est lue que si Jarvis vient de poser une question de l'équipe.
 */
import { originalSlice, toPhrase, trimRequest, type Phrase } from '../pensebete/phrase.js';

/** Les agents qui travaillent sur ce PC : eux seuls peuvent lire un mot laissé dans un dossier d'ici. */
export const POSTES_DU_PC = ['senior', 'testeur', 'testeur-windows'] as const;
/** Ceux du cloud : ils ne voient pas ce PC. */
export const POSTES_DU_CLOUD = ['verificateur', 'correcteur', 'bureau'] as const;
export type Poste = (typeof POSTES_DU_PC)[number] | (typeof POSTES_DU_CLOUD)[number];

export const NOM_DU_POSTE: Record<Poste, string> = {
  senior: 'le senior',
  testeur: 'le testeur',
  'testeur-windows': 'le testeur Windows',
  verificateur: 'le vérificateur',
  correcteur: 'le correcteur',
  bureau: 'le développeur du bureau',
};

export type SensReponse = 'oui' | 'non' | 'plus-tard' | 'autre';

export type PhraseEquipe =
  | { sorte: 'etat' }
  /** `nue` : « qu'est-ce qui m'attend ? » sans dire « l'équipe ». */
  | { sorte: 'attente'; nue: boolean }
  /** Réponse à la question posée juste avant, mot pour mot. */
  | { sorte: 'reponse'; sens: SensReponse; dit: string }
  /** « Oui, mais garde l'ancienne », « dis-leur que… » : peut-être une réponse, peut-être à quelqu'un d'autre. Jarvis demande. */
  | { sorte: 'douteuse'; sens: SensReponse; dit: string }
  /** « Suivante », « laisse tomber » : rien n'est gardé. */
  | { sorte: 'suivante' }
  | { sorte: 'laisse' }
  /** `texte` vide : l'idée n'a pas été dite. */
  | { sorte: 'idee'; texte: string }
  /** `poste` absent : toute l'équipe. */
  | { sorte: 'ordre'; ordre: 'pause' | 'reprise' | 'mot'; poste: Poste | null; texte: string }
  | { sorte: 'lu'; poste: Poste | null };

export interface ContexteEquipe {
  /** Jarvis vient de poser une question de l'équipe, sur cet appareil. */
  question?: boolean;
  /** L'équipe est en pause, demandée par Jarvis. */
  enPause?: boolean;
  /** Un mot vient d'être laissé : « il l'a lu ? » parle de lui. */
  motLaisse?: boolean;
  /** Cette suite est un ordre pour Jarvis (« mets du jazz »). */
  estUnOrdre?: (texte: string) => boolean;
}

const seul = (corps: string): RegExp => new RegExp(`^(?:${corps})$`, 'u');

const EQUIPE = '(?:(?:toute )?l equipe(?: (?:de )?jarvis| d agents)?|(?:les|mes|tes) agents)';
const MOMENT =
  '(?: (?:jarvis|maintenant|la|du coup|exactement|en ce moment|actuellement|pour l instant|aujourd hui|ce (?:matin|soir|midi)|cet apres midi|cette nuit|depuis (?:ce matin|hier|tout a l heure|cette nuit)|(?:sur|avec|dans) (?:jarvis|(?:ses|les|leurs) (?:taches|cartes))))*';
const OUVRE = '(?:(?:alors|et|bon|bonjour|bonsoir|salut|coucou|sinon|au fait) )*(?:(?:me |nous )?dire |(?:je (?:voudrais|veux|voulais|souhaite)|j aimerais) (?:bien )?savoir |(?:tu sais|sais tu) )?';
const NOM = '(?:(?:testeur (?:de )?windows)|(?:developpeur )?senior|testeur(?: manager)?|verificateur|correcteur|developpeur du bureau)';
/** L'équipe, ou l'un d'eux. */
const QUI = `(?:${EQUIPE}|le ${NOM})`;

/** Se disent telles quelles : personne ne parle ainsi d'une autre équipe. */
const ETAT = seul(
  `${OUVRE}(?:${[
    `ou (?:est ce qu ?)?(?:elle |ils )?en (?:est|sont) ${QUI}`,
    `${QUI} (?:(?:il|elle|ils) )?en (?:est|sont) ou`,
    `(?:ca |elle )?en est ou ${EQUIPE}`,
    `(?:que|qu est ce que) (?:fait|font|fabrique|fabriquent|devient|deviennent) ${QUI}`,
    `qu (?:a|ont) (?:fait|fini) ${QUI}`,
    `qu est ce que? ${QUI} (?:fait|font|a fait|ont fait|a fini|ont fini|fabrique|devient)(?: de beau)?`,
    `${QUI} (?:fait|font|fabrique|a fait|ont fait|a fini) quoi`,
    `(?:fais|fait|donne|dis|resume)(?: moi)? (?:(?:le|un|l) )?(?:petit )?(?:point|topo|etat|resume|avancement) (?:sur |de |d |avec |du travail de )?${EQUIPE}`,
    `(?:(?:le|un|l) )?(?:point|topo|etat|avancement) (?:sur |de |d )?${EQUIPE}`,
    `(?:tu as |t as |il y a |y a |donne moi )?(?:des |les |du )?(?:nouvelles?|nouveau) (?:de |d |dans |du cote de |chez )?${EQUIPE}`,
    `(?:quoi de neuf|du neuf) (?:dans |du cote de |chez |pour |avec |a )?${EQUIPE}`,
    `(?:comment|est ce que) (?:ca )?(?:va|avance|se passe|ca va|ca avance|ca se passe)(?: (?:pour|dans|avec|du cote de|chez))? ${EQUIPE}`,
    `(?:demande|demander) (?:a ${EQUIPE}|(?:a|au|aux) (?:agents|senior|testeur|testeur windows|verificateur|correcteur)) (?:ou (?:il|elle|ils) en (?:est|sont)|s (?:il|ils) (?:a|ont) (?:bientot )?(?:fini|termine|avance)|si (?:elle a (?:bientot )?(?:fini|termine|avance)|ca avance)|ce qu (?:il|elle|ils) (?:fait|font)(?: de beau)?)`,
  ].join('|')})${MOMENT}`,
);
/** Seulement en question : « l'équipe avance » peut se dire de n'importe laquelle. */
const ETAT_EN_QUESTION = seul(
  `${OUVRE}(?:est ce que |est ce qu )?(?:ca (?:avance|bosse|travaille|donne quoi) (?:dans |pour |avec |du cote de |chez )?${EQUIPE}|${EQUIPE} (?:ca |elle |ils )?(?:avance(?:nt)?|bosse(?:nt)?|travaille(?:nt)?|tourne(?:nt)?|donne quoi|a (?:bien )?(?:avance|bosse|travaille|fini|termine)|ont (?:bien )?(?:avance|bosse|travaille|fini|termine)|est (?:au travail|arretee|en pause)|sont (?:au travail|arretes|en pause))(?: (?:bien|toujours|encore))?)${MOMENT}`,
);

/** Sans « aujourd'hui » ni « demain » : ça, c'est l'agenda. */
const ATTENTE_NUE = seul(
  `${OUVRE}(?:dis moi )?(?:qu est ce qui|(?:est ce qu |est ce que )?(?:il y a |y a )?(?:quelque chose|quoi|un truc|des (?:choses|questions|trucs))(?: qui)?|ce qui|quoi) m attend(?:ent)?(?: (?:jarvis|la|maintenant|en ce moment|encore))*`,
);
const ATTENTE = seul(
  `${OUVRE}(?:${[
    `(?:qu est ce qui|ce qui|(?:il y a |y a )?(?:quelque chose|quoi)(?: qui)?) m attend(?:ent)? (?:dans|du cote de|avec|pour|chez) ${EQUIPE}`,
    `qu est ce que? ${EQUIPE} (?:attend|attendent|veut|veulent|me demande|me demandent)(?: (?:de|d) moi)?`,
    `(?:est ce que |est ce qu )?${EQUIPE} (?:elle |ils )?(?:m attend|m attendent|attend(?:ent)? (?:quelque chose|une reponse|un accord|mon accord|ma reponse|apres moi|quelque chose de moi)|(?:a|ont) besoin de moi|(?:a|ont) (?:une |des )questions?(?: (?:pour|a) (?:moi|me poser))?)`,
    `(?:il y a |y a |tu as |t as |as tu )?(?:une |des |les |quelles sont les |quelles )?questions? (?:de|d|dans|du cote de|chez|pour moi de) ${EQUIPE}`,
    `(?:${EQUIPE} )?qu est ce que je dois (?:valider|debloquer|repondre|decider)(?: (?:pour|a) ${EQUIPE})`,
  ].join('|')})${MOMENT}`,
);

function posteDe(nom: string): Poste {
  if (/windows/.test(nom)) return 'testeur-windows';
  if (/bureau/.test(nom)) return 'bureau';
  return (['senior', 'testeur', 'verificateur', 'correcteur'] as const).find((one) => nom.includes(one))!;
}

const TETE = '(?:(?:ok|okay|hey|he|eh|bon|alors|euh|et|jarvis|s il te plait) )*(?:(?:est ce que )?tu (?:peux|pourrais) |(?:peux|pourrais) tu |il faut que tu |va )?';
/** « Dis au testeur de lâcher… », « demande à l'équipe de… », « dis au senior que… ». */
const DIS = new RegExp(`^${TETE}(?:dis|dit|dire|dises|demande|demander|demandes)(?: donc| bien)? (?:(?:au|a le) (${NOM})|a (?:toute )?l equipe|aux agents) (de|d|que|qu|:) `, 'u');
/** Après « de », un verbe : « dis à l'équipe de France que… » n'en est pas un. */
const VERBE = /^(?:(?:ne|n|pas|plus|me|m|te|se|s|le|la|les|l|y|en|tout|bien|vite|vraiment|jamais|rien) )*(?:[a-z]{2,}(?:er|ir|oir|re))(?= |$)/;

const FIN_PAUSE = '(?: (?:s il (?:te|vous) plait|maintenant|tout de suite|tout le monde|jarvis|(?:jusqu|pour|ce|cette|cet|un|une|deux|dix|d ici|le temps|pendant|on|je|tant) .{1,60}))?';
const PAUSE = seul(
  `(?:(?:${EQUIPE} )(?:(?:en )?pause|stop|arretez(?: vous| tout)?|on (?:arrete(?: tout)?|fait une pause)|faites (?:une )?pause|mettez vous en pause)|(?:mets|met|mettre|passe) ${EQUIPE} en pause|(?:pause|stop|arrete|arreter|stoppe) (?:pour |a |de )?${EQUIPE}|(?:dis|dit|demande) (?:a (?:toute )?l equipe|aux agents) (?:de (?:faire (?:une )?pause|se mettre en pause|s arreter|tout arreter|arreter)|pause|stop))${FIN_PAUSE}`,
);
const REPRISE = seul(
  `(?:(?:${EQUIPE} )(?:reprenez|(?:on )?reprend|reprise|au travail|au boulot|vous pouvez reprendre|remettez vous au travail)|reprenez (?:le travail|le boulot|tout|vos taches|${EQUIPE})|(?:remets|relance|relancer|remettre) ${EQUIPE}(?: au (?:travail|boulot))?|(?:dis|dit|demande) (?:a (?:toute )?l equipe|aux agents) de (?:reprendre|se remettre au travail)(?: (?:le travail|le boulot))?|fin de la pause (?:pour )?${EQUIPE})(?: (?:s il (?:te|vous) plait|maintenant|jarvis|c est bon))?`,
);

const DES_TACHES = String.raw`(?:aux?|a la liste des|dans les|dans la liste des|sur la liste des|a) (?:les )?taches`;
const VERBE_IDEE = '(?:ajoute|ajouter|rajoute|rajouter|note|noter|mets|mettre)(?: moi)?';
/** « Ajoute ça aux tâches : … », « … aux tâches de l'équipe : … », « idée pour l'équipe : … ». */
const IDEE_LIBRE = new RegExp(`^${VERBE_IDEE} (?:ca|cela|ceci) aux taches(?: (?:de|pour) l equipe)?(?= |$)`, 'u');
const IDEE_EQUIPE = new RegExp(`^(?:${VERBE_IDEE} (?:(?:ca|cela|ceci) )?${DES_TACHES} (?:de|pour) l equipe|(?:${VERBE_IDEE} )?(?:une |la |nouvelle |une nouvelle )?(?:tache|idee|demande) pour l equipe|(?:j ai )?une idee pour l equipe)(?= |$)`, 'u');

/** Ce qui commence une idée dictée sans ponctuation. */
const COMMENCE = /^(?:un|une|il faut|il faudrait|on pourrait|ajouter|mettre|faire|corriger|changer|enlever|que) /;

const LU_NOMME = seul(`(?:est ce que |est ce qu )?(?:${EQUIPE}|(?:le |les )?${NOM}s?) (?:il |elle |ils )?(?:a|ont)(?: t (?:il|elle|ils))? (?:bien |deja )?(?:lu|recu|eu|vu)(?: (?:mon|mes|le|les|ma|ton|l) ?(?:mots?|messages?|ordres?|reponses?))?`);
const LU_COURT = seul('(?:est ce qu |est ce que )?(?:(?:il|elle|ils) (?:l |les )?(?:a|ont) (?:bien |deja )?(?:lu|recu|eu|vu)(?: (?:mon|mes|le) (?:mots?|messages?|ordres?))?|(?:mon|mes) (?:mots?|messages?|ordres?|reponses?) (?:a|ont) (?:bien |deja )?ete (?:lus?|recus?|vus?)|c est (?:lu|recu))');

const OUI = '(?:oui|ouais|ouai|ok|okay|d accord|entendu|vas y|allez y|bien sur|carrement|volontiers|absolument|exactement|je veux bien|avec plaisir)';
const NON = '(?:non|nan|surtout pas|pas question|hors de question)';
const POLI = '(?:merci|s il te plait|stp|jarvis|pour moi|bien sur|c est bon)';
const OUI_SEUL = seul(`(?:(?:oui |ok )?(?:c est d accord|ca me va|ca marche|ca roule)|(?:${OUI})(?: (?:${OUI}|${POLI}|c est d accord|ca me va))*)`);
const NON_SEUL = seul(`(?:${NON})(?: (?:${NON}|merci|jarvis|s il te plait|pas du tout))*`);
const PLUS_TARD = seul(
  '(?:(?:non|oui|euh|bon|ben) )*(?:plus tard|pas maintenant|pas tout de suite|on verra(?: (?:plus tard|apres|ca plus tard|demain))?|je verrai(?: (?:plus tard|apres|ca plus tard))?|je (?:ne )?sais pas(?: encore)?|demain|une autre fois|je vais reflechir|j y reflechis|laisse moi reflechir|redemande moi (?:plus tard|demain|ce soir))(?: (?:merci|jarvis|s il te plait))*',
);
const SUIVANTE = seul('(?:(?:la |question )?suivante|la (?:question )?suivante|passe(?: a la suivante| celle la| cette question)?|la suite|et (?:la suivante|apres|ensuite)|ensuite)');
const LAISSE = seul('(?:laisse(?: tomber| ca)?|stop|annule|arrete|oublie|rien|c est tout)(?: (?:merci|jarvis))*');
const MA_REPONSE = /^(?:voila |voici )?ma reponse(?: (?:c est|est|sera))?(?: que)?(?: :)? /;
/** « Leur » peut être l'équipe, ou les invités de samedi. */
const LEUR = /^(?:reponds|dis) leur(?: que| de)?(?: :)? (?=.)/;
/** Il faut une coupure (« oui, … », « oui mais… ») : « oui maman j'arrive » n'en a pas. */
const OUI_NON_SUITE = new RegExp(`^(?:(?:euh|bon|ben|alors) )*(?:(${OUI})|(${NON}))(?= |$)`, 'u');
/** Une question dictée n'a pas toujours son « ? ». */
const DEMANDE = /(?:^| )(?:qu est ce|est ce que|quel|quelle|quels|quelles|quoi|comment|pourquoi|combien|explique|raconte|cherche|parlais|allo)(?= |$)/;
const MOTS_REPONSE = 60;
const LETTRES_ORDRE = 500;

const dansLOriginal = (phrase: Phrase, depuis: number): string => phrase.original.slice(phrase.map[depuis - 1] === undefined ? 0 : phrase.map[depuis - 1]! + 1);

function lireReponse(text: string, dit: string, contexte: ContexteEquipe): PhraseEquipe | null {
  if (PLUS_TARD.test(dit)) return { sorte: 'reponse', sens: 'plus-tard', dit: text.trim() };
  if (OUI_SEUL.test(dit)) return { sorte: 'reponse', sens: 'oui', dit: text.trim() };
  if (NON_SEUL.test(dit)) return { sorte: 'reponse', sens: 'non', dit: text.trim() };
  if (SUIVANTE.test(dit)) return { sorte: 'suivante' };
  if (LAISSE.test(dit)) return { sorte: 'laisse' };
  const mots = dit.split(' ').length;
  if (mots <= MOTS_REPONSE && MA_REPONSE.test(`${dit} `) && !/\?\s*$/.test(text)) return dit.replace(MA_REPONSE, '').trim() ? { sorte: 'reponse', sens: 'autre', dit: text.trim() } : null;
  if (mots > MOTS_REPONSE || /\?\s*$/.test(text) || DEMANDE.test(dit)) return null;
  if (/^c est (?:tout )?bon(?: pour moi)?$/.test(dit)) return { sorte: 'douteuse', sens: 'oui', dit: text.trim() };
  if (LEUR.test(dit)) return { sorte: 'douteuse', sens: 'autre', dit: text.trim() };
  // « Oui, mais garde l'ancienne » répond peut-être ; « oui, mets du jazz » ou « oui maman j'arrive » parlent d'autre chose.
  const debut = OUI_NON_SUITE.exec(dit);
  if (!debut) return null;
  const suite = dit.slice(debut[0].length).trim();
  const coupee = /^[^,.;:!…–—]{0,25}[,.;:!…–—]/.test(text.replace(/^\s*(?:(?:ok|hey|euh|bon|ben|alors)[\s,]+)*(?:jarvis[\s,]+)?/i, '')) || suite.startsWith('mais ');
  if (!coupee || !suite || contexte.estUnOrdre?.(suite) || contexte.estUnOrdre?.(suite.replace(/^(?:et|mais|alors|sinon|puis) /, ''))) return null;
  return { sorte: 'douteuse', sens: debut[1] ? 'oui' : 'non', dit: text.trim() };
}

/** Ce que cette phrase dit à l'équipe ; `null` : elle n'est pas pour elle. */
export function lirePhraseEquipe(text: string, contexte: ContexteEquipe = {}): PhraseEquipe | null {
  if (!text.trim() || text.trimStart().startsWith('/') || text.length > 1_500) return null;
  const phrase = toPhrase(text);
  const { text: dit, offset } = trimRequest(phrase);
  if (!dit) return null;
  /** Sans rien retirer que « Jarvis » : « dis au testeur » perdrait son verbe. */
  const entier = phrase.plain.replace(/^(?:(?:ok|hey|bon|alors|euh) )*jarvis /, '').replace(/(?: (?:jarvis|merci|s il te plait))+$/, '');
  const question = /\?\s*$/.test(text);

  if (contexte.question) {
    // « Dis-leur que… » : la politesse retirée en tête, « dis », est ici le verbe.
    const reponse = lireReponse(text, LEUR.test(entier) ? entier : dit, contexte);
    if (reponse) return reponse;
  }

  for (const lu of [dit, entier]) {
    if (ETAT.test(lu) || (question && ETAT_EN_QUESTION.test(lu)) || (/^est ce qu/.test(lu) && ETAT_EN_QUESTION.test(lu))) return { sorte: 'etat' };
    if (ATTENTE.test(lu)) return { sorte: 'attente', nue: false };
    if (ATTENTE_NUE.test(lu)) return { sorte: 'attente', nue: true };
    if (LU_NOMME.test(lu)) {
      const nomme = new RegExp(`(?:le |les )(${NOM})s? `, 'u').exec(lu);
      return { sorte: 'lu', poste: nomme ? posteDe(nomme[1]!) : null };
    }
    if (contexte.motLaisse && LU_COURT.test(lu)) return { sorte: 'lu', poste: null };
    if (question && new RegExp(`^et ${EQUIPE}$`, 'u').test(phrase.plain.replace(/^jarvis /, ''))) return { sorte: 'etat' };
    if (question) continue;
    if (PAUSE.test(lu)) return { sorte: 'ordre', ordre: 'pause', poste: null, texte: text.trim() };
    if (REPRISE.test(lu) || (contexte.enPause && /^reprenez(?: c est bon| maintenant| merci)*$/.test(lu))) return { sorte: 'ordre', ordre: 'reprise', poste: null, texte: text.trim() };
  }

  const ordre = DIS.exec(phrase.plain);
  if (ordre) {
    const reste = phrase.plain.slice(ordre[0].length);
    const que = /^qu/.test(ordre[2]!);
    const deuxPoints = ordre[2] === ':';
    if (!reste || (!que && !deuxPoints && !VERBE.test(reste))) return null;
    // « de lâcher la carte » se lit « lâcher la carte » ; « que c'est bon » garde son « que ».
    const texte = originalSlice(phrase, que ? ordre[0].length - ordre[2]!.length - 1 : ordre[0].length);
    if (!texte || texte.length > LETTRES_ORDRE) return null;
    return { sorte: 'ordre', ordre: 'mot', poste: ordre[1] ? posteDe(ordre[1]) : null, texte };
  }
  // Une ponctuation, ou le début d'une phrase : « aux tâches ménagères », « l'équipe commerciale : … » sont autre chose.
  const pour = IDEE_EQUIPE.exec(dit) ?? IDEE_LIBRE.exec(dit);
  if (pour) {
    const reste = dansLOriginal(phrase, offset + pour[0].length);
    const separe = /^\s*(?:[:,;.!…–—]|-\s|$)/.test(reste);
    if (!separe && !(IDEE_LIBRE.test(dit) && COMMENCE.test(dit.slice(pour[0].length).trim()))) return null;
    // La ponctuation d'après l'annonce s'en va, le reste est gardé mot pour mot.
    const texte = reste.replace(/^\s*[:,;.!…–—-]*\s*/, '').trim();
    return question && !texte ? null : { sorte: 'idee', texte };
  }
  return null;
}
