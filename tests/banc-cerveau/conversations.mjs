/**
 * Lit un résultat du banc fait avec `demandes-conversations.json` ou `demandes-conversations-neuves.json` : bonne équipe, fil gardé, réponse
 * juste, temps avant le premier mot, chacun à part. Critères écrits avant toute mesure (carte 04) :
 * une conversation « tient » si, dans un passage, au plus un des échanges marqués « fil » est raté.
 *
 * Noté à nouveau à la lecture, avec les attentes du fichier. « Sans compter l'équipe » (ajouté après la première
 * mesure) : la bonne action ou la bonne réponse, même quand une autre équipe l'a donnée.
 *
 *   node tests/banc-cerveau/conversations.mjs resultats/<fichier>.json [--rates]
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gradeTour, median } from './notation.mjs';

const ici = dirname(fileURLToPath(import.meta.url));
const demandes = ['demandes-conversations.json', 'demandes-conversations-neuves.json'].flatMap((nom) => JSON.parse(readFileSync(join(ici, nom), 'utf8')).demandes);
const attendus = new Map(demandes.map((demande) => [demande.id, demande.tours]));
const banc = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const pour = (n, total) => `${n}/${total} (${Math.round((100 * n) / total)} %)`;

for (const { passage, demandes: lignes } of banc.passages) {
  const tours = lignes.flatMap((ligne) => ligne.tours.map((tour, index) => ({ ...tour, id: `${ligne.id}#${index + 1}`, attendu: attendus.get(ligne.id)[index] }))).map((tour) => ({ ...tour, note: gradeTour(tour.attendu, tour), quandMeme: gradeTour({ ...tour.attendu, equipes: undefined }, tour).reussie }));
  const avecEquipe = tours.filter((tour) => tour.attendu.equipes);
  const fil = tours.filter((tour) => tour.attendu.fil);
  const tenues = (juste) => lignes.filter((ligne) => fil.filter((tour) => tour.id.startsWith(`${ligne.id}#`) && !juste(tour)).length <= 1).length;
  const avecModele = tours.filter((tour) => tour.appelsModele);
  console.log(`Passage ${passage} : bonne équipe ${pour(avecEquipe.filter((t) => t.note.comprise).length, avecEquipe.length)} ; fil ${pour(fil.filter((t) => t.note.reussie).length, fil.length)} ; juste ${pour(tours.filter((t) => t.note.reussie).length, tours.length)} ; conversations tenues ${pour(tenues((t) => t.note.reussie), lignes.length)} ; sans compter l’équipe : juste ${pour(tours.filter((t) => t.quandMeme).length, tours.length)}, fil ${pour(fil.filter((t) => t.quandMeme).length, fil.length)}, tenues ${pour(tenues((t) => t.quandMeme), lignes.length)} ; premier mot ${median(avecModele.map((t) => t.premierMotMs))} ms (médiane, ${avecModele.length} échanges avec modèle), pire ${Math.max(...avecModele.map((t) => t.premierMotMs))} ms`);
  if (process.argv.includes('--rates')) {
    for (const t of tours.filter((tour) => !tour.note.reussie || !tour.note.comprise)) {
      console.log(`  ${t.id} « ${t.texte} » → ${t.how}/${t.team ?? 'aucune'} [${t.calls.map((c) => `${c.name}${JSON.stringify(c.arguments)}`).join(' ').slice(0, 220)}] ${JSON.stringify(t.reply.slice(0, 260))}${t.erreur ? ` ERREUR ${t.erreur}` : ''} (attendu ${JSON.stringify(t.attendu.equipes ?? '-')} ${JSON.stringify(t.attendu.outils ?? '')} ${t.attendu.dit ?? ''})`);
    }
  }
}
