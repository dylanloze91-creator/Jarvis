/**
 * La surveillance qui agit, branchée dans la veille (cahier `docs/specs/surveillance-qui-agit.md`, § 4).
 * Fausse imprimante seulement : un faux Moonraker qui compte les requêtes. Aucune adresse réelle,
 * aucun nom de fichier de l'utilisateur (les exemples portent la marque synthetique-test).
 */
import { describe, expect, it } from 'vitest';
import type { PrintStatus } from '../quotidien/moonraker.js';
import { FakeShelly } from './fakeShelly.testkit.js';
import { ShellyPlug } from './shelly.js';
import { SURVEILLANCE_LIMITS } from './surveillance.js';
import {
  ESSAI_MAX_MS,
  ImprimanteVeille,
  SurveillanceVeille,
  VEILLE_AGIT,
  hoteAccepte,
  imprimanteAvecEssai,
  lireEssai,
  lireReglage,
  origineAcceptee,
  sansNomFichier,
  type NotificationVeille,
  type PortsVeille,
  type ReglageSurveillance,
  type RequeteVeille,
  type SauvegardeVeille,
} from './veilleAgit.js';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 2, 9, 0, 0);
const FICHIER = 'synthetique-test_boitier.gcode';
const HOTE = 'pc-essai.tailnet-essai.ts.net';

class FausseImprimante {
  status: PrintStatus = {
    state: 'printing',
    filename: FICHIER,
    progress: 0.2,
    printDuration: 600,
    totalDuration: 620,
    bed: 100,
    bedTarget: 100,
    extruder: 250,
    extruderTarget: 250,
  };
  klippy = 'ready';
  eteinte = false;
  /** La pause est acceptée (200) mais rien ne change. */
  pauseSansEffet = false;
  gets = 0;
  posts: string[] = [];
  /** Ajouté tel quel à la réponse, pour vérifier que rien d'autre que Klipper n'est écouté. */
  enPlus: Record<string, unknown> = {};

  fetch: typeof fetch = async (input, init) => {
    if (this.eteinte) throw new Error('imprimante éteinte');
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    if (method === 'GET') this.gets += 1;
    else this.posts.push(`${method} ${url.pathname}`);
    const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (url.pathname === '/printer/objects/query' && method === 'GET') {
      return ok({
        result: {
          status: {
            print_stats: {
              state: this.status.state,
              filename: this.status.filename,
              print_duration: this.status.printDuration,
              total_duration: this.status.totalDuration,
            },
            virtual_sdcard: { progress: this.status.progress },
            heater_bed: { temperature: this.status.bed, target: this.status.bedTarget },
            extruder: { temperature: this.status.extruder, target: this.status.extruderTarget },
            webhooks: { state: this.klippy },
            ...this.enPlus,
          },
        },
      });
    }
    if (method === 'POST' && url.pathname === '/printer/print/pause') {
      if (!this.pauseSansEffet) this.status = { ...this.status, state: 'paused' };
      return ok({ result: 'ok' });
    }
    if (method === 'POST' && url.pathname === '/printer/print/cancel') {
      this.status = { ...this.status, state: 'cancelled' };
      return ok({ result: 'ok' });
    }
    if (method === 'POST' && url.pathname === '/printer/print/resume') {
      this.status = { ...this.status, state: 'printing' };
      return ok({ result: 'ok' });
    }
    return new Response('inconnu', { status: 404 });
  };
}

const ACTIVE: ReglageSurveillance = { active: true, delaiMin: 10, etapes: false, coupureSecours: false, activeLe: null };

interface OptionsBanc {
  reglage?: unknown;
  etat?: unknown;
  prise?: FakeShelly;
  seuil?: number | null;
  imprimante?: FausseImprimante;
  depart?: number;
}

