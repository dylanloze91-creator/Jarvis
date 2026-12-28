---
statut: en-cours
pour: senior
depend-de: 03b
---

# 03e — On ne peut pas choisir le modèle qui code

**PRIORITÉ 1** (carte 03c) : la première mission par la fenêtre est bloquée avant même la demande.

**Ce que j'ai fait** : Jarvis d'essai neuf (version commune), onglet Développeur, bouton « Réglages » du panneau, puis tous les onglets des Réglages généraux (Moi, Parler, Cerveau, Services, Sécurité, Application), tout déplié.

**Ce que j'ai vu** :
- « Modèle de code : Choisi : Qwen3.5 4B », sans liste ni bouton pour changer.
- La grande liste de 23 modèles en haut du Développeur dit elle-même qu'elle ne change pas le codeur.
- Plusieurs messages renvoient à un « onglet Modèle de code » qui n'est affiché nulle part. Le panneau qui le contient (`DeveloperPanel`) n'est plus branché dans la fenêtre depuis la 5.0.11.

**Ce qu'un humain attendait** : choisir Qwen 4 pour coder là où le modèle est écrit, et voir ensuite que c'est bien lui.

**Réussi si** : depuis un Jarvis neuf, on choisit Qwen 4 pour coder par la fenêtre seule ; le choix tient après un redémarrage ; chaque message qui parle du modèle de code mène au bon endroit.

## Comment l'essayer

(rempli par le senior)

## Journal
- 29/12, 0 h 41 (testeur) : ouverte. En attendant, je règle Qwen 4 à la main dans le Jarvis d'essai pour chercher les autres problèmes ; ces missions-là ne comptent pas.
- 29/12, senior. **Commencée**, la 08a est arrêtée. Compris : une ligne « Modèle qui code » avec la liste, en haut du Développeur et en haut de ses réglages ; tous les messages y renvoient. Vu dans le code, en plus : un modèle choisi pouvait encore être remplacé s'il servait aussi à la discussion, ou d'après l'historique des missions. **Réussi si** : le choix se fait par la fenêtre, reste après un redémarrage, et c'est lui qui écrit.
