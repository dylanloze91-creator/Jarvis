/**
 * La réponse d'un tour de savoir (`docs/specs/assistant-qui-sait.md`, § 2.4, points 7 à 9).
 *
 * Le modèle **rédige** une réponse courte à partir des seuls faits retenus ; le code vérifie que la
 * valeur retenue y est bien et qu'aucune autre valeur ne s'y est glissée, sinon il donne un gabarit
 * fixe. La confiance, la source principale, l'avertissement et les désaccords sont écrits par du
 * code, jamais par le modèle.
 *
 * - À l'oral : deux phrases au plus.
 * - À l'écrit : la réponse, puis « Sûr », « Probable » ou « Pas sûr », puis la source principale.
 *   Les autres sources vont sous la réponse, dans le même bloc que les citations de la 0.4.21
 *   (`stripSourcesFooter` le retire de la synthèse vocale).
 */
import { formatCurrentDateTime } from '../search/dates.js';
import { PHRASE_PAS_DE_PAGE, PHRASE_PAS_LU, PHRASE_RIEN, type SavoirTrouve } from './recherche.js';
import { MOT_CONFIANCE, NOM_NIVEAU, siteSavoir, type FaitSavoir, type GroupeFaits, type SourceSavoir } from './sources.js';
import { memeValeur, valeursDansTexte, type ValeurSavoir } from './valeurs.js';
import { aEcritureEtrangere, estLangueEtrangere, estNonReponse, lireObjetJson } from './verification.js';

/** L'en-tête du bloc des sources : celui de la recherche d'actualité, que la voix retire déjà. */
const EN_TETE_SOURCES = 'Sources (recherche web du';

function nomSource(s: SourceSavoir): string {
  return s.niveau === 'document' ? `ton document « ${s.titre} »` : s.niveau === 'ia' ? 'Claude' : siteSavoir(s.url);
}

function direGroupe(g: GroupeFaits): string {
  return `${g.valeur.affichage} d’après ${[...new Set(g.faits.map((f) => nomSource(f.source)))].join(' et ')}`;
}

// ---------------------------------------------------------------------------------------------
// Rédaction

export function consigneRedaction(oral: boolean): string {
  return [
    'Tu es Jarvis. Tu rédiges une réponse courte en français, à partir des SEULS faits donnés.',
    'Règles :',
    '- N’ajoute rien de ta mémoire. Aucun nombre, aucune référence qui ne soit pas dans les faits.',
    '- Recopie la valeur retenue telle qu’elle est écrite.',
    `- ${oral ? 'Deux phrases au plus, comme on parle.' : 'Trois phrases au plus, simples.'} Pas de liste, pas de lien, pas de leçon, pas de question.`,
    '- Ne dis pas à quel point c’est sûr : Jarvis l’ajoute lui-même.',
    'Réponds en JSON seulement : {"reponse":"<ta réponse>"}',
  ].join('\n');
}

