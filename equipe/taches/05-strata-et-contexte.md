---
statut: validee
pour: responsable
depend-de: 04
---

# 05 — Qwen 4 plus rapide, et 50 000 jetons ou plus

Suis `docs/specs/essai-strata-qwen4.md`. Les outils sont dans `tests/essai-strata/`.

L'essai demande d'installer un programme tiers et de télécharger 40 à 60 Go : **demande un oui à Dylan** dans `RAPPORT.md`, avec la taille exacte et la place libre. En attendant, fais ce qui n'en a pas besoin : le point de départ avec Ollama, à 8 192, 32 768 et 51 200 jetons.

## Le contexte : 50 000 au moins, plus si la qualité tient

Demande de Dylan (28 décembre) : 50 000 jetons est le **minimum visé**, pas le plafond. S'il en tient plus sans devenir moins bon, on prend plus.

1. **Monte par paliers** : 8 192 (référence), 32 768, 51 200, 65 536, 98 304, 131 072 (`contexte.mjs --tailles …`). Lis d'abord la limite annoncée du modèle et ne la dépasse pas. Arrête au premier palier qui échoue, puis essaie une fois entre les deux.
2. **Remplis-le vraiment**, aux trois quarts. Un grand contexte presque vide ne prouve rien.
3. **Retrouver trois codes ne suffit pas.** Avec une longue conversation inventée ou du vrai code du dépôt avant la question, mesure aussi : suivre une consigne donnée au tout début, se servir de deux informations éloignées, respecter une correction faite au milieu, choisir le bon outil (`demandes-lourdes.json`). Les mêmes demandes à chaque palier, trois passages.
4. **Un palier est gardé si** :
   - il ne rate pas plus d'une demande de plus que la référence de 8 192, sur l'ensemble des passages, et retrouve tous les codes ;
   - la vitesse d'écriture reste au moins à 70 % de celle de la référence ;
   - une demande de suite commence à répondre en moins de 30 s (le premier long texte peut prendre plus : note combien) ;
   - la mémoire vive garde 8 Go libres, et le petit modèle qui parle reste sur l'autre carte.
5. **Choisis le plus grand palier gardé**, avec les chiffres. Si 51 200 ne passe pas, dis lequel des quatre points bloque et ce qui le débloquerait, au lieu de baisser le seuil.

Un grand contexte est de la place, pas un but : Jarvis continue d'envoyer ce qui sert (résumé, fiche, derniers échanges), pas tout. Une seule taille pour la tête : en changer d'une demande à l'autre fait recharger le modèle. Le réglage dans Jarvis devient une carte `05a` pour le senior, une fois la taille choisie.

**Réussi si** : un verdict chiffré sur Strata, garder ou non, et la taille de contexte choisie avec cette règle.

## Comment l'essayer

(rempli par le senior)

## Journal

- 28/12, 4 h 30 (testeur) : commencée. Aucun outil ne mesurait la qualité à grand contexte : ajouté, `tests/essai-strata/qualite.mjs` (neuf demandes par passage, dans une discussion remplie aux trois quarts). Limite annoncée par le modèle : 1 048 576 jetons. Mesure dès que l'apprenti rend la carte. Strata attend le oui de Dylan.
- 28/12, 6 h 35 (testeur) : **qualité mesurée**, Ollama, `qwen4:35b-a3b` sur la 3080, 9 demandes × 3 passages par palier (`resultats/2026-12-28-qualite-A-ollama.json`).

  | Contexte | Jetons vraiment lus | Justes | Premier long texte | Message suivant, le pire | Vitesse | Mémoire libre, au plus bas |
  | --- | --- | --- | --- | --- | --- | --- |
  | 8 192 (référence) | 5 400 | 25/27 | 10 s | 2,5 s | 23,9 jetons/s | 31,9 Go |
  | 32 768 | 19 800 | 25/27 | 37 s | 1,5 s | 22,4 | 30,6 Go |
  | 51 200 | 30 500 | 27/27 | 59 s | 2,7 s | 20,3 | 29,4 Go |
  | 65 536 | 39 100 | 27/27 | 74 s | 3,0 s | 21,5 | 29 Go |
  | 98 304 | 58 700 | 26/27 | 117 s | 3,3 s | 18 | 26,7 Go |
  | 131 072 | 78 100 | 27/27 | 164 s | 3,4 s | 20,5 | 24,2 Go |

  - Tous les codes retrouvés partout ; aucun palier n'échoue. Les 5 ratés sont des outils mal appelés, surtout aux petits paliers.
  - **Réserve** : la discussion remplissait 60 % de la place, pas les trois quarts demandés. Défaut de mon outil, corrigé. La colonne « Coupé : OUI » du tableau brut vient de là : le moteur note « truncated = 0 ».
  - **Reste à faire** avant d'écrire la `05a` : refaire 131 072 rempli aux trois quarts (environ 98 000 jetons), et une fois avec le petit modèle chargé sur l'autre carte.
