/**
 * Les outils réservés aux équipes (« outils manquants », lot 3a, 24 décembre 2026), simulés : la
 * phrase de chacun est celle du vrai outil (`apps/desktop/src/main/tools/equipes/`), rien n'est fait
 * sur le PC. `null` : pas un de ces outils.
 */
const nomDe = (chemin) => String(chemin ?? 'fichier').split(/[\\/]/).at(-1);

export function resultatEquipe(name, args = {}) {
  switch (name) {
    case 'fichier_ecrire':
      return `Écrit et relu : « ${nomDe(args.nom)} » dans ${args.dossier || 'Documents'} (1 Ko).`;
    case 'fichier_renommer':
      return `Renommé : « ${nomDe(args.chemin)} » s’appelle maintenant « ${args.nouveau_nom} » (Documents).`;
    case 'zip_creer':
      return `Compressé et relu : « ${(args.nom || nomDe(args.chemin)).replace(/\.zip$/i, '')}.zip » dans Documents (12 fichiers, 3 Mo au lieu de 8 Mo).`;
    case 'fichier_ouvrir':
      return `Ouvert : « ${nomDe(args.chemin)} » (Documents). Vérifié : sa fenêtre est à l’écran.`;
    case 'telephone_envoyer':
      return `Envoyé : « ${nomDe(args.chemin)} » (240 Ko) attend sur « iPhone », pendant 24 heures et tant que Jarvis tourne. Une notification est partie : touche-la, ou ouvre Jarvis sur le téléphone.`;
    default:
      return null;
  }
}
