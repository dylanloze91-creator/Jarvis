/**
 * Mode « exemples » : à chaque demande, retrouver dans le recueil `data/style-dylan/` les phrases
 * les plus proches, et les donner au cerveau comme exemples (« voilà comment Dylan demande ça, et
 * l'outil qu'il faut appeler »).
 *
 * Sans modèle et sans carte graphique : la proximité se mesure sur les morceaux de trois lettres
 * des phrases (ce qui résiste bien aux mots mal transcrits : « Cloud Code », « Driver Inc »…),
 * pondérés par leur rareté. La phrase propre ET sa version mal transcrite sont indexées.
 *
 * Pur : la lecture des fichiers est faite par l'appelant.
 */

export interface AppelDylan {
  outil: string;
  parametres: Record<string, unknown>;
}

export interface PhraseDylan extends AppelDylan {
  id: string;
  categorie: string;
  phrase: string;
  mal_transcrite: string;
  intention: string;
  /** Demandes en plusieurs étapes : les appels dans l'ordre (le premier = `outil`). */
  etapes?: AppelDylan[];
}

export interface ExempleProche {
  phrase: PhraseDylan;
  /** 0 (rien de commun) à 1 (identique). */
  proximite: number;
}

/** Lit un fichier JSONL du recueil. Une ligne illisible ou incomplète est ignorée (jamais devinée). */
export function lirePhrasesDylan(jsonl: string): PhraseDylan[] {
  const out: PhraseDylan[] = [];
  for (const ligne of jsonl.split(/\r?\n/)) {
    if (!ligne.trim()) continue;
    try {
      const j = JSON.parse(ligne) as Partial<PhraseDylan>;
      if (typeof j.id === 'string' && typeof j.phrase === 'string' && typeof j.outil === 'string' && typeof j.intention === 'string') {
        out.push({
          id: j.id,
          categorie: String(j.categorie ?? ''),
          phrase: j.phrase,
          mal_transcrite: typeof j.mal_transcrite === 'string' ? j.mal_transcrite : j.phrase,
          intention: j.intention,
          outil: j.outil,
          parametres: j.parametres && typeof j.parametres === 'object' ? (j.parametres as Record<string, unknown>) : {},
          ...(Array.isArray(j.etapes) ? { etapes: j.etapes } : {}),
        });
      }
    } catch {
      // ligne illisible : ignorée
    }
  }
  return out;
}

