import { beforeEach, describe, expect, it } from 'vitest';
import {
  teamOnlyTools,
  teamToolView,
  ToolManager,
  type ChainedSearchResponse,
  type ConfirmationRequest,
  type HomeLocation,
  type ToolContext,
  type ToolTurn,
  type WeatherReport,
} from '@jarvis/core';
import type { PageCheck } from '../../web/pages.js';
import { createTeamInternetTools, type TeamInternetPort } from './internet.js';

/** Outils manquants, lot 3a : aucune page n'est ouverte, rien n'est demandé à Internet. */
let cards: ConfirmationRequest[] = [];
let opened: string[] = [];
let looked: string[] = [];
let page: PageCheck = { ok: true };
let seen: boolean | null = true;
let titles: string[] = [];
let home: HomeLocation | null = null;
let searched: string[] = [];
let read: { latitude: number; longitude: number }[] = [];
let weatherBroken = 0;
let news: ChainedSearchResponse;
let newsAsked: (string | null)[] = [];
let browserBroken = false;

/** Jeudi 24 décembre 2026, 10 h. */
const NOW = new Date(2026, 11, 24, 10, 0);
const REPORT: WeatherReport = {
  time: '2026-12-24T10:00',
  now: { temperature: 6, feels: 3, code: 3, wind: 12 },
  days: Array.from({ length: 14 }, (_, day) => ({ date: new Date(Date.UTC(2026, 11, 24 + day)).toISOString().slice(0, 10), min: day, max: day + 8, code: day === 1 ? 63 : 2, rain: day === 1 ? 80 : 10 })),
  hours: [],
};

const port: TeamInternetPort = {
  checkPage: async (url) => (looked.push(url), page),
  openPage: async (url) => {
    if (browserBroken) throw new Error('0x80004005');
    opened.push(url);
  },
  windowTitled: async (names) => {
    titles = names;
    if (seen === null) throw new Error('PowerShell');
    return seen;
  },
  home: () => home,
  places: async (city) => {
    searched.push(city);
    return city === 'Zzz' ? [] : [{ name: city, admin1: 'Région', country: 'France', latitude: 1, longitude: 2 }];
  },
  weather: async (place) => {
    read.push({ latitude: place.latitude, longitude: place.longitude });
    if (weatherBroken-- > 0) throw new Error('HTTP 503');
    return REPORT;
  },
  news: async (subject) => (newsAsked.push(subject), news),
  now: () => NOW,
};

beforeEach(() => {
  cards = [];
  opened = [];
  looked = [];
  titles = [];
  page = { ok: true, title: 'YouTube' };
  seen = true;
  home = { label: 'Chez moi', latitude: 10, longitude: 20 } as HomeLocation;
  searched = [];
  read = [];
  weatherBroken = 0;
  newsAsked = [];
  browserBroken = false;
  news = {
    providerId: 'google-news',
    label: 'Google Actualités',
    attempts: [],
    results: [
      { title: 'Une fusée décolle', url: 'https://journal.example/fusee', snippet: 'Le lancement a réussi.', source: 'journal.example', publisher: 'Le Journal', publishedAt: '2026-12-24T07:00:00Z' },
      { title: 'Autre titre', url: 'https://autre.example/b', snippet: '', source: 'autre.example' },
    ],
  };
});

async function use(name: string, args: Record<string, unknown>, request: string, options: { turn?: Partial<ToolTurn>; accept?: boolean; policies?: ToolContext['policies'] } = {}) {
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamInternetTools(port)));
  const view = teamToolView(manager, 'web', { request, repeatWaitMs: 0, turn: { place: 'fenetre', ...options.turn } });
  return view.execute(
    { id: 'x', name, arguments: args },
    { ...(options.policies ? { policies: options.policies } : {}), requestConfirmation: async (card) => (cards.push(card), options.accept ?? true) },
  );
}

