/**
 * Avant / après, avec le vrai modèle : la même mesure dans deux copies du dépôt, puis ce qui a changé.
 *
 *   node tests/banc-cerveau/avant-apres.mjs --avant C:\dev\jarvis-avant --apres C:\dev\jarvis-apres
 *     [--passages 3] [--ollama http://127.0.0.1:11434] [--lot tete|tous-les-jours|tout]
 *   node tests/banc-cerveau/avant-apres.mjs --lire avant.json,apres.json      (résultats déjà faits)
 *
 * Les deux copies doivent être construites (`npm run build --workspace @jarvis/core`) ; les demandes jouées sont celles
 * de chaque copie, et la comparaison refuse des listes différentes. Rien n'est changé dans Jarvis. Les
 * réponses des gros travaux sont mises côte à côte dans un fichier à lire soi-même : aucune note ne dit
 * si une reformulation est juste.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { median } from './notation.mjs';

/** Écrits avant toute mesure. */
export const SEUILS = Object.freeze({ reussitesPerdues: 2, plusLent: 1.25 });

const LOTS = {
  tete: ['--cerveau', 'qwen4', '--demandes', 'demandes-lourdes.json'],
  'tous-les-jours': ['--cerveau', '7b', '--tete', 'non', '--demandes', 'demandes.json,demandes-22-dec.json,demandes-suites.json'],
};

const cle = (call) => `${call.name} ${JSON.stringify(Object.entries(call.arguments ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)))}`;
/** Appels identiques en trop, dans une même demande. */
export const enDouble = (calls = []) => calls.length - new Set(calls.map(cle)).size;

function parDemande(banc) {
  const vues = new Map();
  for (const passage of banc.passages)
    for (const ligne of passage.demandes) {
      const vue = vues.get(ligne.id) ?? { texte: ligne.texte, reussies: 0, erreurs: 0, doubles: 0, durees: [], reponses: [] };
      vue.reussies += ligne.note.reussie ? 1 : 0;
      vue.erreurs += ligne.erreur ? 1 : 0;
      vue.doubles += enDouble(ligne.calls);
      vue.durees.push(ligne.totalMs);
      vue.reponses.push(ligne.reply ?? '');
      vues.set(ligne.id, vue);
    }
  return vues;
}

export function comparer(avant, apres) {
  const [a, b] = [parDemande(avant), parDemande(apres)];
  const passages = avant.passages.length;
  if (passages !== apres.passages.length || [...a.keys()].sort().join() !== [...b.keys()].sort().join())
    throw new Error('Pas les mêmes demandes, ou pas le même nombre de passages : comparaison refusée.');
  const bonne = (vue) => vue.reussies * 2 > passages;
  const somme = (vues, champ) => [...vues.values()].reduce((total, vue) => total + vue[champ], 0);
  const duree = (vues) => median([...vues.values()].flatMap((vue) => vue.durees));
  const chiffres = (vues) => ({ reussies: somme(vues, 'reussies') / passages, erreurs: somme(vues, 'erreurs'), doubles: somme(vues, 'doubles'), dureeMs: duree(vues) });
  const [x, y] = [chiffres(a), chiffres(b)];

  // Calcul du rapport après/avant par demande
  const rapports = [];
  for (const [id, vueAvant] of a) {
    const vueApres = b.get(id);
    if (!vueApres) continue;

    const medAvant = median(vueAvant.durees);
    const medApres = median(vueApres.durees);

    if (medAvant !== null && medAvant > 0 && medApres !== null) {
      rapports.push(medApres / medAvant);
    }
  }

  const medRapport = median(rapports);
  const estNettementPlusLent = medRapport !== null && medRapport > SEUILS.plusLent;

  const recul = [
    ...(x.reussies - y.reussies > SEUILS.reussitesPerdues ? ['moins de demandes réussies'] : []),
    ...(y.erreurs > x.erreurs ? ['plus d’erreurs'] : []),
    ...(estNettementPlusLent ? ['nettement plus lent'] : []),
  ];
  return {
    total: a.size,
    passages,
    avant: x,
    apres: y,
    perdues: [...a.keys()].filter((id) => bonne(a.get(id)) && !bonne(b.get(id))),
    gagnees: [...a.keys()].filter((id) => !bonne(a.get(id)) && bonne(b.get(id))),
    recul,
    vues: [a, b],
  };
}

