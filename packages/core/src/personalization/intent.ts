export interface PersonalizationToolPlan {
  tool: string;
  args: Record<string, unknown>;
}

/**
 * Extrait une demande explicite de personnalisation. Renvoie `null` si la
 * phrase n'est pas une consigne de mémorisation / oubli / consultation —
 * pour ne jamais enregistrer une conversation entière par accident.
 */
export function extractPersonalizationIntent(prompt: string): PersonalizationToolPlan | null {
  const text = prompt.trim();
  if (!text) return null;

  if (
    /(?:efface|supprime|r[ée]initialise|vide)\s+(?:toute\s+)?(?:ta\s+|la\s+)?(?:personnalisation|m[ée]moire(?:\s+persistante)?)/i.test(
      text,
    )
  ) {
    return { tool: 'reset_jarvis_personalization', args: {} };
  }

  if (
    /(?:montre|affiche|liste)[- ]?(?:moi\s+)?(?:ta\s+|la\s+)?personnalisation/i.test(text) ||
    /personnalisation actuelle/i.test(text) ||
    /quelles?\s+(?:sont\s+)?mes\s+pr[ée]f[ée]rences/i.test(text) ||
    /qu['’]as-tu retenu/i.test(text)
  ) {
    return { tool: 'get_jarvis_personalization', args: {} };
  }

  const forget = text.match(
    /oublie\s+(?:ma\s+pr[ée]f[ée]rence\s+)?(?:sur\s+|concernant\s+|comment\s+)?(.+)/i,
  );
  if (forget?.[1]) {
    const target = forget[1].replace(/[.!?]+$/, '').trim();
    const mapped = mapForgetTarget(target);
    if (mapped) return { tool: 'forget_jarvis_personalization', args: mapped };
  }

  const callMe = text.match(/appelle[- ]moi\s+(.+)/i);
  if (callMe?.[1]) {
    return {
      tool: 'set_jarvis_personalization',
      args: {
        scope: 'user',
        key: 'preferredName',
        value: stripTrailingPunctuation(callMe[1]),
      },
    };
  }

  const be = text.match(/(?:(?:à|a)\s+partir\s+de\s+maintenant,?\s+)?sois\s+(.+)/i);
  if (
    be?.[1] &&
    /personnal|pr[ée]f[ée]rence|ton|style|direct|professionnel|courtes?|formel/i.test(text)
  ) {
    return {
      tool: 'set_jarvis_personalization',
      args: {
        scope: 'assistant',
        key: 'tone',
        value: stripTrailingPunctuation(be[1]),
      },
    };
  }

  const remember = text.match(/(?:retiens|m[ée]morise)\s+que\s+(.+)/i);
  if (remember?.[1]) {
    return {
      tool: 'add_jarvis_personalization_rule',
      args: { rule: stripTrailingPunctuation(remember[1]) },
    };
  }

  return null;
}

const CALLS_ME =
  /(?<!\p{L})(?:appelle[rsz]?[ -]moi|tu (?:peux |dois |vas |pourrais )?(?:m'appel(?:er|les?)|me nommes?)|de m'appeler)\s+(.+)$/u;
/** « Appelle-moi un taxi », « … demain à 8 h », « … quand c'est fini » : un coup de téléphone, un moment ou un service. */
const NOT_A_NAME =
  /^(?:un|une|le|la|les|l'|des|du|mon|ma|mes|ton|ta|tes|quand|dès|si|que|demain|après|avant|ce|cet|cette|dans|à|au|aux|vers|sur|pour|par|avec|chez|tout|tous|vite|plus|encore|maintenant|souvent|parfois|jamais|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|comment|pourquoi|\d+)(?!\p{L})/u;
const STOP_CALLING_ME = /(?<!\p{L})ne m'appelle[rs]? (?:plus|pas) (?!un |une |le |la |quand|demain|ce |à |avant |après )\p{L}/u;
const NEW_RULE =
  /(?<!\p{L})(?:ajoutes?|rajoutes?|mets|crées?|enregistres?|note|retiens)[ -]?(?:toi |moi )?(?:une |cette |la |ta )?(?:nouvelle |petite )?(?:règle|consigne|préférence)(?: (?:pour toi|de réponse|personnelle))?\s*(?::|,|(?:que tu|comme quoi|tu|réponds|sois|parle|appelle|dis|évite|ne|n'|utilise|tutoie|vouvoie|arrête|fais)(?!\p{L}))|(?<!\p{L})nouvelle (?:règle|consigne)\s*[:,]/u;
/** Une façon de répondre, dite pour la suite. */
const FROM_NOW_ON =
  /^(?:jarvis[, ]+)?(?:(?:à partir de maintenant|désormais|dorénavant)[, ]+(?:tu (?:me )?|)(?:réponds?|tutoies?|vouvoies?|parles?|sois|appelles?|dis|utilises?)|(?:tutoie|vouvoie)-moi|réponds(?:-moi)? toujours)(?!\p{L})/u;
const QUESTION = /^(?:pourquoi|comment|est-ce que tu m'appelles|qui|quand)(?!\p{L})/u;

/**
 * « J'aimerais que tu m'appelles chef », « ajoute une règle : réponds toujours en deux phrases »,
 * « tutoie-moi » : une préférence à garder, pour l'équipe Mémoire. Mesuré le 24 décembre 2026 : ces
 * phrases partaient à l'équipe Conversation, qui répondait « c'est noté » sans rien noter. Sert
 * seulement à choisir l'équipe : le modèle lit la demande et appelle l'outil.
 */
export function looksLikePreferenceIntent(prompt: string): boolean {
  const text = prompt.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  if (!text || QUESTION.test(text)) return false;
  if (NEW_RULE.test(text) || STOP_CALLING_ME.test(text) || FROM_NOW_ON.test(text)) return true;
  const name = CALLS_ME.exec(text)?.[1]?.replace(/(?: s'il te plaît| stp| maintenant| désormais| à partir de maintenant)?[\s.!?]*$/u, '');
  return Boolean(name) && !NOT_A_NAME.test(name!) && name!.split(' ').length <= 4 && !/\d/.test(name!);
}

function mapForgetTarget(target: string): { scope: 'assistant' | 'user'; key: string } | null {
  const normalized = target.toLowerCase();
  if (/ton|style|personnalit/.test(normalized)) return { scope: 'assistant', key: 'tone' };
  if (/appel|pr[ée]nom|nom/.test(normalized)) return { scope: 'user', key: 'preferredName' };
  if (!target.trim()) return null;
  return { scope: 'user', key: target.trim().slice(0, 80) };
}

function stripTrailingPunctuation(value: string): string {
  return value.replace(/[.!?]+$/, '').trim();
}
