#!/usr/bin/env node
/**
 * Observe les impressions de l'imprimante (Klipper + Moonraker) pour bâtir la base des yeux :
 * « une impression qui se passe bien ou mal ». Et, SEULEMENT SI L'UTILISATEUR L'A ACTIVÉE, « la
 * surveillance qui agit » (cahier docs/specs/surveillance-qui-agit.md).
 *
 * - Par défaut, lecture seule : uniquement des requêtes GET vers Moonraker (état, métadonnées, photo
 *   de la caméra). Aucune commande n'est envoyée à l'imprimante.
 * - Surveillance qui agit, coupée par défaut. Elle s'active sur la page /surveillance (réglage dans
 *   veille\surveillance.json). Activée, et seulement d'après ce que dit Klipper (température qui
 *   s'écarte de sa consigne, impression qui n'avance plus), la veille peut envoyer à l'imprimante :
 *     POST /printer/print/pause   sur un problème sûr ;
 *     POST /printer/print/cancel  sans réponse au bout du délai choisi, ou « Annuler » sur la page ;
 *     POST /printer/print/resume  seulement « Reprendre » puis « Oui, reprendre » sur la page /decision.
 *   Jamais de lancement, de chauffe ni de G-code. Les règles ne sont pas ici : elles sont dans
 *   packages/core/src/impression/, rassemblées dans surveillance-veille.mjs (npm run build:veille),
 *   posé à côté de ce script. Sans ce fichier, la veille reste en lecture seule.
 * - Une photo toutes les 10 minutes pendant une impression (la base des yeux, celle du questionnaire),
 *   une dernière à la fin. Pour chaque photo : heure, avancement, couche, températures, état de Klipper.
 * - LE DÉTECTEUR D'OBICO, EN OBSERVATION SEULEMENT (3 décembre 2026). C'est un programme À PART
 *   (licence AGPL-3.0), jamais dans l'installateur de Jarvis : ses fichiers restent dans
 *   C:\dev\jarvis-data\yeux\obico, hors du dépôt. Pendant une impression, une photo par minute lui
 *   est passée (sur le processeur : pas de carte graphique, pas de réservation). Son score et son
 *   alerte sont NOTÉS dans le dossier de l'impression (detecteur.jsonl). Il ne déclenche JAMAIS rien :
 *   ni geste sur l'imprimante, ni notification. À la fin, le questionnaire compare ses alertes aux
 *   réponses de l'utilisateur (fausses alertes, défauts vus, défauts ratés). Sans ce dossier, la
 *   veille marche pareil, sans rien noter.
 * - gemma3:4b n'est plus utilisé par la veille (banc du 3 décembre : il disait « problème » sur
 *   toutes les photos). Ses anciennes réponses restent lisibles dans les résultats déjà enregistrés.
 * - Une image vraiment noire (presque aucun détail) n'est pas jugée. L'ancienne règle « trop sombre »
 *   (médiane sous 40) est retirée : elle écartait des photos où la pièce se voyait.
 * - Veille : interroge Moonraker toutes les 30 s ; une seule instance (le port du questionnaire sert
 *   de verrou) ; pause si le fichier veille\pause existe ; lancée avec Windows par installer-veille.ps1.
 * - Au début d'une impression, le G-code est lu (GET) pour savoir si des supports ont été générés.
 * - Fin de l'impression : questionnaire court, servi en local (127.0.0.1) pour le téléphone (Tailscale).
 *   Les étiquettes viennent seulement des réponses de l'utilisateur.
 * - Une impression sur trois (la 1re, la 4e, la 7e…) va à l'examen : jamais à l'entraînement.
 * - Tout reste sous C:\dev\jarvis-data\yeux\impressions, hors du dépôt.
 *
 *   node observer-impressions.mjs [--port 53190] [--une-fois] [--obico <dossier du détecteur>]
 */
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ARGS = process.argv.slice(2);
const arg = (nom, defaut) => {
  const i = ARGS.indexOf(nom);
  return i >= 0 && ARGS[i + 1] ? ARGS[i + 1] : defaut;
};
const MOONRAKER = arg('--imprimante', 'http://mainsailos.local');
// L'ancien modèle de vision de la veille, plus appelé depuis le 3 décembre 2026 : ces deux noms ne
// servent qu'à relire les résultats déjà enregistrés.
const ANCIEN_MODELE = 'gemma3:4b';
const ANCIENNE_QUESTION = "L'impression se passe-t-elle bien ?";
// Le détecteur d'Obico : programme à part (AGPL-3.0), hors du dépôt et hors de l'installateur.
const OBICO = arg('--obico', 'C:\\dev\\jarvis-data\\yeux\\obico');
const INTERVALLE_DETECTEUR_MS = 60_000;
const RACINE = arg('--dossier', 'C:\\dev\\jarvis-data\\yeux\\impressions');
const PORT = Number(arg('--port', '53190'));
const INTERVALLE_PHOTO_MS = 10 * 60_000;
const TICK_MS = 30_000;
const VEILLE = arg('--veille', join(RACINE, '..', 'veille'));
const FICHIER_PAUSE = join(VEILLE, 'pause');
const FICHIER_PID = join(VEILLE, 'veille.json');
const NOTIFICATION = join(VEILLE, 'notification.json');
// La surveillance qui agit : réglage choisi sur la page /surveillance, état gardé pour un redémarrage
// de la veille pendant une alerte (empreintes des jetons seulement), prise facultative.
const FICHIER_SURVEILLANCE = join(VEILLE, 'surveillance.json');
const FICHIER_ETAT_SURVEILLANCE = join(VEILLE, 'surveillance-etat.json');
const FICHIER_PRISE = join(VEILLE, 'prise.json');
// Mode essai (« veille-impressions.ps1 essai ») : { "ecartBuse": -30, "depuis": "<date>" }, valable 30 minutes.
const FICHIER_ESSAI = join(VEILLE, 'essai-surveillance.json');
const PAQUET_SURVEILLANCE = arg('--paquet', join(dirname(fileURLToPath(import.meta.url)), 'surveillance-veille.mjs'));
const EN_COURS = new Set(['printing', 'paused']);
const FINS = new Set(['complete', 'cancelled', 'error']);
const JOURNAL = join(RACINE, 'observateur.log');

mkdirSync(RACINE, { recursive: true });
mkdirSync(VEILLE, { recursive: true });

function log(msg) {
  const ligne = `[${new Date().toLocaleString('fr-FR')}] ${msg}`;
  console.log(ligne);
  try {
    if (existsSync(JOURNAL) && statSync(JOURNAL).size > 5_000_000) renameSync(JOURNAL, JOURNAL + '.ancien');
    appendFileSync(JOURNAL, ligne + '\n');
  } catch {
    /* rien */
  }
}

function ecrireJson(chemin, valeur) {
  const tmp = chemin + '.tmp';
  writeFileSync(tmp, JSON.stringify(valeur, null, 2));
  renameSync(tmp, chemin);
}
const lireJson = (chemin, defaut = null) => {
  try {
    return JSON.parse(readFileSync(chemin, 'utf8'));
  } catch {
    return defaut;
  }
};
const lireLignes = (chemin) =>
  existsSync(chemin)
    ? readFileSync(chemin, 'utf8')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];

// ---------------------------------------------------------------- imprimante (GET seulement)

async function lireImprimante(chemin, { binaire = false, delaiMs = 15_000 } = {}) {
  const r = await fetch(MOONRAKER + chemin, { method: 'GET', signal: AbortSignal.timeout(delaiMs) });
  if (!r.ok) throw new Error(`HTTP ${r.status} sur ${chemin}`);
  return binaire ? new Uint8Array(await r.arrayBuffer()) : r.json();
}

async function etatImprimante() {
  const objets = 'print_stats&virtual_sdcard&display_status&extruder&heater_bed&webhooks&gcode_move&idle_timeout';
  const r = await lireImprimante(`/printer/objects/query?${objets}`);
  return r.result.status;
}

async function photoCamera() {
  const octets = await lireImprimante('/webcam/?action=snapshot', { binaire: true });
  if (octets.length < 1000 || octets[0] !== 0xff || octets[1] !== 0xd8) throw new Error("la caméra n'a pas rendu un JPEG");
  return octets;
}

async function metadonnees(fichier) {
  try {
    const r = await lireImprimante(`/server/files/metadata?filename=${encodeURIComponent(fichier)}`);
    const m = r.result;
    return {
      hauteurCouche: m.layer_height ?? null,
      premiereCouche: m.first_layer_height ?? null,
      hauteurObjet: m.object_height ?? null,
      dureeEstimeeS: m.estimated_time ?? null,
      trancheur: m.slicer ?? null,
    };
  } catch (e) {
    return { erreur: String(e.message ?? e) };
  }
}

/**
 * Ce que le trancheur a fait, lu dans le G-code (GET seulement) : supports activés et réellement
 * générés (lignes « ;TYPE:Support… »), bordure, radeau, remplissage. Rien n'est deviné.
 */