/** Minuscules, sans accents ni ponctuation, espaces simples. */
export function normaliserPhrase(texte: string): string {
  return texte
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Tics de langage : ils ne disent rien de la demande, ils comptent beaucoup moins que les autres mots.
 * Les petits mots (« où », « quoi », « est »…) restent : mesuré sur le recueil, les retirer fait
 * baisser le bon outil parmi les cinq voisins de 72 % à 67 % (ils portent le sens des questions).
 */
const MOTS_VIDES = new Set(['euh', 'heu', 'du', 'coup', 'voila', 'genre', 'bah', 'bon', 'ben', 'hein', 'en', 'gros', 'tu', 'vois', 'enfin', 'jarvis', 'jervis', 'jarvi']);

function morceaux(texte: string): Map<string, number> {
  const mots = normaliserPhrase(texte).split(' ').filter(Boolean);
  const compte = new Map<string, number>();
  const ajouter = (cle: string, poids: number) => compte.set(cle, (compte.get(cle) ?? 0) + poids);
  for (const mot of mots) {
    const vide = MOTS_VIDES.has(mot);
    if (!vide) ajouter(`=${mot}`, 2); // un mot qui porte du sens compte double, en entier
    const borde = ` ${mot} `;
    for (let i = 0; i + 3 <= borde.length; i += 1) ajouter(borde.slice(i, i + 3), vide ? 0.5 : 1);
  }
  return compte;
}

interface Vecteur {
  phrase: PhraseDylan;
  poids: Map<string, number>;
}

export interface IndexExemples {
  taille: number;
  /** Rareté de chaque morceau (plus il est rare, plus il compte). */
  rarete: Map<string, number>;
  vecteurs: Vecteur[];
}

function ponderer(compte: Map<string, number>, rarete: Map<string, number>, defaut: number): Map<string, number> {
  const poids = new Map<string, number>();
  let norme = 0;
  for (const [cle, n] of compte) {
    const p = (1 + Math.log(n)) * (rarete.get(cle) ?? defaut);
    poids.set(cle, p);
    norme += p * p;
  }
  norme = Math.sqrt(norme) || 1;
  for (const [cle, p] of poids) poids.set(cle, p / norme);
  return poids;
}

export function creerIndexExemples(phrases: PhraseDylan[]): IndexExemples {
  const textes: { phrase: PhraseDylan; compte: Map<string, number> }[] = [];
  for (const p of phrases) {
    textes.push({ phrase: p, compte: morceaux(p.phrase) });
    if (normaliserPhrase(p.mal_transcrite) !== normaliserPhrase(p.phrase)) textes.push({ phrase: p, compte: morceaux(p.mal_transcrite) });
  }
  const presence = new Map<string, number>();
  for (const t of textes) for (const cle of t.compte.keys()) presence.set(cle, (presence.get(cle) ?? 0) + 1);
  const rarete = new Map<string, number>();
  for (const [cle, n] of presence) rarete.set(cle, Math.log(1 + textes.length / n));
  const defaut = Math.log(1 + textes.length);
  return { taille: phrases.length, rarete, vecteurs: textes.map((t) => ({ phrase: t.phrase, poids: ponderer(t.compte, rarete, defaut) })) };
}

/**
 * Les `n` phrases du recueil les plus proches de la demande (5 par défaut), la plus proche d'abord.
 * `sauf` : identifiants à écarter (pour mesurer le recueil sur lui-même).
 */
export function exemplesProches(index: IndexExemples, demande: string, n = 5, options: { sauf?: ReadonlySet<string>; seuil?: number } = {}): ExempleProche[] {
  const q = ponderer(morceaux(demande), index.rarete, Math.log(1 + index.vecteurs.length));
  if (q.size === 0) return [];
  const meilleurs = new Map<string, ExempleProche>();
  for (const v of index.vecteurs) {
    if (options.sauf?.has(v.phrase.id)) continue;
    let s = 0;
    const [petit, grand] = q.size <= v.poids.size ? [q, v.poids] : [v.poids, q];
    for (const [cle, p] of petit) {
      const autre = grand.get(cle);
      if (autre !== undefined) s += p * autre;
    }
    if (s <= (options.seuil ?? 0.05)) continue;
    const deja = meilleurs.get(v.phrase.id);
    if (!deja || s > deja.proximite) meilleurs.set(v.phrase.id, { phrase: v.phrase, proximite: Math.min(1, s) });
  }
  return [...meilleurs.values()].sort((a, b) => b.proximite - a.proximite || a.phrase.id.localeCompare(b.phrase.id)).slice(0, n);
}

function direAppel(a: AppelDylan): string {
  return a.outil === 'aucun' ? 'aucun outil (répondre en parlant)' : `${a.outil}(${JSON.stringify(a.parametres)})`;
}

/**
 * Le bloc à ajouter aux consignes du cerveau pour ce tour. Rend '' s'il n'y a pas d'exemple
 * (les consignes restent alors celles d'avant, à l'identique).
 */
export function blocExemples(exemples: ExempleProche[]): string {
  if (exemples.length === 0) return '';
  const lignes = exemples.map((e) => {
    const quoi = e.phrase.etapes && e.phrase.etapes.length > 1 ? e.phrase.etapes.map(direAppel).join(' puis ') : direAppel(e.phrase);
    return `- « ${e.phrase.phrase} » → ${e.phrase.intention} : ${quoi}`;
  });
  return [
    'Voici comment cet utilisateur formule des demandes proches, et ce qu’il fallait faire. Ce sont des exemples pour comprendre sa façon de parler : ne les exécute pas, réponds seulement à sa demande actuelle.',
    ...lignes,
  ].join('\n');
}

/** Tout le mode « exemples » pour un tour : les exemples retenus et le bloc pour le cerveau. */
export function exemplesPourLeCerveau(index: IndexExemples, demande: string, n = 5): { exemples: ExempleProche[]; bloc: string } {
  const exemples = exemplesProches(index, demande, n);
  return { exemples, bloc: blocExemples(exemples) };
}

/**
 * Le mode « exemples » pour une équipe du chef d'orchestre : seules les phrases que `garde`
 * accepte (celles dont l'outil est un outil de l'équipe) sont montrées, pour ne jamais lui
 * souffler un outil qu'elle n'a pas. Les exemples trop lointains sont écartés (`seuil`).
 */
export function exemplesPourEquipe(
  index: IndexExemples,
  demande: string,
  garde: (phrase: PhraseDylan) => boolean,
  n = 5,
  seuil = 0.2,
): { exemples: ExempleProche[]; bloc: string } {
  const exemples = exemplesProches(index, demande, n * 6, { seuil })
    .filter((e) => garde(e.phrase))
    .slice(0, n);
  return { exemples, bloc: blocExemples(exemples) };
}