function banc(options: OptionsBanc = {}) {
  const imprimante = options.imprimante ?? new FausseImprimante();
  const horloge = { t: options.depart ?? T0 };
  const notifications: (NotificationVeille & { a: number })[] = [];
  const journal: string[] = [];
  const reglages: ReglageSurveillance[] = [];
  const etats: (SauvegardeVeille | null)[] = [];
  let jetons = 0;
  const ports: PortsVeille = {
    imprimante: new ImprimanteVeille('http://imprimante-essai.local', '', imprimante.fetch),
    ...(options.prise
      ? { prise: new ShellyPlug('http://prise-essai.local', '', options.prise.fetch), seuilChauffeWatts: options.seuil ?? null }
      : {}),
    photo: async () => new Uint8Array([0xff, 0xd8, 1, 2, 3]),
    notifier: (n) => void notifications.push({ ...n, a: horloge.t }),
    journal: (l) => void journal.push(l),
    jeton: () => `${'ab'.repeat(15)}${String(++jetons).padStart(2, '0')}${'cd'.repeat(16)}`,
    empreinte: (j) => `empreinte:${[...j].reverse().join('')}`,
    enregistrerReglage: (r) => void reglages.push(r),
    enregistrerEtat: (e) => void etats.push(e === null ? null : (JSON.parse(JSON.stringify(e)) as SauvegardeVeille)),
    attendre: async (ms) => void (horloge.t += ms),
    maintenant: () => horloge.t,
  };
  const moteur = new SurveillanceVeille(ports, { reglage: 'reglage' in options ? options.reglage : ACTIVE, etat: options.etat });
  /** Une lecture toutes les 10 s pendant `duree`. */
  const avancer = async (duree: number, chaque?: (ecoule: number) => void): Promise<void> => {
    for (let ecoule = 10_000; ecoule <= duree; ecoule += 10_000) {
      horloge.t += 10_000;
      chaque?.(ecoule);
      await moteur.tic();
    }
  };
  const requete = (part: Partial<RequeteVeille> & { chemin: string }, corps?: unknown): RequeteVeille => ({
    methode: corps === undefined ? 'GET' : 'POST',
    hote: HOTE,
    origine: corps === undefined ? undefined : `https://${HOTE}`,
    recherche: new URLSearchParams(),
    typeContenu: corps === undefined ? undefined : 'application/json',
    corps: async () => (typeof corps === 'string' ? corps : JSON.stringify(corps ?? {})),
    ...part,
  });
  return { imprimante, moteur, horloge, notifications, journal, reglages, etats, avancer, requete, ports };
}

/** Buse à sa consigne pendant une minute, puis elle retombe à 225° et y reste. Rend le jeton de l'alerte. */
async function jusquaLaPause(b: ReturnType<typeof banc>): Promise<string> {
  await b.avancer(MIN);
  b.imprimante.status = { ...b.imprimante.status, extruder: 225 };
  await b.avancer(SURVEILLANCE_LIMITS.tempProblemMs + 20_000);
  const alerte = b.notifications.find((n) => n.priorite === 'haute' && n.decision);
  if (!alerte?.decision) throw new Error('pas de notification avec un lien');
  return alerte.decision;
}

const j = (jeton: string, plus: Record<string, string> = {}) => new URLSearchParams({ j: jeton, ...plus });

describe('réglage de la surveillance', () => {
  it('absent, illisible ou partiel : coupée, 10 minutes', () => {
    expect(lireReglage(null).active).toBe(false);
    expect(lireReglage('oui').active).toBe(false);
    expect(lireReglage({ active: 'true' }).active).toBe(false);
    expect(lireReglage({}).delaiMin).toBe(10);
  });

  it('délai borné de 5 à 60 minutes', () => {
    expect(lireReglage({ active: true, delaiMin: 1 }).delaiMin).toBe(5);
    expect(lireReglage({ active: true, delaiMin: 600 }).delaiMin).toBe(60);
    expect(lireReglage({ active: true, delaiMin: 20 })).toMatchObject({ active: true, delaiMin: 20, etapes: false, coupureSecours: false });
  });
});

describe('surveillance coupée', () => {
  it('un problème simulé ne produit aucune requête, donc aucun POST', async () => {
    const b = banc({ reglage: { active: false } });
    b.imprimante.status = { ...b.imprimante.status, extruder: 150 };
    await b.avancer(30 * MIN);
    expect(b.imprimante.posts).toEqual([]);
    expect(b.imprimante.gets).toBe(0);
    expect(b.notifications).toEqual([]);
    expect(b.moteur.alerteOuverte).toBe(false);
  });

  it('sans fichier de réglage : coupée', () => {
    expect(banc({ reglage: undefined }).moteur.active).toBe(false);
    expect(new SurveillanceVeille(banc().ports).active).toBe(false);
  });
});

