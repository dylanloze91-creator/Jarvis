/**
 * Les documents de l'utilisateur (`docs/specs/assistant-qui-sait.md`, § 2.5) : un manuel de voiture
 * ou une fiche technique devient la meilleure source sur son sujet.
 *
 * Partie pure : l'index des documents (rattachés à un élément de la fiche « mon monde »), le
 * découpage du texte, et le choix des morceaux qui parlent d'une question. Les fichiers restent
 * dans `userData/savoir/documents/`, jamais dans le dépôt ; le bureau les lit et les range.
 */
import type { QuestionSavoir } from './questions.js';
import { sansAccents } from './verification.js';

export interface DocumentIndexe {
  id: string;
  /** Nom du fichier d'origine, tel que l'utilisateur le voit. */
  nom: string;
  /** L'élément de la fiche auquel il est rattaché ; `null` : aucun (il sert à toutes les questions). */
  elementId: string | null;
  /** Date ISO de l'ajout. */
  ajoute: string;
  /** Taille du texte lu. */
  caracteres: number;
}

export interface IndexDocuments {
  version: 1;
  documents: DocumentIndexe[];
}

export function indexVide(): IndexDocuments {
  return { version: 1, documents: [] };
}

export const DOCUMENTS_MAX = 60;
/** Texte gardé par document (un manuel de 400 pages tient). */
export const DOCUMENT_MAX_CARACTERES = 3_000_000;
/** Extensions acceptées : PDF et texte. */
export const DOCUMENT_EXTENSIONS: readonly string[] = ['.pdf', '.txt', '.md'];

export function extensionAcceptee(nom: string): boolean {
  const n = nom.toLowerCase();
  return DOCUMENT_EXTENSIONS.some((e) => n.endsWith(e));
}

/** Lecteur de l'index : lève une erreur s'il est illisible ; une ligne abîmée est ignorée. */
export function lireIndexDocuments(text: string): IndexDocuments {
  const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!data || typeof data !== 'object' || !Array.isArray((data as { documents?: unknown }).documents)) throw new Error('index des documents illisible');
  const documents: DocumentIndexe[] = [];
  for (const brut of (data as { documents: unknown[] }).documents) {
    if (!brut || typeof brut !== 'object') continue;
    const d = brut as Record<string, unknown>;
    if (typeof d.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(d.id) || typeof d.nom !== 'string' || !d.nom) continue;
    documents.push({
      id: d.id,
      nom: d.nom.slice(0, 200),
      elementId: typeof d.elementId === 'string' && d.elementId ? d.elementId : null,
      ajoute: typeof d.ajoute === 'string' ? d.ajoute : new Date(0).toISOString(),
      caracteres: typeof d.caracteres === 'number' && d.caracteres >= 0 ? d.caracteres : 0,
    });
  }
  return { version: 1, documents: documents.slice(0, DOCUMENTS_MAX) };
}

/** Les documents à lire pour un élément : les siens, puis ceux qui ne sont rattachés à rien. */
export function documentsPour(index: IndexDocuments, elementId: string | null): DocumentIndexe[] {
  const siens = elementId ? index.documents.filter((d) => d.elementId === elementId) : [];
  return [...siens, ...index.documents.filter((d) => d.elementId === null)];
}

/** Découpe un texte en morceaux d'environ `taille` caractères, sans couper une ligne. */
export function decouperDocument(texte: string, taille = 1500): string[] {
  const morceaux: string[] = [];
  let courant = '';
  for (const brut of texte.split(/\r?\n/)) {
    const ligne = brut.replace(/\s+/g, ' ').trim();
    if (!ligne) continue;
    if (courant && courant.length + ligne.length + 1 > taille) {
      morceaux.push(courant);
      courant = '';
    }
    courant += courant ? `\n${ligne.slice(0, taille)}` : ligne.slice(0, taille);
  }
  if (courant) morceaux.push(courant);
  return morceaux;
}

function racines(mots: readonly string[]): string[] {
  return [...new Set(mots.map((m) => sansAccents(m)).map((m) => (m.length > 6 ? m.slice(0, 6) : m.replace(/s$/, ''))).filter((r) => r.length >= 2))];
}

/**
 * Les morceaux d'un document qui parlent de la question (les `nombre` meilleurs, remis dans l'ordre
 * du document), sans modèle : compte des mots de la question. Chaîne vide : le document n'en parle pas.
 */
export function extraitsDuDocument(texte: string, question: QuestionSavoir, nombre = 3, taille = 1500): string {
  const r = racines(question.mots);
  if (r.length === 0) return '';
  const notes = decouperDocument(texte, taille).map((morceau, i) => {
    const plie = sansAccents(morceau);
    return { i, morceau, note: r.filter((x) => plie.includes(x)).length };
  });
  const seuil = Math.min(r.length, Math.max(1, Math.ceil(r.length / 2)));
  return notes
    .filter((n) => n.note >= seuil)
    .sort((a, b) => b.note - a.note || a.i - b.i)
    .slice(0, nombre)
    .sort((a, b) => a.i - b.i)
    .map((n) => n.morceau)
    .join('\n');
}
