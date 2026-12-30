/**
 * La prise commune. Chaque IA est un petit fichier qui sait quatre choses :
 *
 *   lancer    `ouvrir({ p, neuve, consigne, secret, fil, surNouvelle, surDemande, surFin })` → { lien }, { refus } ou { perdue }
 *   parler    `lien.dire({ uuid, texte, rappel })`, `lien.repondre(id, { oui } | { choix } | { ecrit: { uuid, texte } })`
 *             `repondre` rend (ou promet) { perdue: phrase } si la réponse n'est sûrement pas arrivée, { incertaine: phrase } si
 *             on ne sait pas, rien si elle l'a : le bureau n'écrit « accepté » qu'à ce moment-là
 *   suivre    `surNouvelle(x)` : les mots de `suivre` (`src/etat/conversation.js`) ; `surDemande(x)` : ce qu'elle demande au patron
 *   arrêter   `lien.interrompre()` (ce qu'elle fait), `lien.fermer()` (elle ; `surFin` répond quand c'est fait)
 *
 * et `modeles()`, plus `brancher(saisie)` → { secret } ou { refus } s'il lui faut une clé ou un code.
 * `p.suite` est à elle : de quoi retrouver sa conversation. Le personnage, ses tâches et le dessin n'en savent rien.
 */
import { claude } from './claude.mjs';
import { cle } from './cle.mjs';
import { jarvis } from './jarvis.mjs';

const SORTES = { claude, jarvis, cle };

/** L'IA de ce nom, d'après les réglages (`ias`). `null` : inconnue. */
export function trouverIA(reglages, nom) {
  const r = Object.hasOwn(reglages.ias ?? {}, nom) ? reglages.ias[nom] : nom === 'claude' ? {} : null;
  const faire = r && SORTES[r.sorte ?? nom];
  return faire ? { ...faire(reglages, { ...r, cle: nom }), cle: nom } : null;
}