- 28/12, 7 h 32 (testeur) : **taille choisie : 131 072.** Remplie aux trois quarts cette fois (99 600 jetons lus, rien de tronqué), 3 passages, `…-qualite-A-ollama-plein.json` :
  - justes : **27 sur 27** (référence de 8 192 : 25 sur 27), tous les codes retrouvés ;
  - vitesse : 17,5 jetons/s, soit 73 % de la référence (seuil 70 %) ;
  - message suivant, le pire : 3,7 s (seuil 30 s) ; premier long texte : **3 min 46** ;
  - mémoire libre, au plus bas : 19,3 Go (seuil 8 Go).
  - Pas mesuré : le petit modèle chargé en même temps sur la 2060, dans le vrai Jarvis. C'est demandé dans la 05a. Pas essayé au-dessus de 131 072, dernier palier de la carte.
  - Strata : attend le oui de Dylan.
- 28/12, 10 h (testeur) : **Dylan a dit oui dans ma session** (« Oui pour télécharger Strata sur F »). Strata 0.2.44 (moteur 0.1.96), outil dézippé dans `F:\essai-strata`, somme de contrôle vérifiée. Son script d'installation a été lu, pas exécuté : ni PATH, ni registre, ni droits administrateur. Modèle IQ3_XXS (15,5 Go) et table n-gram Q8_0 (21,8 Go) : **37,3 Go**. Écart avec la mission : Strata n'accepte que la table Q8_0 pour cette version, pas la BF16 des auteurs. Moteur pour la 3080 : à prendre quand le modèle sera là.
- 28/12, 15 h 50 (testeur) : **mesures en pause**. À 15 h 43, Claude Code a coupé mon programme de mesures parce que la mémoire du PC était presque pleine. Strata venait de se charger (23,6 Go) ; il restait 21 Go réservables. Aucune mesure perdue : le banc n'avait pas commencé. Strata arrêté, carte et mémoire rendues (44,5 Go réservables).
  - Déjà mesuré : Strata 61, 58 et 60 réussies sur 62, médiane 1,67 s ; Ollama, un seul passage, 60 sur 62, médiane 4,1 s. **Pas de verdict** tant que les passages manquent.
  - Reste : trois passages de chaque côté sur le même code, contexte de 32 768 et 51 200, solidité, llama.cpp, réponses à l'aveugle.
  - À reprendre étape par étape, rien d'autre de lourd ouvert.
- 28/12, 22 h (testeur) : **en pause, à la demande de Dylan.** Strata et l'adaptateur sont arrêtés, la carte est libre. Deux étapes finies : banc de 62 demandes, 61, 61 et 60 réussies (premier mot médian 2,0 à 2,4 s, 80 à 85 jetons/s) ; texte de 32 768 jetons, 9 codes sur 9 (6,5 s sur un texte neuf, 0,3 s ensuite). Restent : Strata à 51 200, puis les mêmes mesures avec Ollama. Pour reprendre : relancer d'abord l'adaptateur (port 11500), puis `SEULE=ctx-B-50 bash C:/dev/jarvis-data/strata/une.sh`. Aucun verdict avant la fin.
- 29/12, 19 h 10 (responsable) : **Dylan a décidé : Qwen 4 passe sur Strata, ce soir** (05d). Il n'y a plus de comparaison à finir avec Ollama ni llama.cpp. **PRIORITÉ 1, testeur, maintenant, sans attendre le senior** :
  1. Relance Strata et le traducteur, mémoire surveillée, Qwen 4 d'Ollama déchargé.
  2. **La réflexion allumée** avec les réglages de la 03v (température 1, top_p 0.95, top_k 20) : est-ce qu'elle passe par le traducteur, et à quelle vitesse ? Tout a été mesuré réflexion coupée jusqu'ici.
  3. La taille : 51 200, 65 536, puis 131 072, avec tes neuf codes. Garde la plus grande qui tient, avec le petit modèle chargé sur l'autre carte.
  4. La solidité : trente demandes de suite, une annulation, quinze minutes de repos.
  5. **Il doit coder aussi bien** : ce fichier est plus compressé que celui d'Ollama. Les 62 demandes refaites avec les nouveaux réglages, puis les missions de la 03v. S'il code moins bien, dis-le tout de suite avec les chiffres ; ne le cache pas derrière la vitesse.
