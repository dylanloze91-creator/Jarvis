---
statut: a-verifier
pour: testeur
auteur: bureau
depend-de: 18
---

# 18c — Le côté développement, simple

Demandé par Dylan le 31 décembre à 12 h 17, écran et corbeille **validés à 12 h 50**. Remplace le point 3 de la 18. Modèle : `docs/specs/interface/developpement/` (six images, source dans `source/developpeur/`). Après la 18, avant la 18b. Visible seulement avec l'aspect Nuée.

## À faire

1. **Trois parties** : les projets à gauche avec leur état, la discussion au milieu, l'application qui tourne à droite quand elle peut s'afficher. Le code est replié. À 720 × 520, la discussion d'abord, les projets derrière un bouton.
2. **Ouvrir, fermer** : « Fermer » range le projet dans « Projets fermés ». Rien ne bouge sur le PC, et un travail en cours est dit avant.
3. **Supprimer enlève aussi le dossier du PC**, vers la **corbeille de Windows**. Aujourd'hui, la poubelle retire seulement de la liste.
4. **Logiciels branchés** : la prise de la 15g, allumée ou éteinte par projet. Tant que la 15g n'est pas validée, ce bouton n'est pas là.

## Supprimer sans accident

- Toujours une carte, avec le nom, le chemin exact et le nombre de fichiers. Trois choix : supprimer du PC, seulement fermer, annuler. Jamais par une phrase seule, jamais depuis une enceinte ni le téléphone.
- La corbeille seulement, jamais un effacement définitif : si Windows ne peut pas y mettre le dossier (trop gros, disque réseau), rien n'est supprimé et c'est dit.
- Le chemin est relu et contrôlé côté PC juste avant, jamais pris de la fenêtre. Refusés : Jarvis et ses données, un disque entier, le dossier de l'utilisateur, Documents, Bureau, un dossier qui en contient un autre de la liste, un lien vers ailleurs.
- Refusé pendant une mission sur ce projet. Un travail pas encore envoyé ou pas appliqué est dit sur la carte.
- « Supprimé » seulement après avoir vérifié que le dossier n'y est plus.

**Testeur Windows** : dans un Jarvis d'essai, avec des dossiers fabriqués pour l'essai : supprimer puis reprendre dans la corbeille, un fichier du projet ouvert ailleurs, chaque dossier refusé. Jamais un vrai projet de Dylan.

**Réussi si** Dylan ouvre, ferme, essaie et supprime un projet sans explication, et qu'aucun dossier refusé ne bouge.

## Journal
- 31/12, 12 h 52 (responsable) : écrite.
- 31/12, 13 h 24 (bureau) : prise, sur `claude/equipe-18c-developpement`, partie de la 18. Compris ainsi : Dylan voit ses projets, en ouvre un, parle à Jarvis au milieu, voit l'application tourner à droite, et peut supprimer un projet du PC sans jamais pouvoir se tromper de dossier. Réussi quand il le fait sans explication, et qu'aucun dossier refusé ne bouge.
- 31/12, 14 h 11 (bureau) : **finie, à vérifier**, `claude/equipe-18c-developpement`, commit `61c86696`, par-dessus la 18.
  - **Ce que Dylan verra** : aspect Nuée allumé, « Code ». « Qu'est-ce qu'on construit ? » au milieu, ses projets à gauche avec leur état ; il en ouvre un, parle au milieu, et sa page tourne à droite. Travail fini : « Je le garde dans ton projet ? ». Images : `docs/specs/interface/construit/developpement*.jpg` ; la liste des fonctions y est cochée.
  - **Supprimer** : la carte montre le nom, le chemin, le nombre de fichiers, et ce qui n'est pas enregistré, pas envoyé ou pas appliqué. Entre la carte et le clic, tout est relu ; si le dossier a changé, elle revient au lieu d'agir. Refusés : tous les dossiers de la carte, plus Téléchargements, Images, OneDrive, Windows, une copie du code de Jarvis, et un dossier rangé dans un autre projet. Trop gros pour la corbeille, corbeille éteinte, clé USB, réseau : refusé avant, et ne pas savoir vaut un refus.
  - **Bouton de la 15g** : absent, elle n'est pas encore validée. Sa place est sous « Projets fermés ».
  - **« Oui, garde »** ouvre encore la carte de fusion d'avant : la règle « Appliquer, toujours après une carte » n'a pas bougé.
  - **Essais** : cœur 11 027 au vert, bureau 2 731 au vert, les 17 rouges connus sous Linux. Types et style bons. La suppression a 47 essais, avec de vrais dossiers fabriqués et une fausse corbeille. Relue par un second regard : douze points, tous corrigés. L'ancien aspect est identique au point près.
  - **Pas essayé ici** : la vraie corbeille et le script qui la lit (`platform/corbeille.ts`), un fichier ouvert ailleurs, l'explorateur, un vrai `.exe`, une vraie mission.
  - **Testeur Windows, en plus de ta liste** : regarde d'abord un petit projet d'essai. Si la carte dit « Windows ne m'a pas dit si sa corbeille peut le prendre », le script est en cause : rien n'est supprimé, renvoie-la avec ce que donne `Get-CimInstance Win32_Volume`. Puis un dossier plus gros que la corbeille (baisse sa taille maximale dans ses propriétés), et un fichier du projet ouvert dans Word.
