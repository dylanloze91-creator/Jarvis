export type EtatIdee = 'neuve' | 'gardee' | 'ecartee' | 'passee';

export interface Idee {
  id: string;
  texte: string;
  date: string;
  projet: string | null;
  etat: EtatIdee;
}

export function garderIdee(
  idees: readonly Idee[],
  { id, texte, maintenant, projet }: { id: string; texte: string; maintenant: Date; projet?: string }
): { idees: readonly Idee[]; ajoutee: Idee | null } {
  const texteNettoye = texte.trim();
  if (texteNettoye === '') {
    return { idees, ajoutee: null };
  }

  if (idees.some((i) => i.id === id)) {
    throw new Error(`L'identifiant « ${id} » est déjà utilisé.`);
  }

  const projetNettoye = projet?.trim() || null;
  const nouvelleIdee: Idee = {
    id,
    texte: texteNettoye,
    date: maintenant.toISOString(),
    projet: projetNettoye,
    etat: 'neuve',
  };

  return {
    idees: [...idees, nouvelleIdee],
    ajoutee: nouvelleIdee,
  };
}