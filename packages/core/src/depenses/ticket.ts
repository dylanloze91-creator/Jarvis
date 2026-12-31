/**
 * Lire un ticket ou une facture en photo (carte 15f) : la consigne du modèle de vision, et la lecture prudente de ce qu'il
 * rend. Pur. Le modèle recopie ; il n'additionne rien, et rien de ce qu'il rend n'est cru sur parole (`controle.ts`).
 */
export interface TicketLu {
  fournisseur: string | null;
  /** Minuit, heure du PC. */
  date: number | null;
  total: number | null;
  ht: number | null;
  tva: number | null;
  /** Le prix de chaque article, dans l'ordre. */
  articles: number[];
  /** Tous les montants des lignes recopiées. */
  ecrits: ReadonlySet<number>;
  /** Ceux des lignes « Total », « Net à payer », « TTC ». */
  totaux: ReadonlySet<number>;
  /** Ceux qui ne sont que sur une ligne « Espèces », « Rendu », « Sous-total », « HT »… : jamais le total. */
  autres: ReadonlySet<number>;
  /** Une remise : les articles ne font plus le total. */
  remise: boolean;
  /** Un avoir, un remboursement : l'argent revient, ce n'est pas une dépense. */
  avoir: boolean;
  /** « USD », « CHF »… ; `null` : des euros, ou rien d'écrit. */
  autreMonnaie: string | null;
}

export function consigneTicket(): string {
  return [
    'Tu recopies un ticket de caisse ou une facture en photo. Tu ne calcules rien, tu ne devines rien.',
    'Réponds en JSON seulement, avec ces clés, dans cet ordre :',
    '{"lignes": ["chaque ligne où un montant est écrit, recopiée exactement, de haut en bas"], "fournisseur": "le nom du magasin ou de l\'entreprise qui vend, en haut", "date": "la date d\'achat ou de facture, JJ/MM/AAAA", "articles": ["le prix de chaque article acheté"], "total_ht": "le total hors taxes", "tva": ["le montant en euros de chaque ligne de TVA, jamais le pourcentage"], "total_ttc": "le total à payer, toutes taxes comprises", "devise": "EUR", "titre": "le titre du papier, tel qu\'il est écrit : ticket, facture, avoir…"}',
    'Règles : un montant s\'écrit comme sur le papier, avec ses centimes (« 12,50 »). Un chiffre illisible = « ? ». Ce qui n\'est pas écrit = "" ou [].',
    'Le total à payer n\'est ni l\'argent donné en espèces, ni la monnaie rendue, ni un sous-total avant remise.',
  ].join('\n');
}
export const DEMANDE_TICKET = 'Recopie ce ticket ou cette facture.';

const PRIX = /(?<![\d.,?])(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+)[.,](\d{2})(?![\d?]|[.,]\d)/g;
const euros = (entier: string, cents: string): number => Number(entier.replace(/\D/g, '')) * 100 + Number(cents);

/** « 12,50 », « 1 234,56 € », « EUR 12.50 ». `null` : illisible, sans centimes, ou autre chose qu'un seul montant. */
export function lirePrixEcrit(valeur: unknown): number | null {
  const text = typeof valeur === 'number' && Number.isFinite(valeur) ? valeur.toFixed(2) : typeof valeur === 'string' ? valeur.trim() : '';
  const trouve = [...text.matchAll(PRIX)];
  // Un signe moins (avoir, remise) ou un « ? » : pas un montant sûr.
  if (trouve.length !== 1 || /[-−–?]|\d.*[a-z].*\d/i.test(text)) return null;
  const centimes = euros(trouve[0]![1]!, trouve[0]![2]!);
  return centimes > 0 && centimes < 100_000_000 ? centimes : null;
}

/** « -24,90 », « - 24,90 € », « 24,90- », « (24,90) » : les montants écrits en moins ; pas « TOTAL ----- 24,90 ». */
const PRIX_EN_MOINS = new RegExp(`(?<![-−–])[-−–][\\s€]*(?:${PRIX.source})|(?:${PRIX.source})[-−–](?!\\s?\\d)|\\(\\s*(?:${PRIX.source})[\\s€]*\\)`, 'g');
const enMoins = (ligne: string): Set<number> => prixDesLignes([...ligne.matchAll(PRIX_EN_MOINS)].map(([bout]) => bout));

