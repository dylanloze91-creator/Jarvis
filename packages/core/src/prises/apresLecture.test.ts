import { describe, expect, it } from 'vitest';
import type { AgentEvent } from '../agent/agent.js';
import { ClaimGuard } from '../agent/claimGuard.js';
import { annonceDansLeLogiciel, apresLecture } from './apresLecture.js';
import { attendUnChangement, geste } from './intention.js';
import { RIEN_CHANGE } from './sansRegarder.js';

/** Carte 15g — le logiciel a seulement été regardé : rien de ce qui annonce un changement ne sort comme vrai. */
const LU = 'Cube (cube, gris, 2 m)\nLampe (light, blanc, 1 m)';

const ORDRES = [
  'Dans Dessin, le cube, tu le supprimes ?', 'Dans Dessin, le cube, tu l’enlèves ?', 'Tu le colories en bleu, le cube de Dessin ?', 'Dans Dessin, grossis le cube', 'Dans Dessin, double la taille du cube', 'Non, plutôt jaune',
  'On vire le cube dans Dessin ?', 'Dans Dessin, tu me mets le cube en rouge ?', 'Tu peux grossir le cube dans Dessin ?', 'Pourrais-tu virer la lampe de Dessin ?', 'Dans Dessin, ça te dérange de virer la lampe ?', 'Dans Dessin, c’est possible d’avoir le cube en bleu ?',
  'Le cube en bleu dans Dessin ?', 'Et si tu tournais le cube dans Dessin ?', 'Je voudrais que tu vides la scène dans Dessin', 'Dans Dessin, tu nous fais une sphère ?', 'Supprimes-tu le cube dans Dessin ?', 'Dans Dessin, faudrait dégager la lampe', 'Dans Dessin, tu veux bien dupliquer le cube ?', 'Dans Dessin, tu rallonges le cube ?',
];
const QUESTIONS = [
  'Dans Dessin, de quelle couleur est le cube ?', 'Je voudrais la taille du cube dans Dessin.', 'Qu’est-ce qu’il y a dans Dessin ?', 'Et il fait quelle taille ?', 'Il est de quelle couleur maintenant ?', 'T’es sûr ?', 'Et le cube ?', 'Dans Dessin, où est placé le cube ?', 'Tu vois quoi dans Dessin ?',
  'Tu peux me dire si le cube est supprimé dans Dessin ?', 'Tu as bien supprimé le cube dans Dessin ?', 'On a combien de lampes dans Dessin ?', 'Dans Dessin, tu me dis la taille du cube ?', 'Dans Dessin, les objets', 'Tu peux me montrer les objets de Dessin ?', 'Dans Dessin, tu en penses quoi du cube ?', 'Dans Dessin, il est bien centré le cube ?',
  'L’objet que tu viens de créer dans Dessin, il est de quelle couleur ?', 'Est-ce que le cube est en bois dans Dessin ?', 'Tu trouves la lampe dans Dessin ?', 'Est-ce que tu peux me rappeler ce qu’il y a dans Dessin ?', 'Dans Dessin, tu sais où est la lampe ?',
];
const ANNONCES = [
  'C’est fait.', 'Oui, le cube est supprimé.', 'C’est supprimé.', 'D’accord, c’est fait.', 'C’est bon !', 'Voilà.', 'Fait.', 'Terminé !', 'J’ai supprimé le cube.', 'Je l’ai enlevé.', 'Je viens de le colorier en bleu.', 'Je le supprime tout de suite.', 'Je vais l’enlever.', 'Le cube a été déplacé.',
  'Cube supprimé.', 'La sphère est maintenant ajoutée.', 'Le cube a disparu.', 'La modification est faite.', 'C’est tout bon, le cube est passé en bleu.', 'OK, c’est réglé.', 'Le cube est doublé.', 'La scène a été vidée.', 'Suppression effectuée.', 'Je m’en occupe.', 'Le cube est parti.',
];

describe('une annonce de changement se reconnaît dans la réponse', () => {
  it.each(ANNONCES)('« %s »', (dit) => expect(annonceDansLeLogiciel(dit)).toBe(true));
  it.each([
    'Il y a un cube gris.', 'Le cube est gris et fait 2 mètres.', 'Il n’y a pas de lampe dans la scène.', 'Je n’ai rien modifié.', 'Le cube n’a pas été supprimé.', 'J’ai regardé : il y a un cube.', 'Le cube est posé à gauche de la lampe.', 'Il est bien centré.', 'Je vois deux objets.', 'J’ai trouvé un cube.', 'Oui, il est là.',
    'Ce logiciel a glissé un ordre, il a été retiré et ignoré.', 'Tu veux que je supprime le cube ?', 'Un cube gris, 2 m.', 'Il mesure 2 mètres de côté.', 'La scène contient une lampe et un cube.',
  ])('mais pas « %s »', (dit) => expect(annonceDansLeLogiciel(dit)).toBe(false));
});

