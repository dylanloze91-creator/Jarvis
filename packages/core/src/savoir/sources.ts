/**
 * Les sources de « l'assistant qui sait », de la plus sûre à la moins sûre.
 *
 * La table des sites est rangée par domaine. Elle ne dit pas qu'un site a raison : elle dit à quel
 * point Jarvis peut s'appuyer sur lui quand un extrait y a été **vérifié**.
 */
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

/** Une page qui a servi de preuve, gardée au carnet. */
export interface SourceSavoir {
  url: string;
  titre: string;
  niveau: NiveauSource;
}

export type Confiance = 'sur' | 'probable' | 'pas-sur';
