import {
  NEWS_HEADLINES_QUERY,
  fetchWeatherReport,
  newsProviderOrder,
  searchAllMerged,
  searchOpenMeteoPlaces,
  type SearchProviderRegistry,
  type Settings,
} from '@jarvis/core';
import type { TeamInternetPort } from '../tools/equipes/internet.js';
import { watchWindowTitle } from '../tools/platform/appWatch.js';
import { checkPage } from './pages.js';

export interface InternetPortDeps {
  getSettings: () => Settings;
  searchRegistry: SearchProviderRegistry;
  /** `shell.openExternal` : appelé seulement par `page_ouvrir`, sur une adresse déjà vérifiée. */
  openExternal: (url: string) => Promise<void>;
}

/** Ce dont les outils de l'équipe Internet ont besoin (outils manquants, lot 3a). */
export function createInternetPort(deps: InternetPortDeps): TeamInternetPort {
  return {
    checkPage: (url, signal) => checkPage(url, signal ? { signal } : {}),
    openPage: (url) => deps.openExternal(url),
    windowTitled: (titles) => watchWindowTitle(titles),
    home: () => deps.getSettings().homeLocation ?? null,
    places: (city, signal) => searchOpenMeteoPlaces(city, { count: 1, ...(signal ? { signal } : {}) }),
    weather: (place, signal) => fetchWeatherReport(place, signal ? { signal } : {}),
    news: (subject, signal) => {
      const { searchProvider, searchApiKey } = deps.getSettings();
      const config = { provider: searchProvider, apiKey: searchApiKey };
      // Mêmes journaux que la recherche d'actualité : Google Actualités et Bing Actualités, sans clé.
      return searchAllMerged(deps.searchRegistry, newsProviderOrder(deps.searchRegistry, config), config, {
        query: subject ?? NEWS_HEADLINES_QUERY,
        limit: 8,
        freshness: subject ? 'week' : 'day',
        minRelevance: 0.25,
        trusted: ['google-news', 'bing-news'],
        ...(signal ? { signal } : {}),
      });
    },
  };
}
