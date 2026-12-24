import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jouerEquipes } from './equipe.mjs';
import { grade } from './notation.mjs';
import { CATALOG, simulatedTools } from './outils-simules.mjs';
import { etapeQuotidien } from './quotidien.mjs';

/**
 * Mission « outils manquants », lot 3b (24 décembre 2026) : `demandes-outils-maison.json`, sans aucun
 * modèle. Le compte des phrases et des pannes par outil est dans `outils-pc.test.mjs`.
 */
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(resolve(here, '..', '..'), 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const demandes = lire('demandes-outils-maison.json');
const NOMS = CATALOG.map((outil) => outil.name);
const TOUT_BON = { comprise: true, bonOutil: true, reussie: true };

describe.skipIf(!core)('demandes-outils-maison.json (sans modèle)', () => {
  const EQUIPES = core ? core.availableTeams(NOMS).filter((equipe) => equipe !== core.TETE_TEAM) : [];

  it('identifiants et phrases uniques, inventées, à part des autres fichiers', () => {
    expect(new Set(demandes.map((demande) => demande.id)).size).toBe(demandes.length);
    const ailleurs = new Set(
      ['demandes.json', 'demandes-22-dec.json', 'demandes-lourdes.json', 'demandes-quotidien.json', 'demandes-outils.json', 'demandes-outils-pc.json', 'demandes-pannes.json'].flatMap((nom) =>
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
      for (const nom of [demande.outil, ...demande.outils.flat()]) {
        expect(NOMS.includes(nom), `${demande.id} : ${nom}`).toBe(true);
        expect(demande.equipes.some((equipe) => core.teamViewToolNames([nom]).some((vu) => core.teamHasTool(equipe, vu))), `${demande.id} : ${nom}`).toBe(true);
      }
      for (const motif of Object.values(demande.args ?? {})) expect(() => new RegExp(motif, 'iu'), demande.id).not.toThrow();
    }
  });

  it('chacune va à la bonne équipe par une règle, sans modèle', () => {
    const maintenant = new Date(2026, 11, 24, 10, 0, 0);
    for (const { id, texte, equipes, echange, sansRegle } of demandes) {
      expect(core.misheardQuantity(texte, []), id).toBeNull();
      expect(etapeQuotidien(core, texte, maintenant), id).toBeNull();
      expect(core.looksUnintelligible(texte), id).toBe(false);
      expect(core.clockReply(texte, maintenant), id).toBeNull();
      const history = echange ? [core.createMessage('user', echange[0]), core.createMessage('assistant', echange[1])] : [];
      const express = core.expressTeam({ text: texte, history, available: new Set(EQUIPES), now: maintenant, speakerVoice: true, contacts: true });
      if (sansRegle) expect(express, id).toBeNull();
      else expect(equipes, `${id} : règle express → ${express}`).toContain(express);
    }
  });

  it.each(demandes.map((demande) => [demande.id, demande]))('%s : l’outil est proposé, s’exécute, et la réponse compte', async (id, demande) => {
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
              // « C'est quoi le numéro de… » : Jarvis a déjà lu le contact, le modèle n'a plus qu'à le dire.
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
    expect(etape, id).toBe(nom === 'contact_trouver' ? 1 : 2);
    expect(grade(demande, vu), `${id} : ${vu.reply}`).toEqual(TOUT_BON);
  });
});

/** Des arguments plausibles pour l'outil attendu, avec le motif de la demande. */
function argumentsPour(nom, motif, demande) {
  const enceinte = /salon/i.test(demande.texte) ? 'salon' : 'chambre';
  switch (nom) {
    case 'volume_enceinte':
      return /^\d+$/.test(motif) ? { action: 'regler', valeur: Number(motif), enceinte } : { action: motif, enceinte };
    case 'annonce_vocale':
      return { message: `Essai : ${motif}`, enceinte: 'toutes' };
    case 'choisir_enceinte':
      return motif ? { enceinte: motif } : {};
    case 'images_dernieres':
      return { nombre: 3 };
    case 'image_montrer':
      return motif === 'telephone' ? { ou: 'telephone' } : {};
    case 'image_refaire':
      return { changement: motif };
    case 'musique_chercher':
      return { recherche: motif };
    case 'file_attente_ajouter':
      return motif ? { titre: motif } : {};
    case 'playlist_ajouter':
      return { playlist: motif };
    case 'contact_trouver':
      return { nom: motif };
    case 'piece_jointe_lire':
      return motif ? { mail: motif } : {};
    case 'piece_jointe_enregistrer':
      return motif === 'document' ? { dossier: 'Documents' } : motif ? { mail: motif } : {};
    default:
      return {};
  }
}