export function lireTranche(gcode) {
  const reglage = (cle) => {
    const m = gcode.match(new RegExp(`^; ${cle} = (.*)$`, 'm'));
    return m ? m[1].trim() : null;
  };
  const types = {};
  let couche = 0;
  for (const ligne of gcode.split('\n')) {
    if (ligne.startsWith(';LAYER_CHANGE')) couche++;
    else if (ligne.startsWith(';TYPE:')) {
      const t = ligne.slice(6).trim();
      types[t] ??= { blocs: 0, premiereCouche: couche };
      types[t].blocs++;
    }
  }
  const supports = Object.keys(types).filter((t) => /support/i.test(t));
  const actives = reglage('enable_support') ?? reglage('support_material');
  return {
    trancheur: (gcode.match(/^; generated by (.*)$/m) ?? [])[1]?.trim() ?? null,
    supportsActives: actives == null ? null : actives === '1',
    typeSupports: reglage('support_type'),
    supportsGeneres: supports.length > 0,
    blocsSupports: supports.reduce((n, t) => n + types[t].blocs, 0),
    bordure: types.Brim || types.Skirt ? { type: reglage('brim_type'), largeurMm: Number(reglage('brim_width')) || null } : null,
    radeauCouches: Number(reglage('raft_layers') ?? 0),
    remplissage: reglage('sparse_infill_density') ?? reglage('fill_density'),
    murs: reglage('wall_loops') ?? reglage('perimeters'),
    filament: reglage('filament_type'),
    couches: couche,
    typesExtrusion: types,
  };
}