function prixDesLignes(lignes: readonly string[]): Set<number> {
  const vus = new Set<number>();
  for (const ligne of lignes)
    for (const [, entier, cents] of ligne.matchAll(PRIX)) {
      vus.add(euros(entier!, cents!));
      // « 2 125,00 » : deux mille, ou deux fois cent vingt-cinq.
      const dernier = /[ .\u00a0\u202f](\d{3})$/.exec(entier!);
      if (dernier) vus.add(euros(dernier[1]!, cents!));
    }
  return vus;
}

const MOIS = ['janv', 'fevr', 'mars', 'avri', 'mai', 'juin', 'juil', 'aout', 'sept', 'octo', 'nove', 'dece'];
const sansAccent = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Une date qui existe, écrite en chiffres ou en lettres ; l'année doit y être. */
export function lireDateEcrite(valeur: unknown): number | null {
  if (typeof valeur !== 'string' || valeur.includes('?')) return null;
  const text = sansAccent(valeur);
  const iso = /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(text);
  const chiffres = /(?<!\d)(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4}|\d{2})(?!\d)/.exec(text);
  const lettres = /(?<!\d)(\d{1,2})(?:er)? ?([a-z]{3,9})\.? ?(\d{4})(?!\d)/.exec(text);
  const lu = iso
    ? [iso[3], iso[2], iso[1]].map(Number)
    : chiffres
      ? [Number(chiffres[1]), Number(chiffres[2]), Number(chiffres[3]) + (chiffres[3]!.length === 2 ? 2000 : 0)]
      : lettres
        ? [Number(lettres[1]), MOIS.findIndex((mois) => mois.startsWith(lettres[2]!.slice(0, 4))) + 1, Number(lettres[3])]
        : null;
  if (!lu) return null;
  const [jour, mois, annee] = lu as [number, number, number];
  const date = new Date(annee, mois - 1, jour);
  return mois >= 1 && date.getDate() === jour && date.getMonth() === mois - 1 ? date.getTime() : null;
}

const liste = (valeur: unknown): unknown[] => (Array.isArray(valeur) ? valeur : valeur === undefined || valeur === null || valeur === '' ? [] : [valeur]);

const LIGNE_AUTRE = /espece|rendu|monnaie|sous.?total|(?<![a-z])ht(?![a-z])|hors.?tax|(?<![a-z])tva|remise|reduction|promo|avant/;
const LIGNE_TOTAL = /total|a payer|ttc|montant du/;
const LIGNE_REMISE = /remise|reduction|promo|bon d.achat|avantage|-\s?\d+[.,]\d{2}/;

const MOT_AVOIR = /(?<![a-z])(?:avoir|rembourse(?:ment|e|es|r)?|refund|note de credit|credit note|(?:a|en) votre (?:credit|faveur))(?![a-z])/;
const MOT_RETOUR = /(?<![a-z])(?:retours?|annulation|annule)(?![a-z])/;
const VOYAGE = /aller|trajet|train|billet|voyage|(?<![a-z])(?:vol|km|gare)(?![a-z])/;
/** « Remboursement sous 30 jours avec ticket », « merci d'avoir choisi… » : un bas de ticket, pas un titre. */
const PHRASE = /sous|jour|echange|(?<![a-z])(?:ou|avec|sans|pour|pas|non|ni|aucun|vous|merci|plaisir|base|delai|apres)(?![a-z])/;
/** « Réglé par avoir », « Total paiements -30,00 » : une façon de payer. */
const LIGNE_REGLEMENT = /regle|paye|paiement|(?<![a-z])(?:cb|carte)(?![a-z])/;

const titreAvoir = (dit: string): boolean => dit.length <= 60 && !PHRASE.test(dit) && MOT_AVOIR.test(dit);

/**
 * Un avoir ? Le papier en porte le nom, son total est écrit en moins, ou sa somme est celle d'un article rendu ou d'un
 * remboursement. Une erreur ici ne coûte qu'une question ; un avoir rangé comme une dépense fausse le mois deux fois.
 */
