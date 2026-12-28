import { describe, expect, it } from 'vitest';
import { prendreFichiers } from './fichiersChoisis';

describe('le trombone (tâche 07)', () => {
  it('les fichiers restent, même quand vider le champ vide sa liste', async () => {
    const vivante = [{ name: 'photo.jpg' }] as unknown as File[];
    const champ = { files: vivante as unknown as FileList, set value(_valeur: string) { vivante.length = 0; }, get value() { return ''; } };
    const pris = prendreFichiers(champ);
    await Promise.resolve();
    expect(pris.map((fichier) => fichier.name)).toEqual(['photo.jpg']);
    expect(vivante).toHaveLength(0);
  });
  it('aucun fichier choisi : rien', () => expect(prendreFichiers({ files: null, value: '' })).toEqual([]));
});