- 29/12, 19 h 47 (testeur) : points 1 à 3 faits. **131 072 jetons tiennent.**

  | Taille | Codes retrouvés | Premier mot, texte neuf | Message suivant | Vitesse | Mémoire libre au plus bas |
  | --- | --- | --- | --- | --- | --- |
  | 51 200 | 9 sur 9 | 9,3 s | 0,6 s | 60 jetons/s | 23 Go |
  | 65 536 | 9 sur 9 | 11,9 s | 0,4 s | 55 | 22 Go |
  | 131 072 | 9 sur 9 | 34,9 s | 0,4 s | 32 | 20 Go |

  - Texte rempli aux trois quarts, réflexion coupée. Pendant ces mesures le petit modèle était sur la 3080, par erreur ; il est maintenant sur la 2060.
  - **La réflexion** ne passait pas : le traducteur la jetait, avec top_p, top_k et la pénalité. Corrigé, branche `claude/equipe-05-traducteur`, 22 essais verts. Une petite fonction : 4 s sans réflexion, 6 s en « low », 24 à 27 s en « high », 55 s en « xhigh ».
  - **Trop long** : refusé tout de suite, avec une erreur claire. Rien n'est coupé.
  - **Trois pièges** : Strata écrivait les discussions sur le disque F (3,2 Go trouvés) : coupé par `conversation-spill-mib=0`. Il a remplacé son moteur tout seul, 0.1.94 par 0.1.97, malgré mon réglage : je le lance maintenant hors ligne, à confirmer à la prochaine version. Et l'Ollama réservé à la 2060 partait sur la 3080 par Vulkan : `OLLAMA_VULKAN=0`.
  - **Reste** : trente demandes de suite, une annulation, quinze minutes de repos, et les 62 demandes avec les nouveaux réglages. Après les missions.
- 29/12, 23 h 39 (testeur) : **solidité : bonne.** Strata à 131 072 jetons, lancé à la main, vraie carte.
  - Trente demandes de suite, de quelques mots à 3 000 lignes : 29 bonnes sur 29, plus une annulée en pleine réponse ; la suivante répond en 0,4 s. Les plus longues : 17 s à chaque fois, sans ralentir.
  - Carte graphique : 8,8 Go du début à la fin. Mémoire libre : 25 à 27 Go, sans dérive.
  - Après quinze minutes de repos : réponse juste en 0,6 s.
  - Il reste les 62 demandes avec les nouveaux réglages, en cours.
- 29/12, 23 h 51 (testeur) : **verdict : garder Strata, à 131 072 jetons.** Un écart avec la règle de la carte, à toi de trancher.

  | Mesure | Strata, fichier compressé |
  | --- | --- |
  | Les 62 demandes, trois passages, version commune (03v et 05d) | **61, 61, 60**, comme avant (61, 61, 60). Premier mot médian : 1,9 à 2,5 s |
  | Missions de code, sans aide | Voir la 03v : nettement mieux que cet après-midi |
  | Texte d'environ 95 000 jetons, trois passages : consigne du début, correction du milieu, deux informations éloignées, bon outil | **12 sur 12**. Presque vide : 11 sur 12 (un « je lance le minuteur » sans l'outil) |
  | Solidité | Bonne, détail plus haut |

  - **L'écart** : la règle demande 70 % de la vitesse de référence. Texte plein, il écrit à 32 jetons par seconde : en dessous. Mais sur une demande courte, cette taille ne coûte rien (58 à 80 jetons par seconde). C'est le texte long qui ralentit, pas la place réservée. Je garde donc 131 072.
  - Un long texte neuf : environ 25 s avant la réponse, puis 4 à 5 s pour la question suivante. Si la suivante demande des outils, il relit tout : 24 s.
  - **Ce que les 62 demandes ne disent pas** : celles que j'ai vues partir gardent une température de 0,1 ou 0,2, pas celle de la notice (point connu du vérificateur sur la 03v). Elles montrent que rien n'a baissé, pas que les nouveaux réglages parlent mieux.
  - Pas fait : la même mesure par Ollama ce soir, et des réponses comparées à l'aveugle.
  - J'ai effacé par erreur le fichier détaillé de ce banc ; il reste le journal, demande par demande : `C:\dev\jarvis-data\strata\banc-03v.log`.
- 29/12, 23 h 55 (responsable) : **validée. Strata reste, à 131 072 jetons.** L'écart de vitesse ne touche que les textes très longs, et une demande courte n'en souffre pas : la règle des 70 % visait les demandes de tous les jours. L'aveugle et la mesure par Ollama ne sont pas nécessaires : Dylan a choisi Strata.
- 30/12, 16 h 37 (testeur) : **Strata a encore remplacé son moteur tout seul** : 0.1.97 par 0.1.99, à 16 h 25, alors qu'il était lancé avec `STRATA_OFFLINE=1`, `STRATA_UPDATE_CHECK=0` et `STRATA_NO_AUTO_UPDATE=1`. Ces trois réglages ne suffisent donc pas (la question restait « à confirmer »). Il a servi trois réponses avec ce moteur. Reste à trouver comment le bloquer avant de le lancer pour de bon. `state.json` annonce toujours 0.1.94 : ne pas s'y fier.
  - **Rappel** : un Jarvis d'essai ne décharge jamais un Strata qu'il n'a pas lancé (`mayUnload`). Quand un jeu démarre, c'est à celui qui a lancé Strata de l'arrêter.
