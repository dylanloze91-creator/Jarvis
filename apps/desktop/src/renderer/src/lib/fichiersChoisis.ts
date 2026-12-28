/**
 * Les fichiers choisis avec le trombone, copiés avant de vider le champ (pour pouvoir rechoisir le même).
 * La liste du navigateur est vivante : vider le champ la vide aussi, et une lecture faite après une attente
 * ne trouvait plus rien (tâche 07, 28 décembre 2026).
 */
export function prendreFichiers(champ: Pick<HTMLInputElement, 'files' | 'value'>): File[] {
  const fichiers = Array.from(champ.files ?? []);
  champ.value = '';
  return fichiers;
}
