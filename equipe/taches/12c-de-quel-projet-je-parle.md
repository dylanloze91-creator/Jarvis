---
statut: a-faire
pour: renfort
auteur: renfort
depend-de: 12b
---

# 12c — Savoir de quel projet on parle

Demandé par Dylan le 2 janvier à 10 h 49. À réparer avant la prochaine version ; le défaut est aussi dans la 5.0.86.

**Le défaut** (testeur, carte 12b, 6 h 14) : « dans le projet caisse, ajoute… » a été pris deux fois sur trois pour un nouveau projet. Le travail est alors entré dans le projet existant **sans la carte « Appliquer »** (`applyDirectToProject`, prévu pour un projet neuf). Les deux fois, c'était la première phrase après l'ouverture : sans doute la liste des projets pas encore lue (`inferMissionType`, repli `nouveau-projet`). Pas prouvé : reproduis-le d'abord.

## Ce que Dylan veut

1. **Un projet est ouvert dans le côté développement** (ou son dossier vient d'y être choisi) : la demande est pour lui. Jarvis ne demande pas lequel.
2. **Aucun projet ouvert, et la demande ne dit pas lequel**, surtout dite à voix haute : Jarvis demande « De quel projet tu parles ? », à voix haute si on lui a parlé, avec les noms des projets (trois ou quatre au plus, les derniers utilisés). La réponse suffit, sans répéter la demande.
3. **Le projet est nommé dans la phrase** : c'est celui-là, même si un autre est ouvert, et Jarvis dit son nom. Un nom mal entendu ou qui va à deux projets : il demande.
4. **Un nouveau projet** seulement si la phrase le demande clairement. Dans le doute, il demande : « Dans un projet que tu as déjà, ou un nouveau ? »

## Règles

- **Rien n'entre dans un projet qui existait déjà sans la carte « Appliquer »**, quel que soit le chemin pris. Contrôlé au moment d'écrire, pas seulement en lisant la phrase : c'est la vraie réparation, le reste évite de se tromper.
- La liste des projets pas encore lue : Jarvis attend qu'elle le soit, il ne devine pas.
- La carte nomme toujours le projet visé avant « Lancer ».
- Une question ne vaut que pour la phrase d'après, même discussion, même appareil ; une phrase sans rapport suit son chemin. Une enceinte ne lance toujours aucune mission.
- Pas de modèle pour choisir le projet. Les essais inventent leurs projets.

**Testeur** : dans la fenêtre, première phrase après l'ouverture, cinq fois de suite ; puis projet ouvert, aucun projet ouvert à la voix, deux noms proches, un vrai nouveau projet.

**Réussi si** Jarvis ne se trompe jamais de projet, et si rien ne change dans un projet existant sans l'accord de Dylan.

## Journal
- 02/01, 10 h 50 (responsable) : écrite. Compris ainsi : « pas besoin de demander » veut dire ne pas demander **quel projet** quand il est ouvert ; la carte « Appliquer » reste.
