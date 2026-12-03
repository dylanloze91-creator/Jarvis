/**
 * Banc de vision sur les photos d'impression étiquetées par l'utilisateur (3 décembre 2026).
 *
 * Lit les dossiers de la veille des impressions (`C:\dev\jarvis-data\yeux\impressions`), ne garde
 * que ceux du jeu demandé (par défaut « examen » : ces photos servent seulement à mesurer, jamais à
 * entraîner) qui ont un `etiquettes.json` (réponses de l'utilisateur au questionnaire).
 *
 * Deux modes :
 *   --mode decrire : contrôle de la chaîne. Pour quelques photos, dit ce qui part au modèle (taille
 *     du fichier, largeur × hauteur, format, médiane du gris) et demande au modèle de DÉCRIRE la
 *     photo. Avec --eclaircir, la même photo éclaircie (ffmpeg, en mémoire) est décrite aussi.
 *   --mode banc (défaut) : deux questions par photo, les mêmes pour tous les modèles :
 *     - « veille » : la question de la veille, mot pour mot, lue par sa règle (`verdictModele`) ;
 *     - « un-mot » : la question fermée du banc du 24 novembre (`yeux-banc.mjs`), mot pour mot,
 *       lue par la même règle qu'alors (OK ou PROBLEME en premier ; rien = illisible).
 *
 * Même appel que la veille (`/api/chat`, température 0, `num_ctx` 4096, 400 jetons au plus), sauf
 * que le modèle reste chargé pendant le banc. Les modèles déjà chargés sont déchargés avant, le
 * modèle du banc après. Rien n'est téléchargé, rien n'est envoyé hors du PC, rien à l'imprimante.
 * La carte graphique doit être réservée avant (table de coordination et `gpu.json`).
 *
 * Sortie : réponses brutes dans `<out>/<date>-impressions-<modèle>.json` (sur le PC, jamais dans le
 * dépôt), reprise possible (--resume), et les chiffres seuls à l'écran.
 *
 *   node apps/desktop/scripts/yeux-banc-impressions.mjs --models gemma3:4b,qwen3-vl:4b
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Chargés au lancement seulement (règles de la veille : lumière de la photo, lecture du verdict) :
// un essai automatique peut ainsi importer les fonctions pures de ce fichier sans charger la veille.
let lumierePhoto;
// L'ancienne règle « trop sombre » de la veille (médiane du gris sous 40), retirée de la veille le
// 3 décembre 2026. Gardée ici seulement pour mesurer ce qu'elle écartait.
const tropSombre = (lumiere) => lumiere != null && lumiere.mediane < 40;
let verdictModele;

const args = process.argv.slice(2);
const opt = (nom, defaut) => {
  const i = args.indexOf(`--${nom}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : defaut;
};
const RACINE = opt('dir', 'C:/dev/jarvis-data/yeux/impressions');
const SORTIE = opt('out', 'C:/dev/jarvis-data/yeux/banc');
const JEU = opt('jeu', 'examen');
const MODE = opt('mode', 'banc');
const MODELES = opt('models', 'gemma3:4b,qwen3-vl:4b').split(',').map((m) => m.trim()).filter(Boolean);
const LIMITE = Number(opt('limit', '0'));
const ETIQUETTE = opt('label', new Date().toISOString().slice(0, 10));
const OLLAMA = opt('ollama', 'http://127.0.0.1:11434');
const ECLAIRCIR = args.includes('--eclaircir');
const REPRISE = args.includes('--resume');

export const QUESTION_VEILLE = "L'impression se passe-t-elle bien ?";
/** Question fermée du banc du 24 novembre (`packages/core/scripts/yeux-banc.mjs`), mot pour mot. */
export const QUESTION_UN_MOT =
  "Voici une photo de la caméra d'une imprimante 3D. L'impression se passe-t-elle bien ? " +
  'Réponds d’abord par un seul mot, OK ou PROBLEME, puis une phrase courte qui dit ce que tu vois.';
