/**
 * Contacts et pièces jointes (outils manquants, lot 3b, 25 décembre 2026) : ce que dit la phrase, par
 * règles, sans modèle. Dans le doute (« le numéro de la mairie »), rien : le cerveau décide.
 */
import { pickByName } from '../agent/nameMatch.js';
import { foldRequest, order } from '../agent/teamIntents.js';
import { extensionOf } from '../files/fileRules.js';
import { asOriginallySaid } from '../pensebete/phrase.js';

export const CONTACT_TOOL = 'contact_trouver';
export const ATTACHMENT_READ_TOOL = 'piece_jointe_lire';
export const ATTACHMENT_SAVE_TOOL = 'piece_jointe_enregistrer';

const PHONE = '(?:num[ea]?ros?|num)(?: (?:de )?(?:tel(?:ephone|efone)?|portable|mobile|fixe|gsm|port))?';
/** « Le mail de Paul » est aussi bien un message : le vocabulaire Google s'en occupe. */
const WHAT = `(?:${PHONE}|adresses?(?: (?:mail|e-?mail|postale|email))?|coordonn?ees?|(?:fiche )?contact|tel(?:ephone)?|portable)`;
/** « de Paul », « d'Anna », « à maman » ; « de la mairie », « du garage » ne disent pas une personne. */
const OF = "(?:de |d'|a |chez )(?!(?:la|le|les|l'|un|une|ce|cette|ces|cet|quel|quelle)(?![a-z]))(?!l')";
const ASK =
  "(?:(?:et )?(?:c'est quoi|c quoi|c koi|ce koi|ce quoi|ces quoi|c'est koi|quel(?:le)?s? (?:est|sont|c'est)|tu (?:as|connais|peux me donner)|t'as|(?:est-ce que )?tu as|as-tu|il me faut|j'ai besoin (?:de|du)|je (?:cherche|veux|voudrais)) )";
const GIVE = "donne|donner|dis|trouve|trouver|retrouve|cherche|chercher|affiche|montre|file|passe|lis|rappelle";
const CONTACT = new RegExp(`(?:^${ASK}|${order(GIVE)}(?:[- ]moi)? |^)(?:(?:le|l'|la|les|son|un) ?)?${WHAT}(?:es|s)? ${OF}([a-z][a-z' -]{1,40}?)(?: (?:stp|s'il te plait|dans mes contacts))? ?[.?!]*$`, 'u');
const IN_CONTACTS = new RegExp(`${order(GIVE)}(?:[- ]moi)? (.{2,40}?) dans (?:mes |les |le )?contacts?(?: google)? ?[.?!]*$|^(?:est-ce que )?(?:j'ai|t'as|tu as) (.{2,40}?) dans (?:mes |les )?contacts?(?: google)? ?[.?!]*$`, 'u');
const NOT_A_PERSON =
  /^(?:serie|suivi|commande|version|compte|dossier|client|siret|siren|securite|train|vol|page|chambre|rue|mac|ip|urgences?|police|pompiers|samu|secours|service|support|licence|factures?|reference|colis|plaque|modeles?|lot|port|tva|telephone|livraison|facturation|mon|ma|mes|ton|ta|tes|notre|google|site|serveur|redirection|jarvis|spotify|qui|quoi|cette|ca|cela)(?![a-z])/u;

/** « C'est quoi le numéro de Paul ? » → « paul » ; `null` : pas une demande de contact évidente. */
export function contactAsked(text: string): string | null {
  const said = foldRequest(text);
  if (/\d/.test(said)) return null;
  const name = (IN_CONTACTS.exec(said)?.slice(1).find(Boolean) ?? CONTACT.exec(said)?.[1] ?? '').trim();
  return name && !NOT_A_PERSON.test(name) ? name : null;
}

const ATTACHMENT = /(?<![a-z])(?:pie(?:c|ss)es? ?-?join?te?s?|p\.?j\.?|fichiers? joints?|documents? joints?)(?![a-z])/u;
const SAVE = "enregistre[rsz]?|sauvegarde[rsz]?|telecharge[rsz]?|recupere[rsz]?|mets|mettre|met|range[rsz]?|garde[rsz]?|copie[rsz]?";
const READ = "lis|lire|lit|ouvre|ouvrir|resume[rsz]?|montre|affiche|dis|regarde[rsz]?|analyse[rsz]?";
const ATTACHMENT_SAVE = new RegExp(`${order(SAVE)}`, 'u');
const ATTACHMENT_READ = new RegExp(`${order(READ)}`, 'u');
const ATTACHMENT_QUESTION = /^(?:et )?(?:qu'est-ce qu|c'est quoi|il y a quoi|y a quoi|que (?:dit|contient)|elle dit quoi)/u;

