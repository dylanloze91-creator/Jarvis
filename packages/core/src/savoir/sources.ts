/**
 * Les sources de « l'assistant qui sait », de la plus sûre à la moins sûre, et la confiance calculée
 * **par du code, pas par le modèle** (`docs/specs/assistant-qui-sait.md`, § 2.3).
 *
 * La table des sites est rangée par domaine. Elle ne dit pas qu'un site a raison : elle dit à quel
 * point Jarvis peut s'appuyer sur lui quand un extrait y a été **vérifié**.
 */
import { dimensionDe, memeValeur, type ValeurSavoir } from './valeurs.js';

export const NIVEAUX_SOURCE = ['document', 'officiel', 'mesure', 'specialise', 'forum', 'site', 'ia'] as const;
export type NiveauSource = (typeof NIVEAUX_SOURCE)[number];

/** Rang d'un niveau : 0 = le plus sûr. */
export function rangNiveau(n: NiveauSource): number {
  return NIVEAUX_SOURCE.indexOf(n);
}

export const NOM_NIVEAU: Record<NiveauSource, string> = {
  document: 'ton document',
  officiel: 'site du fabricant',
  mesure: 'ta mesure',
  specialise: 'site spécialisé',
  forum: 'forum',
  site: 'site',
  ia: 'écrit par Claude',
};

export type DomaineSavoir = 'voiture' | 'electronique' | 'robotique' | 'machines';

/**
 * Sites des constructeurs et des fabricants (niveau `officiel`), par domaine. Un nom vaut pour ses
 * sous-domaines (« docs.espressif.com ») et, s'il n'a pas de point, pour toutes ses extensions
 * (« renault » : renault.fr, renault.com).
 */
export const SITES_OFFICIELS: Record<DomaineSavoir, readonly string[]> = {
  voiture: [
    'renault', 'peugeot', 'citroen', 'dacia', 'dsautomobiles', 'volkswagen', 'audi', 'seat', 'skoda-auto', 'bmw', 'mercedes-benz',
    'opel', 'ford', 'fiat', 'toyota', 'nissan', 'honda', 'mazda', 'suzuki', 'hyundai', 'kia', 'volvocars', 'tesla', 'bosch-mobility',
    'valeoservice', 'ngk', 'varta-automotive',
  ],
  electronique: [
    'espressif.com', 'raspberrypi.com', 'raspberrypi.org', 'arduino.cc', 'st.com', 'ti.com', 'microchip.com', 'nxp.com', 'analog.com',
    'infineon.com', 'onsemi.com', 'vishay.com', 'nordicsemi.com', 'bosch-sensortec.com', 'maxlinear.com', 'diodes.com', 'rohm.com',
    'murata.com', 'omron.com', 'te.com', 'molex.com', 'wago.com', 'meanwell.com', 'nexperia.com', 'renesas.com',
  ],
  robotique: ['dynamixel.com', 'robotis.com', 'faulhaber.com', 'maxongroup.com', 'trinamic.com', 'odriverobotics.com', 'ros.org'],
  machines: [
    'prusa3d.com', 'bambulab.com', 'creality.com', 'elegoo.com', 'anycubic.com', 'klipper3d.org', 'vorondesign.com', 'e3d-online.com',
    'cricut.com', 'silhouetteamerica.com', 'brother', 'rolanddg.com', 'epson', 'xtool.com', 'makita', 'bosch-professional.com',
  ],
};

