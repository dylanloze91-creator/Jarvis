/**
 * La fiche « mon monde » (`docs/specs/assistant-qui-sait.md`, § 2.1) : ce que Jarvis doit savoir de
 * l'utilisateur pour bien chercher. Il la remplit lui-même (Réglages → Moi → « Mon monde »).
 *
 * Partie pure : la forme de la fiche, sa lecture tolérante, **le refus de ce qui identifie**
 * (plaque d'immatriculation, numéro VIN, numéro de série : rien de cela ne sert à une recherche),
 * et la règle sans modèle qui reconnaît de quoi parle une question (`choisirElement`).
 *
 * Le fichier (`userData/mon-monde.json`) est écrit par le bureau, hors de `settings.json`.
 */
import { sansAccents } from './verification.js';

export const RUBRIQUES_ELEMENTS = ['vehicules', 'machines', 'materiel', 'projets'] as const;
export type RubriqueElement = (typeof RUBRIQUES_ELEMENTS)[number];

export const GENRES_MACHINE = ['imprimante-3d', 'traceur', 'autre'] as const;
export type GenreMachine = (typeof GENRES_MACHINE)[number];

export interface VehiculeMonde {
  id: string;
  marque: string;
  modele: string;
  annee?: number;
  motorisation?: string;
  note?: string;
}

export interface MachineMonde {
  id: string;
  nom: string;
  genre: GenreMachine;
  note?: string;
}

/** Matériel électronique (cartes, composants) et projets : un nom et une note libre. */
export interface ChoseMonde {
  id: string;
  nom: string;
  note?: string;
}

export interface FicheMonde {
  version: 1;
  vehicules: VehiculeMonde[];
  machines: MachineMonde[];
  materiel: ChoseMonde[];
  projets: ChoseMonde[];
  metier: string;
  /** Sujets à suivre, pour la veille (§ 2.8). */
  sujets: string[];
}

export function ficheVide(): FicheMonde {
  return { version: 1, vehicules: [], machines: [], materiel: [], projets: [], metier: '', sujets: [] };
}

/** Limites : la fiche reste petite (elle part dans des requêtes, jamais dans un prompt entier). */
export const MONDE_MAX_PAR_RUBRIQUE = 30;
export const MONDE_MAX_TEXTE = 120;
export const MONDE_MAX_NOTE = 400;

// ---------------------------------------------------------------------------------------------
// Ce qui n'entre jamais dans la fiche

/** Noms de champs refusés (sans accents, sans séparateurs). */
const CHAMP_INTERDIT = /^(?:plaque|immatriculation|plaqueimmatriculation|vin|numerovin|nvin|chassis|numerochassis|numerodeserie|numeroserie|nserie|serie|serial|serialnumber|sn)$/;

/**
 * Plaque française actuelle (AB-123-CD), écrite en majuscules, ou en n'importe quelle casse avec
 * ses deux tirets. Jamais sur un texte passé en majuscules : « roues de 120 mm » y ressemblerait.
 */
const PLAQUE_SIV_MAJUSCULES = /(?<![A-Za-z0-9])[A-HJ-NP-TV-Z]{2}[\s-]?\d{3}[\s-]?[A-HJ-NP-TV-Z]{2}(?![A-Za-z0-9])/;
const PLAQUE_SIV_TIRETS = /(?<![A-Za-z0-9])[a-z]{2}-\d{3}-[a-z]{2}(?![A-Za-z0-9])/i;
/** La même en minuscules ou avec des points ; « roues de 120 mm » n'en est pas une. */
const PLAQUE_SIV_LIBRE =
  /(?<![a-z0-9])(?!(?:de|du|en|et|au|le|la|un|ou|sa|ma) )[a-hj-np-tv-z]{2}[\s.-]?\d{3}[\s.-]?(?!(?:mm|cm|km|kg|nm|cv|ch|kw|go|ah|wh|hz|mo|ml|cl)(?![a-z0-9]))[a-hj-np-tv-z]{2}(?![a-z0-9])/i;
