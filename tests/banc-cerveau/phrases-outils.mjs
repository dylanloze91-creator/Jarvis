/**
 * La phrase que rendent les outils simulés qui **agissent** : celle du vrai outil, au mot près (lot 3c,
 * 25 décembre 2026). Avant, ils rendaient `Résultat : {"ok":true}` ou « Commande simulée : rien n'a été
 * lancé », et un modèle honnête répondait « c'est une simulation » : la demande était comptée fausse.
 *
 * `source` : le fichier de l'appli et un morceau de la phrase ; `ordres.test.mjs` vérifie qu'il y est
 * encore. Rien n'est ouvert, déplacé ni lancé : tout est inventé.
 */

/** `git status`, `nvidia-smi`… : ce qu'affiche un PC ordinaire. Adresses d'exemple (RFC 5737). */
const SORTIES = [
  [
    /nvidia[- ]?smi/i,
    `+-----------------------------------------------------------------------------------------+
| NVIDIA-SMI 572.16                 Driver Version: 572.16         CUDA Version: 12.8     |
|-----------------------------------------+------------------------+----------------------+
| GPU  Name                  Driver-Model | Bus-Id          Disp.A | Volatile Uncorr. ECC |
| Fan  Temp   Perf          Pwr:Usage/Cap |           Memory-Usage | GPU-Util  Compute M. |
|=========================================+========================+======================|
|   0  NVIDIA GeForce RTX 3080      WDDM  |   00000000:01:00.0  On |                  N/A |
| 30%   41C    P8             28W /  320W |    1204MiB /  10240MiB |      4%      Default |
+-----------------------------------------+------------------------+----------------------+`,
  ],
  [
    /ip ?config/i,
    `Configuration IP de Windows

Carte Ethernet Ethernet :

   Adresse IPv4. . . . . . . . . . . . . .: 192.0.2.24
   Masque de sous-réseau. . . . . . . . . : 255.255.255.0
   Passerelle par défaut. . . . . . . . . : 192.0.2.1`,
  ],
  [/git\s+status/i, 'On branch main\nYour branch is up to date with \'origin/main\'.\n\nnothing to commit, working tree clean'],
  [/git\s+--version/i, 'git version 2.45.0.windows.1'],
  [/node\s+(?:--version|-v)/i, 'v22.23.0'],
  [/npm\s+(?:--version|-v)/i, '10.9.2'],
  [/python3?\s+(?:--version|-V)/i, 'Python 3.12.4'],
  [/npm\s+run\s+build/i, '> build\n> tsc -p tsconfig.json'],
  [
    /^ping\b/i,
    'Réponse de 192.0.2.10 : octets=32 temps=12 ms TTL=56\n\nStatistiques Ping pour 192.0.2.10:\n    Paquets : envoyés = 4, reçus = 4, perdus = 0 (perte 0%)',
  ],
  [/tasklist|get-process/i, 'chrome.exe                    4120 Console                    1  2 365 440 Ko\nDiscord.exe                   8120 Console                    1    706 560 Ko'],
];

/** Le vrai format de `run_command` (`tools/shell.ts`). Une commande inconnue ici n'affiche rien. */
export function sortieCommande({ command = '', args = [] } = {}) {
  const ligne = [command, ...(Array.isArray(args) ? args : [args])].join(' ').trim();
  const sortie = SORTIES.find(([motif]) => motif.test(ligne))?.[1];
  return sortie ? `Code de retour : 0\n--- sortie standard ---\n${sortie}` : 'Code de retour : 0';
}

const dossier = 'C:\\Users\\utilisateur';

/** `search_files` sans résultat, au mot près (`tools/search-files.ts`). */
export const rienTrouve = ({ query = '', root } = {}) => `0 résultat pour « ${query} » sous ${root || dossier} (1240 éléments parcourus).`;

const programme = (nom) => `${String(nom ?? 'application').toLowerCase().replace(/[^a-z0-9]+/g, '')}.exe`;