/** Sites spécialisés reconnus (niveau `specialise`), par domaine. */
export const SITES_SPECIALISES: Record<DomaineSavoir, readonly string[]> = {
  voiture: [
    'fiches-auto.fr', 'revue-technique-auto.fr', 'largus.fr', 'caradisiac.com', 'autoplus.fr', 'oscaro.com', 'autodoc.fr', 'mister-auto.com',
    'vroomly.com', 'idgarages.com', 'haynes.com',
  ],
  electronique: [
    'adafruit.com', 'sparkfun.com', 'seeedstudio.com', 'waveshare.com', 'dfrobot.com', 'digikey.com', 'digikey.fr', 'mouser.com', 'mouser.fr',
    'farnell.com', 'rs-online.com', 'electronics-tutorials.ws', 'allaboutcircuits.com', 'components101.com', 'lastminuteengineers.com',
    'randomnerdtutorials.com', 'hackaday.com', 'sonelec-musique.com', 'electronique-mixte.fr', 'kicad.org',
  ],
  robotique: ['pololu.com', 'robotshop.com', 'generationrobots.com', 'gotronic.fr', 'servocity.com'],
  machines: ['all3dp.com', '3dnatives.com', 'lesimprimantes3d.fr', 'cults3d.com', 'printables.com', 'tomshardware.com', 'lesnumeriques.com'],
};

/** Forums et sites de questions et réponses (niveau `forum`), quel que soit le domaine. */
const SITES_FORUM: readonly string[] = [
  'reddit.com', 'stackexchange.com', 'stackoverflow.com', 'quora.com', 'commentcamarche.net', 'forum-auto.com', 'futura-sciences.com',
  'techniconnexion.com', 'developpez.net', 'eevblog.com', 'facebook.com', 'discord.com',
];