describe('température de la buse qui chute (ASA, 250 → 225°)', () => {
  it('doute à 90 s, pause à 3 min, pause relue, notification haute avec un lien à jeton', async () => {
    const b = banc();
    await b.avancer(MIN);
    expect(b.notifications).toEqual([]);
    const chute = b.horloge.t + 10_000;
    b.imprimante.status = { ...b.imprimante.status, extruder: 225 };

    await b.avancer(90_000);
    expect(b.notifications).toEqual([]);
    await b.avancer(10_000);
    expect(b.notifications.map((n) => n.priorite)).toEqual(['normale']);
    expect(b.notifications[0]!.a - chute).toBe(SURVEILLANCE_LIMITS.tempDoubtMs);
    expect(b.notifications[0]!.decision).toBeNull();
    expect(b.imprimante.posts).toEqual([]);

    await b.avancer(80_000);
    expect(b.imprimante.posts).toEqual([]);
    await b.avancer(10_000);
    // Pause envoyée 3 minutes après la chute ; rien n'est encore annoncé au téléphone.
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    expect(b.horloge.t - chute).toBe(SURVEILLANCE_LIMITS.tempProblemMs);
    expect(b.notifications).toHaveLength(1);

    await b.avancer(10_000);
    // Lecture suivante : la pause est constatée, la notification part.
    const alerte = b.notifications[1]!;
    expect(alerte.priorite).toBe('haute');
    expect(alerte.texte).toContain('Impression en pause, vérifié.');
    expect(alerte.texte).toContain('225° au lieu de 250°');
    expect(alerte.texte).toContain('10 minutes');
    expect(alerte.decision).toMatch(/^[0-9a-f]{32,}$/);
    expect(alerte.decision!.length * 4).toBeGreaterThanOrEqual(128);
    expect(b.moteur.alerteOuverte).toBe(true);
    expect(b.moteur.photoAlerte(alerte.decision)).not.toBeNull();
    // Le jeton n'est écrit nulle part en clair.
    expect(b.journal.join('\n')).not.toContain(alerte.decision);
    expect(JSON.stringify(b.etats)).not.toContain(alerte.decision);
  });

  it('sans réponse : annulation au délai, relue, notification « annulée, vérifié », lien mort', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const pauseVue = b.notifications.find((n) => n.decision)!.a;
    await b.avancer(10 * MIN - 30_000);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    await b.avancer(MIN);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause', 'POST /printer/print/cancel']);
    const fin = b.notifications.at(-1)!;
    expect(fin.texte).toBe('Impression annulée, vérifié.');
    expect(fin.priorite).toBe('haute');
    // Dernier message de l'alerte : pas de lien, il ne mènerait nulle part.
    expect(fin.decision).toBeNull();
    // L'annulation part au délai, la notification à la lecture d'après.
    expect(fin.a - pauseVue).toBe(10 * MIN + 10_000);
    expect(b.moteur.alerteOuverte).toBe(false);
    expect(b.moteur.vue(jeton)).toBeNull();
    expect((await b.moteur.geste(jeton, 'annuler')).code).toBe(403);
    expect(b.imprimante.posts).toHaveLength(2);
  });

  it('le délai choisi est respecté (5 minutes)', async () => {
    const b = banc({ reglage: { active: true, delaiMin: 5 } });
    await jusquaLaPause(b);
    await b.avancer(4 * MIN);
    expect(b.imprimante.posts).toHaveLength(1);
    await b.avancer(2 * MIN);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause', 'POST /printer/print/cancel']);
  });

  it('une pause envoyée mais sans effet est dite, jamais annoncée comme faite', async () => {
    const b = banc();
    b.imprimante.pauseSansEffet = true;
    await b.avancer(MIN);
    b.imprimante.status = { ...b.imprimante.status, extruder: 225 };
    await b.avancer(SURVEILLANCE_LIMITS.tempProblemMs + 2 * MIN);
    const hautes = b.notifications.filter((n) => n.priorite === 'haute').map((n) => n.texte);
    expect(hautes).toEqual(["J'ai demandé la pause, mais l'impression continue. Va voir l'imprimante."]);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
  });
});

describe('longue montée en chauffe (plateau à 100°, buse à 250°)', () => {
  it('aucune alerte, aucun geste', async () => {
    const b = banc();
    b.imprimante.status = { ...b.imprimante.status, progress: 0, printDuration: 0, bed: 22, extruder: 23, extruderTarget: 0 };
    // 25 minutes pour le plateau, puis la buse, puis l'impression avance.
    await b.avancer(25 * MIN, (t) => {
      b.imprimante.status = { ...b.imprimante.status, bed: Math.min(100, 22 + (78 * t) / (25 * MIN)) };
    });
    b.imprimante.status = { ...b.imprimante.status, extruderTarget: 250 };
    await b.avancer(4 * MIN, (t) => {
      b.imprimante.status = { ...b.imprimante.status, extruder: Math.min(250, 23 + (227 * t) / (4 * MIN)) };
    });
    await b.avancer(15 * MIN, (t) => {
      b.imprimante.status = { ...b.imprimante.status, progress: t / (200 * MIN), printDuration: t / 1000 };
    });
    expect(b.imprimante.posts).toEqual([]);
    expect(b.notifications).toEqual([]);
    expect(b.moteur.alerteOuverte).toBe(false);
  });
});