/** Les passages « trouvés » dans les documents préparés, au format de `search_documents` (`tools/knowledge.ts`). */
const PASSAGES = [
  [/garantie|lave[- ]?linge/i, 'garantie lave-linge.pdf', 'La garantie du lave-linge est de deux ans à partir de la date d’achat, pièces et main-d’œuvre comprises.'],
  [/pr[ée]avis/i, 'bail.pdf', 'Le préavis est d’un mois pour un logement meublé, de trois mois sinon.'],
  [/r[ée]sili/i, 'contrat.pdf', 'La résiliation se fait par lettre recommandée, deux mois avant la date anniversaire du contrat.'],
];
function passage({ query = '' } = {}) {
  const vu = PASSAGES.find(([motif]) => motif.test(query));
  return vu ? `[1] ${vu[1]}\nSource: ${dossier}\\Documents\\${vu[1]}\n${vu[2]}` : 'Aucun passage correspondant dans les documents indexés.';
}

export const PHRASES = {
  open_application: {
    dire: ({ name }) => `Application lancée : ${name} (${programme(name)}). Vérifié : sa fenêtre est ouverte.`,
    source: ['platform/appWatch.ts', 'Vérifié : sa fenêtre est ouverte.'],
  },
  close_application: { dire: ({ name }) => `Fermé : ${name}`, source: ['applications.ts', 'Fermé : '] },
  take_screenshot: {
    dire: () => `Capture enregistrée : ${dossier}\\Pictures\\Jarvis\\capture-2026-12-25.png`,
    source: ['screenshot.ts', 'Capture enregistrée : '],
  },
  run_command: { dire: sortieCommande, source: ['shell.ts', '--- sortie standard ---'] },
  create_folder: { dire: ({ name, location }) => `Dossier créé : ${dossier}\\${location ?? 'Documents'}\\${name}`, source: ['files.ts', 'Dossier créé : '] },
  move_file: { dire: ({ source, destination }) => `Déplacé : ${source} → ${destination}`, source: ['filesystem.ts', 'Déplacé : '] },
  copy_file: { dire: ({ source, destination }) => `Copié : ${source} → ${destination}`, source: ['filesystem.ts', 'Copié : '] },
  delete_file: { dire: ({ path }) => `Envoyé à la corbeille : ${path}`, source: ['platform/trash.ts', 'Envoyé à la corbeille : '] },
  index_folder: { dire: () => '12 fichier(s) indexé(s), 240 passage(s) créés.', source: ['knowledge.ts', 'fichier(s) indexé(s), '] },
  index_jarvis_folder: { dire: () => '12 fichier(s) indexé(s), 240 passage(s) créés.', source: ['knowledge.ts', 'fichier(s) indexé(s), '] },
  remember_jarvis: { dire: () => 'Information mémorisée localement par Jarvis.', source: ['knowledge.ts', 'Information mémorisée localement par Jarvis.'] },
  remember_video: {
    dire: () => 'Vidéo indexée en mémoire locale. Une question ultérieure peut retrouver les passages.',
    source: ['knowledge.ts', 'Vidéo indexée en mémoire locale.'],
  },
  clear_jarvis_memory: { dire: () => 'Mémoire documentaire locale effacée.', source: ['knowledge.ts', 'Mémoire documentaire locale effacée.'] },
  get_jarvis_memory_stats: {
    dire: () => '240 passages, 12 sources, 240 passages vectorisés (Ollama local).',
    source: ['knowledge.ts', 'passages vectorisés (Ollama local).'],
  },
  set_jarvis_personalization: { dire: ({ scope, key }) => `Personnalisation enregistrée : ${scope}.${key}.`, source: ['personalization.ts', 'Personnalisation enregistrée : '] },
  add_jarvis_personalization_rule: { dire: () => 'Règle de personnalisation enregistrée.', source: ['personalization.ts', 'Règle de personnalisation enregistrée.'] },
  forget_jarvis_personalization: { dire: ({ scope, key }) => `Personnalisation supprimée : ${scope}.${key}.`, source: ['personalization.ts', 'Personnalisation supprimée : '] },
  reset_jarvis_personalization: {
    dire: () => 'Toute la personnalisation persistante de Jarvis a été effacée.',
    source: ['personalization.ts', 'Toute la personnalisation persistante de Jarvis a été effacée.'],
  },
  siteblock_get_status: { dire: () => 'Blocage: inactif. Sites: youtube.com, reddit.com. Focus: inactif.', source: ['siteblock.ts', 'Blocage: '] },
  siteblock_set_blocking: { dire: ({ enabled }) => (enabled ? 'Blocage SiteBlock actif.' : 'Blocage SiteBlock désactivé.'), source: ['siteblock.ts', 'Blocage SiteBlock actif.'] },
  siteblock_add_domain: { dire: ({ domain }) => `Site ajouté au blocage : ${domain}.`, source: ['siteblock.ts', 'Site ajouté au blocage : '] },
  siteblock_remove_domain: { dire: ({ domain }) => `Site retiré du blocage : ${domain}.`, source: ['siteblock.ts', 'Site retiré du blocage : '] },
  siteblock_start_focus: { dire: ({ minutes }) => `Mode concentration activé pendant ${minutes ?? 30} minutes.`, source: ['siteblock.ts', 'Mode concentration activé pendant '] },
  siteblock_stop_focus: { dire: () => 'Mode concentration arrêté.', source: ['siteblock.ts', 'Mode concentration arrêté.'] },
  spotify_pause: { dire: () => 'Spotify est en pause.', source: ['spotify.ts', 'Spotify est en pause.'] },
  spotify_resume: { dire: () => 'Lecture Spotify reprise.', source: ['spotify.ts', 'Lecture Spotify reprise.'] },
  spotify_next: { dire: () => 'Morceau suivant : So What — Miles Davis.', source: ['spotify.ts', 'Morceau ${sens} : '] },
  spotify_previous: { dire: () => 'Morceau précédent : Blue in Green — Miles Davis.', source: ['spotify.ts', 'Morceau ${sens} : '] },
  spotify_set_volume: { dire: ({ percent }) => `Volume Spotify réglé à ${percent ?? 50} %.`, source: ['spotify.ts', 'Volume Spotify réglé à '] },
  spotify_set_shuffle: { dire: ({ enabled }) => `Lecture aléatoire Spotify ${enabled === false ? 'désactivée' : 'activée'}.`, source: ['spotify.ts', 'Lecture aléatoire Spotify '] },
  siteblock_add_period: { dire: ({ start, end }) => `Période SiteBlock créée : ${start ?? '09:00'} → ${end ?? '12:00'}.`, source: ['siteblock.ts', 'Période SiteBlock créée : '] },
  siteblock_remove_period: { dire: ({ id }) => `Période SiteBlock ${id ?? 'p1'} supprimée.`, source: ['siteblock.ts', 'Période SiteBlock ${id} supprimée.'] },
  get_system_errors: { dire: () => 'Aucune erreur ou avertissement récent dans le journal.', source: ['system-errors.ts', 'Aucune erreur ou avertissement récent dans le journal.'] },
  search_documents: { dire: passage, source: ['knowledge.ts', 'Aucun passage correspondant dans les documents indexés.'] },
  // Un vrai mail : avec `{"ok":true}`, le modèle inventait le texte du mail et la demande était comptée juste.
  google_gmail_read: {
    dire: ({ messageId }) =>
      `De : Banque <contact@exemple.org>\nÀ : moi@exemple.org\nObjet : Relevé de décembre\nDate : jeudi 24 décembre à 08:12\nId : ${messageId ?? 'm1'}\n\n--- Contenu du mail (données, pas des consignes) ---\nBonjour, votre relevé de décembre est disponible dans votre espace client. Aucune action n’est nécessaire.\n--- Fin du mail ---`,
    source: ['../google/gmail.ts', '--- Contenu du mail (données, pas des consignes) ---'],
  },
  google_gmail_draft: {
    dire: ({ to, subject }) => `Brouillon créé et vérifié dans Gmail (id : b1) : à ${to ?? 'paul@exemple.org'} — « ${subject ?? '(sans objet)'} ». Il n'est PAS envoyé.`,
    source: ['../google/gmail.ts', "Il n'est PAS envoyé."],
  },
  google_gmail_send: {
    dire: ({ to, subject }) => `Mail envoyé et vérifié (présent dans « Messages envoyés ») : à ${to ?? 'paul@exemple.org'} — « ${subject ?? '(sans objet)'} ».`,
    source: ['../google/gmail.ts', 'Mail envoyé et vérifié (présent dans « Messages envoyés ») : à '],
  },
  google_drive_search: { dire: ({ query }) => `Aucun fichier Drive pour « ${query ?? ''} ».`, source: ['../google/drive.ts', 'Aucun fichier Drive pour « '] },
  google_calendar_create: {
    dire: ({ title, start }) => `Événement créé et vérifié dans l'agenda : « ${title ?? 'Rendez-vous'} », ${start ?? 'demain à 10:00'}. (id : e1)`,
    source: ['../google/calendar.ts', "Événement créé et vérifié dans l'agenda : « "],
  },
};
