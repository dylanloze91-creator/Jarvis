import { describe, expect, it } from 'vitest';
import { INVENTED_DETAIL, UNASKED_DETAIL, inventedNumbers, unaskedCall } from './askedFor.js';

const NOW = new Date('2026-12-25T10:00:00');
const turn = (request: string, more: { lastReply?: string; read?: string[]; before?: string[] } = {}) => ({ request, lastReply: '', read: [] as string[], ...more });
const why = (tool: string, request: string, args: Record<string, unknown> = {}, more = {}) => unaskedCall(tool, args, turn(request, more), NOW)?.technical ?? null;

describe('un geste que la phrase ne demande pas', () => {
  it('« balance le pédéhef du devi sur mon tel » : ni ouvrir, ni écrire un fichier (mesure du 25 décembre 2026)', () => {
    const said = 'balance le pédéhef du devi sur mon tel';
    expect(why('fichier_ecrire', said, { nom: 'devi_balance.jpg', contenu: 'Solde total : 17 900,48 €' })).toBe(UNASKED_DETAIL);
    expect(why('fichier_ouvrir', said, { chemin: 'Documents/devi.pdf' })).toBe(UNASKED_DETAIL);
    expect(why('telephone_envoyer', said, { chemin: 'Documents/devis.pdf' })).toBeNull();
    expect(unaskedCall('fichier_ecrire', { contenu: 'x' }, turn(said))!.content.split('\n')[0]).toBe(
      'Échec : je n’ai pas écrit de fichier, la demande n’en parle pas.',
    );
  });

  it('une impression qu’on regarde n’est ni mise en pause ni annulée (lot 4)', () => {
    for (const tool of ['imprimante_pause', 'imprimante_reprendre', 'imprimante_annuler']) expect(why(tool, 'l’impression, elle en est où ?'), tool).toBe(UNASKED_DETAIL);
    expect(why('imprimante_pause', 'tu peux suspendre l’impression une minute ?')).toBeNull();
    expect(why('imprimante_pause', 'mé limpression en poze')).toBeNull();
    expect(why('imprimante_annuler', 'arete limpression')).toBeNull();
    expect(why('imprimante_annuler', 'anule limpression')).toBeNull();
    expect(why('imprimante_reprendre', 'remets-la en route', {}, { before: ['mets l’impression en pause'] })).toBeNull();
    expect(unaskedCall('imprimante_annuler', {}, turn('ça avance ?'))!.content.split('\n')[0]).toBe('Échec : je n’ai rien annulé, la demande n’en parle pas.');
  });

  it('« ouvre le bloc-notes » n’écrit pas de fichier, même juste après « crée un dossier » (mesure du 25 décembre 2026)', () => {
    const before = { before: ['Crée un dossier Vacances sur le bureau'] };
    for (const tool of ['fichier_ecrire', 'fichier_ouvrir', 'fichier_renommer']) expect(why(tool, 'ouvre le bloc-notes', { nom: 'bloc-notes.txt' }, before), tool).toBe(UNASKED_DETAIL);
    expect(why('open_application', 'ouvre le bloc-notes', { name: 'Bloc-notes' }, before)).toBeNull();
    expect(why('fichier_ouvrir', 'ouvre le fichier courses.txt', { nom: 'courses.txt' }, before)).toBeNull();
  });

  it.each([
    // écrire
    ['fichier_ecrire', 'Écris un fichier recette.txt sur le bureau avec farine, œufs et lait'],
    ['fichier_ecrire', 'écri moi un fichié texte avec la liste du matériel'],
    ['fichier_ecrire', 'mets ta réponse dans un fichier sur le bureau'],
    ['fichier_ecrire', 'range-moi tout ça dans un txt'],
    ['fichier_ecrire', 'enregistre la réponse sur le bureau'],
    ['fichier_ecrire', 'sauve ça dans mes documents'],
    ['fichier_ecrire', 'ajoute une ligne au fichier courses'],
    ['fichier_ecrire', 'j’aimerais un document avec les horaires'],
    ['fichier_ecrire', 'note-moi les étapes dans un fichier'],
    ['fichier_ecrire', 'exporte la liste en csv'],
    ['fichier_ecrire', 'fais un fichier avec les étapes et envoie-le sur mon téléphone'],
    // renommer
    ['fichier_renommer', 'renome le fichié devi en devi garage'],
    ['fichier_renommer', 'change le nom du dossier Photos'],
    ['fichier_renommer', 'le devis, appelle-le devis final'],
    // compresser
    ['zip_creer', 'zipe mwa le dossié photo de noël'],
    ['zip_creer', 'fé un zipe du dossié vacance'],
    ['zip_creer', 'compresse le dossier Factures'],
    ['zip_creer', 'archive-moi les photos de juin'],
    ['zip_creer', 'envoie le dossier photos sur mon téléphone'],
    // supprimer
    ['delete_file', 'suprime le fichié brouillon'],
    ['delete_file', 'mets le vieux devis à la corbeille'],
    ['delete_file', 'vire-moi ce fichier'],
    // copier
    ['presse_papiers_copier', 'copi la référense ABX 42 dans le press papier'],
    ['presse_papiers_copier', 'mets ta réponse dans le presse-papiers'],
    ['presse_papiers_copier', 'prépare-moi ça à coller dans un mail'],
    // ouvrir : seulement refusé quand la phrase ne demande que d'envoyer
    ['fichier_ouvrir', 'mon CV s’il te plaît'],
    ['fichier_ouvrir', 'Ouvre mon CV à l’écran'],
    ['fichier_ouvrir', 'cherche mon fichier budget et lis-le moi'],
    ['fichier_ouvrir', 'ouvre le devis puis envoie-le sur mon téléphone'],
    // retenir
    ['remember_jarvis', 'Retiens que mon garagiste s’appelle Momo'],
    ['remember_jarvis', 'je suis allergique aux noix'],
    ['remember_jarvis', 'tu savais que mon chien s’appelle Rex ?'],
  ])('%s : « %s » le demande', (tool, request) => {
    expect(why(tool, request)).toBeNull();
  });

  it.each([
    ['fichier_ecrire', 'envoie la photo du garage sur mon iPhone'],
    ['fichier_ecrire', 'ouvre le fichié bujet dans exel'],
    ['fichier_ecrire', 'ouvre « à écrire.txt »'],
    ['fichier_ecrire', 'quel temps fait-il demain ?'],
    ['fichier_renommer', 'ouvre le devis du garage'],
    ['fichier_renommer', 'zipe mwa le dossié photo'],
    ['zip_creer', 'renomme le dossier Photos'],
    ['delete_file', 'renomme le fichier scan en facture mai'],
    ['delete_file', 'déplace notes.txt dans Archives'],
    ['presse_papiers_copier', 'lis-moi le fichier recette'],
    ['presse_papiers_copier', 'écris un fichier avec les étapes'],
    ['fichier_ouvrir', 'Mets la photo du garage sur mon iPhone'],
    ['remember_jarvis', 'c’est quoi la capitale du Pérou ?'],
  ])('%s : « %s » ne le demande pas', (tool, request) => {
    expect(why(tool, request)).toBe(UNASKED_DETAIL);
  });

  it('une suite se lit avec la demande d’avant, ou avec ce que Jarvis vient de proposer', () => {
    expect(why('fichier_ecrire', 'et sur le bureau', {}, { before: ['écris un fichier avec les étapes'] })).toBeNull();
    expect(why('fichier_ecrire', 'oui vas-y', {}, { lastReply: 'Tu veux que je l’écrive dans un fichier ?' })).toBeNull();
    expect(why('zip_creer', 'celui de juin', {}, { before: ['compresse le dossier photos'] })).toBeNull();
    // Un autre geste est demandé : la phrase d'avant ne compte plus.
    expect(why('fichier_ecrire', 'envoie-le sur mon téléphone', {}, { before: ['écris un fichier avec les étapes'] })).toBe(UNASKED_DETAIL);
    expect(why('delete_file', 'renomme-le en devis', {}, { before: ['supprime le brouillon'] })).toBe(UNASKED_DETAIL);
  });

  it('les autres outils et une phrase absente ne sont pas concernés', () => {
    expect(why('open_application', 'quelle heure est-il ?')).toBeNull();
    expect(why('fichier_ecrire', '')).toBeNull();
  });
});

