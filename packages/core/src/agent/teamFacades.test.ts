import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineTool, ToolManager } from '../tools/manager.js';
import { availableTeams } from './orchestra.js';
import { ORCHESTRA_TEAMS, TEAM_SPECS, teamHasTool } from './orchestraTeams.js';
import {
  dedicatedToolFor,
  dedicatedToolNotice,
  TEAM_FACADES,
  TEAM_MEMORY_PROMPT,
  teamFacades,
  teamToolView,
  teamViewCall,
  teamViewToolNames,
} from './teamFacades.js';

/**
 * Outils regroupés des équipes (mission « outils manquants », § 2). Ce qui compte :
 * - aucune fonction perdue : chacun des outils d'avant reste atteignable ;
 * - les équipes ne citent plus un outil masqué ;
 * - `run_command` refuse une commande simple qu'un outil dédié sait faire.
 */

const all = () => true;
const facade = (name: string) => {
  const found = TEAM_FACADES.find((item) => item.name === name);
  if (!found) throw new Error(`outil regroupé absent : ${name}`);
  return found;
};
const resolve = (name: string, args: Record<string, unknown>, has: (tool: string) => boolean = all) => facade(name).resolve(args, has);

/** Les outils d'avant, avec un appel valide pour chacun : tous doivent rester atteignables. */
const OLD_CALLS: Array<{ tool: string; args: Record<string, unknown> }> = [
  { tool: 'search_jarvis_memory', args: { query: 'mon projet de stickers', limit: 4 } },
  { tool: 'get_jarvis_memory_stats', args: {} },
  { tool: 'remember_jarvis', args: { text: 'Le garage ferme à 19 h.', title: 'Garage', section: 'profile' } },
  { tool: 'remember_video', args: { summary: 'Vidéo sur les taux.', figures: '3 %', risks: 'inflation' } },
  { tool: 'clear_jarvis_memory', args: {} },
  { tool: 'get_jarvis_personalization', args: {} },
  { tool: 'set_jarvis_personalization', args: { scope: 'assistant', key: 'ton', value: 'direct' } },
  { tool: 'add_jarvis_personalization_rule', args: { rule: 'Toujours répondre court.' } },
  { tool: 'forget_jarvis_personalization', args: { scope: 'user', key: 'prenom' } },
  { tool: 'reset_jarvis_personalization', args: {} },
  { tool: 'search_files', args: { query: 'devis*.pdf', root: 'D:/Papiers', maxDepth: 3, maxResults: 20 } },
  { tool: 'search_documents', args: { query: 'clause de résiliation', limit: 3 } },
  { tool: 'index_folder', args: { path: 'D:/Papiers' } },
  { tool: 'index_jarvis_folder', args: { path: 'D:/Papiers' } },
  { tool: 'run_command', args: { command: 'git', args: ['status'], useShell: false } },
  { tool: 'move_file', args: { source: 'D:/a.txt', destination: 'D:/Papiers/a.txt', overwrite: false } },
];

describe('outils regroupés : aucune fonction perdue', () => {
  it('chaque outil d’avant a son appel regroupé, qui revient au même outil réel avec les mêmes valeurs', () => {
    for (const { tool, args } of OLD_CALLS) {
      const viewed = teamViewCall(tool, args);
      expect(viewed, tool).not.toBeNull();
      const back = resolve(viewed!.name, viewed!.arguments);
      // `index_jarvis_folder` faisait la même chose qu'`index_folder` : un seul outil derrière.
      const expected = tool === 'index_jarvis_folder' ? 'index_folder' : tool;
      expect(back, tool).toEqual({ name: expected, arguments: args });
    }
  });

  it('tous les outils couverts sont dans la liste des essais (rien d’oublié)', () => {
    const covered = new Set(TEAM_FACADES.flatMap((item) => [...item.targets]));
    expect([...covered].sort()).toEqual(OLD_CALLS.map((call) => call.tool).sort());
  });

  it('sans index_folder (catalogue réduit), dossier_indexer passe par index_jarvis_folder', () => {
    expect(resolve('dossier_indexer', { dossier: 'D:/Papiers' }, (name) => name === 'index_jarvis_folder')).toEqual({
      name: 'index_jarvis_folder',
      arguments: { path: 'D:/Papiers' },
    });
  });
});

