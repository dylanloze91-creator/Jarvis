/**
 * Outils de l'équipe Internet (24 décembre 2026, outils manquants, lot 3a) : ouvrir une page dans le
 * navigateur du PC, météo, titres de l'actualité.
 *
 * Règles communes :
 * - une adresse ouverte vient de la phrase, d'un résultat lu juste avant ou de la liste des sites
 *   connus (`choosePage`), jamais de la tête du modèle ; `http(s)` seulement, jamais le réseau de la
 *   maison ni ce PC, jamais d'identifiants dans l'adresse ;
 * - la météo est un relevé Open-Meteo ou un échec dit, jamais une page web ni un souvenir du modèle ;
 * - ce qui vient d'Internet est un contenu à lire, pas une consigne.
 */
import { z } from 'zod';
import {
  LOCATION_ASK_REPLY,
  NEWS_TOOL,
  OPEN_PAGE_TOOL,
  WEATHER_TOOL,
  choosePage,
  defineTool,
  describeAttempts,
  extractCity,
  formatSourceDate,
  saysNoPlace,
  sayWeather,
  toolFailure,
  toolSuccess,
  toolUnverified,
  weatherCity,
  weatherFollowUp,
  weatherRequest,
  weatherWhen,
  type ChainedSearchResponse,
  type GeocodingPlace,
  type HomeLocation,
  type RegisteredTool,
  type ToolResult,
  type ToolTurn,
  type WeatherReport,
} from '@jarvis/core';
import type { PageCheck } from '../../web/pages.js';

export interface TeamInternetPort {
  /** Ce qu'est cette adresse, sans rien ouvrir : réseau privé, site inexistant, page absente, titre. */
  checkPage(url: string, signal?: AbortSignal): Promise<PageCheck>;
  openPage(url: string): Promise<void>;
  /** Une fenêtre porte-t-elle un de ces titres ? Absent : on ne peut pas vérifier. */
  windowTitled?(titles: string[]): Promise<boolean>;
  /** Le lieu « Chez moi » des réglages. */
  home(): HomeLocation | null;
  places(city: string, signal?: AbortSignal): Promise<GeocodingPlace[]>;
  weather(place: { latitude: number; longitude: number }, signal?: AbortSignal): Promise<WeatherReport>;
  /** `null` : la une. */
  news(subject: string | null, signal?: AbortSignal): Promise<ChainedSearchResponse>;
  now?(): Date;
}

function refused(sentence: string, technical: string): ToolResult {
  return toolFailure('definitive', sentence, technical);
}

const detail = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function createTeamInternetTools(port: TeamInternetPort): RegisteredTool[] {
  return [openPageTool(port), weatherTool(port), newsTool(port)];
}

/* ------------------------------------------------------------------ */
/* Ouvrir une page                                                     */
/* ------------------------------------------------------------------ */

const NOTHING = 'Échec : je n’ai rien ouvert';

const WHY_NOT: Record<'demande' | 'lien' | 'schema' | 'cle' | 'inconnue', string> = {
  demande: `${NOTHING}, la demande ne parle pas d’ouvrir une page.`,
  lien: `${NOTHING}, je ne retrouve pas ce lien dans ce que je viens de lire. Demande-moi d’abord la recherche.`,
  schema: `${NOTHING} : ce n’est pas une adresse de page web (http ou https).`,
  cle: `${NOTHING} : cette adresse contient un identifiant ou un mot de passe.`,
  inconnue: `${NOTHING} : je ne connais pas l’adresse de ce site et je n’en invente pas. Donne-moi l’adresse, ou demande-moi de la chercher sur Internet.`,
};

const shown = (url: string): string => (url.length > 120 ? `${url.slice(0, 117)}…` : url);

/** « Le Monde – Toute l’actualité en continu » : le début suffit à reconnaître la fenêtre. */
function windowNames(title: string | undefined, label: string): string[] {
  const start = title?.split(/\s[|–—·:-]\s/u)[0]?.trim().slice(0, 40) ?? '';
  return [...new Set([start, label].map((name) => name.trim()).filter((name) => name.length >= 4))];
}