describe('page de décision', () => {
  it('« Laisser en pause » : aucune annulation, même après le délai', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const r = await b.moteur.geste(jeton, 'garder');
    expect(r).toMatchObject({ code: 200, fini: false });
    expect(r.constat).toContain('« en pause »');
    await b.avancer(45 * MIN);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    expect(b.moteur.vue(jeton)).toMatchObject({ garde: true, resteMs: null });
    // Il peut encore décider d'annuler avec le même lien.
    const fin = await b.moteur.geste(jeton, 'annuler');
    expect(fin).toMatchObject({ code: 200, constat: "Impression annulée, vérifié sur l'imprimante.", fini: true });
  });

  it('« Annuler » : envoyée, relue, puis le lien ne sert plus', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const r = await b.moteur.geste(jeton, 'annuler');
    expect(r).toEqual({ code: 200, constat: "Impression annulée, vérifié sur l'imprimante.", fini: true });
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause', 'POST /printer/print/cancel']);
    expect((await b.moteur.geste(jeton, 'garder')).code).toBe(403);
  });

  it('« Reprendre » : refusé sans la confirmation ; avec elle, envoyée puis relue', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const sans = await b.moteur.geste(jeton, 'reprendre');
    expect(sans.code).toBe(409);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    const avec = await b.moteur.geste(jeton, 'reprendre', true);
    expect(avec).toEqual({ code: 200, constat: "Impression reprise, vérifié sur l'imprimante. Je continue à surveiller.", fini: true });
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause', 'POST /printer/print/resume']);
    expect(b.imprimante.status.state).toBe('printing');
    // Jamais d'annulation après une reprise voulue, et le lien est mort.
    b.imprimante.status = { ...b.imprimante.status, extruder: 250 };
    await b.avancer(5 * MIN, (t) => {
      b.imprimante.status = { ...b.imprimante.status, progress: 0.2 + t / (300 * MIN) };
    });
    expect(b.imprimante.posts).toHaveLength(2);
    expect((await b.moteur.geste(jeton, 'reprendre', true)).code).toBe(403);
  });

  it('la page montre la raison, l’état relu, le temps restant et les trois boutons, sans le nom du fichier', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const page = await b.moteur.repondreRequete(b.requete({ chemin: '/decision', recherche: j(jeton) }));
    expect(page?.code).toBe(200);
    const html = String(page?.corps);
    expect(html).toContain('225° au lieu de 250°');
    expect(html).toContain('buse 225° (consigne 250°)');
    expect(html).toContain("j&#39;annule l&#39;impression dans 10 minutes");
    for (const bouton of ['Laisser en pause', "Annuler l'impression", 'Reprendre', 'Oui, reprendre']) expect(html).toContain(bouton);
    expect(html).not.toContain('synthetique');
    const photo = await b.moteur.repondreRequete(b.requete({ chemin: '/decision/photo', recherche: j(jeton) }));
    expect(photo).toMatchObject({ code: 200, type: 'image/jpeg' });
  });

  it('un geste par la page (POST) rend ce qui a été constaté', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const sans = await b.moteur.repondreRequete(b.requete({ chemin: '/decision' }, { j: jeton, geste: 'reprendre' }));
    expect(sans?.code).toBe(409);
    const r = await b.moteur.repondreRequete(b.requete({ chemin: '/decision' }, { j: jeton, geste: 'annuler' }));
    expect(r?.code).toBe(200);
    expect(JSON.parse(String(r?.corps))).toEqual({ constat: "Impression annulée, vérifié sur l'imprimante.", fini: true });
  });
});