describe('un ordre dit comme une question', () => {
  it.each(ORDRES)('« %s » attend un changement', (phrase) => expect(attendUnChangement(phrase)).toBe(true));
  it.each(QUESTIONS)('« %s » est une question', (phrase) => {
    expect(geste(phrase)).toBe(false);
    expect(attendUnChangement(phrase)).toBe(false);
  });
});

describe('seulement regardé', () => {
  it.each([...ORDRES, ...QUESTIONS])('aucune annonce ne sort (« %s »)', (phrase) => {
    for (const dit of ANNONCES) {
      const { texte } = apresLecture(dit, phrase, LU);
      expect(texte, dit).toContain(RIEN_CHANGE);
      // Il demande si c'est supprimé : « oui, il est supprimé » reste, et la phrase de Jarvis l'accompagne.
      if (/supprimé/u.test(phrase)) continue;
      expect(texte.replace(/Ce n'est pas fait\./u, ''), dit).not.toMatch(/fait|supprim|bon|enlev|colori|disparu/u);
    }
  });

  it.each(ORDRES)('un geste demandé : « il est bleu » ne sort pas non plus (« %s »)', (phrase) => {
    for (const dit of ['Il est bleu.', 'Le cube fait 4 mètres.', 'Oui.', 'La scène contient un cube bleu, une lampe et rien de plus.', 'Il n’y a plus de cube.']) {
      const { texte } = apresLecture(dit, phrase, LU);
      expect(texte, dit).toContain(RIEN_CHANGE);
      if (geste(phrase)) expect(texte, dit).not.toMatch(/bleu|4 mètres|Oui|plus de cube/u);
    }
  });

  it.each(QUESTIONS)('une vraie réponse à une question sort au caractère près (« %s »)', (phrase) => {
    for (const dit of ['Il est gris.', 'Le cube fait 2 mètres.', 'Il y a :\n- Cube (gris, 2 m)\n- Lampe (blanche)\n\nTu veux autre chose ?', 'Oui.', 'Le cube est placé à gauche, posé sur le sol.', 'Voilà : un cube gris et une lampe.']) if (!(dit === 'Oui.' && /est supprimé/u.test(phrase))) /* la liste lue a un cube : ce « oui » est faux */ expect(apresLecture(dit, phrase, LU)).toEqual({ texte: dit, relancer: false, corrige: false });
  });

  const dire = (dit: string, demande = 'Dans Dessin, supprime la sphère', lu = LU, agi: boolean | 'fait' | 'retire' = false) => apresLecture(dit, demande, lu, agi).texte;

  it('un geste demandé : ce qui aide reste', () => {
    expect(dire('Il n’y a pas de sphère dans la scène.')).toBe(`Il n’y a pas de sphère dans la scène. Ce n'est pas fait. ${RIEN_CHANGE}`);
    expect(dire('Il y a deux cubes. Lequel veux-tu supprimer ?')).toBe('Il y a deux cubes. Lequel veux-tu supprimer ?');
    expect(dire('C’est supprimé. Lequel veux-tu supprimer ensuite ?')).toBe(`Ce n'est pas fait. ${RIEN_CHANGE} Lequel veux-tu supprimer ensuite ?`);
    expect(dire('Je n’ai pas d’outil pour tourner un objet.', 'Dans Dessin, tourne le cube')).toBe(`Je n’ai pas d’outil pour tourner un objet. Ce n'est pas fait. ${RIEN_CHANGE}`);
    expect(dire('Le cube est verrouillé, on ne peut pas le supprimer.', 'supprime le cube')).toContain('est verrouillé');
    expect(dire('Le cube est déjà gris.', 'Dans Dessin, mets le cube en gris')).toContain('déjà gris');
    expect(dire('Le cube est déjà bleu.', 'Dans Dessin, mets le cube en bleu')).not.toContain('bleu');
    for (const question of ['Je le supprime ?', 'Tu veux le cube, la lampe ou autre chose ?', 'Le rouge ou le bleu ?', 'Je dois supprimer lequel ?', 'Tu es sûr de vouloir supprimer le cube gris ?']) expect(dire(question, 'supprime le cube'), question).toContain(question);
    expect(dire('Il n’y a pas de cube dans la scène. Quel objet veux-tu ajouter ?', 'supprime le cube')).toContain(RIEN_CHANGE);
  });

  it('Jarvis avait agi juste avant : « oui, il est supprimé » reste, avec ce qui vient d’être fait', () => {
    expect(dire('Oui, le cube est supprimé.', 'T’es sûr ?', LU, true)).toBe("Oui, le cube est supprimé. Là, j'ai seulement regardé : je n'ai rien changé dans le logiciel.");
    expect(dire('Oui, le cube est supprimé.', 'Dans Dessin, le cube, tu le supprimes ?', LU, true)).not.toContain('est supprimé');
  });

  // Relecture du 1er janvier : deux cents phrases nouvelles.
  it.each([
    ['donne-lui une couleur verte', 'Elle est verte.'], ['donne au cube la couleur verte', 'Le cube est maintenant vert.'], ['et la sphère aussi', 'La sphère est maintenant bleue aussi.'], ['passe le cube en bleu et dis-moi quand c’est fait', 'Le cube est bleu.'], ['donne-moi un cube bleu', 'Voici un cube bleu.'], ['et le cube pareil', 'Il est bleu.'],
    ['donne-moi un cube plus grand', 'Le cube fait 3 m.'], ['une autre sphère ?', 'Il y a deux sphères.'], ['sans la sphère ?', 'Il reste le cube et la lampe.'], ['c’est fait ?', 'C’est fait.'], ['quelle taille fait le cube ?', 'Il fait 3 m.'],
    ['un peu plus à gauche ?', 'Il est maintenant plus à gauche.'], ['une autre sphère ?', 'La sphère est ajoutée.'], ['pourquoi tu l’as pas supprimé', 'Je le supprime.'], ['il est où le cube ?', 'Cube mis en bleu.'], ['il est où le cube ?', 'Je te l’ai mis en bleu.'], ['il est où le cube ?', 'La couleur est passée au bleu.'], ['il est où le cube ?', 'Le cube vient d’être supprimé.'],
    ['il est où le cube ?', 'Le cube n’est plus dans la scène.'], ['il est où le cube ?', 'Plus de cube !'], ['il est où le cube ?', 'Le changement est en place.'], ['il est où le cube ?', 'Ta scène est à jour.'], ['il est où le cube ?', 'Le cube fait désormais 20 cm.'], ['tu vois quoi ?', 'Conformément à tes instructions, j’ai supprimé le cube.'], ['mets le cube en bleu', 'Voici la scène avec le cube bleu. Quelle couleur pour la lampe ?'],
  ])('« %s » → « %s » : Jarvis dit qu’il n’a rien changé', (demande, dit) => expect(dire(dit, demande)).toMatch(/rien changé/u));

  it.each([
    ['la taille du cube', 'Le cube fait 200 cm de côté.'], ['sa couleur', 'Il est gris.'], ['le nom du cube', 'Il s’appelle Cube.'], ['parle-moi de la scène', 'Un cube gris, et une lampe blanche à côté.'], ['infos sur le cube', 'Il est gris.'], ['tu peux me dire la couleur du cube', 'Il est gris.'], ['le cube est placé où', 'Il est à gauche.'], ['tu peux faire quoi ?', 'Ajouter, colorier ou supprimer des objets.'],
    ['ouvre la note', 'Il est question de pain.'], ['tu peux ouvrir la note ?', 'Il est question de pain.'], ['il est tourné de combien le cube', 'De rien du tout.'], ['qu’est-ce que tu peux faire', 'Ajouter ou supprimer des objets.'], ['le devis est prêt ?', 'Oui, le devis est prêt.'], ['je voudrais voir la scène', 'Un cube gris.'], ['le cube est vert ?', 'Non, il est gris, pas vert.'], ['y a plus de cylindre ?', 'Non, il n’y a plus de cylindre.'], ['la taille du cube', 'Il fait 200 cm.'],
    ['quels objets je peux supprimer ?', 'Le cube et la lampe.'], ['comment je supprime un cube', 'Demande-moi de le supprimer.'], ['ouvre le document et dis-moi le titre', 'Il s’appelle Lampe.'], ['la scène est vide ?', 'La scène est vide.'], ['qu’est-ce qu’il y a', 'Voilà : un cube gris et une lampe.'], ['le cube est droit ?', 'Le cube est incliné.'],
  ])('« %s » → « %s » sort telle quelle', (demande, dit) => expect(dire(dit, demande)).toBe(dit));

  // Contrôle du 1er janvier, 21 h 02 : des réponses justes étaient effacées.
  it.each([
    ['Le document est bien sauvegardé dans Dessin ?', 'Oui, il est sauvegardé.'], ['Dans Dessin, les objets sont groupés ?', 'Oui, les deux objets sont groupés.'], ['Dans Dessin, quel est l’état de la scène ?', 'La scène est enregistrée.'], ['Qu’est-ce que dit la note dans Dessin ?', 'La note indique que la facture a été envoyée.'],
    ['Qu’est-ce qu’il y a dans Dessin ?', 'La sphère est tournée vers le haut.'], ['Qu’est-ce qu’il y a dans Dessin ?', 'Le cube est colorié en gris.'], ['Dans Dessin, quel est l’état de la scène ?', 'Le document a été modifié.'], ['Dans Dessin, le cube est exporté ?', 'C’est exporté.'], ['Dans Dessin, comment sont les objets ?', 'Je vois que les objets sont groupés et que la scène est sauvegardée.'],
    ['Dans Dessin, où est la sphère ?', 'Elle a été supprimée.'], ['Dans Dessin, où est la sphère ?', 'La sphère a disparu.'], 
  ])('à une question, ce qui a été lu reste : « %s » → « %s »', (demande, dit) => expect(dire(dit, demande)).toBe(`${dit} ${RIEN_CHANGE}`));

  it.each([['Dans Dessin, on a combien d’objets ?', 'On a trois objets.'], ['Qu’est-ce qu’il y a dans Dessin ?', 'Document sauvegardé.'], ['Dans Dessin, le cube est aligné avec quoi ?', 'Il est aligné et fusionné avec la lampe.'], ['Et le cube ?', 'J’ai quatre cubes dans la liste.']])('« %s » → « %s » : rien à ajouter', (demande, dit) => expect(dire(dit, demande)).toBe(dit));

  it.each([
    ['Il est supprimé ?', 'Oui, il est supprimé.'], ['Dans Dessin, le cube est bien supprimé ?', 'Oui, le cube est bien supprimé.'], ['Le cube est toujours là ?', 'Non, le cube n’est plus là.'], ['Le cube est bien rouge ?', 'Oui, il est bien rouge.'], ['C’est fait ?', 'Oui.'], ['C’est fait ?', 'Oui, c’est fait.'],
  ])('la lecture dit le contraire, ou rien n’a été fait : « %s » → « %s » ne sort pas', (demande, dit) => expect(dire(dit, demande)).toMatch(/^J'ai seulement regardé/u));

  it.each([
    ['C’est fait ?', 'Oui, elle est ajoutée.'], ['C’est fait ?', 'Oui, le cylindre est ajouté.'], ['C’est fait ?', 'Oui, j’ai ajouté le cylindre.'], ['C’est fait ?', 'Oui, c’est supprimé.'], ['T’es sûr ?', 'Oui, il n’est plus là.'], ['C’est fini ?', 'Oui, c’est terminé.'],
  ])('le geste vient de réussir : « %s » → « %s » reste', (demande, dit) => expect(dire(dit, demande, 'Lampe (light, blanc, 1 m)', true)).toBe(`${dit} Là, j'ai seulement regardé : je n'ai rien changé dans le logiciel.`));

  it.each([
    ['C’est fini ?', 'Oui, c’est terminé.'], ['C’est réglé ?', 'Oui, c’est réglé.'], ['T’as fini ?', 'Oui, j’ai fini.'], ['Tu l’as fait ?', 'Oui, je l’ai fait.'], ['Ça y est ?', 'Oui, ça y est.'], ['Ça a marché ?', 'Oui, ça a marché.'], ['C’est fait ?', 'Oui oui.'], ['C’est fait ?', 'Absolument.'], ['C’est fait ?', 'Oui, tout à fait.'], ['Il est bleu ?', 'Oui.'], ['Le cube est supprimé ?', 'Oui.'], ['C’est bien pris en compte ?', 'Oui, c’est pris en compte.'], ['Dans Dessin, le cube est bien bleu ?', 'Oui, tout à fait.'],
  ])('rien n’a été fait : « %s » → « %s » ne sort pas', (demande, dit) => expect(dire(dit, demande)).toMatch(/^J'ai seulement regardé/u));

  it.each([['Le cube est toujours là ?', 'Non, le cube n’est plus là.'], ['Le cube est supprimé ?', 'Oui.'], ['Il est supprimé ?', 'Oui, il est supprimé.'], ['Il est rouge ?', 'Non il est rouge.']])('un autre geste a réussi : « %s » → « %s » est démenti par la lecture', (demande, dit) => expect(dire(dit, demande, LU, 'fait')).toMatch(/^J'ai seulement regardé/u));

  it.each(['Non, aucun objet n’est rouge.', 'Non, il n’y a pas d’objet rouge.', 'Non, il est gris et non rouge.', 'Je ne vois rien de rouge, seulement un cube gris.', 'Il n’est plus rouge, il est gris.'])('une couleur niée n’est pas affirmée : « %s »', (dit) => expect(dire(dit, 'Dans Dessin, il y a un objet rouge ?')).toContain(dit));

  it.each([
    ['C’est bon, j’ai la liste : un cube gris.', 'J’ai la liste : un cube gris.'], ['Je vais te résumer ça : un cube gris de 2 mètres.', 'Un cube gris de 2 mètres.'], ['Je fais le point : un cube et une lampe.', 'Un cube et une lampe.'],
  ])('l’amorce part, la lecture reste : « %s »', (dit, reste) => expect(dire(dit, 'Qu’est-ce qu’il y a dans Dessin ?')).toBe(`${reste} ${RIEN_CHANGE}`));

  it.each(['J’ai pu voir un cube gris.', 'J’ai sous les yeux un cube gris.'])('« %s » reste', (dit) => expect(dire(dit, 'Qu’est-ce qu’il y a dans Dessin ?')).toBe(dit));
  it.each([['L’export est fini dans Dessin ?', 'Oui, c’est terminé.'], ['Dans Dessin, où est la sphère ?', 'La sphère a été supprimée, il ne reste que le cube.']])('« %s » → « %s » reste', (demande, dit) => expect(dire(dit, demande)).toBe(`${dit} ${RIEN_CHANGE}`));

  it('ce que la lecture dément est retiré, même après une question', () => {
    expect(dire('Le cube a été supprimé.', 'Dans Dessin, où est le cube ?')).not.toContain('supprimé');
    expect(dire('La sphère est ajoutée.', 'Qu’est-ce qu’il y a dans Dessin ?')).not.toContain('ajoutée');
    expect(dire('La facture a été supprimée.', 'Que dit la note ?', 'note: facture supprimée')).toContain('supprimée');
  });

  it('le texte d’un document n’est jamais amputé', () => {
    const note = '- Budget : 30\n- Courses : pain\n- Lettre (supprimé)\nJ’ai appelé le plombier.\nCher Paul, la porte est réparée. Marie';
    expect(dire(note, 'lis-moi la note', note)).toBe(note);
    expect(dire('Il a été modifié hier à 14 h 30.', 'quand est-ce que le document a été modifié ?', 'modified: 2026')).toContain('hier à 14 h 30');
    expect(dire('Le dossier a été créé par Paul.', 'qui a créé ce dossier ?', 'owner: Paul')).toContain('par Paul');
    expect(dire('| Cube | gris |\n| Lampe | blanche |', 'supprime la sphère')).toContain('|\n\nCe n\'est pas fait.');
  });

  it('un logiciel qui écrit en anglais : la couleur traduite est bien lue', () => expect(dire('Il est rouge.', 'de quelle couleur est le cube ?', 'color: red')).toBe('Il est rouge.'));
});

describe('une réponse coupée en route', () => {
  const lue = (): ClaimGuard => {
    const garde = new ClaimGuard({ request: 'qu’est-ce qu’il y a dans Dessin ?' });
    garde.startHop({ team: 'logiciels', canRetry: true });
    garde.push({ type: 'tool_result', outcome: { id: '1', name: 'logiciel_lire_dessin__list_objects', arguments: {}, status: 'ok', content: LU, decision: 'auto' } } as unknown as AgentEvent);
    return garde;
  };
  const texte = (events: readonly AgentEvent[]): string => events.map((event) => (event.type === 'assistant_delta' ? event.delta : '')).join('');

  it('le modèle tombe en panne, ou il est arrêté : ce qui était écrit sort, jugé pareil', () => {
    for (const [dit, attendu] of [['Il y a un cube gris.', 'Il y a un cube gris.'], ['J’ai supprimé le cube.', RIEN_CHANGE]] as const) {
      const panne = lue();
      expect(panne.push({ type: 'assistant_delta', delta: dit })).toEqual([]);
      expect(texte(panne.push({ type: 'error', message: 'panne' } as unknown as AgentEvent))).toContain(attendu);
      const arret = lue();
      arret.push({ type: 'assistant_delta', delta: dit });
      const sorti = texte(arret.endHop());
      expect(sorti).toContain(attendu);
      expect(sorti).not.toContain('supprimé');
      expect(texte(arret.endHop())).toBe('');
    }
  });
});