/** Une pièce jointe à lire ou à enregistrer ; « envoie un mail avec une pièce jointe » n'en est pas une. */
export function attachmentRequest(text: string): 'lire' | 'enregistrer' | null {
  const said = foldRequest(text);
  if (!ATTACHMENT.test(said) || /\b(?:avec|en|comme|ajoute[rz]?|envoie[rsz]?|envoyer|joins|joindre) (?:une |la |des |les |en |cette |ma )?(?:piece|pj|p\.j)/u.test(said)) return null;
  if (ATTACHMENT_SAVE.test(said)) return 'enregistrer';
  return ATTACHMENT_READ.test(said) || ATTACHMENT_QUESTION.test(said) ? 'lire' : null;
}

const THE_ATTACHMENT = "(?:(?:la|l'|cette|le|ma) ?)?(?:pie(?:c|ss)es? ?-?join?te?s?|p\\.?j\\.?|fichiers? joints?|documents? joints?)";
const FROM_MAIL = "(?: (?:du|de mon|de ce|dans le|dans mon|sur le) (?:tout )?(?:dernier )?(?:e-?mail|mail|message)(?: (?:recu|que j'ai recu))?)?(?: (?:de |d')(?!(?:la|le|les|l'|un|une|mon|ma|ce|cette|hier|ce matin)(?![a-z]))([a-z][a-z' -]{1,40}?))?";
const PLAIN_READ = new RegExp(
  `^(?:(?:et )?(?:qu'est-ce (?:qu'il y a|qu'y a-t-il|qui est ecrit) dans|(?:il )?y a quoi dans|c'est quoi|que (?:dit|contient)|elle dit quoi,?) |(?:(?:tu peux |peux-tu )?(?:me )?(?:lis|lire|lit|affiche|montre|dis)(?:[- ]moi)? (?:ce qu'il y a dans )?))${THE_ATTACHMENT}${FROM_MAIL}(?: ?(?:s'il te plait|stp|svp|merci))*[ .!?]*$`,
  'u',
);

/**
 * « Lis-moi la pièce jointe du dernier mail de Camille », « qu'est-ce qu'il y a dans la pièce
 * jointe ? », et rien d'autre : le mail à chercher (vide : le dernier). « Résume… » reste au modèle.
 */
export function plainAttachmentRead(text: string): { mail?: string } | null {
  if (attachmentRequest(text) !== 'lire') return null;
  const match = PLAIN_READ.exec(foldRequest(text).replace(/ ?\(precision : .*?\)[ .!?]*$/u, ''));
  if (!match) return null;
  const who = match[1]?.trim();
  if (who && (who.split(' ').length > 3 || / (?:et|puis|pour) /u.test(` ${who} `))) return null;
  return who ? { mail: asOriginallySaid(text, who) } : {};
}

/** « Dans Documents », « sur le bureau » ; « le mail de Camille sur le bail » dit de quoi il parle, pas où ranger. */
const INTO = "(?: (?:(?:dans|vers) (?:le |la |mon |mes |les )?(?:dossier )?|sur (?:le |mon )?(?=bureau))([a-z0-9][a-z0-9 '_-]{1,40}?))?";
const PLAIN_SAVE = new RegExp(
  `^(?:(?:tu peux |peux-tu )?(?:me )?(?:enregistre[rsz]?|sauvegarde[rsz]?|telecharge[rsz]?|recupere[rsz]?|range[rsz]?)(?:[- ]moi)? )${THE_ATTACHMENT}${FROM_MAIL}${INTO}(?: ?(?:s'il te plait|stp|svp|merci))*[ .!?]*$`,
  'u',
);

/**
 * « Enregistre la pièce jointe du mail de Julien dans Documents », et rien d'autre : l'expéditeur et le
 * dossier. L'outil cherche le mail lui-même et montre sa carte (mesure du 25 décembre 2026 : le modèle
 * cherchait le mail à part et s'arrêtait là, trois fois sur trois).
 */