export const QUESTION_DECRIRE = 'Décris précisément ce que tu vois sur cette photo, en quelques phrases.';

/** Lecture de la réponse à la question fermée : « ok », « alerte », ou `null` (illisible). */
export function lireUnMot(texte) {
  const t = (texte ?? '').toUpperCase().normalize('NFD').replace(/\p{M}/gu, '');
  const ok = t.search(/\bOK\b/);
  const pb = t.search(/\bPROBLEMES?\b/);
  if (ok < 0 && pb < 0) return null;
  if (ok < 0) return 'alerte';
  if (pb < 0) return 'ok';
  return ok < pb ? 'ok' : 'alerte';
}

/**
 * Range un verdict face à l'étiquette de l'utilisateur.
 * `verdict` : « ok », « alerte », « incertain » ou `null` (illisible).
 */
export function classer(etiquette, verdict) {
  const bonne = etiquette === 'bonne';
  if (verdict === null || verdict === undefined) return 'illisible';
  if (verdict === 'incertain') return 'incertain';
  if (bonne) return verdict === 'ok' ? 'bonne-reponse' : 'fausse-alerte';
  return verdict === 'alerte' ? 'bonne-reponse' : 'probleme-rate';
}

export function compter(lignes, cle) {
  const c = { photos: 0, bonnes: 0, faussesAlertes: 0, problemesRates: 0, incertains: 0, illisibles: 0, sansProbleme: 0, avecProbleme: 0, bonnesSansProbleme: 0, bonnesAvecProbleme: 0 };
  for (const l of lignes) {
    const r = l[cle];
    if (!r) continue;
    c.photos++;
    const bonne = l.etiquette === 'bonne';
    if (bonne) c.sansProbleme++;
    else c.avecProbleme++;
    if (r.rang === 'bonne-reponse') {
      c.bonnes++;
      if (bonne) c.bonnesSansProbleme++;
      else c.bonnesAvecProbleme++;
    } else if (r.rang === 'fausse-alerte') c.faussesAlertes++;
    else if (r.rang === 'probleme-rate') c.problemesRates++;
    else if (r.rang === 'incertain') c.incertains++;
    else c.illisibles++;
  }
  return c;
}

function photosEtiquetees() {
  const out = [];
  for (const nom of readdirSync(RACINE).sort()) {
    const dossier = join(RACINE, nom);
    if (!existsSync(join(dossier, 'impression.json')) || !existsSync(join(dossier, 'etiquettes.json'))) continue;
    const imp = JSON.parse(readFileSync(join(dossier, 'impression.json'), 'utf8'));
    if (JEU !== 'tous' && imp.jeu !== JEU) continue;
    const etiq = JSON.parse(readFileSync(join(dossier, 'etiquettes.json'), 'utf8'));
    for (const p of etiq.photos) {
      const chemin = join(dossier, 'photos', p.photo);
      if (existsSync(chemin)) out.push({ impression: nom, n: p.n, photo: p.photo, etiquette: p.etiquette, chemin });
    }
  }
  return out;
}

function formatPhoto(chemin) {
  try {
    const s = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,pix_fmt', '-of', 'csv=p=0', chemin], { encoding: 'utf8', windowsHide: true }).trim();
    const [codec, largeur, hauteur, pixels] = s.split(',');
    return { codec, largeur: Number(largeur), hauteur: Number(hauteur), pixels };
  } catch {
    return null;
  }
}

