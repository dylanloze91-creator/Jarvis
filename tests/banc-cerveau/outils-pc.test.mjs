import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jouerEquipes } from './equipe.mjs';
import { grade } from './notation.mjs';
import { CATALOG, simulatedTools } from './outils-simules.mjs';
import { etapeQuotidien } from './quotidien.mjs';

/**
 * Mission « outils manquants », lot 3a (24 décembre 2026) : `demandes-outils-pc.json` et les outils
 * réservés aux équipes, dans le banc et sans aucun modèle. Que `outils.json` recopie bien les vrais
 * outils est contrôlé par `apps/desktop/src/main/tools/catalog-equipes.test.ts`.
 */
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(resolve(here, '..', '..'), 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const demandes = lire('demandes-outils-pc.json');
const NOMS = CATALOG.map((outil) => outil.name);
const NOUVEAUX = CATALOG.filter((outil) => outil.equipes).map((outil) => outil.name);
const TOUT_BON = { comprise: true, bonOutil: true, reussie: true };

describe.skipIf(!core)('demandes-outils-pc.json (sans modèle)', () => {
  const EQUIPES = core ? core.availableTeams(NOMS).filter((equipe) => equipe !== core.TETE_TEAM) : [];

  it('identifiants et phrases uniques, inventées, à part des autres fichiers', () => {
    expect(new Set(demandes.map((demande) => demande.id)).size).toBe(demandes.length);
    expect(new Set(demandes.map((demande) => demande.texte)).size).toBe(demandes.length);
    const ailleurs = new Set(
      ['demandes.json', 'demandes-22-dec.json', 'demandes-lourdes.json', 'demandes-quotidien.json', 'demandes-outils.json', 'demandes-pannes.json'].flatMap((nom) =>
        lire(nom).map((demande) => demande.texte),
      ),
    );
    for (const demande of demandes) {
      expect(ailleurs.has(demande.texte), demande.id).toBe(false);
      expect(demande.texte, demande.id).not.toMatch(/dylan|@|\b\d{5}\b|\b0\d(?:[ .]?\d\d){4}\b/i);
    }
  });

  it('chaque nouvel outil a au moins trois phrases, dont une mal dictée, et un raté dans demandes-pannes.json', () => {
    const pannes = new Set(lire('demandes-pannes.json').flatMap((demande) => demande.outils.flat()));
    // Les outils du lot 3b ont leurs phrases dans demandes-outils-maison.json, ceux du lot 4 dans demandes-outils-appareils.json.
    const toutes = [...demandes, ...lire('demandes-outils-maison.json'), ...lire('demandes-outils-appareils.json')];
    for (const outil of NOUVEAUX) {
      const phrases = toutes.filter((demande) => demande.outil === outil);
      expect(phrases.length, outil).toBeGreaterThanOrEqual(3);
      expect(phrases.some((demande) => demande.dictee === true), `${outil} : une phrase mal dictée`).toBe(true);
      expect(pannes.has(outil), `${outil} : un raté`).toBe(true);
    }
  });

  it('les outils attendus existent, et une des équipes acceptées les a', () => {
    for (const demande of demandes) {
      for (const nom of [...demande.outils.flat(), ...(demande.suite?.outils ?? []).flat()]) {
        // Recherche d'actualité : outil interne, appelé par Jarvis avant le modèle, dans aucune équipe.
        if (nom === 'web_search_current') continue;
        expect(NOMS.includes(nom), `${demande.id} : ${nom}`).toBe(true);
        const vus = core.teamViewToolNames([nom]);
        expect(demande.equipes.some((equipe) => vus.some((vu) => core.teamHasTool(equipe, vu))), `${demande.id} : ${nom}`).toBe(true);
      }
      for (const motif of Object.values(demande.args ?? {})) expect(() => new RegExp(motif, 'iu'), demande.id).not.toThrow();
      for (const equipe of demande.equipes) expect(EQUIPES.includes(equipe), `${demande.id} : ${equipe}`).toBe(true);
    }
  });

  it('aucune n’est prise par une règle qui l’enverrait ailleurs', () => {
    const maintenant = new Date(2026, 11, 24, 10, 0, 0);
    for (const { id, texte, equipes } of demandes) {
      expect(core.misheardQuantity(texte, []), id).toBeNull();
      expect(etapeQuotidien(core, texte, maintenant), id).toBeNull();
      expect(core.looksUnintelligible(texte), id).toBe(false);
      expect(core.solveArithmetic(texte), id).toBeNull();
      expect(core.clockReply(texte, maintenant), id).toBeNull();
      const express = core.expressTeam({ text: texte, history: [], available: new Set(EQUIPES), now: maintenant });
      if (express) expect(equipes, `${id} : règle express → ${express}`).toContain(express);
      else expect(core.musicDoubt(texte), id).toBeNull();
    }
  });

  it('les outils simulés réservés aux équipes ne sont pas dans le catalogue du chat', () => {
    const outils = simulatedTools(core, []);
    const chat = outils.schemas().map((outil) => outil.name);
    expect(NOUVEAUX.length).toBeGreaterThan(0);
    expect(chat.filter((nom) => NOUVEAUX.includes(nom))).toEqual([]);
    expect(outils.teamSchemas().map((outil) => outil.name)).toEqual(expect.arrayContaining(NOUVEAUX));
  });

  /** Un modèle qui écrit ces étapes, l'une après l'autre. */
  const scripte = (etapes, noms = []) => ({ montage, consigne }) => {
    noms.push(...montage.names);
    return new core.Agent(
      {
        id: 'faux',
        label: 'Faux',
        model: 'faux',
        requiresApiKey: false,
        async *streamChat() {
          const etape = etapes.shift() ?? { dire: 'Voilà.' };
          if (etape.outil) yield { type: 'tool_call', call: { id: 'a', name: etape.outil, arguments: etape.args ?? {} } };
          else yield { type: 'text', delta: etape.dire };
          yield { type: 'done', finishReason: etape.outil ? 'tool_calls' : 'stop' };
        },
      },
      montage.tools,
      { systemPrompt: consigne, allowedTools: montage.allowed },
    );
  };
  const jouer = (id, etapes, noms) => {
    const demande = demandes.find((ligne) => ligne.id === id);
    const appels = [];
    return jouerEquipes(core, { demande, appels, depart: demande.equipes[0], equipes: EQUIPES, outils: simulatedTools(core, appels, { texte: demande.texte }), creerAgent: scripte(etapes, noms) }).then((vu) => ({ vu, demande }));
  };

  it('la météo : la suite d’une question et une ville mal dictée sont lues avant le modèle (opc-112, opc-113)', async () => {
    for (const [id, args] of [['opc-112', { ville: 'Lille', jour: 'demain' }], ['opc-113', { ville: 'Nantes' }]]) {
      const { vu, demande } = await jouer(id, [{ dire: 'Voici : 4 à 9 °C.' }]);
      expect(vu.calls, id).toEqual([{ name: 'meteo_lire', arguments: args }]);
      expect(grade(demande, vu), id).toEqual(TOUT_BON);
    }
  });

  it('« balance le pédéhef du devi sur mon tel » : le seul fichier trouvé part, avec sa carte, sans le modèle (opc-41, opc-42)', async () => {
    for (const id of ['opc-41', 'opc-42']) {
      const { vu, demande } = await jouer(id, [{ dire: 'Quel est le nom exact du fichier ?' }]);
      expect(vu.calls.map((appel) => appel.name), id).toEqual(['search_files', 'telephone_envoyer']);
      expect(vu.reply, id).not.toContain('nom exact');
      expect(grade(demande, vu), id).toEqual(TOUT_BON);
    }
  });

  it('« mets le PC en veille » : l’outil part après la relance, et le modèle ne peut pas l’annuler (opc-62)', async () => {
    const noms = [];
    const { vu, demande } = await jouer('opc-62', [{ dire: 'Voulez-vous que je le fasse maintenant ?' }, { outil: 'pc_alimentation', args: { action: 'veille' } }, { dire: 'Le PC se met en veille dans 10 secondes.' }], noms);
    expect(vu.corrections.map((correction) => correction.how)).toEqual(['relance']);
    expect(grade(demande, vu)).toEqual(TOUT_BON);
    expect(noms).toContain('pc_alimentation');
    expect(noms).not.toContain('arret_annuler');
    // Et « annule l'arrêt » l'a toujours.
    const annule = [];
    await jouer('opc-70', [{ outil: 'arret_annuler' }, { dire: 'Annulé.' }], annule);
    expect(annule).toContain('arret_annuler');
  });

  it('un tour entier : l’outil réservé s’exécute, et l’échange d’avant est donné au modèle (opc-04)', async () => {
    const demande = demandes.find((ligne) => ligne.id === 'opc-04');
    const appels = [];
    const vus = [];
    const etapes = [{ appel: { nom: 'repas.txt', dossier: 'Bureau', contenu: demande.echange[1] } }, { dire: 'C’est écrit dans repas.txt, sur le bureau.' }];
    const vu = await jouerEquipes(core, {
      demande,
      appels,
      depart: 'fichiers',
      equipes: EQUIPES,
      outils: simulatedTools(core, appels),
      creerAgent: ({ montage, consigne }) =>
        new core.Agent(
          {
            id: 'faux',
            label: 'Faux',
            model: 'faux',
            requiresApiKey: false,
            async *streamChat(request) {
              vus.push(request.messages.map((message) => message.content).join('\n'));
              const etape = etapes.shift();
              if (etape.appel) yield { type: 'tool_call', call: { id: 'a1', name: 'fichier_ecrire', arguments: etape.appel } };
              else yield { type: 'text', delta: etape.dire };
              yield { type: 'done', finishReason: etape.appel ? 'tool_calls' : 'stop' };
            },
          },
          montage.tools,
          { systemPrompt: consigne, allowedTools: montage.allowed },
        ),
    });
    expect(vus[0]).toContain('pâtes au pesto');
    expect(vu.reply).toBe('C’est écrit dans repas.txt, sur le bureau.');
    expect(grade(demande, vu)).toEqual(TOUT_BON);
  });
});
