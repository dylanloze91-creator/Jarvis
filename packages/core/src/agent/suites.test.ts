/** Les suites et les corrections (outils manquants, lot 5a). Phrases inventées. */
import { describe, expect, it } from 'vitest';
import { createMessage, type ChatMessage } from '../types.js';
import { ORCHESTRA_TEAMS, type OrchestraTeam } from './orchestraTeams.js';
import { LET_GO_DONE_REPLY, LET_GO_REPLY, SUITE_FAMILIES, genericFollowUp, lastAction, letGoReply, mayBeFollowUp, readChange, readFollowUp } from './suites.js';

const NOW = new Date(2026, 11, 28, 14, 0, 0);
const available = new Set<OrchestraTeam>(ORCHESTRA_TEAMS);

/** Un échange : la demande, l'outil appelé et sa réponse. */
function exchange(said: string, tool?: string, args: Record<string, unknown> = {}, status: 'ok' | 'error' | 'denied' = 'ok', more: Partial<ChatMessage> = {}): ChatMessage[] {
  const at = NOW.getTime() - 60_000;
  const id = `c-${said}`;
  return [
    { ...createMessage('user', said, more), createdAt: at },
    ...(tool
      ? [
          { ...createMessage('assistant', '', { toolCalls: [{ id, name: tool, arguments: args }] }), createdAt: at },
          { ...createMessage('tool', 'Résultat.', { toolCallId: id, toolName: tool, toolStatus: status }), createdAt: at },
        ]
      : []),
    { ...createMessage('assistant', 'Voilà.'), createdAt: at },
  ];
}

const follow = (text: string, history: ChatMessage[], lastTeam: string | null = null) => readFollowUp(text, { history, lastTeam, available, now: NOW });

describe('ce que la phrase change', () => {
  it.each([
    ['non, 20 minutes', 'non', '20 minutes'],
    ['Non, plutôt du jazz.', 'non', 'du jazz'],
    ['nan pas celui-là, le deuxième', 'non', 'le deuxieme'],
    ['En fait, à Lyon', 'non', 'a lyon'],
    ['je voulais dire Excel', 'non', 'excel'],
    ['Euh non, je préférerais en rouge', 'non', 'en rouge'],
    ['pas Paul mais Pierre', 'non', 'pierre'],
    ['le troisième, pas le deuxième, plutôt', 'non', 'le troisieme'],
    ['Et du lait', 'et', 'du lait'],
    ['pareil pour demain', 'et', 'pour demain'],
    ['un peu moins', 'nu', 'un peu moins'],
    ['dans Documents plutôt', 'non', 'dans documents'],
  ])('« %s »', (text, how, plain) => {
    expect(readChange(text)).toMatchObject({ how, plain });
  });

  it.each(['non', 'Non.', 'non merci', 'non c’est bon', 'non laisse tomber', 'non, rien', 'pas maintenant', 'non, pourquoi ?', 'en fait non', '', '/image un chat'])('rien à changer : « %s »', (text) => {
    expect(readChange(text)).toBeNull();
  });
});

describe('l’action d’avant', () => {
  it('l’outil qui agit passe devant celui qui lit, et la politesse ne compte pas', () => {
    const history = [
      ...exchange('cherche le devis et renomme-le', 'fichiers_trouver', { nom: 'devis' }),
      ...exchange('merci'),
    ];
    expect(lastAction(history, NOW.getTime())).toMatchObject({ tool: 'fichiers_trouver', request: 'cherche le devis et renomme-le', status: 'ok' });
  });

  it('une action vieille d’une heure n’est plus « celle d’avant »', () => {
    expect(lastAction(exchange('ouvre Word', 'open_application', { name: 'Word' }), NOW.getTime() + 3_600_000)).toBeNull();
  });

  it('une suite de suite repart de la demande déjà récrite', () => {
    const history = exchange('non, Excel', 'open_application', { name: 'Excel' }, 'ok', { asked: 'Ouvre Excel' });
    expect(lastAction(history, NOW.getTime())?.request).toBe('Ouvre Excel');
  });

  it('un échange privé (presse-papiers) n’est jamais repris', () => {
    expect(lastAction(exchange('lis le presse-papiers', 'presse_papiers_lire', {}, 'ok', { private: true }), NOW.getTime())).toBeNull();
  });
});

