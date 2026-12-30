import { describe, expect, it } from 'vitest';
import { direCeQuiTourne, ditFini } from './enCours.js';
import { createMessage } from '../types.js';

describe('« Je l’arrête ? » : la phrase dit-elle que c’est fini ? (carte 04n)', () => {
  it.each([
    'le poulet est cuit', 'les six carottes sont cuites', 'la tarte est cuite, sinon elle brûle', 'c’est cuit, viens quand tu veux', 'la purée est prête', 'c’est prêt à servir',
    'la cuisson est terminée', 'le pain a fini de cuire', 'j’ai sorti le pain du four', 'plus la peine', 'plus besoin', 'c’est fini', 'c’est trop tard !',
  ])('oui : « %s »', (phrase) => expect(ditFini(phrase)).toBe(true));
  it.each([
    'il reste des biscuits', 'le circuit est neuf', 'c’est pas encore cuit', 'presque prêt', 'dis-moi quand c’est prêt', 'si c’est cuit je sors', 'je suis prêt', 'on est prêt à partir',
    'j’ai signé mon prêt', 'il reste du jambon cuit', 'plus besoin de parapluie', 'c’est trop tard pour le train', 'c’est fini avec ce vélo', 'demain ça sera prêt',
  ])('non : « %s »', (phrase) => expect(ditFini(phrase)).toBe(false));
});

describe('l’équipe a-t-elle demandé elle-même d’arrêter le minuteur ?', () => {
  const armed = async (reply: string): Promise<boolean> => {
    let asked = false;
    async function* run() {
      yield { type: 'assistant_message' as const, message: createMessage('assistant', reply) };
      yield { type: 'done' as const } as never;
    }
    for await (const event of direCeQuiTourne(run(), { encore: async () => [{ id: 'a', name: 'minuteur de 10 minutes' }], demande: () => { asked = true; }, peutEtreFini: false, fini: false })) void event;
    return asked;
  };
  it.each(['Tu veux que j’arrête le minuteur ?', 'Super. Je coupe le minuteur ?', 'Tu veux annuler ton minuteur ?'])('oui : « %s »', async (reply) => expect(await armed(reply)).toBe(true));
  it.each(['Je retire deux minutes au minuteur ?', 'Je coupe la radio à la fin du minuteur ?', 'J’enlève la note sur le minuteur ?', 'Je n’arrête pas le minuteur ?', 'J’arrête le minuteur ou je le prolonge ?', 'Il reste beaucoup de temps au minuteur, autre chose ?'])(
    'non : « %s »',
    async (reply) => expect(await armed(reply)).toBe(false),
  );
});