describe('sécurité de la page', () => {
  it('jeton faux, trop court, périmé ou réutilisé après la fin de l’alerte : refusé', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const faux = `${jeton.slice(0, -1)}${jeton.endsWith('0') ? '1' : '0'}`;
    for (const mauvais of [faux, 'abcd', '', 'x'.repeat(500)]) {
      const page = await b.moteur.repondreRequete(b.requete({ chemin: '/decision', recherche: j(mauvais) }));
      expect(page?.code).toBe(403);
      const geste = await b.moteur.repondreRequete(b.requete({ chemin: '/decision' }, { j: mauvais, geste: 'annuler' }));
      expect(geste?.code).toBe(403);
      expect((await b.moteur.repondreRequete(b.requete({ chemin: '/decision/photo', recherche: j(mauvais) })))?.code).toBe(404);
    }
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    // Fin de l'alerte (annulation au délai) : le bon jeton ne vaut plus rien.
    await b.avancer(11 * MIN);
    const apres = await b.moteur.repondreRequete(b.requete({ chemin: '/decision', recherche: j(jeton) }));
    expect(apres?.code).toBe(403);
    const geste = await b.moteur.repondreRequete(b.requete({ chemin: '/decision' }, { j: jeton, geste: 'reprendre', confirme: true }));
    expect(geste?.code).toBe(403);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause', 'POST /printer/print/cancel']);
  });

  it('une nouvelle alerte a un nouveau jeton ; celui d’avant reste refusé', async () => {
    const b = banc();
    const premier = await jusquaLaPause(b);
    await b.moteur.geste(premier, 'reprendre', true);
    b.imprimante.status = { ...b.imprimante.status, extruder: 250 };
    const avant = b.notifications.length;
    await b.avancer(MIN);
    b.imprimante.status = { ...b.imprimante.status, extruder: 225 };
    await b.avancer(SURVEILLANCE_LIMITS.tempProblemMs + 20_000);
    const second = b.notifications.slice(avant).find((n) => n.decision)!.decision!;
    expect(second).not.toBe(premier);
    expect(b.moteur.vue(premier)).toBeNull();
    expect(b.moteur.vue(second)).not.toBeNull();
  });

  it('hôte hors tailnet : refusé', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    for (const hote of ['exemple.com', '192.168.1.20', 'pc-essai.tailnet-essai.ts.net.exemple.com', undefined]) {
      const page = await b.moteur.repondreRequete(b.requete({ chemin: '/decision', hote, recherche: j(jeton) }));
      expect(page?.code).toBe(403);
      const geste = await b.moteur.repondreRequete(
        b.requete({ chemin: '/decision', hote, origine: `https://${hote}` }, { j: jeton, geste: 'annuler' }),
      );
      expect(geste?.code).toBe(403);
      expect((await b.moteur.repondreRequete(b.requete({ chemin: '/surveillance', hote })))?.code).toBe(403);
    }
    expect(hoteAccepte('127.0.0.1:53190')).toBe(true);
    expect(hoteAccepte(HOTE)).toBe(true);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
  });

  it('geste en GET : refusé (rien ne part) ; autre méthode : refusée', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const get = await b.moteur.repondreRequete(b.requete({ chemin: '/decision', recherche: j(jeton, { geste: 'annuler', confirme: 'true' }) }));
    expect(get?.code).toBe(200); // la page s'affiche, le geste est ignoré
    expect((await b.moteur.repondreRequete(b.requete({ chemin: '/decision/annuler', recherche: j(jeton) })))?.code).toBe(404);
    for (const methode of ['PUT', 'DELETE', 'PATCH']) {
      const r = await b.moteur.repondreRequete({ ...b.requete({ chemin: '/decision' }, { j: jeton, geste: 'annuler' }), methode });
      expect(r?.code).toBe(405);
    }
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    expect(b.imprimante.status.state).toBe('paused');
  });

  it('POST sans origine, d’une autre origine ou pas en JSON : refusé', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    const corps = { j: jeton, geste: 'annuler' };
    const code = async (part: Partial<RequeteVeille> & { chemin: string }, c: unknown) => (await b.moteur.repondreRequete(b.requete(part, c)))?.code;
    expect(await code({ chemin: '/decision', origine: undefined }, corps)).toBe(403);
    expect(await code({ chemin: '/decision', origine: 'https://exemple.com' }, corps)).toBe(403);
    expect(await code({ chemin: '/decision', typeContenu: 'application/x-www-form-urlencoded' }, corps)).toBe(415);
    expect(await code({ chemin: '/decision' }, '{pas du json')).toBe(400);
    expect(await code({ chemin: '/decision' }, { j: jeton, geste: 'chauffer' })).toBe(400);
    expect(await code({ chemin: '/surveillance', origine: 'https://exemple.com' }, { active: false })).toBe(403);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    expect(b.moteur.active).toBe(true);
    expect(origineAcceptee(`https://${HOTE}`, HOTE)).toBe(true);
    expect(origineAcceptee('null', HOTE)).toBe(false);
  });

  it('une autre adresse n’est pas pour la surveillance', async () => {
    const b = banc();
    expect(await b.moteur.repondreRequete(b.requete({ chemin: '/questionnaire' }))).toBeNull();
    expect(await b.moteur.repondreRequete(b.requete({ chemin: '/' }))).toBeNull();
  });
});

