/**
 * Qui dessine la pièce ? (décisions de l'utilisateur, 21 décembre 2026). Pur : ni réseau ni disque.
 *
 * L'atelier 3D (règles, sans modèle) garde ce qu'il sait faire : il répond tout de suite et sait
 * envoyer à l'imprimante. Les outils 3D (`cao_*`), donnés à la tête (Qwen 4), prennent ce que
 * l'atelier n'a pas : queues d'aronde, pattes de fixation, inserts, nervures, clips… et toute
 * pièce que l'atelier ne connaît pas. Le 7B garde la parole et annonce que la pièce arrive.
 */

/** Réglages lus ici (bloc `orchestra` des réglages). */
export interface ReglagesOutils3d {
  enabled?: boolean | undefined;
  outils3d?: boolean | undefined;
  exemples?: boolean | undefined;
}

/** Outils 3D allumés : chef d'orchestre allumé et réglage pas coupé (absent = allumé). */
export function outils3dOn(orchestra: ReglagesOutils3d | undefined): boolean {
  return orchestra?.enabled === true && orchestra.outils3d !== false;
}

/** Mode « exemples » allumé : chef d'orchestre allumé et réglage pas coupé (absent = allumé). */
export function exemplesOn(orchestra: ReglagesOutils3d | undefined): boolean {
  return orchestra?.enabled === true && orchestra.exemples !== false;
}

/** Dit par Jarvis (le 7B) au moment où il confie une pièce à la tête. */
export const ANNONCE_PIECE_3D =
  'Je passe la main à Qwen 4 pour dessiner ta pièce : elle arrive, ça peut prendre une à deux minutes.';

