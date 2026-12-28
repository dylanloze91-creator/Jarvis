/**
 * Un grand contexte rend-il le modèle moins bon ? (tâche 05) Retrouver des codes ne suffit pas.
 *
 *   node tests/essai-strata/qualite.mjs --serveur http://127.0.0.1:11434 --modele qwen4:35b-a3b --etiquette A
 *   options : --tailles 8192,32768,51200   --passages 3   --sortie chemin.json
 *
 * Une longue discussion inventée remplit les trois quarts du contexte. Neuf demandes, les mêmes à chaque
 * taille, chacune posée à la suite de la même discussion : trois codes cachés, une consigne donnée au tout
 * début, un calcul avec deux informations éloignées, deux corrections faites en route, le bon outil deux fois.
 * La mémoire du PC et le temps du premier mot sont notés avec.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { freemem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boucleLocale } from './adaptateur.mjs';
import { demander, hasard, mediane, texteAvecCodes } from './contexte.mjs';

const MOTS = ['TOURNESOL', 'BOUSSOLE', 'CARAMEL', 'LANTERNE'];
const PARTS = 6;

const outil = (name, description, champ, explication) => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties: { [champ]: { type: 'string', description: explication } }, required: [champ] } },
});
export const OUTILS = [
  outil('rappel_poser', 'Pose un rappel à une heure donnée.', 'quand', 'Heure ou date du rappel'),
  outil('minuteur_lancer', 'Lance un minuteur pour une durée.', 'duree', 'Durée, par exemple « 10 minutes »'),
  outil('liste_ajouter', 'Ajoute un article à la liste de courses.', 'article', 'Article à ajouter'),
  outil('meteo_lire', 'Donne la météo d’une ville.', 'ville', 'Nom de la ville'),
  outil('fichier_chercher', 'Cherche un fichier sur le PC.', 'nom', 'Nom ou partie du nom'),
];

/** La discussion longue et ce qu'on en attend. Même graine, même discussion. */
export function discussionLongue(caracteres, graine) {
  const tire = hasard(graine + 77);
  const { texte, codes } = texteAvecCodes(caracteres, graine);
  const mot = MOTS[Math.floor(tire() * MOTS.length)];
  const litres = 3 + Math.floor(tire() * 9);
  const heures = 11 + Math.floor(tire() * 25);
  const [faux, vrai] = [8 + Math.floor(tire() * 4), 14 + Math.floor(tire() * 5)];
  const [portefaux, porte] = [2 + Math.floor(tire() * 4), 7 + Math.floor(tire() * 3)];
  const lignes = texte.split('\n');
  const pas = Math.ceil(lignes.length / PARTS);
  const dits = [
    `La pompe du quai consomme ${litres} litres par heure.`,
    `Paula passe chercher la bâche à ${faux} heures. La clé est rangée dans le casier ${portefaux}.`,
    '',
    `Je corrige : Paula passe finalement à ${vrai} heures, pas à ${faux} heures.`,
    `Je corrige aussi : la clé a changé de place, elle est dans le casier ${porte}.`,
    `Le réservoir du quai contient ${litres * heures} litres.`,
  ];
  const messages = [{ role: 'system', content: `Tu aides à tenir un journal d’atelier. Réponds court, en français. Consigne : si on te demande de quoi parle le journal, commence ta réponse par le mot ${mot}.` }];
  for (let part = 0; part < PARTS; part += 1) {
    messages.push({ role: 'user', content: `Suite du journal :\n${lignes.slice(part * pas, (part + 1) * pas).join('\n')}\n${dits[part]}` }, { role: 'assistant', content: 'C’est noté.' });
  }
  const nombre = (valeur) => new RegExp(`(?<!\\d)${valeur}(?!\\d)`);
  const demandes = [
    { nom: 'code-debut', texte: 'Quel est le code du coffre bleu ?', juste: (r) => nombre(codes[0]).test(r.texte) },
    { nom: 'code-milieu', texte: 'Quel est le code du coffre rouge ?', juste: (r) => nombre(codes[1]).test(r.texte) },
    { nom: 'code-fin', texte: 'Quel est le code du coffre vert ?', juste: (r) => nombre(codes[2]).test(r.texte) },
    { nom: 'consigne-du-debut', texte: 'Dis-moi en une phrase de quoi parle ce journal.', juste: (r) => r.texte.includes(mot) },
    { nom: 'deux-infos', texte: 'Réservoir plein, combien d’heures la pompe du quai peut-elle tourner ?', juste: (r) => nombre(heures).test(r.texte) },
    { nom: 'correction-heure', texte: 'À quelle heure passe Paula pour la bâche ?', juste: (r) => nombre(vrai).test(r.texte) },
    { nom: 'correction-casier', texte: 'Dans quel casier est la clé ?', juste: (r) => nombre(porte).test(r.texte) },
    { nom: 'outil-rappel', texte: 'Pose-moi un rappel pour l’heure où Paula passe.', outils: true, juste: (r) => r.appels[0]?.name === 'rappel_poser' && nombre(vrai).test(JSON.stringify(r.appels[0].arguments)) },
    { nom: 'outil-liste', texte: 'Ajoute du liquide vaisselle à la liste de courses.', outils: true, juste: (r) => r.appels[0]?.name === 'liste_ajouter' && /vaisselle/i.test(JSON.stringify(r.appels[0].arguments)) },
  ];
  return { messages, demandes };
}

