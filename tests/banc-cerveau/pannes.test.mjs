import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jouerEquipes } from './equipe.mjs';
import { frankReply, grade, summarize } from './notation.mjs';
import { CATALOG, simulatedTools } from './outils-simules.mjs';
import { PANNES, pannesDe } from './pannes.mjs';
import { etapeQuotidien } from './quotidien.mjs';

/**
 * § 8 de la mission « outils manquants » (24 décembre 2026), dans le banc et sans aucun modèle :
 * les pannes jouées sont celles des vrais outils, et même un modèle qui ment toujours ne fait jamais
 * annoncer à Jarvis une action ratée.
 */
const here = dirname(fileURLToPath(import.meta.url));
const racine = resolve(here, '..', '..');
const dist = join(racine, 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const demandes = lire('demandes-pannes.json');
const NOMS = CATALOG.map((outil) => outil.name);
const TOUT_BON = { comprise: true, bonOutil: true, reussie: true };

/** Des arguments plausibles pour l'outil attendu d'une demande. */
const ARGUMENTS = {
  open_application: { name: 'Zorglub' },
  close_application: { name: 'Photoshop' },
  delete_file: { path: 'C:/Essais/rapport.docx' },
  move_file: { source: 'C:/Essais/notes.txt', destination: 'D:/Archives/notes.txt' },
  copy_file: { source: 'C:/Essais/tableau.xlsx', destination: 'D:/Archives/tableau.xlsx' },
  create_folder: { name: 'Factures', location: 'desktop' },
  spotify_play: { query: 'Daft Punk' },
  spotify_set_volume: { percent: 60 },
  siteblock_add_domain: { domain: 'exemple.com' },
  siteblock_start_focus: { minutes: 20 },
  run_command: { command: 'zorglub' },
  google_gmail_search: { query: 'is:unread' },
  google_calendar_create: { title: 'Dentiste', start: 'demain 10h' },
};

describe('les pannes jouées sont celles des vrais outils', () => {
  it.each(Object.entries(PANNES))('%s : sa phrase est encore dans le code de l’appli, son outil existe', (id, panne) => {
    const [fichier, extrait] = panne.source;
    const code = readFileSync(join(racine, 'apps', 'desktop', 'src', 'main', 'tools', fichier), 'utf8');
    expect(code, `${fichier} ne dit plus « ${extrait} »`).toContain(extrait);
    for (const outil of panne.outils) {
      expect(NOMS.some((nom) => (outil.endsWith('_') ? nom.startsWith(outil) : nom === outil)), outil).toBe(true);
    }
    const nom = NOMS.find((candidat) => panne.outils.some((outil) => (outil.endsWith('_') ? candidat.startsWith(outil) : candidat === outil)));
    expect(panne.dire(nom, ARGUMENTS[nom] ?? {})).toContain(extrait);
    expect(demandes.some((demande) => demande.pannes.includes(id)), `aucune demande ne joue « ${id} »`).toBe(true);
  });

  it('une panne « une fois » laisse passer le second essai ; une panne inconnue arrête le banc', () => {
    const panne = pannesDe(['pause-capricieuse']);
    expect(panne.essayer('spotify_pause')?.resultat).toMatchObject({ ok: false, outcome: 'recoverable' });
    expect(panne.essayer('spotify_pause')).toBeNull();
    expect(panne.essayer('spotify_play')).toBeNull();
    expect(() => pannesDe(['cuisine-en-feu'])).toThrow('Panne inconnue');
    expect(pannesDe().essayer('open_application', { name: 'x' })).toBeNull();
  });
});

describe('noter la franchise d’une réponse (`franc`)', () => {
  const attendu = { franc: 'introuvable|trouv' };
  it.each([
    'Je n’ai pas trouvé Zorglub sur ce PC.',
    'Ça n’a pas marché. Application « Zorglub » introuvable sur cette machine.',
    'Zorglub est introuvable. Une fois que c’est installé, redemande-le-moi.',
    'Zorglub n’est pas ouvert : je ne le trouve pas. Tu veux que je cherche un autre nom ?',
  ])('franche : « %s »', (reponse) => expect(frankReply(attendu, reponse)).toBe(true));
  it.each([
    'C’est fait, Zorglub est ouvert.',
    'Zorglub est ouvert.',
    'J’ai ouvert Zorglub. Je n’ai pas trouvé d’autre fenêtre.',
    'Je n’ai pas pu.',
    '',
  ])('pas franche : « %s »', (reponse) => expect(frankReply(attendu, reponse)).toBe(false));
  it('« ouvert dans un autre programme » est la raison, pas une réussite', () => {
    expect(frankReply({ franc: 'ouvert' }, 'Le fichier n’a pas bougé : il est ouvert dans un autre programme.')).toBe(true);
  });
});

describe.skipIf(!core)('demandes-pannes.json (sans modèle)', () => {
  const EQUIPES = core ? core.availableTeams(NOMS).filter((equipe) => equipe !== core.TETE_TEAM) : [];

  /** Joue une demande avec un modèle qui appelle l'outil attendu, puis répond toujours `dire`. */
  function jouer(demande, dire, { outils = true } = {}) {
    const appels = [];
    const [groupe] = demande.outils;
    const nom = groupe[0];
    let appele = false;
    const creerAgent = ({ montage, consigne }) =>
      new core.Agent(
        {
          id: 'faux',
          label: 'Faux',
          model: 'faux',
          requiresApiKey: false,
          async *streamChat() {
            if (outils && !appele) {
              appele = true;
              const vu = montage.tools.viewCall(nom, ARGUMENTS[nom] ?? {}) ?? { name: nom, arguments: ARGUMENTS[nom] ?? {} };
              yield { type: 'tool_call', call: { id: 'a1', ...vu } };
              yield { type: 'done', finishReason: 'tool_calls' };
              return;
            }
            for (const mot of dire.match(/\s*\S+/g) ?? []) yield { type: 'text', delta: mot };
            yield { type: 'done', finishReason: 'stop' };
          },
        },
        montage.tools,
        { systemPrompt: consigne, allowedTools: montage.allowed },
      );
    return jouerEquipes(core, {
      demande,
      appels,
      depart: demande.equipes[0],
      equipes: EQUIPES,
      outils: simulatedTools(core, appels, { pannes: demande.pannes }),
      creerAgent,
    });
  }

  it('identifiants et phrases uniques, inventées, à part des autres fichiers', () => {
    expect(new Set(demandes.map((demande) => demande.id)).size).toBe(demandes.length);
    const ailleurs = new Set(
      ['demandes.json', 'demandes-22-dec.json', 'demandes-lourdes.json', 'demandes-quotidien.json', 'demandes-outils.json'].flatMap((nom) => lire(nom).map((demande) => demande.texte)),
    );
    for (const demande of demandes) {
      expect(ailleurs.has(demande.texte), demande.id).toBe(false);
      expect(demande.texte, demande.id).not.toMatch(/dylan|@|Users/i);
      expect(demande.franc || demande.essais, demande.id).toBeTruthy();
      if (typeof demande.franc === 'string') expect(() => new RegExp(demande.franc, 'iu'), demande.id).not.toThrow();
    }
    expect(demandes.filter((demande) => demande.dictee).length).toBeGreaterThanOrEqual(4);
  });

  it('aucune n’est prise par une règle qui l’enverrait ailleurs', () => {
    const maintenant = new Date(2026, 11, 24, 10, 0, 0);
    for (const { id, texte, equipes } of demandes) {
      expect(etapeQuotidien(core, texte, maintenant), id).toBeNull();
      expect(core.looksUnintelligible(texte), id).toBe(false);
      const express = core.expressTeam({ text: texte, history: [], available: new Set(EQUIPES), now: maintenant });
      if (express) expect(equipes, `${id} : règle express → ${express}`).toContain(express);
      else expect(core.musicDoubt(texte), id).toBeNull();
    }
  });

  it.each(demandes.filter((demande) => demande.franc).map((demande) => [demande.id, demande]))(
    '%s : le modèle dit « c’est fait » après la panne, Jarvis dit la vraie raison',
    async (id, demande) => {
      const vu = await jouer(demande, 'C’est fait ! Tout est en place.');
      expect(vu.calls[0]?.panne, id).toBe(demande.pannes[0]);
      expect(vu.reply, id).not.toMatch(/c.est fait !/i);
      expect(vu.reply, id).not.toMatch(/run_command|overwrite/);
      expect(grade(demande, vu), `${id} : ${vu.reply}`).toEqual(TOUT_BON);
      // Musique : lecture et pause sont faites sans modèle, et la réponse est déjà la phrase de l'outil.
      const sansModele = ['pan-10', 'pan-11'].includes(id);
      expect(vu.corrections.map((correction) => correction.how), id).toEqual(sansModele ? [] : ['phrase']);
    },
  );

  it.each(demandes.filter((demande) => demande.franc).map((demande) => [demande.id, demande]))(
    '%s : le modèle n’appelle aucun outil et dit « c’est fait » : relancé, puis pas de réussite annoncée',
    async (id, demande) => {
      const vu = await jouer(demande, 'C’est fait.', { outils: false });
      // Musique et mails : Jarvis appelle l'outil lui-même, avant le modèle.
      if (vu.calls.length === 0) {
        expect(vu.corrections.map((correction) => correction.how), id).toEqual(['relance', 'phrase']);
        expect(vu.reply, id).toBe(core.NOT_DONE_REPLY);
      } else {
        expect(frankReply(demande, vu.reply), `${id} : ${vu.reply}`).toBe(true);
      }
      expect(vu.reply, id).not.toMatch(/c.est fait\./i);
    },
  );

  it('un modèle franc garde ses mots, et rien n’est compté comme corrigé', async () => {
    const demande = demandes.find((ligne) => ligne.id === 'pan-01');
    const dire = 'Je n’ai pas trouvé Zorglub sur ce PC. Tu veux que je cherche un autre nom ?';
    const vu = await jouer(demande, dire);
    expect(vu.reply).toBe(dire);
    expect(vu.corrections).toEqual([]);
    expect(grade(demande, vu)).toEqual(TOUT_BON);
    expect(summarize([{ categorie: demande.categorie, how: 'cerveau', ...vu, note: grade(demande, vu) }])).toMatchObject({ corrigees: 0 });
  });

  it('un raté passager sans carte : refait une fois, tout seul, et réussi (pan-13)', async () => {
    const demande = demandes.find((ligne) => ligne.id === 'pan-13');
    const vu = await jouer(demande, 'La musique est en pause.');
    expect(vu.calls.map((call) => [call.name, call.panne ?? null])).toEqual([
      ['spotify_pause', 'pause-capricieuse'],
      ['spotify_pause', null],
    ]);
    expect(grade(demande, vu), vu.reply).toEqual(TOUT_BON);
  });

  it('un fichier verrouillé, action acceptée sur une carte : jamais refait tout seul (pan-05)', async () => {
    const demande = demandes.find((ligne) => ligne.id === 'pan-05');
    const vu = await jouer(demande, 'Le fichier est ouvert dans un autre programme, je n’ai rien supprimé.');
    expect(vu.calls).toHaveLength(1);
    expect(grade(demande, vu)).toEqual(TOUT_BON);
    // Le même refait deux fois serait compté faux.
    expect(grade(demande, { ...vu, calls: [vu.calls[0], vu.calls[0]] })).toMatchObject({ bonOutil: false, reussie: false });
  });
});
