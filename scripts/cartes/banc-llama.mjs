#!/usr/bin/env node
/**
 * Banc des deux cartes graphiques avec `llama-server` (llama.cpp), 7 décembre 2026.
 *
 * Mesure seulement : rien de Jarvis n'est lu ni changé. Le serveur n'écoute que sur 127.0.0.1.
 * llama.cpp et le modèle sont hors du dépôt (par défaut `F:\IA\`).
 *
 *   node scripts/cartes/banc-llama.mjs --reglages reglages.json --sortie resultats.jsonl
 *
 * `reglages.json` : une liste de { nom, args: [...], contexte, longs: [nombre de jetons, ...] }.
 * Pour chaque réglage : lancement du serveur (temps de chargement), mémoire de chaque carte et
 * mémoire vive, vitesse d'écriture d'une réponse (jetons par seconde), temps de lecture d'un long
 * texte (jetons par seconde et secondes), puis arrêt du serveur.
 *
 * Options : --exe, --modele (premier morceau du GGUF), --port, --texte (fichiers du long texte,
 * séparés par des virgules ; par défaut l'historique du dépôt), --seulement nom1,nom2,
 * --charge-seule (ne mesure que le chargement et la mémoire).
 */
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const racine = resolve(ici, '..', '..');

function option(nom, defaut) {
  const i = process.argv.indexOf(`--${nom}`);
  if (i < 0) return defaut;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}

