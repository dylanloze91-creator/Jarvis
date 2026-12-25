/**
 * Les appareils de la maison que Jarvis ne pilote pas (outils manquants, lot 4, 25 décembre 2026).
 * « Allume le salon », « lance l'aspirateur » : une phrase claire dit que l'appareil n'est pas relié.
 * Jamais « c'est fait », jamais une autre lampe à la place, jamais la promesse qu'il le sera. Pur.
 *
 * Un appareil relié un jour : le retirer de `NOT_LINKED`, rien d'autre.
 */
import { DOWN, readSaid, SET, UP, whole } from '../agent/said.js';
import { foldRequest } from '../agent/teamIntents.js';
import { DESK, LIGHT_WORD } from './demande.js';

/** Les pièces où Jarvis n'a aucune lumière, telles que dictées, et leur nom avec « de ». */
const ROOMS: readonly { said: string; of: string }[] = [
  { said: 'salon|sallon', of: 'du salon' },
  { said: 'sejour', of: 'du séjour' },
  { said: 'salle a manger', of: 'de la salle à manger' },
  { said: 'cuisine|cuizine', of: 'de la cuisine' },
  { said: 'chambres? d amis?', of: 'de la chambre d’amis' },
  { said: 'chambres? (?:des|du|de la|de mon|de ma|d|de) [a-z]+', of: 'de cette chambre' },
  { said: 'chambres?', of: 'de la chambre' },
  { said: 'salles? de bains?|sdb', of: 'de la salle de bain' },
  { said: 'toilettes?|wc', of: 'des toilettes' },
  { said: 'entree', of: 'de l’entrée' },
  { said: 'couloir', of: 'du couloir' },
  { said: 'escaliers?', of: 'de l’escalier' },
  { said: 'garage', of: 'du garage' },
  { said: 'cave', of: 'de la cave' },
  { said: 'grenier', of: 'du grenier' },
  { said: 'jardin', of: 'du jardin' },
  { said: 'terrasse', of: 'de la terrasse' },
  { said: 'balcon', of: 'du balcon' },
  { said: 'buanderie', of: 'de la buanderie' },
];
const ROOM = `(?:${ROOMS.map((room) => room.said).join('|')})`;
/** « du salon », « dans la chambre », « de l'entrée ». */
const IN_ROOM = `(?:du|de la|de l|des|dans la|dans le|dans l|au|a la|a l|sur la|sur le|de ma|de mon|dans ma|dans mon) ${ROOM}`;

const roomOf = (plain: string): string | null => ROOMS.find((room) => new RegExp(`(?:^| )(?:${room.said})(?: |$)`, 'u').test(plain))?.of ?? null;

const ARTICLE = '(?:la |les |l |le |mes |ma |mon |toutes les |une |un |cette |ce )?';
const LIGHT_VERB = `(?:allume[rsz]?|alume[rsz]?|all?um|rallume[rsz]?|eteins?|eteint|eteind|eteindre|etteins?|et teins?|etains?|ferme[rz]?|coupe[rz]?|tamise[rsz]?|change|remets?|${SET}|${UP}|${DOWN})`;
/** « Éteins la lumière du salon », « mets la lampe de la chambre en bleu ». */
const ROOM_LIGHT = whole(`${LIGHT_VERB}(?: moi)?(?: un peu)?(?: la (?:couleur|luminosite) (?:de|des|du))? ${ARTICLE}${LIGHT_WORD} ${IN_ROOM}(?: .{1,40})?`);
/** « Allume le salon », « éteins la chambre » : la pièce, donc ses lumières. */
const ROOM_ALONE = whole(`(?:allume[rsz]?|alume[rsz]?|all?um|rallume[rsz]?|eteins?|eteint|eteind|eteindre|etteins?|et teins?|etains?|tamise)(?: moi)? (?:tout )?(?:(?:le |la |l |les |mon |ma |dans le |dans la |au )${ROOM})`);

interface Device {
  /** Le nom dit, sans article. */
  said: string;
  /** Au début de la réponse : « L'aspirateur n'est pas relié ». */
  name: string;
  linked: string;
  verbs: string;
}

const SWITCH = 'allume[rsz]?|alume[rsz]?|all?um|rallume[rsz]?|eteins?|eteint|eteindre|etteins?|coupe[rz]?|arr?ete[rz]?|stoppe|lance[rz]?|demarre[rz]?|mets|met|mettre|relance';
const MOVES = `ouvre[sz]?|ouvrir|ferme[rsz]?|fermer|descends?|descendre|releve[rz]?|leve[rz]?|${UP}|${DOWN}`;
const HEAT = `${SWITCH}|${UP}|${DOWN}|regle[rz]?|passe`;

