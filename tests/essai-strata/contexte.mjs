/**
 * Combien de contexte tient vraiment ? Objectif de l'utilisateur : 50 000 jetons.
 *
 *   node tests/essai-strata/contexte.mjs --serveur http://127.0.0.1:11434 --modele qwen4:35b-a3b --etiquette A
 *   options : --tailles 8192,32768,51200   --passages 3   --sortie chemin.json
 *
 * Pour chaque taille : un texte inventé remplit les trois quarts du contexte, avec trois codes cachés
 * (début, milieu, fin). Première question : les trois codes. Deuxième message, dans la même discussion :
 * il montre si le moteur garde ce qu'il a déjà lu. Le serveur parle comme Ollama (sinon : adaptateur.mjs).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boucleLocale } from './adaptateur.mjs';

const LIEUX = ['le hangar', 'la serre', 'le quai', 'la réserve', 'l’atelier', 'le bureau', 'la cour', 'le garage'];
const CHOSES = ['des planches', 'une caisse de vis', 'deux échelles', 'un rouleau de câble', 'des tuiles', 'un compresseur', 'des sangles', 'une bâche'];
const GENS = ['Lucien', 'Mireille', 'Oscar', 'Paula', 'Quentin', 'Rosalie', 'Sylvain', 'Thérèse'];
const ACTIONS = ['a rangé', 'a compté', 'a déplacé', 'a nettoyé', 'a vérifié', 'a livré', 'a prêté', 'a repris'];

/** Suite toujours la même pour une même graine. */
export function hasard(graine) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Un journal inventé d'environ `caracteres` caractères, et ses trois codes cachés. */
export function texteAvecCodes(caracteres, graine) {
  const tire = hasard(graine);
  const un = (liste) => liste[Math.floor(tire() * liste.length)];
  const noms = ['bleu', 'rouge', 'vert'];
  const codes = noms.map(() => String(1000 + Math.floor(tire() * 9000)));
  const places = [0.03, 0.5, 0.97].map((part) => part * caracteres);
  // La graine en tête : aucun passage ne profite de ce que le moteur a gardé du précédent.
  let texte = `Journal numéro ${graine}.\n`;
  let ligne = 0;
  let prochain = 0;
  while (texte.length < caracteres || prochain < 3) {
    if (prochain < 3 && texte.length >= places[prochain]) {
      texte += `À retenir : le code du coffre ${noms[prochain]} est ${codes[prochain]}.\n`;
      prochain += 1;
    }
    ligne += 1;
    texte += `Ligne ${ligne} : ${un(GENS)} ${un(ACTIONS)} ${un(CHOSES)} dans ${un(LIEUX)}, à ${7 + Math.floor(tire() * 12)} h ${10 + Math.floor(tire() * 50)}.\n`;
  }
  return { texte, codes, lignes: ligne };
}

export async function demander(serveur, modele, messages, { numCtx, jetons = 120, delaiMs = 1_800_000, outils }) {
  const depart = performance.now();
  let premier = null;
  let texte = '';
  let fin = null;
  const appels = [];
  const reponse = await fetch(`${serveur}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: modele, messages, stream: true, think: false, ...(outils ? { tools: outils } : {}), keep_alive: '30m', options: { num_ctx: numCtx, temperature: 0, num_predict: jetons } }),
    signal: AbortSignal.timeout(delaiMs),
  });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status} : ${(await reponse.text()).slice(0, 300)}`);
  const decodeur = new TextDecoder();
  let reste = '';
  const lire = (ligne) => {
    if (!ligne.trim()) return;
    const bout = JSON.parse(ligne);
    if (bout.error) throw new Error(bout.error);
    if (bout.message?.content) {
      premier ??= performance.now();
      texte += bout.message.content;
    }
    if (bout.message?.tool_calls) {
      premier ??= performance.now();
      appels.push(...bout.message.tool_calls.map((appel) => appel.function));
    }
    if (bout.done) fin = bout;
  };
  for await (const morceau of reponse.body) {
    reste += decodeur.decode(morceau, { stream: true });
    const lignes = reste.split('\n');
    reste = lignes.pop();
    lignes.forEach(lire);
  }
  lire(reste);
  if (!fin) throw new Error('Réponse coupée avant la fin.');
  const secondes = (fin.eval_duration ?? 0) / 1e9;
  return {
    texte,
    ...(outils ? { appels } : {}),
    premierMotMs: premier === null ? null : Math.round(premier - depart),
    totalMs: Math.round(performance.now() - depart),
    chargementMs: Math.round((fin.load_duration ?? 0) / 1e6),
    jetonsLus: fin.prompt_eval_count ?? 0,
    jetonsParSeconde: secondes > 0 && fin.eval_count > 2 ? Number((fin.eval_count / secondes).toFixed(1)) : null,
  };
}