function hote(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function hoteEst(h: string, nom: string): boolean {
  if (nom.includes('.')) return h === nom || h.endsWith(`.${nom}`);
  // Sans point : le nom de l'organisation, toutes extensions (« renault.fr », « renault.co.uk »).
  // Jamais un simple sous-domaine (« renault.exemple.fr » n'est pas Renault).
  const parties = h.split('.');
  const n = parties.length;
  if (n < 2) return false;
  if (parties[n - 2] === nom) return true;
  return n >= 3 && (parties[n - 2] === 'co' || parties[n - 2] === 'com') && parties[n - 3] === nom;
}

/**
 * Le niveau d'une page d'après son adresse. Un forum reste un forum même chez un fabricant
 * (« forum.arduino.cc », « community.st.com ») : on y lit des avis, pas la fiche technique.
 */
export function niveauSource(url: string): NiveauSource {
  const h = hote(url);
  let chemin = '';
  try {
    chemin = new URL(url).pathname.toLowerCase();
  } catch {
    /* une source qui n'est pas une adresse : son nom suffit */
  }
  if (/^(?:forums?|community|communaute|discuss|answers|ask|support-forum)\./.test(h) || /forum/.test(h) || /\/(?:forums?|community|questions|answers|t|threads?)\//.test(chemin)) return 'forum';
  if (SITES_FORUM.some((s) => hoteEst(h, s))) return 'forum';
  for (const sites of Object.values(SITES_OFFICIELS)) if (sites.some((s) => hoteEst(h, s))) return 'officiel';
  for (const sites of Object.values(SITES_SPECIALISES)) if (sites.some((s) => hoteEst(h, s))) return 'specialise';
  return 'site';
}

/** Le site d'une source (« https://www.espressif.com/… » → « espressif.com »). */
export function siteSavoir(url: string): string {
  return hote(url);
}

// ---------------------------------------------------------------------------------------------
// Faits et confiance

export interface SourceSavoir {
  /** Adresse, ou nom du document de l'utilisateur. */
  url: string;
  titre: string;
  niveau: NiveauSource;
}

/** Un fait retenu : sa phrase a été retrouvée dans le texte lu. */
export interface FaitSavoir {
  /** La réponse proposée, en une phrase. */
  reponse: string;
  /** Valeur comparable, s'il y en a une. */
  valeur?: ValeurSavoir;
  /** La phrase exacte de la page. */
  extrait: string;
  source: SourceSavoir;
  /** Lu par règle, sans modèle. */
  parRegle?: boolean;
}

export type Confiance = 'sur' | 'probable' | 'pas-sur';

export const MOT_CONFIANCE: Record<Confiance, string> = { sur: 'Sûr', probable: 'Probable', 'pas-sur': 'Pas sûr' };

export interface GroupeFaits {
  valeur: ValeurSavoir;
  faits: FaitSavoir[];
  /** Meilleur niveau du groupe. */
  niveau: NiveauSource;
  /** Sites différents qui la donnent. */
  sites: string[];
}

export interface Evaluation {
  confiance: Confiance;
  /** Le fait principal (meilleure source du groupe retenu) ; `null` : rien de retenu. */
  retenu: FaitSavoir | null;
  /** Les faits d'accord avec lui (lui compris). */
  daccord: FaitSavoir[];
  /** Désaccord : l'autre réponse, vérifiée elle aussi, sur la même grandeur. */
  desaccord: { retenue: GroupeFaits; autres: GroupeFaits[]; raison: string } | null;
  /** Valeurs d'une autre grandeur (« F23 » à côté de « 15 A ») : des compléments, pas des désaccords. */
  complements: GroupeFaits[];
  /** Pourquoi cette confiance, en une phrase. */
  raison: string;
}

function meilleur(faits: FaitSavoir[]): FaitSavoir {
  return [...faits].sort((a, b) => rangNiveau(a.source.niveau) - rangNiveau(b.source.niveau))[0]!;
}

function grouper(faits: FaitSavoir[]): GroupeFaits[] {
  const groupes: GroupeFaits[] = [];
  for (const f of faits) {
    if (!f.valeur) continue;
    const g = groupes.find((x) => memeValeur(x.valeur, f.valeur!));
    if (g) g.faits.push(f);
    else groupes.push({ valeur: f.valeur, faits: [f], niveau: f.source.niveau, sites: [] });
  }
  for (const g of groupes) {
    g.niveau = meilleur(g.faits).source.niveau;
    g.sites = [...new Set(g.faits.map((f) => siteSavoir(f.source.url)))];
  }
  return groupes;
}

/** Sites différents du groupe dont le niveau est au moins `seuil`. */
function sitesAuMoins(g: GroupeFaits, seuil: NiveauSource): number {
  return new Set(g.faits.filter((f) => rangNiveau(f.source.niveau) <= rangNiveau(seuil)).map((f) => siteSavoir(f.source.url))).size;
}

function confianceGroupe(g: GroupeFaits): { confiance: Confiance; raison: string } {
  const aOfficiel = g.faits.some((f) => f.source.niveau === 'document' || f.source.niveau === 'officiel');
  if (aOfficiel) {
    const f = g.faits.find((x) => x.source.niveau === 'document' || x.source.niveau === 'officiel')!;
    return { confiance: 'sur', raison: f.source.niveau === 'document' ? 'c’est écrit dans ton document' : 'c’est écrit sur le site du fabricant' };
  }
  if (sitesAuMoins(g, 'specialise') >= 2) return { confiance: 'sur', raison: 'deux sites spécialisés disent la même chose' };
  if (g.faits.some((f) => f.source.niveau === 'mesure')) return { confiance: 'probable', raison: 'c’est ta mesure' };
  if (sitesAuMoins(g, 'specialise') === 1) return { confiance: 'probable', raison: 'un seul site spécialisé le dit' };
  if (sitesAuMoins(g, 'forum') >= 2) return { confiance: 'probable', raison: 'deux forums disent la même chose' };
  if (g.faits.every((f) => f.source.niveau === 'ia')) return { confiance: 'pas-sur', raison: 'seul Claude le dit, sans source lue' };
  return { confiance: 'pas-sur', raison: g.sites.length > 1 ? 'des sites peu sûrs le disent' : 'une seule source, peu sûre' };
}

const ORDRE_CONFIANCE: Confiance[] = ['pas-sur', 'probable', 'sur'];

function plafonner(c: Confiance, max: Confiance): Confiance {
  return ORDRE_CONFIANCE.indexOf(c) > ORDRE_CONFIANCE.indexOf(max) ? max : c;
}

export interface OptionsEvaluation {
  dangereux?: boolean;
  /**
   * La valeur retenue est-elle de la **sorte attendue** par la question (`attendu.ts`) ? Donnée par
   * la recherche. « Sûr » demande une source sûre **et** une valeur de la sorte attendue ; sinon, une
   * marche en dessous. Absente : l'évaluation d'avant.
   */
  sorteAttendue?: (valeur: ValeurSavoir) => boolean;
}

export const RAISON_PAS_LA_SORTE = 'la source est sûre, mais je ne peux pas contrôler que cette valeur est bien celle demandée';

/**
 * Évalue les faits vérifiés d'une question : la valeur retenue, la confiance, les désaccords.
 *
 * - `sur` : un `document` ou un `officiel` ; ou deux domaines différents, d'accord, de niveau
 *   `specialise` au moins.
 * - `probable` : une seule source `specialise`, ou deux `forum` d'accord (ou une mesure de l'utilisateur).
 * - `pas-sur` : un seul `forum` ou `site`, des `site` seuls, ou seulement `ia`.
 * - sans valeur comparable (texte libre) : `probable` au plus.
 * - sujet dangereux : jamais `sur` sans `document` ni `officiel`.
 * - désaccord : la valeur de la meilleure source est retenue, et dite avec l'autre ; à niveau égal,
 *   Jarvis n'en croit aucune plus que l'autre : `pas-sur`.
 */
export function evaluerFaits(faits: FaitSavoir[], options: OptionsEvaluation = {}): Evaluation {
  if (faits.length === 0) return { confiance: 'pas-sur', retenu: null, daccord: [], desaccord: null, complements: [], raison: 'aucune source lue' };
  const groupes = grouper(faits);

  if (groupes.length === 0) {
    // Texte libre seulement : rien ne se compare, la confiance plafonne à « probable ».
    const f = meilleur(faits);
    const haut = rangNiveau(f.source.niveau) <= rangNiveau('specialise');
    return {
      confiance: haut ? 'probable' : 'pas-sur',
      retenu: f,
      daccord: [f],
      desaccord: null,
      complements: [],
      raison: haut ? `une source (${NOM_NIVEAU[f.source.niveau]}), sans valeur à recouper` : 'une seule source, peu sûre, sans valeur à recouper',
    };
  }

  // Le groupe retenu : la meilleure source d'abord, puis le plus de sites, puis l'ordre de lecture.
  const classes = [...groupes].sort((a, b) => rangNiveau(a.niveau) - rangNiveau(b.niveau) || b.sites.length - a.sites.length);
  const retenue = classes[0]!;
  const memeGrandeur = classes.slice(1).filter((g) => dimensionDe(g.valeur) === dimensionDe(retenue.valeur));
  const complements = classes.slice(1).filter((g) => dimensionDe(g.valeur) !== dimensionDe(retenue.valeur));

  let { confiance, raison } = confianceGroupe(retenue);
  let desaccord: Evaluation['desaccord'] = null;
  if (memeGrandeur.length) {
    const aNiveauEgal = memeGrandeur.some((g) => rangNiveau(g.niveau) === rangNiveau(retenue.niveau) && g.sites.length >= retenue.sites.length);
    const aOfficiel = retenue.niveau === 'document' || retenue.niveau === 'officiel';
    if (aNiveauEgal) {
      confiance = 'pas-sur';
      raison = 'des sources de même niveau ne disent pas la même chose';
    } else if (!aOfficiel) {
      confiance = plafonner(confiance, 'probable');
    }
    desaccord = {
      retenue,
      autres: memeGrandeur,
      raison: aNiveauEgal
        ? 'Je ne sais pas laquelle croire : elles viennent de sources de même niveau.'
        : `Je crois la première : elle vient d’une meilleure source (${NOM_NIVEAU[retenue.niveau]}).`,
    };
  }
  if (options.dangereux && confiance === 'sur' && !(retenue.niveau === 'document' || retenue.niveau === 'officiel')) {
    confiance = 'probable';
    raison = 'sujet dangereux : il faudrait le manuel ou le site du fabricant pour en être sûr';
  }
  if (confiance === 'sur' && options.sorteAttendue && !options.sorteAttendue(retenue.valeur)) {
    confiance = 'probable';
    raison = RAISON_PAS_LA_SORTE;
  }
  return { confiance, retenu: meilleur(retenue.faits), daccord: retenue.faits, desaccord, complements, raison };
}
