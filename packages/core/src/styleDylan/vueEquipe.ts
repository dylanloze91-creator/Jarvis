/**
 * Le recueil « style Dylan » vu par les équipes du chef d'orchestre (24 décembre 2026).
 *
 * Le recueil cite les outils par leur nom d'origine (`search_files`, `remember_jarvis`…) et montre
 * une question à poser comme « aucun outil ». Les équipes voient, elles, des outils regroupés
 * (`teamFacades.ts`) et l'outil `demander_precision` (`safetyNet.ts`) : un exemple qui citerait un
 * nom qu'elles n'ont pas serait écarté, ou pire, leur soufflerait un outil absent.
 *
 * Ici, chaque exemple est traduit vers les noms que l'équipe voit. Le recueil sur le disque ne
 * change pas. Pur.
 */
import { ASK_PRECISION_TOOL } from '../agent/safetyNet.js';
import { teamViewCall } from '../agent/teamFacades.js';
import type { AppelDylan, PhraseDylan } from './exemples.js';

function appelPourEquipe(appel: AppelDylan): AppelDylan {
  const vu = teamViewCall(appel.outil, appel.parametres);
  return vu ? { outil: vu.name, parametres: vu.arguments } : appel;
}

/** L'exemple tel qu'une équipe doit le lire : outils regroupés, question posée avec l'outil. */
export function phrasePourEquipes(phrase: PhraseDylan): PhraseDylan {
  const question = phrase.parametres.question;
  if (phrase.outil === 'aucun' && phrase.intention === 'demander_precision' && typeof question === 'string' && question.trim() && !phrase.etapes?.length) {
    return { ...phrase, outil: ASK_PRECISION_TOOL, parametres: { question: question.trim() } };
  }
  const tete = appelPourEquipe(phrase);
  return {
    ...phrase,
    outil: tete.outil,
    parametres: tete.parametres,
    ...(phrase.etapes?.length ? { etapes: phrase.etapes.map(appelPourEquipe) } : {}),
  };
}
