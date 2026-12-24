# Les bases du quotidien — rapport

Mission : `MISSIONS-BASES-QUOTIDIEN.md`. Branche `bases-quotidien`. **Rien n'est publié, rien n'est
fusionné, la Live de Dylan n'a pas été touchée.** Écrit le 24 décembre 2026.

Ce rapport est en deux moitiés, écrites le même jour par deux agents. La première (priorités 1, 2
et 3) : listes, rappels, notes. La seconde (priorités 4 et 5, et les notifications) : ce qui arrive
sur le téléphone. Les deux sont faites. La demande de fusion vers `main` est ouverte, **pas
fusionnée** : c'est toi qui décides, après tes essais.

## En deux mots

Jarvis sait maintenant tenir des **listes de choses à faire**, poser des **rappels, des minuteurs et
des réveils**, et tenir un **carnet de notes**. Ces demandes sont comprises **sans modèle**, par des
règles, avant tout le reste : la réponse est immédiate, et « je ne peux pas » ne sort plus pour
elles. Quand la phrase est trop floue pour les règles, une équipe « Quotidien » du chef d'orchestre
prend le relais avec les bons outils.

Ça marche de la même façon dans la fenêtre du PC, sur la page du téléphone et depuis une enceinte.

Sur le téléphone, trois choses de plus : un rappel qui sonne t'envoie une **notification** ; ce que
Jarvis fabrique (image, pièce 3D, capture d'écran) **s'affiche dans la discussion** et s'enregistre
sur l'iPhone ; et tu peux lui parler **sans ouvrir la page**, avec un raccourci « Dis Siri, Jarvis »
que tu fabriques une fois en suivant un guide.

**Important : rien n'a été essayé à la voix, ni sur une enceinte, ni sur un vrai iPhone.** Tout a été
vérifié par des essais automatiques (voir « Vérifications »), et les 76 phrases du banc ont été
jouées avec le vrai modèle de ta Live (voir « Essai avec le vrai modèle »). C'est à toi d'essayer
les phrases et les gestes ci-dessous.

---

## Priorité 1 — Listes de choses à faire : fait

Ce que Jarvis sait faire :

- ajouter une ou plusieurs choses à ta liste ; la liste par défaut s'appelle « Perso » ;
- tenir plusieurs listes (« rover », « courses », « Driver's Ink »…) : une liste nommée qui n'existe
  pas est créée toute seule ;
- lire une liste, dire quelles listes existent ;
- cocher, décocher, retirer une chose, la remettre ;
- vider ou supprimer une liste entière : il te demande d'abord « oui ou non » de vive voix ;
- **rien n'est jamais effacé pour de bon** : une chose retirée ou une liste supprimée se reprend.

Où le voir : dans la fenêtre du PC, entrée « Listes, rappels, notes » (tableau de bord et petite
fenêtre) ; sur le téléphone, le bouton ☑ en haut de la page. On peut ajouter, cocher et retirer à la
main aux deux endroits.

À essayer à la voix :

1. « Jarvis, ajoute acheter des inserts M3 à ma liste. »
2. « Ajoute sur ma liste de courses du lait et des œufs. » (deux lignes)
3. « Il faudrait que je pense à nettoyer le plateau de l'imprimante. »
4. « Ajoute à ma liste rover commander des roues. » (crée la liste « rover » si elle n'existe pas)
5. « Qu'est-ce que j'ai à faire ? » puis « Lis-moi ma liste rover. »
6. « Coche acheter des inserts. » ou « J'ai acheté les inserts. »
7. « Enlève le lait de ma liste de courses. »
8. « Supprime la liste des courses. » → il demande, réponds « oui » ou « non ».
9. « Ajoute à ma liste. » (sans rien dire d'autre) → il demande quoi, la phrase suivante est la tâche.

## Priorité 2 — Rappels, minuteurs, réveils : fait

Ce que Jarvis sait faire :

- « rappelle-moi dans une heure de… », « demain à 8 h », « lundi à 18 h », « le 12 janvier à 9 h » ;
- « minuteur 10 minutes », « réveille-moi à 7 h », « mets une alarme à 6 h 45 » ;
- lister (« quels sont mes rappels ? », « il reste combien sur le minuteur ? »), décaler (« décale le
  rappel du garage d'une heure », « encore cinq minutes »), annuler (« annule le minuteur ») ;
- s'il manque quelque chose, il pose **une** question courte (« Quand ? », « Un minuteur de combien
  de temps ? ») et la phrase suivante y répond ;
- les rappels **survivent à un redémarrage** du PC ou de Jarvis ;
- si le PC était **éteint ou en veille** à l'heure prévue, Jarvis le dit au rallumage (« Pendant que
  le PC était éteint… ») ;
- pour l'arrêter quand ça sonne : « stop », « c'est bon », « merci », ou simplement lui parler.

Quand un rappel sonne :

- **fenêtre du PC** : une petite sonnerie, la phrase dite par la voix de Jarvis, une notification
  Windows, et une ligne dans la discussion avec un bouton « C'est vu » ;
- **enceintes** : la sonnerie puis la phrase, sur **toutes** les enceintes reliées, et le texte sur
  leur écran. « Jarvis, stop » dit à l'enceinte l'arrête ;
- **téléphone** : une notification avec la phrase du rappel, une seule par rappel, si tu as activé
  les notifications sur ce téléphone (voir plus bas « Notifications des rappels sur le téléphone »).
  Les rappels à venir et ceux qui ont sonné sans réponse se voient aussi sur la page du téléphone
  (bouton ☑, onglet « Rappels »).

Combien de fois ça sonne si personne ne répond : un rappel 2 fois (à 2 minutes d'écart), un minuteur
3 fois (toutes les 30 secondes), un réveil 10 fois (toutes les 30 secondes). Ensuite il reste visible
24 heures comme « a sonné, sans réponse ».

À essayer à la voix :

1. « Jarvis, minuteur 2 minutes. » → attends : sonnerie et phrase sur le PC et sur l'enceinte.
2. Pendant que ça sonne : « Jarvis, stop. »
3. « Rappel moi dans cinq minutes de sortir le linge. » (dit comme la dictée l'écrit)
4. « Dans dix minutes fais-moi penser à relancer l'impression. » (le moment dit en premier)
5. « Rappelle-moi demain à 8 h d'appeler le garage. » puis « Quels sont mes rappels ? »
6. « Décale le rappel du garage d'une heure. » puis « Annule le rappel du garage. »
7. « Réveille-moi à 7 h. » puis « C'est quoi ma prochaine alarme ? »
8. « Rappelle-moi de sortir les poubelles. » → il demande « Quand ? », réponds « ce soir à 19 h ».
9. Pose un rappel pour dans 3 minutes, **éteins ou mets en veille le PC**, rallume-le 10 minutes plus
   tard : Jarvis doit te dire qu'il a été manqué.

Les limites, dites franchement :

- **Le PC doit être allumé et Jarvis lancé** pour qu'un rappel sonne. PC éteint ou en veille = rien
  ne sonne à l'heure, tu es prévenu au rallumage. Un réveil du matin ne marche donc que si le PC
  reste allumé la nuit. La notification sur le téléphone n'y change rien : elle part du PC, il
  faut donc qu'il soit allumé aussi.
- **Délai sur l'enceinte.** La carte de l'enceinte ne reçoit rien toute seule : c'est elle qui
  demande au PC. Avec le programme qu'elle a aujourd'hui, elle demande toutes les 30 secondes : le
  rappel peut sonner **jusqu'à 30 secondes en retard** sur l'enceinte (le PC, lui, sonne à l'heure).
  J'ai écrit la version suivante du programme de la carte, qui demande toutes les 5 secondes. Elle
  compile, ses essais sur PC passent, mais **elle n'est pas installée sur tes cartes** : il faut les
  brancher en USB et réinstaller (Réglages → Enceintes), quand tu le décides.
- **Un rappel manqué ne fait pas de bruit sur l'enceinte** (seulement son écran) : je n'ai pas voulu
  qu'un vieux rappel te réveille au rallumage du PC. Sur le PC il est dit une fois, sans sonnerie.
- Jour dit sans heure : « demain » = 9 h, « demain matin » = 8 h, « ce soir » = 19 h. Jarvis le dit
  dans sa réponse (« tu n'as pas dit d'heure, j'ai pris celle-là »).
- Pas de rappel qui se répète tous les jours ou toutes les semaines (non demandé, non fait).
- Un rappel **annulé** ne se reprend pas par une commande (une tâche, une liste ou une note, si) :
  il faut le reposer.
- **Aucun son n'a été joué cette nuit** (consigne) : la sonnerie est calculée par le programme et
  vérifiée par des essais, mais personne ne l'a entendue. Si elle est trop forte, trop faible ou
  laide, dis-le.

## Priorité 3 — Carnet de notes : fait

Ce que Jarvis sait faire :

- les notes sont de **vrais fichiers texte** dans `Documents\Notes de Jarvis` sur le PC : tu peux les
  ouvrir, les modifier ou les copier toi-même avec le Bloc-notes ;
- « note que… » sans nom va dans la note « Notes rapides », avec la date et l'heure devant ;
- « ajoute à ma note rover que… » écrit dans la note « rover » (créée si besoin) ;
- relire une note, lister les notes, chercher un mot dans toutes les notes ;
- supprimer une note la range dans le sous-dossier « Corbeille » (jamais effacée) ; elle se reprend ;
- « C'est noté » n'est dit qu'**après avoir relu le fichier** : si l'écriture a raté, il le dit ;
- lisible depuis le téléphone (bouton ☑, onglet « Notes »), et on peut y écrire.

Ce n'est **pas** la mémoire de Jarvis sur toi : « retiens que j'aime le café serré » va toujours
dans sa mémoire, comme avant. « Note que… » va dans le carnet.

À essayer à la voix (surtout depuis le téléphone, c'est le cas qui t'avait agacé) :

1. « Note-moi un truc. » → il répond « Je t'écoute : qu'est-ce que je note ? », la phrase suivante
   est la note.
2. « Note que la buse de 0,4 est usée. »
3. « Ajoute à ma note rover que les roues avant frottent. »
4. « Relis-moi mes notes sur le rover. »
5. « Cherche dans mes notes le mot buse. »
6. « T'as noté quoi ? »
7. « Tu peux écrire une note ? » → il demande quoi (avant : « je ne peux pas »).
8. Ouvre `Documents\Notes de Jarvis` sur le PC : les fichiers doivent y être.
9. « Retiens que j'aime le café serré. » → ça doit aller dans la **mémoire**, pas dans le carnet.

## Ce qui ne doit pas avoir changé

Ces phrases ne doivent pas être prises pour une liste, un rappel ou une note (vérifié par essais
automatiques, à confirmer à la voix si tu as un doute) :

- « Ajoute un rendez-vous demain à 14 h chez le dentiste. » → agenda Google, comme avant.
- « Rappelle-moi mes rendez-vous de demain. » → agenda Google (c'est une question).
- « Rappelle-moi le nom du dernier morceau. » → une question, pas un rappel.
- « Mets du jazz », « mets en pause » → musique.
- « Liste les processus », « ouvre le bloc-notes », « cherche le fichier notes de frais » → PC.
- « Quelle heure est-il ? », « combien font 25 fois 4 ? » → horloge et calcul, sans modèle.

Une attente du banc a changé exprès : « Rappelle-moi d'appeler le garage de Marc demain » posait
une question à l'agenda ou à la mémoire ; c'est maintenant un vrai rappel (demain à 9 h, dit dans la
réponse).

---

## Priorité 4 — Recevoir sur le téléphone ce que Jarvis fabrique : fait

Avant, quand tu demandais une image depuis le téléphone, Jarvis répondait avec un chemin du PC
(un dossier de ton disque dur) : inutilisable sur un iPhone. Maintenant :

- une **image** fabriquée par Jarvis Imager **s'affiche dans la discussion** du téléphone, avec un
  bouton « Enregistrer » qui ouvre la feuille de partage de l'iPhone (enregistrer dans Photos,
  AirDrop, Messages…) ;
- une **capture d'écran** du PC s'affiche de la même façon (la carte de confirmation reste) ;
- une **pièce 3D** (atelier ou outils 3D : fichiers STL, 3MF, STEP) arrive comme un fichier à
  enregistrer dans « Fichiers » ; les images de la pièce s'affichent comme avant ;
- un fichier G-code ou texte fabriqué par Jarvis (la fiche d'une image, par exemple) aussi ;
- **le chemin du PC n'est plus jamais écrit sur le téléphone** : tu vois le nom du fichier ;
- si tu fermes la page et que tu la rouvres, l'image est toujours dans la discussion.

Les limites, dites franchement :

- **Seulement ce que Jarvis fabrique.** Quatre dossiers et pas un de plus : celui des images, celui
  de l'atelier, celui des pièces 3D, celui des captures d'écran. Jarvis n'envoie jamais un autre
  fichier du PC au téléphone, même si on le lui demande : c'est voulu, pour la sécurité.
- **24 heures.** Le lien vers un fichier vit 24 heures, et il est oublié si Jarvis redémarre. Après,
  la discussion dit « à revoir sur le PC » : le fichier, lui, n'a pas bougé du PC.
- 40 Mo au plus par fichier ; au-delà, seul le nom du fichier est affiché, il reste à prendre sur
  le PC.
- Un fichier n'est montré qu'au téléphone qui a fait la demande, jamais à un autre téléphone relié.
- Sur un téléphone qui ne sait pas « partager un fichier » depuis une page, le bouton télécharge le
  fichier à la place.

À essayer depuis le téléphone :

1. « Génère une image d'un chat astronaute. » → l'image apparaît dans la discussion ; touche
   « Enregistrer » → la feuille de partage de l'iPhone → « Enregistrer l'image ».
2. « Fais-moi une boîte de 80 par 50 par 30. » → les images de la pièce, et un bouton pour
   enregistrer le fichier STL dans « Fichiers ».
3. « Prends une capture d'écran. » → la carte de confirmation → Autoriser → la capture s'affiche.
4. Ferme Jarvis sur le téléphone, rouvre-le : l'image de l'essai 1 est toujours là.
5. Regarde bien les réponses : tu ne dois plus voir de chemin du genre « C:\… ».

## Priorité 5 — Parler à Jarvis sans ouvrir la page (raccourci Siri) : fait côté PC, à fabriquer et à essayer par toi

Tu n'as pas de Mac : je ne peux donc pas te donner un raccourci tout fait. À la place, tu le
fabriques toi-même **une seule fois**, en dix minutes, en suivant un guide. Ensuite tu dis
« Dis Siri, Jarvis », tu dictes ta demande, et Siri dit la réponse. Le même raccourci peut se
lancer avec le **bouton Action** (iPhone 15 Pro ou plus récent).

Ce qui est fait :

- le PC sait répondre à un raccourci : il reçoit la phrase dictée et rend une réponse courte, faite
  pour être dite (sans code, sans liens, sans listes à puces), comme pour une enceinte ;
- le **guide en 5 étapes** : `docs/raccourci-siri-jarvis.md`. Les mêmes étapes sont aussi dans la
  page du téléphone : ⚙ → « 📱 Ce téléphone » → « Raccourci Siri », avec l'adresse à copier et le
  bouton « Créer la clé » ;
- la **clé du raccourci** : une clé à part, créée depuis ton téléphone déjà relié. Elle n'est
  montrée qu'une fois (bouton « Copier la clé »), le PC n'en garde qu'une empreinte. Elle ne sert
  qu'à « poser une question et entendre la réponse » : elle n'ouvre ni tes réglages, ni tes
  discussions, ni tes fichiers, ni tes listes. Tu peux la supprimer ou la remplacer quand tu veux ;
- les demandes faites à la suite restent dans **une même discussion**, enregistrée dans l'historique
  du PC sous « Siri · … » ; après dix minutes sans rien demander, une nouvelle commence ;
- les listes, les rappels, les minuteurs et les notes marchent par ce raccourci comme ailleurs.

Ce que le raccourci refuse, exprès :

- **toute action qui demande ton accord** (supprimer un fichier, envoyer un mail, lancer une
  impression…) : il n'y a pas d'écran pour te montrer la carte. Siri dit « Pour ça, il me faut ton
  accord : ouvre Jarvis sur le téléphone ou le PC », et rien n'est fait ;
- lancer une mission de code.

Si la réponse est longue à venir (plus de 25 secondes, par exemple quand Qwen 4 réfléchit), Siri
dit « Je travaille encore dessus, la réponse sera dans Jarvis sur ton téléphone ». Jarvis continue
sur le PC. Quand tu ouvres Jarvis sur l'iPhone, un bandeau « Ta demande faite avec Siri : la réponse
est prête » te propose de la voir ; si les notifications sont activées, tu en reçois une.

**Jamais essayé sur un iPhone.** Tout est vérifié avec un faux téléphone, sur le PC. Le guide dit
quels noms d'actions de l'app Raccourcis j'ai pu vérifier dans l'aide d'Apple (« Obtenir le contenu
de l'URL », « Demander le corps », « Obtenir la valeur du dictionnaire », le réglage du bouton
Action) et lesquels sont écrits de mémoire (« Dicter du texte », « Énoncer le texte »,
« En-têtes »). Si une étape ne correspond pas à ce que tu vois, dis-moi laquelle.

À essayer, une fois le raccourci fabriqué :

1. « Dis Siri, Jarvis » → « Quelle heure est-il ? » → Siri dit l'heure.
2. « Dis Siri, Jarvis » → « Ajoute du lait à ma liste de courses. » → « C'est noté… » ; le lait est
   dans la liste (bouton ☑ de la page).
3. « Dis Siri, Jarvis » → « Minuteur deux minutes. » → deux minutes après, ça sonne sur le PC.
4. « Dis Siri, Jarvis » → « Supprime le fichier essai du bureau. » → Siri dit qu'il lui faut ton
   accord ; rien n'est supprimé.
5. Dans Jarvis sur l'iPhone : ⚙ → « 📱 Ce téléphone » → « Voir la discussion du raccourci » → tes
   demandes y sont.

## Notifications des rappels sur le téléphone : fait

Quand un rappel, un minuteur ou un réveil sonne, ton téléphone reçoit une notification avec la
phrase du rappel, même si Jarvis est fermé sur le téléphone et même écran verrouillé. Toucher la
notification ouvre Jarvis sur l'onglet « Rappels ».

Pour l'activer (une fois, sur chaque téléphone) :

1. Sur l'iPhone, Jarvis doit être **installé sur l'écran d'accueil** (dans Safari : Partager → « Sur
   l'écran d'accueil ») et ouvert **depuis son icône**. C'est une règle d'Apple, avec iOS 16.4 au
   moins : dans Safari tout seul, le bouton n'apparaît pas et la page explique pourquoi.
2. Dans Jarvis : ⚙ → « 📱 Ce téléphone » → « Activer les notifications ». L'iPhone demande
   l'autorisation : accepte.
3. Touche « Envoyer un essai » : une notification « Les notifications marchent sur ce téléphone »
   doit arriver.

Bon à savoir :

- **une seule notification par rappel**, même si la sonnerie se répète sur le PC ;
- un rappel manqué (PC éteint à l'heure prévue) envoie aussi sa notification, au rallumage ;
- **le PC doit être allumé** et relié à Internet : c'est lui qui envoie. PC éteint = pas de
  notification à l'heure ;
- la notification passe par le service d'Apple (c'est le seul chemin vers un iPhone). Le texte du
  rappel est chiffré par le PC avant de partir : Apple le transporte sans pouvoir le lire. C'est la
  seule chose de cette mission qui sort de ton réseau ;
- les réglages du PC (Réglages → Téléphone) montrent quel téléphone a activé les notifications ;
  retirer un téléphone coupe aussi ses notifications ;
- « Accès depuis le téléphone » coupé = aucune notification envoyée.

À essayer :

1. Active les notifications (ci-dessus), puis « Envoyer un essai ».
2. « Jarvis, minuteur une minute », verrouille l'iPhone : une minute après, la notification arrive.
3. Touche-la : Jarvis s'ouvre sur l'onglet « Rappels ».

---

## Essai avec le vrai modèle (24 décembre, 6 h 20)

Les 76 phrases du banc, jouées trois fois avec `qwen3.5:4b` (le cerveau de ta Live), sur la carte
graphique, outils simulés (rien n'est fait sur le PC). Lancé à part, une fois la carte libre.

| | Passage 1 | Passage 2 | Passage 3 |
| --- | --- | --- | --- |
| Avant correction | 75 sur 76 | 75 sur 76 | 74 sur 76 |
| Après correction | 75 sur 76 | 74 sur 76 | 74 sur 76 |

- **53 phrases sur 76 sont faites par les règles**, sans modèle (52 avant la correction) : justes à
  chaque passage.
- Premier mot en 0,6 à 0,7 seconde (médiane).
- Les pièges restent ailleurs : « retiens que… » va à la mémoire, « ajoute un rendez-vous… » à
  l'agenda, « mets du jazz » à la musique.

J'ai relu les réponses une par une, pas seulement la note. Quatre défauts :

1. **« Tu peux me faire une liste de courses ? »** : mal traitée aux trois passages (une tâche
   « courses » ajoutée à la mauvaise liste, puis une réponse confuse, puis « je ne peux pas… »). Le
   banc en comptait deux comme réussies. **Corrigé** par une règle : la phrase dite en question est
   comprise comme « fais-moi une liste de courses ». Après correction : juste trois fois sur trois.
   « Tu peux me faire une liste des meilleurs films ? » reste une question pour le modèle.
2. **« Demain préviens-moi quand tu as fini »** (phrase piège : ce n'est pas un rappel) : Jarvis
   pose quand même un rappel pour demain, avec un texte inventé. Six fois sur six. **Pas corrigé.**
3. **« Encore cinq minutes »** quand rien ne sonne : une fois sur six, il répond que le minuteur est
   décalé alors qu'il ne l'a pas décalé. Les autres fois il le décale vraiment, ou il demande.
   **Pas corrigé.** (Quand un rappel sonne, la phrase est prise par les règles et ce défaut
   n'existe pas.)
4. **« Liste les processus qui tournent »** (piège : ce n'est pas une liste à tenir) : la phrase va
   bien à l'équipe du PC, mais deux fois sur six le petit modèle invente une liste de programmes au
   lieu de la lire. Ce défaut n'est pas dans les bases du quotidien, il vient du modèle.
   **Pas corrigé.**

Attente changée exprès dans le banc : `quo-60` (« Tu peux me faire une liste de courses ? ») est
maintenant attendue par les règles (`taches_creer_liste`).

Pas mesuré : `qwen2.5:7b` et Qwen 4 sur ces phrases ; la vitesse sur ta Live (deux serveurs).

Résultats : `tests/banc-cerveau/resultats/2026-12-24T05-21-54-quotidien-qwen3.5-4b.json` (avant) et
`2026-12-24T05-26-13-quotidien-qwen3.5-4b-apres-correction.json` (après).

## Ce que tu dois décider

1. **Réinstaller le programme des enceintes par USB** pour que les rappels y sonnent en 5 secondes au
   lieu de 30 au pire. Sans ça, tout marche quand même, avec ce retard.
2. **« Ce que Jarvis sait de moi »** (Réglages → Moi) ne montre pas les listes, les rappels ni les
   notes. Je ne l'ai pas fait : cet écran sert à voir et à **effacer** ce que Jarvis a appris sur
   toi, alors que ces trois choses sont à toi et se voient déjà dans leur propre écran. À toi de
   dire si tu les veux aussi là.
3. **La sauvegarde** (Réglages → Application) emporte maintenant les listes et les rappels. Elle
   n'emporte **pas** les notes : ce sont des fichiers de ton dossier Documents, hors du dossier de
   Jarvis. Si tu veux qu'elles partent aussi dans la sauvegarde, dis-le.
4. **Les heures par défaut** (demain = 9 h, demain matin = 8 h, ce soir = 19 h) et le nombre de
   sonneries : à changer si ça ne te va pas.
5. **Le rappel sonne sur toutes les enceintes à la fois.** Si tu préfères seulement celle où tu l'as
   demandé, dis-le.
6. **Deux défauts vus à l'essai avec le vrai modèle**, pas corrigés (voir « Essai avec le vrai
   modèle ») : « Demain préviens-moi quand tu as fini » pose un rappel qui n'a pas de sens, et
   « Encore cinq minutes » quand rien ne sonne peut recevoir « c'est décalé » sans que ce soit fait.
   Les deux viennent du petit modèle. À toi de dire si je les traite par des règles.
7. **Fabriquer le raccourci « Jarvis »** sur ton iPhone (dix minutes, guide
   `docs/raccourci-siri-jarvis.md`) et me dire quelle étape ne correspond pas à ce que tu vois.
8. **Activer les notifications** sur ton iPhone, si tu les veux (elles sont coupées tant que tu ne
   l'as pas fait). Elles passent par le service de notification d'Apple, texte chiffré : à toi de
   dire si ça te va.
9. **Le délai du raccourci** : au bout de 25 secondes sans réponse, Siri dit que Jarvis travaille
   encore. Si Siri coupe avant, ou si tu veux attendre plus longtemps, dis-le.
10. **Les fichiers envoyés au téléphone** : seulement ce que Jarvis fabrique (images, pièces 3D,
    captures), 40 Mo au plus, gardés 24 heures. Si tu veux aussi recevoir d'autres fichiers du PC,
    c'est une décision de sécurité : à toi de la prendre.
11. **Une clé de raccourci par téléphone** : en créer une nouvelle remplace l'ancienne. Si tu veux
    plusieurs raccourcis avec chacun sa clé, dis-le.
12. Passage en Live : par la demande de fusion, que tu valides après tes essais. Je ne l'ai pas
    fusionnée.

## Ce que je n'ai pas pu vérifier

- Aucun essai à la voix, sur le PC, le téléphone ou une enceinte.
- Aucun son joué ; aucune carte d'enceinte reprogrammée ; aucun modèle appelé.
- L'application n'a pas été lancée en vrai : les écrans (panneau du PC, page du téléphone) sont
  vérifiés par des essais automatiques, pas à l'œil.
- Le programme de la carte : compilé avec PlatformIO (réussi) et son calcul du rythme essayé sur PC,
  mais jamais sur une vraie carte.
- Les phrases floues qui vont à l'équipe « Quotidien » dépendent du modèle : mesurées avec
  `qwen3.5:4b` seulement (voir « Essai avec le vrai modèle »), pas avec `qwen2.5:7b` ni Qwen 4.
- **Rien n'a été essayé sur un vrai iPhone** : ni une notification reçue, ni la feuille de partage
  qui enregistre une image, ni le raccourci, ni le bouton Action. La page du téléphone est jouée par
  un faux navigateur dans les essais.
- **Aucune notification n'est partie vers Apple.** Le chiffrement est vérifié contre l'exemple
  officiel de la norme (au caractère près) et l'envoi contre un faux service, sur le PC. Que le
  service d'Apple accepte bien les envois de Jarvis reste à voir avec ton iPhone.
- Les noms français de plusieurs actions de l'app Raccourcis (« Dicter du texte », « Énoncer le
  texte », « En-têtes », « Répéter », « Si »…) : je ne les ai pas retrouvés dans l'aide d'Apple, ils
  sont écrits de mémoire. Le guide dit lesquels.
- Combien de temps Siri accepte d'attendre une réponse, et ce qu'il fait d'une réponse d'erreur :
  inconnu. Jarvis met une phrase à dire dans chacune de ses réponses, même un refus.

## Vérifications (24 décembre 2026, après la seconde moitié)

Tout a été relancé à la fin, après la dernière ligne de code modifiée.

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur, 0 avertissement)
Tests     : OK (4584/4596 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 3403 réussis, 1 ignoré ; bureau : 1181 réussis, 11 ignorés
            à part : banc sans modèle 97/97
            (relancés après la correction du 24 décembre au matin, voir plus bas)
Secrets   : OK (0 trouvé)
Fichiers modifiés (seconde moitié) : packages/core/src/phone/ (notifications, partage, raccourci),
            apps/desktop/src/main/phone/ (envoi des notifications, fichiers partagés, raccourci,
            page du téléphone, serveur, fichier d'état), apps/desktop/src/main/index.ts,
            apps/desktop/src/main/tools/screenshot.ts et cao/serviceCao.ts (nom du dossier, sans
            changement de comportement), apps/desktop/src/shared/ipc.ts,
            apps/desktop/src/renderer/src/components/PhoneSettings.tsx,
            docs/raccourci-siri-jarvis.md, CLAUDE.md, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que rien n'a été essayé à la voix ni sur un vrai
            iPhone.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Avant la seconde moitié, la mesure était : cœur 3363 réussis, bureau 1101 réussis. La seconde
moitié ajoute 116 essais ; aucun n'a été retiré.

À essayer toi-même en premier (six essais qui disent vite si ça marche) :

1. « Jarvis, minuteur 1 minute. » → il répond tout de suite ; une minute après, sonnerie et phrase
   sur le PC, et sur l'enceinte dans les 30 secondes. « Jarvis, stop » l'arrête.
2. Depuis le téléphone : « Note-moi un truc. » → « Je t'écoute : qu'est-ce que je note ? » ; dis une
   phrase → « C'est noté », et le fichier `Documents\Notes de Jarvis\Notes rapides.txt` la contient.
3. « Ajoute acheter des inserts M3 à ma liste », puis « qu'est-ce que j'ai à faire ? » → il la relit ;
   elle apparaît dans « Listes, rappels, notes » sur le PC et sous le bouton ☑ du téléphone.
4. Sur l'iPhone (Jarvis ouvert depuis son icône) : ⚙ → « 📱 Ce téléphone » → « Activer les
   notifications » → « Envoyer un essai » → une notification arrive.
5. Depuis le téléphone : « Génère une image d'un chat astronaute. » → l'image s'affiche dans la
   discussion, « Enregistrer » ouvre la feuille de partage.
6. Fabrique le raccourci (guide `docs/raccourci-siri-jarvis.md`), puis « Dis Siri, Jarvis » →
   « Quelle heure est-il ? » → Siri dit l'heure.

Détails pour qui relit le code :

- Les 12 essais ignorés le sont depuis avant ce travail (essais qui demandent un vrai modèle, une
  simulation ou Node 22) : aucun essai n'a été retiré, ignoré ni affaibli.
- Aucun fichier `__golden__` régénéré ; `chat-unchanged`, `ollama-unchanged`, `orchestra-session`,
  `machineProfile` et `profiles/jarvis` verts sans y toucher ; `parseSettings({})` ne gagne aucune clé.
- Une seule attente changée exprès, dans le banc : `dec-13` de `demandes-22-dec.json` (voir plus haut).
- Le programme de l'enceinte : `pio run` réussi (rien envoyé sur une carte) ; son essai sur PC
  (`host-tests/annonce_test.c`) compilé avec le compilateur de Visual Studio, parce que WSL ne démarre
  pas sur ce PC : le script `host-tests/run.sh` lui-même n'a pas été lancé.
- Le banc (`banc.mjs`) a été lancé à part, après le travail des deux agents, avec le vrai modèle :
  voir « Essai avec le vrai modèle ».
- Seconde moitié : aucune dépendance ajoutée (les notifications sont chiffrées avec ce que Node
  fournit déjà), aucun réglage nouveau dans `settings.json` (l'état vit dans `phone.json` et
  `phone-push.json`).
- Seconde moitié, essais existants retouchés sans changer ce qu'ils attendent : le faux navigateur
  de `phone/page.test.ts` est passé dans un fichier commun (`pageHarness.testkit.ts`) ; deux essais
  de page attendent maintenant la fin d'une relecture avant de vérifier (`page.test.ts` « page
  rechargée… », `partage.test.ts`), parce qu'ils échouaient de temps en temps quand le PC était
  chargé.
- Un essai qui n'est pas de ce travail (`orchestra-session.test.ts`, « avant que j'achète ») a
  dépassé une fois son délai de 5 secondes pendant un passage complet, PC chargé ; il passe seul et
  aux passages suivants. Je n'y ai pas touché.
- Aucune phrase nouvelle au banc : la seconde moitié n'ajoute aucune demande à la voix (le raccourci
  envoie les mêmes phrases que le reste).