const NOT_LINKED: readonly Device[] = [
  { said: 'robots? aspirateurs?|aspirateurs?(?: robots?)?|aspi|aspis|laspirateur|roomba|roumba|room ba|rumba robot', name: 'L’aspirateur', linked: 'n’est pas relié', verbs: `${SWITCH}|passe[rz]?|envoie|renvoie|fais (?:passer|tourner|partir|rentrer)|ramene|rentre` },
  { said: 'volets?(?: roulants?)?|volé|voles?|stores?|rideaux?', name: 'Les volets', linked: 'ne sont pas reliés', verbs: MOVES },
  { said: 'porte (?:du|de) garage|portail|portillon', name: 'Le portail', linked: 'n’est pas relié', verbs: MOVES },
  { said: 'chauffages?|radiateurs?|thermostats?|chaudiere', name: 'Le chauffage', linked: 'n’est pas relié', verbs: HEAT },
  { said: 'clim|climatisation|climatiseur', name: 'La climatisation', linked: 'n’est pas reliée', verbs: HEAT },
  { said: 'ventilateurs?|ventilo', name: 'Le ventilateur', linked: 'n’est pas relié', verbs: HEAT },
  { said: 'teles?|televisions?|televiseur|tv', name: 'La télé', linked: 'n’est pas reliée', verbs: SWITCH },
  { said: 'cafetiere|machine a cafe', name: 'La cafetière', linked: 'n’est pas reliée', verbs: SWITCH },
  { said: 'machine a laver|lave linge', name: 'La machine à laver', linked: 'n’est pas reliée', verbs: SWITCH },
  { said: 'lave vaisselle', name: 'Le lave-vaisselle', linked: 'n’est pas relié', verbs: SWITCH },
  { said: 'four', name: 'Le four', linked: 'n’est pas relié', verbs: `${HEAT}|prechauffe` },
];

const DEVICES = NOT_LINKED.map((device) => ({
  ...device,
  order: whole(`(?:${device.verbs})(?: moi)?(?: un peu)? (?:la |les |l |le |mes |ma |mon |tous les |un coup d |un coup de )?(?:${device.said})(?: (?:${IN_ROOM.replace('(?:du', '(?:partout|du')}|${DESK.slice(4, -1)}|a \\d+(?: degres)?|en marche|en route|un peu|a fond|maintenant))?`),
}));
/** « Aspire le salon », « passe un coup d'aspirateur ». */
const VACUUMS = whole(`(?:aspire[rz]?) (?:moi )?(?:tout )?(?:(?:le |la |l |les )(?:${ROOM}|bureau|maison|appartement|appart|tapis|sol))`);

const NOTHING_DONE = 'je n’ai rien fait.';

/** La lumière d'une autre pièce : dite franchement, sans toucher à celles du bureau. */
export function otherRoomLight(room: string): string {
  return `La lumière ${room} n’est pas reliée à Jarvis : ${NOTHING_DONE} Je peux seulement piloter celles du bureau.`;
}

/** La pièce nommée avec une lumière, si ce n'est pas le bureau : « du salon ». `null` : aucune, ou le bureau. */
export function lightRoomSaid(text: string): string | null {
  const plain = foldRequest(text).replace(/[^a-z0-9]+/gu, ' ').trim();
  return new RegExp(`(?:^| )(?:${IN_ROOM}|(?:le|la|l) ${ROOM})(?: |$)`, 'u').test(plain) ? roomOf(plain) : null;
}

/**
 * Un ordre à un appareil qui n'est pas relié, dit en entier : la réponse, sans modèle. `null` : autre
 * chose (« rappelle-moi de passer l'aspirateur », « quel aspirateur acheter ? »).
 */
export function notLinkedReply(text: string): string | null {
  const { plain } = readSaid(text);
  if (plain.length > 120) return null;
  const room = ROOM_LIGHT.test(plain) || ROOM_ALONE.test(plain) ? roomOf(plain) : null;
  if (room) return otherRoomLight(room);
  const device = DEVICES.find((candidate) => candidate.order.test(plain)) ?? (VACUUMS.test(plain) ? DEVICES[0] : undefined);
  return device ? `${device.name} ${device.linked} à Jarvis : ${NOTHING_DONE}` : null;
}
