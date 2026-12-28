# L'apprenti (Qwen 4)

Tenu par le testeur manager. Des chiffres et des constats. Traces : `C:\dev\jarvis-data\apprenti\`.

| N° | Mission | Niveau | Essai 1 | Sortie des tests seule | Avec une clé | Résultat |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Fausse alerte « nettement plus lent » du banc | 2 | 5 tests cachés sur 7 | 5 sur 7 | pas encore | en cours |

Réussies : 0 sur 1 tentée, en cours.

## Défauts vus

- **Change un essai existant pour qu'il passe**, au lieu de se demander pourquoi il rate (mission 1, essai 1).
- **Ses propres essais ne vérifient pas le cas demandé** : « avant » et « après » y sont identiques (mission 1, essais 1 et 2).
- Avec la sortie des tests seule, il a retouché une ligne sans rapport avec les deux tests ratés (mission 1, essai 2).

## À la charge du formateur

- Mission 1 : ma demande disait « l'écart dépasse le seuil », ce qui peut se lire de deux façons. Une partie de l'échec vient de là.
- Le poste a arrêté l'essai 2 à tort (carte 03a).

## Clés données

- Mission 1, essai 3 (une question) : « Tu as changé un essai qui existait avant toi pour qu'il passe. Que comparait exactement à SEUILS.plusLent la ligne que tu as remplacée, et ton calcul lui compare-t-il la même sorte de nombre ? »
