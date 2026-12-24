/**
 * Outils simulés du banc : mêmes noms et mêmes schémas que les vrais outils de Jarvis
 * (`outils.json`, copié du catalogue figé `__golden__/chat-0.4.22` plus Google et l'heure),
 * mais rien n'est exécuté sur le PC : chaque outil renvoie une réponse plausible et fixe.
 * `"equipes": true` : un outil réservé aux équipes (lot 3a), jamais montré au chat sans chef d'orchestre.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resultatEquipe } from './outils-equipes.mjs';
import { pannesDe } from './pannes.mjs';
import { resultatQuotidien } from './quotidien.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const CATALOG = JSON.parse(readFileSync(join(here, 'outils.json'), 'utf8'));

const PROCESSES = [
  { name: 'chrome.exe', pid: 4120, memoryMb: 2310 },
  { name: 'Discord.exe', pid: 8120, memoryMb: 690 },
  { name: 'Spotify.exe', pid: 9001, memoryMb: 410 },
];

/** Réponse fixe d'un outil simulé, d'après son nom et ses arguments. */
export function simulatedResult(name, args = {}) {
  const query = String(args.query ?? args.name ?? args.path ?? '').toLowerCase();
  switch (name) {
    case 'get_system_info':
      return { cpu: 'Intel i7-9700KF', ramTotalGb: 64, ramUsedGb: 22.4, gpus: ['RTX 3080 10 Go', 'RTX 2060 6 Go'] };
    case 'list_processes':
      return { processes: PROCESSES };
    case 'get_active_window':
      return { title: 'Jarvis', process: 'Jarvis.exe' };
    case 'open_application':
      return { ok: true, opened: args.name ?? 'application' };
    case 'close_application':
      return { ok: true, closed: args.name ?? 'application' };
    case 'take_screenshot':
      return { ok: true, path: 'C:\\Users\\utilisateur\\Pictures\\Jarvis\\capture.png' };
    case 'get_current_time':
      return { iso: new Date().toISOString() };
    case 'search_files':
    case 'search_documents': {
      if (query.includes('budget')) return { results: [{ path: 'C:\\Users\\utilisateur\\Documents\\budget-2026.xlsx' }] };
      if (query.includes('rover')) return { results: [{ path: 'C:\\Users\\utilisateur\\Documents\\Rover', type: 'dossier' }] };
      if (query.includes('cv')) return { results: [{ path: 'C:\\Users\\utilisateur\\Documents\\CV-Dylan.pdf' }] };
      return { results: [{ path: `C:\\Users\\utilisateur\\Documents\\${query || 'fichier'}.pdf` }] };
    }
    case 'read_file':
    case 'read_document':
      return { content: 'Budget décembre : loyer 750 €, courses 320 €, électricité 85 €, total 1 155 €.' };
    case 'create_folder':
    case 'copy_file':
    case 'move_file':
    case 'index_folder':
      return { ok: true };
    case 'delete_file':
      return { ok: true, recycleBin: true };
    case 'web_search':
    case 'web_research':
      return {
        results: [
          {
            title: 'Météo Lyon demain',
            url: 'https://meteo.example/lyon',
            snippet: 'Demain : pluie l’après-midi, 9 °C, 80 % de risque de pluie.',
          },
          { title: 'SpaceX : actualité', url: 'https://news.example/spacex', snippet: 'Nouveau lancement de Starship prévu.' },
        ],
      };
    case 'fetch_page':
      return { text: 'Page lue : pluie probable demain après-midi.' };
    case 'get_stock_quote':
      return { quotes: [{ symbol: 'NVDA', price: 187.4, currency: 'USD', change: '+1,2 %' }] };
    case 'youtube_transcript':
      return { summary: 'La vidéo est un clip musical (Rick Astley, Never Gonna Give You Up).' };
    case 'spotify_play':
      return { ok: true, playing: { title: 'Take Five', artist: 'Dave Brubeck' } };
    case 'spotify_current_track':
      return { title: 'Take Five', artist: 'Dave Brubeck', isPlaying: true };
    case 'google_calendar_list':
      return { events: [{ title: 'Dentiste', start: '10:00' }, { title: 'Appel avec Julie', start: '15:30' }] };
    case 'google_gmail_search':
      return { messages: [{ id: 'm1', from: 'Banque', subject: 'Relevé de décembre', unread: true }] };
    case 'get_jarvis_personalization':
      return { name: 'Dylan', rules: ['réponses courtes'] };
    case 'search_jarvis_memory':
      return { results: [{ text: 'Dylan construit un robot, Jarvis Rover.' }] };
    // Mission « outils manquants » (24 décembre 2026) : les outils que les équipes atteignent par
    // leurs outils regroupés (memoire_*, mes_preferences, dossier_indexer) et la commande.
    case 'get_jarvis_memory_stats':
      return { documents: 12, passages: 240, souvenirs: 34 };
    case 'remember_jarvis':
    case 'remember_video':
      return { ok: true, saved: true };
    case 'index_jarvis_folder':
      return { ok: true };
    case 'run_command':
      return { exitCode: 0, stdout: 'Commande simulée : rien n’a été lancé sur le PC.' };
    default:
      if (name.startsWith('taches_') || name.startsWith('rappels_') || name.startsWith('carnet_')) return resultatQuotidien(name, args) ?? { ok: true };
      if (name.startsWith('spotify_') || name.startsWith('siteblock_') || name.startsWith('google_')) return { ok: true };
      return resultatEquipe(name, args) ?? { ok: true };
  }
}

