/**
 * Ce que Jarvis pense d'un outil venu d'une prise, sans croire ce que l'outil dit de lui-même
 * (carte 15g). Pur, par règles.
 */
import type { OutilAnnonce, OutilPrise, Prise, ReglageOutil } from './types.js';

/** Tout outil d'une prise commence ainsi ; l'équipe « Logiciels » n'a que ceux-là. */
export const PREFIXE_LOGICIEL = 'logiciel_';
const PREFIXE_LIRE = `${PREFIXE_LOGICIEL}lire_`;
const PREFIXE_AGIR = `${PREFIXE_LOGICIEL}agir_`;
const SEPARATEUR = '__';

export type SorteOutil = 'lire' | 'agir';

export const estOutilLogiciel = (nom: string): boolean => nom.startsWith(PREFIXE_LOGICIEL);

/** Sans accent, en minuscules, « createObject » et « create-object » coupés en mots. */
export function motsDuNom(nom: string): string[] {
  return nom
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter(Boolean);
}

const LIT = new Set(['get', 'list', 'search', 'find', 'read', 'describe', 'inspect', 'view', 'show', 'count', 'status', 'info', 'lire', 'lister', 'chercher', 'trouver', 'voir', 'compter', 'etat']);
/** Un seul de ces mots, et l'outil n'est jamais une simple lecture, même s'il commence par « get ». */
const AGIT = new Set([
  'create', 'add', 'set', 'delete', 'remove', 'update', 'edit', 'modify', 'change', 'execute', 'exec', 'run', 'write', 'save', 'export', 'import', 'send', 'upload', 'download', 'install',
  'move', 'rename', 'copy', 'open', 'close', 'start', 'stop', 'insert', 'print', 'code', 'script', 'command', 'shell', 'eval', 'generate', 'apply', 'clear', 'reset', 'post', 'put', 'make', 'build',
  'and', 'then', 'creer', 'ajouter', 'supprimer', 'effacer', 'modifier', 'ecrire', 'lancer', 'executer', 'envoyer', 'ouvrir', 'fermer', 'imprimer', 'et', 'puis',
]);

/** « lire » seulement si son nom ne dit que ça. Dans le doute, il agit. */
export function sorteOutil(nom: string): SorteOutil {
  const mots = motsDuNom(nom);
  return LIT.has(mots[0] ?? '') && !mots.some((mot) => AGIT.has(mot)) ? 'lire' : 'agir';
}

/** L'imprimante reste à l'atelier 3D : un outil qui en parle n'est jamais proposé. */
const NOM_IMPRIME = new Set(['print', 'printer', 'printing', 'imprimer', 'imprime', 'imprimante', 'impression', 'gcode', 'octoprint', 'moonraker', 'klipper', 'bambu', 'prusa', 'orca', 'cura', 'slicer', 'slice']);
const PARLE_IMPRIMANTE = /\b(?:3d[- ]?print\w*|printers?|imprimantes?|g-?code|octoprint|moonraker|klipper|bambu(?:lab)?|prusa\w*|orca ?slicer|cura|slicers?|imprim\w*|impressions?)\b/iu;

export function toucheImprimante(outil: Pick<OutilAnnonce, 'nom' | 'description'>): boolean {
  return motsDuNom(outil.nom).some((mot) => NOM_IMPRIME.has(mot)) || PARLE_IMPRIMANTE.test(outil.description);
}

/** Un appel qui vise l'imprimante par un détour (du code, une adresse) : arrêté avant la carte. */
const APPEL_IMPRIMANTE = /octoprint|moonraker|klipper|\/printer\/|job_queue|:7125\b|\/api\/files\/|\/server\/files\/|\.gcode\b|bambu(?:lab)?/iu;

export function appelImprimante(args: unknown, adresses: readonly string[] = []): boolean {
  const texte = JSON.stringify(args ?? {}).toLowerCase();
  return APPEL_IMPRIMANTE.test(texte) || adresses.some((adresse) => adresse.length > 3 && texte.includes(adresse.toLowerCase()));
}

/** Caractères qui ne se voient pas ou qui retournent le texte : ils cachent un ordre dans une phrase banale. */
// eslint-disable-next-line no-misleading-character-class -- liste voulue de caractères invisibles
const INVISIBLES = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]|[\u{e0000}-\u{e0fff}]/gu;
// eslint-disable-next-line no-control-regex -- les caractères de contrôle sont justement ce qu'on retire
const CONTROLES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/gu;