/** Six chiffres d'affilée dans un mot, ou un long mot mêlé qui n'est pas d'une famille de composants connue (« STM32F103C8T6 ») : un numéro de série. */
const NUMERO_DE_SERIE = /(?<![a-z0-9])(?:(?=[a-z0-9]*[a-z])(?=[a-z0-9]*\d{6})[a-z0-9]{8,}|(?=[a-z0-9]*[a-z])(?=(?:[a-z]*\d){5})(?!(?![a-z]+\d+(?:[a-z]+\d+){4})(?:(?:nema|cr|stm|gd|ch|esp|at(?:mega|tiny)|nrf|rp|pic|dspic|tps|drv|tmc|mcp|lm|max|bq|irf|w25q|ads|pca|tb|bme|bmp|mpu|icm)\d\d|atsam|sn\d\d)[a-z0-9]{0,13}(?![a-z0-9]))[a-z0-9]{10,}|(?=[a-z0-9]*[a-z])(?=(?:[a-z]*\d){5})[a-z0-9]{15,}|\d{9,}|sn[\s:.-]+(?=[a-z0-9]*\d)[a-z0-9]{5,})(?![a-z0-9])/i;
/** Ancienne plaque (1234 AB 75). Les sigles de moteurs (« 2016 TDI 90 ») n'en sont pas. */
const PLAQUE_FNI = /(?<![A-Za-z0-9])\d{2,4}\s?(?!(?:TDI|HDI|TCE|DCI|TSI|GTI|GTD|CDI|JTD|VTI|THP|BVA|BVM|CV|CH|KW|MM|CM|KG|NM|AH|WH|HZ|GO|MO)(?![A-Z]))[A-Z]{2,3}\s?(?:\d{2}|2[AB])(?![A-Za-z0-9])/;
/** Numéro VIN : 17 caractères, sans I, O ni Q, avec des lettres et des chiffres. */
const VIN = /(?<![A-Za-z0-9])(?=[A-HJ-NPR-Z0-9]{17}(?![A-Za-z0-9]))(?=[A-HJ-NPR-Z0-9]*\d)(?=[A-HJ-NPR-Z0-9]*[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}/;
/** « numéro de série : … », « n° de série », « S/N … », « VIN : … », « immatriculation … ». */
const MENTION_IDENTIFIANT = /(?:num[ée]ro|n[°o])\s*(?:de\s*)?s[ée]rie|\bs\/n\b|\bserial\b|\bvin\b|immatricul|\bplaque\b|num[ée]ro\s*(?:de\s*)?ch[aâ]ssis/i;

/**
 * Un texte de la fiche contient-il ce qui n'y entre jamais ? `null` : non ; sinon la raison, à
 * montrer telle quelle. Le texte n'est jamais recopié dans la raison.
 */
export function texteInterdit(texte: string): string | null {
  if (MENTION_IDENTIFIANT.test(texte)) return 'La fiche ne garde ni plaque, ni numéro VIN, ni numéro de série : ils ne servent pas à une recherche.';
  if (VIN.test(texte.toUpperCase())) return 'Ça ressemble à un numéro VIN : la fiche ne le garde pas.';
  if (NUMERO_DE_SERIE.test(texte)) return 'Ça ressemble à un numéro de série : la fiche ne le garde pas.';
  if (PLAQUE_SIV_MAJUSCULES.test(texte) || PLAQUE_SIV_TIRETS.test(texte) || PLAQUE_SIV_LIBRE.test(texte) || PLAQUE_FNI.test(texte)) return 'Ça ressemble à une plaque d’immatriculation : la fiche ne la garde pas.';
  return null;
}

/** Un nom de champ refusé (« plaque », « vin », « numeroDeSerie »…). */
export function champInterdit(nom: string): boolean {
  return CHAMP_INTERDIT.test(sansAccents(nom).replace(/[^a-z0-9]/g, ''));
}

// ---------------------------------------------------------------------------------------------
// Lecture et contrôle

export type ControleFiche = { ok: true; fiche: FicheMonde } | { ok: false; raisons: string[] };

function objet(x: unknown): Record<string, unknown> | null {
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
}

function texte(x: unknown, max: number): string {
  return typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Identifiant stable d'un élément : celui donné s'il est propre, sinon tiré du nom. */
function identifiant(donne: unknown, nom: string, pris: Set<string>): string {
  const base =
    (typeof donne === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(donne) ? donne : '') ||
    sansAccents(nom).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) ||
    'element';
  let id = base;
  for (let n = 2; pris.has(id); n += 1) id = `${base}-${n}`;
  pris.add(id);
  return id;
}

/**
 * Contrôle une fiche venue de l'interface ou du disque. Champs inconnus ignorés, textes bornés,
 * **champs et textes identifiants refusés** : la fiche entière est alors refusée, avec la raison
 * (rien n'est enregistré à moitié).
 */
export function controlerFiche(data: unknown): ControleFiche {
  const racine = objet(data);
  if (!racine) return { ok: false, raisons: ['La fiche est illisible.'] };
  const raisons: string[] = [];
  const voir = (o: Record<string, unknown>, ou: string): void => {
    for (const [cle, valeur] of Object.entries(o)) {
      if (champInterdit(cle)) raisons.push(`${ou} : le champ « ${cle} » n’entre pas dans la fiche (ni plaque, ni VIN, ni numéro de série).`);
      else if (typeof valeur === 'string') {
        const r = texteInterdit(valeur);
        if (r) raisons.push(`${ou} : ${r}`);
      }
    }
  };
  voir(racine, 'Fiche');

  const liste = (cle: string): Record<string, unknown>[] => {
    const brut = racine[cle];
    if (!Array.isArray(brut)) return [];
    return brut.map(objet).filter((x): x is Record<string, unknown> => x !== null).slice(0, MONDE_MAX_PAR_RUBRIQUE);
  };

  const fiche = ficheVide();
  const pris = new Set<string>();
  for (const v of liste('vehicules')) {
    voir(v, 'Véhicule');
    const marque = texte(v.marque, MONDE_MAX_TEXTE);
    const modele = texte(v.modele, MONDE_MAX_TEXTE);
    if (!marque && !modele) continue;
    const annee = typeof v.annee === 'number' ? v.annee : typeof v.annee === 'string' && /^\d{4}$/.test(v.annee.trim()) ? Number(v.annee) : undefined;
    const ecrite = v.annee === undefined || v.annee === null || v.annee === '';
    if (!ecrite && !(annee !== undefined && Number.isInteger(annee) && annee >= 1950 && annee <= 2100)) raisons.push(`${marque} ${modele} : l’année s’écrit avec ses quatre chiffres (2016).`.trim());
    const motorisation = texte(v.motorisation, MONDE_MAX_TEXTE);
    const note = texte(v.note, MONDE_MAX_NOTE);
    fiche.vehicules.push({
      id: identifiant(v.id, `${marque} ${modele}`, pris),
      marque,
      modele,
      ...(annee !== undefined && Number.isInteger(annee) && annee >= 1950 && annee <= 2100 ? { annee } : {}),
      ...(motorisation ? { motorisation } : {}),
      ...(note ? { note } : {}),
    });
  }
  for (const m of liste('machines')) {
    voir(m, 'Machine');
    const nom = texte(m.nom, MONDE_MAX_TEXTE);
    if (!nom) continue;
    const genre = (GENRES_MACHINE as readonly string[]).includes(String(m.genre)) ? (m.genre as GenreMachine) : 'autre';
    const note = texte(m.note, MONDE_MAX_NOTE);
    fiche.machines.push({ id: identifiant(m.id, nom, pris), nom, genre, ...(note ? { note } : {}) });
  }
  for (const rubrique of ['materiel', 'projets'] as const) {
    for (const c of liste(rubrique)) {
      voir(c, rubrique === 'materiel' ? 'Matériel' : 'Projet');
      const nom = texte(c.nom, MONDE_MAX_TEXTE);
      if (!nom) continue;
      const note = texte(c.note, MONDE_MAX_NOTE);
      fiche[rubrique].push({ id: identifiant(c.id, nom, pris), nom, ...(note ? { note } : {}) });
    }
  }
  fiche.metier = texte(racine.metier, MONDE_MAX_NOTE);
  if (Array.isArray(racine.sujets)) {
    for (const s of racine.sujets.slice(0, MONDE_MAX_PAR_RUBRIQUE)) {
      const sujet = texte(s, MONDE_MAX_TEXTE);
      if (!sujet) continue;
      const r = texteInterdit(sujet);
      if (r) raisons.push(`Sujet à suivre : ${r}`);
      else if (!fiche.sujets.includes(sujet)) fiche.sujets.push(sujet);
    }
  }
  return raisons.length ? { ok: false, raisons: [...new Set(raisons)] } : { ok: true, fiche };
}

/** Lecteur du fichier : lève une erreur si la fiche ne se lit pas (pour l'écriture sûre). */
export function lireFicheMonde(text: string): FicheMonde {
  const r = controlerFiche(JSON.parse(text.replace(/^\uFEFF/, '')));
  if (!r.ok) throw new Error(r.raisons.join(' '));
  return r.fiche;
}

/** Nombre de choses notées dans la fiche (pour « Ce que Jarvis sait de moi »). */
export function compterFiche(fiche: FicheMonde): number {
  return fiche.vehicules.length + fiche.machines.length + fiche.materiel.length + fiche.projets.length + (fiche.metier ? 1 : 0) + fiche.sujets.length;
}

// ---------------------------------------------------------------------------------------------
// De quoi parle la question ?

/** Un élément de la fiche, tel que la recherche s'en sert. */
export interface ElementMonde {
  rubrique: RubriqueElement;
  id: string;
  /** Nom court, pour le dire (« la Clio », « l'imprimante »). */
  nom: string;
  /**
   * Ce qui s'ajoute à une requête (« Renault Clio IV 2016 1.5 dCi »). **Jamais la note libre** :
   * elle peut contenir n'importe quoi, et ce texte part sur Internet (et chez Claude en renfort).
   */
  contexte: string;
}

export function elementVehicule(v: VehiculeMonde): ElementMonde {
  return {
    rubrique: 'vehicules',
    id: v.id,
    nom: v.modele || v.marque,
    contexte: [v.marque, v.modele, v.annee, v.motorisation].filter((x) => x !== undefined && x !== '').join(' '),
  };
}

export function elementsDeLaFiche(fiche: FicheMonde): ElementMonde[] {
  return [
    ...fiche.vehicules.map(elementVehicule),
    ...fiche.machines.map((m): ElementMonde => ({ rubrique: 'machines', id: m.id, nom: m.nom, contexte: m.nom })),
    ...fiche.materiel.map((m): ElementMonde => ({ rubrique: 'materiel', id: m.id, nom: m.nom, contexte: m.nom })),
    ...fiche.projets.map((p): ElementMonde => ({ rubrique: 'projets', id: p.id, nom: p.nom, contexte: p.nom })),
  ];
}

export function elementParId(fiche: FicheMonde, id: string): ElementMonde | null {
  return elementsDeLaFiche(fiche).find((e) => e.id === id) ?? null;
}

export type ChoixElement =
  | { kind: 'element'; element: ElementMonde }
  /** La seule question que Jarvis pose : « La Clio ou la Golf ? ». */
  | { kind: 'question'; texte: string; choix: ElementMonde[] }
  | { kind: 'aucun' };

const MOTS_VIDES_NOM = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'mon', 'ma', 'mes', 'pour', 'the']);

