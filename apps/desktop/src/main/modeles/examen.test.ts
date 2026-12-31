import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EXAMEN_DISCUTER, EXAMEN_EQUIPE, type BenchTaskResult, type ChatRequest, type LLMProvider } from '@jarvis/core';
import { ExamenModeles, type ExamenDeps } from './examen.js';

let dossier = '';
beforeEach(async () => (dossier = await mkdtemp(join(tmpdir(), 'examen-'))));
afterEach(() => rm(dossier, { recursive: true, force: true }));

const file = (): string => join(dossier, 'modeles', 'examens.json');
/** Un faux modèle : la bonne réponse, ou ce qu'on lui dit de répondre. */
function modele(repond?: (demande: ChatRequest) => string | Promise<string>): LLMProvider {
  const juste = ({ messages, maxTokens }: ChatRequest): string => {
    const texte = messages.at(-1)!.content;
    if (maxTokens === 12) return EXAMEN_EQUIPE.find((un) => texte.includes(un.texte))!.equipes[0]!;
    const dit = EXAMEN_DISCUTER.flat().find((un) => un.texte === texte)!.dit;
    return dit.startsWith('19') ? '1926' : dit.split('|')[0]!;
  };
  return {
    id: 'ollama', label: 'faux', model: 'faux', requiresApiKey: false,
    async *streamChat(demande) {
      yield { type: 'text', delta: await (repond ?? juste)(demande) };
      yield { type: 'done', finishReason: 'stop' };
    },
  };
}
const tache = (kind: BenchTaskResult['kind'], ok: boolean | null): BenchTaskResult => ({ id: kind, label: kind, kind, ok, detail: '', durationMs: 1, outputTokPerSec: null, calls: 1 });
const rendus: string[] = [];
function service(plus: Partial<ExamenDeps> = {}): ExamenModeles {
  rendus.length = 0;
  return new ExamenModeles({ file, installe: async (nom) => nom === 'neuf:32b', fournisseur: () => modele(), banc: async () => [tache('tool-call', true), tache('edit', true), tache('fix', null)], decharger: async (nom) => rendus.push(nom), occupe: () => null, veilleMs: 5, ...plus });
}
async function fini(examen: ExamenModeles): Promise<Awaited<ReturnType<ExamenModeles['etat']>>> {
  for (let i = 0; i < 400; i += 1) {
    const etat = await examen.etat();
    if (!etat.enCours) return etat;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('l’examen ne finit pas');
}

describe('l’examen d’un modèle installé (carte 14)', () => {
  it('note les quatre épreuves, garde le résultat et rend la carte graphique', async () => {
    const examen = service();
    expect((await examen.lancer('neuf:32b')).enCours).toMatchObject({ modele: 'neuf:32b' });
    const { examens, dit } = await fini(examen);
    expect(dit).toBeNull();
    expect(examens).toHaveLength(1);
    expect(examens[0]).toMatchObject({ modele: 'neuf:32b', notes: { discuter: { reussies: 9, total: 9 }, equipe: { reussies: 20, total: 20 }, outils: { reussies: 1, total: 1 }, code: { reussies: 1, total: 1 } } });
    expect(rendus).toEqual(['neuf:32b']);
    // Relu après un redémarrage.
    expect((await service().etat()).examens).toEqual(examens);
  });

  it('un modèle absent d’Ollama n’est ni téléchargé ni appelé', async () => {
    const examen = service({ fournisseur: () => { throw new Error('appelé'); } });
    const etat = await examen.lancer('pas-la:70b');
    expect(etat.enCours).toBeNull();
    expect(etat.dit).toContain('ne télécharge rien sans ton accord');
  });

  it('un jeu s’ouvre : l’examen s’arrête, rend la carte, et ne garde pas une moitié de note', async () => {
    let jeu = false;
    const examen = service({ occupe: () => (jeu ? 'Un jeu est ouvert.' : null), fournisseur: () => modele(async () => { await new Promise((r) => setTimeout(r, 20)); return 'pin'; }) });
    await examen.lancer('neuf:32b');
    jeu = true;
    const { examens, dit } = await fini(examen);
    expect(examens).toEqual([]);
    expect(dit).toBe('Un jeu est ouvert. J’ai arrêté l’examen : relance-le après.');
    expect(rendus).toEqual(['neuf:32b']);
    expect((await examen.lancer('neuf:32b')).dit).toContain('Un jeu est ouvert.');
  });

  it('le modèle dont Jarvis se sert reste chargé après un examen coupé par une discussion', async () => {
    let parle = false;
    const examen = service({ garder: () => true, occupe: () => (parle ? 'Je suis occupé avec toi.' : null), fournisseur: () => modele(async () => { await new Promise((r) => setTimeout(r, 20)); return 'pin'; }) });
    await examen.lancer('neuf:32b');
    expect(examen.passe).toBe(true);
    parle = true;
    await fini(examen);
    expect(examen.passe).toBe(false);
    expect(rendus).toEqual([]);
  });

  it('la carte graphique n’est pas rendue par l’autre serveur : rien n’est chargé', async () => {
    const examen = service({ preparer: async () => { throw new Error('Strata garde la carte graphique.'); }, fournisseur: () => { throw new Error('appelé'); } });
    await examen.lancer('neuf:32b');
    expect(await fini(examen)).toMatchObject({ examens: [], dit: 'Strata garde la carte graphique.' });
  });

  it('arrêté à la main, ou le modèle tombe en panne : c’est dit, rien n’est noté', async () => {
    const lent = service({ fournisseur: () => modele(async () => { await new Promise((r) => setTimeout(r, 15)); return 'pin'; }) });
    await lent.lancer('neuf:32b');
    lent.arreter();
    expect(await fini(lent)).toMatchObject({ examens: [], dit: 'Examen arrêté.' });
    const panne = service({ fournisseur: () => ({ ...modele(), async *streamChat() { yield { type: 'error', message: 'Ollama ne répond pas.' }; } }) });
    await panne.lancer('neuf:32b');
    expect(await fini(panne)).toMatchObject({ examens: [], dit: 'Ollama ne répond pas.' });
  });

  it('le modèle d’avant est gardé par rôle, et un fichier abîmé ne casse rien', async () => {
    const examen = service();
    await examen.remplace('tete', { modele: 'ancien:35b', retour: [{ chemin: ['orchestra', 'qwen4Model'] }] });
    await examen.remplace('discussion', { modele: '', retour: [] });
    expect((await service().etat()).avant).toEqual({ tete: 'ancien:35b' });
    expect(await service().retour('tete')).toEqual([{ chemin: ['orchestra', 'qwen4Model'] }]);
    expect(await service().retour('code')).toBeNull();
    expect(JSON.parse(await readFile(file(), 'utf8'))).toMatchObject({ version: 1 });
    // Le chef d'orchestre a été allumé depuis : revenir ne changerait rien, le bouton ne se montre pas.
    expect((await service({ revient: () => false }).etat()).avant).toEqual({});
    await writeFile(file(), '{');
    expect(await service().etat()).toEqual({ examens: [], avant: {}, enCours: null, dit: null });
  });
});
