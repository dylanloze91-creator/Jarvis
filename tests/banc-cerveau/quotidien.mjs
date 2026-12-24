/**
 * Bases du quotidien dans le banc (listes de choses à faire, rappels, minuteurs, réveils, carnet de
 * notes) : la même étape « règles avant tout modèle » que la session (`ChatSession.pensebeteRequest`),
 * sur un état inventé. Rien n'est écrit sur le PC, aucun modèle n'est appelé.
 *
 * Pur : testé par `quotidien.test.mjs` (sans Ollama).
 */

/** Listes et notes inventées, connues de Jarvis pendant le banc. */
export const QUOTIDIEN_LISTES = ['Perso', 'Courses', 'Rover'];
export const QUOTIDIEN_NOTES = ['Notes rapides', 'Rover'];

/** Trois listes inventées, avec quelques tâches. */
export function etatQuotidien(core, now) {
  let numero = 0;
  const id = () => `t${(numero += 1)}`;
  let book = core.emptyTaskBook(now);
  book = core.addTasks(book, { texts: ['racheter du filament', "nettoyer le plateau de l'imprimante"] }, now, id).book;
  book = core.addTasks(book, { texts: ['lait', 'œufs'], list: 'Courses' }, now, id).book;
  book = core.addTasks(book, { texts: ['commander des roulements'], list: 'Rover' }, now, id).book;
  return book;
}

/**
 * Une action décidée par les règles, jouée sur l'état inventé.
 * `rien` : elle n'a rien trouvé (une action « douce » laisse alors la phrase au modèle, comme la session).
 * `question` : Jarvis demande avant d'agir (supprimer une liste entière).
 */
export function simulerAction(core, action, now) {
  const book = etatQuotidien(core, now);
  let numero = 100;
  const id = () => `t${(numero += 1)}`;
  switch (action.type) {
    case 'task-add':
      return { text: core.addTasks(book, { texts: action.texts, list: action.list }, now, id).reply.text };
    case 'task-check':
    case 'task-uncheck':
    case 'task-delete': {
      const change = action.type === 'task-check' ? 'check' : action.type === 'task-uncheck' ? 'uncheck' : 'delete';
      const reply = core.changeTask(book, { change, query: action.query, list: action.list }, now).reply;
      return { text: reply.text, rien: !reply.ok };
    }
    case 'tasks-read':
      return { text: core.readTasks(book, action.list).text };
    case 'lists-read':
      return { text: core.readLists(book).text };
    case 'list-create':
      return { text: core.createList(book, action.name, now, id).reply.text };
    case 'list-delete': {
      const asked = core.listRemovalQuestion(book, action.name, action.clear === true);
      return 'error' in asked ? { text: asked.error } : { text: asked.question, question: true };
    }
    case 'list-restore':
      return { text: core.restoreList(book, action.name).reply.text };
    case 'reminder-create':
      return { text: action.text ? `D'accord, je te le rappelle : ${action.text}.` : "D'accord, c'est parti." };
    case 'reminders-read':
      return { text: 'Tu as un minuteur : encore 4 minutes.' };
    case 'reminder-cancel':
      return { text: "C'est annulé." };
    case 'reminder-postpone':
      // Rien ne sonne pendant le banc : « encore cinq minutes » (action douce) reste au modèle.
      return { text: "C'est décalé.", rien: true };
    case 'reminder-ack':
      return { text: "D'accord." };
    case 'note-write':
      return { text: `C'est noté dans « ${action.note ?? 'Notes rapides'} ».` };
    case 'note-read':
      return { text: `Note « ${action.note ?? 'Notes rapides'} » : les roues avant frottent, changer les roulements.` };
    case 'notes-list':
      return { text: 'Tu as 2 notes : Notes rapides et Rover.' };
    case 'notes-search':
      return { text: `Dans « Rover » : les roues avant frottent, changer les roulements.` };
    case 'note-delete':
      return { text: `La note « ${action.note} » est à la corbeille des notes.` };
    case 'note-restore':
      return { text: `La note « ${action.note} » est revenue.` };
    default:
      return { text: "D'accord." };
  }
}

/**
 * L'étape des règles pour une phrase. `null` : les règles ne la prennent pas (elle suit le chemin
 * habituel du banc). `call: null` : Jarvis pose une question ou répond d'une phrase, sans outil.
 */
export function etapeQuotidien(core, texte, maintenant = new Date()) {
  const decision = core.readPenseBete(texte, { now: maintenant, lists: QUOTIDIEN_LISTES, notes: QUOTIDIEN_NOTES });
  if (decision.kind === 'none') return null;
  if (decision.kind === 'say') return { reply: decision.text, call: null };
  if (decision.kind === 'ask') return { reply: decision.question, call: null };
  const resultat = simulerAction(core, decision.action, maintenant.getTime());
  if (decision.soft && resultat.rien) return null;
  if (resultat.question) return { reply: resultat.text, call: null };
  return { reply: resultat.text, call: core.toolCallForAction(decision.action) };
}

/** Réponse fixe d'un outil du quotidien appelé par un modèle pendant le banc. */
export function resultatQuotidien(name, args = {}) {
  switch (name) {
    case 'taches_ajouter':
      return `Ajouté à la liste « ${args.liste ?? 'Perso'} » : ${(args.taches ?? []).join(', ')}.`;
    case 'taches_lire':
      return 'Liste « Perso », 2 choses à faire : racheter du filament ; nettoyer le plateau de l’imprimante.';
    case 'taches_cocher':
      return `C'est coché : ${args.tache ?? ''}.`;
    case 'taches_supprimer':
      return `Retiré de la liste : ${args.tache ?? ''}. Tu peux me demander de le remettre.`;
    case 'taches_reprendre':
      return `Remis dans la liste : ${args.tache ?? ''}.`;
    case 'rappels_creer':
      return `D'accord, je te préviens (${args.type ?? 'rappel'}, ${args.quand ?? ''})${args.texte ? ` : ${args.texte}` : ''}.`;
    case 'rappels_lire':
      return 'Tu as un minuteur : encore 4 minutes.';
    case 'rappels_annuler':
      return "C'est annulé.";
    case 'rappels_decaler':
      return "C'est décalé.";
    case 'carnet_ecrire':
      return `C'est noté dans « ${args.note ?? 'Notes rapides'} ».`;
    case 'carnet_lire':
      return 'Note « Rover » : les roues avant frottent, changer les roulements.';
    case 'carnet_chercher':
      return 'Dans « Rover » : les roues avant frottent, changer les roulements.';
    default:
      return null;
  }
}