describe('les familles', () => {
  const image = exchange('Génère une maison en bois', 'generer_image', {});
  it.each<[string, ChatMessage[], string]>([
    ['non, le toit je le veux jaune', image, 'Refais la dernière image, mais avec le toit en jaune'],
    ['Le toit, je le voulais jaune', image, 'Refais la dernière image, mais avec le toit en jaune'],
    ['non, sans le garage', image, 'Refais la dernière image, mais sans le garage'],
    ['et avec de la neige', image, 'Refais la dernière image, mais avec de la neige'],
    ['non plus sombre', image, 'Refais la dernière image, mais en plus sombre'],
    ['non, 40', exchange('mets le son à 70', 'pc_volume', { action: 'regler', niveau: 70 }), 'Mets le son du PC à 40 %'],
    ['un peu moins', exchange('monte le son', 'pc_volume', { action: 'monter' }), 'Baisse le son du PC'],
    ['encore', exchange('monte le son', 'pc_volume', { action: 'monter' }), 'Monte le son du PC'],
    ['encore un peu', exchange('baisse l’enceinte', 'volume_enceinte', { action: 'baisser', enceinte: 'Salon' }), 'Baisse le son de l’enceinte Salon'],
    ['c’est trop fort', exchange('mets le volume de Spotify à 60', 'spotify_set_volume', { percent: 60 }), 'Mets le volume de la musique à 50 %'],
    ['non, à cinquante', exchange('mets le volume de Spotify à 60', 'spotify_set_volume', { percent: 60 }), 'Mets le volume de la musique à 50 %'],
    ['non, Excel', exchange('ouvre Word', 'open_application', { name: 'Word' }), 'Ouvre Excel'],
    ['et le bloc-notes', exchange('ferme la calculatrice', 'close_application', { name: 'calc' }), 'Ferme le bloc-notes'],
    ['non, plutôt du jazz', exchange('mets du rock', 'spotify_play', { query: 'rock' }), 'Mets du jazz'],
    ['non, plutôt du blues en fait', exchange('euh mets un peu de jazz s\'te plaît', 'spotify_play', { query: 'jazz' }), 'Mets du blues'],
    ['pas celle-là, une autre', exchange('mets du rock', 'spotify_play', { query: 'rock' }), 'Morceau suivant'],
    ['non, la version live', exchange('mets Bohemian Rhapsody', 'spotify_play', { query: 'Bohemian Rhapsody' }), 'Mets Bohemian Rhapsody version live'],
    ['plutôt en français', exchange('cherche une recette de brioche', 'web_search', { query: 'recette brioche' }), 'cherche une recette de brioche, en français'],
    ['et moins cher', exchange('trouve-moi un casque sans fil', 'web_research', {}), 'trouve-moi un casque sans fil, et moins cher'],
    ['non, à Lyon', exchange('quel temps fait-il à Lille demain ?', 'meteo_lire', { ville: 'Lille' }), 'Quel temps fait-il à Lyon demain ?'],
    ['Et à Lyon ?', exchange('quel temps fait-il à Lille demain ?', 'meteo_lire', { ville: 'Lille' }), 'Quel temps fait-il à Lyon demain ?'],
    ['et Airbus ?', exchange('donne-moi le cours de Danone'), 'Le cours de Airbus'],
  ])('« %s »', (text, history, request) => {
    expect(follow(text, history)?.request).toBe(request);
  });

  it.each(['allez coupe tout ça', 'Coupe tout.', 'bon allez, arrête tout ça', 'coupe-la', 'arrête ça s’il te plaît', 'vas-y coupe tout ça'])('« %s » juste après de la musique : elle s’arrête (tâche 04h)', (text) => {
    expect(follow(text, exchange('la suivante', 'spotify_next', {}))).toMatchObject({ request: 'Coupe la musique', team: 'musique' });
    expect(follow(text, exchange('c’est qui qui chante ?', 'spotify_current_track', {}))?.request).toBe('Coupe la musique');
  });

  it('« coupe tout ça » : jamais la musique après autre chose, ni quand la phrase nomme autre chose (tâche 04h)', () => {
    for (const past of [exchange('allume le bureau', 'lumieres_regler', { action: 'allumer' }), exchange('ouvre Word', 'open_application', { name: 'Word' }), exchange('coupe la musique', 'spotify_pause', {})])
      expect(follow('allez coupe tout ça', past)?.request).not.toBe('Coupe la musique');
    for (const text of ['coupe le wifi', 'coupe la lumière', 'arrête le PC', 'coupe tout ce qui est rouge', 'coupe la vidéo en deux', 'arrête l’impression'])
      expect(follow(text, exchange('mets du jazz', 'spotify_play', { query: 'jazz' }))?.request, text).not.toBe('Coupe la musique');
  });

  it('« encore » après « un peu moins fort » : le volume, pas la musique (mesure du 25 décembre 2026, sui-30)', () => {
    const played = exchange('Mets du jazz', 'spotify_play', { query: 'jazz' });
    expect(follow('encore', [...played, ...exchange('un peu moins fort', 'spotify_set_volume', { percent: 50 })])?.request).toBe('Mets le volume de la musique à 40 %');
    expect(follow('encore', [...played, ...exchange('plus fort', 'spotify_set_volume', { percent: 50 })])?.request).toBe('Mets le volume de la musique à 60 %');
    // La suite de la suite : la phrase récrite ne dit plus le sens, les mots dits si.
    expect(follow('encore', exchange('encore moins', 'spotify_set_volume', { percent: 40 }, 'ok', { asked: 'Mets le volume de la musique à 40 %' }))?.request).toBe('Mets le volume de la musique à 30 %');
    expect(follow('encore', exchange('mets le volume de Spotify à 60', 'spotify_set_volume', { percent: 60 }))).toBeNull();
  });

  it('dossier créé : « non, plutôt Voyage », « non, dans Documents » refont l’action sans modèle, sans rien effacer', () => {
    const made = exchange('Crée un dossier Vacances sur le bureau', 'create_folder', { name: 'Vacances', location: 'desktop' });
    expect(follow('non, plutôt Voyage', made)).toMatchObject({
      request: 'Crée un dossier Voyage sur le bureau',
      by: 'dossiers',
      order: { tool: 'create_folder', arguments: { name: 'Voyage', location: 'desktop' }, note: 'Le premier, « Vacances », reste sur le bureau.' },
    });
    expect(follow('non, dans Documents', made)?.order?.arguments).toEqual({ name: 'Vacances', location: 'documents' });
    expect(follow('non, appelle-le Voyage', made)?.order?.arguments).toEqual({ name: 'Voyage', location: 'desktop' });
    // Refusé sur la carte : rien n'a été créé, rien ne « reste ».
    expect(follow('non, plutôt Voyage', exchange('Crée un dossier Vacances', 'create_folder', { name: 'Vacances' }, 'denied'))?.order?.note).toBeUndefined();
    // Un emplacement inconnu, un sous-dossier : l'équipe, avec ce qui a été fait.
    expect(follow('non, dans le dossier Photos', made)?.order).toBeUndefined();
    expect(follow('non, plutôt Voyage', exchange('Crée un dossier', 'create_folder', { name: 'A', subPath: 'Photos' }))?.order).toBeUndefined();
    expect(follow('non merci', made)).toBeNull();
  });

  it('fichier écrit : « non, dans Documents » récrit le même texte à l’autre endroit', () => {
    const wrote = exchange('Écris un fichier courses.txt sur le bureau avec pain et lait', 'fichier_ecrire', { nom: 'courses.txt', contenu: 'pain\nlait', dossier: 'Bureau', overwrite: true });
    expect(follow('non, dans Documents', wrote)).toMatchObject({
      request: 'Écris un fichier courses.txt sur le bureau avec pain et lait (précision : dans Documents)',
      // Jamais « remplacer » repris d'office.
      order: { tool: 'fichier_ecrire', arguments: { nom: 'courses.txt', contenu: 'pain\nlait', dossier: 'Documents' }, note: 'Le premier fichier reste où il était.' },
    });
    expect(follow('non, dans Documents', wrote)!.order!.arguments).not.toHaveProperty('overwrite');
    expect(follow('non, avec du beurre aussi', wrote)?.order).toBeUndefined();
  });

  it('texte copié : « non, ABX 43 »', () => {
    const copied = exchange('Copie la référence ABX 42 dans le presse-papiers', 'presse_papiers_copier', { texte: 'ABX 42' });
    expect(follow('non, ABX 43', copied)?.order?.arguments).toEqual({ texte: 'ABX 43' });
    expect(follow('non, 43', copied)?.order?.arguments).toEqual({ texte: 'ABX 43' });
    expect(follow('non, dans un fichier', copied)?.order).toBeUndefined();
    // « Copie ça » : le texte n'est pas connu ici.
    expect(follow('non, ABX 43', exchange('copie ça', 'presse_papiers_copier', {}))?.order).toBeUndefined();
  });

  it('fichier envoyé : l’autre fichier, cherché d’abord à côté du premier (lot 5b bis)', () => {
    const sent = exchange('envoie le bail.pdf sur mon iPhone', 'telephone_envoyer', { chemin: 'C:\\Papiers\\bail.pdf', telephone: 'iPhone' });
    expect(follow('non, quittance.pdf', sent)).toMatchObject({
      by: 'fichiers envoyés',
      request: 'Envoie quittance.pdf sur mon téléphone',
      order: { team: 'fichiers', tool: 'telephone_envoyer', arguments: { chemin: 'C:\\Papiers\\quittance.pdf', telephone: 'iPhone' }, note: '« bail.pdf » y est aussi, il était déjà parti.' },
    });
    const short = exchange('envoie bail.pdf sur mon tel', 'telephone_envoyer', { chemin: 'bail.pdf' }, 'denied');
    expect(follow('non, la photo toit point jpg', short)?.order).toEqual({ team: 'fichiers', tool: 'telephone_envoyer', arguments: { chemin: 'toit.jpg' } });
    expect(follow('et lettre.docx', short)?.order?.arguments).toEqual({ chemin: 'lettre.docx' });
    // Pas un nom entier : l'équipe cherche, avec ce qui a été fait.
    expect(follow('non, la quittance de mars', sent)).toMatchObject({ by: 'demande d’avant', team: 'fichiers' });
  });

  it('fichier renommé : sous son nom du moment, rendu par l’outil (lot 5b bis)', () => {
    const renamed = (args: Record<string, unknown>, result: string, status: 'ok' | 'error' = 'ok') => {
      const history = exchange('renomme plan.txt', 'fichier_renommer', args, status);
      return history.map((message) => (message.role === 'tool' ? { ...message, content: result } : message));
    };
    // L'extension a été gardée par l'outil : c'est son nom à lui qui compte.
    const done = renamed({ chemin: 'D:\\Maison\\plan.txt', nouveau_nom: 'cuisine' }, 'Renommé : « plan.txt » s’appelle maintenant « cuisine.txt » (Maison).');
    expect(follow('non, en salle de bain', done)).toMatchObject({
      by: 'fichiers renommés',
      request: 'Renomme cuisine.txt en salle de bain',
      order: { tool: 'fichier_renommer', arguments: { chemin: 'D:\\Maison\\cuisine.txt', nouveau_nom: 'salle de bain' } },
    });
    const folder = renamed({ chemin: 'Compta', nouveau_nom: 'Comptes' }, 'Renommé : « Compta » s’appelle maintenant « Comptes » (Documents).');
    expect(follow('non, plutôt Comptes 2027', folder)?.order?.arguments).toEqual({ chemin: 'Comptes', nouveau_nom: 'Comptes 2027' });
    // Rien n'a été renommé : le fichier a toujours son premier nom.
    const missed = renamed({ chemin: 'plan.txt', nouveau_nom: 'a:b' }, 'Échec : ce nom contient un signe refusé par Windows.', 'error');
    expect(follow('non, appelle-le esquisse.txt', missed)?.order?.arguments).toEqual({ chemin: 'plan.txt', nouveau_nom: 'esquisse.txt' });
    for (const text of ['non, le fichier plan2.txt', 'non, dans Documents', 'non, il est parti']) expect(follow(text, done)?.order, text).toBeUndefined();
  });

  it('annonce : la même phrase, sur l’autre enceinte (lot 5b bis)', () => {
    const said = exchange('Annonce sur l’enceinte du bureau que le café est prêt', 'annonce_vocale', { message: 'Le café est prêt', enceinte: 'bureau' });
    expect(follow('non, dans la cuisine', said)).toMatchObject({
      by: 'annonces',
      request: 'Annonce sur l’enceinte de la cuisine : Le café est prêt',
      order: { team: 'pc', tool: 'annonce_vocale', arguments: { message: 'Le café est prêt', enceinte: 'cuisine' }, note: 'La première (bureau) était déjà partie.' },
    });
    expect(follow('et sur l’enceinte du garage aussi', said)?.order).toEqual({ team: 'pc', tool: 'annonce_vocale', arguments: { message: 'Le café est prêt', enceinte: 'garage' } });
    expect(follow('non, partout', said)?.order?.arguments).toEqual({ message: 'Le café est prêt', enceinte: 'toutes' });
    for (const text of ['non, demain', 'non, dans cinq minutes', 'non, dans une heure', 'non, sur mon téléphone', 'non, le thé']) expect(follow(text, said)?.by, text).not.toBe('annonces');
    // Le modèle avait appelé un autre outil : rien n'a été annoncé, la règle ne s'applique pas.
    expect(follow('non, dans la cuisine', exchange('Annonce le café', 'choisir_enceinte', { enceinte: 'bureau' }))?.by).not.toBe('annonces');
  });

  it('contact : la même question, l’autre personne (lot 5b bis)', () => {
    const asked = exchange('Tu as le numéro d’Anna ?', 'contact_trouver', { nom: 'Anna' });
    expect(follow('et celui de Karim ?', asked)).toMatchObject({ by: 'contacts', request: 'Tu as le numéro de Karim ?', team: 'google' });
    expect(follow('non, Julie', exchange('donne-moi l’adresse mail de Paul', 'contact_trouver', { nom: 'Paul' }))).toMatchObject({ request: 'donne-moi l’adresse mail de Julie' });
    for (const text of ['et demain ?', 'et sa sœur ?', 'et celui de la mairie ?', 'et son adresse ?']) expect(follow(text, asked)?.by, text).not.toBe('contacts');
  });

  it('programme mal dicté : « nan le bloque note »', () => {
    expect(follow('nan le bloque note', exchange('ouvre la calculatrise', 'open_application', { name: 'Calculatrice' }))?.request).toBe('Ouvre le bloque note');
  });

  it('« celui de l’année dernière » : la même recherche, plus précise', () => {
    const searched = exchange('Retrouve le devis du garage', 'fichiers_trouver', { nom: 'devis garage' });
    expect(follow('celui de l’année dernière', searched)).toMatchObject({ request: 'Retrouve le devis du garage de l’année dernière', team: 'fichiers' });
    expect(follow('le chien dort', searched)).toBeNull();
  });

  it('« non, 20 minutes » : le minuteur posé change, il n’y en a pas un second', () => {
    const history = exchange('mets un minuteur de 10 minutes', 'rappels_creer', { type: 'minuteur', quand: '10 minutes' });
    expect(follow('non, 20 minutes', history)?.daily).toEqual({ type: 'reminder-postpone', latest: true, correct: true, kind: 'minuteur', dueAt: NOW.getTime() + 1_200_000, durationMs: 1_200_000 });
    expect(follow('non vingt minutes', history)?.daily).toMatchObject({ dueAt: NOW.getTime() + 1_200_000 });
  });

  it('« demain à 8 h », puis « non, 9 h » : toujours demain', () => {
    const history = exchange('rappelle-moi le garage demain à 8 h', 'rappels_creer', { type: 'rappel', quand: 'demain à 8 h', texte: 'le garage' });
    expect(follow('non, 9 h', history)?.daily).toMatchObject({ type: 'reminder-postpone', dueAt: new Date(2026, 11, 29, 9, 0).getTime() });
    expect(follow('non, mercredi à 10 h', history)?.daily).toMatchObject({ when: 'mercredi a 10 h' });
  });

  it('« et du lait » : dans la même liste', () => {
    const history = exchange('ajoute du pain à la liste de courses', 'taches_ajouter', { taches: ['pain'], liste: 'courses' });
    expect(follow('et du lait', history)?.daily).toEqual({ type: 'task-add', texts: ['du lait'], list: 'courses' });
  });

  it('chaque famille nomme de vrais outils', () => {
    expect(new Set(SUITE_FAMILIES.map((family) => family.id)).size).toBe(SUITE_FAMILIES.length);
  });
});