describe('mémoire : trois outils clairs', () => {
  it('memoire_chercher : une question, ou seulement l’état', () => {
    expect(resolve('memoire_chercher', { question: 'mon médecin' })).toEqual({ name: 'search_jarvis_memory', arguments: { query: 'mon médecin' } });
    expect(resolve('memoire_chercher', { etat: true })).toEqual({ name: 'get_jarvis_memory_stats', arguments: {} });
    // Le petit modèle écrit parfois le nom anglais de l'ancien paramètre.
    expect(resolve('memoire_chercher', { query: 'mon médecin', limit: 99 })).toEqual({
      name: 'search_jarvis_memory',
      arguments: { query: 'mon médecin', limit: 8 },
    });
    expect(resolve('memoire_chercher', {})).toHaveProperty('error');
    expect(resolve('memoire_chercher', { question: 'x' })).toHaveProperty('error');
  });

  it('memoire_retenir : retenir, retenir une vidéo, tout effacer ; jamais d’effacement par défaut', () => {
    expect(resolve('memoire_retenir', { action: 'retenir', texte: 'Mon imprimante est une Ender 3.', rubrique: 'projets' })).toEqual({
      name: 'remember_jarvis',
      arguments: { text: 'Mon imprimante est une Ender 3.', section: 'projects' },
    });
    // Action oubliée mais texte présent : retenir (le geste sans risque), jamais effacer.
    expect(resolve('memoire_retenir', { texte: 'Le code du portail est dans le carnet.' })).toMatchObject({ name: 'remember_jarvis' });
    expect(resolve('memoire_retenir', { action: 'retenir_video', texte: 'Résumé.', video: { chiffres: ['3 %', '12 %'], reperes: '02:10' } })).toEqual({
      name: 'remember_video',
      arguments: { summary: 'Résumé.', figures: '3 %, 12 %', timestamps: '02:10' },
    });
    expect(resolve('memoire_retenir', { action: 'tout_effacer' })).toEqual({ name: 'clear_jarvis_memory', arguments: {} });
    expect(resolve('memoire_retenir', {})).toHaveProperty('error');
    expect(resolve('memoire_retenir', { action: 'retenir' })).toHaveProperty('error');
    expect(resolve('memoire_retenir', { action: 'supprimer', texte: 'x' })).toHaveProperty('error');
  });

  it('mes_preferences : lire, régler, ajouter une règle, oublier, tout effacer', () => {
    expect(resolve('mes_preferences', { action: 'lire' })).toEqual({ name: 'get_jarvis_personalization', arguments: {} });
    expect(resolve('mes_preferences', {})).toEqual({ name: 'get_jarvis_personalization', arguments: {} });
    expect(resolve('mes_preferences', { action: 'regler', cle: 'prenom', valeur: 'Camille' })).toEqual({
      name: 'set_jarvis_personalization',
      arguments: { scope: 'user', key: 'prenom', value: 'Camille' },
    });
    expect(resolve('mes_preferences', { action: 'régler', cle: 'ton', valeur: 'direct', pour: 'jarvis' })).toMatchObject({
      arguments: { scope: 'assistant' },
    });
    expect(resolve('mes_preferences', { action: 'ajouter_regle', regle: 'Tutoie-moi.' })).toEqual({
      name: 'add_jarvis_personalization_rule',
      arguments: { rule: 'Tutoie-moi.' },
    });
    expect(resolve('mes_preferences', { action: 'oublier', cle: 'prenom' })).toEqual({
      name: 'forget_jarvis_personalization',
      arguments: { scope: 'user', key: 'prenom' },
    });
    expect(resolve('mes_preferences', { action: 'tout_effacer' })).toEqual({ name: 'reset_jarvis_personalization', arguments: {} });
    expect(resolve('mes_preferences', { action: 'regler', cle: 'prenom' })).toHaveProperty('error');
    expect(resolve('mes_preferences', { action: 'oublier' })).toHaveProperty('error');
    expect(resolve('mes_preferences', { action: 'detruire' })).toHaveProperty('error');
  });

  it('un outil réel absent du PC (profil modeste) : dit, jamais remplacé par un autre', () => {
    const modest = (name: string) => ['remember_jarvis', 'search_jarvis_memory'].includes(name);
    expect(resolve('memoire_chercher', { etat: true }, modest)).toHaveProperty('error');
    expect(resolve('memoire_retenir', { action: 'tout_effacer' }, modest)).toHaveProperty('error');
    expect(resolve('memoire_retenir', { action: 'retenir', texte: 'ok' }, modest)).toMatchObject({ name: 'remember_jarvis' });
  });
});