describe('un nombre que personne n’a dit', () => {
  const COTES = 'écri moi un fichié texte avec les cote de la caisse, trente par vingt';

  it('« trente par vingt » : 30 et 20, pas 25 ni 3025, ni un calcul (mesure du 25 décembre 2026)', () => {
    expect(inventedNumbers('COTE CAISSE\n---------\nCP-3025\nX: 30\nY: 25', turn(COTES), NOW)).toEqual(['3025', '25']);
    expect(inventedNumbers('30 par 20 = 600', turn(COTES), NOW)).toEqual(['600']);
    expect(inventedNumbers('Cotes de la caisse : 30 x 20', turn(COTES), NOW)).toEqual([]);
    expect(inventedNumbers('Cotes de la caisse : trente par vingt-cinq', turn(COTES), NOW)).toEqual(['vingt-cinq']);
    expect(why('fichier_ecrire', COTES, { nom: 'cotes.txt', contenu: 'X: 30\nY: 25' })).toBe(INVENTED_DETAIL);
    expect(unaskedCall('fichier_ecrire', { contenu: 'X: 30\nY: 25' }, turn(COTES), NOW)!.content.split('\n')[0]).toBe(
      'Échec : je n’ai pas écrit de fichier, un nombre du texte ne vient pas de ta demande (25).',
    );
  });

  it.each([
    ['Crée un fichier texte mesures avec longueur douze et largeur huit', 'Longueur : 12 cm\nLargeur : 8 cm'],
    ['écris un fichier avec quatre-vingt-dix par mille deux cents', '90 x 1 200'],
    ['note dans un fichier : ouvert de 9 h à 18 h trente', '9:00 - 18:30'],
    ['mets 0,4 et deux virgule cinq dans un fichier', 'Buse 0.4, hauteur 2,5'],
    ['écris dans un fichier : téléphone 01 23 45 67 89', 'Tél. 0123456789'],
    ['écris un fichier avec trois achats : pain, lait, sel', '1. pain\n2. lait\n3. sel'],
    ['écris un fichier avec la réunion à 14 h et la date du jour', 'Réunion du 25/12/2026 à 14h00'],
    ['écris les dépenses 30 et 20 et le total dans un fichier', '30 + 20 = 50'],
    ['écris-moi une liste de dix idées dans un fichier', '10 idées\n- courir 30 minutes\n- 45 pompes'],
    ['écris un fichier avec une liste de 5 films des années 90', 'Heat (1995)'],
    ['écris un fichier recette.txt avec farine, œufs et lait', '200 g de farine, 3 œufs, 50 cl de lait'],
    ['crée le fichier mesures2.txt avec bonjour dedans', 'Bonjour le monde, 7 fois.'],
  ])('« %s » : rien d’inventé', (request, text) => {
    expect(inventedNumbers(text, turn(request), NOW)).toEqual([]);
  });

  it('ce qui a été dit ou lu avant compte', () => {
    const request = 'écris la cote de 30 et celle de tout à l’heure dans un fichier';
    expect(inventedNumbers('30 et 45', turn(request), NOW)).toEqual(['45']);
    expect(inventedNumbers('30 et 45', turn(request, { lastReply: 'La hauteur est de 45 mm.' }), NOW)).toEqual([]);
    expect(inventedNumbers('30 et 45', turn(request, { read: ['hauteur = 45'] }), NOW)).toEqual([]);
    expect(inventedNumbers('30 et 45', turn(request, { before: ['la hauteur fait quarante-cinq'] }), NOW)).toEqual([]);
  });

  it('des cotes demandées sans aucun chiffre ne se devinent pas', () => {
    expect(inventedNumbers('Longueur 80, largeur 40', turn('écri un fichié avec les cotes de la caisse'), NOW)).toEqual(['80', '40']);
  });

  it('vaut aussi pour la mémoire et le presse-papiers', () => {
    expect(why('remember_jarvis', 'retiens que la caisse fait trente par vingt', { text: 'La caisse fait 30 x 25.' })).toBe(INVENTED_DETAIL);
    expect(why('remember_jarvis', 'retiens que la caisse fait trente par vingt', { text: 'La caisse fait 30 x 20.' })).toBeNull();
    expect(why('presse_papiers_copier', 'copi la référense ABX 42 dans le press papier', { texte: 'référence ABX 42' })).toBeNull();
    expect(why('presse_papiers_copier', 'copi la référense ABX 42 dans le press papier', { texte: 'référence ABX 420' })).toBe(INVENTED_DETAIL);
  });
});

