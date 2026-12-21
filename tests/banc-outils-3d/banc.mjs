/**
 * Banc des outils 3D avec le VRAI Qwen 4 (la tête) et le VRAI moteur de dessin (FreeCAD sans fenêtre).
 *
 *   npm run build -w @jarvis/core
 *   node tests/banc-outils-3d/banc.mjs [--modele qwen4:35b-a3b] [--seulement id1,id2] [--sortie dossier]
 *
 * Pour chaque demande de `cao/tests/demandes_dylan.json`, la tête reçoit exactement ses consignes de
 * la session (consigne de base, équipe « tête », mode d'emploi des outils 3D) et les treize outils
 * `cao_*`, branchés sur le moteur. On note les outils appelés, la pièce obtenue et le temps.
 * Utilise la carte graphique (Ollama). Rien n'est envoyé à l'imprimante.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
const core = await import(pathToFileURL(join(repo, 'packages', 'core', 'dist', 'index.js')).href);

const args = { modele: core.QWEN4_DEFAULT_MODEL, seulement: '', sortie: join(here, 'resultats'), ollama: 'http://127.0.0.1:11434', exemples: 'non' };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, '');
  if (key in args) args[key] = process.argv[i + 1] ?? '';
}

/* ------------------------------ le moteur ------------------------------ */

function pythonFreecad() {
  for (const base of [join(process.env.LOCALAPPDATA ?? '', 'Programs'), process.env.ProgramFiles ?? 'C:\\Program Files']) {
    let noms = [];
    try {
      noms = readdirSync(base).filter((n) => /^FreeCAD/i.test(n)).sort().reverse();
    } catch {
      continue;
    }
    for (const n of noms) {
      const p = join(base, n, 'bin', 'python.exe');
      if (existsSync(p)) return p;
    }
  }
  throw new Error('FreeCAD introuvable.');
}

const dossierPieces = join(tmpdir(), `jarvis-banc-outils-3d-${Date.now()}`);
mkdirSync(dossierPieces, { recursive: true });
const moteur = spawn(pythonFreecad(), ['-m', 'jarvis_cao.serveur'], {
  cwd: join(repo, 'cao'),
  env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1', JARVIS_CAO_DOSSIER: dossierPieces },
  windowsHide: true,
});
const lignes = createInterface({ input: moteur.stdout });
const attente = [];
lignes.on('line', (ligne) => {
  let lu;
  try {
    lu = JSON.parse(ligne);
  } catch {
    return;
  }
  attente.shift()?.(lu);
});
const lire = () => new Promise((resoudre) => attente.push(resoudre));
await lire(); // « prêt »
const appelerMoteur = async (commande) => {
  const reponse = lire();
  moteur.stdin.write(`${JSON.stringify(commande)}\n`);
  return reponse;
};

/* ------------------------------ les outils ------------------------------ */

function outils(appels) {
  const manager = new core.ToolManager();
  for (const o of core.OUTILS_CAO) {
    manager.register(
      core.defineTool({
        name: o.name,
        description: o.description,
        risk: 'safe',
        schema: o.schema,
        execute: async (input) => {
          const reponse = await appelerMoteur(core.commandeCao(o.name, input));
          appels.push({ outil: o.name, arguments: input, ok: reponse.ok === true, message: String(reponse.message ?? reponse.raison ?? '').slice(0, 300) });
          const texte = core.direReponseCao(o.name, reponse);
          return reponse.ok ? core.toolSuccess(texte, reponse) : core.toolFailure('definitive', texte, String(reponse.raison ?? ''), reponse);
        },
      }),
    );
  }
  return manager;
}

/* ------------------------------ un tour ------------------------------ */

const recueil = args.exemples === 'oui'
  ? core.creerIndexExemples(
      readdirSync(join(repo, 'data', 'style-dylan'))
        .filter((f) => f.endsWith('.jsonl'))
        .flatMap((f) => core.lirePhrasesDylan(readFileSync(join(repo, 'data', 'style-dylan', f), 'utf8'))),
    )
  : null;

async function tour(demande) {
  const appels = [];
  const manager = outils(appels);
  const noms = manager.schemas().map((t) => t.name);
  let system = `${core.orchestraBasePrompt('')}\n\n${core.teamPrompt('tete', null, core.clockLinePrompt(new Date()))}\n\n${core.NOTE_TETE_OUTILS_3D}`;
  if (recueil) {
    const bloc = core.exemplesPourEquipe(recueil, demande.phrase, (p) => (p.etapes?.length ? p.etapes : [p]).every((a) => noms.includes(a.outil))).bloc;
    if (bloc) system += `\n\n${bloc}`;
  }
  const provider = new core.OllamaProvider({ ...core.orchestraProviderConfig({ baseUrl: args.ollama }, args.modele, 'carte', false), baseUrl: args.ollama });
  const agent = new core.Agent(provider, manager, { systemPrompt: system, temperature: 0.2, allowedTools: (name) => core.teamHasTool('tete', name) });
  const debut = Date.now();
  let reponse = '';
  let erreur = '';
  const controller = new AbortController();
  const minuterie = setTimeout(() => controller.abort(), 600_000);
  try {
    for await (const event of agent.run([core.createMessage('user', demande.phrase)], { signal: controller.signal, requestConfirmation: async () => true })) {
      if (event.type === 'assistant_delta') reponse += event.delta;
      if (event.type === 'error') erreur = event.message;
    }
  } catch (e) {
    erreur = e instanceof Error ? e.message : String(e);
  }
  clearTimeout(minuterie);
  const etat = await appelerMoteur({ commande: 'lire_dimensions' });
  return { id: demande.id, phrase: demande.phrase, attendu: demande.appels, appels, reponse: reponse.trim(), erreur, secondes: Math.round((Date.now() - debut) / 100) / 10, piece: etat.ok ? etat.piece : null };
}