/** Les mots d'un nom qui le désignent (« Clio IV » → clio ; les chiffres romains et les mots courts ne suffisent pas). */
export function motsDuNom(nom: string): string[] {
  return sansAccents(nom)
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length >= 3 && !MOTS_VIDES_NOM.has(m) && !/^(?:i{1,3}|iv|vi{0,3}|ix|x)$/.test(m) && !/^\d{1,3}$/.test(m));
}

export function contientMot(phrase: string, mot: string): boolean {
  return new RegExp(`(?<![a-z0-9])${mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(phrase);
}

/** L'élément est-il nommé dans la phrase (un mot de son modèle, de sa marque ou de son nom) ? */
function nomme(phrase: string, mots: string[]): boolean {
  return mots.some((m) => contientMot(phrase, m));
}

const DIT_VEHICULE = /\b(?:ma|la|sur ma|de ma|dans ma)\s+(?:voiture|bagnole|caisse|auto)\b|\bmon\s+(?:vehicule|auto|utilitaire|camion|fourgon)\b|\bma\s+(?:camionnette|moto)\b/;
const DIT_IMPRIMANTE = /\b(?:mon|l['’ ])\s*imprimante\b/;
const DIT_TRACEUR = /\b(?:mon|le)\s+(?:traceur|plotter)\b|\bma\s+(?:decoupeuse|machine de decoupe)\b/;

/** Marques courantes : nommée dans la question sans être dans la fiche, la question parle d'une autre voiture. */
export const MARQUES_VOITURE: readonly string[] = [
  'renault', 'peugeot', 'citroen', 'dacia', 'ds', 'volkswagen', 'vw', 'audi', 'seat', 'skoda', 'cupra', 'bmw', 'mini', 'mercedes',
  'opel', 'ford', 'fiat', 'alfa', 'lancia', 'toyota', 'lexus', 'nissan', 'honda', 'mazda', 'suzuki', 'mitsubishi', 'subaru',
  'hyundai', 'kia', 'volvo', 'tesla', 'jeep', 'land rover', 'porsche', 'smart', 'mg', 'byd',
];

function questionChoix(choix: ElementMonde[]): string {
  const noms = choix.map((c) => (c.rubrique === 'vehicules' ? `la ${c.nom}` : c.nom));
  const debut = noms.slice(0, -1).join(', ');
  const q = `${debut} ou ${noms[noms.length - 1]} ?`;
  return q.charAt(0).toUpperCase() + q.slice(1);
}

/**
 * De quel élément de la fiche parle la question ? Règles seules, sans modèle.
 *
 * - un élément nommé (« la clio », le nom d'un projet) : lui ;
 * - « ma voiture », ou une question de voiture sans nom (`domaineVoiture`) : le véhicule de la fiche ;
 *   s'il y en a deux et que la phrase ne dit pas lequel, **une** question ;
 * - une autre marque nommée (« sur une Peugeot 208 » alors que la fiche a une Clio) : aucun, la
 *   question est cherchée telle quelle ;
 * - « mon imprimante », « mon traceur » : la machine de ce genre.
 */
export function choisirElement(question: string, fiche: FicheMonde, options: { domaineVoiture?: boolean } = {}): ChoixElement {
  const phrase = sansAccents(question);
  const tous = elementsDeLaFiche(fiche);

  // 1. Un élément nommé.
  const nommes = tous.filter((e) => {
    if (e.rubrique === 'vehicules') {
      const v = fiche.vehicules.find((x) => x.id === e.id)!;
      return nomme(phrase, motsDuNom(v.modele));
    }
    const mots = motsDuNom(e.nom);
    // Un nom de plusieurs mots : tous ses mots (« support de téléphone » ne répond pas à « téléphone »).
    return mots.length > 0 && mots.every((m) => contientMot(phrase, m));
  });
  if (nommes.length === 1) return { kind: 'element', element: nommes[0]! };
  if (nommes.length > 1) {
    // Le plus précis d'abord : un véhicule, puis celui dont le nom est le plus long.
    const vehicules = nommes.filter((e) => e.rubrique === 'vehicules');
    if (vehicules.length === 1) return { kind: 'element', element: vehicules[0]! };
    if (vehicules.length > 1) return { kind: 'question', texte: questionChoix(vehicules), choix: vehicules };
    return { kind: 'element', element: [...nommes].sort((a, b) => b.nom.length - a.nom.length)[0]! };
  }

  // 2. Une marque nommée : celle d'un véhicule de la fiche, ou une autre voiture.
  const marquesDites = MARQUES_VOITURE.filter((m) => contientMot(phrase, m));
  if (marquesDites.length) {
    const deLaMarque = fiche.vehicules.filter((v) => marquesDites.some((m) => contientMot(sansAccents(v.marque), m)));
    if (deLaMarque.length === 1) return { kind: 'element', element: elementVehicule(deLaMarque[0]!) };
    if (deLaMarque.length > 1) {
      const choix = deLaMarque.map(elementVehicule);
      return { kind: 'question', texte: questionChoix(choix), choix };
    }
    return { kind: 'aucun' };
  }

  // 3. « ma voiture », ou une question de voiture sans nom.
  if (DIT_VEHICULE.test(phrase) || options.domaineVoiture) {
    if (fiche.vehicules.length === 1) return { kind: 'element', element: elementVehicule(fiche.vehicules[0]!) };
    if (fiche.vehicules.length > 1) {
      const choix = fiche.vehicules.map(elementVehicule);
      return { kind: 'question', texte: questionChoix(choix), choix };
    }
    return { kind: 'aucun' };
  }

  // 4. « mon imprimante », « mon traceur ».
  const genre: GenreMachine | null = DIT_IMPRIMANTE.test(phrase) ? 'imprimante-3d' : DIT_TRACEUR.test(phrase) ? 'traceur' : null;
  if (genre) {
    const machines = fiche.machines.filter((m) => m.genre === genre);
    const choix = machines.map((m): ElementMonde => ({ rubrique: 'machines', id: m.id, nom: m.nom, contexte: m.nom }));
    if (choix.length === 1) return { kind: 'element', element: choix[0]! };
    if (choix.length > 1) return { kind: 'question', texte: questionChoix(choix), choix };
  }
  return { kind: 'aucun' };
}

/** La réponse à « La Clio ou la Golf ? » : l'élément nommé, ou `null` si elle n'en nomme aucun (ou plusieurs). */
export function choisirDansReponse(reponse: string, choix: readonly ElementMonde[]): ElementMonde | null {
  const phrase = sansAccents(reponse);
  const dits = choix.filter((c) => nomme(phrase, motsDuNom(c.nom)) || nomme(phrase, motsDuNom(c.contexte)));
  if (dits.length === 1) return dits[0]!;
  // « la première », « la deuxième ».
  const rang = /\b(?:premi[eè]re?|1(?:er|ere)?)\b/.test(phrase) ? 0 : /\b(?:deuxi[eè]me|seconde?|2(?:e|eme)?)\b/.test(phrase) ? 1 : -1;
  return dits.length === 0 && rang >= 0 && rang < choix.length ? choix[rang]! : null;
}
