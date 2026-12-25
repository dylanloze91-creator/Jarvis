import type { ChatMessage } from '../types.js';

export function isGoogleToolName(name: string): boolean {
  return name.startsWith('google_');
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'");
}

const GOOGLE_VOCABULARY = [
  /\bg ?mail\b/,
  /\be-?mails?\b/,
  /\bmails?\b/,
  /\bcourriels?\b/,
  /\bboite (?:de reception|mail|aux lettres)\b/,
  /\binbox\b/,
  /\bbrouillons?\b/,
  /\b(?:mes|nouveaux|derniers|dernier) messages?\b/,
  /\bmessages? (?:non lus?|recus?)\b/,
  /\bagenda\b/,
  /\bcalendrier\b/,
  /\bcalendar\b/,
  /\brendez-vous\b/,
  /\brdv\b/,
  /\breunions?\b/,
  /\bplanning\b/,
  /\bemploi du temps\b/,
  /\bde prevu\b/,
  /\b(?:suis-je|je suis|est-ce que je suis) (?:libre|dispo)/,
  /\bj'ai quoi\b/,
  // « c'est quoi le programme demain », « mon programme de la journée » (pas « le programme télé »).
  /\b(?:le|mon) programme (?:de |d'|du |pour )?(?:la journee|la semaine|aujourd'hui|demain|ce matin|ce soir|cet apres-midi|cette semaine|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/,
  /\bqu'est-ce que j'ai (?:aujourd'hui|demain|ce|cette|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)/,
  /\bevenements? (?:dans|de|a) (?:mon|l')agenda\b/,
  /\b(?:google )?drive\b/,
  /\bgoogle docs?\b/,
  /\bdocs? google\b/,
  /\bdocuments? google\b/,
  /\bgoogle (?:sheets?|agenda|calendar|workspace)\b/,
  /\bsheets?\b/,
  /\bfeuilles? de calcul\b/,
  /\btableurs?\b/,
  /\bspreadsheets?\b/,
  /docs\.google\.com|drive\.google\.com/,
];

const FILE_NAME = String.raw`[\p{L}\p{N}_()-]+\.(?:txt|md|csv|log|json|xml|html?|pdf|docx?|odt|rtf|xlsx?|ods|pptx?|odp|zip|rar|7z|exe|msi|png|jpe?g|webp|gif|bmp|svg|mp3|wav|flac|mp4|mkv|avi|mov|stl|3mf|step|gcode|py|js|ts|css|bat|ps1|ini|cfg)`;
const FILE_NAMES = new RegExp(String.raw`(?<![\p{L}\p{N}])${FILE_NAME}(?![\p{L}\p{N}])`, 'gu');
/** « Le fichier brouillon du bureau », « le fichier planning dans Documents ». */
const FILE_ON_PC =
  /(?<=\bfichiers? )(?:(?:appele|nomme) )?[\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+)?(?= (?:du|sur (?:le|mon)|dans (?:le|mon)|de mon) (?:bureau|pc|ordinateur|disque|dossier)\b| (?:dans|de) (?:mes |les )?(?:documents|telechargements|images)\b)/gu;

/**
 * Le nom d'un fichier du PC ne dit rien de Google : « supprime le fichier brouillon.txt du bureau »
 * partait à l'équipe Google (24 décembre 2026). Le reste de la phrase est lu comme avant
 * (« envoie brouillon.txt par mail » parle bien de Gmail).
 */
function withoutFileNames(text: string): string {
  return text.replace(FILE_NAMES, ' ').replace(FILE_ON_PC, ' ');
}

const FILE_ORDER = new RegExp(
  String.raw`^(?:jarvis[, ]+)?(?:tu peux |peux-tu |est-ce que tu peux )?(?:me )?(?:supprimer?|effacer?|renommer?|deplacer?|copier?|lis|lire)(?:[- ]moi)?\s+(?:(?:le|mon|ce) )?(?:fichier )?${FILE_NAME}(?![\p{L}\p{N}])`,
  'u',
);

/** « Supprime le fichier brouillon.txt du bureau », « lis-moi notes.txt » : l'équipe Fichiers, sans demander au cerveau. */
export function looksLikeFileOrder(prompt: string): boolean {
  const text = normalize(prompt.trim());
  return FILE_ORDER.test(text) && !looksLikeGoogleIntent(prompt);
}

/**
 * Demande qui concerne Gmail, l'agenda, Drive, Docs ou Sheets. Sert
 * uniquement à proposer les outils `google_*` au modèle pour ce tour : un
 * « cherche sur Google » reste une recherche web, « ouvre Chrome » reste une
 * application.
 */
export function looksLikeGoogleIntent(prompt: string): boolean {
  const text = withoutFileNames(normalize(prompt.trim()));
  if (!text.trim()) return false;
  return GOOGLE_VOCABULARY.some((pattern) => pattern.test(text));
}

/**
 * Un suivi (« envoie-le », « décale-le à 15 h ») garde les outils Google
 * si l'un des deux échanges précédents s'en est servi.
 */
export function recentlyUsedGoogleTools(conversation: ChatMessage[], userTurns = 2): boolean {
  let seenUsers = 0;
  for (let index = conversation.length - 1; index >= 0; index -= 1) {
    const message = conversation[index];
    if (!message) continue;
    if (message.role === 'user') {
      seenUsers += 1;
      if (seenUsers > userTurns) return false;
      continue;
    }
    if (message.toolCalls?.some((call) => isGoogleToolName(call.name))) return true;
    if (message.role === 'tool' && message.toolName && isGoogleToolName(message.toolName)) return true;
  }
  return false;
}