describe('sans règle : la demande d’avant, avec la correction, dans la même équipe', () => {
  it('« non, dans Documents » après un fichier écrit sur le bureau', () => {
    const history = exchange('écris un fichier courses.txt sur le bureau avec pain et lait', 'fichier_ecrire', { chemin: 'Bureau/courses.txt', texte: 'pain et lait' });
    const found = follow('non, dans Documents', history, 'fichiers')!;
    expect(found.request).toBe('écris un fichier courses.txt sur le bureau avec pain et lait (précision : dans Documents)');
    expect(found.team).toBe('fichiers');
    expect(found.note).toContain('fichier_ecrire');
    expect(found.note).toContain('pain et lait');
  });

  it('l’action d’avant a échoué : c’est dit à l’équipe', () => {
    const history = exchange('envoie le devis sur mon téléphone', 'telephone_envoyer', { chemin: 'devis.pdf' }, 'error');
    expect(follow('non, la facture', history, 'fichiers')?.note).toContain('échoué');
  });

  it('un ordre complet après « non » : le « non » s’en va, la demande suit son chemin', () => {
    const history = exchange('ouvre Word', 'open_application', { name: 'Word' });
    expect(follow('non, cherche plutôt la météo de Nantes', history)).toEqual({ request: 'cherche plutôt la météo de Nantes', by: 'ordre neuf' });
  });
});