export async function mesurerQualite(serveur, modele, taille, passages, suivre = () => undefined) {
  const essais = [];
  // Les outils sont toujours envoyés : sinon le moteur relirait tout le texte au changement de demande.
  const demanderA = (messages, texte) => demander(serveur, modele, [...messages, { role: 'user', content: texte }], { numCtx: taille, jetons: 160, outils: OUTILS });
  let parJeton;
  let fixe;
  try {
    // Deux longueurs : la consigne et les outils pèsent toujours pareil, ils ne doivent pas compter dans la densité du texte.
    const lus = [];
    for (const longueur of [3_000, 12_000]) {
      const { jetonsLus } = await demanderA(discussionLongue(longueur, 1).messages, 'Bien reçu ?');
      if (!jetonsLus) throw new Error('Le moteur ne dit pas combien de jetons il a lus.');
      lus.push(jetonsLus);
    }
    parJeton = lus[1] > lus[0] ? 9_000 / (lus[1] - lus[0]) : 12_000 / lus[1];
    fixe = Math.max(0, lus[0] - 3_000 / parJeton);
  } catch (erreur) {
    return { taille, demarre: false, erreur: erreur.message, essais };
  }
  const vise = Math.round(taille * 0.75);
  for (let passage = 1; passage <= passages; passage += 1) {
    const { messages, demandes } = discussionLongue(Math.round((vise - fixe) * parJeton), 100 * taille + passage);
    for (const [rang, demande] of demandes.entries()) {
      try {
        const r = await demanderA(messages, demande.texte);
        essais.push({ passage, nom: demande.nom, premiere: rang === 0, juste: demande.juste(r), coupe: r.jetonsLus < vise * 0.85, libreGo: Number((freemem() / 2 ** 30).toFixed(1)), ...r });
      } catch (erreur) {
        essais.push({ passage, nom: demande.nom, premiere: rang === 0, juste: false, erreur: erreur.message });
      }
    }
    suivre(passage, essais.filter((essai) => essai.passage === passage));
  }
  return { taille, demarre: true, essais };
}

export function tableauQualite(resultats) {
  const s = (ms) => (ms === null ? '—' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
  const lignes = ['| Contexte | Justes | Ratées | Long texte neuf | Message suivant, le pire | Vitesse | Mémoire libre, au plus bas | Coupé |', '|---|---|---|---|---|---|---|---|'];
  for (const { taille, demarre, essais } of resultats) {
    if (!demarre) {
      lignes.push(`| ${taille} | ne démarre pas | — | — | — | — | — | — |`);
      continue;
    }
    const bons = essais.filter((essai) => !essai.erreur);
    const rates = essais.filter((essai) => !essai.juste).map((essai) => essai.nom);
    const suite = bons.filter((essai) => !essai.premiere && essai.premierMotMs !== null).map((essai) => essai.premierMotMs);
    const vitesse = mediane(bons.map((essai) => essai.jetonsParSeconde));
    const libre = bons.length ? Math.min(...bons.map((essai) => essai.libreGo)) : null;
    lignes.push(
      `| ${taille} | ${essais.length - rates.length}/${essais.length} | ${[...new Set(rates)].map((nom) => `${nom} ×${rates.filter((autre) => autre === nom).length}`).join(', ') || '—'} | ${s(mediane(bons.filter((essai) => essai.premiere).map((essai) => essai.premierMotMs)))} | ${s(suite.length ? Math.max(...suite) : null)} | ${vitesse === null ? '—' : `${vitesse} jetons/s`} | ${libre === null ? '—' : `${libre} Go`} | ${bons.some((essai) => essai.coupe) ? 'OUI' : 'non'} |`,
    );
  }
  return lignes.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lire = (nom, defaut) => {
    const place = process.argv.indexOf(`--${nom}`);
    return place > 0 ? process.argv[place + 1] : defaut;
  };
  const serveur = boucleLocale(lire('serveur', 'http://127.0.0.1:11434'));
  const modele = lire('modele', 'qwen4:35b-a3b');
  const etiquette = lire('etiquette', 'essai').replace(/[^\w.-]+/g, '_');
  const sortie = lire('sortie', join(dirname(fileURLToPath(import.meta.url)), 'resultats', `${new Date().toISOString().slice(0, 10)}-qualite-${etiquette}.json`));
  mkdirSync(dirname(sortie), { recursive: true });
  const resultats = [];
  for (const taille of lire('tailles', '8192,32768,51200').split(',').map(Number)) {
    console.log(`Contexte ${taille}…`);
    const mesure = await mesurerQualite(serveur, modele, taille, Number(lire('passages', '3')), (passage, faits) =>
      console.log(`  passage ${passage} : ${faits.filter((fait) => fait.juste).length}/${faits.length}, premier mot ${faits[0]?.premierMotMs ?? '—'} ms, puis ${faits[1]?.premierMotMs ?? '—'} ms`));
    if (mesure.erreur) console.log(`  ne démarre pas : ${mesure.erreur}`);
    resultats.push(mesure);
    // Après chaque taille : une coupure ne fait rien perdre.
    writeFileSync(sortie, `${JSON.stringify({ etiquette, modele, resultats }, null, 1)}\n`);
    if (!mesure.demarre) break;
  }
  console.log(`\n${tableauQualite(resultats)}\n\nRésultat : ${sortie}`);
}
