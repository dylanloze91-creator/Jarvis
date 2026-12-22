/**
 * Une carte graphique par modèle (22 décembre 2026) : compare deux passages du banc faits avec
 * « --ordre melange » (le travail lourd au milieu des demandes courtes), l'un sur un seul serveur
 * Ollama, l'autre sur deux (le cerveau qui parle sur une carte, Qwen 4 seul sur l'autre).
 *   node tests/banc-cerveau/cartes.mjs resultats/avant.json resultats/apres.json
 * Pour chaque fichier : les demandes courtes (le cerveau qui parle) et le travail lourd (la tête),
 * à part. Médiane des passages.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { median } from './notation.mjs';

const sec = (ms) => (ms == null || Number.isNaN(ms) ? '—' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
const gb = (mo) => (mo == null ? '—' : `${(mo / 1024).toFixed(1).replace('.', ',')} Go`);
const num = (value) => (value == null || Number.isNaN(value) ? '—' : String(Math.round(value)));

function part(rows) {
  const speeds = rows.flatMap((row) => row.vitesses ?? []);
  return {
    nombre: rows.length,
    reussies: rows.filter((row) => row.note?.reussie).length,
    premierMotMedian: median(rows.map((row) => row.premierMotMs).filter((value) => value != null)),
    premierMotPire: Math.max(0, ...rows.map((row) => row.premierMotMs ?? 0)),
    totalMedian: median(rows.map((row) => row.totalMs).filter((value) => value != null)),
    totalPire: Math.max(0, ...rows.map((row) => row.totalMs ?? 0)),
    vitesse: median(speeds),
    erreurs: rows.filter((row) => row.erreur).length,
  };
}

const lines = [];
for (const file of process.argv.slice(2)) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const perPass = data.passages.map((passage) => {
    const withModel = passage.demandes.filter((row) => !['horloge', 'calcul', 'question'].includes(row.how));
    return {
      parole: part(withModel.filter((row) => row.team !== 'tete')),
      tete: part(withModel.filter((row) => row.team === 'tete')),
      dureeTotale: passage.demandes.reduce((sum, row) => sum + (row.totalMs ?? 0), 0),
      cartes: passage.cartes ?? [],
      repos: data.passages[0].cartesAuRepos ?? {},
      ollama: passage.ollama ?? [],
    };
  });
  const med = (pick) => median(perPass.map(pick).filter((value) => value != null && !Number.isNaN(value)));
  const worst = (pick) => Math.max(0, ...perPass.map(pick));
  const sum = (pick) => perPass.map(pick).join('/');
  const peak = (index) => {
    const values = perPass
      .map((pass) => {
        const card = pass.cartes.find((entry) => String(entry.carte) === String(index));
        return card?.plusHautMo == null ? null : card.plusHautMo - (pass.repos[String(index)] ?? 0);
      })
      .filter((value) => value != null);
    return values.length ? Math.max(...values) : null;
  };
  lines.push({
    nom: data.etiquette,
    serveurs: (data.serveurs ?? []).length || 1,
    paroleReussies: `${sum((pass) => pass.parole.reussies)} sur ${perPass[0].parole.nombre}`,
    parolePremier: sec(med((pass) => pass.parole.premierMotMedian)),
    parolePire: sec(worst((pass) => pass.parole.premierMotPire)),
    paroleVitesse: `${num(med((pass) => pass.parole.vitesse))} j/s`,
    teteReussies: `${sum((pass) => pass.tete.reussies)} sur ${perPass[0].tete.nombre}`,
    tetePremier: sec(med((pass) => pass.tete.premierMotMedian)),
    tetePire: sec(worst((pass) => pass.tete.premierMotPire)),
    teteTotal: sec(med((pass) => pass.tete.totalMedian)),
    teteVitesse: `${num(med((pass) => pass.tete.vitesse))} j/s`,
    duree: sec(med((pass) => pass.dureeTotale)),
    carte0: gb(peak(0)),
    carte1: gb(peak(1)),
    erreurs: sum((pass) => pass.parole.erreurs + pass.tete.erreurs),
    fin: perPass.at(-1).ollama.map((model) => `${model.modele} ${Math.round(model.partCartes * 100)} % sur carte${model.serveur ? ` (${model.serveur.replace(/^https?:\/\//, '')})` : ''}`).join(' ; '),
    fichier: basename(file),
  });
}

const head = [
  'Réglage', 'Serveurs',
  'Parole : réussies', 'Parole : 1er mot', 'Parole : pire attente', 'Parole : vitesse',
  'Qwen 4 : réussies', 'Qwen 4 : 1er mot', 'Qwen 4 : pire attente', 'Qwen 4 : réponse entière', 'Qwen 4 : vitesse',
  'Durée d’un passage', 'Carte 0', 'Carte 1', 'Erreurs',
];
console.log(`| ${head.join(' | ')} |`);
console.log(`|${head.map(() => '---').join('|')}|`);
for (const row of lines) {
  console.log(
    `| ${[row.nom, row.serveurs, row.paroleReussies, row.parolePremier, row.parolePire, row.paroleVitesse, row.teteReussies, row.tetePremier, row.tetePire, row.teteTotal, row.teteVitesse, row.duree, row.carte0, row.carte1, row.erreurs].join(' | ')} |`,
  );
}
console.log('\nModèles chargés à la fin du dernier passage :');
for (const row of lines) console.log(`- ${row.nom} : ${row.fin || '(aucun)'}`);