describe('jamais une suite', () => {
  const word = exchange('ouvre Word', 'open_application', { name: 'Word' });
  it.each([
    ['ouvre Excel', word],
    ['quelle heure est-il ?', word],
    ['non', word],
    ['non merci', word],
    ['non, c’est faux', word],
    ['mets un minuteur de 5 minutes', exchange('mets un minuteur de 10 minutes', 'rappels_creer', { type: 'minuteur', quand: '10 minutes' })],
    ['et toi ça va ?', word],
    ['et alors ?', word],
    ['40', exchange('mets le son à 70', 'pc_volume', { action: 'regler', niveau: 70 })],
    ['plus tard', exchange('monte le son', 'pc_volume', { action: 'monter' })],
    ['je ne suis pas d’accord', word],
    ['non je t’ai pas demandé ça', word],
    ['et demain je vais à la piscine', word],
  ])('« %s »', (text, history) => {
    expect(follow(text, history)).toBeNull();
  });

  it('sans action avant, rien à reprendre', () => {
    expect(follow('non, dans Documents', [])).toBeNull();
    expect(follow('non, dans Documents', exchange('tu vas bien ?'))).toBeNull();
  });
});

describe('« laisse tomber », juste après (lot 5b bis)', () => {
  const closed = exchange('Quitte Excel', 'close_application', { name: 'Excel' });
  const letGo = (text: string, history = closed) => letGoReply(text, history, NOW.getTime());

  it.each(['laisse tomber', 'Non mais laisse tomber !', 'ah non, laisse', 'bon tant pis', 'c’est bon', 'non c’est bon merci', 'Finalement, oublie.', 'c’est pas grave', 'pas la peine', 'non, rien', 'laisse, je m’en occupe', 'euh nan t’inquiète'])(
    'l’action est faite, rien d’autre ne bouge : « %s »',
    (text) => expect(letGo(text)).toBe(LET_GO_DONE_REPLY),
  );

  it('l’action avait raté : on laisse tomber', () => {
    expect(letGo('tant pis', exchange('Ouvre Zorglub', 'open_application', { name: 'Zorglub' }, 'error'))).toBe(LET_GO_REPLY);
  });

  it.each([
    'laisse tomber le minuteur',
    'laisse Excel ouvert',
    'laisse la musique',
    'oublie le rappel de demain',
    'tant pis, ouvre Word',
    'c’est bon, lance-le',
    'c’est bon ?',
    'c’est bon à savoir',
    'annule',
    'non',
    'rien ne marche',
    'pas grave si je pars demain ?',
  ])('une demande, ou un doute : « %s »', (text) => expect(letGo(text)).toBeNull());

  it('rien avant : la phrase suit son chemin', () => {
    expect(letGo('laisse tomber', [])).toBeNull();
  });

  it('« c’est bon » après une question de Jarvis, ou après une simple réponse : peut-être un « oui »', () => {
    const asks = [...closed.slice(0, -1), { ...createMessage('assistant', 'C’est fermé. Je ferme aussi Word ?'), createdAt: NOW.getTime() - 60_000 }];
    expect(letGo('c’est bon', asks)).toBeNull();
    expect(letGo('laisse tomber', asks)).toBe(LET_GO_DONE_REPLY);
    expect(letGo('c’est bon', exchange('tu préfères lundi ou mardi ?'))).toBeNull();
    expect(letGo('laisse tomber', exchange('tu préfères lundi ou mardi ?'))).toBe(LET_GO_REPLY);
  });
});