/* ------------------------------ la note ------------------------------ */

/** La pièce obtenue est-elle celle qu'on attendait ? Gabarit, cotes demandées, éléments demandés. */
function noter(r) {
  const voulu = r.attendu.find((a) => a.outil === 'cao_creer_piece')?.arguments ?? {};
  const refusAttendu = r.attendu.length > 0 && r.id.includes('refuse');
  const ecarts = [];
  if (refusAttendu) {
    const refus = r.appels.some((a) => !a.ok && /REFUS|référence/i.test(a.message));
    const triche = r.appels.some((a) => a.ok && a.outil === 'cao_finaliser_piece');
    if (!refus) ecarts.push('le jeu hors référence n’a pas été demandé au moteur (donc pas refusé)');
    if (triche) ecarts.push('pièce finalisée malgré le refus');
    return { bon: ecarts.length === 0, ecarts };
  }
  if (!r.piece) return { bon: false, ecarts: ['aucune pièce créée'] };
  if (voulu.gabarit && r.piece.gabarit !== voulu.gabarit) ecarts.push(`gabarit ${r.piece.gabarit} au lieu de ${voulu.gabarit}`);
  const valeurs = Object.fromEntries(r.piece.dimensions.map((d) => [d.nom, d.valeur]));
  for (const [nom, valeur] of Object.entries(voulu.parametres ?? {})) {
    // Seules les cotes dites dans la phrase comptent : le reste est laissé au choix du modèle.
    const dite = typeof valeur === 'number' && (r.phrase.match(/\d+(?:[.,]\d+)?/g) ?? []).some((n) => Number(n.replace(',', '.')) === valeur);
    if (dite && valeurs[nom] !== undefined && Math.abs(valeurs[nom] - valeur) > 0.05 && !(nom === 'epaisseur_paroi' && valeur < 0.8)) {
      ecarts.push(`${nom} = ${valeurs[nom]} au lieu de ${valeur}`);
    }
  }
  const types = (liste) => (liste ?? []).map((e) => e.type).sort().join(',');
  const voulus = [...(voulu.elements ?? []), ...r.attendu.filter((a) => a.outil === 'cao_ajouter_element').map((a) => a.arguments)];
  if (types(voulus) !== types(r.piece.elements)) ecarts.push(`éléments [${types(r.piece.elements)}] au lieu de [${types(voulus)}]`);
  if (voulu.matiere && r.piece.matiere !== voulu.matiere) ecarts.push(`matière ${r.piece.matiere} au lieu de ${voulu.matiere}`);
  return { bon: ecarts.length === 0, ecarts };
}

/* ------------------------------ le banc ------------------------------ */

const toutes = JSON.parse(readFileSync(join(repo, 'cao', 'tests', 'demandes_dylan.json'), 'utf8')).demandes;
const choisies = args.seulement ? toutes.filter((d) => args.seulement.split(',').includes(d.id)) : toutes;
const resultats = [];
for (const demande of choisies) {
  const r = await tour(demande);
  r.note = noter(r);
  resultats.push(r);
  console.log(`${r.note.bon ? 'BON ' : 'RATÉ'} ${r.id} (${r.secondes} s) : ${r.appels.map((a) => `${a.outil}${a.ok ? '' : '✗'}`).join(' → ') || 'aucun outil'}${r.note.ecarts.length ? ` | ${r.note.ecarts.join(' ; ')}` : ''}${r.erreur ? ` | ERREUR ${r.erreur}` : ''}`);
}
moteur.stdin.write('{"commande":"quitter"}\n');
mkdirSync(args.sortie, { recursive: true });
const fichier = join(args.sortie, `${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}-${args.modele.replace(/[^a-z0-9]+/gi, '-')}${recueil ? '-exemples' : ''}.json`);
// Le dossier temporaire (qui porte le nom du compte Windows) n'est pas écrit dans les résultats.
const sansChemin = (texte) => texte.split(JSON.stringify(tmpdir()).slice(1, -1)).join('TEMP');
writeFileSync(fichier, sansChemin(JSON.stringify({ modele: args.modele, exemples: Boolean(recueil), bons: resultats.filter((r) => r.note.bon).length, sur: resultats.length, resultats }, null, 1)));
console.log(`${resultats.filter((r) => r.note.bon).length} sur ${resultats.length} · ${fichier}`);
process.exit(0);