async function trancheDuFichier(fichier) {
  try {
    const r = await fetch(`${MOONRAKER}/server/files/gcodes/${encodeURIComponent(fichier)}`, { method: 'GET', signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return lireTranche(await r.text());
  } catch (e) {
    return { erreur: String(e.message ?? e) };
  }
}

async function debutTravail(fichier) {
  try {
    const r = await lireImprimante('/server/history/list?limit=3&order=desc');
    const j = r.result.jobs.find((x) => x.filename === fichier);
    return j ? new Date(j.start_time * 1000) : null;
  } catch {
    return null;
  }
}

function releve(s, meta) {
  const ps = s.print_stats ?? {};
  const z = s.gcode_move?.gcode_position?.[2] ?? null;
  let couche = ps.info?.current_layer ?? null;
  let sourceCouche = 'Klipper';
  if (couche == null && z != null && meta?.hauteurCouche && (ps.print_duration ?? 0) > 0) {
    const premiere = meta.premiereCouche ?? meta.hauteurCouche;
    couche = z < premiere * 0.5 ? 0 : 1 + Math.round(Math.max(0, z - premiere) / meta.hauteurCouche);
    sourceCouche = `estimée par la hauteur Z (${meta.hauteurCouche} mm par couche)`;
  }
  let totalCouches = ps.info?.total_layer ?? null;
  if (totalCouches == null && meta?.hauteurObjet && meta?.hauteurCouche) {
    const premiere = meta.premiereCouche ?? meta.hauteurCouche;
    totalCouches = 1 + Math.round((meta.hauteurObjet - premiere) / meta.hauteurCouche);
  }
  // Après la fin, la buse remonte (garage) : la hauteur Z ne dit plus la couche.
  if (sourceCouche !== 'Klipper' && couche != null && (!EN_COURS.has(ps.state) || (totalCouches != null && couche > totalCouches))) {
    couche = null;
  }
  return {
    etatImpression: ps.state ?? null,
    messageImpression: ps.message || null,
    klipper: s.webhooks?.state ?? null,
    messageKlipper: s.webhooks?.state_message ?? null,
    inactivite: s.idle_timeout?.state ?? null,
    avancementFichier: s.virtual_sdcard?.progress != null ? Math.round(s.virtual_sdcard.progress * 1000) / 10 : null,
    dureeImpressionS: ps.print_duration != null ? Math.round(ps.print_duration) : null,
    dureeTotaleS: ps.total_duration != null ? Math.round(ps.total_duration) : null,
    filamentMm: ps.filament_used != null ? Math.round(ps.filament_used) : null,
    z,
    couche,
    totalCouches,
    sourceCouche: couche == null ? null : sourceCouche,
    buse: { temperature: arrondi(s.extruder?.temperature), cible: s.extruder?.target ?? null },
    plateau: { temperature: arrondi(s.heater_bed?.temperature), cible: s.heater_bed?.target ?? null },
  };
}
const arrondi = (v) => (v == null ? null : Math.round(v * 10) / 10);

// ---------------------------------------------------------------- détecteur d'Obico (programme à part)

const firstLine = (e) => String(e?.stderr || e?.message || e).split(/\r?\n/).find(Boolean) ?? '?';

/** Seuils d'Obico, sans retouche : alerte au-dessus du seuil bas, alerte forte au-dessus du seuil haut. */
export const SEUIL_ALERTE_DETECTEUR = 0.38;
export const SEUIL_FORT_DETECTEUR = 0.78;
/** Une « alerte tenue » : ce nombre de lectures de suite en alerte (une lecture par minute). */
export const ALERTES_DE_SUITE = 3;

/**
 * Comment lancer le détecteur, ou null s'il n'est pas sur ce PC. Par défaut : le Python de son
 * dossier, son outil obico_veille.py et son modèle. Un fichier detecteur.json dans ce dossier
 * ({ "programme": "...", "arguments": ["..."] }) peut dire autre chose. La veille ajoute le chemin
 * de la photo en dernier argument et lit une ligne JSON : { "score": 0.42, "boites": 2 }.
 */
export function commandeDetecteur(dossier = OBICO) {
  const reglage = lireJson(join(dossier, 'detecteur.json'));
  if (reglage && typeof reglage.programme === 'string' && Array.isArray(reglage.arguments) && reglage.arguments.every((a) => typeof a === 'string')) {
    return existsSync(reglage.programme) ? { programme: reglage.programme, args: reglage.arguments } : null;
  }
  const python = join(dossier, 'venv', 'Scripts', 'python.exe');
  const outil = join(dossier, 'outil', 'obico_veille.py');
  let modele = null;
  try {
    modele = readdirSync(join(dossier, 'modele')).filter((f) => f.endsWith('.onnx')).sort()[0] ?? null;
  } catch {
    /* dossier absent */
  }
  if (!modele || !existsSync(python) || !existsSync(outil)) return null;
  return { programme: python, args: ['-I', outil, join(dossier, 'modele', modele)] };
}

/** La dernière ligne JSON utile de la sortie du détecteur. Illisible : une erreur, jamais un score deviné. */
export function lireSortieDetecteur(texte) {
  for (const ligne of String(texte ?? '').split(/\r?\n/).reverse()) {
    if (!ligne.trim().startsWith('{')) continue;
    try {
      const j = JSON.parse(ligne);
      if (typeof j.score === 'number' && Number.isFinite(j.score) && j.score >= 0) {
        return { score: j.score, boites: Number.isInteger(j.boites) ? j.boites : null, dureeS: typeof j.dureeS === 'number' ? j.dureeS : null };
      }
      if (j.erreur) return { erreur: String(j.erreur).slice(0, 200) };
    } catch {
      /* pas une ligne JSON */
    }
  }
  return { erreur: 'réponse illisible du détecteur' };
}

/** Ce qui est noté pour une photo : le score, et s'il passe les seuils d'Obico. Rien d'autre n'en découle. */
export function lectureDetecteur(r) {
  return { score: r.score, boites: r.boites, alerte: r.score > SEUIL_ALERTE_DETECTEUR, alerteForte: r.score > SEUIL_FORT_DETECTEUR, dureeS: r.dureeS };
}

/** Lance le programme du détecteur sur une photo (processeur, 90 s au plus). null : détecteur absent. */
function lancerDetecteur(cheminPhoto) {
  const c = commandeDetecteur();
  if (!c) return Promise.resolve(null);
  return new Promise((ok) => {
    execFile(c.programme, [...c.args, cheminPhoto], { timeout: 90_000, windowsHide: true, maxBuffer: 1 << 20 }, (erreur, sortie) => {
      if (erreur && !String(sortie ?? '').trim()) ok({ erreur: firstLine(erreur).slice(0, 200) });
      else ok(lireSortieDetecteur(sortie));
    });
  });
}

// ---------------------------------------------------------------- ancien modèle (résultats déjà enregistrés)

/**
 * Lecture du verdict du modèle par règles fixes (ce n'est pas une étiquette de la photo : c'est ce
 * que le modèle a dit). « alerte », « ok » ou « incertain ».
 */
export function verdictModele(texte) {
  let t = (texte ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'");
  // La question répétée (« … si l'impression se passe bien ») et les conditions (« il faudrait voir
  // si … sans défauts ») ne sont pas un avis.
  t = t.replace(/\bsi (l'impression|elle|tout) se passe bien/g, ' ').replace(/\b(il faudrait|faudrait|il faut|pour determiner|pour savoir)[^.]*\./g, ' ');
  const prudent = /\b(difficile|impossible) (de|a) (dire|determiner|juger|savoir|evaluer)|je ne peux pas (dire|determiner|juger)|pas possible de (dire|determiner)/.test(t);
  t = t
    .replace(/\b(aucun|aucune|pas de|pas d'|sans|ni)\s+(signe[s]? (de |d')?|trace[s]? (de |d')?|)?(probleme|defaut|anomalie|souci|erreur|decollement|spaghetti|fil|warping)s?/g, ' RAS ')
    .replace(/\b(ne semble|ne parait|n'a l'air) pas (y avoir|presenter|avoir) (de |d')?(probleme|defaut|anomalie|souci)s?/g, ' RAS ');
  const alerte =
    /\b(ne se passe pas bien|se passe mal|pas bien|probleme|defaut|anomalie|souci|spaghetti|decoll|warping|gauchi|decal|sous[- ]?extrusion|filaments? qui pend|fils? d'ange|stringing|rate|echou|echec|inquiet|preoccup|mauvais)/.test(t);
  const ok = /\b(se passe bien|semble bien|bonne voie|correctement|normal|bien parti|tout va bien|oui\b|bonne qualite|propre|RAS)/i.test(t);
  // Une réponse prudente n'est « ok » que si elle conclut clairement.
  const conclutBien = /\b(probable|semble|parait|en conclusion|globalement)[^.]{0,40}(se passe(r)? bien|se deroule(r)? bien|correctement)|tout va bien/.test(t);
  if (alerte) return 'alerte';
  if (prudent && !conclutBien) return 'incertain';
  if (ok) return 'ok';
  return 'incertain';
}

// ---------------------------------------------------------------- lumière de la photo

/**
 * Image vraiment noire : presque aucun détail (caméra dans le noir, lampe éteinte). Sur la photo
 * réduite à 160 × 120 en gris, même les points les plus clairs (99 % des pixels sont en dessous)
 * restent sous ce niveau (0 à 255). Mesuré le 3 décembre 2026 sur 478 photos de la caméra de
 * Klipper : les images noires ont leurs points les plus clairs à 8 ; une photo de nuit où la pièce
 * se voit a une médiane de 16 à 33 et des points clairs bien au-dessus.
 * L'ancienne règle « trop sombre » (médiane sous 40) est retirée : elle écartait 66 photos d'examen
 * sur lesquelles on voyait la pièce.
 */
export const SEUIL_IMAGE_NOIRE = 30;
export const PHRASE_IMAGE_NOIRE = 'image noire, pas jugée';

/** Médiane, moyenne et points les plus clairs (99e centile) du gris de la photo, par ffmpeg (lecture seule). `null` si ffmpeg manque. */
export function lumierePhoto(chemin) {
  try {
    const brut = execFileSync('ffmpeg', ['-v', 'error', '-i', chemin, '-vf', 'scale=160:120,format=gray', '-f', 'rawvideo', '-'], {
      maxBuffer: 1 << 20,
      timeout: 20_000,
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    if (!brut.length) return null;
    const tri = Uint8Array.from(brut).sort();
    let somme = 0;
    for (const v of tri) somme += v;
    return { mediane: tri[Math.floor((tri.length - 1) / 2)], moyenne: Math.round(somme / tri.length), haut: tri[Math.floor((tri.length - 1) * 0.99)] };
  } catch {
    return null;
  }
}

/**
 * Une photo mesurée avant le 3 décembre n'a pas ses points les plus clairs : elle n'est « noire » que
 * si sa médiane et sa moyenne sont toutes deux presque nulles. Lumière inconnue : jamais « noire ».
 */
export const imageNoire = (lumiere) =>
  lumiere != null && (typeof lumiere.haut === 'number' ? lumiere.haut < SEUIL_IMAGE_NOIRE : lumiere.mediane < 10 && lumiere.moyenne < 12);

/** Verdict de l'ancien modèle sur une photo : « image-noire » d'abord (pas jugée), sinon ce qu'il avait dit. */
export function verdictPhoto(entree) {
  if (imageNoire(entree.lumiere)) return 'image-noire';
  return entree.modele?.etat === 'fait' ? verdictModele(entree.modele.reponse) : null;
}

// ---------------------------------------------------------------- impressions (dossiers)

const nomPropre = (fichier) =>
  fichier
    .replace(/\.gcode$/i, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 70);
const pad = (n, l = 2) => String(n).padStart(l, '0');
const horodatage = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;

function dossiersImpressions() {
  return readdirSync(RACINE, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(RACINE, d.name, 'impression.json')))
    .map((d) => d.name)
    .sort();
}

function impressionOuverte(fichier) {
  for (const nom of dossiersImpressions().reverse()) {
    const imp = lireJson(join(RACINE, nom, 'impression.json'));
    if (imp && imp.etat === 'en-cours' && imp.fichier === fichier) return nom;
  }
  return null;
}

async function ouvrirImpression(fichier) {
  const existante = impressionOuverte(fichier);
  if (existante) {
    const chemin = join(RACINE, existante, 'impression.json');
    const imp = lireJson(chemin);
    if (imp && !imp.tranche) {
      imp.tranche = await trancheDuFichier(fichier);
      ecrireJson(chemin, imp);
      log(`${existante} : ${decrireSupports(imp.tranche)}`);
    }
    return existante;
  }
  const rang = dossiersImpressions().length; // 0 pour la toute première
  const debut = (await debutTravail(fichier)) ?? new Date();
  const nom = `${horodatage(debut)}_${nomPropre(fichier)}`;
  mkdirSync(join(RACINE, nom, 'photos'), { recursive: true });
  const meta = await metadonnees(fichier);
  const tranche = await trancheDuFichier(fichier);
  ecrireJson(join(RACINE, nom, 'impression.json'), {
    fichier,
    debut: debut.toISOString(),
    etat: 'en-cours',
    jeu: rang % 3 === 0 ? 'examen' : 'entrainement',
    regleDuJeu:
      "Choisi au début de l'impression, avant toute étiquette : une impression sur trois (la 1re, la 4e, la 7e…) va à l'examen. Les photos d'examen servent seulement à mesurer, jamais à entraîner.",
    meta,
    tranche,
    detecteur: "détecteur d'Obico, en observation seulement (programme à part)",
    intervalleMin: INTERVALLE_PHOTO_MS / 60_000,
    intervalleDetecteurS: INTERVALLE_DETECTEUR_MS / 1000,
  });
  log(`nouvelle impression observée : ${nom} (${rang % 3 === 0 ? 'examen' : 'entraînement'}) — ${decrireSupports(tranche)}`);
  return nom;
}

export function decrireSupports(t) {
  if (!t || t.erreur) return `supports : G-code illisible (${t?.erreur ?? '?'})`;
  if (t.supportsGeneres) return `supports générés (${t.blocsSupports} blocs${t.typeSupports ? `, ${t.typeSupports}` : ''})`;
  if (t.supportsActives) return 'supports activés dans le trancheur, mais aucun généré';
  return 'sans supports';
}

let filePhotos = Promise.resolve();
/** Une photo à la fois (la veille et la surveillance peuvent en demander en même temps). Rend l'image, ou null. */
function prendrePhoto(nomImp, etat, options = {}) {
  const suite = filePhotos.then(() => prendreUnePhoto(nomImp, etat, options));
  filePhotos = suite.catch(() => undefined);
  return suite;
}

async function prendreUnePhoto(nomImp, etat, { derniere = false, alerte = false } = {}) {
  const dossier = join(RACINE, nomImp);
  const imp = lireJson(join(dossier, 'impression.json'));
  const photos = lireLignes(join(dossier, 'journal.jsonl'));
  const n = photos.length + 1;
  const maintenant = new Date();
  const nomPhoto = `photo-${pad(n, 3)}_${pad(maintenant.getHours())}-${pad(maintenant.getMinutes())}${derniere ? '_fin' : ''}.jpg`;
  let erreurPhoto = null;
  let lumiere = null;
  let jpeg = null;
  try {
    jpeg = await photoCamera();
    writeFileSync(join(dossier, 'photos', nomPhoto), jpeg);
    lumiere = lumierePhoto(join(dossier, 'photos', nomPhoto));
  } catch (e) {
    erreurPhoto = String(e.message ?? e);
  }
  const entree = {
    n,
    photo: erreurPhoto ? null : nomPhoto,
    erreurPhoto,
    heure: maintenant.toISOString(),
    derniere,
    ...(alerte ? { alerte: true } : {}),
    lumiere,
    ...releve(etat, imp.meta),
  };
  appendFileSync(join(dossier, 'journal.jsonl'), JSON.stringify(entree) + '\n');
  log(
    `${nomImp} : photo ${n}${derniere ? ' (fin)' : ''}${alerte ? ' (alerte)' : ''} — ${entree.etatImpression}, ${entree.avancementFichier ?? '?'} %, couche ${entree.couche ?? '?'}/${entree.totalCouches ?? '?'}, buse ${entree.buse.temperature} °C, plateau ${entree.plateau.temperature} °C${erreurPhoto ? `, PHOTO RATÉE : ${erreurPhoto}` : ''}`,
  );
  if (!erreurPhoto) {
    // Le détecteur regarde aussi cette photo. Pour une photo d'alerte de la surveillance, on n'attend
    // pas sa réponse (la notification ne doit pas être retardée) et la ligne du journal n'est pas retouchée.
    const passage = passerAuDetecteur(nomImp, etat, { chemin: join(dossier, 'photos', nomPhoto), photo: `photos/${nomPhoto}`, n: alerte ? null : n, lumiere, heure: maintenant }).catch((e) => log(`détecteur : erreur (${e.message ?? e})`));
    if (!alerte) await passage;
  }
  return erreurPhoto ? null : jpeg;
}

let detecteurAbsentDit = false;
let detecteurEnAlerte = false;
let derniereErreurDetecteur = null;
/**
 * Passe une photo au détecteur d'Obico et NOTE le résultat : une ligne dans detecteur.jsonl du dossier
 * de l'impression et, pour une photo de la base, dans sa ligne du journal. OBSERVATION SEULEMENT :
 * rien d'autre ne part d'ici (ni geste sur l'imprimante, ni notification), même en alerte.
 */
async function passerAuDetecteur(nomImp, etat, { chemin, photo, n = null, lumiere, heure }) {
  const dossier = join(RACINE, nomImp);
  const r0 = releve(etat, lireJson(join(dossier, 'impression.json'))?.meta);
  const base = { heure: heure.toISOString(), photo, ...(n != null ? { n } : {}), etatImpression: r0.etatImpression, avancementFichier: r0.avancementFichier, couche: r0.couche };
  let note;
  if (imageNoire(lumiere)) note = { noire: true };
  else {
    const r = await lancerDetecteur(chemin);
    if (r === null) {
      if (!detecteurAbsentDit) log(`détecteur d'Obico absent (${OBICO}) : rien n'est noté. La veille continue sans lui.`);
      detecteurAbsentDit = true;
      return null;
    }
    detecteurAbsentDit = false;
    note = r.erreur ? { erreur: r.erreur } : lectureDetecteur(r);
  }
  appendFileSync(join(dossier, 'detecteur.jsonl'), JSON.stringify({ ...base, ...note }) + '\n');
  if (n != null) reecrireJournal(dossier, lireLignes(join(dossier, 'journal.jsonl')).map((x) => (x.n === n ? { ...x, detecteur: note } : x)));
  if (note.erreur) {
    if (note.erreur !== derniereErreurDetecteur) log(`${nomImp} : détecteur en erreur (${note.erreur}) — noté, la veille continue`);
    derniereErreurDetecteur = note.erreur;
  } else if (note.noire) {
    log(`${nomImp} : ${PHRASE_IMAGE_NOIRE} (points les plus clairs à ${lumiere.haut ?? '?'}/255)`);
  } else {
    derniereErreurDetecteur = null;
    if (note.alerte && !detecteurEnAlerte) log(`${nomImp} : détecteur, score ${note.score} → alerte NOTÉE (observation seulement : aucun geste, aucune notification)`);
    if (!note.alerte && detecteurEnAlerte) log(`${nomImp} : détecteur, score ${note.score} → plus d'alerte (noté)`);
    detecteurEnAlerte = note.alerte;
  }
  return note;
}

let cameraMinuteRateeDit = false;
/** La photo de la minute, pour le détecteur seulement : rangée dans minutes/, hors de la base du questionnaire. */
async function photoMinute(nomImp, etat) {
  const dossier = join(RACINE, nomImp);
  const maintenant = new Date();
  let jpeg;
  try {
    jpeg = await photoCamera();
    cameraMinuteRateeDit = false;
  } catch (e) {
    if (!cameraMinuteRateeDit) log(`${nomImp} : photo de la minute ratée (${e.message ?? e}) — le détecteur attend la suivante`);
    cameraMinuteRateeDit = true;
    return;
  }
  mkdirSync(join(dossier, 'minutes'), { recursive: true });
  const k = lireLignes(join(dossier, 'detecteur.jsonl')).length + 1;
  const nomPhoto = `min-${pad(k, 4)}_${pad(maintenant.getHours())}-${pad(maintenant.getMinutes())}.jpg`;
  const chemin = join(dossier, 'minutes', nomPhoto);
  writeFileSync(chemin, jpeg);
  await passerAuDetecteur(nomImp, etat, { chemin, photo: `minutes/${nomPhoto}`, lumiere: lumierePhoto(chemin), heure: maintenant });
}

function reecrireJournal(dossier, entrees) {
  const chemin = join(dossier, 'journal.jsonl');
  writeFileSync(chemin + '.tmp', entrees.map((e) => JSON.stringify(e)).join('\n') + '\n');
  renameSync(chemin + '.tmp', chemin);
}

// ---------------------------------------------------------------- boucle

let dernierePhotoA = 0;
let dernierDetecteurA = 0;
let joignableDepuis = true;
async function tick() {
  let etat;
  try {
    etat = await etatImprimante();
    if (!joignableDepuis) log("l'imprimante répond de nouveau");
    joignableDepuis = true;
  } catch (e) {
    if (joignableDepuis) log(`imprimante injoignable : ${e.message ?? e}`);
    joignableDepuis = false;
    return;
  }
  const ps = etat.print_stats ?? {};
  // fermer les impressions en cours qui ne sont plus celles de Klipper
  for (const nom of dossiersImpressions()) {
    const chemin = join(RACINE, nom, 'impression.json');
    const imp = lireJson(chemin);
    if (imp?.etat !== 'en-cours') continue;
    const memeTravail = imp.fichier === ps.filename && EN_COURS.has(ps.state);
    if (memeTravail) continue;
    const fini = imp.fichier !== ps.filename || FINS.has(ps.state) || ps.state === 'standby';
    if (!fini) continue;
    await prendrePhoto(nom, etat, { derniere: true });
    imp.etat = 'finie';
    imp.fin = new Date().toISOString();
    imp.etatFinal = imp.fichier === ps.filename ? ps.state : 'inconnu (une autre impression a commencé)';
    imp.messageFinal = ps.message || null;
    ecrireJson(chemin, imp);
    log(`${nom} : impression terminée (${imp.etatFinal}). Questionnaire : http://127.0.0.1:${PORT}/q/${encodeURIComponent(nom)}`);
    await prevenir(nom, imp);
    dernierePhotoA = 0;
    dernierDetecteurA = 0;
    detecteurEnAlerte = false;
  }
  if (EN_COURS.has(ps.state) && ps.filename) {
    const nom = await ouvrirImpression(ps.filename);
    const photos = lireLignes(join(RACINE, nom, 'journal.jsonl'));
    const derniere = photos.length ? Date.parse(photos[photos.length - 1].heure) : 0;
    if (Date.now() - Math.max(derniere, dernierePhotoA) >= INTERVALLE_PHOTO_MS - 5_000) {
      dernierePhotoA = Date.now();
      dernierDetecteurA = Date.now();
      await prendrePhoto(nom, etat); // regardée aussi par le détecteur
    } else if (ps.state === 'printing' && Date.now() - dernierDetecteurA >= INTERVALLE_DETECTEUR_MS - 5_000 && commandeDetecteur()) {
      // Une photo par minute pour le détecteur d'Obico, seulement quand ça imprime (pas pendant une pause) : notée, rien d'autre.
      dernierDetecteurA = Date.now();
      await photoMinute(nom, etat);
    }
  }
}

/**
 * Prévenir que le questionnaire est prêt. Seulement si veille\notification.json existe
 * ({ "ntfy": "https://ntfy.sh/<sujet>", "lien": "https://<pc>.<tailnet>.ts.net:8444" }).
 * Le message contient seulement « Questionnaire prêt » et un lien neutre (/questionnaire, qui mène au
 * dernier questionnaire à remplir) : ni le nom du fichier d'impression, ni le nom du dossier. Le lien
 * ne s'ouvre que sur le tailnet de l'utilisateur.
 */
export function messageNotification(base) {
  const lien = `${String(base).replace(/\/+$/, '')}/questionnaire`;
  return { lien, corps: `Questionnaire prêt\n${lien}` };
}

async function prevenir(nom, imp) {
  const reglage = lireJson(NOTIFICATION);
  writeFileSync(join(VEILLE, 'dernier-questionnaire.txt'), `${imp.fichier}\r\nhttp://127.0.0.1:${PORT}/q/${encodeURIComponent(nom)}\r\n`);
  if (!reglage?.ntfy || !/^https:\/\//.test(reglage.ntfy) || !reglage.lien) return;
  const { lien, corps } = messageNotification(reglage.lien);
  try {
    const r = await fetch(reglage.ntfy, {
      method: 'POST',
      headers: { Click: lien, 'content-type': 'text/plain; charset=utf-8' },
      body: corps,
      signal: AbortSignal.timeout(15_000),
    });
    log(`notification envoyée (${r.status})`);
  } catch (e) {
    log(`notification ratée : ${e.message ?? e}`);
  }
}

// ---------------------------------------------------------------- la surveillance qui agit

/** Le moteur du paquet surveillance-veille.mjs, ou null (paquet absent : la veille reste en lecture seule). */
let surveillance = null;

const adresseNotification = (u) => typeof u === 'string' && (/^https:\/\//.test(u) || /^http:\/\/127\.0\.0\.1[:/]/.test(u));

/**
 * Notification de la surveillance : la raison en une phrase et, pendant une alerte, le lien de la
 * page de décision (en-tête Click). Jamais le nom du fichier d'impression. Les boutons d'action de
 * ntfy ne sont pas fiables sur l'iPhone : tout passe par le lien. La photo n'est pas envoyée à ntfy
 * (elle resterait sur un serveur extérieur) : elle est sur la page, servie par ce PC.
 */
export function messageSurveillance(base, n) {
  const racine = String(base).replace(/\/+$/, '');
  const lien = n.decision ? `${racine}/decision?j=${encodeURIComponent(n.decision)}` : null;
  return {
    lien,
    priorite: n.priorite === 'haute' ? 'high' : n.priorite === 'basse' ? 'low' : 'default',
    corps: lien ? `${n.texte}\nPour décider : ${lien}` : n.texte,
  };
}

async function notifierSurveillance(n) {
  const reglage = lireJson(NOTIFICATION);
  if (!adresseNotification(reglage?.ntfy) || !reglage.lien) {
    log('surveillance : pas de notification réglée (veille\\notification.json), le message reste au journal');
    return;
  }
  const { lien, priorite, corps } = messageSurveillance(reglage.lien, n);
  const r = await fetch(reglage.ntfy, {
    method: 'POST',
    headers: { Priority: priorite, Title: 'Jarvis - imprimante', ...(lien ? { Click: lien } : {}), 'content-type': 'text/plain; charset=utf-8' },
    body: corps,
    signal: AbortSignal.timeout(15_000),
  });
  log(`surveillance : notification envoyée (${r.status}, priorité ${priorite}${lien ? ', avec le lien de décision' : ''})`);
}

/** Photo au moment de l'alerte : rangée dans la base des yeux si l'impression y est ouverte, et rendue pour la page. */
async function photoAlerte() {
  try {
    const etat = await etatImprimante();
    const fichier = etat.print_stats?.filename;
    const nom = fichier ? impressionOuverte(fichier) : null;
    return nom ? await prendrePhoto(nom, etat, { alerte: true }) : await photoCamera();
  } catch (e) {
    log(`surveillance : photo de l'alerte ratée (${e.message ?? e})`);
    return null;
  }
}

async function chargerSurveillance() {
  if (!existsSync(PAQUET_SURVEILLANCE)) {
    log(`surveillance qui agit : paquet absent (${PAQUET_SURVEILLANCE}) — la veille reste en lecture seule. Fabrique-le par « npm run build:veille --workspace @jarvis/desktop », puis « veille-impressions.ps1 installer ».`);
    return null;
  }
  try {
    const paquet = await import(pathToFileURL(PAQUET_SURVEILLANCE).href);
    const prise = lireJson(FICHIER_PRISE);
    const avecPrise = prise && typeof prise.adresse === 'string' && prise.adresse;
    const moteur = new paquet.SurveillanceVeille(
      {
        imprimante: paquet.imprimanteAvecEssai(new paquet.ImprimanteVeille(MOONRAKER, '', fetch, 8_000), () => paquet.lireEssai(lireJson(FICHIER_ESSAI), Date.now()), log),
        ...(avecPrise
          ? { prise: new paquet.ShellyPlug(prise.adresse, typeof prise.motDePasse === 'string' ? prise.motDePasse : ''), seuilChauffeWatts: typeof prise.seuilWatts === 'number' ? prise.seuilWatts : null }
          : {}),
        photo: photoAlerte,
        notifier: notifierSurveillance,
        journal: log,
        jeton: () => randomBytes(32).toString('hex'),
        empreinte: (jeton) => createHash('sha256').update(String(jeton)).digest('hex'),
        enregistrerReglage: (r) => ecrireJson(FICHIER_SURVEILLANCE, r),
        enregistrerEtat: (e) => {
          if (e) ecrireJson(FICHIER_ETAT_SURVEILLANCE, e);
          else if (existsSync(FICHIER_ETAT_SURVEILLANCE)) unlinkSync(FICHIER_ETAT_SURVEILLANCE);
        },
        attendre: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        maintenant: () => Date.now(),
      },
      { reglage: lireJson(FICHIER_SURVEILLANCE), etat: lireJson(FICHIER_ETAT_SURVEILLANCE) },
    );
    log(
      moteur.active
        ? `surveillance qui agit : ACTIVÉE (pause sur un problème sûr, annulation après ${moteur.reglageCourant.delaiMin} min sans réponse${avecPrise ? ', prise réglée' : ''}). Pour la couper : page /surveillance.`
        : 'surveillance qui agit : coupée (lecture seule). Pour l’activer : page /surveillance.',
    );
    return moteur;
  } catch (e) {
    log(`surveillance qui agit : paquet illisible (${e.message ?? e}) — la veille reste en lecture seule`);
    return null;
  }
}

// ---------------------------------------------------------------- questionnaire (téléphone)

const DEFAUTS = ['décollement', 'spaghetti', 'couches décalées', 'fils', 'sous-extrusion', 'autre'];

function hoteAccepte(host) {
  const h = String(host ?? '').replace(/:\d+$/, '').toLowerCase();
  return h === '127.0.0.1' || h === 'localhost' || /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(h);
}
const echapper = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nomValide = (nom) => typeof nom === 'string' && /^[A-Za-z0-9._-]+$/.test(nom) && dossiersImpressions().includes(nom);

const CSS = `body{font:16px/1.4 -apple-system,system-ui,sans-serif;margin:0;padding:12px;background:#0d1117;color:#e6edf3}
h1{font-size:20px}h2{font-size:17px;margin-top:24px}a{color:#58a6ff}.carte{background:#161b22;border:1px solid #30363d;border-radius:10px;padding:12px;margin:10px 0}
label{display:block;padding:8px 4px}input[type=text],textarea{width:100%;box-sizing:border-box;font-size:16px;padding:8px;background:#0d1117;color:#e6edf3;border:1px solid #30363d;border-radius:6px}
img{width:100%;border-radius:6px;display:block}.photo{margin:14px 0;padding:8px;border:2px solid #30363d;border-radius:10px}.photo.choisie{border-color:#f85149}
.info{color:#8b949e;font-size:14px}button{font-size:18px;padding:12px 18px;border-radius:8px;border:0;background:#238636;color:#fff;width:100%;margin:18px 0}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid #30363d;padding:4px;text-align:left}`;

const JS = `const f=document.getElementById('f');
function maj(){const def=f.querySelector('input[name=defaut]:checked');const oui=def&&def.value==='oui';document.getElementById('types').style.display=oui?'block':'none';document.getElementById('quand').style.display=oui?'block':'none';
document.querySelectorAll('.photo').forEach(p=>p.classList.toggle('choisie',!!p.querySelector('input:checked')));}
f.addEventListener('change',maj);maj();
f.addEventListener('submit',async e=>{e.preventDefault();const d=new FormData(f);
const corps={reussie:d.get('reussie'),defaut:d.get('defaut'),types:d.getAll('types'),autre:d.get('autre')||'',premiere:d.get('premiere'),tient:d.get('tient'),supports:d.get('supports'),remarque:d.get('remarque')||''};
if(!corps.reussie||!corps.defaut){alert('Réponds aux deux premières questions.');return;}
if(corps.defaut==='oui'&&!corps.types.length){alert('Coche au moins un défaut.');return;}
if(corps.defaut==='oui'&&!corps.premiere){alert('Choisis la première photo où le défaut se voit (ou « sur aucune photo »).');return;}
const r=await fetch(location.pathname,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(corps)});
if(r.ok){location.href=location.pathname+'/resultat';}else{alert('Erreur : '+await r.text());}});`;

function page(titre, corps) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${echapper(titre)}</title><link rel="stylesheet" href="/style.css"></head><body>${corps}</body></html>`;
}

function pageIndex() {
  const lignes = dossiersImpressions()
    .reverse()
    .map((nom) => {
      const imp = lireJson(join(RACINE, nom, 'impression.json'));
      const n = lireLignes(join(RACINE, nom, 'journal.jsonl')).length;
      const repondu = existsSync(join(RACINE, nom, 'reponses.json'));
      const lien = imp.etat === 'finie' ? `<a href="/q/${encodeURIComponent(nom)}">${repondu ? 'Voir / corriger mes réponses' : 'Remplir le questionnaire'}</a>${repondu ? ` · <a href="/q/${encodeURIComponent(nom)}/resultat">résultat</a>` : ''}` : 'en cours';
      return `<div class="carte"><b>${echapper(imp.fichier)}</b><div class="info">${echapper(new Date(imp.debut).toLocaleString('fr-FR'))} · ${n} photos · ${imp.jeu === 'examen' ? 'examen' : 'entraînement'}</div>${lien}</div>`;
    })
    .join('');
  const etatSurveillance = surveillance ? `<div class="carte">Surveillance qui agit : <b>${surveillance.active ? 'activée' : 'coupée'}</b> · <a href="/surveillance">régler</a></div>` : '';
  return page('Impressions observées', `<h1>Impressions observées</h1>${etatSurveillance}${lignes || '<p>Aucune impression pour l’instant.</p>'}`);
}

function pageQuestionnaire(nom) {
  const imp = lireJson(join(RACINE, nom, 'impression.json'));
  const photos = lireLignes(join(RACINE, nom, 'journal.jsonl')).filter((p) => p.photo);
  const rep = lireJson(join(RACINE, nom, 'reponses.json'), {});
  const coche = (cond) => (cond ? ' checked' : '');
  const radios = (champ, valeurs) => valeurs.map(([v, l]) => `<label><input type="radio" name="${champ}" value="${v}"${coche(rep[champ] === v)}> ${l}</label>`).join('');
  const listePhotos = photos
    .map(
      (p) =>
        `<div class="photo"><img loading="lazy" src="/photo/${encodeURIComponent(nom)}/${encodeURIComponent(p.photo)}" alt="photo ${p.n}"><div class="info">Photo ${p.n}${p.derniere ? ' (fin)' : ''} · ${new Date(p.heure).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · ${p.avancementFichier ?? '?'} % · couche ${p.couche ?? '?'}${p.totalCouches ? '/' + p.totalCouches : ''}</div><label><input type="radio" name="premiere" value="${p.n}"${coche(String(rep.premiere) === String(p.n))}> Le défaut se voit pour la première fois ici</label></div>`,
    )
    .join('');
  const corps = `<h1>Ton impression</h1><div class="info">${echapper(imp.fichier)}<br>${echapper(new Date(imp.debut).toLocaleString('fr-FR'))} → ${echapper(imp.fin ? new Date(imp.fin).toLocaleString('fr-FR') : '…')} · fin : ${echapper(imp.etatFinal ?? '?')} · ${photos.length} photos</div>
<form id="f"><div class="carte"><h2>1. L’impression est-elle réussie dans l’ensemble ?</h2>${radios('reussie', [['oui', 'Oui'], ['en-partie', 'En partie'], ['non', 'Non']])}</div>
<div class="carte"><h2>2. Y a-t-il eu un défaut ?</h2>${radios('defaut', [['non', 'Non, aucun'], ['oui', 'Oui']])}
<div id="types">${DEFAUTS.map((d) => `<label><input type="checkbox" name="types" value="${d}"${coche((rep.types ?? []).includes(d))}> ${d}</label>`).join('')}<input type="text" name="autre" placeholder="Si « autre » : lequel ?" value="${echapper(rep.autre ?? '')}"></div></div>
<div class="carte" id="quand"><h2>3. À partir de quand ?</h2><p class="info">Les photos sont dans l’ordre. Choisis la première où le défaut se voit.</p>
<label><input type="radio" name="premiere" value="aucune"${coche(rep.premiere === 'aucune')}> Le défaut ne se voit sur aucune photo</label>${listePhotos}</div>
<div class="carte"><h2>4. La pièce tient-elle ?</h2><p class="info">Solide, elle fait ce qu’on attend d’elle.</p>${radios('tient', [['oui', 'Oui, solide'], ['fragile', 'Elle tient, mais fragile'], ['non', 'Non (cassée, couches qui se séparent…)'], ['pas-essaye', 'Pas encore essayée']])}</div>
${imp.tranche?.supportsGeneres ? `<div class="carte"><h2>5. Les supports</h2><p class="info">Le trancheur en a généré (${imp.tranche.blocsSupports} blocs).</p>${radios('supports', [['bien', 'Retirés sans souci'], ['difficile', 'Difficiles à retirer'], ['abime', 'Ont abîmé la pièce'], ['pas-retire', 'Pas encore retirés']])}</div>` : `<div class="carte info">Supports : ${echapper(decrireSupports(imp.tranche))}.</div>`}
<div class="carte"><h2>Une remarque ? (facultatif)</h2><textarea name="remarque" rows="3">${echapper(rep.remarque ?? '')}</textarea></div>
<button type="submit">Enregistrer</button></form><script src="/app.js"></script>`;
  return page('Questionnaire', corps);
}

/** Étiquettes : seulement à partir des réponses de l'utilisateur. */
function etiqueter(nom, rep) {
  const photos = lireLignes(join(RACINE, nom, 'journal.jsonl')).filter((p) => p.photo);
  const types = rep.types.map((t) => (t === 'autre' && rep.autre ? `autre (${rep.autre})` : t));
  const premiere = rep.defaut === 'oui' && rep.premiere !== 'aucune' ? Number(rep.premiere) : null;
  return photos.map((p) => ({
    n: p.n,
    photo: p.photo,
    etiquette: premiere != null && p.n >= premiere ? `défaut : ${types.join(', ')}` : 'bonne',
    ...(rep.defaut === 'oui' && rep.premiere === 'aucune' ? { remarque: 'défaut signalé, mais visible sur aucune photo' } : {}),
  }));
}

/** Résultats de l'ancien modèle (gemma3:4b), pour les impressions qu'il avait regardées. */
function comparer(nom) {
  const etiquettes = lireJson(join(RACINE, nom, 'etiquettes.json'))?.photos ?? [];
  const journal = new Map(lireLignes(join(RACINE, nom, 'journal.jsonl')).map((p) => [p.n, p]));
  const c = { photos: 0, bonnesReponses: 0, faussesAlertes: 0, defautsManques: 0, incertains: 0, tropSombres: 0, nonAnalysees: 0, details: [] };
  for (const e of etiquettes) {
    const entree = journal.get(e.n);
    const brut = entree?.modele;
    // Verdict relu à chaque comparaison : une règle corrigée vaut aussi pour les photos déjà prises.
    const m = brut?.etat === 'fait' ? { ...brut, verdictLu: verdictPhoto(entree) } : brut;
    const defaut = e.etiquette !== 'bonne';
    let resultat;
    if (!m || m.etat !== 'fait') {
      c.nonAnalysees++;
      resultat = 'non analysée';
    } else if (m.verdictLu === 'image-noire') {
      c.tropSombres++;
      resultat = PHRASE_IMAGE_NOIRE;
    } else if (m.verdictLu === 'incertain') {
      c.incertains++;
      resultat = 'incertain';
    } else if ((m.verdictLu === 'alerte') === defaut) {
      c.bonnesReponses++;
      resultat = 'bonne réponse';
    } else if (m.verdictLu === 'alerte') {
      c.faussesAlertes++;
      resultat = 'fausse alerte';
    } else {
      c.defautsManques++;
      resultat = 'défaut manqué';
    }
    c.photos++;
    c.details.push({ n: e.n, etiquette: e.etiquette, verdictModele: m?.verdictLu ?? null, resultat, reponseModele: m?.reponse ?? null });
  }
  return c;
}

/**
 * Le détecteur face aux réponses de l'utilisateur. Pur : `lectures` = lignes de detecteur.jsonl,
 * `photos` = lignes du journal (les photos du questionnaire), `reponses` = { defaut, premiere }.
 *
 * Chaque lecture est rangée d'après l'heure : « sans problème » jusqu'à la dernière photo où
 * l'utilisateur ne voit pas le défaut, « avec le défaut » à partir de la première photo où il le
 * voit, « entre deux » entre ces deux photos (on ne sait pas : ni fausse alerte, ni défaut raté).
 * Une « alerte tenue » = ALERTES_DE_SUITE lectures de suite en alerte.
 */
export function bilanDetecteur({ lectures, photos, reponses }) {
  const c = {
    lectures: 0,
    noires: 0,
    erreurs: 0,
    sansProbleme: { lectures: 0, faussesAlertes: 0, faussesAlertesFortes: 0 },
    avecDefaut: { lectures: 0, vues: 0, vuesFortes: 0, ratees: 0 },
    entreDeux: { lectures: 0, alertes: 0 },
    alertesTenues: { fausses: 0, surLeDefaut: 0, entreDeux: 0 },
    delaiPremiereAlerteTenueMin: null,
    defautSignale: reponses?.defaut === 'oui',
    defautVisible: false,
    verdict: 'pas de lecture du détecteur',
  };
  const premiere = c.defautSignale && Number.isInteger(reponses.premiere) ? reponses.premiere : null;
  const photoDefaut = premiere == null ? null : (photos ?? []).find((p) => p.n === premiere);
  const tDefaut = photoDefaut ? Date.parse(photoDefaut.heure) : null;
  const avant = premiere == null ? null : (photos ?? []).filter((p) => p.photo && p.n < premiere).pop();
  const tAvant = avant ? Date.parse(avant.heure) : -Infinity;
  c.defautVisible = premiere != null;
  const zone = (l) => {
    if (premiere == null) return 'sans';
    if (tDefaut == null) return 'entre';
    const t = Date.parse(l.heure);
    return t >= tDefaut ? 'avec' : t <= tAvant ? 'sans' : 'entre';
  };
  let suite = 0;
  for (const l of lectures ?? []) {
    if (l.noire) {
      c.noires++;
      continue;
    }
    if (typeof l.score !== 'number') {
      c.erreurs++;
      continue;
    }
    c.lectures++;
    const z = zone(l);
    if (z === 'sans') {
      c.sansProbleme.lectures++;
      if (l.alerte) c.sansProbleme.faussesAlertes++;
      if (l.alerteForte) c.sansProbleme.faussesAlertesFortes++;
    } else if (z === 'avec') {
      c.avecDefaut.lectures++;
      if (l.alerte) c.avecDefaut.vues++;
      else c.avecDefaut.ratees++;
      if (l.alerteForte) c.avecDefaut.vuesFortes++;
    } else {
      c.entreDeux.lectures++;
      if (l.alerte) c.entreDeux.alertes++;
    }
    suite = l.alerte ? suite + 1 : 0;
    if (suite === ALERTES_DE_SUITE) {
      if (z === 'sans') c.alertesTenues.fausses++;
      else if (z === 'avec') {
        c.alertesTenues.surLeDefaut++;
        if (c.delaiPremiereAlerteTenueMin == null) c.delaiPremiereAlerteTenueMin = Math.round((Date.parse(l.heure) - tDefaut) / 60_000);
      } else c.alertesTenues.entreDeux++;
    }
  }
  if (c.lectures) {
    const vu = c.alertesTenues.surLeDefaut + c.alertesTenues.entreDeux > 0;
    if (c.defautVisible) c.verdict = vu ? 'défaut vu' : 'défaut raté';
    else c.verdict = c.alertesTenues.fausses ? 'fausse alerte' : 'pas d’alerte, à raison';
    if (c.defautVisible && c.alertesTenues.fausses) c.verdict += ', avec une fausse alerte avant';
  }
  return c;
}

function comparerDetecteur(nom) {
  const dossier = join(RACINE, nom);
  return bilanDetecteur({ lectures: lireLignes(join(dossier, 'detecteur.jsonl')), photos: lireLignes(join(dossier, 'journal.jsonl')), reponses: lireJson(join(dossier, 'reponses.json'), {}) });
}

/** Ce qui est enregistré dans resultat.json : le détecteur, et l'ancien modèle s'il avait regardé cette impression. */
function resultatImpression(nom) {
  const ancien = comparer(nom);
  return { detecteur: { nom: "détecteur d'Obico (observation seulement)", seuil: SEUIL_ALERTE_DETECTEUR, seuilFort: SEUIL_FORT_DETECTEUR, ...comparerDetecteur(nom) }, ...(ancien.photos > ancien.nonAnalysees ? { ancienModele: { modele: ANCIEN_MODELE, question: ANCIENNE_QUESTION, ...ancien } } : {}) };
}

function carteDetecteur(d) {
  if (!d.lectures && !d.noires && !d.erreurs) return '<div class="carte"><b>Détecteur</b><br>Pas de lecture du détecteur pour cette impression.</div>';
  const delai = d.delaiPremiereAlerteTenueMin == null ? '' : `<br>Première alerte tenue : <b>${d.delaiPremiereAlerteTenueMin} min</b> après la première photo où tu vois le défaut`;
  return `<div class="carte"><b>Détecteur (en observation : il n’a rien fait, il a seulement noté)</b><br>Résultat pour cette impression : <b>${echapper(d.verdict)}</b><br>Lectures : <b>${d.lectures}</b> (une par minute)<br>
Sans problème : <b>${d.sansProbleme.lectures}</b> lectures, dont fausses alertes : <b>${d.sansProbleme.faussesAlertes}</b> (fortes : ${d.sansProbleme.faussesAlertesFortes})<br>
Avec le défaut : <b>${d.avecDefaut.lectures}</b> lectures, défaut vu : <b>${d.avecDefaut.vues}</b>, défaut raté : <b>${d.avecDefaut.ratees}</b><br>
Entre deux photos (on ne sait pas) : ${d.entreDeux.lectures}<br>
Alertes tenues (${ALERTES_DE_SUITE} lectures de suite) : fausses <b>${d.alertesTenues.fausses}</b>, sur le défaut <b>${d.alertesTenues.surLeDefaut}</b>${delai}${d.noires ? `<br>Images noires, pas jugées : ${d.noires}` : ''}${d.erreurs ? `<br>Lectures en erreur : ${d.erreurs}` : ''}</div>`;
}

function pageResultat(nom) {
  const imp = lireJson(join(RACINE, nom, 'impression.json'));
  const c = comparer(nom);
  const ancien = c.photos > c.nonAnalysees;
  const lignes = c.details
    .map((d) => `<tr><td>${d.n}</td><td>${echapper(d.etiquette)}</td><td>${echapper(d.verdictModele ?? '—')}</td><td>${echapper(d.resultat)}</td></tr>`)
    .join('');
  const partieAncienne = ancien
    ? `<h2>Ancien modèle (${ANCIEN_MODELE}, plus utilisé)</h2><div class="carte">Photos étiquetées : <b>${c.photos}</b><br>Bonnes réponses : <b>${c.bonnesReponses}</b><br>Fausses alertes : <b>${c.faussesAlertes}</b><br>Défauts manqués : <b>${c.defautsManques}</b><br>Réponses incertaines : <b>${c.incertains}</b><br>Images noires, pas jugées : <b>${c.tropSombres}</b>${c.nonAnalysees ? `<br>Non analysées : <b>${c.nonAnalysees}</b>` : ''}</div>
<table><tr><th>Photo</th><th>Ton étiquette</th><th>Modèle</th><th>Résultat</th></tr>${lignes}</table>`
    : '';
  const corps = `<h1>Résultat</h1><div class="info">${echapper(imp.fichier)} · ${imp.jeu === 'examen' ? 'examen' : 'entraînement'}</div>
${carteDetecteur(comparerDetecteur(nom))}
<p class="info">Les étiquettes viennent de tes réponses seulement. Le détecteur note un score par photo ; il ne déclenche ni geste ni notification.</p>
${partieAncienne}<p><a href="/q/${encodeURIComponent(nom)}">Corriger mes réponses</a> · <a href="/">Toutes les impressions</a></p>`;
  return page('Résultat', corps);
}

function ecrireBilan() {
  const lignes = ['# Bilan des yeux sur les impressions', '', "Étiquettes : réponses de l'utilisateur seulement.", ''];
  lignes.push("## Détecteur d'Obico (en observation depuis le 3 décembre 2026)", '', `Une lecture par minute. Alerte : score au-dessus de ${SEUIL_ALERTE_DETECTEUR}. Alerte tenue : ${ALERTES_DE_SUITE} lectures de suite. Il ne déclenche rien.`, '');
  for (const jeu of ['examen', 'entrainement']) {
    const tot = { impressions: 0, lectures: 0, sans: 0, fausses: 0, avec: 0, vues: 0, ratees: 0, entre: 0 };
    const verdicts = {};
    for (const nom of dossiersImpressions()) {
      const imp = lireJson(join(RACINE, nom, 'impression.json'));
      if (imp.jeu !== jeu || !existsSync(join(RACINE, nom, 'etiquettes.json')) || !existsSync(join(RACINE, nom, 'detecteur.jsonl'))) continue;
      const d = comparerDetecteur(nom);
      tot.impressions++;
      tot.lectures += d.lectures;
      tot.sans += d.sansProbleme.lectures;
      tot.fausses += d.sansProbleme.faussesAlertes;
      tot.avec += d.avecDefaut.lectures;
      tot.vues += d.avecDefaut.vues;
      tot.ratees += d.avecDefaut.ratees;
      tot.entre += d.entreDeux.lectures;
      verdicts[d.verdict] = (verdicts[d.verdict] ?? 0) + 1;
    }
    lignes.push(`### ${jeu === 'examen' ? 'Examen (jamais pour l’entraînement)' : 'Entraînement'}`, '', '| Impressions | Lectures | Sans problème | Fausses alertes | Avec le défaut | Défaut vu | Défaut raté | Entre deux |', '| --- | --- | --- | --- | --- | --- | --- | --- |', `| ${tot.impressions} | ${tot.lectures} | ${tot.sans} | ${tot.fausses} | ${tot.avec} | ${tot.vues} | ${tot.ratees} | ${tot.entre} |`, '', `Par impression : ${Object.entries(verdicts).map(([v, n]) => `${v} : ${n}`).join(' ; ') || 'aucune pour l’instant'}.`, '');
  }
  lignes.push(`## Ancien modèle (${ANCIEN_MODELE}, plus utilisé par la veille)`, '', `Question : « ${ANCIENNE_QUESTION} ». Une image noire (points les plus clairs sous ${SEUIL_IMAGE_NOIRE}/255) n'est pas jugée.`, '');
  for (const jeu of ['examen', 'entrainement']) {
    const tot = { impressions: 0, photos: 0, bonnesReponses: 0, faussesAlertes: 0, defautsManques: 0, incertains: 0, tropSombres: 0, nonAnalysees: 0 };
    for (const nom of dossiersImpressions()) {
      const imp = lireJson(join(RACINE, nom, 'impression.json'));
      if (imp.jeu !== jeu || !existsSync(join(RACINE, nom, 'etiquettes.json'))) continue;
      const c = comparer(nom);
      if (c.photos <= c.nonAnalysees) continue;
      tot.impressions++;
      for (const k of Object.keys(tot)) if (k !== 'impressions') tot[k] += c[k];
    }
    lignes.push(`### ${jeu === 'examen' ? 'Examen (jamais pour l’entraînement)' : 'Entraînement'}`, '', `| Impressions | Photos | Bonnes réponses | Fausses alertes | Défauts manqués | Incertains | Images noires | Non analysées |`, '| --- | --- | --- | --- | --- | --- | --- | --- |', `| ${tot.impressions} | ${tot.photos} | ${tot.bonnesReponses} | ${tot.faussesAlertes} | ${tot.defautsManques} | ${tot.incertains} | ${tot.tropSombres} | ${tot.nonAnalysees} |`, '');
  }
  writeFileSync(join(RACINE, 'bilan.md'), lignes.join('\n'));
}

function lireCorps(req, max = 16_000) {
  return new Promise((ok, ko) => {
    let t = '';
    req.on('data', (c) => {
      t += c;
      if (t.length > max) {
        ko(new Error('trop long'));
        req.destroy();
      }
    });
    req.on('end', () => ok(t));
    req.on('error', ko);
  });
}

function validerReponses(r) {
  if (!r || typeof r !== 'object') throw new Error('réponse illisible');
  if (!['oui', 'en-partie', 'non'].includes(r.reussie)) throw new Error('question 1 sans réponse');
  if (!['oui', 'non'].includes(r.defaut)) throw new Error('question 2 sans réponse');
  const types = Array.isArray(r.types) ? r.types.filter((t) => DEFAUTS.includes(t)) : [];
  if (r.defaut === 'oui' && !types.length) throw new Error('aucun défaut coché');
  const premiere = r.defaut === 'oui' ? (r.premiere === 'aucune' ? 'aucune' : Number(r.premiere)) : null;
  if (r.defaut === 'oui' && premiere !== 'aucune' && !(Number.isInteger(premiere) && premiere > 0)) throw new Error('première photo manquante');
  const tient = ['oui', 'fragile', 'non', 'pas-essaye'].includes(r.tient) ? r.tient : null;
  const supports = ['bien', 'difficile', 'abime', 'pas-retire'].includes(r.supports) ? r.supports : null;
  return { reussie: r.reussie, defaut: r.defaut, types: r.defaut === 'oui' ? types : [], autre: String(r.autre ?? '').slice(0, 200), premiere, tient, supports, remarque: String(r.remarque ?? '').slice(0, 1000), a: new Date().toISOString() };
}

const serveur = createServer(async (req, res) => {
  const envoyer = (code, type, corps) => {
    res.writeHead(code, {
      'content-type': type,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'",
    });
    res.end(corps);
  };
  try {
    if (!hoteAccepte(req.headers.host)) return envoyer(403, 'text/plain; charset=utf-8', 'hôte refusé');
    const url = new URL(req.url, 'http://x');
    if (/^\/(decision|surveillance)(\/|$)/.test(url.pathname)) {
      if (!surveillance) return envoyer(503, 'text/plain; charset=utf-8', 'La surveillance qui agit n’est pas installée sur ce PC (paquet absent).');
      const r = await surveillance.repondreRequete({
        methode: req.method ?? 'GET',
        hote: req.headers.host,
        origine: req.headers.origin,
        chemin: url.pathname,
        recherche: url.searchParams,
        typeContenu: req.headers['content-type'],
        corps: () => lireCorps(req),
      });
      if (r) return envoyer(r.code, r.type, r.corps);
    }
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (req.method === 'GET' && url.pathname === '/') return envoyer(200, 'text/html; charset=utf-8', pageIndex());
    if (req.method === 'GET' && url.pathname === '/questionnaire') {
      // Le dernier questionnaire pas encore rempli, sinon la liste.
      const aRemplir = dossiersImpressions()
        .reverse()
        .find((nom) => lireJson(join(RACINE, nom, 'impression.json'))?.etat === 'finie' && !existsSync(join(RACINE, nom, 'reponses.json')));
      res.writeHead(302, { location: aRemplir ? `/q/${encodeURIComponent(aRemplir)}` : '/', 'cache-control': 'no-store' });
      return res.end();
    }
    if (req.method === 'GET' && url.pathname === '/style.css') return envoyer(200, 'text/css; charset=utf-8', CSS);
    if (req.method === 'GET' && url.pathname === '/app.js') return envoyer(200, 'text/javascript; charset=utf-8', JS);
    if (req.method === 'GET' && parts[0] === 'photo' && parts.length === 3 && nomValide(parts[1]) && /^photo-\d{3}_[\d-]+(_fin)?\.jpg$/.test(parts[2])) {
      const chemin = join(RACINE, parts[1], 'photos', parts[2]);
      if (!existsSync(chemin)) return envoyer(404, 'text/plain', 'absente');
      return envoyer(200, 'image/jpeg', readFileSync(chemin));
    }
    if (parts[0] === 'q' && nomValide(parts[1])) {
      const nom = parts[1];
      const imp = lireJson(join(RACINE, nom, 'impression.json'));
      if (imp.etat !== 'finie') return envoyer(409, 'text/plain; charset=utf-8', 'impression pas encore finie');
      if (req.method === 'GET' && parts.length === 2) return envoyer(200, 'text/html; charset=utf-8', pageQuestionnaire(nom));
      if (req.method === 'GET' && parts.length === 3 && parts[2] === 'resultat') return envoyer(200, 'text/html; charset=utf-8', pageResultat(nom));
      if (req.method === 'POST' && parts.length === 2) {
        if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return envoyer(415, 'text/plain', 'JSON seulement');
        const rep = validerReponses(JSON.parse(await lireCorps(req)));
        ecrireJson(join(RACINE, nom, 'reponses.json'), rep);
        ecrireJson(join(RACINE, nom, 'etiquettes.json'), { source: "réponses de l'utilisateur au questionnaire", a: rep.a, jeu: imp.jeu, piece: { tient: rep.tient, supports: rep.supports }, photos: etiqueter(nom, rep) });
        const r = resultatImpression(nom);
        ecrireJson(join(RACINE, nom, 'resultat.json'), r);
        ecrireBilan();
        const d = r.detecteur;
        log(`${nom} : questionnaire rempli — détecteur : ${d.verdict} (${d.lectures} lectures, ${d.sansProbleme.faussesAlertes} fausses alertes, ${d.avecDefaut.vues} lectures où le défaut est vu, ${d.avecDefaut.ratees} où il est raté)`);
        return envoyer(200, 'application/json', '{"ok":true}');
      }
    }
    envoyer(404, 'text/plain; charset=utf-8', 'introuvable');
  } catch (e) {
    envoyer(400, 'text/plain; charset=utf-8', String(e.message ?? e));
  }
});

// ---------------------------------------------------------------- démarrage

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(join(RACINE, 'LISEZMOI.txt'))) {
    writeFileSync(
      join(RACINE, 'LISEZMOI.txt'),
      [
        'Impressions observées par les yeux de Jarvis (observation seulement, rien n’est envoyé à l’imprimante).',
        'Un dossier par impression : impression.json, photos/, journal.jsonl (une ligne par photo : heure, avancement, couche, températures, état de Klipper), detecteur.jsonl et minutes/ (une photo par minute, le score du détecteur d’Obico : noté seulement, il ne déclenche rien).',
        'etiquettes.json : écrit seulement à partir des réponses de l’utilisateur au questionnaire (reponses.json). Jamais par le modèle ni par un agent.',
        'jeu = "examen" : ces photos servent seulement à mesurer, jamais à entraîner.',
        'Rien de ce dossier ne va dans le dépôt.',
      ].join('\r\n'),
    );
  }
  serveur.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      log(`une veille tourne déjà (port ${PORT} pris) : celle-ci s'arrête`);
      process.exit(0);
    }
    log(`serveur du questionnaire en erreur : ${e.message}`);
  });
  serveur.listen(PORT, '127.0.0.1', () => {
    writeFileSync(FICHIER_PID, JSON.stringify({ pid: process.pid, depuis: new Date().toISOString(), port: PORT, script: fileURLToPath(import.meta.url) }, null, 2));
    log(`questionnaire servi sur http://127.0.0.1:${PORT}/ (téléphone : tailscale serve)`);
    log(`veille lancée (pid ${process.pid}, imprimante ${MOONRAKER}, relevé toutes les ${TICK_MS / 1000} s, une photo de la base toutes les ${INTERVALLE_PHOTO_MS / 60_000} min)`);
    log(
      commandeDetecteur()
        ? `détecteur d'Obico : présent (${OBICO}), une photo par minute pendant une impression, sur le processeur. OBSERVATION SEULEMENT : il note, il ne déclenche ni geste ni notification.`
        : `détecteur d'Obico : absent (${OBICO}). Rien n'est noté ; la veille marche sans lui.`,
    );
    void (async () => {
      surveillance = await chargerSurveillance();
      void boucle();
      void boucleSurveillance();
    })();
  });
  const fermer = () => process.exit(0);
  process.on('SIGINT', fermer);
  process.on('SIGTERM', fermer);
  // La surveillance qui agit a sa propre boucle : toutes les 10 s pendant une impression, 30 s sinon.
  // Coupée (ou veille en pause), elle ne lit rien et n'envoie rien.
  const boucleSurveillance = async () => {
    let attente = TICK_MS;
    try {
      if (surveillance && !existsSync(FICHIER_PAUSE)) {
        await surveillance.tic();
        attente = surveillance.rythmeMs;
      }
    } catch (e) {
      log(`surveillance : erreur (${e.stack ?? e})`);
    }
    if (ARGS.includes('--une-fois')) return;
    setTimeout(boucleSurveillance, attente);
  };
  let enPause = false;
  const boucle = async () => {
    try {
      if (existsSync(FICHIER_PAUSE)) {
        if (!enPause) log(`veille en pause (fichier ${FICHIER_PAUSE})`);
        enPause = true;
      } else {
        if (enPause) log('veille reprise');
        enPause = false;
        await tick();
      }
    } catch (e) {
      log(`erreur : ${e.stack ?? e}`);
    }
    if (ARGS.includes('--une-fois')) {
      serveur.close();
      return;
    }
    setTimeout(boucle, TICK_MS);
  };
}