describe('le doute, pour le cerveau qui trie', () => {
  it('seulement une phrase courte, après une action, qui n’est pas un ordre', () => {
    const past = lastAction(exchange('ouvre Word', 'open_application', { name: 'Word' }), NOW.getTime());
    expect(mayBeFollowUp('celui de l’année dernière', past)).toBe(true);
    expect(mayBeFollowUp('ouvre Excel', past)).toBe(false);
    expect(mayBeFollowUp('celui de l’année dernière', null)).toBe(false);
  });

  it('la demande complétée garde l’équipe d’avant', () => {
    const past = lastAction(exchange('cherche le devis', 'fichiers_trouver', { nom: 'devis' }), NOW.getTime())!;
    expect(genericFollowUp('celui de l’année dernière', past, 'fichiers')).toMatchObject({ request: 'cherche le devis (précision : celui de l’année dernière)', team: 'fichiers' });
  });
});

describe('les lumières du bureau et l’imprimante 3D (lot 4)', () => {
  const on = exchange('allume la lumière', 'lumieres_regler', { action: 'allumer' });
  const down = exchange('baisse la lumière', 'lumieres_regler', { action: 'baisser' });
  it.each<[string, ChatMessage[], string, Record<string, unknown>]>([
    ['un peu moins', on, 'Baisse un peu les lumières du bureau', { action: 'baisser', valeur: 10 }],
    ['encore', down, 'Baisse les lumières du bureau', { action: 'baisser' }],
    ['c’est trop fort', on, 'Baisse les lumières du bureau', { action: 'baisser' }],
    ['plus clair', on, 'Monte les lumières du bureau', { action: 'monter' }],
    ['trop sombre', down, 'Monte les lumières du bureau', { action: 'monter' }],
    ['baisse-les encore un peu', on, 'Baisse un peu les lumières du bureau', { action: 'baisser', valeur: 10 }],
    ['en bleu plutôt', on, 'Mets les lumières du bureau en bleu', { action: 'couleur', couleur: 'bleu' }],
    ['mé les en rouje', on, 'Mets les lumières du bureau en rouge', { action: 'couleur', couleur: 'rouge' }],
    ['mets-les en rouge', on, 'Mets les lumières du bureau en rouge', { action: 'couleur', couleur: 'rouge' }],
    ['mets-la en bleu', on, 'Mets les lumières du bureau en bleu', { action: 'couleur', couleur: 'bleu' }],
    ['non, vert', on, 'Mets les lumières du bureau en vert', { action: 'couleur', couleur: 'vert' }],
    ['plus chaud', on, 'Mets les lumières du bureau en blanc chaud', { action: 'couleur', couleur: 'blanc chaud' }],
    ['à 40', on, 'Mets les lumières du bureau à 40 %', { action: 'regler', valeur: 40 }],
    ['mets-les à vingt', on, 'Mets les lumières du bureau à 20 %', { action: 'regler', valeur: 20 }],
    ['éteins-les', on, 'Éteins les lumières du bureau', { action: 'eteindre' }],
    ['finalement, éteins-la', on, 'Éteins les lumières du bureau', { action: 'eteindre' }],
    ['rallume', exchange('éteins la lumière', 'lumieres_regler', { action: 'eteindre' }), 'Allume les lumières du bureau', { action: 'allumer' }],
    ['éteins-les', exchange('les leds sont allumées ?', 'lumieres_etat'), 'Éteins les lumières du bureau', { action: 'eteindre' }],
    ['en vert', exchange('allume la lumière Étagère', 'lumieres_regler', { action: 'allumer', lampe: 'Étagère' }), 'Mets la lumière Étagère en vert', { action: 'couleur', couleur: 'vert', lampe: 'Étagère' }],
  ])('« %s »', (text, history, request, args) => {
    const next = follow(text, history);
    expect(next).toMatchObject({ request, team: 'maison', order: { tool: 'lumieres_regler', arguments: args }, by: 'lumières' });
    expect(next!.order!.arguments).toEqual(args);
  });

  it('une autre pièce : la demande nomme la pièce, Jarvis dira qu’elle n’est pas reliée', () => {
    expect(follow('non, dans le salon', on)?.request).toBe('Allume la lumière du salon');
    expect(follow('et celle de la chambre', exchange('éteins la lumière', 'lumieres_regler', { action: 'eteindre' }))?.request).toBe('Éteins la lumière de la chambre');
  });

  it.each(['vert', 'merci', '40', 'éteins le PC', 'éteins', 'mets de la musique', 'lance l’impression', 'non', 'laisse tomber', 'baisse le son', 'coupe-lui la parole'])('pas une suite des lumières : « %s »', (text) => {
    expect(follow(text, on)?.by).not.toBe('lumières');
  });

  it('« mets-la en bleu » juste après une image : l’image, jamais la lumière', () => {
    const image = exchange('dessine une voiture', 'generer_image', { projet: 'perso' });
    expect(follow('mets-la en bleu', image)).toMatchObject({ request: 'Refais la dernière image, mais en bleu', team: 'images', by: 'images' });
    expect(follow('mets-la en grand écran', image)).toBeNull();
    expect(follow('mets-la en pause', image)).toBeNull();
    expect(follow('éteins-les', exchange('ouvre Word', 'open_application', { name: 'Word' }))?.by).not.toBe('lumières');
  });

  const state = exchange('où en est l’impression ?', 'imprimante_etat');
  it.each<[string, ChatMessage[], string]>([
    ['mets-la en pause', state, 'Mets l’impression en pause'],
    ['reprends-la', exchange('mets l’impression en pause', 'imprimante_pause'), 'Reprends l’impression'],
    ['ok, relance-la', exchange('mets l’impression en pause', 'imprimante_pause'), 'Reprends l’impression'],
    ['annule-la', state, 'Annule l’impression'],
    ['non, arrête-la', exchange('mets l’impression en pause', 'imprimante_pause'), 'Annule l’impression'],
    ['et maintenant ?', state, 'Où en est l’impression ?'],
    ['il reste combien de temps ?', state, 'Où en est l’impression ?'],
  ])('imprimante, « %s »', (text, history, request) => {
    expect(follow(text, history)).toMatchObject({ request, by: 'imprimante 3D' });
  });

  it('« non, la cale de porte » après une carte refusée : l’autre fichier, avec sa carte', () => {
    const start = (status: 'ok' | 'denied') => exchange('lance l’impression du support', 'imprimante_lancer', { fichier: 'support' }, status);
    expect(follow('non, la cale de porte', start('denied'))).toMatchObject({ team: 'imprimante', order: { tool: 'imprimante_lancer', arguments: { fichier: 'la cale de porte' } } });
    // Déjà partie : rien ne se lance par-dessus.
    expect(follow('non, la cale de porte', start('ok'))?.order).toBeUndefined();
  });

  it.each(['pause', 'mets en pause', 'stop', 'arrête', 'annule', 'merci', 'mets la musique en pause', 'reprends la musique'])('pas une suite de l’imprimante : « %s »', (text) => {
    expect(follow(text, state)?.by).not.toBe('imprimante 3D');
  });

  it('sans rien avant, ces mots ne veulent rien dire de la maison', () => {
    for (const text of ['éteins-les', 'mets-la en pause', 'en bleu plutôt', 'un peu moins']) expect(follow(text, [])).toBeNull();
  });
});