export function rapport(lot, resultat) {
  const { avant: a, apres: b } = resultat;
  const s = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
  return [
    `## ${lot} (${resultat.total} demandes, ${resultat.passages} passages)`,
    '',
    '| | Avant | Après |',
    '|---|---|---|',
    `| Réussies par passage | ${a.reussies.toFixed(1)} | ${b.reussies.toFixed(1)} |`,
    `| Erreurs | ${a.erreurs} | ${b.erreurs} |`,
    `| Appels refaits à l’identique | ${a.doubles} | ${b.doubles} |`,
    `| Durée médiane | ${s(a.dureeMs)} | ${s(b.dureeMs)} |`,
    '',
    `Gagnées : ${resultat.gagnees.join(', ') || 'aucune'}. Perdues : ${resultat.perdues.join(', ') || 'aucune'}.`,
    '',
    resultat.recul.length ? `**RECUL : ${resultat.recul.join(', ')}.**` : '**Pas de recul mesuré.**',
    '',
  ].join('\n');
}

/** Pour lire soi-même : la première réponse de chaque côté. */
export function coteACote({ vues: [a, b] }) {
  return [...a.keys()].map((id) => `### ${id} — « ${a.get(id).texte} »\n\n**Avant**\n\n${a.get(id).reponses[0] || '(vide)'}\n\n**Après**\n\n${b.get(id).reponses[0] || '(vide)'}\n`).join('\n');
}

function jouer(copie, options, etiquette) {
  if (!existsSync(join(copie, 'packages', 'core', 'dist', 'index.js'))) throw new Error(`Pas construite : ${copie} (npm run build --workspace @jarvis/core).`);
  const dossier = join(copie, 'tests', 'banc-cerveau', 'resultats');
  const lancee = spawnSync(process.execPath, [join(copie, 'tests', 'banc-cerveau', 'banc.mjs'), ...options, '--etiquette', etiquette], { cwd: copie, stdio: 'inherit' });
  if (lancee.status !== 0) throw new Error(`Le banc s’est arrêté (${etiquette}).`);
  const fichier = readdirSync(dossier).filter((nom) => nom.endsWith(`-${etiquette}.json`)).sort().at(-1);
  return JSON.parse(readFileSync(join(dossier, fichier), 'utf8'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lire = (nom, defaut) => {
    const place = process.argv.indexOf(`--${nom}`);
    return place > 0 ? process.argv[place + 1] : defaut;
  };
  const ici = dirname(fileURLToPath(import.meta.url));
  const deja = lire('lire');
  const sorties = [];
  if (deja) {
    const [avant, apres] = deja.split(',').map((fichier) => JSON.parse(readFileSync(fichier, 'utf8')));
    sorties.push(['Résultats donnés', comparer(avant, apres)]);
  } else {
    const [avant, apres] = [lire('avant'), lire('apres')];
    if (!avant || !apres) throw new Error('Il faut --avant et --apres (deux copies du dépôt).');
    const choix = lire('lot', 'tout');
    const lots = choix === 'tout' ? Object.keys(LOTS) : [choix];
    for (const lot of lots) {
      if (!LOTS[lot]) throw new Error(`Lot inconnu : ${lot}`);
      const options = [...LOTS[lot], '--passages', lire('passages', '3'), ...(lire('ollama') ? ['--ollama', lire('ollama')] : [])];
      const mesures = [jouer(resolve(avant), options, `avant-${lot}`), jouer(resolve(apres), options, `apres-${lot}`)];
      sorties.push([lot, comparer(...mesures)]);
    }
  }
  const texte = sorties.map(([lot, resultat]) => rapport(lot, resultat)).join('\n');
  const jour = new Date().toISOString().slice(0, 10);
  const fichier = join(ici, 'resultats', `${jour}-avant-apres.md`);
  writeFileSync(fichier, texte);
  const cote = join(ici, 'resultats', `${jour}-cote-a-cote.md`);
  writeFileSync(cote, sorties.map(([lot, resultat]) => `## ${lot}\n\n${coteACote(resultat)}`).join('\n'));
  console.log(`\n${texte}\nÀ lire soi-même : ${cote}`);
}
