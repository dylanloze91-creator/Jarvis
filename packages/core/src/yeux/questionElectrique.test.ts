import { describe, expect, it } from 'vitest';
import { questionElectrique } from './regarder.js';

describe('questionElectrique : une lampe filmée n’est pas un branchement (tâche 07c)', () => {
  it.each(['à quel moment la lumière s’allume ?', "quand est-ce que ça s'allume ?", 'la lampe s’est allumée ?'])('« %s » : non', (q) => expect(questionElectrique(q)).toBe(false));
  it.each(['je peux l’allumer ?', 'pourquoi ça ne s’allume pas ?', 'quand je le branche la led s’allume ?', 'je peux la brancher en 12 V ?'])('« %s » : oui', (q) => expect(questionElectrique(q)).toBe(true));
});
