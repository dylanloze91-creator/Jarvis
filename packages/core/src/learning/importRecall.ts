import { foldRequest } from '../agent/teamIntents.js';

/**
 * Quand un souvenir venu d'un fichier sert (carte 09i). Il y en a des dizaines, sur tout : ils ne partent au modèle
 * que si la demande concerne l'utilisateur (« ma voiture », « propose-moi ») **et** parle du même sujet. Une recette
 * appelle l'allergie, jamais la voiture. Sans modèle, donc sans attente.
 */

/** « Comment lui parler » part avec chaque réponse : deux cents jetons au plus. */
export const STYLE_BUDGET = 800;

const PERSONAL = /(?<![a-z])(?:mon|ma|mes|moi|me|je|nous|notre|nos|chez nous)(?![a-z])|(?<![a-z])(?:m'|j'|jhabite)/u;
/** Un avis ou une idée à lui donner : ce qu'il est change la réponse, même sans « moi ». */
const ADVICE =
  /(?<![a-z])(?:propose[sz]?|conseille[sz]?|recommande[sz]?|suggere[sz]?|(?:mange|cuisine|fait|regarde|joue|offre)(?:r|s)? quoi|(?:une|des|d'autres) idees?|quoi (?:manger|cuisiner|faire|offrir|regarder|lire|ecouter)|qu'est-ce qu'on (?:mange|fait|regarde)|on (?:mange|cuisine|fait|regarde|va) (?:quoi|ou)|(?:une|des) recettes?|un (?:menu|programme|film|livre|cadeau|resto|restaurant)|quel(?:le)?s? .*(?:choisir|prendre|acheter|offrir|cuisiner|regarder))(?![a-z])/u;
/** Une question d'encyclopédie, même avec « dis-moi ». */
const GENERAL =
  /(?<![a-z])(?:qui a (?:invente|decouvert|ecrit|peint|gagne|cree)|c'est quoi (?:une?|le|la|les|l')|qu'est-ce qu'(?:une?|est) |que veut dire|definition|(?:histoire|origine) d|en quelle annee|capitale d|premiere? .* de l'histoire|traduis|convertis|combien font)/u;

/** Un ordre simple n'a besoin d'aucun souvenir : « ajoute du lait à ma liste de courses ». */
const ORDER = /^(?:ajoute|mets|met|enleve|retire|rappelle(?!(?:-| )moi (?:a quoi|ce |quel|comment|ou |qui |mon |ma |mes ))|lance|ouvre|ferme|allume|eteins|coupe|monte|baisse|arrete|annule)(?![a-z])/u;

/** Un domaine : ce qui range une ligne, et ce qui le demande. */
const DOMAINS: readonly { line: RegExp; ask: RegExp }[] = [
  {
    line: /cuisin|repas|nourriture|aliment|allergi|intoleran|regime|vegeta|vegan|gluten|lactose|(?<![a-z])(?:mange|boit|plats?|cafe|boissons?|desserts?|epice)/u,
    ask: /recette|cuisin|allergi|intoleran|regime|repas|(?<![a-z])(?:manger?|mange|diner|dejeuner|petit-dejeuner|gouter|dessert|menu|restaurant|resto|courses|plats?|apero|barbecue|gateau)(?![a-z])/u,
  },
  {
    line: /voiture|vehicule|automobile|(?<![a-z])(?:auto|moto|scooter|permis|roule|conduit)(?![a-z])/u,
    ask: /voiture|vehicule|automobile|garagiste|vidange|controle technique|huile moteur|(?<![a-z])(?:moto|scooter|pneus?|essence|gasoil|diesel|freins?|rouler|conduire|carte grise)(?![a-z])/u,
  },
  {
    line: /famille|(?<![a-z])(?:enfants?|fils|filles?|femme|mari|compagne|compagnon|parents?|mere|pere|freres?|soeurs?|couple)(?![a-z])/u,
    ask: /famil|anniversaire|(?<![a-z])(?:enfants?|fils|filles?|femme|mari|compagne|compagnon|parents?|mere|pere|freres?|soeurs?|cadeaux?|vacances|week-?end|sorties?)(?![a-z])/u,
  },
  {
    line: /anima|(?<![a-z])(?:chiens?|chiots?|chats?|chatte|lapins?|poules?|chevaux|cheval|poissons?)(?![a-z])/u,
    ask: /anima|veterinaire|croquette|(?<![a-z])(?:chiens?|chiots?|chats?|chatte|lapins?|poules?|chevaux|cheval|laisse|vacances)(?![a-z])/u,
  },
  {
    line: /logement|appartement|jardin|terrasse|lieu de (?:vie|residence)|domicile|(?<![a-z])(?:maison|habite|vit (?:a|en|au|dans|pres)|reside|ville|studio|garage|balcon)(?![a-z])/u,
    ask: /appartement|jardin|terrasse|logement|travaux|demenag|chez (?:moi|nous)|(?:j' ?|j|je |on |nous )habit|(?:(?:^|[ ,])ou|ville|quartier) (?:est-ce qu(?:e |'))?(?:je vis|on vit)(?![a-z])|(?:je vis|on vit) (?:ou|dans quel)|(?:ma|notre|quelle|la) ville|mon (?:adresse|quartier)|(?<![a-z])(?:maison|salon|chambre|balcon|meubles?|peindre|isoler|chauffage|potager)(?![a-z])/u,
  },
  {
    line: /travail|metier|profession|entreprise|collegue|(?<![a-z])(?:emploi|clients?|horaires?|boulot|job|poste)(?![a-z])/u,
    ask: /travail(?!l)|(?:je|on|nous) travaill\w+(?![a-z])(?! (?:le|la|les|mon|ma|mes|sur) | l')|metier|collegue|entretien d'embauche|(?<![a-z])(?:boulot|job|clients?|patron|cv|reunion|carriere|horaires?)(?![a-z])/u,
  },
  {
    line: /materiel|ordinateur|processeur|carte graphique|imprimante|informatique|(?<![a-z])(?:pc|ecrans?|telephone|iphone|android|ram)(?![a-z])/u,
    ask: /ordinateur|processeur|carte graphique|imprimante|(?<![a-z])(?:pc|ecrans?|telephone|iphone|ram|tourner|fps)(?![a-z])/u,
  },
  {
    line: /sante|sport|musculation|blessure|asthme|diabet|(?<![a-z])(?:court|natation|velo|dos|genou|sommeil|dort)(?![a-z])/u,
    ask: /sport|musculation|allergi|sante|entrainement|exercice|(?<![a-z])(?:courir|footing|nager|velo|mal (?:au|a la|aux)|dormir|en forme|maigrir|muscler)(?![a-z])/u,
  },
  {
    line: /loisir|passion|musique|lecture|gouts?(?![a-z])|(?<![a-z])(?:films?|series?|livres?|jeux|voyages?|photo)(?![a-z])/u,
    ask: /(?<![a-z])(?:films?|series?|livres?|regarder?|lire|musique|jeux|cadeaux?|week-?end|sorties?|voyages?|m'ennuie|m'occuper)(?![a-z])/u,
  },
  {
    line: /video|montage|youtube|chaine|abonnes|(?<![a-z])(?:projets?|scripts?)(?![a-z])/u,
    ask: /video|montage|youtube|chaine|miniature|abonnes|(?<![a-z])(?:projets?|scripts?)(?![a-z])/u,
  },
];
/** Ce qu'il ne faut pas oublier passe devant le reste. */
const MATTERS = /allergi|intoleran|diabet|asthme|enceinte|vegeta|vegan|regime|(?<![a-z])(?:ne|n')[^.]{0,3}(?:mange|boit|supporte|peut|conduit)|interdit|phobi/u;

/** Des mots trop courants pour dire de quoi parle une demande. */
const COMMON = new Set(
  'temps semaine jour jours mois annee ans heure heures soir matin aime aimer adore prefere utilise utiliser utilisateur besoin chose choses gens monde petit petite grand grande nouveau nouvelle ancien vieux souvent toujours jamais depuis prendre mettre aller venir savoir penser trouver chercher explique propose conseille aide raconte montre question reponse phrase texte premier premiere deux trois quatre cinq possede environ actuellement'.split(' '),
);
const words = (text: string): Set<string> =>
  new Set((foldRequest(text).match(/[a-z\d]+/gu) ?? []).filter((word) => (word.length > 3 || /^\d{2,}$/u.test(word)) && !COMMON.has(word)).map((word) => (word.length > 4 ? word.replace(/(?:s|x)$/u, '').slice(0, 7) : word)));

const PRACTISE = /(?<![a-z])travaill\w+ (?:l[ae]s? |m(?:on|a|es) |l'|sur )/u;

/** De 0 (sans rapport) à 0,95. `small` : les petits mots, déjà retirés de `query` par l'appelant. */
export function importedScore(request: string, query: readonly string[], { theme = '', subject, value }: { theme?: string; subject: string; value: string }): number {
  const plain = foldRequest(request);
  if (ORDER.test(plain) || GENERAL.test(plain) || !(PERSONAL.test(plain) || ADVICE.test(plain))) return 0;
  const line = foldRequest(`${theme} ${subject} ${value}`);
  // « Travailler mes abdos », « mon anglais » : pas son métier.
  const asked = words(query.filter((word) => !(PRACTISE.test(plain) && word.startsWith('travaill'))).join(' '));
  const own = words(line);
  const hits = [...asked].filter((word) => own.has(word)).length;
  const domain = DOMAINS.some((one) => one.ask.test(plain) && one.line.test(line));
  if (!hits && !domain) return 0;
  return Math.min(0.95, 0.3 + 0.12 * hits + (domain ? 0.15 : 0) + (domain && MATTERS.test(line) ? 0.25 : 0));
}