describe('un autre site (tâche 04g)', () => {
  const bloque = exchange('bloque youtube.com', 'siteblock_add_domain', { domain: 'youtube.com' });
  it('« non pas celui-là, twitch.tv » bloque Twitch, et dit que YouTube l’est encore', () => {
    const suite = follow('non pas celui-là, twitch.tv', bloque);
    expect(suite?.order).toMatchObject({ team: 'concentration', tool: 'siteblock_add_domain', arguments: { domain: 'twitch.tv' } });
    expect(suite?.order?.note).toContain('youtube.com reste bloqué');
  });
  it('« et twitch.tv aussi » : pas de note ; un premier blocage refusé non plus', () => {
    expect(follow('et twitch.tv aussi', bloque)?.order).toEqual({ team: 'concentration', tool: 'siteblock_add_domain', arguments: { domain: 'twitch.tv' } });
    expect(follow('non, twitch.tv', exchange('bloque youtube.com', 'siteblock_add_domain', { domain: 'youtube.com' }, 'denied'))?.order).not.toHaveProperty('note');
  });
  it('après un déblocage, c’est un déblocage', () => {
    expect(follow('non, twitch.tv', exchange('débloque youtube.com', 'siteblock_remove_domain', { domain: 'youtube.com' }))?.order).toMatchObject({ tool: 'siteblock_remove_domain' });
  });
  it.each(['non, débloque twitch.tv', 'non, celui de mon frère', 'c’est quoi twitch.tv ?', 'non, twitch', 'non, j’ai dit 2.5', 'non, c’est rapport.pdf'])('pas par cette règle : « %s »', (phrase) => {
    expect(follow(phrase, bloque)?.by).not.toBe('sites');
  });
});