describe('les autres signaux de Klipper', () => {
  it('Klipper en erreur : une alerte, aucun geste', async () => {
    const b = banc();
    await b.avancer(MIN);
    b.imprimante.klippy = 'shutdown';
    await b.avancer(15 * MIN);
    expect(b.imprimante.posts).toEqual([]);
    expect(b.notifications).toHaveLength(1);
    expect(b.notifications[0]).toMatchObject({ priorite: 'haute', decision: null });
    expect(b.notifications[0]!.texte).toContain("Klipper s'est arrêté sur une erreur");
  });

  it('avancement bloqué 10 minutes : pause', async () => {
    const b = banc();
    await b.avancer(SURVEILLANCE_LIMITS.stuckMs);
    expect(b.imprimante.posts).toEqual([]);
    await b.avancer(20_000);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    await b.avancer(10_000);
    const alerte = b.notifications.at(-1)!;
    expect(alerte.priorite).toBe('haute');
    expect(alerte.texte).toContain("n'avance plus depuis 10 minutes");
    expect(alerte.decision).not.toBeNull();
  });

  it('pause faite par quelqu’un d’autre : rien n’est touché, rien n’est notifié', async () => {
    const b = banc();
    await b.avancer(MIN);
    b.imprimante.status = { ...b.imprimante.status, state: 'paused' };
    await b.avancer(40 * MIN);
    expect(b.imprimante.posts).toEqual([]);
    expect(b.notifications).toEqual([]);
    expect(b.journal.join('\n')).toContain('pas par moi');
  });

  it('imprimante injoignable, sans prise : doute, puis « va la voir », aucun geste', async () => {
    const b = banc();
    await b.avancer(MIN);
    const gets = b.imprimante.gets;
    b.imprimante.eteinte = true;
    await b.avancer(10 * MIN);
    expect(b.imprimante.posts).toEqual([]);
    expect(b.imprimante.gets).toBe(gets);
    expect(b.notifications.map((n) => n.priorite)).toEqual(['normale', 'haute']);
    expect(b.notifications[1]!.texte).toContain('Va la voir');
    expect(b.notifications[1]!.decision).toBeNull();
  });

  it('la vision ne déclenche jamais de geste, même si un faux modèle répond « spaghetti »', async () => {
    const b = banc();
    b.imprimante.enPlus = { vision: { probleme: 'spaghetti', doute: 'spaghetti' } };
    const lire = b.ports.imprimante.read.bind(b.ports.imprimante);
    b.ports.imprimante.read = async () =>
      ({ ...(await lire()), vision: { probleme: 'spaghetti', doute: null }, camera: { reachable: false } }) as never;
    await b.avancer(30 * MIN, (t) => {
      b.imprimante.status = { ...b.imprimante.status, progress: 0.2 + t / (3000 * MIN) };
    });
    expect(b.imprimante.posts).toEqual([]);
    expect(b.notifications).toEqual([]);
  });
});

describe('notifications', () => {
  it('jamais le nom du fichier ; avancements au journal seulement, sauf si la case est cochée', async () => {
    const sans = banc();
    await sans.avancer(MIN);
    sans.imprimante.status = { ...sans.imprimante.status, progress: 0.26 };
    await sans.avancer(MIN);
    expect(sans.notifications).toEqual([]);
    expect(sans.journal.join('\n')).toContain('25 %');

    const avec = banc({ reglage: { active: true, etapes: true } });
    await avec.avancer(MIN);
    avec.imprimante.status = { ...avec.imprimante.status, progress: 0.26 };
    await avec.avancer(MIN);
    expect(avec.notifications).toHaveLength(1);
    expect(avec.notifications[0]).toMatchObject({ priorite: 'basse', decision: null });
    expect(avec.notifications[0]!.texte.startsWith('Impression : 25 %. Tout va bien.')).toBe(true);
    // La fin garde sa notification d'avant (le questionnaire) : la surveillance n'en ajoute pas.
    avec.imprimante.status = { ...avec.imprimante.status, state: 'complete', progress: 1 };
    await avec.avancer(MIN);
    expect(avec.notifications).toHaveLength(1);

    const pause = banc();
    await jusquaLaPause(pause);
    await pause.avancer(11 * MIN);
    expect(pause.notifications.length).toBeGreaterThanOrEqual(3);
    for (const n of [...avec.notifications, ...pause.notifications]) {
      expect(n.texte).not.toContain('synthetique');
      expect(n.texte).not.toContain('boitier');
      expect(n.texte).not.toContain('.gcode');
    }
  });

  it('sansNomFichier retire le nom, avec ou sans extension', () => {
    expect(sansNomFichier('Impression de synthetique-test boitier : 50 %.', FICHIER)).toBe('Impression : 50 %.');
    expect(sansNomFichier(`Fichier ${FICHIER} lu.`, FICHIER)).toBe('Fichier … lu.');
    expect(sansNomFichier('Impression de a : 50 %.', 'a.gcode')).toBe('Impression : 50 %.');
  });
});

