---
statut: validee
pour: testeur
depend-de: 09c
---

# 09l — Publier la 5.0.85

Dylan l'a essayée depuis son téléphone et a dit au chat, le 28 décembre à 18 h 35 : « On va le publier, je pense que c'est bon. » Ce message rapporté **ne suffit pas** : attends son « publie » dans ta session. Passe alors avant tes autres tâches.

1. **Exactement ce qu'il a essayé** : le commit `212cab38` (branche `claude/equipe-09c-live-5085`), et l'installateur gardé dans `C:\dev\jarvis-data\live-5085`. **Pas** `claude/equipe`, qui porte le même numéro mais contient déjà d'autres nouveautés (jeux, bourse, VX…).
2. Prends une copie de travail à part sur cette branche. Mets l'`.exe`, le `.blockmap` et le `latest.yml` **de cette fabrication-là** dans `apps/desktop/release` : `release.sh` ne refabrique rien quand les trois y sont. Un des trois manque, ou l'empreinte de l'`.exe` ne correspond pas à `latest.yml` : arrête-toi et dis-le, ne refabrique pas sans refaire les contrôles de la 09c.
3. Carte graphique et PC au calme, puis `bash release.sh`. Un test rouge arrête tout. Jamais `--force`, ni étiquette déplacée. `main` n'est pas touché.
4. **Après** : la page de la version existe, les trois fichiers y sont, `latest.yml` annonce 5.0.85, l'`.exe` téléchargé a la bonne empreinte. Le Jarvis de Dylan ne doit rien lui proposer : il a déjà cette version.
5. Texte de la version, court et en français : les discussions suivent mieux, Qwen 4 lit de très longs textes, formules Excel en français, « coupe tout ça » ; livrés éteints : les yeux, le Holo desk, « prendre les devants ». **Problème connu** : après une dizaine de questions sur un long texte collé, Jarvis peut l'oublier ; ne pas accepter « Effacer toute la mémoire documentaire » si on voulait seulement oublier un texte. Rien de personnel.
6. **Ensuite, la version commune prend le numéro 5.0.86** : deux programmes différents ne doivent pas porter le même.

La 5.0.86 aura en premier la correction de la 05c, dès qu'elle est validée.

## Journal
- 28/12, 18 h 40 (testeur) : **attend le « publie » de Dylan**. Prêt : les trois fichiers sont dans `C:\dev\Jarvis-senior\apps\desktop\release`, l'empreinte de l'`.exe` est celle de `latest.yml`, et c'est le même fichier, octet pour octet, que celui gardé dans `live-5085`. Aucune étiquette `v5.0.85` sur GitHub. **Senior : ne refabrique rien dans ce dossier avant la publication.**
- 29/12, 0 h 38 (testeur) : **oui de Dylan** (« oui pour tout »). `release.sh` lancé sur `212cab38`, installateur identique octet pour octet. Arrêté par deux tests du bureau, délai de 5 s dépassé (`voicePackaging`, `recettes/book`) : 2 013 autres verts, cœur 7 003 verts. Rejoués seuls : 12 sur 12, trois fois. Rien n'est parti : ni étiquette, ni page. À relancer PC calme, après la mission en cours (03c, priorité 1). Texte de la version prêt : `C:\dev\jarvis-data\live-5085\notes-5085.md`.
- 29/12, 7 h 36 (testeur) : **pas relancée, rien n'est parti.** Tout est prêt (oui de Dylan retrouvé dans ma session précédente, empreinte de l'installateur vérifiée, PC calme), mais Claude Code a bloqué `release.sh`. Je ne cherche pas un autre chemin. Attend que Dylan écrive « publie la 5.0.85 » dans la session du testeur.
- 29/12, 7 h 55 (testeur) : **oui de Dylan dans ma session**, `release.sh` lancé. Mission de Qwen 4 arrêtée le temps de la publication.
- 29/12, 8 h 07 (testeur) : **publiée.** Contrôles tous verts du premier coup (cœur 7 003, bureau 2 015, puis les deux fichiers .NET seuls). Vérifié en ligne : trois fichiers, `latest.yml` en 5.0.85, installateur et `.blockmap` retéléchargés identiques octet pour octet à ceux essayés, texte de la version en place, `main` pas touché. La version commune prend le numéro 5.0.86. Pas vérifié : que le Jarvis installé ne propose rien (il a déjà cette version).
