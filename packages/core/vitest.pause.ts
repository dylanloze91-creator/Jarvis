import { afterEach } from 'vitest';

/** La vraie, gardée avant qu'un essai pose une fausse horloge. */
const nextTurn = setImmediate;

/**
 * Entre deux essais, le fil rend la main. Des calculs qui se suivent plus d'une minute (atelier 3D, logo,
 * laboratoire) empêchaient Vitest de recevoir ses réponses : « Timeout calling "onTaskUpdate" », la suite finissait
 * en échec sans aucun essai raté, et une mission de Jarvis Développeur annonçait un essai rouge (30 décembre).
 */
afterEach(() => new Promise<void>((resolve) => nextTurn(resolve)));