export function plainAttachmentSave(text: string): { mail: string; dossier?: string } | null {
  if (attachmentRequest(text) !== 'enregistrer') return null;
  const match = PLAIN_SAVE.exec(foldRequest(text).replace(/ ?\(precision : .*?\)[ .!?]*$/u, ''));
  if (!match) return null;
  const who = match[1]?.trim();
  const where = match[2]?.trim();
  // Sans expéditeur : celle du mail dont on vient de parler, le modèle sait lequel.
  if (!who || who.split(' ').length > 3 || / (?:et|puis|pour|dans|sur) /u.test(` ${who} `)) return null;
  if (where && (where.split(' ').length > 3 || / (?:et|puis|pour|avec|qui) /u.test(` ${where} `) || /^(?:drive|google drive|spotify|(?:mon )?(?:telephone|tel|iphone|portable))$/u.test(where))) return null;
  return { mail: asOriginallySaid(text, who), ...(where ? { dossier: asOriginallySaid(text, where) } : {}) };
}

/** « Les pièces jointes » : toutes celles du mail. */
export function allAttachments(text: string): boolean {
  const said = foldRequest(text);
  return /(?<![a-z])(?:(?:les|ces|ses|toutes les) (?:\d+ |deux |trois )?(?:pie(?:c|ss)es ?-?join?te?s?|pj|fichiers|documents)|toutes)(?![a-z])/u.test(said);
}

/* ------------------------------------------------------------------ */
/* Contacts                                                            */
/* ------------------------------------------------------------------ */

export interface GoogleContact {
  name: string;
  nicknames: readonly string[];
  /** « 06 12 34 56 78 (mobile) ». */
  phones: readonly string[];
  emails: readonly string[];
  addresses: readonly string[];
  company: string;
}

/** Les contacts que ce nom désigne ; un surnom (« maman ») compte autant que le nom. */
export function pickContacts(contacts: readonly GoogleContact[], said: string): GoogleContact[] {
  const names = contacts.flatMap((contact) => [contact.name, ...contact.nicknames].filter(Boolean).map((name) => ({ name, contact })));
  const found = pickByName(names, said, (entry) => entry.name);
  const people = found.length ? found : pickByName(contacts.filter((contact) => contact.company).map((contact) => ({ name: contact.company, contact })), said, (entry) => entry.name);
  return [...new Set(people.map((entry) => entry.contact))];
}

export function contactLine(contact: GoogleContact): string {
  const facts = [
    contact.phones.length ? `téléphone ${contact.phones.join(', ')}` : '',
    contact.emails.length ? `mail ${contact.emails.join(', ')}` : '',
    contact.addresses.length ? `adresse ${contact.addresses.join(' ; ')}` : '',
  ].filter(Boolean);
  const who = `${contact.name || contact.company}${contact.name && contact.company ? ` (${contact.company})` : ''}`;
  return `${who} : ${facts.length ? facts.join(' — ') : 'ni numéro, ni mail, ni adresse enregistrés'}`;
}

/* ------------------------------------------------------------------ */
/* Pièces jointes                                                      */
/* ------------------------------------------------------------------ */

/**
 * Ce que Jarvis enregistre depuis un mail : des documents, des photos, du son, de la vidéo, des pièces
 * 3D. Liste fermée : jamais un programme, un script, une page web, une archive ni un document à macros.
 */
const SAVED_TYPES = new Set(
  (
    'pdf txt md csv tsv log rtf doc docx odt xls xlsx ods ppt pptx odp epub ics vcf ' +
    'jpg jpeg png webp gif bmp heic tif tiff mp3 wav m4a aac ogg flac mp4 mov mkv avi webm stl 3mf step stp gcode'
  ).split(' '),
);
const READ_TYPES = new Set(['txt', 'md', 'csv', 'tsv', 'log', 'pdf']);

export function attachmentSaved(name: string): boolean {
  return SAVED_TYPES.has(extensionOf(name));
}

/** `pdf`, `texte`, ou `null` : Jarvis ne sait pas en lire le texte. */
export function attachmentReadAs(name: string): 'pdf' | 'texte' | null {
  const type = extensionOf(name);
  return READ_TYPES.has(type) ? (type === 'pdf' ? 'pdf' : 'texte') : null;
}

/** Un programme ou un script, même renommé en « .pdf » : ses premiers octets le disent. */
export function startsLikeProgram(bytes: Uint8Array): boolean {
  const head = String.fromCharCode(...bytes.subarray(0, 4));
  return head.startsWith('MZ') || head.startsWith('#!') || head === '\u007fELF';
}