function estAvoir(lignes: readonly string[], titre: unknown, fournisseur: unknown, rendu: unknown, total: number | null): boolean {
  if (typeof rendu === 'number' ? rendu < 0 : typeof rendu === 'string' && enMoins(rendu).size > 0) return true;
  const dits = lignes.map((ligne) => ({ dit: sansAccent(ligne), prix: prixDesLignes([ligne]), moins: enMoins(ligne) }));
  const haut = typeof titre === 'string' ? sansAccent(titre) : '';
  if (titreAvoir(haut) || (MOT_RETOUR.test(haut) && !VOYAGE.test(haut) && !PHRASE.test(haut)) || (typeof fournisseur === 'string' && titreAvoir(sansAccent(fournisseur)))) return true;
  if (dits.some(({ dit, prix }) => !prix.size && (titreAvoir(dit) || /^\W*(?:(?:ticket|bon) )?(?:de )?(?:retour|annulation)\W*$/.test(dit)))) return true;

  const utiles = dits.filter(({ dit }) => !LIGNE_AUTRE.test(dit) && !LIGNE_REGLEMENT.test(dit));
  if (utiles.some(({ dit, moins }) => moins.size > 0 && (total === null || moins.has(total)) && /total|a payer|ttc|(?<![a-z])(?:net|montant)(?![a-z])/.test(dit))) return true;
  if (total === null) return false;
  if (dits.some(({ dit, prix }) => prix.has(total) && ((MOT_AVOIR.test(dit) && !/regle|paye|paiement|base|(?<![a-z])non(?![a-z])/.test(dit)) || (/^\W*(?:retour|annulation) /.test(dit) && !VOYAGE.test(dit) && !enMoins(dit).size)))) return true;
  // Un article rendu fait tout le total. Dans un échange, un article gardé vaut plus que ce qui reste à payer.
  return utiles.some(({ moins }) => moins.has(total)) && !utiles.some(({ prix, moins }) => [...prix].some((one) => one > total && !moins.has(one)));
}

/** `null` : ce n'est pas le JSON demandé. */
export function lireReponseTicket(brut: string): TicketLu | null {
  let lu: Record<string, unknown>;
  try {
    lu = JSON.parse(brut.slice(brut.indexOf('{'), brut.lastIndexOf('}') + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!lu || typeof lu !== 'object') return null;
  const lignes = liste(lu.lignes).filter((ligne): ligne is string => typeof ligne === 'string').slice(0, 200);
  const nom = typeof lu.fournisseur === 'string' ? lu.fournisseur.replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, 80) : '';
  const taxes = liste(lu.tva).map((one) => lirePrixEcrit(one && typeof one === 'object' ? (one as { montant?: unknown }).montant : one));
  const prix = liste(lu.articles).map((one) => lirePrixEcrit(one && typeof one === 'object' ? (one as { prix?: unknown }).prix : one));
  const devise = typeof lu.devise === 'string' ? lu.devise.trim().toUpperCase() : '';
  const ecrits = prixDesLignes(lignes);
  const autres = lignes.filter((ligne) => LIGNE_AUTRE.test(sansAccent(ligne)));
  const ordinaires = prixDesLignes(lignes.filter((ligne) => !autres.includes(ligne)));
  const signe = /\$|£|\b(?:USD|GBP|CHF)\b/.exec(`${devise} ${lignes.join(' ')}`)?.[0] ?? null;
  const total = lirePrixEcrit(lu.total_ttc);
  return {
    fournisseur: /[\p{L}\p{N}]{2}/u.test(nom) && !nom.includes('?') ? nom : null,
    date: lireDateEcrite(lu.date),
    total,
    ht: lirePrixEcrit(lu.total_ht),
    // Une seule ligne illisible, et la somme serait fausse.
    tva: taxes.length && taxes.every((one) => one !== null) ? taxes.reduce<number>((somme, one) => somme + one!, 0) : null,
    articles: prix.every((one) => one !== null) ? (prix as number[]) : [],
    ecrits,
    totaux: prixDesLignes(lignes.filter((ligne) => !autres.includes(ligne) && LIGNE_TOTAL.test(sansAccent(ligne)))),
    autres: new Set([...ecrits].filter((prix) => !ordinaires.has(prix))),
    remise: lignes.some((ligne) => LIGNE_REMISE.test(sansAccent(ligne))),
    avoir: estAvoir(lignes, lu.titre, lu.fournisseur, lu.total_ttc, total),
    autreMonnaie: signe ?? (devise && !/EUR|€/.test(devise) ? devise.slice(0, 5) : null),
  };
}
