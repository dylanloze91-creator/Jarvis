/**
 * « Où j'en étais ? » (carte 15a) : lire la phrase. Pur, par règles, avant tout modèle.
 *
 * La phrase est lue en entier. « Où j'en étais ? » et « mon projet X » parlent forcément de ses projets. « Où en est X ? »
 * peut parler d'une commande ou d'un match : elle n'est prise que si X est le nom d'un projet connu (`sure: false`).
 */
import { originalSlice, toPhrase, trimRequest } from '../pensebete/phrase.js';

export interface DemandePoint {
  /** Le projet, avec ses mots ; `null` : tous. */
  nom: string | null;
  /** `false` : à prendre seulement si ce projet est connu. */
  sure: boolean;
}

const OUVRE = '(?:(?:alors|et|bon|sinon|au fait|du coup) )*(?:(?:me )?dire |(?:je|j) (?:ne )?(?:sais|me souviens|me rappelle) (?:plus|pas) (?:du tout )?|(?:rappelle|redis|resume) moi |tu sais |(?:je (?:voudrais|veux|voulais)|j aimerais) (?:bien )?savoir )?';
const FIN = '(?: (?:deja|hier|avant hier|ce matin|hier soir|la derniere fois|exactement|maintenant|moi|la|jarvis))*';
const SUR = '(?:sur|avec|dans|pour|concernant|a propos de|du cote de)';
const TOUS = '(?:tous )?(?:mes|les) projets|tout|mon projet|mes trucs';

const ETAIS = '(?:j en etais|j en suis|en etais je|en suis je|je m etais arrete|je me suis arrete|je m suis arrete)';
/** « On en était où ? », tout seul, parle de la discussion : il faut un projet. */
const ETIONS = '(?:on en etait|on en est|en etait on|on s etait arrete|on s est arrete|nous en etions)';
const ou = (qui: string): string => `(?:ou (?:est ce qu(?:e)? )?${qui}|${qui} ou)`;

const JE_SEUL = new RegExp(`^${OUVRE}${ou(ETAIS)}(?: ${SUR} (?:${TOUS}))?${FIN}$`, 'u');
const NOMME = new RegExp(`^${OUVRE}${ou(ETAIS)}${FIN} ${SUR} (.+?)${FIN}$`, 'u');
const NOMME_DEVANT = new RegExp(`^${OUVRE}${SUR} (.+?) ${ou(ETAIS)}${FIN}$`, 'u');
const TOUS_MES_PROJETS = new RegExp(
  `^${OUVRE}(?:ou (?:est ce qu(?:e|ils)? )?(?:ils )?en sont (?:tous )?mes projets|(?:tous )?mes projets (?:ils )?en sont ou|(?:fais|fait|faire|donne|resume)(?: moi)? (?:(?:le|un) )?(?:petit )?(?:point|resume|etat) (?:sur |de )?(?:tous )?mes projets|(?:le )?point (?:sur|de) (?:tous )?mes projets)${FIN}$`,
  'u',
);
const POINT = '(?:fais|fait|faire|donne)(?: moi)? (?:(?:le|un) )?(?:petit )?(?:point|resume) (?:sur|de)';
/** « Mon projet X » : à lui, connu ou non. */
const MON_PROJET = new RegExp(`^${OUVRE}(?:(?:ou (?:est ce qu(?:e|il)? )?en est|${POINT}) mon projet (.+?)|mon projet (.+?) (?:il )?en est ou)${FIN}$`, 'u');
/** Peut parler d'autre chose : seulement un nom connu. */
const PEUT_ETRE = new RegExp(
  `^${OUVRE}(?:${[
    // « On en était où sur les planètes ? » continue le plus souvent la discussion.
    `${ou(ETIONS)}${FIN} ${SUR} (.+?)`,
    `ou (?:est ce qu(?:e|il)? )?en est (.+?)`,
    `(.+?) (?:il |elle |ca )?en est ou`,
    `${POINT} (.+?)`,
    `qu est ce qu(?:i|il)? (?:me )?(?:bloque|coince) (?:${SUR}|chez) (.+?)`,
    `(?:qu est ce qu il (?:me )?reste|(?:il )?(?:me )?reste quoi) a faire ${SUR} (.+?)`,
    `(?:c est quoi|quelle est|quelle etait) la (?:prochaine (?:etape|chose|tache)(?: a faire)?|suite) (?:${SUR}|de|du) (.+?)`,
  ].join('|')})${FIN}$`,
  'u',
);
/** « Là-dessus », « ce projet » : lequel ? La discussion le sait, pas nous. */
const PRONOM = /^(?:ca|cela|la dessus|dessus|celui (?:la|ci)|celle (?:la|ci)|ce (?:projet|truc|sujet)(?: la)?|lui|elle|le projet|(?:ma|ta|la|cette|notre) (?:phrase|histoire|question|discussion|conversation|explication|vie))$/;
/** Ceux-là ont déjà leur réponse ailleurs : l'agenda, les rappels, l'équipe, VX. */
const AILLEURS = /^(?:(?:mon|ma|mes|le|la|les|l|ton|tes) )?(?:agenda|calendrier|rendez vous|rappels?|minuteurs?|minuteries?|timers?|reveils?|alarmes?|mails?|emails?|messages?|equipe|agents|montage|export|impression|imprimante|musique|toi|moi|vous)$/;
const TETE = /^(?:(?:mon|le|notre|ce) )?projet (?:de |du |d )?|^(?:mon|ma|mes|le|la|les|l|notre|nos) /;

/** « … sur Jarvis », « mon projet Jarvis », « où en est Jarvis ? » : le projet, pas le mot de réveil laissé en fin de phrase. */
const SUR_JARVIS = new RegExp(`(?: ${SUR}|projet|(?:^| )en est) jarvis$`, 'u');
/** À sa place dans les formes, pour ne pas y être pris pour le mot de réveil. */
const LUI = 'leprojetjarvis';

export function lirePoint(text: string): DemandePoint | null {
  if (!text.trim() || text.trimStart().startsWith('/') || text.length > 200) return null;
  const phrase = toPhrase(text);
  const { text: coupe, offset } = trimRequest(phrase);
  const surJarvis = SUR_JARVIS.test(phrase.plain);
  const dit = surJarvis ? phrase.plain.slice(offset).replace(/jarvis$/, LUI) : coupe;
  if (!dit) return null;
  if (!surJarvis && (JE_SEUL.test(dit) || TOUS_MES_PROJETS.test(dit))) return { nom: null, sure: true };
  for (const [forme, sure] of [[NOMME_DEVANT, true], [NOMME, true], [MON_PROJET, true], [PEUT_ETRE, false]] as const) {
    const brut = forme.exec(dit)?.slice(1).find(Boolean);
    if (!brut) continue;
    if (brut.endsWith(LUI)) return { nom: 'Jarvis', sure };
    if (PRONOM.test(brut) || AILLEURS.test(brut)) return null;
    const sans = brut.replace(TETE, '');
    if (!sans) return null;
    const debut = offset + dit.lastIndexOf(brut) + brut.length - sans.length;
    const nom = originalSlice(phrase, debut, debut + sans.length);
    return nom ? { nom, sure } : null;
  }
  return null;
}
