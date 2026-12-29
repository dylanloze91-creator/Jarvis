/**
 * Ce qui entoure une recherche vérifiée (carte 10, morceau 3) : de quelle voiture ou machine de la fiche on
 * parle, la réponse déjà au carnet, et ce que l'utilisateur en dit ensuite. Des règles seules, sans modèle.
 */
import { ajouterAuCarnet, CARNET_VALIDITE_PRIX_JOURS, consulterCarnet, direDate, normaliserQuestion, SYNONYMES, type CarnetSavoir, type EntreeCarnet } from './carnet.js';
import { blocSources, type Enquete } from './enquete.js';
import { choisirElement, contientMot, elementsDeLaFiche, MARQUES_VOITURE, motsDuNom, type ElementMonde, type FicheMonde } from './monde.js';
import { analyserQuestion, sujetDangereux } from './questions.js';
import type { Confiance, SourceSavoir } from './sources.js';
import { attendUneValeur, conformite } from './attendu.js';
import { roleDemande, valeurDemandee } from './roles.js';
import { memeValeur, valeursDansTexte, type ValeurSavoir } from './valeurs.js';
import { sansAccents } from './verification.js';

const plat = (texte: string): string => sansAccents(texte).replace(/[’'-]/g, ' ').replace(/[.!?,;:«»"]/g, ' ').replace(/\s+/g, ' ').trim();

const MA_VOITURE = /(?<![\p{L}])((?:ma|la)\s+(?:voiture|bagnole|caisse|auto|camionnette|moto)|mon\s+(?:v[ée]hicule|auto|utilitaire|camion|fourgon))(?![\p{L}])/iu;
const MA_MACHINE = /(?<![\p{L}])((?:mon|l['’])\s*imprimante(?: 3d)?|(?:mon|le)\s+(?:traceur|plotter)|ma\s+(?:d[ée]coupeuse|machine(?: de d[ée]coupe)?))(?![\p{L}])/iu;

/** Seuls les véhicules et les machines servent ici : le nom d'un projet n'a rien à faire dans une recherche. */
const utiles = (fiche: FicheMonde): FicheMonde => ({ ...fiche, materiel: [], projets: [] });

/** Les noms qui font d'une phrase une question de savoir (« quelle pression pour les pneus de la Zoé ? »). */
export const nomsDeLaFiche = (fiche: FicheMonde): string[] => [
  ...fiche.vehicules.map((vehicule) => vehicule.modele).filter((modele) => /[a-z]{3}/i.test(modele)),
  ...fiche.machines.map((machine) => machine.nom),
];

const ROMAINS: Readonly<Record<string, string>> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
const version = (mot: string): string => ROMAINS[mot] ?? mot;
/** « Classe », « Série » : sans ce qui suit, le mot ne désigne aucun modèle. */
const GAMME = /^(?:classe|serie|model|modele|type|phase|mark)$/;

/** La question nomme un cousin : « Clio 2 » pour une Clio IV, « Classe C » pour une Classe A, « K2 » pour une K1. */
function autreVersion(question: string, nom: string, details = ''): boolean {
  // « 1.5 » reste un seul mot : ce n'est pas la Clio 1.
  // « 1,5 A » est un courant ; « 1.2 à essence », un moteur.
  const phrase = plat(question.replace(/\d+[.,]\d+ ?A(?![\p{L}'’])/gu, ' ').replace(/(\d)[.,](\d)/g, '$1_$2'));
  const mots = plat(nom).split(' ');
  for (const [index, mot] of mots.entries()) {
    const code = /^([a-z]+)(\d+)([a-z]*)$/.exec(mot);
    if (code && !contientMot(phrase, mot) && new RegExp(`(?<![a-z0-9])${code[1]} ?\\d`).test(phrase)) return true;
    if (!motsDuNom(mot).length) continue;
    const suffixe = mots[index + 1] ?? '';
    const lettre = /^[a-z]$/.test(suffixe) && !ROMAINS[suffixe];
    const dit = new RegExp(`(?<![a-z0-9])${mot} ((?:1?\\d|20)(?![_\\d]| (?:ch|cv|kw|portes?|places?|litres?|ans?|km|volts?|v|bars?|vitesses?|cylindres?)(?![a-z]))|i{1,3}|iv|vi{0,3}|ix|x${lettre ? '|[a-z]' : ''})(?![a-z0-9])`).exec(phrase)?.[1];
    if (dit ? version(dit) !== version(suffixe) : GAMME.test(mot) && contientMot(phrase, mot)) return true;
  }
  const annee = /(?<!\d)(?:19[5-9]\d|20\d\d)(?!\d)/.exec(phrase)?.[0];
  if (annee && !contientMot(plat(details), annee)) return true;
  // « 2,4 bars » n'est pas un moteur.
  const dite = new RegExp(`(?<![\\d_])(\\d_\\d)(?![\\d_])(?= ?(?:l|litres?|d?ci|hdi|e hdi|bluehdi|tdi|tce|tsi|tfsi|gti|cdi|jtd|vti|thp|crdi|multijet|puretech|ecoboost|essence|diesel|16v)(?![a-z]))|(?<=(?<![a-z0-9])(?:${[...motsDuNom(nom), 'le', 'la', 'en', 'moteur', 'voiture', 'version'].join('|')})(?: (?:1?\\d|i{1,3}|iv|vi{0,3}|ix|x))? )(\\d_\\d)(?! ?(?:h|heures?|min|minutes?|jours?|fois|bars?|v|volts?|amperes?|mm|cm|m|kg|nm|carres?|pouces?)(?![a-z]))`).exec(phrase);
  // Des pneus « en 2,2 », une jante « en 6,5 » : une pression, une largeur ; « en 1.2 » reste un moteur.
  const apresEn = dite ? /(?<![a-z])en $/.test(phrase.slice(0, dite.index)) : false;
  const plafond = !apresEn ? Infinity : /(?<![a-z])(?:pneus?|pression|gonfle[rz]?)(?![a-z])/.test(phrase) ? 1.8 : /(?<![a-z])(?:jantes?|roues?)(?![a-z])/.test(phrase) ? 4 : Infinity;
  const lue = dite?.[0].replace('_', '.');
  const cylindree = dite?.[1] || Number(lue) < plafond ? lue : undefined;
  const sienne = /(?<![\d.,])\d[.,]\d(?![\d.,])/.exec(details)?.[0].replace(',', '.');
  return cylindree !== undefined && sienne !== undefined && cylindree !== sienne;
}

const UTILITAIRE = /(?<![a-z])(?:trafic|kangoo|master|express|berlingo|partner|expert|jumpy|jumper|boxer|transit|transporter|vito|citan|sprinter|ducato|scudo|talento|doblo|combo|vivaro|movano|nv200|nv300|proace|caddy|crafter|dokker)(?![a-z])/;
/** « La voiture de ma femme », « du voisin » : pas la sienne. */
const A_UN_AUTRE = /(?<!\p{L})(?:la|sa|une|leur) (?:voiture|bagnole|caisse|auto) (?:de (?:ma|mon|mes|sa|son|ses|notre|nos|leur) |du |des |d['’]une? |de \p{Lu})/u;
/** Une moto, une remorque : pas la voiture de la fiche, sauf « la remorque de ma voiture ». */
const AUTRE_VEHICULE = /(?<![a-z])(?:motos?|scooters?|mobylette|velos?|trottinettes?|quads?|tracteurs?|tondeuses?|remorques?|caravanes?|camping cars?|bateaux?|camions?|camionnettes?|fourgons?|utilitaires?)(?![a-z])/;
const APRES_MARQUE = /^(?:$|(?:fait|perd|tire|vibre|demarre|cale|chauffe|consomme|fume|grince|broute|siffle|claque|va|roule|doit|peut|refuse|affiche|reste|tourne|me|m|se|y|diesel|essence|hybride|electrique|automatique) |de |du |des |qui |est |a |en |ne |n |pour |et |au |avec |quand |c |je |il |elle |s |sur |dans |sans )/;

export type DeQuoi = { element: ElementMonde | null } | { question: string; choix: ElementMonde[] };

/** De quelle voiture, de quelle machine parle la question ? */
export function deQuoi(question: string, fiche: FicheMonde): DeQuoi {
  const { domaine } = analyserQuestion(question);
  const connue = utiles(fiche);
  const phrase = plat(question);
  const nommee = (nom: string): boolean => motsDuNom(nom).some((mot) => contientMot(phrase, mot));
  if (domaine && domaine !== 'voiture' && !MA_VOITURE.test(question)) connue.vehicules = connue.vehicules.filter((un) => nommee(un.modele));
  const toutes = connue.vehicules.length;
  // Une autre génération, une autre année, un autre modèle de la marque : cherché tel quel.
  connue.vehicules = connue.vehicules.filter((un) => {
    const marque = plat(un.marque);
    const suite = marque && contientMot(phrase, marque) ? phrase.slice(phrase.search(new RegExp(`(?<![a-z0-9])${marque}(?![a-z0-9])`)) + marque.length).trimStart() : '';
    return !autreVersion(question, un.modele, `${un.annee ?? ''} ${un.motorisation ?? ''}`) && (nommee(un.modele) || APRES_MARQUE.test(`${suite}${suite ? ' ' : ''}`));
  });
  const laSienne = /(?<![a-z])(?:ma (?:voiture|bagnole|caisse|auto)|mon (?:vehicule|auto))(?![a-z])/.test(phrase);
  const utilitaire = /(?<![a-z])(?:mon (?:utilitaire|camion|fourgon)|ma camionnette)(?![a-z])/.test(phrase);
  if (!laSienne && utilitaire) connue.vehicules = connue.vehicules.filter((un) => nommee(un.modele) || UTILITAIRE.test(plat(un.modele)));
  else if (connue.vehicules.length < toutes || (!laSienne && (AUTRE_VEHICULE.test(phrase) || A_UN_AUTRE.test(question)))) connue.vehicules = connue.vehicules.filter((un) => nommee(un.modele));
  const machineDite = /imprimante(?: 3d)? (?!3d|(?:PLA|PETG|ABS|ASA|TPU|PCTG|PC|PA|Nylon|Wi-?Fi|USB|LED)(?![\p{L}\d]))(\p{Lu}[\p{L}\d-]*|[\p{L}-]*\d[\p{L}\d-]*)/u.exec(question.replace(/3D/gu, '3d'))?.[1];
  connue.machines = connue.machines.filter((une) => !autreVersion(question, une.nom) && (!machineDite || contientMot(plat(une.nom), plat(machineDite))));
  // Déjà précisé : le nom complet est écrit dans la question.
  const ecrits = elementsDeLaFiche(connue).filter((one) => one.contexte && plat(question).includes(plat(one.contexte)));
  if (ecrits.length) return { element: ecrits.sort((a, b) => b.contexte.length - a.contexte.length)[0]! };
  const choix = choisirElement(question, connue);
  if (choix.kind === 'element') return { element: choix.element };
  if (choix.kind === 'aucun') return { element: null };
  const pareils = new Set(choix.choix.map((one) => one.nom)).size < choix.choix.length;
  return { question: pareils ? `Laquelle : ${choix.choix.map((one) => one.contexte).join(', ou ')} ?` : choix.texte, choix: choix.choix };
}

/** La question avec le nom entier : « … la clim de ma Renault Clio IV 2016 ? ». Les contrôles de la recherche s'appliquent alors à ce modèle. */
export function preciser(question: string, precision: string): string {
  if (plat(question).includes(plat(precision))) return question;
  if (MA_VOITURE.test(question)) return question.replace(MA_VOITURE, (_tout, dit: string) => `${/^mon/i.test(dit) ? 'mon' : 'ma'} ${precision}`);
  if (MA_MACHINE.test(question)) return question.replace(MA_MACHINE, (tout) => `${tout} ${precision}`);
  return question.replace(/\s*([.?!]*)\s*$/, (_fin, point: string) => ` (${precision})${point ? ` ${point}` : ''}`);
}

const RIEN_DE_PLUS = new Set('je parle s il te plait la le celle celui de du ma mon c est pour sur oui euh ben alors plutot voiture jarvis merci stp'.split(' '));

/** La réponse à « La Clio ou la Golf ? », et rien d'autre : « rappelle-moi de laver la Clio » est un ordre. */
export function choixDit(dit: string, choix: readonly ElementMonde[]): ElementMonde | null {
  const mots = plat(dit).split(' ').filter(Boolean);
  const reste = mots.filter((mot) => !RIEN_DE_PLUS.has(mot));
  if (!reste.length) return null;
  const rang = reste.length === 1 && /^(?:la|le)$/.test(mots[mots.indexOf(reste[0]!) - 1] ?? '') ? [/^(?:premiere?|1ere?|1er)$/, /^(?:deuxieme|seconde?|2e|2eme)$/, /^(?:troisieme|3e|3eme)$/].findIndex((un) => un.test(reste[0]!)) : -1;
  if (rang >= 0) return choix[rang] ?? null;
  const possibles = choix.filter((un) => {
    const siens = plat(un.contexte).split(' ').map(version);
    return reste.every((mot) => siens.includes(version(mot)));
  });
  return possibles.length === 1 ? possibles[0]! : null;
}

/** Ce qui n'est pas une voiture, même avec un numéro ou une année. */
const PAS_UNE_VOITURE =
  /^(?:(?:les|des|mes|ces) |)(?:mets|met|ajoute|rappelle|allume|eteins|lance|ouvre|cherche|envoie|note|joue|coupe|ferme|monte|baisse|minuteur|alarme|reveil|reunion|seance|rendez|rdv|musique|chansons?|morceaux?|piste|films?|series?|photos?|images?|videos?|playlist|album|lumiere|lampe|volume|liste|tache|page|chaine|etape|option|heure|minutes?|recette|question)(?![a-z])/;

/** La réponse à « Ça dépend du modèle » : « une Clio 4 de 2016 », « c'est une Peugeot ». `null` : autre chose. */
export function modeleDit(dit: string): string | null {
  const phrase = plat(dit);
  if (phrase.length > 60 || /\?/.test(dit)) return null;
  const corps = phrase.replace(/^(?:(?:oui|euh|ben|alors|c est|elle est|j ai|il s agit d)\s+)*(?:(?:une?|la|le|ma|mon)\s+)?/, '');
  const dite = /^(?:(?:oui|euh|ben|alors)\s+)*(?:(?:c est |j ai |il s agit d )(?:une?|la|ma|mon)? ?|(?:une?|ma|mon) )/.test(phrase);
  const marque = MARQUES_VOITURE.some((one) => corps.startsWith(`${one} `) || corps === one);
  const annee = /^[a-z]+\d*(?: [a-z0-9]+){0,4} (?:de )?(?:19[5-9]\d|20\d\d)(?: (?:\d|dci|hdi|tdi|tce|tsi|puretech|essence|diesel|hybride|electrique).*)?$/.test(corps);
  // « Mets 2 œufs », « une alarme à 7 h » : ni une voiture, ni un numéro de modèle.
  const numero = dite && /^[a-z]{3,}(?: [a-z]+)? \d{1,4}(?! ?(?:h|heures?|min|minutes?|s|secondes?|euros?|pour cent|%|degres?)(?![a-z]))(?!\d)/.test(corps);
  if (!corps || !(marque || annee || numero) || PAS_UNE_VOITURE.test(corps)) return null;
  return dit.trim().replace(/[.!\s]+$/, '').replace(/^(?:(?:oui|euh|ben|alors),?\s+)*(?:c['’ ]est\s+|j['’ ]ai\s+)?(?:une?|la|le|ma|mon)\s+/i, '');
}

export type SuiteSavoir = 'marche' | 'faux' | 'encore' | 'doute';
const DEBUT = '^(?:(?:jarvis|merci|super|parfait|genial|nickel|oui|non|si|ben|eh bien|desole|pour info|en fait|finalement|au final|mais|bon) )*';
const FIN = '(?: (?:jarvis|merci|super|du tout|en fait|parfaitement|bien|nickel|du premier coup|cette fois))*$';
const MARCHE = new RegExp(`${DEBUT}(?:(?:ca|c) a (?:bien )?(?:marche|fonctionne)|c etait (?:bien )?(?:ca|bon|juste|la bonne(?: reponse)?|le bon)|(?:c est |c etait )?la bonne reponse|ta reponse etait (?:bonne|juste))${FIN}`);
const FAUX = new RegExp(`${DEBUT}(?:(?:ca|c) (?:n )?a pas (?:marche|fonctionne)|(?:c est|c etait) (?:faux|pas (?:ca|bon|le bon|la bonne)|une? (?:erreur|mauvaise reponse))|ce n (?:est|etait) pas (?:ca|bon|le bon|la bonne)|(?:ta reponse (?:est|etait) )?(?:fausse|mauvaise reponse)|tu t es trompee?)${FIN}`);
const ENCORE = new RegExp(`${DEBUT}(?:(?:re)?(?:cherche|verifie) (?:a nouveau|encore(?: une fois)?|de nouveau)|recherche|reverifie|refais (?:la|une) recherche|cherche mieux|cherche (?:encore )?sur internet|recherche (?:encore|a nouveau|de nouveau)|(?:re)?(?:essaie|essaye) (?:encore(?: une fois)?|a nouveau|de nouveau)|reessa(?:ie|ye)|relance (?:la|ta|une) recherche)${FIN}`);

const DOUTE = new RegExp(`${DEBUT}(?:(?:tu (?:en )?es|t es|t en es|es tu) (?:vraiment |bien )?(?:sure?|certaine?)(?: de (?:toi|ca|ton coup))?|(?:c est )?(?:sur|vrai|certain)|vraiment)$`);
/** « C'est sûr », « vraiment » tout court approuvent : sans point d'interrogation, il faut « tu es sûr ». */
const A_QUI = /(?:^| )(?:es|t es|es tu) /;
const REACTION = /^(?:ah|oh|ok|okay|d accord|bon|ben|zut|mince|dommage|merci|tant pis|hmm+|euh|ah bon|serieux|je vois|c est (?:dommage|bete|pas grave)|pas grave|jarvis| )+$/;
/**
 * « Et en hiver ? », « et à froid ? », « et pour l'arrière ? » : la même question, avec une condition d'usage. Tout le reste
 * (« et à midi ? », « et avec Marie ? ») est une autre demande : la phrase entière doit être une de ces conditions.
 */
const CONDITIONS: Record<'temps' | 'charge' | 'cote' | 'route', RegExp> = {
  temps: /^(?:(?:en|pour l) ?(?:hiver|ete)|a (?:froid|chaud)|(?:par|quand il fait|s il fait) (?:temps )?(?:tres )?(?:froid|chaud)|sous la (?:pluie|neige)|sur (?:la )?neige|quand il (?:gele|pleut|neige))$/,
  charge: /^(?:(?:a|en) (?:vide|pleine charge|charge)|en charge|charge|avec (?:une |la |ma )?(?:remorque|caravane)|(?:si|quand) (?:je (?:roule|suis)|elle est|il est) (?:tres )?(?:chargee?|a vide|a plein))$/,
  cote: /^(?:pour l ?|a l ?|pour les (?:pneus|roues) )(?:avant|arriere)$/,
  route: /^(?:sur (?:l )?autoroute|en (?:ville|montagne)|sur (?:la )?(?:route|piste|circuit))$/,
};
export type SorteCondition = keyof typeof CONDITIONS;

/** Une réaction qui ne demande rien : la question d'avant reste en tête. */
export const reactionSeule = (dit: string): boolean => REACTION.test(plat(dit));

/** Ce qui complète la question d'avant (« en hiver ») ; `null` : autre chose. */
export function conditionDite(dit: string): { sorte: SorteCondition; texte: string } | null {
  const lue = /^(?:et|mais) (.+)$/.exec(plat(dit))?.[1];
  const sorte = lue ? (Object.keys(CONDITIONS) as SorteCondition[]).find((une) => CONDITIONS[une].test(lue)) : undefined;
  return sorte ? { sorte, texte: dit.trim().replace(/^(?:et|mais),?\s+/i, '').replace(/[\s?.!]+$/, '') } : null;
}

/** La question avec sa condition ; celle de la même sorte qu'elle portait déjà (« en été ») s'en va. */
export function completer(question: string, condition: { sorte: SorteCondition; texte: string }): string {
  const mots = question.replace(/[\s?.!]+$/, '').split(/\s+/);
  for (let debut = 0; debut < mots.length; debut += 1) {
    for (let fin = Math.min(mots.length, debut + 7); fin > debut; fin -= 1) {
      if (CONDITIONS[condition.sorte].test(plat(mots.slice(debut, fin).join(' ')))) return completer([...mots.slice(0, debut), ...mots.slice(fin)].join(' '), condition);
    }
  }
  return `${mots.join(' ')} ${condition.texte} ?`;
}

/** Ce qu'il dit juste après une réponse trouvée. « Ça marche » tout court veut dire « d'accord ». */
export function suiteSavoir(dit: string): SuiteSavoir | null {
  const phrase = plat(dit);
  return MARCHE.test(phrase) ? 'marche' : FAUX.test(phrase) ? 'faux' : ENCORE.test(phrase) ? 'encore' : DOUTE.test(phrase) && (/\?/.test(dit) || A_QUI.test(` ${phrase} `)) ? 'doute' : null;
}

const VOITURE_DITE = '(?:voiture|bagnole|caisse|auto|vehicule)';
const MACHINE_DITE = '(?:imprimante(?: 3d)?|traceur|plotter|decoupeuse|machine)';

/** Sans le nom de la voiture ni « ma voiture » : « … de ma Clio » et « … de ma voiture » sont la même question. Les chiffres restent. */
export function sansElement(question: string, element: ElementMonde | null): string {
  let texte = plat(question);
  if (!element) return texte;
  const oter = (motif: string): void => {
    texte = texte.replace(new RegExp(`(?<![a-z0-9])${motif}(?![a-z0-9])`, 'g'), ' ').replace(/\s+/g, ' ').trim();
  };
  // Le nom entier d'abord ; seul, un « 5 » ou un « 100 » n'est pas le nom de la voiture.
  oter(plat(element.contexte));
  oter(plat(element.nom));
  // La marque et le modèle seulement : « essence », son moteur, compte dans « filtre à essence ».
  const fin = element.contexte.indexOf(element.nom);
  for (const mot of motsDuNom(element.contexte.slice(0, Math.max(fin, 0) + element.nom.length))) if (!/\d/.test(mot)) oter(mot);
  oter(element.rubrique === 'vehicules' ? VOITURE_DITE : MACHINE_DITE);
  return texte;
}

const VIDES = new Set("le la les l un une des du de d mon ma mes ce cet cette c est sont quel quelle quels quelles qu que il elle j je me m s a au aux pour sur dans jarvis stp plait merci bonjour dis moi donc alors".split(' '));

/**
 * Ce qui fait la même question : les mêmes mots utiles, **dans le même ordre**, les mêmes chiffres. « Où est le
 * fusible » n'est pas « quel fusible », la Classe A n'est pas la Classe C. Au moindre écart, Jarvis cherche à nouveau.
 */
export function cleQuestion(question: string, element: ElementMonde | null): string {
  const marquee = question
    .replace(/(?<!\p{L})o[ùÙ](?!\p{L})/giu, ' emplacement ')
    .replace(/^(\s*(?:jarvis|dis[- ]moi|et|alors)?[\s,]*)ou(?= (?:est|sont|se|ce)(?!\p{L}))/iu, '$1 emplacement ')
    .replace(/(?<=^|\s)[-−–]\s?(?=\d)/gu, ' moins ')
    // « USB-A », « USB-C ».
    .replace(/(?<=\p{L}-)(\p{L})(?![\p{L}'’-])/gu, '$1$1$1')
    // Une lettre seule qui désigne : « Classe A », « phase d », « borne B ».
    .replace(/(?<=(?:classe|type|usb|phase|borne|serie|série|norme|mod[èe]le|vitamine|cat[ée]gorie|groupe)\s)(\p{L})(?![\p{L}'’])/giu, '$1$1$1')
    .replace(/(?<=\S\s)(\p{Lu})(?![\p{L}'’])/gu, '$1$1$1');
  return sansElement(marquee, element)
    .split(' ')
    .filter((mot) => mot && !VIDES.has(mot))
    .map((mot) => SYNONYMES[mot] ?? mot)
    .map((mot) => (mot.length > 4 && /[^s]s$/.test(mot) ? mot.slice(0, -1) : mot))
    .join(' ');
}

/** Les entrées de cette question exacte, pour cet élément. */
const memeQuestion = (carnet: CarnetSavoir, question: string, element: ElementMonde | null): EntreeCarnet[] => {
  const cle = cleQuestion(question, element);
  return cle ? carnet.entrees.filter((entree) => (entree.element?.id ?? null) === (element?.id ?? null) && cleQuestion(entree.titre, element) === cle) : [];
};

/**
 * La même chose dite autrement (« quelle est la portée d'un… », « c'est quoi la portée du… ») : les mots de l'une
 * sont tous dans l'autre, avec les mêmes chiffres dans le même ordre. Assez pour prévenir, jamais pour répondre ni
 * pour écarter une réponse : « les pneus » et « les pneus arrière » se ressemblent aussi.
 */
function questionProche(a: string, b: string, element: ElementMonde | null): boolean {
  // « ZX-04 », « ZX 04 » et « ZX04 », que la dictée écrit au hasard.
  const mots = (question: string): string[] =>
    cleQuestion(question, element).replace(/(?<![a-z0-9])([a-z]{1,4}) (?=\d)/g, '$1').split(' ').filter((mot) => mot && !/^(?:quoi|combien|comment|donne|connais|sais)$/.test(mot));
  const [x, y] = [mots(a), mots(b)];
  const [petit, grand] = x.length <= y.length ? [x, y] : [y, x];
  const precis = (liste: string[]): string => liste.filter((mot) => /\d/.test(mot) || /^(\p{L})\1\1$/u.test(mot) || mot === 'emplacement' || mot === 'moins').join(' ');
  return petit.length >= 2 && petit.every((mot) => grand.includes(mot)) && precis(x) === precis(y);
}

/** La valeur qui répond à la question : « 3,3 V » dans « 3,3 V, entre 3,0 et 3,6 V ». */
function principale(questions: readonly string[], reponse: string): ValeurSavoir | undefined {
  // « C'est quoi la tension… » ne dit pas quelle valeur est attendue ; « quelle tension… », si.
  const sorte = questions.map((question) => analyserQuestion(question).sorte).find((une) => une && attendUneValeur(une));
  if (!sorte) return undefined;
  const repere = sorte.repere ? valeursDansTexte(reponse).find((valeur) => valeur.genre === 'repere') : undefined;
  return repere ?? valeurDemandee(questions.find((question) => roleDemande(question)) ?? questions[0]!, reponse, (valeur) => conformite(valeur, sorte) === 'ok');
}

/**
 * La même réponse : la même valeur principale, ou les valeurs de l'une toutes dans l'autre (« le F23 », « le F23, de 15 A »).
 */
function memeReponse(questions: readonly string[], a: string, b: string): boolean {
  if (plat(a) === plat(b)) return true;
  const [une, autre] = [principale(questions, a), principale(questions, b)];
  if (une && autre && memeValeur(une, autre)) return true;
  const [x, y] = [valeursDansTexte(a), valeursDansTexte(b)];
  const [petit, grand] = x.length <= y.length ? [x, y] : [y, x];
  return petit.length > 0 && petit.every((valeur) => grand.some((one) => memeValeur(valeur, one)));
}

const ditLe = (entree: EntreeCarnet): string => entree.retourLe ?? entree.date;

/**
 * Cette réponse a-t-elle été dite fausse, à cette question ou à une question proche ? Rend la question où il l'a dit.
 * Sa propre correction, ou un « ça a marché » dit après, l'emporte.
 */
export function doute(carnet: CarnetSavoir, entree: EntreeCarnet, element: ElementMonde | null): string | null {
  if (entree.corrigee) return null;
  const autre = carnet.entrees.find(
    (one) =>
      one.id !== entree.id &&
      one.retour === 'faux' &&
      (one.element?.id ?? null) === (element?.id ?? null) &&
      !(entree.retour === 'marche' && ditLe(entree) > ditLe(one)) &&
      memeReponse([entree.titre, one.titre], one.reponse, entree.reponse) &&
      (cleQuestion(one.titre, element) === cleQuestion(entree.titre, element) || questionProche(one.titre, entree.titre, element)),
  );
  return autre?.titre ?? null;
}

export const direDoute = (question: string): string => `Attention : à « ${question} », tu m’as dit que cette réponse était fausse.`;

const dateCompte = (question: string): boolean => {
  const { prix, nouveaute } = analyserQuestion(question);
  return prix || nouveaute;
};

/** La réponse du carnet, prête à dire, avec l'avertissement d'un sujet dangereux et ses sources ; `null` : il faut chercher. */
export function direDuCarnet(carnet: CarnetSavoir, question: string, element: ElementMonde | null, maintenant: Date): { texte: string; entree: EntreeCarnet } | null {
  const compte = dateCompte(question);
  const forme = normaliserQuestion(question);
  const entrees = memeQuestion(carnet, question, element)
    // Un vieux prix confirmé ne cache pas celui d'hier.
    .filter((entree) => !(compte || entree.date_compte) || maintenant.getTime() - new Date(entree.date).getTime() <= CARNET_VALIDITE_PRIX_JOURS * 86_400_000)
    .map((entree) => ({ ...entree, question: forme }));
  // Celle qu'il a dite fausse ailleurs passe après les autres, et jamais sans le dire.
  const claires = entrees.filter((entree) => !doute(carnet, entree, element));
  const consulter = (liste: EntreeCarnet[]) => consulterCarnet({ version: 1, entrees: liste }, question, element, maintenant, { dateCompte: compte });
  const clair = consulter(claires);
  const vu = clair.kind === 'reponse' ? clair : consulter(entrees);
  if (vu.kind !== 'reponse') return null;
  const faux = doute(carnet, vu.entree, element);
  const danger = [sujetDangereux(question)?.avertissement, faux && direDoute(faux)].filter(Boolean).join('\n\n');
  // Son propre texte : aucune page ne l'a dit.
  if (vu.entree.corrigee) return { texte: [danger, `D’après ton carnet, corrigé par toi le ${direDate(vu.entree.date)} : ${vu.entree.reponse}`].filter(Boolean).join('\n\n'), entree: vu.entree };
  const web = vu.entree.sources.filter((source) => /^https?:/.test(source.url));
  return { texte: [danger, vu.texte].filter(Boolean).join('\n\n') + blocSources(web, new Date(vu.entree.date)), entree: vu.entree };
}

const EN_CARNET: Record<NonNullable<Enquete['confiance']>, Confiance> = { 'Sûr': 'sur', Probable: 'probable', 'Pas sûr': 'pas-sur' };

/** Une réponse prouvée, prête pour le carnet ; `null` : rien trouvé, rien à garder. */
export function pourLeCarnet(enquete: Enquete, question: string, element: ElementMonde | null, id: string, maintenant: Date): EntreeCarnet | null {
  const forme = normaliserQuestion(sansElement(question, element));
  if (enquete.issue !== 'trouve' || !enquete.reponse || !enquete.confiance || !forme) return null;
  const sources: SourceSavoir[] = [...new Map(enquete.preuves.map(({ page }) => [page.url, { url: page.url, titre: page.titre, niveau: page.niveau }])).values()];
  return {
    id,
    question: forme,
    titre: question.trim().slice(0, 400),
    reponse: enquete.reponse.slice(0, 1000),
    sources,
    niveau: sources[0]?.niveau ?? 'site',
    confiance: EN_CARNET[enquete.confiance],
    element: element ? { id: element.id, nom: element.nom } : null,
    date: maintenant.toISOString(),
    retour: null,
    date_compte: dateCompte(question),
  };
}

/** Est-ce la réponse qu'il a déjà dite fausse, à cette question ? */
export function dejaDiteFausse(carnet: CarnetSavoir, entree: EntreeCarnet, element: ElementMonde | null): EntreeCarnet | null {
  const valeurs = valeursDansTexte(entree.reponse);
  return (
    memeQuestion(carnet, entree.titre, element).find((autre) => {
      if (autre.retour !== 'faux') return false;
      if (plat(autre.reponse) === plat(entree.reponse)) return true;
      const avant = valeursDansTexte(autre.reponse);
      return valeurs.length > 0 && valeurs.length === avant.length && valeurs.every((valeur) => avant.some((one) => memeValeur(valeur, one)));
    }) ?? null
  );
}

/** Range la réponse. Ce qu'il a confirmé ou corrigé reste, comme ce qui a la même forme avec d'autres chiffres. */
export function garder(carnet: CarnetSavoir, entree: EntreeCarnet, element: ElementMonde | null): CarnetSavoir {
  const memes = new Set(memeQuestion(carnet, entree.titre, element).filter((one) => one.retour === null).map((one) => one.id));
  const autres = carnet.entrees.filter((one) => one.question === entree.question && !memes.has(one.id));
  const reste = carnet.entrees.filter((one) => !autres.includes(one));
  return { version: 1, entrees: [...autres, ...ajouterAuCarnet({ version: 1, entrees: reste }, entree).entrees] };
}