/** Mémoire de chaque carte, en Mo. Pas d'identifiant de matériel : le dépôt est public. */
function cartes() {
  const sortie = spawnSync('nvidia-smi', ['--query-gpu=index,memory.used,memory.total', '--format=csv,noheader,nounits'], { encoding: 'utf8' });
  if (sortie.status !== 0) return [];
  return sortie.stdout.trim().split(/\r?\n/).map((ligne) => {
    const [carte, prisMo, totalMo] = ligne.split(',').map((valeur) => Number(valeur.trim()));
    return { carte, prisMo, totalMo };
  });
}

/** Caractères par jeton, mesuré sur le même genre de texte : l'estimation à la louche se trompait de 30 %. */
async function etalonner(serveur, modele, numCtx) {
  const court = texteAvecCodes(4_000, 1).texte;
  const { jetonsLus } = await demander(serveur, modele, [{ role: 'user', content: court }], { numCtx, jetons: 1 });
  if (!jetonsLus) throw new Error('Le moteur ne dit pas combien de jetons il a lus : mesure impossible.');
  return court.length / jetonsLus;
}

export async function mesurerTaille(serveur, modele, taille, passages, base = 100) {
  const mesures = [];
  let parJeton;
  try {
    parJeton = await etalonner(serveur, modele, taille);
  } catch (erreur) {
    return { taille, demarre: false, erreur: erreur.message, passages: [] };
  }
  const vise = Math.round(taille * 0.75);
  for (let passage = 1; passage <= passages; passage += 1) {
    const { texte, codes } = texteAvecCodes(Math.round(vise * parJeton), base * taille + passage);
    const question = 'Dans ce journal, quels sont les codes des coffres bleu, rouge et vert ? Réponds seulement avec les trois codes.';
    const messages = [{ role: 'user', content: `${texte}\n${question}` }];
    try {
      const premiere = await demander(serveur, modele, messages, { numCtx: taille });
      const suite = await demander(
        serveur,
        modele,
        [...messages, { role: 'assistant', content: premiere.texte }, { role: 'user', content: 'Redonne seulement le code du coffre rouge, puis dis en une phrase de quoi parle ce journal.' }],
        { numCtx: taille },
      );
      mesures.push({
        passage,
        jetonsVises: vise,
        // Lu beaucoup moins que ce qui a été envoyé : le moteur a coupé sans le dire.
        coupe: premiere.jetonsLus < vise * 0.85,
        codesRetrouves: codes.filter((code) => premiere.texte.includes(code)).length,
        rougeRedit: suite.texte.includes(codes[1]),
        premiere,
        suite,
        cartes: cartes(),
      });
    } catch (erreur) {
      mesures.push({ passage, erreur: erreur.message });
    }
  }
  return { taille, demarre: true, caracteresParJeton: Number(parJeton.toFixed(2)), passages: mesures };
}

export const mediane = (valeurs) => {
  const tri = valeurs.filter((valeur) => valeur !== null && valeur !== undefined).sort((a, b) => a - b);
  if (!tri.length) return null;
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 ? tri[milieu] : (tri[milieu - 1] + tri[milieu]) / 2;
};