describe('page_ouvrir', () => {
  it('un site connu : une carte avec la vraie adresse, puis la fenêtre est vérifiée', async () => {
    const done = await use('page_ouvrir', { adresse: 'YouTube' }, 'Ouvre YouTube');
    expect(cards[0]).toMatchObject({ details: 'Ouvrir YouTube dans le navigateur : https://www.youtube.com/' });
    expect(done).toMatchObject({ status: 'ok', content: 'Page ouverte dans le navigateur du PC : YouTube (https://www.youtube.com/). Vérifié : elle est à l’écran.' });
    expect(opened).toEqual(['https://www.youtube.com/']);
    expect(looked).toHaveLength(1);
    expect(titles).toEqual(['YouTube']);
  });

  it('fenêtre pas vue : jamais « ouverte »', async () => {
    for (const value of [false, null]) {
      seen = value;
      const done = await use('page_ouvrir', { adresse: 'YouTube' }, 'Ouvre YouTube');
      expect(done.content).toMatch(/^J’ai demandé à Windows d’ouvrir YouTube .*pas pu vérifier/);
      expect(done.content).not.toContain('Page ouverte');
    }
  });

  it('carte refusée : rien n’est ouvert ; « jamais demander » pour les applications : sans carte', async () => {
    expect((await use('page_ouvrir', { adresse: 'YouTube' }, 'Ouvre YouTube', { accept: false })).status).toBe('denied');
    expect(opened).toEqual([]);
    cards = [];
    expect((await use('page_ouvrir', { adresse: 'YouTube' }, 'Ouvre YouTube', { policies: { apps: 'never', files: 'always', capture: 'always', shell: 'always' } })).status).toBe('ok');
    expect(cards).toEqual([]);
  });

  it('une adresse inventée est refusée avant la carte, et dit quoi faire', async () => {
    const no = await use('page_ouvrir', { adresse: 'https://www.mairie-inventee.fr' }, 'Ouvre le site de la mairie');
    expect(no).toMatchObject({ status: 'error', content: expect.stringMatching(/^Échec : je n’ai rien ouvert : je ne connais pas l’adresse/) });
    expect((await use('page_ouvrir', { adresse: 'https://site.example/a' }, 'Résume cet article', { turn: { read: ['Lien : https://site.example/a'] } })).content).toContain('ne parle pas d’ouvrir une page');
    expect([cards, looked, opened]).toEqual([[], [], []]);
  });

  it('le deuxième lien de ce qui vient d’être lu', async () => {
    const done = await use('page_ouvrir', { adresse: '2' }, 'ouvre la deuxième actualité', { turn: { read: ['1. A — B\n   Lien : https://journal.example/un\n2. C — D\n   Lien : https://autre.example/deux'] } });
    expect(opened).toEqual(['https://autre.example/deux']);
    expect(done.content).toContain('autre.example');
  });

  it.each<[PageCheck, string]>([
    [{ ok: false, why: 'privee', detail: 'x' }, 'réseau de la maison'],
    [{ ok: false, why: 'introuvable', detail: 'ENOTFOUND' }, 'n’existe pas'],
    [{ ok: false, why: 'absente', detail: '404' }, 'erreur 404'],
    [{ ok: false, why: 'hors-ligne', detail: 'ENOTFOUND' }, 'pas accès à Internet'],
  ])('%o : dit avant la carte', async (found, sentence) => {
    page = found;
    const no = await use('page_ouvrir', { adresse: 'exemple.org' }, 'ouvre exemple.org');
    expect(no).toMatchObject({ status: 'error', content: expect.stringContaining(sentence) });
    expect(no.content).toMatch(/^Échec : je n’ai rien ouvert/);
    expect([cards, opened]).toEqual([[], []]);
  });

  it('le navigateur ne s’ouvre pas : un échec, jamais refait tout seul', async () => {
    browserBroken = true;
    const no = await use('page_ouvrir', { adresse: 'YouTube' }, 'Ouvre YouTube');
    expect(no).toMatchObject({ status: 'error', content: 'Échec : je n’ai rien ouvert : Windows n’a pas pu ouvrir le navigateur.' });
    expect(no.content).not.toContain('0x80004005');
  });
});

