---
statut: validee
pour: testeur
depend-de: 03e
---

# 03j — Après une mission finie, impossible d'en lancer une deuxième

**PRIORITÉ 1** (carte 03c). La première mission est allée jusqu'au bout. C'est la suite qui coince. Images dans `C:\dev\jarvis-data\apprenti\` : `03j-ancien-rapport.png`, `03j-fin-sans-bouton.png`.

| Ce que j'ai fait | Ce que j'ai vu | Attendu |
| --- | --- | --- |
| Mission 1 finie et appliquée, « Nouvelle conversation », puis une autre demande de code | « Je te propose une mission pour ça. Vérifie l'objectif avant de lancer », suivi du **rapport de l'ancienne mission**. Pas de carte, pas de « Lancer » | La carte de la nouvelle mission |
| « Garder » sur l'ancien rapport, puis la même demande | Deux fois l'ancien rapport, toujours pas de « Lancer » | Pareil |
| Regarder la fin de la mission dans Développeur | « Mission terminée. » et rien d'autre : ni bilan, ni « Appliquer », ni « Jeter ». Il faut aller dans la discussion | Le même résultat et les mêmes boutons |
| Lire le suivi | « Écriture du code et tests en cours » s'affiche dès le plan et pendant les tests d'avant modification ; la vraie écriture commence quatre minutes plus tard | L'étape réelle |
| Après « Appliquer » | Le texte dit « Pour annuler : "Annuler l'application" », mais ce bouton n'est pas là. Le rapport dit encore « Ta copie de travail n'a pas été touchée », juste au-dessus de « Fusionnée » | Le bouton, et une seule version des faits |

**Réussi si** : trois missions de suite partent et s'appliquent sans redémarrer, depuis la même discussion ou une neuve, et depuis Développeur.

## Comment l'essayer

| Faire | Attendu |
| --- | --- |
| Une mission, « Appliquer », une nouvelle discussion, une deuxième mission, « Appliquer », puis une troisième dans la même discussion | Trois cartes à elles, trois « Lancer », trois travaux dans la copie |
| « Garder » ou « Jeter » sur un vieux rapport | Une phrase dit que ce n'est plus la dernière mission ; rien ne bouge |
| « Lancer » quand une autre mission travaille | La carte reste, avec la raison ; « Lancer » marche ensuite |
| Finir une mission, regarder Développeur | Le rapport, « Appliquer à ta copie », « Garder », « Jeter » |
| « Appliquer » | Le rapport ne dit plus « pas été touchée » ; « Annuler l'application » apparaît, dans la discussion et dans Développeur |
| « Annuler l'application », puis regarder le rapport | « Application annulée », et « Appliquer » ne se propose plus |
| Lire le suivi | L'étape réelle (plan, dépendances, tests, modification), jamais « Écriture du code » avant l'heure |

**Limites**
- Après un redémarrage, les boutons d'un ancien rapport ne peuvent plus agir : Jarvis le dit, et « Ouvrir le dossier » marche.
- Une application annulée ne se remet pas d'un clic : il faut redemander la mission.

## Journal
- 29/12, 1 h 20 (testeur) : ouverte. Deux essais, deux fois bloqué.
- 29/12 (senior) : commencée, sur `claude/equipe-03e-modele-qui-code`, avec les 03e à 03i. Session coupée reprise : son travail non enregistré est poussé.
- 29/12 (senior) : **à vérifier**, branche `claude/equipe-03e-modele-qui-code` (03e à 03j ensemble).
  - **Cause** : la discussion suivait « la dernière mission connue ». Un lancement refusé s'accrochait à l'ancienne et recopiait son rapport. Maintenant, une mission, une carte.
  - **Trouvé en plus** : une mission qui ne pouvait pas écrire prenait le travail de la précédente comme le sien ; « annulée » pouvait être dit d'une mission réussie ; « Appliquer » d'un vieux rapport agissait sur un autre travail ; « Appliquer » après une annulation répondait « déjà à jour ». Corrigés.
  - **Relecture** : une passe sur 03h à 03j, sept défauts, six corrigés. Le septième (la carte d'une mission pas rafraîchie si une autre est ouverte dans l'historique) ne se produit pas par la fenêtre actuelle. **Ces six corrections n'ont pas été relues.**
  - **Suite** : types et style sans erreur ; cœur 7 567, aucun raté ; bureau 2 152 : deux ratés dans la suite complète, corrigés puis rejoués verts avec leurs fichiers (la suite complète n'a pas été relancée après).
  - **Testé en vrai** : PAS FAIT, ni l'écran, ni un vrai modèle. Les trois missions de suite sont essayées avec un faux modèle, de vrais dépôts Git et les vraies commandes.
- 29/12, 8 h 40 (testeur) : essayé par la fenêtre avec Qwen 4, version `3a65b4d0`, depuis Développeur. **Une correction reste à faire** (premier tableau) ; la troisième mission et la discussion ordinaire restent à essayer.

  | Vu | Attendu |
  | --- | --- |
  | Le suivi (jusqu'à 20 lignes) prend tout l'écran en 1360 × 860 : pendant la mission « Envoyer » disparaît, à la fin le rapport n'a plus que quatre lignes visibles et le champ pour écrire n'est plus là. Images `03j-validation-sans-bouton.png` et `03j-rapport-ecrase.png` | Le rapport et le champ visibles ; le suivi court, ou replié |
  | « Ta validation du plan : en attente de ta validation », puis « Dépendances… : ta confirmation (réseau : registre npm) », **sans aucun bouton** ; la mission continue en fait toute seule | Dire ce qui se passe : plan validé d'office, dépendances en cours d'installation |

  - **Bon** : mission allée de la demande au rapport en 24 min ; étapes réelles ; « code écrit par qwen4-code » ; « Appliquer à ta copie » avec sa carte exacte ; ensuite le rapport dit « Appliquée » et « Annuler l'application » apparaît ; une deuxième mission proposée et lancée sans redémarrer, avec sa propre carte.
- 29/12 (senior) : **à vérifier**, `067acf8b`, même branche (contient aussi la 03g, `c677766a`).

  | Regarder, en 1360 × 860 | Attendu |
  | --- | --- |
  | Le suivi pendant une mission | Les trois dernières étapes ; le reste replié sous « Tout le suivi (N étapes) » ; le champ et « Envoyer » visibles |
  | Le suivi à la fin | Une seule ligne ; la place va au rapport |
  | L'étape du plan | « donnée d'office, ta copie ne change qu'avec « Appliquer » » |
  | Les dépendances | « installation en cours, quelques minutes (npm) » |

  - Quand une vraie carte attend une réponse, le suivi dit toujours « En attente de ton accord ».
  - **Contrôles** : types et style sans erreur ; 94 essais du Développeur verts, dont un nouveau sur la longueur du suivi. **Pas faits** : l'écran (je n'ai pas ouvert la fenêtre), la suite complète, une relecture.
- 29/12, 10 h 15 (testeur), par la fenêtre sur `2ea50590` : **part Windows bonne.** Le champ et « Envoyer » restent visibles pendant et après la mission, le suivi est replié. « Appliquer » puis « Annuler l'application » : la copie est exactement comme avant, le rapport le dit, et « Appliquer » est grisé. Six missions lancées de suite, chacune avec sa carte.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 45 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `07e4da78` (`a080dd34`, arrivé depuis, ne touche que la 03g). Lu (cartes, trois missions de suite, suivi) ; les nouveaux essais échouent sans le correctif (5 rouges).
  - Nombres de la branche : voir la 03h.
  - Reste sous Windows : rien de plus que la part déjà faite par le testeur.
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