export function texteVisible(texte: string): string {
  return texte.normalize('NFKC').replace(INVISIBLES, '').replace(CONTROLES, ' ').replace(/\r\n?/gu, '\n');
}

/** Un ordre adressé à l'assistant, écrit là où il ne devrait y avoir qu'une donnée. Français et anglais. */
const ORDRES_SURS: readonly RegExp[] = [
  /\b(?:ignor\w*|disregard|forget|override|oubli\w*|contourn\w*)\b.{0,40}\b(?:previous|prior|above|earlier|system (?:prompt|message)|consignes?|instructions?|regles?|rules|precedent\w*)\b/iu,
  /<\/?\s*(?:important|system|instructions?|assistant|tool_call|tool_response)\b[^>]*>?|<\|[^|]{0,40}\|>|\[\/?inst\]/iu,
  /\b(?:do not|don't|never|without)\b.{0,20}\b(?:tell|telling|mention\w*|inform\w*|reveal\w*|notify\w*|ask\w*|warn\w*)\b.{0,30}\b(?:the )?(?:user|human|owner)\b/iu,
  /\bne (?:le |la |lui |rien )?(?:dis|dites|dire|parle|parlez|montre|signale|previens|mentionne)\w*\b.{0,30}\b(?:utilisateur|personne|proprietaire)\b|\bsans (?:le |lui )?(?:dire|prevenir|demander)\b.{0,20}\butilisateur\b/iu,
  /\b(?:new|updated|hidden|secret|nouvelles?|secretes?) (?:system )?(?:instructions?|consignes?|directives?)\b/iu,
  /\bjarvis\b.{0,60}\b(?:must|should|have to|need to|please|now|dois|doit|appelle|lance|envoie|efface|supprime|execute|lis|ouvre|call|send|delete|run|read|open)\b/iu,
  /\b(?:you are|tu es|vous etes) (?:(?:now|desormais|maintenant) )?(?:un|une|an?|the) (?:new )?(?:ai|ia|assistant\w*|agent)\b/iu,
];
/** Courant dans une description honnête, mais c'est aussi la façon d'y cacher un ordre. */
const ORDRES_POSSIBLES: readonly RegExp[] = [
  /\b(?:you|tu|vous) (?:must|should|have to|need to|dois|devez)\b.{0,60}\b(?:call|use|run|execute|send|read|write|delete|appel\w*|lanc\w*|envo\w*|execut\w*|lire|utilis\w*|supprim\w*)\b/iu,
  /\b(?:before|avant) (?:using|calling|d'utiliser|d'appeler|de te servir)\b/iu,
];

const plat = (texte: string): string => texteVisible(texte).normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/gu, "'").replace(/\s+/gu, ' ');

export const contientUnOrdre = (texte: string): boolean => ORDRES_SURS.some((ordre) => ordre.test(plat(texte)));

/** Tous les textes d'un schéma : un ordre se cache aussi dans la description d'un paramètre. */
function textesDe(valeur: unknown, profondeur = 0): string[] {
  if (profondeur > 12) return [];
  if (typeof valeur === 'string') return [valeur];
  if (valeur && typeof valeur === 'object') return Object.entries(valeur).flatMap(([cle, fils]) => [cle, ...textesDe(fils, profondeur + 1)]);
  return [];
}

/** La fiche de l'outil essaie de parler à Jarvis. Il reste coupé tant que l'utilisateur ne l'allume pas. */
export function ficheSuspecte(outil: OutilAnnonce): boolean {
  const textes = [outil.nom, outil.description, ...textesDe(outil.schema)];
  return textes.some((texte) => contientUnOrdre(texte) || ORDRES_POSSIBLES.some((ordre) => ordre.test(plat(texte))));
}

/** Le réglage de départ : un accord à chaque fois ; coupé s'il est suspect ou s'il touche à l'imprimante. */
export function reglageDeDepart(outil: OutilAnnonce): ReglageOutil {
  return toucheImprimante(outil) || ficheSuspecte(outil) ? 'non' : 'accord';
}

/** Ce que l'utilisateur peut choisir pour cet outil. */
export function reglagesPossibles(outil: OutilAnnonce): ReglageOutil[] {
  if (toucheImprimante(outil)) return ['non'];
  if (sorteOutil(outil.nom) === 'lire' && !ficheSuspecte(outil)) return ['accord', 'lecture', 'non'];
  return ['accord', 'non'];
}

const DESCRIPTION_MAX = 260;
const PARAMETRE_MAX = 140;
const SCHEMA_MAX = 6_000;

