/**
 * Dossiers, fichiers et papiers de l'utilisateur, lus par des règles (mission « outils manquants », lot 5b).
 * Pur, sans modèle.
 *
 * - « Crée un dossier Vacances sur le bureau » : tout est dit, l'outil est appelé avec sa carte ;
 * - « non, dans Documents », « non, plutôt Voyage » juste après : refait avec les paramètres du tour
 *   d'avant, sans rien effacer ;
 * - « cherche le devis du toit », « retrouve mon contrat » : ses papiers sont sur le PC. La mesure du
 *   25 décembre 2026 les cherchait sur Internet, ou dans la mémoire.
 */
import { foldRequest } from './teamIntents.js';

export const CREATE_FOLDER_TOOL = 'create_folder';
export const WRITE_FILE_TOOL = 'fichier_ecrire';

/** Les emplacements de `create_folder`, et ce qu'on en dit. */
export type FolderPlace = 'desktop' | 'documents' | 'downloads' | 'home';
export const PLACE_SAID: Readonly<Record<FolderPlace, string>> = {
  desktop: 'sur le bureau',
  documents: 'dans Documents',
  downloads: 'dans Téléchargements',
  home: 'dans ton dossier personnel',
};
/** Le nom que comprend `fichier_ecrire`. */
export const PLACE_FOLDER: Readonly<Record<FolderPlace, string>> = { desktop: 'Bureau', documents: 'Documents', downloads: 'Téléchargements', home: '' };

const PLACES = String.raw`(?:(?:sur|dans) (?:le |mon |mes |les )?(?:dossier )?(bureau|desktop|documents?|mes documents|telechargements?))`;
const WHOLE_PLACE = new RegExp(`^(?:mets[- ]le |mets[- ]la |plutot |cree[- ]le )?${PLACES}$`, 'u');

function placeNamed(word: string): FolderPlace {
  if (/^(?:bureau|desktop)$/u.test(word)) return 'desktop';
  return /^telech/u.test(word) ? 'downloads' : 'documents';
}

/** « Dans Documents », « sur le bureau » : rien d'autre qu'un emplacement connu. */
export function placeOnly(text: string): FolderPlace | null {
  const found = WHOLE_PLACE.exec(foldRequest(text).replace(/[ .!?…]+$/u, '').replace(/['-]/gu, ' ').replace(/^(mets|cree) (le|la) /u, '$1-$2 '))?.[1];
  return found ? placeNamed(found) : null;
}

const NEW_FOLDER = new RegExp(
  `^(?:(?:me|m) )?(?:cree[rsz]?|cre|fais|fait|faire|fe|fabrique[rsz]?|ajoute[rsz]?)(?: moi)? (?:un |le |1 )?(?:nouveau |nouvo )?(?:dossiers?|dossie[rz]?|repertoire)(?: (?:appele|nomme|qui s appelle|du nom de|au nom de))? (.+?)(?: ${PLACES})?$`,
  'u',
);
/** « Un dossier de photos », « un dossier pour les factures », « dans mon Drive » : pas un nom dicté. */
const NOT_A_FOLDER_NAME =
  /(?:^| )(?:pour|avec|dans|sur|qui|que|dont|et|puis|ou|chez|sous|a cote|contenant|partage|drive|google|gmail|mail|spotify|playlist|compresse|zip|zippe)(?: |$)|^(?:de|du|des|d|la|le|les|l|mon|ma|mes|un|une|ce|cette|au|aux|a|en) /u;

/** Le nom et l'emplacement d'un dossier à créer. `start` : où le nom commence dans `plain`. */
export function newFolder(plain: string): { start: number; end: number; place: FolderPlace } | null {
  const match = NEW_FOLDER.exec(plain);
  const name = match?.[1]?.trim();
  if (!match || !name || name.split(' ').length > 5 || NOT_A_FOLDER_NAME.test(name)) return null;
  const tail = match[2] ? plain.length - plain.slice(0, plain.length - match[2].length).lastIndexOf(name) : plain.length - plain.lastIndexOf(name);
  const start = plain.length - tail;
  return { start, end: start + name.length, place: match[2] ? placeNamed(match[2]) : 'documents' };
}

/** Un nom de dossier ou de fichier acceptable : court, sans chemin ni signe refusé par Windows. */
export const isPlainName = (name: string): boolean => name.length > 0 && name.length <= 80 && !/[\\/:*?"<>|]|\.\./u.test(name);

/* ------------------------------------------------------------------ */
/* Ses papiers                                                         */
/* ------------------------------------------------------------------ */

const PAPER =
  '(?:devis?|contrats?|factures?|c\\.?v\\.?|curriculum(?: vitae)?|attestations?|quittances?|bulletins? de (?:paie|paye|salaire)|fiches? de (?:paie|paye|salaire)|avis d.impots?(?:ition)?|releves? (?:de compte|bancaires?)|rib|ordonnances?|bail|diplomes?|passeports?|carte grise|carte d.identite|permis|constat|garanties?|bons? de (?:commande|livraison)|tickets? de caisse|lettres? de motivation|budgets?|budjets?|(?:fichiers?|fichie[sz]?|documents?) (?:de |du |des |d.)?[a-z0-9]{2,})(?![a-z])';
const LOOKS_FOR = '(?:re)?(?:cherche|trouve)[rsz]?(?:[- ]?(?:moi|mwa|moa))?|recherche[rsz]?(?:[- ]?moi)?|(?:c.est |il est |elle est )?ou (?:est|sont|se trouvent?|j.ai mis|ai[- ]je mis|j.ai range)|tu sais ou (?:est|sont)|tu (?:as|aurais) (?:vu )?|sors[- ]moi|ressors[- ]moi';
const OWN_PAPER = new RegExp(`^(?:(?:tu peux |peux[- ]tu |est[- ]ce que tu peux |j.aimerais que tu |il faut que tu |je )?(?:me )?)(?:${LOOKS_FOR}|cherche) (?:le |la |les |l.|mon |ma |mes |ce |cette |notre |nos )(?:dernier |derniere |vieux |ancien |ancienne |nouveau |nouvelle |deux )?${PAPER}`, 'u');
/** Ailleurs que sur le PC, ou un papier qui n'est pas le sien : un modèle à remplir, un prix, une définition. */
const NOT_OWN =
  /\b(?:internet|web|en ligne|google|drive|gmail|e?-?mails?|agenda|wikipedia|site|prix|tarif|cout|modele|type|exemple|gratuit|definition|explique|comment|pourquoi|meilleure?|moins cher|legal|loi|garantie (?:legale|constructeur)|du gouvernement|supprime|efface|note|liste|memoire|souvenir|spotify|morceau|chanson)\b/u;

/**
 * « Cherche le devis du toit », « retrouve mon contrat », « trouve mwa le fichié du budjet » : ce sont ses
 * fichiers. « Cherche un devis pour refaire le toit » n'en est pas un : l'article dit que le papier existe.
 */
export function looksForOwnPaper(text: string): boolean {
  const plain = foldRequest(text).replace(/[ .!?…]+$/u, '').replace(/^(?:(?:dis|jarvis|hey|ok|bon|alors|euh+)[ ,]+)+/u, '');
  return OWN_PAPER.test(plain) && !NOT_OWN.test(plain);
}
