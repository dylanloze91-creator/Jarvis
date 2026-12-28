/**
 * Ce qui entoure une recherche vérifiée (carte 10, morceau 3) : de quelle voiture ou machine de la fiche on
 * parle, la réponse déjà au carnet, et ce que l'utilisateur en dit ensuite. Des règles seules, sans modèle.
 */
import { ajouterAuCarnet, consulterCarnet, normaliserQuestion, type CarnetSavoir, type EntreeCarnet } from './carnet.js';
import { blocSources, type Enquete } from './enquete.js';
import { choisirElement, elementsDeLaFiche, MARQUES_VOITURE, type ElementMonde, type FicheMonde } from './monde.js';
import { analyserQuestion, sujetDangereux } from './questions.js';
import type { Confiance, SourceSavoir } from './sources.js';
import { memeValeur, valeursDansTexte } from './valeurs.js';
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

export type DeQuoi = { element: ElementMonde | null } | { question: string; choix: ElementMonde[] };

/** De quelle voiture, de quelle machine parle la question ? */
export function deQuoi(question: string, fiche: FicheMonde): DeQuoi {
  const { domaine } = analyserQuestion(question);
  const connue = utiles(fiche);
  // « En série » n'est pas la Série 3.
  if (domaine && domaine !== 'voiture' && !MA_VOITURE.test(question)) connue.vehicules = [];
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

/** La réponse à « Ça dépend du modèle » : « une Clio 4 de 2016 », « c'est une Peugeot ». `null` : autre chose. */
export function modeleDit(dit: string): string | null {
  const phrase = plat(dit);
  if (phrase.length > 60 || /\?/.test(dit)) return null;
  const corps = phrase.replace(/^(?:(?:oui|euh|ben|alors|c est|elle est|j ai|il s agit d)\s+)*(?:une?|la|le|ma|mon)?\s*/, '');
  const article = /^(?:(?:oui|euh|ben|alors)\s+)*(?:c est |j ai |il s agit d )?(?:une?|la|ma|mon) /.test(phrase);
  const marque = MARQUES_VOITURE.some((one) => corps.startsWith(`${one} `) || corps === one);
  const annee = /(?<!\d)(?:19[5-9]\d|20\d\d)(?!\d)/.test(corps);
  // « Mets 2 œufs », « la 2 » : ni article ni marque devant un nom suivi de son numéro.
  const numero = article && /^[a-z]{3,}(?: [a-z]+)? \d/.test(corps);
  if (!corps || !(marque || annee || numero) || /^(?:mets|met|ajoute|rappelle|allume|eteins|lance|ouvre|cherche|envoie|note|minuteur|reunion|seance)(?![a-z])/.test(corps)) return null;
  return dit.trim().replace(/[.!\s]+$/, '').replace(/^(?:(?:oui|euh|ben|alors),?\s+)*(?:c['’ ]est\s+|j['’ ]ai\s+)?(?:une?|la|le|ma|mon)\s+/i, '');
}

export type SuiteSavoir = 'marche' | 'faux' | 'encore';
const DEBUT = '^(?:(?:jarvis|merci|super|parfait|genial|nickel|oui|non|ben|eh bien|desole|pour info|en fait|finalement|au final|mais|bon) )*';
const FIN = '(?: (?:jarvis|merci|super|du tout|en fait|parfaitement|bien|nickel|du premier coup|cette fois))*$';
const MARCHE = new RegExp(`${DEBUT}(?:(?:ca|c) a (?:bien )?(?:marche|fonctionne)|c etait (?:bien )?(?:ca|bon|juste|la bonne(?: reponse)?|le bon)|(?:c est |c etait )?la bonne reponse|ta reponse etait (?:bonne|juste))${FIN}`);
const FAUX = new RegExp(`${DEBUT}(?:(?:ca|c) (?:n )?a pas (?:marche|fonctionne)|(?:c est|c etait) (?:faux|pas (?:ca|bon|le bon|la bonne)|une? (?:erreur|mauvaise reponse))|ce n (?:est|etait) pas (?:ca|bon|le bon|la bonne)|(?:ta reponse (?:est|etait) )?(?:fausse|mauvaise reponse)|tu t es trompee?)${FIN}`);
const ENCORE = new RegExp(`${DEBUT}(?:(?:re)?(?:cherche|verifie) (?:a nouveau|encore(?: une fois)?|de nouveau)|recherche|reverifie|refais (?:la|une) recherche|cherche mieux|cherche (?:encore )?sur internet)${FIN}`);

/** Ce qu'il dit juste après une réponse trouvée. « Ça marche » tout court veut dire « d'accord ». */
export function suiteSavoir(dit: string): SuiteSavoir | null {
  const phrase = plat(dit);
  return MARCHE.test(phrase) ? 'marche' : FAUX.test(phrase) ? 'faux' : ENCORE.test(phrase) ? 'encore' : null;
}

/** Sans le nom de la voiture ni « ma voiture » : « … de ma Clio » et « … de ma voiture » sont la même question. */
export function sansElement(question: string, element: ElementMonde | null): string {
  if (!element) return question;
  const retirer = new Set(plat(element.contexte).split(' '));
  if (element.rubrique === 'vehicules') for (const mot of ['voiture', 'bagnole', 'caisse', 'auto', 'vehicule', 'utilitaire', 'camion', 'fourgon', 'camionnette', 'moto']) retirer.add(mot);
  else for (const mot of ['imprimante', 'traceur', 'plotter', 'decoupeuse', 'machine']) retirer.add(mot);
  return plat(question.replace(element.contexte, ' ')).split(' ').filter((mot) => !retirer.has(mot)).join(' ');
}

/** « 10 A à la place de 15 » et « 15 A à la place de 10 » ont les mêmes mots. */
const chiffres = (texte: string): string => (texte.match(/\d+(?:[.,]\d+)?/g) ?? []).join(' ');

/** Les entrées de cette question exacte, pour cet élément. */
const memeQuestion = (carnet: CarnetSavoir, question: string, element: ElementMonde | null): CarnetSavoir => {
  const suite = chiffres(sansElement(question, element));
  return { version: 1, entrees: carnet.entrees.filter((entree) => chiffres(sansElement(entree.titre, element)) === suite) };
};

const dateCompte = (question: string): boolean => {
  const { prix, nouveaute } = analyserQuestion(question);
  return prix || nouveaute;
};

/** La réponse du carnet, prête à dire, avec l'avertissement d'un sujet dangereux et ses sources ; `null` : il faut chercher. */
export function direDuCarnet(carnet: CarnetSavoir, question: string, element: ElementMonde | null, maintenant: Date): { texte: string; entree: EntreeCarnet } | null {
  const vu = consulterCarnet(memeQuestion(carnet, question, element), sansElement(question, element), element, maintenant, { dateCompte: dateCompte(question) });
  if (vu.kind !== 'reponse') return null;
  const danger = sujetDangereux(question)?.avertissement;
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

/** Est-ce la réponse qu'il a déjà dite fausse ? */
export function dejaDiteFausse(carnet: CarnetSavoir, entree: EntreeCarnet): EntreeCarnet | null {
  const valeurs = valeursDansTexte(entree.reponse);
  return (
    carnet.entrees.find((autre) => {
      if (autre.retour !== 'faux' || autre.question !== entree.question || (autre.element?.id ?? null) !== (entree.element?.id ?? null)) return false;
      if (plat(autre.reponse) === plat(entree.reponse)) return true;
      const avant = valeursDansTexte(autre.reponse);
      return valeurs.length > 0 && valeurs.length === avant.length && valeurs.every((valeur) => avant.some((one) => memeValeur(valeur, one)));
    }) ?? null
  );
}

/** Range la réponse, sans remplacer ce qui a la même forme avec d'autres chiffres. */
export function garder(carnet: CarnetSavoir, entree: EntreeCarnet, element: ElementMonde | null): CarnetSavoir {
  const memes = new Set(memeQuestion(carnet, entree.titre, element).entrees.map((one) => one.id));
  const autres = carnet.entrees.filter((one) => one.question === entree.question && !memes.has(one.id));
  const reste = carnet.entrees.filter((one) => !autres.includes(one));
  return { version: 1, entrees: [...autres, ...ajouterAuCarnet({ version: 1, entrees: reste }, entree).entrees] };
}
