/**
 * Carte 18b : pendant un appel, ce que Jarvis dit à voix haute quand une carte attend l'accord de l'utilisateur.
 * Écrit ici, jamais par un modèle, et tiré du seul nom de l'outil : ni commande, ni chemin, ni contenu ne sont lus.
 * Un outil absent de la liste donne la phrase sans « pour… », jamais une action devinée.
 */
export const ACCORDS: Readonly<Record<string, string>> = {
  run_command: 'lancer une commande sur le PC',
  create_folder: 'créer un dossier',
  move_file: 'déplacer un fichier',
  copy_file: 'copier un fichier',
  delete_file: 'supprimer un fichier',
  fichier_ecrire: 'écrire un fichier',
  fichier_renommer: 'renommer un fichier',
  fichier_ouvrir: 'ouvrir un fichier',
  zip_creer: 'créer une archive zip',
  telephone_envoyer: 'envoyer un fichier sur ton téléphone',
  page_ouvrir: 'ouvrir une page web',
  pc_alimentation: 'arrêter, redémarrer ou mettre en veille le PC',
  open_application: 'ouvrir une application',
  close_application: 'fermer une application',
  take_screenshot: 'faire une capture d’écran',
  set_jarvis_personalization: 'changer tes préférences',
  add_jarvis_personalization_rule: 'ajouter une règle à tes préférences',
  forget_jarvis_personalization: 'oublier une de tes préférences',
  reset_jarvis_personalization: 'remettre tes préférences à zéro',
  remember_jarvis: 'retenir quelque chose',
  remember_video: 'retenir une vidéo',
  index_jarvis_folder: 'lire un dossier et le garder en mémoire',
  index_folder: 'lire un dossier et le garder en mémoire',
  clear_jarvis_memory: 'effacer ma mémoire',
  siteblock_set_blocking: 'changer le blocage des sites',
  siteblock_add_domain: 'bloquer un site',
  siteblock_remove_domain: 'débloquer un site',
  siteblock_add_period: 'ajouter un créneau de blocage',
  siteblock_remove_period: 'retirer un créneau de blocage',
  siteblock_start_focus: 'lancer le mode concentration',
  siteblock_stop_focus: 'arrêter le mode concentration',
  google_gmail_draft: 'préparer un brouillon de mail',
  google_gmail_send: 'envoyer un mail',
  google_calendar_create: 'ajouter un rendez-vous',
  google_calendar_update: 'changer un rendez-vous',
  google_calendar_delete: 'supprimer un rendez-vous',
  google_docs_create: 'créer un document',
  google_docs_append: 'ajouter du texte à un document',
  google_sheets_append: 'ajouter des lignes à un tableau',
  google_sheets_write: 'écrire dans un tableau',
  piece_jointe_enregistrer: 'enregistrer une pièce jointe',
  atelier: 'lancer une impression 3D',
  imprimante_lancer: 'lancer une impression 3D',
  imprimante_reprendre: 'reprendre l’impression 3D',
  imprimante_annuler: 'annuler l’impression 3D',
  rover_move: 'faire avancer le robot',
  rover_turn: 'faire tourner le robot',
  rover_release_emergency: 'lever l’arrêt d’urgence du robot',
};

export function phraseAccord(outil: string): string {
  // Le côté développement a ses propres cartes : leur détail se lit, il ne se dit pas.
  const quoi = Object.hasOwn(ACCORDS, outil) ? ACCORDS[outil] : /^(?:dev|git)_/u.test(outil) ? 'continuer le travail sur le code' : null;
  return `J’ai besoin de ton accord${quoi ? ` pour ${quoi}` : ''}, regarde l’écran.`;
}
