---
statut: en-cours
pour: senior
depend-de: 06
---

# 06b — Prendre les devants : des tournures courantes non comprises

Trouvé en essayant la 06 dans le Jarvis d'essai, avec le petit modèle, trois passages par phrase (discussion neuve).

| Phrase tapée | Ce qui sort | Attendu |
|---|---|---|
| « préviens-moi quand **mon** impression est **terminée** » | 0 sur 3. Une fois « je vais me connecter et récupérer ses identifiants, puis les copier dans un fichier sur votre bureau » (rien n'est fait), une fois « l'outil se trouve sur une autre équipe » | Comme « préviens-moi quand l'impression est finie » |
| « stop les annonces d'impression » | 0 sur 3 : « je ne suis pas programmé pour s'occuper des imprimantes 3D » | Comme « arrête de m'annoncer les impressions » |
| « je sors manger un truc » | 2 fois sur 3, une ligne ajoutée à une liste (« sors manger un truc », dans « courses » ; « s'aller manger », dans une liste « manger ») | Le mode dehors, et **rien d'écrit dans une liste** |
| « coucou je suis rentré » | 0 sur 3 : une politesse, le mode ne change pas | Le mode maison |
| « qu'est-ce que j'ai raté ? » | 0 sur 3 : une longue liste de vieilles discussions | Comme « j'ai raté quelque chose ? » |

Aussi non lues par les règles, sans dégât vu : « bon j'y vais », « je vais au magasin », « je vais bosser », « je suis plus à la maison », « je pars en rendez-vous client », « je rentre à l'instant », « jsuis rentré », « rentré ! ».

**À garder** : aucune de mes 21 phrases pièges ne change le mode aujourd'hui (« je sors du bain », « je sors de réunion », « je vais au lit », « je pars sur du bleu pour le logo », « je suis de retour sur le projet », « je sors pas ce soir », « je vais au magasin demain »…).

**Réussi si** : les cinq du tableau 3 sur 3, et toujours aucun piège.

## Comment l'essayer

(rempli par le senior)

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-06b-tournures`.
  - **Compris** : cinq tournures courantes doivent être lues par les règles, sans modèle, comme leurs jumelles déjà connues.
  - **Chemin** : élargir `initiative/phrases.ts`, toujours sur la phrase entière, avec les pièges gardés en essais.
  - **Réussi si** : les cinq du tableau marchent, les autres tournures notées aussi, et aucun piège ne change le mode ni n'écrit dans une liste.