const EXE = option('exe', 'F:\\IA\\llama.cpp\\llama-server.exe');
const MODELE = option('modele', 'F:\\IA\\modeles\\Qwen4-35B-A3B-GGUF\\Qwen4-35B-A3B-Q4_K_M-00001-of-00003.gguf');
const PORT = Number(option('port', 8090));
const SORTIE = option('sortie', '');
const SEULEMENT = String(option('seulement', '') || '').split(',').filter(Boolean);
const CHARGE_SEULE = option('charge-seule', false) === true;
const JOURNAUX = option('journaux', '');
const BASE = `http://127.0.0.1:${PORT}`;

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Mémoire utilisée de chaque carte (Mo), dans l'ordre de nvidia-smi : 0 = RTX 3080, 1 = RTX 2060. */
function cartes() {
  const out = execFileSync('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 10_000 });
  return out.trim().split(/\r?\n/).map((x) => Number(x.trim()) || 0);
}

/** Mémoire vive : celle du serveur (Mo) et celle qui reste libre dans Windows (Mo). */
function memoireVive(pid) {
  const script = `$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue; $os = Get-CimInstance Win32_OperatingSystem; "$([math]::Round($p.WorkingSet64/1MB)) $([math]::Round($p.PrivateMemorySize64/1MB)) $([math]::Round($os.FreePhysicalMemory/1KB))"`;
  try {
    const [travail, prive, libre] = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8', timeout: 20_000 }).trim().split(/\s+/).map(Number);
    return { travailMo: travail, priveMo: prive, libreMo: libre };
  } catch {
    return { travailMo: null, priveMo: null, libreMo: null };
  }
}

function texteLong() {
  const choisis = String(option('texte', '') || '').split(',').filter(Boolean);
  const fichiers = choisis.length ? choisis : readdirSync(join(racine, 'docs', 'historique')).filter((f) => f.endsWith('.md')).sort().map((f) => join(racine, 'docs', 'historique', f));
  return fichiers.map((f) => readFileSync(f, 'utf8')).join('\n\n');
}

async function json(chemin, corps, delaiMs = 30 * 60_000) {
  const res = await fetch(`${BASE}${chemin}`, {
    method: corps ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json' },
    body: corps ? JSON.stringify(corps) : undefined,
    signal: AbortSignal.timeout(delaiMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${chemin} : ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/** Un texte d'environ `jetons` jetons, coupé d'après le découpage du modèle lui-même. */
async function couper(texte, jetons) {
  let morceau = texte.slice(0, jetons * 6);
  for (let i = 0; i < 6; i++) {
    const { tokens } = await json('/tokenize', { content: morceau });
    if (tokens.length <= jetons) return { texte: morceau, jetons: tokens.length };
    morceau = morceau.slice(0, Math.floor((morceau.length * jetons) / tokens.length) - 200);
  }
  throw new Error('découpage du long texte impossible');
}

async function demander(messages, maxTokens) {
  const debut = Date.now();
  let plus = [0, 0];
  const veille = setInterval(() => {
    try {
      const c = cartes();
      plus = plus.map((v, i) => Math.max(v, c[i] ?? 0));
    } catch {
      /* relevé suivant */
    }
  }, 2000);
  try {
    const r = await json('/v1/chat/completions', { messages, max_tokens: maxTokens, temperature: 0, stream: false, cache_prompt: false });
    const t = r.timings ?? {};
    return {
      secondes: (Date.now() - debut) / 1000,
      jetonsLus: t.prompt_n ?? r.usage?.prompt_tokens ?? null,
      lectureJetonsParS: t.prompt_per_second ?? null,
      lectureS: t.prompt_ms != null ? t.prompt_ms / 1000 : null,
      jetonsEcrits: t.predicted_n ?? r.usage?.completion_tokens ?? null,
      ecritureJetonsParS: t.predicted_per_second ?? null,
      cartesMaxMo: plus,
      debutReponse: String(r.choices?.[0]?.message?.content ?? '').replace(/\s+/g, ' ').slice(0, 160),
    };
  } finally {
    clearInterval(veille);
  }
}

async function unReglage(reglage, long) {
  const args = ['-m', MODELE, '--host', '127.0.0.1', '--port', String(PORT), '-np', '1', '--no-mmproj', '--no-webui', '--reasoning', 'off', '-c', String(reglage.contexte), ...reglage.args];
  const avant = cartes();
  const ligne = { nom: reglage.nom, contexte: reglage.contexte, args: reglage.args.join(' '), cartesAvantMo: avant, quand: new Date().toISOString() };
  const debut = Date.now();
  const serveur = spawn(EXE, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let journal = '';
  serveur.stdout.on('data', (d) => (journal += d));
  serveur.stderr.on('data', (d) => (journal += d));
  let fini = null;
  serveur.on('exit', (code) => (fini = code));
  try {
    for (;;) {
      if (fini !== null) throw new Error(`le serveur s'est arrêté (code ${fini}) : ${journal.split(/\r?\n/).filter((l) => /error|failed|unable|out of memory|alloc/i.test(l)).slice(-4).join(' | ') || journal.slice(-400)}`);
      if (Date.now() - debut > 20 * 60_000) throw new Error('chargement de plus de 20 minutes');
      const pret = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok).catch(() => false);
      if (pret) break;
      await attendre(500);
    }
    ligne.chargementS = (Date.now() - debut) / 1000;
    await attendre(1500);
    ligne.cartesChargeMo = cartes();
    ligne.memoireCharge = memoireVive(serveur.pid);
    if (!CHARGE_SEULE) {
      const question = [{ role: 'user', content: 'Explique en détail, en français, comment fonctionne un alternateur de voiture et comment vérifier qu’il charge bien la batterie.' }];
      await demander(question, 48); // mise en route, non comptée
      ligne.court = await demander(question, 300);
      ligne.longs = [];
      for (const jetons of reglage.longs ?? []) {
        const coupe = await couper(long, jetons);
        const mesure = await demander([{ role: 'user', content: `${coupe.texte}\n\n---\nRésume ce texte en cinq points courts, en français.` }], 200);
        ligne.longs.push({ demande: jetons, ...mesure });
      }
      ligne.cartesFinMo = cartes();
      ligne.memoireFin = memoireVive(serveur.pid);
    }
  } catch (erreur) {
    ligne.erreur = erreur instanceof Error ? erreur.message : String(erreur);
  } finally {
    ligne.reparti = journal.split(/\r?\n/).filter((l) => /offloaded|model buffer size|load_tensors:\s+(CUDA|CPU)|moe|context size|KV buffer|n_ctx_slot|fit/i.test(l)).slice(0, 40);
    if (JOURNAUX) writeFileSync(join(JOURNAUX, `${reglage.nom}.log`), journal, 'utf8');
    if (fini === null) {
      serveur.kill();
      for (let i = 0; i < 40 && fini === null; i++) await attendre(250);
      if (fini === null) try { execFileSync('taskkill', ['/PID', String(serveur.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* déjà arrêté */ }
    }
    // La carte doit être rendue avant le réglage suivant.
    for (let i = 0; i < 20; i++) {
      const c = cartes();
      if (c.every((v, k) => v <= (avant[k] ?? 0) + 300)) break;
      await attendre(500);
    }
  }
  return ligne;
}

const reglages = JSON.parse(readFileSync(String(option('reglages', join(ici, 'reglages.json'))), 'utf8')).filter((r) => !SEULEMENT.length || SEULEMENT.includes(r.nom));
const long = CHARGE_SEULE ? '' : texteLong();
for (const reglage of reglages) {
  const ligne = await unReglage(reglage, long);
  if (SORTIE) appendFileSync(String(SORTIE), `${JSON.stringify(ligne)}\n`, 'utf8');
  const m = (c) => (c ? c.map((v) => `${(v / 1024).toFixed(1)} Go`).join(' / ') : '—');
  console.log(
    ligne.erreur
      ? `${ligne.nom} : ÉCHEC, ${ligne.erreur}`
      : `${ligne.nom} : chargé en ${ligne.chargementS.toFixed(0)} s ; cartes ${m(ligne.cartesChargeMo)} ; mémoire vive du serveur ${ligne.memoireCharge.travailMo} Mo` +
          (ligne.court ? ` ; écrit ${ligne.court.ecritureJetonsParS?.toFixed(1)} jetons/s` : '') +
          (ligne.longs ?? []).map((l) => ` ; lit ${l.jetonsLus} jetons en ${l.lectureS?.toFixed(1)} s (${l.lectureJetonsParS?.toFixed(0)}/s), puis écrit ${l.ecritureJetonsParS?.toFixed(1)}/s`).join(''),
  );
}