describe('meteo_lire', () => {
  it('chez l’utilisateur, au jour dit dans la phrase même si le modèle l’oublie', async () => {
    const done = await use('meteo_lire', {}, 'Il pleut demain ?');
    expect(done.status).toBe('ok');
    expect(done.content).toBe('Météo : Chez moi (Open-Meteo, relevé de 10 h).\nDemain (vendredi 25 décembre) : 1 à 9 °C, pluie modérée, risque de pluie 80 %.');
    expect(read).toEqual([{ latitude: 10, longitude: 20 }]);
  });

  it('la ville de la phrase, jamais une ville mise d’office par le modèle', async () => {
    expect((await use('meteo_lire', { ville: 'Paris' }, 'Quel temps fait-il ?')).content).toContain('Météo : Chez moi');
    expect((await use('meteo_lire', { ville: 'Paris' }, 'Quel temps fait-il à Lille ?')).content).toContain('Météo : Lille, Région, France');
    expect(searched).toEqual(['Lille']);
    // « Et demain ? » après une réponse sur Nantes : la ville est dans l'échange d'avant.
    expect((await use('meteo_lire', { ville: 'Nantes', jour: 'demain' }, 'et demain ?', { turn: { lastReply: 'À Nantes, 6 °C et ciel couvert.' } })).content).toMatch(/Nantes[^]*Demain/);
    // Un lieu dit autrement : le modèle a le droit de le traduire.
    expect((await use('meteo_lire', { ville: 'Rome' }, 'Quel temps fait-il dans la capitale de l’Italie ?')).content).toContain('Rome');
  });

  it('« et à Lille ? » : la question d’avant, ailleurs ; un nom mal entendu ne devient jamais « chez toi »', async () => {
    const turn = { before: ['Quel temps fera-t-il demain à Nantes ?'], lastReply: 'Demain à Nantes : 4 à 9 °C.' };
    expect((await use('meteo_lire', {}, 'Et à Lille ?', { turn })).content).toMatch(/^Météo : Lille, .*\nDemain/);
    expect((await use('meteo_lire', { ville: 'Nantes', jour: 'samedi' }, 'Et samedi ?', { turn: { ...turn, lastReply: '' } })).content).toMatch(/^Météo : Nantes, .*\nSamedi/);
    expect((await use('meteo_lire', {}, 'la meteo a nente samedi')).content).toMatch(/^Météo : Nantes, .*\nSamedi/);
    expect(read).not.toContainEqual({ latitude: 10, longitude: 20 });
  });

  it('pas de lieu, une région ou une ville inconnue : une question, jamais un relevé d’ailleurs', async () => {
    home = null;
    expect(await use('meteo_lire', {}, 'Quel temps fait-il ?')).toMatchObject({ status: 'error', ask: { question: 'Pour quel endroit ?' } });
    expect(await use('meteo_lire', {}, 'Quel temps fait-il ? (précision : Nantes)')).toMatchObject({ status: 'ok' });
    home = { label: 'Chez moi', latitude: 10, longitude: 20 } as HomeLocation;
    expect(await use('meteo_lire', {}, 'Quel temps fait-il en Bretagne ?')).toMatchObject({ status: 'error', ask: { question: 'Pour quel endroit ?' } });
    expect(await use('meteo_lire', { ville: 'Zzz' }, 'météo à Zzz')).toMatchObject({ status: 'error', content: 'Échec : je ne trouve pas la ville « Zzz ».' });
  });

  it('service en panne : une seule nouvelle tentative, puis un échec dit', async () => {
    weatherBroken = 1;
    expect((await use('meteo_lire', {}, 'Il pleut ?')).status).toBe('ok');
    weatherBroken = 5;
    read = [];
    const no = await use('meteo_lire', {}, 'Il pleut ?');
    expect(no).toMatchObject({ status: 'error', content: expect.stringContaining('Je préfère ne pas deviner') });
    expect(read).toHaveLength(2);
  });

  it('au-delà de quatorze jours : dit', async () => {
    expect((await use('meteo_lire', {}, 'Quel temps fera-t-il le 15 février ?')).content).toContain('quatorze prochains jours');
  });
});

describe('actualites_lire', () => {
  it('la une ou un sujet, datés, numérotés, avec leur lien pour « ouvre le premier »', async () => {
    const done = await use('actualites_lire', { sujet: 'espace' }, 'Des nouvelles de l’espace ?');
    expect(newsAsked).toEqual(['espace']);
    expect(done.content).toMatch(/1\. Une fusée décolle — Le Journal, .*2026/);
    expect(done.content).toContain('Lien : https://journal.example/fusee');
    expect(done.content).toContain('2. Autre titre — autre.example, date non indiquée');
    await use('page_ouvrir', { adresse: '1' }, 'ouvre la première', { turn: { read: [done.content] } });
    expect(opened).toEqual(['https://journal.example/fusee']);
    await use('actualites_lire', {}, 'Les titres du jour');
    expect(newsAsked).toEqual(['espace', null]);
  });

  it('rien trouvé et sites en panne ne se confondent pas', async () => {
    news = { ...news, results: [], attempts: [{ providerId: 'google-news', label: 'Google Actualités', ok: true, count: 0, ms: 1 }] };
    expect((await use('actualites_lire', { sujet: 'zorglub' }, 'actualités sur zorglub')).content).toContain('aucun article récent sur « zorglub »');
    news = { ...news, attempts: [{ providerId: 'google-news', label: 'Google Actualités', ok: false, count: 0, ms: 1, error: 'HTTP 503' }] };
    const no = await use('actualites_lire', {}, 'Les titres du jour');
    expect(no.content).toContain('les sites ne répondent pas');
    expect(no.content).not.toContain('503');
  });
});