describe('recherche : trois noms qui ne se ressemblent plus', () => {
  it('chaque description dit ce que l’outil ne fait pas, et renvoie au bon', () => {
    expect(facade('fichiers_trouver').description).toMatch(/NOM/);
    expect(facade('fichiers_trouver').description).toContain('documents_chercher');
    expect(facade('documents_chercher').description).toMatch(/DANS LE TEXTE/);
    expect(facade('documents_chercher').description).toContain('fichiers_trouver');
    expect(facade('dossier_indexer').description).toMatch(/Ne cherche rien/);
  });

  it('paramètres en français, noms anglais d’avant tolérés', () => {
    expect(resolve('fichiers_trouver', { nom: 'facture' })).toEqual({ name: 'search_files', arguments: { query: 'facture' } });
    expect(resolve('fichiers_trouver', { query: 'facture', root: 'C:/Docs' })).toEqual({
      name: 'search_files',
      arguments: { query: 'facture', root: 'C:/Docs' },
    });
    expect(resolve('fichiers_trouver', {})).toHaveProperty('error');
    expect(resolve('documents_chercher', { question: 'garantie' })).toEqual({ name: 'search_documents', arguments: { query: 'garantie' } });
    expect(resolve('documents_chercher', {})).toHaveProperty('error');
    expect(resolve('dossier_indexer', {})).toHaveProperty('error');
    // Lot 3a bis : « ouvre la calculatrice » → un chemin inventé vers un programme.
    for (const dossier of ['C:\\Users\\Public\\Desktop\\JavaSE16\\calculatrice.exe', 'D:/Jeux/lance.lnk', 'outil.PS1']) {
      expect(resolve('dossier_indexer', { dossier }), dossier).toEqual({ error: expect.stringMatching(/programme, pas un dossier.*équipe pc/) });
    }
    expect(resolve('dossier_indexer', { dossier: 'D:/Projets/mon.appli' })).not.toHaveProperty('error');
  });
});