export function demandeRedaction(trouve: SavoirTrouve): string {
  const e = trouve.evaluation;
  const lignes = e.daccord.slice(0, 4).map((f) => `- ${f.valeur ? `[${f.valeur.affichage}] ` : ''}${f.reponse} (page : « ${f.extrait.slice(0, 200)} »)`);
  const complements = e.complements.slice(0, 3).map((g) => `- complément : ${g.valeur.affichage} (page : « ${g.faits[0]!.extrait.slice(0, 160)} »)`);
  return [
    `Question : ${trouve.question}`,
    trouve.element ? `Il s’agit de : ${trouve.element.contexte}` : '',
    e.retenu?.valeur ? `Valeur retenue : ${e.retenu.valeur.affichage}` : '',
    'Faits :',
    ...lignes,
    ...complements,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Les valeurs que la réponse a le droit de porter : celles des faits et de leurs extraits. */
function valeursPermises(trouve: SavoirTrouve): ValeurSavoir[] {
  const out: ValeurSavoir[] = [];
  for (const f of trouve.faits) {
    if (f.valeur) out.push(f.valeur);
    out.push(...valeursDansTexte(f.extrait));
  }
  out.push(...valeursDansTexte(trouve.question), ...(trouve.element ? valeursDansTexte(trouve.element.contexte) : []));
  return out;
}

/**
 * La rédaction du modèle tient-elle ? `null` : oui ; sinon la raison. Elle doit porter la valeur
 * retenue, aucune valeur étrangère aux faits, et rester courte.
 */
export function verifierRedaction(texte: string, trouve: SavoirTrouve): string | null {
  const t = texte.trim();
  if (t.length < 8) return 'réponse vide';
  if (t.length > 600) return 'réponse trop longue';
  if (/https?:\/\//.test(t)) return 'lien dans la réponse';
  if (aEcritureEtrangere(t)) return 'caractères d’une autre écriture';
  if (estLangueEtrangere(t)) return 'réponse dans une autre langue que le français';
  if (estNonReponse(t)) return 'la phrase dit que les faits ne répondent pas';
  const dites = valeursDansTexte(t);
  const retenue = trouve.evaluation.retenu?.valeur;
  if (retenue && retenue.genre !== 'nom' && !dites.some((v) => memeValeur(v, retenue))) return 'la valeur retenue n’y est pas';
  const permises = valeursPermises(trouve);
  if (dites.some((v) => !permises.some((p) => memeValeur(p, v)))) return 'une valeur étrangère aux faits s’y est glissée';
  return null;
}

/** Réponse de secours, fixe : la valeur retenue et la phrase de la page, sans modèle. */
export function gabaritReponse(trouve: SavoirTrouve): string {
  const e = trouve.evaluation;
  const f = e.retenu;
  if (!f) return PHRASE_RIEN;
  const complements = e.complements.map((g) => g.valeur.affichage);
  if (f.valeur) {
    const valeurs = [f.valeur.affichage, ...complements].join(', ');
    // Une phrase en langue étrangère n'est jamais montrée telle quelle (3 décembre 2026).
    if (estLangueEtrangere(f.extrait)) return `Réponse trouvée : ${valeurs}. La page est en langue étrangère : je ne la cite pas, le lien est dans les sources.`;
    return `Réponse trouvée : ${valeurs}. La page dit : « ${f.extrait.slice(0, 220)} »`;
  }
  if (estLangueEtrangere(f.extrait)) return `${f.reponse.replace(/[.\s]+$/, '')}. La page est en langue étrangère : je ne la cite pas, le lien est dans les sources.`;
  return `Voici ce que dit la page : « ${f.extrait.slice(0, 280)} »`;
}

/** La réponse courte : celle du modèle si elle tient, sinon le gabarit. */
export function lireRedaction(reponseModele: string, trouve: SavoirTrouve): { texte: string; parGabarit: boolean } {
  const o = lireObjetJson(reponseModele);
  const propose = typeof o?.reponse === 'string' ? o.reponse.replace(/\s+/g, ' ').trim() : '';
  if (propose && verifierRedaction(propose, trouve) === null) return { texte: propose, parGabarit: false };
  return { texte: gabaritReponse(trouve), parGabarit: true };
}

// ---------------------------------------------------------------------------------------------
// Mise en forme

function deuxPhrases(texte: string): string {
  const phrases = texte.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? [texte];
  return phrases.slice(0, 2).join('').trim();
}

/** Le bloc des sources, sous la réponse (retiré de la voix). */
export function blocSources(faits: readonly FaitSavoir[], quand: Date, timeZone?: string): string {
  const sources = [...new Map(faits.map((f) => [f.source.url, f.source])).values()].slice(0, 5);
  if (sources.length === 0) return '';
  const lignes = sources.map((s, i) => {
    const adresse = /^https?:\/\//.test(s.url) ? ` — ${s.url}` : '';
    return `- [${i + 1}] ${s.titre} — ${NOM_NIVEAU[s.niveau]}${s.niveau === 'document' || s.niveau === 'ia' ? '' : ` (${siteSavoir(s.url)})`}${adresse}`;
  });
  return `\n\n${EN_TETE_SOURCES} ${formatCurrentDateTime(quand, timeZone)}) :\n${lignes.join('\n')}`;
}

/** Sépare une réponse de son bloc de sources, pour glisser un ajout entre les deux. */
export function separerSources(texte: string): { corps: string; sources: string } {
  const i = texte.lastIndexOf(`\n\n${EN_TETE_SOURCES} `);
  return i < 0 ? { corps: texte, sources: '' } : { corps: texte.slice(0, i), sources: texte.slice(i) };
}

/** Ajoute des paragraphes à une réponse, **avant** son bloc de sources (qui reste en dernier). */
export function ajouterAvantSources(texte: string, ...ajouts: string[]): string {
  const { corps, sources } = separerSources(texte);
  return [corps, ...ajouts].filter(Boolean).join('\n\n') + sources;
}

export interface OptionsReponse {
  /** Réponse dite (enceinte, voix) : deux phrases au plus, pas de bloc de sources. */
  oral?: boolean;
  quand?: Date;
  timeZone?: string;
}

/**
 * La réponse entière d'une recherche qui a trouvé : avertissement (sujet dangereux), réponse
 * courte, confiance et source principale, désaccord dit avec les deux réponses, puis les sources.
 */
export function composerReponse(trouve: SavoirTrouve, courte: string, options: OptionsReponse = {}): string {
  const e = trouve.evaluation;
  const f = e.retenu;
  if (!f) return phraseEchec(trouve);
  const mot = MOT_CONFIANCE[e.confiance];
  const desaccord = e.desaccord
    ? `Attention, les sources ne disent pas toutes la même chose : ${direGroupe(e.desaccord.retenue)}, mais ${e.desaccord.autres.map(direGroupe).join(', et ')}. ${e.desaccord.raison}`
    : '';
  if (options.oral) {
    // Deux phrases au plus pour la réponse ; l'avertissement et la confiance sont dits en plus, courts.
    const dit = [trouve.dangereux?.avertissement ?? '', deuxPhrases(courte), `${mot}, d’après ${nomSource(f.source)}.`, e.desaccord ? 'Les sources ne sont pas toutes d’accord : le détail est à l’écran.' : ''];
    return dit.filter(Boolean).join(' ');
  }
  const corps = [
    trouve.dangereux?.avertissement ?? '',
    courte,
    `**${mot}** : ${e.raison}. Source principale : ${f.source.niveau === 'document' ? `ton document « ${f.source.titre} »` : `${f.source.titre} (${NOM_NIVEAU[f.source.niveau]})`}.`,
    desaccord,
  ].filter(Boolean);
  return corps.join('\n\n') + blocSources(trouve.faits, options.quand ?? new Date(), options.timeZone);
}

/** Rien trouvé, pages illisibles, aucune page : Jarvis le dit, et ne répond jamais de mémoire. */
export function phraseEchec(trouve: Pick<SavoirTrouve, 'issue' | 'dangereux'>): string {
  const phrase = trouve.issue === 'pas-lu' ? PHRASE_PAS_LU : trouve.issue === 'pas-de-page' ? PHRASE_PAS_DE_PAGE : PHRASE_RIEN;
  return [trouve.dangereux?.avertissement ?? '', phrase].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------------------------
// « Pourquoi ? », « Explique-moi »

export function consigneExplication(): string {
  return [
    'Tu es Jarvis. L’utilisateur demande « pourquoi ? » après ta réponse. Tu expliques avec une image du quotidien (l’eau dans un tuyau, un robinet, un péage…).',
    'Règles :',
    '- Appuie-toi SEULEMENT sur les extraits donnés. Aucun nombre qui n’y soit pas.',
    '- Quatre phrases au plus, simples. Pas de leçon, pas de liste, pas de question.',
    'Réponds en JSON seulement : {"explication":"<ton explication>"}',
  ].join('\n');
}

export function demandeExplication(dernier: { question: string; reponse: string; extraits: readonly string[] }): string {
  return [`Question : ${dernier.question}`, `Ta réponse : ${dernier.reponse}`, 'Extraits des pages :', ...dernier.extraits.slice(0, 5).map((x) => `- « ${x.slice(0, 300)} »`)].join('\n');
}

export const PHRASE_PAS_D_EXPLICATION = 'Je n’ai pas d’explication sûre à partir de ces sources.';

/** L'explication du modèle si elle ne porte aucune valeur étrangère aux extraits ; sinon la phrase fixe et les extraits. */
export function lireExplication(reponseModele: string, dernier: { question: string; reponse: string; extraits: readonly string[] }): string {
  const o = lireObjetJson(reponseModele);
  const propose = typeof o?.explication === 'string' ? o.explication.replace(/\s+/g, ' ').trim() : '';
  const permises = [...valeursDansTexte(dernier.reponse), ...valeursDansTexte(dernier.question), ...dernier.extraits.flatMap((x) => valeursDansTexte(x))];
  const etrangere = valeursDansTexte(propose).some((v) => !permises.some((p) => memeValeur(p, v)));
  if (propose.length >= 20 && propose.length <= 900 && !etrangere && !/https?:\/\//.test(propose)) return propose;
  const cite = dernier.extraits.slice(0, 2).map((x) => `« ${x.slice(0, 220)} »`).join(' ; ');
  return cite ? `${PHRASE_PAS_D_EXPLICATION} Voici ce que disent les pages : ${cite}` : PHRASE_PAS_D_EXPLICATION;
}
