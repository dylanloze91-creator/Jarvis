export type EtatIdee = 'neuve' | 'gardee' | 'ecartee' | 'passee';

function normaliser(texte: string): string {
  return texte.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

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

export function relireIdees(
  idees: readonly Idee[],
  { projet, etat, depuis, jusque }: { projet?: string; etat?: EtatIdee; depuis?: Date; jusque?: Date } = {}
): readonly Idee[] {
  // Copie de la liste pour garantir l'immuabilité
  let resultat = [...idees];

  // Filtrage par état
  if (etat !== undefined) {
    resultat = resultat.filter(i => i.etat === etat);
  } else {
    // Par défaut, on exclut les idées écartées
    resultat = resultat.filter(i => i.etat !== 'ecartee');
  }

  // Filtrage par projet (insensible à la casse, aux accents et aux espaces autour)
  if (projet !== undefined) {
    const projetNettoye = normaliser(projet);
    resultat = resultat.filter(i => {
      if (i.projet === null) return false;
      const projetIdeeNettoye = normaliser(i.projet);
      return projetIdeeNettoye === projetNettoye;
    });
  }

  // Filtrage par période (bornes incluses)
  if (depuis !== undefined) {
    const depuisTime = depuis.getTime();
    resultat = resultat.filter(i => new Date(i.date).getTime() >= depuisTime);
  }

  if (jusque !== undefined) {
    const jusqueTime = jusque.getTime();
    resultat = resultat.filter(i => new Date(i.date).getTime() <= jusqueTime);
  }

  // Tri par date décroissante (la plus récente d'abord)
  // On utilise un tri stable pour préserver l'ordre d'origine à date égale
  resultat.sort((a, b) => {
    const dateA = new Date(a.date).getTime();
    const dateB = new Date(b.date).getTime();
    return dateB - dateA;
  });

  return resultat;
}