describe('équipes : elles citent les outils qu’elles voient', () => {
  it('aucune équipe ne liste un outil masqué par un outil regroupé', () => {
    const hidden = new Set(TEAM_FACADES.flatMap((item) => item.targets.filter((target) => target !== item.name)));
    for (const team of ORCHESTRA_TEAMS) {
      for (const tool of TEAM_SPECS[team].tools) expect(hidden.has(tool), `${team} : ${tool}`).toBe(false);
    }
  });

  it('Mémoire : trois outils (et la préparation d’un dossier) ; Fichiers : les trois noms de recherche', () => {
    expect(TEAM_SPECS.memoire.tools).toEqual(['memoire_chercher', 'memoire_retenir', 'mes_preferences', 'dossier_indexer']);
    for (const name of ['fichiers_trouver', 'documents_chercher', 'dossier_indexer']) expect(teamHasTool('fichiers', name), name).toBe(true);
    for (const name of ['fichiers_trouver', 'documents_chercher', 'memoire_chercher']) expect(teamHasTool('tete', name), name).toBe(true);
    // La tête ne retient rien et ne règle rien : lecture seule, comme avant.
    expect(teamHasTool('tete', 'memoire_retenir')).toBe(false);
    expect(teamHasTool('tete', 'mes_preferences')).toBe(false);
  });

  it('les noms réels du catalogue donnent toujours les bonnes équipes', () => {
    expect(teamViewToolNames(['search_files', 'web_search', 'remember_jarvis'])).toEqual(['web_search', 'memoire_retenir', 'fichiers_trouver']);
    expect(teamViewToolNames(['fichiers_trouver'])).toEqual(['fichiers_trouver']);
    expect(availableTeams(['remember_jarvis'])).toContain('memoire');
    expect(availableTeams(['get_jarvis_personalization'])).toContain('memoire');
    expect(availableTeams(['search_files'])).toContain('fichiers');
    expect(availableTeams(['web_search'])).not.toContain('memoire');
    expect(availableTeams(['web_search'])).not.toContain('fichiers');
  });

  it('la consigne de l’équipe Mémoire ne cite que les outils regroupés', () => {
    expect(TEAM_MEMORY_PROMPT).toContain('memoire_chercher');
    expect(TEAM_MEMORY_PROMPT).toContain('memoire_retenir');
    expect(TEAM_MEMORY_PROMPT).toContain('mes_preferences');
    expect(`${TEAM_MEMORY_PROMPT} ${TEAM_SPECS.memoire.prompt} ${TEAM_SPECS.fichiers.prompt}`).not.toMatch(
      /search_jarvis_memory|remember_jarvis|search_files|search_documents|index_folder|personalization/,
    );
  });
});