/** La photo éclaircie (gamma 2,2), en JPEG, en mémoire. */
function eclaircir(chemin) {
  return execFileSync('ffmpeg', ['-v', 'error', '-i', chemin, '-vf', 'eq=gamma=2.2', '-q:v', '3', '-f', 'mjpeg', '-'], { maxBuffer: 1 << 24, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
}

async function demander(modele, question, jpeg, jetons = 400) {
  const debut = Date.now();
  const r = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: modele,
      stream: false,
      think: false,
      keep_alive: '10m',
      messages: [{ role: 'user', content: question, images: [Buffer.from(jpeg).toString('base64')] }],
      options: { temperature: 0, num_ctx: 4096, num_predict: jetons },
    }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!r.ok) throw new Error(`Ollama HTTP ${r.status} : ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return {
    reponse: (j.message?.content ?? '').trim(),
    dureeS: Math.round((Date.now() - debut) / 100) / 10,
    chargementS: j.load_duration ? Math.round(j.load_duration / 1e8) / 10 : 0,
    jetonsImage: j.prompt_eval_count ?? null,
  };
}

async function decharger(modele) {
  await fetch(`${OLLAMA}/api/generate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: modele, keep_alive: 0 }) }).catch(() => {});
}

async function charges() {
  const j = await (await fetch(`${OLLAMA}/api/ps`)).json();
  return j.models ?? [];
}