function plier(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9.,+-]+/g, ' ')
    .trim()} `;
}

/**
 * Ce que seuls les outils 3D savent faire (l'atelier ne l'a pas, ou le prendrait pour autre chose).
 * Les fautes de transcription courantes sont comprises (« queue d'Aaron », « pâte de fixation »).
 */
const SEULEMENT_OUTILS_3D = [
  /\bqueues? d (?:aronde|arondes|aaron|aron|hirondelle)\b/,
  /\battaches? (?:male|males|mal|femelle|femelles)\b/,
  /\b(?:male|mal) femelle\b/,
  /\b(?:patte|pattes|pate|pates) de fixation\b/,
  /\binserts?\b/,
  /\bnervures?\b/,
  /\brainures?\b/,
  // « clip », « platine », « jeu » ont d'autres sens (un clip vidéo, une platine vinyle, un jeu de cartes) : il faut le contexte d'une pièce.
  /\bclips? (?:de fixation|d attache|sur (?:le|la|les|un|une|ce|cette) (?:couvercle|boite|boitier|piece|cote|dessus|dessous|face|bac))\b/,
  /\btrous? fraises?\b/,
  /\bteton\b/,
  /\bplatines?\b.*\d/,
  /\bemboitements?\b/,
  /\bjeu de 0[.,]\d/,
];

/** Une pièce est demandée ou retouchée : un verbe de fabrication, ou des cotes (« une platine de 100 par 60 »). */
const VERBE_PIECE =
  /\b(?:fais|fait|faire|refais|dessine|modelise|cree|creer|concois|fabrique|imprime|prepare|ajoute|rajoute|mets|met|enleve|retire|deplace|il me faut|il me faudrait|je voudrais|je veux|j aimerais)\b|\d/;

/**
 * La phrase demande quelque chose que seuls les outils 3D savent faire : elle va à la tête,
 * même si l'atelier croit la reconnaître (« attache… des bacs du rover » n'est pas un bac).
 */
export function demandeOutils3d(text: string): boolean {
  const t = plier(text);
  if (!VERBE_PIECE.test(t)) return false;
  return SEULEMENT_OUTILS_3D.some((motif) => motif.test(t));
}

const RETOUCHE = [
  /\b(?:largeur|longueur|hauteur|epaisseur|profondeur|diametre|rayon|paroi|parois|cote|cotes)\b/,
  /\bplus (?:large|long|longue|haut|haute|epais|epaisse|grand|grande|petit|petite|fin|fine|court|courte|bas|basse|profond|profonde)\b/,
  /\bmoins (?:large|long|longue|haut|haute|epais|epaisse|grand|grande|profond|profonde)\b/,
  /\b(?:ajoute|rajoute|enleve|retire|supprime|deplace|decale|monte|descends|tourne|agrandis|reduis|elargis|allonge|raccourcis)\b/,
  /\b(?:annule|reviens|retablis|refais)\b/,
  /\b(?:verifie|valide|finalise|tranche|prepare la|prete a imprimer|pret a imprimer|c est bon pour l impression)\b/,
  /\ben (?:petg|asa|pa cf|pacf|pa-cf)\b/,
  /\b(?:la piece|ma piece|cette piece|le trou|la patte|l attache|le couvercle)\b/,
  /\b\d+(?:[.,]\d+)? ?(?:mm|millimetres?|cm)\b/,
];

/**
 * Suite d'une pièce dessinée par les outils 3D dans cette discussion (« fais-la plus large de 10 »,
 * « rajoute un trou », « annule », « vérifie », « en ASA ») : elle retourne à la tête, qui a la pièce.
 */
export function suiteDePiece3d(text: string): boolean {
  const t = plier(text);
  return RETOUCHE.some((motif) => motif.test(t));
}

/** L'utilisateur demande ce que Jarvis sait faire : l'atelier répond lui-même, tout de suite. */
const QUESTION_SUR_L_ATELIER = /\b(?:tu sais|sais tu|tu peux faire quoi|quelles? pieces?|qu est ce que tu|c est quoi)\b/;

/**
 * L'atelier ne connaît pas la pièce demandée (il répondrait « Je ne sais pas encore dessiner ça »
 * ou sa liste de pièces) : la demande passe à la tête et à ses outils 3D.
 * `etapeAtelier` : l'étape de la réponse que l'atelier donnerait ; `enCours` : une pièce de
 * l'atelier est déjà dans la discussion (il garde alors la main).
 */
export function atelierPasseLaMain(text: string, etapeAtelier: string | null | undefined, enCours: boolean): boolean {
  if (enCours || etapeAtelier !== 'choix') return false;
  return !QUESTION_SUR_L_ATELIER.test(plier(text));
}

/**
 * Consigne de la tête quand les outils 3D sont là (à la place de la note « ce n'est pas toi qui
 * dessines » donnée aux autres équipes).
 */
export const NOTE_TETE_OUTILS_3D = [
  'PIÈCES 3D : tu dessines les pièces avec les outils cao_*. Ne décris jamais une pièce, une cote, une durée ou un poids que les outils n’ont pas renvoyés.',
  'Pour une nouvelle pièce : cao_creer_piece, avec ses éléments si la demande en parle. N’utilise que ces noms de dimensions, tels quels (ce que tu ne donnes pas prend une valeur raisonnable) :',
  '- gabarits : boite_couvercle (longueur, largeur, hauteur, epaisseur_paroi, epaisseur_fond, rayon_conge, avec_couvercle 0 ou 1, epaisseur_couvercle, hauteur_levre) ; support (largeur, profondeur, hauteur, epaisseur, hauteur_rebord, diametre_trou) ; entretoise (diametre_exterieur, diametre_interieur, hauteur) ; equerre (longueur_a et longueur_b : les deux ailes, largeur, epaisseur de 1.2 à 12, avec_nervure 0 ou 1, diametre_trou : ses trous de vis sont déjà prévus, n’ajoute pas d’élément « trou » pour eux) ; attache_male_femelle (longueur, largeur, hauteur) ; plaque (longueur, largeur, epaisseur, rayon_conge) ; bloc (longueur, largeur, hauteur, rayon_conge) ; cylindre (diametre, hauteur).',
  '- éléments : patte_fixation (largeur, longueur, epaisseur, diametre_trou) ; equerre (largeur, longueur, epaisseur) ; bloc (longueur, largeur, hauteur) ; cylindre (diametre, hauteur : un téton) ; trou (diametre, profondeur ; 0 = traversant) ; trou_fraise (diametre, diametre_tete, profondeur) ; trou_insert (filetage : 3 pour M3, 4 pour M4) ; rainure (longueur, largeur, profondeur) ; nervure (longueur, hauteur, epaisseur) ; attache_male et attache_femelle (hauteur) ; clip (largeur, longueur, epaisseur, crochet).',
  'Un élément se pose sur une face (dessus, dessous, avant, arriere, gauche, droite), à une position [u, v] en millimètres depuis le centre de la face ; « bas », « haut », « gauche », « droite » ou « centre » à la place d’un nombre le cale contre ce bord. Pour un trou de vis de 4 : diametre 4.5 ; de 3 : 3.4. Si un outil répond qu’un nom est inconnu, il donne les bons noms : corrige et recommence une seule fois.',
  'Pour une retouche de la pièce en cours : cao_lire_dimensions si tu ne connais pas ses noms, puis cao_changer_dimension, cao_ajouter_element, cao_deplacer_element, cao_regler_element, cao_retirer_element ; « annule » : cao_annuler.',
  'Les cotes sont en millimètres. « 120 par 80 par 40 » : longueur, largeur, hauteur. Une cote indispensable manque : pose une seule question, n’invente pas.',
  'Matière : PETG, sauf si l’utilisateur en demande une autre (il n’a que du PETG). En ASA ou en PA-CF, préviens-le en une phrase que le jeu des emboîtements n’est pas vérifié pour cette matière (valeurs recopiées du PETG).',
  'Les jeux d’emboîtement sont réglés tout seuls (bacs du rover V3.7). Si un outil refuse (jeu hors référence, pièce trop grande, paroi trop fine), dis-le tel quel et propose la valeur acceptée : ne contourne pas le refus.',
  'Quand la pièce convient ou que l’utilisateur veut l’imprimer : cao_finaliser_piece, puis donne son résumé (durée, grammes, supports) et le dossier des fichiers. Rien n’est envoyé à l’imprimante par ces outils.',
  'Jarvis a aussi un atelier qui fait tout seul les pièces simples (boîte, bac à compartiments, crochet, support de téléphone, boîtier Raspberry Pi ou ESP32) et envoie à l’imprimante : pour imprimer une pièce de l’atelier, l’utilisateur le lui dit simplement (« imprime-la »).',
].join('\n');
