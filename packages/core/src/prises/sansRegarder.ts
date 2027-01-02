/**
 * Ce que l'équipe Logiciels peut dire d'un tour où rien n'a été ouvert dans le logiciel (carte 15g).
 *
 * Quatre fois, une liste de ce qu'il ne fallait pas laisser passer a laissé passer autre chose (« La scène est vide,
 * veux-tu que j'ajoute un cube ? »). Ici, c'est l'inverse : du texte du modèle, seule sort une question courte qui a la
 * forme d'une question du début à la fin. Tout le reste est remplacé par une phrase de Jarvis.
 */
const POLITESSE = String.raw`(?:(?:d'accord|ok|bien sûr|très bien|parfait|entendu|compris|avec plaisir|volontiers|pas de problème)[ ]?[.,!:] ?)?`;
const QUEL = String.raw`(?:à |de |en |dans |sur |avec |pour |sous )?(?:quels?|quelles?|lequel|laquelle|lesquels|lesquelles|quoi|combien de)`;
const TU_VEUX = String.raw`(?:(?:est-ce que )?(?:tu|vous) (?:veux|voulez|voudrais|voudriez|préfères|préférez|souhaites|souhaitez|parles|parlez)|(?:veux|voudrais|préfères|souhaites|peux|pourrais)-tu|(?:voulez|voudriez|préférez|souhaitez|pouvez|pourriez)-vous)`;
/** « Je mets quelle taille ? », « il doit faire quelle taille ? », « c'est quel objet ? » */
const QUEL_APRES = String.raw`(?:c'est|(?:je|on) (?:le |la |les |l')?(?:mets|fais|prends|choisis)|(?:il|elle) (?:doit|devrait) \p{L}+) (?:de |en |à )?(?:quels?|quelles?|où)`;
const DEBUT = String.raw`(?:${QUEL}|${QUEL_APRES}|où (?:veux|voulez|voudrais|dois|faut|souhait|je)|comment (?:veux|voulez|voudrais|dois|souhait|je|on)|que (?:veux|voulez|dois|souhait)|qu'est-ce que (?:tu veux|vous voulez|je dois)|${TU_VEUX})`;
/** « … un cube, une sphère ou un cylindre », « … (cube, sphère) » : des choix, un nom chacun. */
const CHOIX = String.raw`(?:, (?:une? |des |en |le |la |les |l'|d'|de )?[\p{L}\d-]+(?: ou [^,.;:!?()–—\n]{1,30})?)*(?: \([\p{L}\d-]+(?:(?:, | ou )[\p{L}\d-]+)*\))?`;
const L_UN_OU_L_AUTRE = String.raw`(?:plutôt )?une? [\p{L}-]+(?:, une? [\p{L}-]+)* ou une? [\p{L}-]+`;
const FORME = new RegExp(String.raw`^${POLITESSE}(?:${L_UN_OU_L_AUTRE}|${DEBUT}(?![\p{L}])[^,.;:!?()–—\n]{0,110}${CHOIX}) ?\?$`, 'u');
/** Une raison ou un constat glissé dans la question (« … puisque la scène est vide ? », « … la lampe qui reste ? »). */
const AFFIRME = /(?<!\p{L})(?:car|parce|puisque?|vu que|comme|sachant|alors que|étant|mais|maintenant|reste\p{L}*|contient|vides?|seule?s?|déjà|encore|y a|n'y|n'est|n'a|ne|qui (?:est|sont|a|ont)|(?:il|elle|cube|scène|sphère|objet)s? (?:est|sont|fait|mesure))(?!\p{L})/u;

/** Le texte n'est-il qu'une question courte posée à l'utilisateur ? Dans le doute, non. */
export function questionSeule(texte: string): boolean {
  const dit = texte.normalize('NFC').toLowerCase().replace(/[’‘]/gu, "'").replace(/\s+/gu, ' ').trim();
  return FORME.test(dit) && !AFFIRME.test(dit);
}

/**
 * « Tu veux garder le cube bleu ? », « lequel des trois ? » : la question suppose ce que personne n'a lu. Un objet dit
 * comme connu, une couleur ou un nombre qui ne sont pas dans la demande : Jarvis dit d'abord qu'il n'a pas regardé.
 */
export function supposeUnContenu(question: string, demande: string): boolean {
  const lire = (texte: string): string => texte.toLowerCase().replace(/[’‘]/gu, "'");
  const connus = new Set(lire(demande).match(/[\p{L}\d]+/gu) ?? []);
  return [...lire(question).matchAll(/(?<!\p{L})(?:(?:le|la|les|des|du|ton|ta|tes) |l'(?!appel|ajout|enl[eè]v|enregistr|effac|agrand|orient|align))([\p{L}\d]+)|(?<!\p{L})(rouges?|bleue?s?|vertes?|verts?|jaunes?|noire?s?|blancs?|blanches?|grise?s?|roses?|deux|trois|quatre|\d+)(?!\p{L})/gu)].some((mot) => !connus.has((mot[1] ?? mot[2])!));
}

export const PAS_ENCORE_REGARDE = "Je n'ai pas encore regardé dans le logiciel.";
/** À la place d'une question qui affirme : la demande reste en attente, rien d'inventé n'est dit. */
export const QUESTION_SANS_REGARDER = `${PAS_ENCORE_REGARDE} Qu'est-ce que tu veux y voir ou y faire, avec le nom exact de l'objet ?`;
export const RIEN_CHANGE = "Je n'ai rien changé dans le logiciel.";