describe('activation (page /surveillance)', () => {
  it('coupée par défaut ; activée par la page, réglage enregistré, délai borné', async () => {
    const b = banc({ reglage: null });
    expect(b.moteur.active).toBe(false);
    const page = await b.moteur.repondreRequete(b.requete({ chemin: '/surveillance' }));
    const html = String(page?.corps);
    expect(html).toContain('Elle est <b>coupée</b>');
    expect(html).toContain('Il met en pause');
    expect(html).toContain("il annule l'impression");
    expect(html).toContain('Reprendre, lancer ou chauffer tout seul');
    expect(html).not.toContain('Coupure de secours');

    const r = await b.moteur.repondreRequete(
      b.requete({ chemin: '/surveillance' }, { active: true, delaiMin: 3, etapes: true, coupureSecours: true }),
    );
    expect(r?.code).toBe(200);
    expect(b.reglages).toHaveLength(1);
    // Sans prise réglée, la coupure de secours reste éteinte.
    expect(b.reglages[0]).toMatchObject({ active: true, delaiMin: 5, etapes: true, coupureSecours: false });
    expect(typeof b.reglages[0]!.activeLe).toBe('string');
    expect(b.moteur.active).toBe(true);
    await b.avancer(MIN);
    expect(b.imprimante.gets).toBeGreaterThan(0);
  });

  it('couper pendant une alerte : plus aucun geste, le lien est mort, l’impression reste en pause', async () => {
    const b = banc();
    const jeton = await jusquaLaPause(b);
    await b.moteur.repondreRequete(b.requete({ chemin: '/surveillance' }, { active: false }));
    expect(b.moteur.active).toBe(false);
    expect(b.etats.at(-1)).toBeNull();
    await b.avancer(30 * MIN);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    expect((await b.moteur.geste(jeton, 'annuler')).code).toBe(403);
  });

  it('rythme : 10 s pendant une impression, 30 s sinon', async () => {
    const b = banc();
    b.imprimante.status = { ...b.imprimante.status, state: 'standby' };
    await b.avancer(30_000);
    expect(b.moteur.rythmeMs).toBe(VEILLE_AGIT.rythmeReposMs);
    b.imprimante.status = { ...b.imprimante.status, state: 'printing' };
    await b.avancer(10_000);
    expect(b.moteur.rythmeMs).toBe(10_000);
    expect(banc({ reglage: null }).moteur.rythmeMs).toBe(30_000);
  });
});

describe('essai en vrai : consigne baissée, et mode essai', () => {
  it('baisser la consigne depuis Mainsail ne déclenche rien (la nouvelle consigne est atteinte)', async () => {
    const b = banc();
    await b.avancer(MIN);
    b.imprimante.status = { ...b.imprimante.status, extruderTarget: 220 };
    await b.avancer(10 * MIN, (t) => {
      b.imprimante.status = { ...b.imprimante.status, extruder: Math.max(220, 250 - t / 4000), progress: 0.2 + t / (3000 * MIN) };
    });
    expect(b.imprimante.posts).toEqual([]);
    expect(b.notifications).toEqual([]);
  });

  it('mode essai : la buse lue est décalée, les règles mettent en pause à 3 min, la page montre la vraie température', async () => {
    const b = banc();
    let essai: unknown = null;
    b.ports.imprimante = imprimanteAvecEssai(b.ports.imprimante, () => lireEssai(essai, b.horloge.t), b.ports.journal);
    await b.avancer(MIN);
    essai = { ecartBuse: -30, depuis: b.horloge.t };
    await b.avancer(SURVEILLANCE_LIMITS.tempProblemMs);
    expect(b.imprimante.posts).toEqual([]);
    await b.avancer(20_000);
    expect(b.imprimante.posts).toEqual(['POST /printer/print/pause']);
    const alerte = b.notifications.at(-1)!;
    expect(alerte.texte).toContain('220° au lieu de 250°');
    expect(b.journal.filter((l) => l.includes('MODE ESSAI'))).toHaveLength(1);
    expect(b.moteur.vue(alerte.decision)?.imprimante?.status.extruder).toBe(250);
  });

  it('un essai de plus de 30 minutes, daté du futur ou illisible ne compte pas', async () => {
    const t = T0;
    expect(lireEssai({ ecartBuse: -30, depuis: t }, t + MIN)).toEqual({ ecartBuse: -30, depuis: t });
    expect(lireEssai({ ecartBuse: -30, depuis: new Date(t).toISOString() }, t + MIN)?.depuis).toBe(t);
    expect(lireEssai({ ecartBuse: -30, depuis: t }, t + ESSAI_MAX_MS + 1)).toBeNull();
    expect(lireEssai({ ecartBuse: -30, depuis: t + MIN }, t)).toBeNull();
    expect(lireEssai({ ecartBuse: -300, depuis: t }, t)).toBeNull();
    expect(lireEssai({ depuis: t }, t)).toBeNull();
    expect(lireEssai(null, t)).toBeNull();

    const b = banc();
    b.ports.imprimante = imprimanteAvecEssai(b.ports.imprimante, () => lireEssai({ ecartBuse: -30, depuis: T0 - ESSAI_MAX_MS }, b.horloge.t));
    await b.avancer(10 * MIN, (ecoule) => {
      b.imprimante.status = { ...b.imprimante.status, progress: 0.2 + ecoule / (3000 * MIN) };
    });
    expect(b.imprimante.posts).toEqual([]);
  });
});

