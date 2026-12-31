/**
 * Demandes évidentes des équipes Fichiers, PC et Internet (outils manquants, lot 3a, 24 décembre
 * 2026) : elles vont à la bonne équipe sans demander au cerveau. Pur, par règles, sans modèle ; le
 * modèle de l'équipe choisit ensuite l'outil. Dans le doute, rien : le cerveau décide comme avant.
 *
 * Chaque règle a ses phrases pour et contre dans `teamIntents.test.ts`.
 */

/** Minuscules, sans accent, apostrophes droites, espaces simples ; le mot de réveil en tête retiré. */
export function foldRequest(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:dis|ok|eh|he|hey|bon|alors),? )?jarvis[ ,.!:]*/u, '')
    .replace(/^(?:s'il te plait|stp)[ ,]+/u, '');
}

/** « Comment renommer un fichier ? », « c'est quoi un zip ? » : une question de savoir, pas un ordre. */
export const HOW_TO =
  /^(?:et )?(?:comment|pourquoi|combien|a quoi|c'est quoi|c'est qui|qu'est-ce qu|qu'est ce qu|explique|est-ce que je (?:peux|dois|devrais)|je peux|on peut|quel(?:le)?s? )/u;

/** « Tu peux », « j'aimerais que tu », « il faudrait » : devant l'ordre. */
const POLITE =
  "(?:(?:est-ce que )?(?:tu (?:peux|pourrais|veux bien)|peux-tu|pourrais-tu)|j'aimerais que tu|je voudrais que tu|je veux que tu|il faudrait|il faut|faudrait|va|vas-y|maintenant|et|puis|ensuite|non),? ";
/** L'ordre commence la phrase, au besoin après une formule de politesse : jamais au milieu d'un récit. */
export const order = (verbs: string): string => `^(?:${POLITE}){0,2}(?:me |m'|le |la |les |nous )?(?:${verbs})(?![a-z])`;

const TEXT_FILE = '(?:txt|md|csv|log|json|ini)';
const ANY_FILE =
  '(?:txt|md|csv|log|json|xml|pdf|docx?|odt|rtf|xlsx?|ods|pptx?|odp|epub|zip|png|jpe?g|webp|gif|bmp|heic|mp3|wav|flac|m4a|mp4|mkv|avi|mov|stl|3mf|step|gcode)';
/** « devis.pdf », et ce que la dictée écrit : « devis point pdf ». */
const named = (extensions: string): string => `(?:[\\p{L}\\p{N}_()-]+(?:\\.| point )${extensions})(?![\\p{L}\\p{N}])`;
/** « fichier », et ce que la dictée écrit : « fichié », « fichiez ». */
const FILE_WORD = '(?:fichiers?|fichie[sz]?|documents?|doc)(?![a-z])';
/** « dossier », et « dossié ». */
const FOLDER_WORD = 'dossi(?:ers?|e[sz]?)(?![a-z])';
const THINGS = `(?:${FILE_WORD}|${FOLDER_WORD}|sous-dossiers?|photos?|images?|pdf|videos?|factures?|devis|cv|captures?)(?![a-z])`;

/** Un programme, une pièce 3D, Google, un mail : d'autres équipes. */
const NOT_A_PLAIN_FILE =
  /\b(?:python|javascript|typescript|html|css|script|programme|code|bash|powershell|batch|readme|package\.json|projet node|stl|step|3mf|gcode|openscad|en 3d|google|drive|docs|sheets?|excel|mails?|e-mails?|gmail)\b|\.(?:py|js|ts|css|html?|bat|ps1|cmd|sh|cs|cpp|java|php|xlsx?|docx?|pdf)\b/u;

const WRITE_NEW = new RegExp(
  `${order("ecri[ste]?|ecrire|cree|creer|crees|fais|faire|fasses|redige|rediger|genere|prepare")}(?:[- ]moi)? (?:(?:un|le|mon|une) )?(?:nouveau |petit |simple )*(?:(?:fichier|fichie[sz]?|document) (?:texte|txt|csv|markdown)|(?:fichier|fichie[sz]?|document) (?:(?:appele|nomme|qui s'appelle|du nom de) )?${named(TEXT_FILE)}|${named(TEXT_FILE)})`,
  'u',
);
const WRITE_INTO = new RegExp(
  `${order('ecri[ste]?|ecrire|mets|mettre|met|enregistre|enregistrer|sauvegarde|sauvegarder|garde|colle|range')}(?:[- ](?:le|la|les|moi|ca))? .{0,80}\\bdans un (?:nouveau |petit )?(?:(?:fichier|fichie[sz]?|document)(?: texte| txt)?(?![a-z])|${named(TEXT_FILE)})`,
  'u',
);

const RENAME = new RegExp(`${order('renomm?e[rsz]?|re-nomme')}(?:[- ]moi)? (?:.{0,30})?(?:${THINGS}|${named(ANY_FILE)})`, 'u');
const RENAME_LONG = new RegExp(`${order('change|changer|changes|modifie|modifier')}(?:[- ]moi)? (?:le )?nom (?:du|de la|de l'|des|de mon|de ma|de) ?(?:.{0,20})?(?:${THINGS}|${named(ANY_FILE)})`, 'u');

const ZIP = new RegExp(
  `${order('compresse[rsz]?|compresses|zipp?e[rsz]?|archive[rsz]?')}(?:[- ](?:moi|le|la|les))? .{0,30}(?:${FOLDER_WORD}|fichiers?|fichie[sz]?|documents?|photos|${named(ANY_FILE)})`,
  'u',
);
const ZIP_INTO = new RegExp(`${order('fais|faire|fasses|cree|creer|mets|mettre|met|prepare|regroupe|rassemble')}(?:[- ]moi)? (?:.{0,60} )?(?:(?:dans |en )?un (?:fichier )?zip|en zip|une archive zip)(?![a-z])`, 'u');

const OPEN_FILE = new RegExp(
  `${order("ouvre|ouvrir|ouvres|ouf")}(?:[- ]moi)? (?:(?:le|la|l'|les|mon|ma|mes|ce|cette) ?)?(?:dernier |derniere )?(?:(?:fichier|fichie[sz]?|document|pdf|cv|photo|facture|devis)(?![a-z])|${named(ANY_FILE)})`,
  'u',
);
const NOT_OPEN = /\b(?:lien|site|page|onglet|spotify|application|appli|logiciel|mode d'emploi en ligne)\b/u;

const TO_PHONE = new RegExp(
  `${order("envoie[rs]?|envoyer|mets|mettre|met|transfere[rs]?|partage[rs]?|balance|passe|copie|fais passer")}(?:[- ](?:moi|le|la|les|ca))*(?: .{0,70})? (?:sur|a|vers|dans) (?:mon |le |l')?(?:telephone|telefone|tel|iphone|portable|mobile)(?![a-z])`,
  'u',
);
/** La page du téléphone montre déjà les listes et les rappels ; le reste n'est pas un fichier. */
const NOT_A_FILE_TO_SEND =
  /\b(?:musique|spotify|playlist|chanson|morceau|son|volume|rappels?|listes?|courses|minuteur|reveil|alarme|sms|textos?|messages?|notifications?|mails?|notes?|jarvis|applis?|applications?|itineraire|adresse|numero|appel|silencieux|mode)\b/u;

/** « Balance le pdf du devis sur mon tel » : envoyer au téléphone, quel que soit le mot pour le fichier. */
export function sendsToPhone(text: string): boolean {
  return TO_PHONE.test(foldRequest(text));
}

const SENT_TO_PHONE = new RegExp(
  `${order("envoie[rs]?|envoyer|mets|mettre|met|transfere[rs]?|partage[rs]?|balance|passe|copie|fais passer")}(?:[- ]moi)? (?:(?:le|la|les|mon|ma|mes|ce|cette) |l')?(.{2,70}?) (?:sur|a|vers|dans) (?:mon |le |l')?(?:telephone|telefone|tel|iphone|portable|mobile)(?: (?:s'il te plait|stp|svp|merci))*[ .!?]*$`,
  'u',
);
/** Ce que c'est, dictée comprise : « le pédéhef du devi » cherche « devi ». */
const KIND_OF_FILE = /^(?:petits? |vieux |vieille )?(?:fichiers?|fichie[sz]?|documents?|doc|dossier pdf|pdf|pede ?h?e?f+e?|photos?|foto|images?|videos?|tableau|classeur|excel|word)(?: (?:du |de la |de l'|des |de |d'|avec (?:le |la |les |l')?|appelee? |nommee? |qui s'appelle )|$)/u;
/** « Le dernier », « ça », « ce que tu as fait » : aucun nom à chercher. */
const NO_NAME = /^(?:ca|cela|celui|celle|ceux|lui|tout|toutes?|tous|meme|autre)(?![a-z])|\b(?:derniere?s?|dernier|premiere?s?|recents?|que|qui|et|puis|telecharge\w*|dossiers?)\b/u;

/**
 * « Mets la photo du garage sur mon iPhone » → « garage » : le nom à chercher ; `null` : rien de sûr, ou
 * un nom entier (« devis.pdf »), que l'outil d'envoi trouve seul.
 */
export function phoneFileWanted(text: string): string | null {
  if (!looksLikeFileGesture(text) || !sendsToPhone(text)) return null;
  const what = SENT_TO_PHONE.exec(foldRequest(text))?.[1]?.trim() ?? '';
  const name = what.replace(KIND_OF_FILE, '').trim();
  return name.length < 3 || name.split(' ').length > 5 || /\.[a-z0-9]{2,5}$/u.test(name) || NO_NAME.test(name) || KIND_OF_FILE.test(name) ? null : name;
}

/** « Renomme le fichier devis », « fais un zip du dossier Factures », « envoie le PDF sur mon téléphone ». */
export function looksLikeFileGesture(text: string): boolean {
  const said = foldRequest(text);
  if (HOW_TO.test(said)) return false;
  if (TO_PHONE.test(said)) return !NOT_A_FILE_TO_SEND.test(said.replace(new RegExp(named(ANY_FILE), 'gu'), ' '));
  if (/\b(?:google|drive|docs|sheets?|mails?|e-mails?|gmail|playlist)\b/u.test(said)) return false;
  if (RENAME.test(said) || RENAME_LONG.test(said) || ZIP.test(said) || ZIP_INTO.test(said)) return true;
  if (OPEN_FILE.test(said)) return !NOT_OPEN.test(said);
  return (WRITE_NEW.test(said) || WRITE_INTO.test(said)) && !NOT_A_PLAIN_FILE.test(said);
}