export function tableau(resultats) {
  const s = (ms) => (ms === null ? '—' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
  const lignes = ['| Contexte | Démarre | Codes retrouvés | 1er mot, texte neuf | 1er mot, message suivant | Vitesse | Coupé |', '|---|---|---|---|---|---|---|'];
  for (const { taille, demarre, passages } of resultats) {
    const bons = passages.filter((passage) => !passage.erreur);
    if (!demarre || !bons.length) {
      lignes.push(`| ${taille} | non | — | — | — | — | — |`);
      continue;
    }
    const vitesse = mediane(bons.map((passage) => passage.suite.jetonsParSeconde));
    lignes.push(
      `| ${taille} | oui${bons.length < passages.length ? ` (${passages.length - bons.length} raté)` : ''} | ${bons.reduce((somme, passage) => somme + passage.codesRetrouves, 0)}/${bons.length * 3} | ${s(mediane(bons.map((passage) => passage.premiere.premierMotMs)))} | ${s(mediane(bons.map((passage) => passage.suite.premierMotMs)))} | ${vitesse === null ? '—' : `${vitesse} jetons/s`} | ${bons.some((passage) => passage.coupe) ? 'OUI' : 'non'} |`,
    );
  }
  return lignes.join('\n');
}

export function lireOptions(argv) {
  const options = {
    serveur: 'http://127.0.0.1:11434',
    modele: 'qwen4:35b-a3b',
    etiquette: 'essai',
    tailles: [8192, 32768, 51200],
    passages: 3,
    sortie: null,
  };

  const connues = ['serveur', 'modele', 'etiquette', 'tailles', 'passages', 'sortie'];
  let aide = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--aide') {
      aide = true;
      continue;
    }
    if (!arg.startsWith('--')) throw new Error(`Option inconnue : ${arg}`);
    const nom = arg.slice(2);
    if (!connues.includes(nom)) throw new Error(`Option inconnue : --${nom}`);
    const valeur = argv[i + 1];
    if (valeur === undefined || valeur.startsWith('--')) throw new Error(`Valeur manquante pour --${nom}`);
    i++;

    if (nom === 'tailles') {
      const parties = valeur.split(',');
      const nombres = [];
      for (const partie of parties) {
        const n = Number(partie);
        if (!Number.isInteger(n) || n <= 0) throw new Error(`Taille invalide pour --tailles : ${partie}`);
        nombres.push(n);
      }
      options.tailles = nombres;
    } else if (nom === 'passages') {
      const n = Number(valeur);
      if (!Number.isInteger(n) || n <= 0) throw new Error(`Nombre de passages invalide pour --passages : ${valeur}`);
      options.passages = n;
    } else {
      options[nom] = valeur;
    }
  }

  if (aide) {
    return { ...options, aide: true };
  }

  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = lireOptions(process.argv.slice(2));
  if (options.aide) {
    console.log(`Usage : node contexte.mjs [options]

Options :
  --serveur <url>      URL du serveur Ollama (défaut : http://127.0.0.1:11434)
  --modele <nom>        Nom du modèle (défaut : qwen4:35b-a3b)
  --etiquette <nom>     Étiquette pour les résultats (défaut : essai)
  --tailles <list>      Liste de tailles de contexte, séparées par des virgules (défaut : 8192,32768,51200)
  --passages <n>        Nombre de passages par taille (défaut : 3)
  --sortie <fichier>    Fichier de sortie JSON (défaut : resultats/<date>-contexte-<etiquette>.json)
  --aide                Afficher cette aide et quitter`);
    process.exit(0);
  }
  const serveur = boucleLocale(options.serveur);
  const etiquette = options.etiquette.replace(/[^\w.-]+/g, '_');
  const resultats = [];
  for (const taille of options.tailles) {
    console.log(`Contexte ${taille}…`);
    const mesure = await mesurerTaille(serveur, options.modele, taille, options.passages);
    if (mesure.erreur) console.log(`  ne démarre pas : ${mesure.erreur}`);
    for (const passage of mesure.passages) if (passage.erreur) console.log(`  passage ${passage.passage} raté : ${passage.erreur}`);
    resultats.push(mesure);
  }
  const sortie = options.sortie || join(dirname(fileURLToPath(import.meta.url)), 'resultats', `${new Date().toISOString().slice(0, 10)}-contexte-${etiquette}.json`);
  mkdirSync(dirname(sortie), { recursive: true });
  writeFileSync(sortie, `${JSON.stringify({ etiquette, modele: options.modele, resultats }, null, 1)}\n`);
  console.log(`\n${tableau(resultats)}\n\nRésultat : ${sortie}`);
}