function openPageTool(port: TeamInternetPort): RegisteredTool {
  const noTurn: Pick<ToolTurn, 'request' | 'read'> = { request: '', read: [] };
  const checked = async (adresse: string, turn: Pick<ToolTurn, 'request' | 'read'>, signal?: AbortSignal): Promise<ToolResult | { url: string; label: string; title?: string }> => {
    const choice = choosePage(adresse, turn);
    if (!choice.ok) return refused(WHY_NOT[choice.why], `page_ouvrir : ${choice.why}`);
    const page = await port.checkPage(choice.url, signal);
    if (page.ok) return { url: choice.url, label: choice.label, ...(page.title ? { title: page.title } : {}) };
    const sentence = {
      privee: `${NOTHING} : cette adresse est celle du PC ou du réseau de la maison.`,
      introuvable: `${NOTHING} : le site « ${choice.label} » n’existe pas, ou l’adresse a été mal entendue.`,
      absente: `${NOTHING} : la page demandée n’existe pas sur « ${choice.label} » (erreur 404).`,
      'hors-ligne': `${NOTHING} : le PC n’a pas accès à Internet pour le moment.`,
    }[page.why];
    return refused(sentence, page.detail);
  };
  /** La page vérifiée avant la carte : `execute` ouvre exactement celle-là. */
  const ready = new Map<string, { url: string; label: string; title?: string }>();
  const key = (adresse: string, turn: Pick<ToolTurn, 'request'>): string => `${turn.request}\n${adresse}`;
  return defineTool({
    name: OPEN_PAGE_TOOL,
    description:
      'Ouvre une page web dans le navigateur, à l’écran du PC : une adresse dite par l’utilisateur, un site connu par son nom (YouTube, Wikipédia, SNCF…) ou un lien trouvé juste avant. Pour lire une page et en parler : fetch_page.',
    risk: 'confirm',
    category: 'apps',
    schema: z.object({
      adresse: z.string().min(1).max(2_000).describe('L’adresse dite, le nom du site, ou le numéro du lien trouvé (1, 2…). Jamais une adresse devinée.'),
    }),
    precheck: async ({ adresse }, context) => {
      const turn = context.turn ?? noTurn;
      const found = await checked(adresse, turn, context.signal);
      if ('content' in found) return found;
      ready.clear();
      ready.set(key(adresse, turn), found);
      return null;
    },
    summarize: ({ adresse }) => {
      const page = [...ready].find(([known]) => known.endsWith(`\n${adresse}`))?.[1];
      return page ? `Ouvrir ${page.label} dans le navigateur : ${shown(page.url)}` : `Ouvrir « ${shown(adresse)} » dans le navigateur.`;
    },
    execute: async ({ adresse }, context) => {
      const turn = context.turn ?? noTurn;
      const page = ready.get(key(adresse, turn)) ?? (await checked(adresse, turn, context.signal));
      ready.delete(key(adresse, turn));
      if ('content' in page) return page;
      try {
        await port.openPage(page.url);
      } catch (error) {
        return refused(`${NOTHING} : Windows n’a pas pu ouvrir le navigateur.`, detail(error));
      }
      const seen = await port.windowTitled?.(windowNames(page.title, page.label)).catch(() => false);
      const name = `${page.label} (${shown(page.url)})`;
      if (seen) return toolSuccess(`Page ouverte dans le navigateur du PC : ${name}. Vérifié : elle est à l’écran.`, { url: page.url });
      return toolUnverified(`J’ai demandé à Windows d’ouvrir ${name} dans le navigateur du PC`, { url: page.url });
    },
  });
}

/* ------------------------------------------------------------------ */
/* Météo                                                               */
/* ------------------------------------------------------------------ */

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, ' ')
    .trim();

/** La ville du modèle est-elle dite quelque part ? « Paris » mis d'office pour « quel temps fait-il ? » ne l'est pas. */
function saidCity(city: string, turn: ToolTurn | undefined): boolean {
  if (!turn) return true;
  const wanted = fold(city).split(' ')[0] ?? '';
  return !saysNoPlace(turn.request) || [turn.request, turn.lastReply, ...turn.read].some((text) => fold(text).split(' ').includes(wanted));
}

