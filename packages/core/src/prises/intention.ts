/**
 * Quand une phrase est pour un logiciel branché, et lesquels de ses outils montrer (carte 15g).
 * Par règles, sans modèle. Aucune prise branchée : rien n'est jamais reconnu.
 */
import type { ChatMessage } from '../types.js';
import { estOutilLogiciel, motsDuNom, priseDeLOutil, prisesBranchees } from './outils.js';

/** Un petit modèle se perd au-delà. */
export const OUTILS_PAR_TOUR = 10;

const plat = (texte: string): string =>
  texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/gu, "'").replace(/[^\p{L}\p{N}'.,;:?!-]+/gu, ' ').trim();

/** « free cad », « free-cad », « FreeCAD » : la dictée coupe les noms. */
const motif = (id: string): string => id.split('').join('[ -]?');
const nomme = (phrase: string, id: string): boolean => new RegExp(`(?<![a-z0-9])${motif(id)}(?![a-z0-9])`, 'u').test(phrase);

/** Parler du logiciel n'est pas s'en servir : l'ouvrir, l'installer, l'apprendre, en chercher la documentation. */
const PARLE_DU_LOGICIEL =
  /\b(?:c'est quoi|qu'est-ce que|comment|pourquoi|tutos?|tutoriels?|(?:un|des|les) cours|videos?|apprendre|appren\w*|telecharg\w*|install\w*|mise a jour|mets? a jour|version|gratuit|prix|internet|google|web|youtube|meilleur|compar\w*|difference|connais|rappel\w*|retiens|souviens|(?:ma|mes) (?:listes?|notes?)|taches?|minuteur|reveil|mail|agenda)\b|^(?:jarvis[ ,]+)?note[ sz]/u;
/** « Je travaille dans Blender depuis deux ans » : il raconte. « Je voudrais que… » demande. */
const RACONTE = /^(?:jarvis[ ,]+)?(?:hier|ce matin|mon |ma |mes |il |elle |ils |elles |on (?!peut|pourrait)|j'(?!aimerais|ai besoin)|je (?!veux|voudrais|souhait))/u;
const PROGRAMME = (id: string): RegExp => new RegExp(`^(?:jarvis[ ,]+)?(?:(?:tu )?(?:peux|veux|pourrais)(?:[ -]tu)? )?(?:ouvr\\w*|lanc\\w*|demarr\\w*|ferm\\w*|quitt\\w*|relanc\\w*|arret\\w*)(?:[ -]moi)? (?:le logiciel |l'appli(?:cation)? )?${motif(id)}[ .!?]*$`, 'u');
const IMPRIME = /\b(?:imprim\w*|impression|plateau|filament|gcode)\b/u;

/** « Dans Blender, ajoute un cube », « avec FreeCAD… », « Blender, supprime la lampe », « demande à Blender… ». */
function sEnSert(phrase: string, id: string): boolean {
  const nom = motif(id);
  return (
    new RegExp(`\\b(?:dans|avec|via|depuis|sous|sur)(?: le logiciel| mon| ma)? ${nom}(?![a-z0-9])`, 'u').test(phrase) ||
    new RegExp(`\\b(?:scene|document|projet|fichier|objets?|pieces?|modele)s?(?: ouverte?)?(?: de| d')? ?${nom}(?![a-z0-9])`, 'u').test(phrase) ||
    new RegExp(`\\b(?:demande|dis|envoie)(?: |-)(?:a|vers) ${nom}(?![a-z0-9])`, 'u').test(phrase) ||
    new RegExp(`^(?:jarvis[ ,]+)?(?:et )?${nom}[ ]?[,:]`, 'u').test(phrase)
  );
}

/** Les logiciels branchés dont la phrase demande de se servir. `branches` : `prisesBranchees`. */
export function logicielsVises(texte: string, branches: readonly string[]): string[] {
  if (!branches.length) return [];
  const phrase = plat(texte);
  // Une longue demande n'est jamais jugée sur un mot du milieu : seul son début dit à qui elle parle.
  const debut = phrase.slice(0, 400);
  if (IMPRIME.test(debut)) return [];
  return branches.filter((id) => {
    const nom = new RegExp(motif(id), 'gu');
    return sEnSert(debut, id) && !PROGRAMME(id).test(debut) && !RACONTE.test(debut) && !PARLE_DU_LOGICIEL.test(debut.replace(nom, ' '));
  });
}

/** « Mets-le en rouge », « et supprime la lampe », juste après un travail dans un logiciel branché. */
const SUITE =
  /^(?:jarvis[ ,]+)?(?:(?:et|puis|maintenant|ensuite|non)[ ,]+)*(?:\p{L}+-(?:le|la|les|lui|leur|en|y)(?![\p{L}])|(?:ajout|supprim|enlev|retir|effac|cree|chang|deplac|renomm|tourn|agrandi|redui|modifi)\w* |(?:fais|mets) (?:un |une |le |la |les )|combien )/u;

export function suiteDuLogiciel(texte: string, history: readonly ChatMessage[], branches: readonly string[]): boolean {
  if (!branches.length) return false;
  const phrase = plat(texte);
  return phrase.length <= 120 && SUITE.test(phrase) && !PARLE_DU_LOGICIEL.test(phrase) && !IMPRIME.test(phrase) && logicielDAvant(history) !== null;
}

/** Le logiciel dont on s'est servi au dernier échange. `history` peut finir par la phrase du tour. */
export function logicielDAvant(history: readonly ChatMessage[]): string | null {
  const avant = history.at(-1)?.role === 'user' ? history.slice(0, -1) : history;
  for (let index = avant.length - 1; index >= 0; index -= 1) {
    const message = avant[index]!;
    if (message.role === 'user') return null;
    if (message.role === 'tool' && estOutilLogiciel(message.toolName ?? '')) return priseDeLOutil(message.toolName!);
  }
  return null;
}

/** Les verbes et les objets dits en français, et leurs mots dans les noms d'outils, presque toujours en anglais. */
const EN_ANGLAIS: readonly [RegExp, readonly string[]][] = [
  [/\b(?:cree\w*|creer|fais|faire|ajout\w*|dessin\w*|modelis\w*|construi\w*|mets|met|pose)\b/u, ['create', 'add', 'make', 'insert', 'new', 'build']],
  [/\b(?:suppr\w*|enlev\w*|retir\w*|effac\w*|vire\w*)\b/u, ['delete', 'remove', 'clear']],
  [/\b(?:chang\w*|modif\w*|mets|met|renomm\w*|agrandi\w*|redui\w*|tourn\w*|deplac\w*|bouge\w*)\b/u, ['edit', 'update', 'set', 'modify', 'rename', 'move', 'rotate', 'scale', 'transform']],
  [/\b(?:couleur|rouge|bleu\w*|vert\w*|jaune|noir\w*|blanc\w*|materiau|matiere|texture)\b/u, ['material', 'color', 'colour', 'texture']],
  [/\b(?:quoi|quel\w*|combien|liste\w*|montr\w*|regard\w*|y a|contient|dis)\b/u, ['get', 'list', 'info', 'show', 'read', 'find', 'describe']],
  [/\b(?:enregistr\w*|sauv\w*|export\w*)\b/u, ['save', 'export']],
  [/\b(?:objets?|pieces?|cube|boite|cylindre|sphere)\b/u, ['object', 'objects', 'part', 'parts', 'shape', 'primitive']],
  [/\bscene\b/u, ['scene']],
  [/\bdocuments?\b/u, ['document', 'documents', 'doc']],
];

/**
 * Les outils à montrer pour cette phrase, au plus `OUTILS_PAR_TOUR` : ceux des logiciels nommés, sinon
 * du dernier utilisé, sinon tous. Trop nombreux : les plus proches de la phrase, puis les lectures.
 */
export function outilsDuTour(noms: readonly string[], demande: string, avant: { history?: readonly ChatMessage[]; before?: readonly string[] } = {}, max = OUTILS_PAR_TOUR): string[] {
  const outils = noms.filter(estOutilLogiciel);
  const branches = prisesBranchees(outils);
  const phrase = plat(demande);
  const nommes = branches.filter((id) => nomme(phrase, id));
  const dernier = logicielDAvant(avant.history ?? []);
  const avantNomme = branches.filter((id) => nomme(plat(avant.before?.at(-1) ?? ''), id));
  const vises = nommes.length ? nommes : dernier && branches.includes(dernier) ? [dernier] : avantNomme.length ? avantNomme : branches;
  const candidats = outils.filter((nom) => vises.includes(priseDeLOutil(nom) ?? ''));
  if (candidats.length <= max) return candidats;
  const cherches = new Set([...motsDuNom(demande).filter((mot) => mot.length > 3), ...EN_ANGLAIS.filter(([dit]) => dit.test(phrase)).flatMap(([, mots]) => mots)]);
  const note = (nom: string): number =>
    motsDuNom(nom.slice(nom.indexOf('__') + 2)).filter((mot) => cherches.has(mot)).length * 2 + (nom.startsWith('logiciel_lire_') ? 1 : 0);
  const choisis = new Set([...candidats].sort((a, b) => note(b) - note(a)).slice(0, max));
  // L'ordre du logiciel est gardé : il range souvent ses outils du plus simple au plus rare.
  return candidats.filter((nom) => choisis.has(nom));
}
