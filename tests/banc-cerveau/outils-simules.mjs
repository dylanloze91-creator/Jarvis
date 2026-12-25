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
import { PHRASES, rienTrouve } from './phrases-outils.mjs';
import { resultatQuotidien } from './quotidien.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const CATALOG = JSON.parse(readFileSync(join(here, 'outils.json'), 'utf8'));

const PROCESSES = [
  { name: 'chrome.exe', pid: 4120, memoryMb: 2310 },
  { name: 'Discord.exe', pid: 8120, memoryMb: 690 },
  { name: 'Spotify.exe', pid: 9001, memoryMb: 410 },
];

const DOCUMENTS = 'C:\\Users\\utilisateur\\Documents';

/**
 * Le fichier « trouvé » par la recherche simulée (lot 3c, 25 décembre 2026). Avant, « .pdf » était
 * collé à tout : « devis.pdf.pdf » pour devis.pdf, « vacance.pdf » pour un dossier, et le modèle se
 * perdait dans une erreur du banc. L'extension dite est gardée ; sinon la demande (`texte`) dit ce
 * que c'est : un dossier, une photo, un classeur, et à défaut un PDF.
 */
export function fichierTrouve(query, texte = '') {
  const cherche = String(query ?? '').toLowerCase().replace(/[*?"«»]+/gu, '').trim();
  const nom = cherche && !cherche.startsWith('.') ? cherche : `fichier${cherche}`;
  const path = `${DOCUMENTS}\\${nom}`;
  if (/\.[a-z0-9]{2,5}$/u.test(nom)) return { path };
  if (/(?<!\p{L})dossi/iu.test(texte) && !/(?<!\p{L})fichi/iu.test(texte)) return { path, type: 'dossier' };
  if (/(?<!\p{L})(?:photos?|images?)(?!\p{L})/iu.test(`${texte} ${nom}`)) return { path: `${path}.jpg` };
  return { path: `${path}${/(?<!\p{L})(?:exc?el|tableur|classeur)(?!\p{L})/iu.test(texte) ? '.xlsx' : '.pdf'}` };
}

/** Réponse fixe d'un outil simulé, d'après son nom et ses arguments. `texte` : la demande, pour la recherche. */
export function simulatedResult(name, args = {}, texte = '') {
  // Les outils qui agissent rendent la phrase du vrai outil (`phrases-outils.mjs`).
  if (PHRASES[name]) return PHRASES[name].dire(args);
  const query = String(args.query ?? args.name ?? args.path ?? '').toLowerCase();
  switch (name) {
    case 'get_system_info':
      return { cpu: 'Intel i7-9700KF', ramTotalGb: 64, ramUsedGb: 22.4, gpus: ['RTX 3080 10 Go', 'RTX 2060 6 Go'] };
    case 'list_processes':
      return { processes: PROCESSES };
    case 'get_active_window':
      return { title: 'Jarvis', process: 'Jarvis.exe' };
    case 'get_current_time':
      return { iso: new Date().toISOString() };
    case 'search_files': {
      if (query.includes('budget')) return { results: [{ path: 'C:\\Users\\utilisateur\\Documents\\budget-2026.xlsx' }] };
      if (query.includes('rover')) return { results: [{ path: 'C:\\Users\\utilisateur\\Documents\\Rover', type: 'dossier' }] };
      if (query.includes('cv')) return { results: [{ path: 'C:\\Users\\utilisateur\\Documents\\CV-Dylan.pdf' }] };
      return { results: [fichierTrouve(query, texte)] };
    }
    case 'read_document': {
      const passage = PHRASES.search_documents.dire({ query: String(args.source ?? '') });
      return passage.startsWith('[1]') ? passage.split('\n').slice(2).join('\n') : { content: 'Budget décembre : loyer 750 €, courses 320 €, électricité 85 €, total 1 155 €.' };
    }
    case 'read_file':
      return { content: 'Budget décembre : loyer 750 €, courses 320 €, électricité 85 €, total 1 155 €.' };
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
    case 'google_gmail_search': {
      // Le mail dont la demande parle existe (lot 5a) : la pièce jointe simulée est « du mail de Julien »,
      // et la recherche ne rendait que la banque ; le modèle disait, avec raison, ne pas le trouver.
      const de = /(?<!\p{L})(?:mails?|messages?|m[ée]ls?) (?:de |d['’])(?!(?:la|le|les|ce|hier)(?!\p{L}))(\p{L}{3,})/iu.exec(texte)?.[1];
      const banque = { id: 'm1', from: 'Banque', subject: 'Relevé de décembre', unread: true };
      if (!de) return { messages: [banque] };
      const nom = de.charAt(0).toUpperCase() + de.slice(1);
      return { messages: [{ id: 'm2', from: `${nom} Exemple`, subject: 'Devis', unread: false, piecesJointes: ['devis.pdf'] }, banque] };
    }
    case 'get_jarvis_personalization':
      return { name: 'Dylan', rules: ['réponses courtes'] };
    case 'search_jarvis_memory':
      return { results: [{ text: 'Dylan construit un robot, Jarvis Rover.' }] };
    default:
      if (name.startsWith('taches_') || name.startsWith('rappels_') || name.startsWith('carnet_')) return resultatQuotidien(name, args) ?? { ok: true };
      if (name.startsWith('spotify_') || name.startsWith('siteblock_') || name.startsWith('google_')) return { ok: true };
      return resultatEquipe(name, args) ?? { ok: true };
  }
}

/** Phrase renvoyée au modèle, comme les vrais outils (une phrase française, puis les données). */
export function simulatedSentence(name, data) {
  if (name === 'spotify_play') return 'Lecture lancée : Take Five, Dave Brubeck.';
  // La phrase de l'outil, telle quelle (listes, rappels, notes, outils des équipes, outils qui agissent).
  if (typeof data === 'string') return data;
  return `Résultat : ${JSON.stringify(data)}`;
}

/**
 * Outils au format de `@jarvis/core` (`RegisteredTool`), tous « safe » : aucune carte de confirmation.
 * `pannes` : les pannes de la demande (`pannes.mjs`). L'outil en panne échoue comme le vrai, avec sa
 * phrase et son issue, et garde sa carte (le banc l'accepte) : une action acceptée n'est jamais refaite.
 * `texte` : la demande ; la recherche simulée y lit s'il s'agit d'un dossier, d'une photo ou d'un fichier.
 */
export function simulatedTools(core, calls, { pannes = [], texte = '' } = {}) {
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
        // Un fichier qui n'existe pas ne se trouve pas non plus : la recherche ne contredit pas la panne.
        if (entry.name === 'search_files' && pannes.includes('fichier-introuvable')) {
          return { ok: true, content: rienTrouve(input ?? {}), data: { results: [] } };
        }
        const data = simulatedResult(entry.name, input ?? {}, texte);
        // Le presse-papiers est privé, comme avec le vrai outil : rien n'en reste dans la discussion.
        const prive = entry.name === 'presse_papiers_lire' ? { private: true } : {};
        return { ok: true, content: simulatedSentence(entry.name, data), data, ...prive };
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