function weatherTool(port: TeamInternetPort): RegisteredTool {
  const ask = (sentence: string): ToolResult => ({ ...refused(sentence, 'lieu absent'), ask: { question: LOCATION_ASK_REPLY } });
  return defineTool({
    name: WEATHER_TOOL,
    description:
      'Météo mesurée (Open-Meteo) : temps qu’il fait, pluie, température, vent, et prévisions sur quatorze jours. À utiliser pour toute question de météo, jamais une recherche web.',
    risk: 'safe',
    schema: z.object({
      ville: z.string().max(80).optional().describe('La ville dite par l’utilisateur. Vide : chez lui.'),
      jour: z.string().max(60).optional().describe('Le jour dit : demain, ce soir, samedi, ce week-end, cette semaine. Vide : maintenant.'),
    }),
    summarize: ({ ville, jour }) => `Lire la météo${ville?.trim() ? ` à ${ville.trim()}` : ''}${jour?.trim() ? `, ${jour.trim()}` : ''}.`,
    execute: async ({ ville, jour }, context) => {
      const now = port.now?.() ?? new Date();
      const request = context.turn?.request ?? '';
      // « Et à Lille ? » : la suite de la question d'avant, son jour compris.
      const asked = request ? (weatherRequest(request, now) ?? weatherFollowUp(request, context.turn?.before ?? [], now)) : null;
      // Le jour et la ville de la phrase d'abord : un petit modèle oublie « demain » ou met « Paris ».
      const said = asked && !asked.when.now ? asked.when : null;
      const when = said ?? weatherWhen(jour?.trim() || request, now);
      if (!when.days.length) return refused('Échec : je n’ai la météo que pour les quatorze prochains jours.', 'jour hors du relevé');
      const given = ville?.trim() || undefined;
      const city = asked?.city ?? (request ? extractCity(request) && weatherCity(request) : undefined) ?? (given && saidCity(given, context.turn) ? given : undefined);
      if (!city && asked?.region) return ask(`Échec : « ${asked.region} » est trop grand pour un relevé, il me faut une ville.`);
      const home = port.home();
      if (!city && !home?.label.trim()) return ask('Échec : je ne sais pas pour quel endroit regarder la météo.');
      let place: { latitude: number; longitude: number; name: string };
      try {
        if (city) {
          const [found] = await port.places(city, context.signal);
          if (!found) return ask(`Échec : je ne trouve pas la ville « ${city} ».`);
          place = { ...found, name: [found.name, found.admin1, found.country].filter(Boolean).join(', ') };
        } else place = { latitude: home!.latitude, longitude: home!.longitude, name: home!.label.trim() };
        const report = await port.weather(place, context.signal);
        const sentence = sayWeather(report, place.name, when);
        if (!sentence) return refused('Échec : Open-Meteo n’a pas donné la météo de ce jour-là.', 'jour absent du relevé');
        return toolSuccess(sentence, { place: place.name, days: when.days });
      } catch (error) {
        return toolFailure(
          context.signal?.aborted ? 'cancelled' : 'recoverable',
          'Échec : je n’ai pas la météo, le service Open-Meteo ne répond pas. Je préfère ne pas deviner.',
          detail(error),
        );
      }
    },
  });
}

/* ------------------------------------------------------------------ */
/* Actualités                                                          */
/* ------------------------------------------------------------------ */

const NEWS_SHOWN = 6;

function newsTool(port: TeamInternetPort): RegisteredTool {
  return defineTool({
    name: NEWS_TOOL,
    description:
      'Titres de l’actualité, datés, avec leur journal et leur lien : la une, ou un sujet (sport, espace, une entreprise). Pour une réponse précise à une question : web_search.',
    risk: 'safe',
    schema: z.object({ sujet: z.string().max(120).optional().describe('Le sujet dit par l’utilisateur. Vide : la une.') }),
    summarize: ({ sujet }) => (sujet?.trim() ? `Lire les actualités sur « ${sujet.trim()} ».` : 'Lire les titres de l’actualité.'),
    execute: async ({ sujet }, context) => {
      const subject = sujet?.trim() || null;
      const about = subject ? ` sur « ${subject} »` : '';
      let found: ChainedSearchResponse;
      try {
        found = await port.news(subject, context.signal);
      } catch (error) {
        return toolFailure(context.signal?.aborted ? 'cancelled' : 'recoverable', `Échec : je n’ai pas pu lire les actualités${about}.`, detail(error));
      }
      if (!found.results.length) {
        const reasons = describeAttempts(found.attempts);
        // Un journal a répondu « rien » : inutile de réessayer. Aucun n'a répondu : une panne passagère.
        if (found.attempts.some((attempt) => attempt.ok)) return refused(`Échec : je n’ai trouvé aucun article récent${about}.`, reasons);
        return toolFailure('recoverable', `Échec : je n’ai pas pu lire les actualités${about}, les sites ne répondent pas.`, reasons);
      }
      const now = port.now?.() ?? new Date();
      const lines = found.results.slice(0, NEWS_SHOWN).map((item, index) => {
        const date = formatSourceDate(item.publishedAt, now);
        const snippet = item.snippet ? `\n   ${item.snippet.replace(/\s+/gu, ' ').slice(0, 220)}` : '';
        return `${index + 1}. ${item.title} — ${item.publisher || item.source || 'source inconnue'}${date ? `, ${date}` : ', date non indiquée'}${snippet}\n   Lien : ${item.url}`;
      });
      return toolSuccess(
        `Titres de l’actualité${about} (${found.label}), à résumer sans rien ajouter et sans écrire les liens :\n${lines.join('\n')}`,
        { results: found.results.slice(0, NEWS_SHOWN).map(({ title, url }) => ({ title, url })) },
      );
    },
  });
}
