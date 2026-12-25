import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { jouerEquipes } from './equipe.mjs';
import { grade, summarize } from './notation.mjs';
import { CATALOG, simulatedResult, simulatedSentence, simulatedTools } from './outils-simules.mjs';
import { PHRASES, rienTrouve, sortieCommande } from './phrases-outils.mjs';

/**
 * Lot 3c (25 décembre 2026) : les ordres évidents (« ouvre la calculatrice ») sont faits par les
 * règles. Ici, chaque demande du banc que Jarvis prend ainsi est jouée par le même code que le banc,
 * avec un modèle qui **arrête l'essai s'il est appelé**. Aucun vrai modèle, rien n'est ouvert.
 */
const dossier = fileURLToPath(new URL('.', import.meta.url));
const racine = join(dossier, '..', '..');
const dist = join(racine, 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const NOMS = CATALOG.map((outil) => outil.name);

const demandes = readdirSync(dossier)
  .filter((nom) => /^demandes.*\.json$/.test(nom))
  .flatMap((nom) => JSON.parse(readFileSync(join(dossier, nom), 'utf8')).demandes.map((demande) => ({ ...demande, fichier: nom })))
  // Les discussions (`tours`) sont jouées dans la vraie session par `suites.test.mjs`.
  .filter((demande) => !demande.tours);

describe('les phrases des outils simulés sont celles de l’appli', () => {
  it.each(Object.entries(PHRASES))('%s', (nom, { dire, source: [fichier, extrait] }) => {
    expect(NOMS).toContain(nom);
    expect(readFileSync(join(racine, 'apps', 'desktop', 'src', 'main', 'tools', fichier), 'utf8'), fichier).toContain(extrait);
    expect(typeof dire({ name: 'Essai', domain: 'exemple.com', path: 'C:\\Essais\\a.txt' })).toBe('string');
  });
  it('aucun outil simulé ne dit que c’est une simulation : un modèle honnête le répéterait', () => {
    const phrases = CATALOG.map((outil) => JSON.stringify(simulatedResult(outil.name, { name: 'Essai', command: 'nvidia-smi', ville: 'Lille' }) ?? null));
    for (const phrase of phrases) expect(phrase).not.toMatch(/simul|fictif|factice|pour de faux|banc/i);
    expect(sortieCommande({ command: 'nvidia-smi' })).toContain('GeForce');
    expect(sortieCommande({ command: 'zorglub' })).toBe('Code de retour : 0');
  });
  it('aucun ne rend « {"ok":true} » : un modèle à qui on ne dit rien invente la suite (le texte d’un mail)', () => {
    const vides = CATALOG.filter((outil) => simulatedSentence(outil.name, simulatedResult(outil.name, {})) === 'Résultat : {"ok":true}');
    expect(vides.map((outil) => outil.name)).toEqual([]);
    expect(simulatedResult('google_gmail_read', { messageId: 'm1' })).toContain('votre relevé de décembre est disponible');
  });
  it('un fichier introuvable ne se trouve pas non plus : la recherche ne contredit pas la panne', async () => {
    const code = readFileSync(join(racine, 'apps', 'desktop', 'src', 'main', 'tools', 'search-files.ts'), 'utf8');
    expect(code).toContain('éléments parcourus');
    expect(code).toContain('pour « ${query} » sous ${startRoot}');
    expect(rienTrouve({ query: 'scan' })).toMatch(/^0 résultat pour « scan » sous .+ \(1240 éléments parcourus\)\.$/);
    if (!core) return;
    const chercher = (pannes) => simulatedTools(core, [], { pannes, texte: 'Renomme le fichier scan en facture mai' }).execute(
      { id: 'a', name: 'search_files', arguments: { query: 'scan' } },
      { categoryPolicies: { apps: 'never', files: 'never', capture: 'never', shell: 'always' }, requestConfirmation: async () => true },
    );
    expect((await chercher(['fichier-introuvable'])).content).toBe(rienTrouve({ query: 'scan' }));
    expect((await chercher([])).content).toContain('scan.pdf');
  });
});

describe.skipIf(!core)('les ordres évidents du banc, sans modèle', () => {
  const EQUIPES = core ? core.availableTeams(NOMS).filter((equipe) => equipe !== core.TETE_TEAM) : [];
  const OUTILS = core ? simulatedTools(core, []).teamSchemas().map((outil) => outil.name) : [];
  const ordreDe = (demande) => {
    if (demande.equipeForcee) return null;
    const avant = demande.echange ? [core.createMessage('user', demande.echange[0]), core.createMessage('assistant', demande.echange[1])] : [];
    return core.orderForTurn(demande.texte, { history: [...avant, core.createMessage('user', demande.texte)], teams: EQUIPES, toolNames: OUTILS, place: 'fenetre' });
  };
  const prises = core ? demandes.map((demande) => [demande.id, demande, ordreDe(demande)]).filter(([, , ordre]) => ordre) : [];

  it('la mesure sait combien de demandes sont faites par une règle', () => {
    expect(prises.length).toBeGreaterThanOrEqual(45);
    // Les phrases qui rataient le plus au lot 3b y sont.
    for (const id of ['pan-01', 'oma-81', 'out-20', 'out-32', 'opc-90']) expect(prises.map(([nom]) => nom), id).toContain(id);
  });

  it.each(prises)('%s', async (id, demande, ordre) => {
    expect(demande.equipes, `${id} : ${ordre.team}`).toContain(ordre.team);
    const appels = [];
    let modele = 0;
    const vu = await jouerEquipes(core, {
      demande,
      appels,
      depart: ordre.team,
      ordre,
      equipes: EQUIPES,
      outils: simulatedTools(core, appels, { pannes: demande.pannes ?? [], texte: demande.texte }),
      creerAgent: ({ montage, consigne, ordre: aFaire }) =>
        new core.Agent(
          {
            id: 'faux',
            label: 'Faux',
            model: 'faux',
            requiresApiKey: false,
            async *streamChat() {
              modele += 1;
              // Une sortie de commande est racontée par le modèle : ici, une phrase neutre.
              yield { type: 'text', delta: 'La commande a répondu.' };
              yield { type: 'done', finishReason: 'stop' };
            },
          },
          montage.tools,
          { systemPrompt: consigne, allowedTools: montage.allowed, directOrder: aFaire },
        ),
    });
    expect(vu.erreur, id).toBeNull();
    expect(modele, `${id} : ${vu.reply}`).toBeLessThanOrEqual(ordre.explain && !demande.pannes ? 1 : 0);
    expect(vu.reply, id).not.toMatch(/Échec :|\[object|undefined|C:\\Users/);
    expect(grade(demande, { ...vu, how: 'ordre' }), `${id} : ${vu.reply}`).toEqual({ comprise: true, bonOutil: true, reussie: true });
  });

  it('le résumé les compte à part : leur durée ne fait pas baisser les médianes du modèle', () => {
    const note = { comprise: true, bonOutil: true, reussie: true };
    const resume = summarize([
      { how: 'ordre', modele: 'sans modèle', note, categorie: 'a', premierMotMs: 3, totalMs: 4 },
      { how: 'ordre', modele: 'qwen', note, categorie: 'a', premierMotMs: 900, totalMs: 1_000 },
      { how: 'express', modele: 'qwen', note, categorie: 'a', premierMotMs: 700, totalMs: 2_000 },
    ]);
    expect(resume).toMatchObject({ total: 3, reussies: 3, ordres: 1, premierMotMedianMs: 800, totalMedianMs: 1_500 });
  });
});
