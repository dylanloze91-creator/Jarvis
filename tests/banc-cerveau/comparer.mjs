/**
 * Compare les résultats du banc : un tableau par fichier (médiane des passages).
 *   node tests/banc-cerveau/comparer.mjs resultats/a.json resultats/b.json …
 * Sans argument : le dernier résultat de chaque étiquette.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { median } from './notation.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let files = process.argv.slice(2);
if (files.length === 0) {
  const dir = join(here, 'resultats');
  const latest = new Map();
  for (const name of readdirSync(dir).filter((entry) => entry.endsWith('.json')).sort()) {
    const label = JSON.parse(readFileSync(join(dir, name), 'utf8')).etiquette;
    latest.set(label, join(dir, name));
  }
  files = [...latest.values()];
}

const pct = (n, total) => `${Math.round((n / total) * 100)} %`;
const sec = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
const gb = (mo) => (mo == null ? '—' : `${(mo / 1024).toFixed(1).replace('.', ',')} Go`);

const rows = [];
for (const file of files) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const passes = data.passages;
  const r = passes.map((p) => p.resume);
  const total = r[0].total;
  const med = (key) => median(r.map((x) => x[key]));
  // Pic de la carte pendant les passages, moins ce qu'elle portait au repos (autres programmes).
  const peakOf = (index) => {
    const values = passes.map((p) => {
      const card = (p.cartes ?? []).find((c) => String(c.carte) === String(index));
      const rest = passes[0].cartesAuRepos?.[String(index)] ?? 0; // mesuré modèles déchargés
      return card?.plusHautMo == null ? null : card.plusHautMo - rest;
    }).filter((v) => v != null);
    return values.length ? Math.max(...values) : null;
  };
  const categories = {};
  for (const res of r) {
    for (const [cat, v] of Object.entries(res.parCategorie)) (categories[cat] ??= []).push(v.reussies / v.total);
  }
  rows.push({
    nom: data.etiquette,
    modele: data.brain,
    reussies: pct(med('reussies'), total),
    comprises: pct(med('comprises'), total),
    outils: pct(med('bonsOutils'), total),
    premierMot: sec(med('premierMotMedianMs')),
    pire: sec(med('premierMotPireMs')),
    choix: sec(med('choixMedianMs')),
    vitesse: `${Math.round(med('jetonsParSeconde') ?? 0)} j/s`,
    chargement: sec(passes[0].chargementCerveauMs),
    carte0: gb(peakOf(0)),
    carte1: gb(peakOf(1)),
    erreurs: r.map((x) => x.erreurs).join('/'),
    categories: Object.fromEntries(Object.entries(categories).map(([cat, list]) => [cat, `${Math.round(median(list) * 100)} %`])),
    fichier: basename(file),
  });
}

const head = ['Réglage', 'Modèle', 'Réussies', 'Comprises', 'Bon outil', '1er mot (médiane)', '1er mot (pire)', 'Choix équipe', 'Vitesse', 'Chargement', 'Carte 0', 'Carte 1', 'Erreurs'];
console.log(`| ${head.join(' | ')} |`);
console.log(`|${head.map(() => '---').join('|')}|`);
for (const row of rows) {
  console.log(
    `| ${[row.nom, row.modele, row.reussies, row.comprises, row.outils, row.premierMot, row.pire, row.choix, row.vitesse, row.chargement, row.carte0, row.carte1, row.erreurs].join(' | ')} |`,
  );
}
console.log('\nPar catégorie (réussies, médiane des passages) :');
for (const row of rows) console.log(`- ${row.nom} : ${Object.entries(row.categories).map(([c, v]) => `${c} ${v}`).join(', ')}`);