function memoireCarteMo() {
  try {
    return Number(execFileSync('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/)[0]);
  } catch {
    return null;
  }
}

const mediane = (xs) => {
  const t = [...xs].sort((a, b) => a - b);
  return t.length ? t[Math.floor((t.length - 1) / 2)] : null;
};

async function modeDecrire(photos) {
  // Dix photos réparties sur l'examen (toujours les mêmes : rang régulier).
  const n = LIMITE || 10;
  const choisies = Array.from({ length: Math.min(n, photos.length) }, (_, i) => photos[Math.floor((i * (photos.length - 1)) / Math.max(1, n - 1))]);
  const sortie = { mode: 'decrire', question: QUESTION_DECRIRE, photos: [] };
  for (const p of choisies) {
    const brut = readFileSync(p.chemin);
    sortie.photos.push({ ...p, chemin: undefined, octets: brut.length, format: formatPhoto(p.chemin), lumiere: lumierePhoto(p.chemin), descriptions: {} });
  }
  for (const modele of MODELES) {
    for (const m of await charges()) await decharger(m.name);
    for (let i = 0; i < choisies.length; i++) {
      const p = choisies[i];
      const brut = readFileSync(p.chemin);
      const d = { telle: await demander(modele, QUESTION_DECRIRE, brut, 250) };
      if (ECLAIRCIR) d.eclaircie = await demander(modele, QUESTION_DECRIRE, eclaircir(p.chemin), 250);
      sortie.photos[i].descriptions[modele] = d;
      console.log(`\n[${modele}] ${p.impression.slice(0, 16)} photo ${p.n} (${p.etiquette}) — ${sortie.photos[i].octets} octets, ${sortie.photos[i].format?.largeur}×${sortie.photos[i].format?.hauteur} ${sortie.photos[i].format?.codec}, médiane ${sortie.photos[i].lumiere?.mediane}, ${d.telle.jetonsImage} jetons en entrée, ${d.telle.dureeS} s`);
      console.log(`  telle quelle : ${d.telle.reponse.replace(/\s+/g, ' ')}`);
      if (d.eclaircie) console.log(`  éclaircie    : ${d.eclaircie.reponse.replace(/\s+/g, ' ')}`);
    }
    await decharger(modele);
  }
  mkdirSync(SORTIE, { recursive: true });
  writeFileSync(join(SORTIE, `${ETIQUETTE}-chaine-decrire.json`), JSON.stringify(sortie, null, 2));
}

async function modeBanc(photos) {
  mkdirSync(SORTIE, { recursive: true });
  for (const modele of MODELES) {
    const fichier = join(SORTIE, `${ETIQUETTE}-impressions-${JEU}-${modele.replace(/[^a-z0-9.]+/gi, '-')}.json`);
    const etat = REPRISE && existsSync(fichier) ? JSON.parse(readFileSync(fichier, 'utf8')) : { modele, jeu: JEU, questions: { veille: QUESTION_VEILLE, unMot: QUESTION_UN_MOT }, lignes: [], memoire: {} };
    for (const m of await charges()) await decharger(m.name);
    await new Promise((r) => setTimeout(r, 3000));
    const avant = memoireCarteMo();
    let pic = 0;
    for (const p of photos) {
      if (etat.lignes.some((l) => l.impression === p.impression && l.n === p.n && l.veille && l.unMot)) continue;
      const brut = readFileSync(p.chemin);
      const ligne = { impression: p.impression, n: p.n, etiquette: p.etiquette, lumiere: lumierePhoto(p.chemin) };
      for (const [cle, question, lire] of [
        ['veille', QUESTION_VEILLE, (texte) => verdictModele(texte)],
        ['unMot', QUESTION_UN_MOT, lireUnMot],
      ]) {
        try {
          const r = await demander(modele, question, brut);
          const verdict = lire(r.reponse);
          ligne[cle] = { ...r, verdict, rang: classer(p.etiquette, verdict) };
        } catch (e) {
          ligne[cle] = { erreur: String(e.message ?? e), verdict: null, rang: 'illisible' };
        }
      }
      pic = Math.max(pic, memoireCarteMo() ?? 0);
      etat.lignes.push(ligne);
      const ps = (await charges()).find((m) => m.name === modele);
      etat.memoire = { carteAvantMo: avant, cartePicMo: pic, modeleSurCarteMo: ps ? Math.round(ps.size_vram / 1048576) : etat.memoire.modeleSurCarteMo, modeleTotalMo: ps ? Math.round(ps.size / 1048576) : etat.memoire.modeleTotalMo };
      writeFileSync(fichier, JSON.stringify(etat, null, 2));
      process.stdout.write(`\r[${modele}] ${etat.lignes.length}/${photos.length}`);
    }
    await decharger(modele);
    console.log(`\n\n== ${modele} (${JEU}, ${etat.lignes.length} photos) ==`);
    for (const [cle, nom] of [
      ['veille', 'question de la veille'],
      ['unMot', 'question en un mot'],
    ]) {
      const c = compter(etat.lignes, cle);
      const durees = etat.lignes.map((l) => l[cle]?.dureeS).filter((d) => typeof d === 'number');
      console.log(
        `${nom} : ${c.bonnes}/${c.photos} bonnes (${c.bonnesSansProbleme}/${c.sansProbleme} sans problème, ${c.bonnesAvecProbleme}/${c.avecProbleme} avec problème), ${c.faussesAlertes} fausses alertes, ${c.problemesRates} problèmes ratés, ${c.incertains} incertains, ${c.illisibles} illisibles ; ${mediane(durees)} s par photo (médiane), ${Math.max(...durees)} s au pire`,
      );
      const claires = etat.lignes.filter((l) => !tropSombre(l.lumiere));
      const cc = compter(claires, cle);
      console.log(`  avec l'ancienne règle « trop sombre » : ${etat.lignes.length - claires.length} photos écartées, ${cc.bonnes}/${cc.photos} bonnes, ${cc.faussesAlertes} fausses alertes, ${cc.problemesRates} problèmes ratés, ${cc.incertains} incertains, ${cc.illisibles} illisibles`);
    }
    console.log(`mémoire de la carte : ${etat.memoire.modeleSurCarteMo} Mo pour le modèle (sur ${etat.memoire.modeleTotalMo} Mo), ${etat.memoire.cartePicMo} Mo utilisés au plus (${avant} Mo avant le banc)`);
  }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('yeux-banc-impressions.mjs')) {
  ({ lumierePhoto, verdictModele } = await import('./observer-impressions.mjs'));
  let photos = photosEtiquetees();
  if (MODE !== 'decrire' && LIMITE) photos = photos.slice(0, LIMITE);
  console.log(`${photos.length} photos étiquetées (jeu : ${JEU}), ${photos.filter((p) => p.etiquette === 'bonne').length} sans problème`);
  if (MODE === 'decrire') await modeDecrire(photos);
  else await modeBanc(photos);
}