describe('rappels : « tous », « demain » et une durée seulement si la phrase les dit (carte 04m, mesuré par le testeur)', () => {
  /** Il est 14 h : 16 h 30 est encore à venir, 7 h est passé. */
  const NOW = new Date(2026, 11, 30, 14, 0);
  const pose = (said: string, quand: string, more: { before?: string[]; type?: string } = {}) =>
    unaskedCall('rappels_creer', { type: more.type ?? 'rappel', quand, texte: 'x' }, turn(said, more.before ? { before: more.before } : {}), NOW);

  it.each(['pose un minuteur de 7 minutes, non, laisse tomber', 'mets un réveil à 6 heures 30 et non 8 heures', 'arrête le minuteur', 'annule le rappel du garage', 'c’est bon pour le réveil', 'annule le minuteur tout de suite'])(
    '« %s » : tout annuler est refusé, et ce n’est pas un essai de la demande',
    (said) => {
      const why = unaskedCall('rappels_annuler', { tous: true }, turn(said));
      expect(why?.technical).toBe(UNASKED_DETAIL);
      expect(why?.content).toContain('personne n’a demandé de tout annuler');
      // Sans « tous », l'appel passe : seul le tout est gardé.
      expect(unaskedCall('rappels_annuler', {}, turn(said))).toBeNull();
    }
  );
  it.each([
    'annule tous mes rappels', 'supprime toutes les alarmes', 'annule mes réveils', 'arrête les deux minuteurs', 'enlève tout', 'annule l’ensemble des rappels', 'annule chaque rappel',
    // Relecture : un chiffre devant le nom, un pronom, « plus de », « aucun ».
    'annule mes 2 minuteurs', 'annule les 3 rappels de demain', 'annule-les', 'annule les deux', 'je ne veux plus de rappels', 'plus aucun réveil', 'vire les timers',
  ])('« %s » : tout annuler est demandé', (said) => {
    expect(unaskedCall('rappels_annuler', { tous: true }, turn(said))).toBeNull();
  });
  it.each([
    'annule un des deux minuteurs', 'annule le premier des minuteurs', 'annule le rappel pour les deux', 'annule le rappel de 18 heures, aucun intérêt',
    'annule le minuteur des pâtes, égoutte-les', 'annule le minuteur, c’est tout', 'après tout, annule le rappel du garage', 'annule le rappel, pas du tout utile',
    'annule le rappel de chaque lundi', 'annule le plus vieux de mes rappels', 'annule l’un de mes rappels', 'annule le rappel de l’ensemble vocal',
  ])('« %s » : une partie seulement, tout annuler est refusé (seconde relecture)', (said) => {
    expect(unaskedCall('rappels_annuler', { tous: true }, turn(said))?.technical).toBe(UNASKED_DETAIL);
  });
  it.each(['rappelle-moi au bout de 2 heures de sortir le gâteau', 'rappelle-moi de sortir le gâteau, il lui faut encore 2 heures', 'rappelle-moi toutes les 2 heures de boire', 'préviens-moi quand 2 heures seront passées', 'compte 2 heures', 'lance 2 heures de cuisson'])(
    '« %s » : c’est une durée, « dans 2 heures » est posé (seconde relecture)',
    (said) => {
      expect(pose(said, 'dans 2 heures')).toBeNull();
    }
  );
  it('« demain » dit deux phrases plus haut : « à 18 heures » posé demain passe', () => {
    expect(pose('à 18 heures', 'demain à 18 h', { before: ['rappelle-moi demain d’appeler le garage', 'oui'] })).toBeNull();
  });
  it('« mets un réveil à 9 heures 15 et non 9 heures 45 » : décaler celui qui existe est refusé ; « décale mon réveil » passe (testeur)', () => {
    expect(unaskedCall('rappels_decaler', { quoi: 'réveil', quand: 'à 9 h 15' }, turn('mets un réveil à 9 heures 15 et non 9 heures 45'))?.content).toContain('poser un nouveau');
    for (const said of ['mets un réveil à 9 heures et celui de 7 heures mets-le à 8 heures', 'ajoute un rappel pour le garage et mon réveil passe-le à 8 heures', 'pose un minuteur de 10 minutes et rajoute 5 minutes à celui des pâtes', 'décale mon réveil à 9 heures 15, non, 9 heures 45', 'mets un réveil à 9 heures au lieu de celui de 7 heures', 'repousse le réveil de 10 minutes', 'le réveil, plutôt 9 heures']) {
      expect(unaskedCall('rappels_decaler', { quoi: 'réveil', quand: 'à 9 h 15' }, turn(said)), said).toBeNull();
    }
  });
  it('« oui » après « Je les annule tous ? » : demandé', () => {
    expect(unaskedCall('rappels_annuler', { tous: true }, turn('oui', { lastReply: 'Tu as trois rappels. Je les annule tous ?' }))).toBeNull();
    expect(unaskedCall('rappels_annuler', { tous: true }, turn('oui', { lastReply: 'J’annule le rappel du garage ?' }))).not.toBeNull();
  });

  it.each([
    ['rappelle-moi à 16 heures de passer prendre Zoé, non, 16 heures 30', 'à 16 h 30'],
    ['rappelle-moi à 19 heures de dire non à Karim', 'à 19 h'],
    ['mon oncle arrive à 15 heures, rappelle-moi de ranger', 'à 15 h'],
  ])('« %s » : l’heure est à venir, « demain » ajouté par le modèle est refusé', (said, hour) => {
    expect(pose(said, `demain ${hour}`)?.content).toContain('personne n’a dit « demain »');
    expect(pose(said, hour)).toBeNull();
  });
  it.each(['dans 4 heures', 'dans une heure', 'd’ici 2 heures'])('« mon oncle arrive à 15 heures, rappelle-moi de ranger » : « %s » change l’heure dite en durée, refusé', (quand) => {
    expect(pose('mon oncle arrive à 15 heures, rappelle-moi de ranger', quand)?.content).toContain('pas une durée');
  });

  // Tout ce qui est moins net passe : le contrôle ne refuse que le cas mesuré (relecture du 30/12).
  it.each([
    ['rappelle-moi demain à 9 heures d’appeler Léa', 'demain à 9 h'],
    ['mets un réveil mardi à 7 h', 'demain à 7 h'],
    ['rappelle-moi le 3 janvier de payer', 'demain'],
    ['rappelle-moi dans deux jours de rendre le livre', 'après-demain'],
    ['rappelle-moi après-demain à midi', 'après-demain à 12 h'],
    ['un réveil pour le lendemain 8 h', 'demain à 8 h'],
    ['rappelle-moi ce week-end de tondre', 'demain à 10 h'],
    // L'heure dite est déjà passée aujourd'hui : « demain » est juste.
    ['réveille-moi à 7 heures', 'demain à 7 h'],
    ['rappelle-moi à 2 heures du matin de fermer', 'demain à 2 h'],
    ['réveille-moi cette nuit à 1 heure', 'demain à 1 h'],
    ['rappelle-moi au réveil de boire', 'demain matin'],
    ['rappelle-moi dans 24 heures de relancer', 'demain'],
    // Demies, quarts, heures en lettres.
    ['réveille-moi à 17 heures et demie', 'à 17 h 30'],
    ['rappelle-moi à midi et quart de manger', 'à 12 h 15'],
    ['rappelle-moi à 18 heures moins le quart', 'à 17 h 45'],
    ['rappelle-moi à minuit de fermer', '24h'],
    // L'heure dite n'est pas celle du rappel.
    ['j’ai rendez-vous à 15 heures, rappelle-moi une heure avant', 'à 14 h'],
    ['le film commence à 20h30, préviens-moi 10 minutes avant', 'à 20 h 20'],
    ['mon train part à 16 heures, rappelle-moi demain matin de prendre le billet', 'demain matin'],
    ['rappelle-moi ce soir d’appeler maman, elle rentre à 18 heures', 'ce soir'],
    ['rappelle-moi entre 15h et 16h de sortir', 'à 15 h 30'],
    ['mon oncle arrive à 15 heures, rappelle-moi de ranger', 'à 18 h'],
    // Une durée dite.
    ['rappelle-moi dans 20 minutes de couper le four, il est 18 h', 'dans 20 minutes'],
    ['rappelle-moi tout à l’heure de sortir', 'dans une heure'],
    ['rappelle-moi ce soir de dormir 8 heures', 'ce soir'],
    ['rappelle-moi demain qu’il y a 5 heures de route', 'demain'],
  ])('« %s » → « %s » : posé', (said, quand) => {
    expect(pose(said, quand)).toBeNull();
  });
  it.each([
    ['mets un minuteur 1 heure', 'dans une heure'],
    ['mets un minuteur 1h30', 'dans 90 minutes'],
    ['minuteur 2 heures', 'dans 2 heures'],
    ['mets un minuteur de 3 heures', 'dans 3 heures'],
  ])('« %s » → « %s » : un minuteur est une durée, posé', (said, quand) => {
    expect(pose(said, quand, { type: 'minuteur' })).toBeNull();
    expect(pose(said, quand)).toBeNull();
  });
  it('« à 16 heures », après « rappelle-moi demain d’appeler le garage » : le jour vient de la phrase d’avant', () => {
    expect(pose('à 16 heures', 'demain à 16 h', { before: ['rappelle-moi demain d’appeler le garage'] })).toBeNull();
  });
});