/** Phrase renvoyée au modèle, comme les vrais outils (une phrase française, puis les données). */
export function simulatedSentence(name, data) {
  if (name === 'spotify_play') return 'Lecture lancée : Take Five, Dave Brubeck.';
  if (name === 'spotify_pause') return 'Musique en pause.';
  if (name === 'spotify_resume') return 'Lecture reprise.';
  if (name === 'spotify_next') return 'Morceau suivant.';
  if (name === 'spotify_set_volume') return 'Volume réglé.';
  // Listes de choses à faire, rappels, carnet de notes : la phrase de l'outil, telle quelle.
  if (typeof data === 'string') return data;
  return `Résultat : ${JSON.stringify(data)}`;
}

/**
 * Outils au format de `@jarvis/core` (`RegisteredTool`), tous « safe » : aucune carte de confirmation.
 * `pannes` : les pannes de la demande (`pannes.mjs`). L'outil en panne échoue comme le vrai, avec sa
 * phrase et son issue, et garde sa carte (le banc l'accepte) : une action acceptée n'est jamais refaite.
 */
export function simulatedTools(core, calls, { pannes = [] } = {}) {
  const panne = pannesDe(pannes);
  const manager = new core.ToolManager();
  for (const entry of CATALOG) {
    manager.register({
      name: entry.name,
      description: entry.description,
      ...(entry.equipes ? { teamsOnly: true } : {}),
      risk: panne.carte(entry.name) ? 'confirm' : 'safe',
      forceConfirm: panne.carte(entry.name),
      isDestructive: () => false,
      jsonSchema: entry.parameters,
      summarize: () => entry.name,
      describeCommand: () => undefined,
      // Comme le vrai outil : un nom de site inventé est refusé avant la carte, et la question est posée.
      ...(/^siteblock_(?:add|remove)_domain$/.test(entry.name)
        ? {
            precheck: async (input) => {
              const question = core.siteAddressQuestion(String(input?.domain ?? ''), entry.name === 'siteblock_add_domain' ? 'bloquer' : 'débloquer');
              return question ? { ok: false, outcome: 'definitive', content: 'Échec : ce n’est pas une adresse de site. Rien n’a été changé.', ask: { question } } : null;
            },
          }
        : {}),
      run: async (input) => {
        const rate = panne.essayer(entry.name, input ?? {});
        calls.push({ name: entry.name, arguments: input ?? {}, ...(rate ? { panne: rate.id } : {}) });
        if (rate) return rate.question ? { ...rate.resultat, ask: rate.question(core, input ?? {}) } : rate.resultat;
        const data = simulatedResult(entry.name, input ?? {});
        return { ok: true, content: simulatedSentence(entry.name, data), data };
      },
    });
  }
  // Outil interne du vrai Jarvis (`apps/desktop/src/main/tools/web.ts`) : jamais montré au modèle,
  // appelé par Jarvis lui-même avant le modèle pour la météo et l'actualité (`detectCurrentInfoIntent`).
  // Ajouté le 21 décembre 2026 : sans lui, le banc comptait faux les questions de météo.
  manager.register({
    name: 'web_search_current',
    internal: true,
    description: 'Recherche d’actualité faite par Jarvis avant de répondre (simulée).',
    risk: 'safe',
    forceConfirm: false,
    isDestructive: () => false,
    jsonSchema: { type: 'object', properties: {} },
    summarize: () => 'web_search_current',
    describeCommand: () => undefined,
    run: async (input) => {
      calls.push({ name: 'web_search_current', arguments: input ?? {} });
      const place = String(input?.city ?? 'Domicile');
      const data = {
        searchedAt: new Date().toISOString(),
        question: String(input?.question ?? ''),
        query: String(input?.query ?? ''),
        newsQuery: String(input?.newsQuery ?? ''),
        sources: [
          {
            index: 1,
            title: `Météo ${place}`,
            url: 'https://open-meteo.example/',
            snippet: `${place} : demain pluie l’après-midi, 9 °C, 80 % de risque de pluie. Aujourd’hui : nuageux, 7 °C.`,
            domain: 'open-meteo.com',
            providerId: 'open-meteo',
            providerLabel: 'Open-Meteo',
            kind: 'weather',
          },
        ],
        attempts: [{ providerId: 'open-meteo', ok: true }],
        providersUsed: ['open-meteo'],
      };
      return { ok: true, content: `[1] Météo ${place} (Open-Meteo) : ${data.sources[0].snippet}`, data };
    },
  });
  return manager;
}
