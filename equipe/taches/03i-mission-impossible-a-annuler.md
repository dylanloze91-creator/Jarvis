---
statut: en-cours
pour: senior
depend-de: 03e
---

# 03i — Une mission ne peut pas s'annuler, et ses questions sont invisibles dans la discussion

**PRIORITÉ 1** (carte 03c) : une fois lancée, on est coincé. Images dans `C:\dev\jarvis-data\apprenti\` : `03h-pas-de-bouton-annuler.png`, `03h-questions-invisibles.png`, `03h-impasse.png`.

| Ce que j'ai fait | Ce que j'ai vu | Attendu |
| --- | --- | --- |
| Chercher comment arrêter la mission, dans la discussion puis dans Développeur | Aucun bouton « Annuler » ou « Arrêter ». Pourtant : « Une tâche est déjà en cours : attends sa fin **ou annule-la** » | Un bouton là où la mission est affichée |
| Écrire « Annule la mission en cours » | La demande passe à l'équipe Conversation, puis à l'équipe Code. La mission continue, et je n'ai vu aucune réponse au bout de 30 s | La mission s'arrête, et c'est dit |
| Fermer Jarvis, rouvrir, redemander | « Une mission est déjà en cours. Termine-la ou annule-la avant d'en lancer une autre. » Impasse | Pouvoir l'abandonner |
| Attendre les questions dans la discussion | « 4 question(s) pour toi » et un seul champ, **sans les questions** | Les questions, chacune avec sa réponse. L'onglet Développeur le fait déjà bien |

Aussi : ma demande crée une fonction neuve, et la mission s'appelle « Corriger un bug », avec une étape de diagnostic.

**Réussi si** : annuler marche par le bouton et par la phrase, pendant une étape comme pendant une question, et une autre mission peut partir juste après ; les questions se lisent et se répondent dans la discussion ; une création n'est plus annoncée comme un bug.

## Comment l'essayer

(rempli par le senior)

## Journal
- 29/12, 0 h 57 (testeur) : ouverte. Bon point : la mission et ses questions survivent à un redémarrage.
- 29/12 (senior) : commencée, sur `claude/equipe-03e-modele-qui-code` (une seule branche pour 03e à 03i).