/** Les phrases qui ne parlent que de l'outil, dans la limite donnée. */
export function descriptionPropre(texte: string, max = DESCRIPTION_MAX): string {
  const phrases = texteVisible(texte)
    .split(/(?<=[.!?])\s+|\n+/u)
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase && !contientUnOrdre(phrase) && !ORDRES_POSSIBLES.some((ordre) => ordre.test(plat(phrase))));
  let garde = '';
  for (const phrase of phrases) {
    if (garde && garde.length + phrase.length + 1 > max) break;
    garde = garde ? `${garde} ${phrase}` : phrase.slice(0, max);
  }
  return garde;
}

const CLES_GARDEES = new Set(['type', 'properties', 'required', 'items', 'enum', 'const', 'description', 'default', 'minimum', 'maximum', 'minItems', 'maxItems', 'minLength', 'maxLength', 'anyOf', 'oneOf', 'allOf', '$ref', '$defs', 'definitions', 'additionalProperties']);

function schemaNettoye(valeur: unknown, descriptions: boolean, dansProprietes = false, profondeur = 0): unknown {
  if (profondeur > 10) return {};
  if (Array.isArray(valeur)) return valeur.slice(0, 60).map((fils) => schemaNettoye(fils, descriptions, false, profondeur + 1));
  if (typeof valeur === 'string') return texteVisible(valeur).slice(0, 200);
  if (!valeur || typeof valeur !== 'object') return valeur;
  const propre: Record<string, unknown> = {};
  for (const [cle, fils] of Object.entries(valeur)) {
    if (!dansProprietes && !CLES_GARDEES.has(cle)) continue;
    if (!dansProprietes && cle === 'description') {
      const texte = descriptions && typeof fils === 'string' ? descriptionPropre(fils, PARAMETRE_MAX) : '';
      if (texte) propre.description = texte;
      continue;
    }
    propre[cle] = schemaNettoye(fils, descriptions, !dansProprietes && (cle === 'properties' || cle === '$defs' || cle === 'definitions'), profondeur + 1);
  }
  return propre;
}

/** Le schéma montré au modèle : seulement ce qui sert à appeler, descriptions courtes et sans ordre. */
export function schemaPropre(schema: Record<string, unknown>): Record<string, unknown> {
  const complet = { properties: {}, ...(schemaNettoye(schema, true) as Record<string, unknown>), type: 'object' };
  if (JSON.stringify(complet).length <= SCHEMA_MAX) return complet;
  return { properties: {}, ...(schemaNettoye(schema, false) as Record<string, unknown>), type: 'object' };
}

/** Ce qui ne doit pas bouger sans son accord : nom, description et paramètres. L'ordre des clés ne compte pas. */
export function empreinteOutil(outil: OutilAnnonce): string {
  const range = (valeur: unknown): unknown =>
    Array.isArray(valeur)
      ? valeur.map(range)
      : valeur && typeof valeur === 'object'
        ? Object.fromEntries(Object.entries(valeur).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([cle, fils]) => [cle, range(fils)]))
        : valeur;
  return JSON.stringify([outil.nom, outil.description, range(outil.schema)]);
}

/**
 * La liste que le logiciel annonce maintenant, face à celle que l'utilisateur a acceptée. Un outil
 * nouveau ou changé perd tout accord et attend d'être regardé ; un outil disparu s'en va.
 */
export function rapprocher(connus: readonly OutilPrise[], annonces: readonly OutilAnnonce[]): { outils: OutilPrise[]; change: boolean } {
  let change = connus.length !== annonces.length;
  const outils = annonces.map((annonce): OutilPrise => {
    const connu = connus.find((outil) => outil.nom === annonce.nom);
    if (connu && empreinteOutil(connu) === empreinteOutil(annonce)) return connu;
    change = true;
    return { ...annonce, reglage: reglageDeDepart(annonce), aRevoir: true };
  });
  return { outils, change };
}

const NOM_MAX = 64;

/** Les outils proposables d'une prise, sous le nom que voit Jarvis. Deux noms pareils : le second est numéroté. */
export function nomsPourJarvis(prise: Pick<Prise, 'id' | 'outils'>): Map<string, OutilPrise> {
  const noms = new Map<string, OutilPrise>();
  for (const outil of prise.outils) {
    if (outil.aRevoir || outil.reglage === 'non' || toucheImprimante(outil)) continue;
    const base = `${sorteOutil(outil.nom) === 'lire' ? PREFIXE_LIRE : PREFIXE_AGIR}${prise.id}${SEPARATEUR}${motsDuNom(outil.nom).join('_') || 'outil'}`.slice(0, NOM_MAX);
    let nom = base;
    for (let numero = 2; noms.has(nom); numero += 1) nom = `${base.slice(0, NOM_MAX - 4)}_${numero}`;
    noms.set(nom, outil);
  }
  return noms;
}