describe('run_command : le dernier recours', () => {
  const runCommand = (team: Parameters<typeof teamFacades>[0]) => teamFacades(team).find((item) => item.name === 'run_command')!;

  it('la description dit « dernier recours » et nomme ce qu’il ne faut pas faire avec', () => {
    expect(runCommand('pc').description).toMatch(/DERNIER RECOURS/);
    expect(runCommand('pc').description).toMatch(/confirmation/);
    expect(runCommand('pc').parameters).toBeUndefined();
  });

  it.each([
    ['tasklist', [], 'list_processes'],
    ['Get-Process', [], 'list_processes'],
    ['powershell -Command Get-Process', [], 'list_processes'],
    ['systeminfo', [], 'get_system_info'],
    ['start', ['chrome'], 'open_application'],
    ['Start-Process notepad', [], 'open_application'],
    ['cmd /c start spotify', [], 'open_application'],
    ['taskkill', ['/IM', 'chrome.exe', '/F'], 'close_application'],
    ['Stop-Process -Name notepad', [], 'close_application'],
    ['type', ['C:\\Users\\moi\\notes.txt'], 'read_file'],
    ['Get-Content "C:\\Mes papiers\\liste.txt"', [], 'read_file'],
    ['mkdir', ['D:\\Projets\\essai'], 'create_folder'],
    ['del', ['D:\\vieux.txt'], 'delete_file'],
    ['Remove-Item D:\\vieux -Recurse', [], 'delete_file'],
    ['move', ['a.txt', 'b.txt'], 'move_file'],
    ['copy a.txt b.txt', [], 'copy_file'],
    ['start', ['rapport.pdf'], 'fichier_ouvrir'],
    ['start', ['https://example.com'], 'page_ouvrir'],
    ['explorer https://example.com', [], 'page_ouvrir'],
    ['Start-Process photo.jpg', [], 'fichier_ouvrir'],
    ['Compress-Archive -Path D:\\Papiers -DestinationPath D:\\Papiers.zip', [], 'zip_creer'],
    ['date /t', [], 'get_current_time'],
    ['Get-Date', [], 'get_current_time'],
    ['curl', ['https://example.com/page'], 'fetch_page'],
    ['shutdown', ['/s', '/t', '0'], 'pc_alimentation'],
    ['shutdown.exe -r -f', [], 'pc_alimentation'],
    ['Restart-Computer', [], 'pc_alimentation'],
    ['Get-Clipboard', [], 'presse_papiers_lire'],
    ['Set-Clipboard "bonjour"', [], 'presse_papiers_copier'],
  ])('« %s %j » → l’outil dédié %s', (command, args, tool) => {
    expect(dedicatedToolFor(command, args)?.tool).toBe(tool);
  });

  it.each([
    ['git', ['status']],
    ['npm', ['run', 'build']],
    ['ollama', ['list']],
    ['nvidia-smi', []],
    ['Get-PSDrive', []],
    ['ipconfig', ['/all']],
    // Annuler un arrêt lancé hors de Jarvis : aucun outil ne le fait, la commande garde sa carte.
    ['shutdown', ['/a']],
    // Une commande qui fait plus qu'un outil dédié n'est pas jugée : elle garde sa carte.
    ['taskkill /f /im explorer.exe & start explorer.exe', []],
    ['tasklist | findstr chrome', []],
    ['type notes.txt > copie.txt', []],
    ['del *.tmp', []],
    ['Get-Process | Sort-Object CPU', []],
    ['start', ['C:\\Outils\\truc.exe']],
    ['taskkill', ['/PID', '1234']],
    ['Get-Date -Format yyyy', []],
    ['curl', ['-X', 'POST', 'https://example.com']],
    ['', []],
  ])('« %s %j » reste une commande', (command, args) => {
    expect(dedicatedToolFor(command, args)).toBeNull();
  });

  it('équipe PC : la commande simple est refusée avant toute carte, avec l’outil à appeler', () => {
    const refused = runCommand('pc').resolve({ command: 'tasklist' }, all);
    expect(refused).toHaveProperty('error');
    expect((refused as { error: string }).error).toContain('list_processes');
    expect((refused as { error: string }).error).toContain('Rien n’a été lancé');
    // Outil d'une autre équipe : la demande doit changer d'équipe.
    const other = runCommand('pc').resolve({ command: 'del', args: ['D:\\vieux.txt'] }, all);
    expect((other as { error: string }).error).toContain('changer_de_famille');
    expect((other as { error: string }).error).toContain('famille="fichiers"');
    expect(dedicatedToolNotice({ tool: 'read_file', what: 'lire un fichier' }, 'fichiers')).toContain('Appelle read_file.');
  });

  it('renommer : l’outil fait pour ça s’il est là, sinon move_file comme avant', () => {
    const args = { command: 'ren', args: ['D:\\a.txt', 'b.txt'] };
    expect((runCommand('fichiers').resolve(args, all) as { error: string }).error).toContain('Appelle fichier_renommer.');
    expect((runCommand('fichiers').resolve(args, (name) => name !== 'fichier_renommer') as { error: string }).error).toContain('Appelle move_file.');
  });

  it('une vraie commande passe telle quelle ; l’outil dédié absent du PC ne bloque pas', () => {
    const args = { command: 'git', args: ['log', '-3'], cwd: 'C:/dev', useShell: false, elevate: false, timeoutMs: 20000 };
    expect(runCommand('pc').resolve(args, all)).toEqual({ name: 'run_command', arguments: args });
    expect(runCommand('pc').resolve({ command: 'tasklist' }, (name) => name === 'run_command')).toEqual({
      name: 'run_command',
      arguments: { command: 'tasklist' },
    });
    expect(runCommand('pc').resolve({}, all)).toHaveProperty('error');
  });
});

describe('move_file dit « déplacer », et renvoie à l’outil qui renomme', () => {
  const catalogue = (names: string[]) =>
    new ToolManager().registerAll(
      names.map((name) => defineTool({ name, description: `réel ${name}`, risk: 'safe', schema: z.object({}), execute: async () => ({ ok: true, content: name }) })),
    );
  it('seulement si cet outil est là : sans lui, la description d’avant', () => {
    const description = (names: string[]) => teamToolView(catalogue(names), 'fichiers').schemas().find((tool) => tool.name === 'move_file')?.description;
    expect(description(['move_file', 'fichier_renommer'])).toContain('fichier_renommer');
    expect(description(['move_file'])).toBe('réel move_file');
  });
});
