/**
 * Les mots que Dylan laisse à l'équipe en parlant à Jarvis (carte 11a).
 *
 *   node equipe/messages.mjs senior            lit les mots neufs, et laisse un reçu pour chacun
 *   node equipe/messages.mjs testeur --voir    les montre sans laisser de reçu
 *
 * Postes de ce PC : senior, testeur, testeur-windows. Un reçu veut dire « lu », pas « fait ».
 * Les mots restent dans le dossier du PC : n'en recopie aucun dans le dépôt, il est public.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const POSTES = ['senior', 'testeur', 'testeur-windows'];
const args = process.argv.slice(2);
const placeDossier = args.indexOf('--dossier');
const base = placeDossier >= 0 ? args.splice(placeDossier, 2)[1] : 'C:\\dev\\jarvis-data';
const voir = args.includes('--voir');
const poste = args.find((one) => !one.startsWith('--'));

if (!POSTES.includes(poste)) {
  console.error(`Dis qui tu es : node equipe/messages.mjs ${POSTES.join(' | ')}`);
  process.exit(1);
}

const dossier = join(base ?? '', 'equipe-messages');
const lire = (nom) => {
  try {
    return JSON.parse(readFileSync(join(dossier, nom), 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    console.error(`Illisible, laissé de côté : ${nom}`);
    return null;
  }
};
const noms = existsSync(dossier) ? readdirSync(dossier).sort() : [];
const mots = noms.filter((nom) => /^mot-\d{8}-\d{9}-[0-9a-f]{6}\.json$/.test(nom)).map(lire).filter((mot) => mot && Array.isArray(mot.pour) && mot.pour.includes(poste));
const recu = (mot) => `recu-${mot.id}-${poste}.json`;
const neufs = mots.filter((mot) => !noms.includes(recu(mot)));

const heure = (iso) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
// « Pause » puis « reprenez » lus en même temps : le dernier compte.
const ordre = mots.filter((mot) => mot.sorte === 'pause' || mot.sorte === 'reprise').at(-1);

for (const mot of neufs) {
  if ((mot.sorte === 'pause' || mot.sorte === 'reprise') && mot !== ordre) console.log(`- ${heure(mot.le)} : « ${mot.compris} », remplacé depuis par un mot plus récent.`);
  else if (mot.sorte === 'reponse') {
    console.log(`- ${heure(mot.le)}, réponse de Dylan${mot.question.carte ? ` à la carte ${mot.question.carte}` : ''} : ${mot.compris}`);
    console.log(`    Question : ${mot.question.texte || mot.question.titre}`);
    console.log(`    Ses mots : ${mot.dit}`);
  } else console.log(`- ${heure(mot.le)}, ordre de Dylan : ${mot.compris}\n    Ses mots : ${mot.dit}`);
  if (mot.aRedire) console.log('    ATTENTION : ce mot ne vaut pas accord (publier, payer, installer, supprimer, caméra, imprimante…). Demande-lui son oui dans ta session.');
  if (voir) continue;
  const fichier = join(dossier, recu(mot));
  mkdirSync(dossier, { recursive: true });
  writeFileSync(`${fichier}.tmp`, `${JSON.stringify({ id: mot.id, poste, le: new Date().toISOString() }, null, 2)}\n`, 'utf8');
  renameSync(`${fichier}.tmp`, fichier);
}
if (!neufs.length) console.log('Aucun mot neuf.');
// Redit à chaque lecture : une pause dure jusqu'à « reprenez ».
if (ordre?.sorte === 'pause') console.log(`EN PAUSE depuis ${heure(ordre.le)}, demandé par Dylan : finis d'enregistrer et de pousser, puis n'avance plus jusqu'à « reprenez ».`);