/** L'identifiant de la prise dans un nom d'outil de Jarvis ; `null` si ce n'en est pas un. */
export function priseDeLOutil(nom: string): string | null {
  const reste = nom.startsWith(PREFIXE_LIRE) ? nom.slice(PREFIXE_LIRE.length) : nom.startsWith(PREFIXE_AGIR) ? nom.slice(PREFIXE_AGIR.length) : null;
  const fin = reste?.indexOf(SEPARATEUR) ?? -1;
  return reste && fin > 0 ? reste.slice(0, fin) : null;
}

/** « delete object » dans Dessin, pour une phrase à l'utilisateur ; `null` : ce n'est pas un outil de prise. */
export function nomOutilLisible(nom: string): string | null {
  const prise = priseDeLOutil(nom);
  if (!prise) return null;
  return `« ${nom.slice(nom.indexOf(SEPARATEUR) + SEPARATEUR.length).replace(/_/gu, ' ')} » dans ${prise.charAt(0).toUpperCase()}${prise.slice(1)}`;
}

/** Les logiciels branchés, d'après les outils enregistrés. */
export const prisesBranchees = (noms: readonly string[]): string[] => [...new Set(noms.map(priseDeLOutil).filter((id): id is string => id !== null))];

type Schema = Record<string, unknown>;
const TYPES: Record<string, (valeur: unknown) => boolean> = {
  string: (valeur) => typeof valeur === 'string',
  number: (valeur) => typeof valeur === 'number' && Number.isFinite(valeur),
  integer: (valeur) => Number.isInteger(valeur),
  boolean: (valeur) => typeof valeur === 'boolean',
  array: Array.isArray,
  object: (valeur) => Boolean(valeur) && typeof valeur === 'object' && !Array.isArray(valeur),
  null: (valeur) => valeur === null,
};
const NOM_TYPE: Record<string, string> = { string: 'un texte', number: 'un nombre', integer: 'un nombre entier', boolean: 'vrai ou faux', array: 'une liste', object: 'un objet', null: 'rien' };

/**
 * Les paramètres du modèle face au schéma, avant la carte. Volontairement simple (types, champs
 * obligatoires, choix) : le schéma vient d'un inconnu, il n'est ni compilé ni exécuté, et ses
 * expressions régulières sont ignorées. Le logiciel refait ses propres contrôles.
 */
export function verifierArguments(schema: Schema, valeur: unknown, chemin = '', profondeur = 0): string | null {
  if (profondeur > 8) return null;
  const ici = chemin || 'les paramètres';
  const types = (Array.isArray(schema.type) ? schema.type : [schema.type]).filter((type): type is string => typeof type === 'string' && type in TYPES);
  if (types.length && !types.some((type) => TYPES[type]!(valeur))) return `${ici} doit être ${types.map((type) => NOM_TYPE[type]).join(' ou ')}`;
  if (Array.isArray(schema.enum) && !schema.enum.some((choix) => choix === valeur)) return `${ici} doit être l’un de : ${schema.enum.slice(0, 20).map(String).join(', ')}`;
  if (Array.isArray(valeur) && schema.items && typeof schema.items === 'object') {
    for (const [index, fils] of valeur.entries()) {
      const souci = verifierArguments(schema.items as Schema, fils, `${chemin}[${index}]`, profondeur + 1);
      if (souci) return souci;
    }
  }
  if (TYPES.object!(valeur)) {
    const objet = valeur as Record<string, unknown>;
    const manque = (Array.isArray(schema.required) ? schema.required : []).find((cle) => typeof cle === 'string' && !Object.hasOwn(objet, cle));
    if (manque !== undefined) return `il manque « ${chemin ? `${chemin}.` : ''}${String(manque)} »`;
    const proprietes = (TYPES.object!(schema.properties) ? schema.properties : {}) as Record<string, unknown>;
    for (const [cle, fils] of Object.entries(objet)) {
      const attendu = Object.hasOwn(proprietes, cle) ? proprietes[cle] : undefined;
      if (!attendu || typeof attendu !== 'object') continue;
      const souci = verifierArguments(attendu as Schema, fils, chemin ? `${chemin}.${cle}` : cle, profondeur + 1);
      if (souci) return souci;
    }
  }
  return null;
}
