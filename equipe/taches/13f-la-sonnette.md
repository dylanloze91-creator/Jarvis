---
statut: en-cours
pour: bureau
depend-de: 13d
---

# 13f — La sonnette : réveiller un agent du cloud dès qu'il a du travail

Idée de Dylan, 29 décembre, 18 h 51. Le vérificateur et le correcteur se réveillent toutes les heures, et l'application refuse moins. Le bureau lit déjà GitHub : quand une carte change d'état, il peut sonner lui-même. Petite carte, après la 13d, avant la 13b.

**Vérifié par le responsable** ([documentation](https://code.claude.com/docs/en/routines), 29 décembre, 18 h 54) : chaque tâche programmée peut avoir une adresse et un jeton à elle, prévus pour ça. `POST https://api.anthropic.com/v1/claude_code/routines/<trig_…>/fire`, avec `Authorization: Bearer`, `anthropic-beta: experimental-cc-routine-2026-04-01` et `anthropic-version: 2023-06-01`. **Essayé** : l'adresse répond, et refuse un faux jeton (401). **Pas essayé** : un vrai réveil, il faut le jeton de Dylan. Au plus 30 réveils par heure et par tâche. C'est un essai chez Anthropic : ça peut changer. GitHub ne peut pas sonner à notre place : seuls une demande de fusion, une version ou un ticket le font, pas un simple envoi.

- **Quand** : une carte passe `a-verifier` → le vérificateur ; `a-corriger` et `pour: correcteur` → le correcteur. C'est l'état qui compte, jamais les mots.
- **Une fois par changement**, et pas plus d'une toutes les dix minutes par agent : celui qui est réveillé prend tout ce qui attend. À l'ouverture du bureau, il ne sonne pas pour les vieux changements déjà annoncés.
- **Le réveil toutes les heures reste** : bureau fermé, rien n'est perdu.
- **Le jeton** est tapé par Dylan dans le bureau, chiffré par Windows (`safeStorage`), jamais affiché ensuite, jamais dans les réglages en clair, un journal, une carte ou le dépôt. Il ne sait faire qu'une chose : lancer cette tâche.
- **Rien n'est envoyé** avec la sonnerie : ni texte, ni nom de carte.
- Jeton absent ou refusé, limite atteinte, Internet coupé : une phrase simple dans la fiche, et le réveil de l'heure prend le relais. Pas de rafale d'essais.
- Un bouton « Réveiller maintenant » sur leur fiche, avec le même chemin.
- Le guide pour Dylan, dans l'appli, geste par geste : claude.ai/code/routines, la tâche, Modifier, « + » sur la ligne des déclencheurs, API, générer le jeton, le coller ici.

**Réussi si** : une carte rendue réveille le vérificateur en moins de six minutes sans que personne ne fasse rien, une seule fois ; et avec un faux serveur, aucun jeton ne sort dans un journal.

## Journal
- 29/12, 18 h 55 (responsable) : écrite, après l'essai de l'adresse.
- 29/12, 23 h 50 (bureau, cloud) : prise. La 13e a un numéro plus petit mais se livre avec la 13b, qui attend celle-ci. Ce que Dylan veut au fond : qu'un travail rendu ne dorme plus une heure. Ce que ça ne couvrira pas : bureau fermé, c'est le réveil de l'heure qui prend le relais.