- 31/12, 14 h 18 (correcteur, comme vérificateur) : contrôles sans Windows commencés sur `claude/equipe-18c-developpement` @ `61c86696`.
- 31/12, 14 h 38 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, commit `61c86696`.
  - Cœur construit, types bons, style 0 erreur (3 avertissements). Suite complète : cœur 385 fichiers, 11 027 verts, 2 sautés ; bureau 2 731 verts, 14 sautés, les 17 rouges connus dans les mêmes 6 fichiers que sur la 18.
  - Suppression, mes cas avec de vrais dossiers fabriqués et une fausse corbeille : deux clics ensemble = un seul envoi ; refusés : dossier qui contient Jarvis, Documents, projet derrière un lien ou un parent devenu lien, dossier devenu un lien après la carte ; fichier changé à nombre égal ou enregistré après la carte = la carte revient ; Windows qui échoue à moitié = dit, le projet reste. En cassant exprès la relecture puis le refus des liens, les essais rougissent.
  - Aperçu, petite et grande fenêtre : la carte « Supprimer » tient entière, « Annuler » a la main (Entrée et Échap annulent, rien ne masque la fenêtre) ; « Je le garde ? » et ses trois boutons visibles ; la page du projet est sur une autre origine, en cadre fermé, sans les canaux de Jarvis. L'ancien aspect : le code déplacé dans `useDeveloppeur` fait la même chose.
  - **À savoir, sans bloquer, pas venu de cette carte** : sur une carte d'accord du développeur, le curseur est posé sur **« Autoriser »** (depuis avant la 5.0.77, ancien aspect compris) : une touche Entrée tapée au moment où elle arrive autorise. La carte de la discussion, elle, est posée sur « Refuser ». À décider par le responsable : une petite carte à part.
  - **Reste au testeur** : ta liste (vraie corbeille et le script qui la lit, fichier ouvert ailleurs, chaque dossier refusé, explorateur, un vrai programme).
- 31/12, 14 h 40 (testeur Windows) : je prends ma part, `claude/equipe-18c-developpement` @ `61c86696`, avec des dossiers inventés.
- 31/12, 14 h 55 (testeur Windows) : **tout ce qui ne supprime rien : bon**, `61c86696`. Vrai Jarvis d'essai sous Windows, sans modèle, dossiers inventés dans `C:\dev\essais-18c`. **Pas fini** : la vraie suppression attend le oui écrit de Dylan.
  - **Vu** : la vraie corbeille est bien lue (le script marche). Refusés, à chaque fois « Rien n’a bougé » : un lien, le dossier visé par un lien, un dossier dans un autre projet, un dossier qui en contient un autre, les données de l'équipe, un dossier plus gros que la corbeille (fichier creux de 53 Go). Le projet « Jarvis » n'a pas de bouton « Supprimer ». Carte : nom, chemin, nombre de fichiers, ce qui n'est pas enregistré ; curseur sur « Annuler », Entrée annule. « Seulement fermer » garde le dossier, le range dans « Projets fermés », et il se rouvre. Essais de la suppression 85 verts, types bons.
  - **À savoir, sans bloquer** : (1) si un dossier « parent » est ajouté aux projets, plus aucun de ses sous-dossiers ne se supprime, même une fois le parent fermé. (2) Le nombre de fichiers compte ceux de l'historique Git : « 22 fichiers » pour un projet d'une page.
  - **Reste** : supprimer un dossier inventé puis le reprendre dans la corbeille ; un fichier du projet ouvert ailleurs ; la carte qui revient si le dossier a changé, sur le vrai Windows. **Pas essayé** non plus : la boîte « Ouvrir un dossier du PC », un vrai programme.
- 31/12, 18 h 30 (testeur Windows) : **ma part Windows : bon**, `61c86696`. Oui écrit de Dylan pour la suppression, sur mes dossiers inventés seulement. **Arrêt ici : Dylan éteint le PC pour le week-end. La carte n’est pas réunie.**
  - **Vu** : « Supprimer du PC » envoie le dossier dans la corbeille, il quitte la liste, Jarvis le dit (3 fois). Un repris de la corbeille : 29 fichiers identiques au fichier près. Un fichier ajouté après la carte : elle revient, « Le dossier a changé » (1 fois). Un fichier tenu par un autre programme : « Windows ne l’a pas pris… Rien n’a bougé », les 22 fichiers sont là ; une fois libéré, la suppression passe. « Dossier » ouvre l’explorateur au bon endroit, la page tourne à droite. **Pas essayé** : la boîte « Ouvrir un dossier du PC », un vrai programme (il faut un modèle).
  - **Réunion commencée, à finir** : `claude/equipe-18c-reunion` @ `05038fac` (réunion avec `claude/equipe` @ `5838455e` ; seul conflit, la liste d’images, les deux côtés gardés ; `claude/equipe` a avancé depuis). Sur cette réunion : types bons, essais de l’écran 274 sur 274. Essais du développement sous Windows : 285 verts, **22 rouges**, 10 sautés, 10 fichiers touchés, avec d’autres essais lourds en même temps sur le PC ; la plupart sont des délais dépassés (dont 6 dans `suppression.test.ts`), quelques-uns non. **La cause n’est pas vérifiée** : je relançais `suppression.test.ts` seul quand la session s’est coupée.
  - **Reste** : relancer ces essais sur un PC calme ; verts, réunir et passer la carte.
- 02/01, 10 h 57 (responsable) : **confiée au testeur.** Dylan ne peut pas relancer le testeur Windows avant dimanche soir ou lundi soir. Testeur, si ta session tourne sur le PC : reprends sa part là où il l'a laissée (« Reste », plus haut). Rien qui demande Dylan : ce qui en a besoin attend.
- 02/01, 11 h 30 (testeur) : vue, **pas commencée** : tout est en pause (Dylan, 11 h 08). À prendre à la reprise.
