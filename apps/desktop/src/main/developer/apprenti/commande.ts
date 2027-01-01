import { mkdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { abandonner, creerMission, faireEssai, lireFiche, type Essai, type FicheMission } from './mission.js';

const COMMANDE = {
  // Donnés à part par `scripts/apprenti.mjs` : `vite-node` mêle ses propres options à `process.argv`.
  args: JSON.parse(process.env.JARVIS_APPRENTI_ARGS ?? '[]') as string[],
  allowPositionals: true,
  options: {
    projet: { type: 'string' },
    depart: { type: 'string' },
    genre: { type: 'string', default: 'modify' },
    modele: { type: 'string' },
    niveau: { type: 'string' },
    auteur: { type: 'string', default: 'claude' },
    traces: { type: 'string', default: 'C:/dev/jarvis-data/apprenti' },
    suite: { type: 'string' },
    tests: { type: 'string' },
    cle: { type: 'string' },
    abandon: { type: 'string' },
    raison: { type: 'string', default: '' },
    etat: { type: 'string' },
    duree: { type: 'string', default: '45' },
    boucle: { type: 'string', default: 'etapes' },
    ollama: { type: 'string', default: 'http://127.0.0.1:11434' },
  },
} as const;

/** Corps de `scripts/apprenti.mjs` : lit la commande, lance l'essai, affiche le résultat. */
const { values, positionals } = lireCommande();

function lireCommande() {
  try {
    return parseArgs(COMMANDE);
  } catch (erreur) {
    // Une option mal tapée n'est pas un essai raté : sortie 2, rien n'est compté.
    console.error(`${erreur instanceof Error ? erreur.message : String(erreur)}\nVoir l’en-tête de scripts/apprenti.mjs.`);
    process.exit(2);
  }
}
const dossierDe = (nom: string): string => (basename(nom) === nom ? join(resolve(values.traces), nom) : resolve(nom));

function nomDe(demande: string): string {
  const mots = demande.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return `${new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}-${mots.slice(0, 5).join('-').slice(0, 36)}`;
}

function montrer(fiche: FicheMission, essai: Essai | undefined, dossier: string): void {
  console.log(`Mission ${fiche.id} : ${fiche.etat}${fiche.aidee === 'oui' ? ' (aidée)' : ''}, ${fiche.essais.length} essai(s), ${Math.round(fiche.dureeMs / 60_000)} min.`);
  if (essai) {
    console.log(`Essai ${essai.numero} : ${essai.resultat}. ${essai.raison}`);
    console.log(`  fichiers : ${essai.fichiers.join(', ') || 'aucun'} ; corrections : ${essai.corrections} ; actions refusées : ${essai.refus}`);
    for (const [nom, fait] of Object.entries(essai.modeles ?? {}))
      console.log(`  modèle : ${nom}, ${fait.reponses} réponse(s)${fait.etapes.length ? ` (${fait.etapes.join(', ')})` : ''}`);
    if (!essai.garde) console.log('  son code n’est pas gardé : l’essai suivant repart d’avant.');
  } else if (fiche.raison) console.log(`  ${fiche.raison}`);
  console.log(`  traces : ${dossier}`);
}

async function principal(): Promise<void> {
  if (values.etat) {
    const dossier = dossierDe(values.etat);
    const fiche = await lireFiche(dossier);
    return montrer(fiche, fiche.essais.at(-1), dossier);
  }
  if (values.abandon) {
    const dossier = dossierDe(values.abandon);
    return montrer(await abandonner(dossier, values.raison), undefined, dossier);
  }
  const minutes = Number(values.duree);
  if (!(minutes > 0 && minutes <= 240)) throw new Error('--duree : de 1 à 240 minutes.');
  let dossier: string;
  if (values.suite) dossier = dossierDe(values.suite);
  else {
    const demande = positionals.join(' ').trim();
    if (!values.projet || !values.modele || !demande) throw new Error('Il faut --projet, --modele et la demande. Voir l’en-tête de scripts/apprenti.mjs.');
    if (values.genre !== 'modify' && values.genre !== 'fix') throw new Error('--genre : modify ou fix.');
    if (values.boucle !== 'libre' && values.boucle !== 'etapes') throw new Error('--boucle : libre ou etapes.');
    if (values.auteur !== 'claude' && values.auteur !== 'dylan') throw new Error('--auteur : claude ou dylan.');
    mkdirSync(resolve(values.traces), { recursive: true });
    dossier = join(resolve(values.traces), nomDe(demande));
    await creerMission(dossier, {
      projet: values.projet,
      ...(values.depart ? { depart: values.depart } : {}),
      genre: values.genre,
      modele: values.modele,
      ...(values.boucle === 'libre' ? { boucle: 'libre' as const } : {}),
      niveau: values.niveau ? Number(values.niveau) : null,
      demande: { auteur: values.auteur, texte: demande },
    });
  }
  const { readFile } = await import('node:fs/promises');
  const { fiche, essai } = await faireEssai(
    { dossier, dureeMaxMs: minutes * 60_000, ollama: values.ollama, dire: (ligne) => console.error(`… ${ligne}`) },
    {
      ...(values.tests ? { tests: await readFile(values.tests, 'utf8') } : {}),
      ...(values.cle !== undefined ? { cle: values.cle, auteurCle: values.auteur === 'dylan' ? 'dylan' : 'claude' } : {}),
    },
  );
  montrer(fiche, essai, dossier);
  process.exitCode = essai.resultat === 'reussi' ? 0 : 1;
}

principal()
  .catch((erreur: unknown) => {
    console.error(erreur instanceof Error ? erreur.message : String(erreur));
    process.exitCode = 2;
  })
  // Une connexion gardée ouverte ne doit pas retenir la commande.
  .finally(() => setTimeout(() => process.exit(), 200));