describe('redémarrage de la veille pendant une alerte', () => {
  it('l’état est repris : le lien d’avant marche encore, l’annulation part au délai', async () => {
    const a = banc();
    const jeton = await jusquaLaPause(a);
    const sauvegarde = a.etats.at(-1);
    expect(sauvegarde?.alerte?.empreintes).toHaveLength(1);

    const b = banc({ etat: sauvegarde, imprimante: a.imprimante, depart: a.horloge.t + MIN });
    expect(b.moteur.alerteOuverte).toBe(true);
    await b.avancer(10_000);
    expect(b.moteur.vue(jeton)).toMatchObject({ pauseVerifiee: true, photo: false });
    await b.avancer(10 * MIN);
    expect(a.imprimante.posts).toEqual(['POST /printer/print/pause', 'POST /printer/print/cancel']);
    expect(b.notifications.at(-1)!.texte).toBe('Impression annulée, vérifié.');
    expect(b.notifications.at(-1)!.decision).toBeNull();
  });

  it('un état trop vieux, abîmé ou d’une surveillance coupée n’est pas repris', async () => {
    const a = banc();
    await jusquaLaPause(a);
    const sauvegarde = a.etats.at(-1)!;
    expect(banc({ etat: sauvegarde, depart: a.horloge.t + 3 * 3_600_000 }).moteur.alerteOuverte).toBe(false);
    expect(banc({ etat: { ...sauvegarde, etat: { phase: 'paused_by_jarvis' } }, depart: a.horloge.t }).moteur.alerteOuverte).toBe(false);
    expect(banc({ etat: sauvegarde, reglage: { active: false }, depart: a.horloge.t }).moteur.alerteOuverte).toBe(false);
  });
});

describe('coupure de secours de la prise (seulement si une prise est réglée)', () => {
  async function muette(reglage: unknown, seuil: number | null) {
    const prise = new FakeShelly();
    prise.watts = 240;
    const b = banc({ reglage, prise, seuil });
    await b.avancer(MIN);
    expect(prise.calls).toEqual([]);
    b.imprimante.eteinte = true;
    await b.avancer(6 * MIN);
    return { b, prise };
  }

  it('option cochée, imprimante muette et chauffe mesurée : annonce, coupure, vérifiée', async () => {
    const { b, prise } = await muette({ active: true, coupureSecours: true }, 80);
    expect(prise.on).toBe(false);
    const textes = b.notifications.filter((n) => n.priorite === 'haute').map((n) => n.texte);
    expect(textes[0]).toContain('Je coupe sa prise dans 1 minute');
    expect(textes.at(-1)).toContain("Prise de l'imprimante coupée, vérifié.");
    expect(prise.calls.filter((c) => c.includes('on=true'))).toEqual([]);
  });

  it('option non cochée, ou seuil non réglé : jamais de coupure', async () => {
    for (const [reglage, seuil] of [
      [{ active: true, coupureSecours: false }, 80],
      [{ active: true, coupureSecours: true }, null],
    ] as const) {
      const { prise } = await muette(reglage, seuil);
      expect(prise.on).toBe(true);
      expect(prise.calls.filter((c) => c.includes('Switch.Set'))).toEqual([]);
    }
  });

  it('la page d’activation ne montre la case que si une prise est réglée', async () => {
    const b = banc({ prise: new FakeShelly(), seuil: 80 });
    expect(String((await b.moteur.repondreRequete(b.requete({ chemin: '/surveillance' })))?.corps)).toContain('Coupure de secours');
  });
});
