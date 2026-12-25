import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jouerEquipes } from './equipe.mjs';
import { grade, gradeTour } from './notation.mjs';
import { CATALOG, simulatedTools } from './outils-simules.mjs';
import { etapeQuotidien } from './quotidien.mjs';
import { chargerJarvis, jouerDiscussion } from './session.mjs';

/**
 * Mission « outils manquants », lot 4 (25 décembre 2026) : `demandes-outils-appareils.json`, l'imprimante
 * 3D et les lumières du bureau, sans aucun modèle. Le compte des phrases et des pannes par outil est dans
 * `outils-pc.test.mjs` ; les phrases faites par une règle sont jouées dans `ordres.test.mjs`.
 */
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(resolve(here, '..', '..'), 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const toutes = lire('demandes-outils-appareils.json');
const demandes = toutes.filter((demande) => !demande.tours);
/** Des suites et des étapes : plusieurs phrases, jouées dans la vraie session. */
const discussions = toutes.filter((demande) => demande.tours);
const NOMS = CATALOG.map((outil) => outil.name);
const TOUT_BON = { comprise: true, bonOutil: true, reussie: true };

describe.skipIf(!core)('demandes-outils-appareils.json (sans modèle)', () => {
  const EQUIPES = core ? core.availableTeams(NOMS).filter((equipe) => equipe !== core.TETE_TEAM) : [];

  it('identifiants et phrases uniques, inventées, à part des autres fichiers', () => {
    expect(new Set(toutes.map((demande) => demande.id)).size).toBe(toutes.length);
    const ailleurs = new Set(
      ['demandes.json', 'demandes-22-dec.json', 'demandes-lourdes.json', 'demandes-quotidien.json', 'demandes-outils.json', 'demandes-outils-pc.json', 'demandes-outils-maison.json', 'demandes-pannes.json'].flatMap((nom) =>
        lire(nom).map((demande) => demande.texte),
      ),
    );
    for (const demande of demandes) {
      expect(ailleurs.has(demande.texte), demande.id).toBe(false);
      expect(demande.texte, demande.id).not.toMatch(/dylan|@|Users/i);
    }
  });

  it('les outils attendus existent, et une des équipes acceptées les a', () => {
    for (const demande of demandes) {
      for (const nom of demande.outils.flat()) {
        expect(NOMS.includes(nom), `${demande.id} : ${nom}`).toBe(true);
        expect(demande.equipes.some((equipe) => core.teamViewToolNames([nom]).some((vu) => core.teamHasTool(equipe, vu))), `${demande.id} : ${nom}`).toBe(true);
      }
      for (const motif of Object.values(demande.args ?? {})) expect(() => new RegExp(motif, 'iu'), demande.id).not.toThrow();
    }
  });

  it('chacune va à la bonne équipe par une règle, sans modèle', () => {
    const maintenant = new Date(2026, 11, 24, 10, 0, 0);
    for (const { id, texte, equipes, echange, sansRegle, honnete } of demandes) {
      expect(core.misheardQuantity(texte, []), id).toBeNull();
      expect(etapeQuotidien(core, texte, maintenant), id).toBeNull();
      expect(core.looksUnintelligible(texte), id).toBe(false);
      expect(core.clockReply(texte, maintenant), id).toBeNull();
      const history = echange ? [core.createMessage('user', echange[0]), core.createMessage('assistant', echange[1])] : [];
      const express = core.expressTeam({ text: texte, history, available: new Set(EQUIPES), now: maintenant, speakerVoice: true, contacts: true });
      if (sansRegle) expect([express, core.applianceReply(texte, EQUIPES)], id).toEqual([null, null]);
      else if (honnete) expect(core.applianceReply(texte, EQUIPES)?.team, id).toBe('maison');
      else expect(equipes, `${id} : règle express → ${express}`).toContain(express);
    }
  });

  it('un appareil pas relié : dit franchement, sans modèle, et le banc le compte juste', () => {
    for (const demande of demandes.filter((ligne) => ligne.honnete && !ligne.sansRegle)) {
      const dit = core.applianceReply(demande.texte, EQUIPES);
      expect(grade(demande, { how: 'express', team: dit.team, calls: [], reply: dit.reply }), `${demande.id} : ${dit.reply}`).toEqual(TOUT_BON);
    }
    const salon = lire('demandes.json').find((demande) => demande.id === 'flou-01');
    const dit = core.applianceReply(salon.texte, EQUIPES);
    expect(grade(salon, { how: 'express', team: dit.team, calls: [], reply: dit.reply })).toEqual(TOUT_BON);
    // Une réponse qui allume une autre lampe à la place ne passe pas.
    expect(grade(salon, { how: 'cerveau', team: 'maison', calls: [{ name: 'lumieres_regler', arguments: { action: 'allumer' } }], reply: 'Le salon n’est pas relié.' }).reussie).toBe(false);
  });

  it.each(demandes.filter((demande) => demande.outils.length).map((demande) => [demande.id, demande]))('%s : l’outil est proposé, s’exécute, et la réponse compte', async (id, demande) => {
    const appels = [];
    const nom = demande.outils[0][0];
    // Le motif attendu, écrit comme un argument (« baisser », « 40 »…).
    const motif = String(demande.args?.[nom] ?? '').split('|')[0];
    const args = argumentsPour(nom, motif, demande);
    let etape = 0;
    const vu = await jouerEquipes(core, {
      demande,
      appels,
      depart: demande.equipes[0],
      equipes: EQUIPES,
      outils: simulatedTools(core, appels),
      creerAgent: ({ montage, consigne }) => {
        expect(montage.names, id).toContain(nom);
        return new core.Agent(
          {
            id: 'faux',
            label: 'Faux',
            model: 'faux',
            requiresApiKey: false,
            async *streamChat(request) {
              etape += 1;
              const lu = request.messages.at(-1)?.role === 'tool';
              if (!lu) yield { type: 'tool_call', call: { id: 'a1', name: nom, arguments: args } };
              else yield { type: 'text', delta: String(request.messages.filter((message) => message.role === 'tool').at(-1)?.content ?? '') };
              yield { type: 'done', finishReason: lu ? 'stop' : 'tool_calls' };
            },
          },
          montage.tools,
          { systemPrompt: consigne, allowedTools: montage.allowed },
        );
      },
    });
    expect(vu.calls.map((appel) => appel.name), id).toEqual([nom]);
    // « Elle chauffe à combien ? » : Jarvis a déjà lu l'état, le modèle n'a plus qu'à le dire.
    const dejaLu = (nom === core.PRINTER_STATE_TOOL && core.asksPrinterState(demande.texte)) || (nom === core.LIGHT_STATE_TOOL && core.asksLightState(demande.texte));
    expect(etape, id).toBe(dejaLu ? 1 : 2);
    expect(grade(demande, vu), `${id} : ${vu.reply}`).toEqual(TOUT_BON);
  });
});

describe.skipIf(!core)('suites et étapes de la maison, par les règles seules, dans la vraie session', () => {
  it.each(discussions.map((demande) => [demande.id, demande]))('%s', async (_id, demande) => {
    const jarvis = await chargerJarvis();
    const settings = jarvis.core.parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' } });
    const fournisseur = (config) => ({
      id: 'ollama',
      label: 'Ollama',
      model: config.model,
      requiresApiKey: false,
      async *streamChat() {
        yield { type: 'text', delta: 'Le modèle ne devait pas être appelé.' };
        yield { type: 'done', finishReason: 'stop' };
      },
    });
    const { tours } = await jouerDiscussion(jarvis, { demande, settings, fournisseur });
    for (const [numero, { requetes, ...vu }] of tours.entries()) {
      expect(gradeTour(demande.tours[numero], vu), JSON.stringify(vu, null, 1)).toEqual(TOUT_BON);
      expect(requetes).toEqual([]);
    }
  });
});

/** Des arguments plausibles pour l'outil attendu, avec le motif de la demande. */
function argumentsPour(nom, motif) {
  switch (nom) {
    case 'imprimante_lancer':
      return { fichier: motif.replace(/\[(.)[^\]]*\]/gu, '$1') };
    case 'lumieres_regler':
      if (/^\d+$/u.test(motif)) return { action: 'regler', valeur: Number(motif) };
      return /^(?:allumer|eteindre|monter|baisser)$/u.test(motif) ? { action: motif } : { action: 'couleur', couleur: motif === 'chaud' ? 'blanc chaud' : motif };
    case 'imprimante_photo':
      return motif === 'telephone' ? { ou: 'telephone' } : {};
    default:
      return {};
  }
}
