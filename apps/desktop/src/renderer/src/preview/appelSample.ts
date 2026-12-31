import type { useChat } from '@/hooks/useChat';
import type { UseVoiceResult } from '@/voice/useVoice';
import { voixSortante } from '@/voice/voixSortante';

/** L'appel (carte 18b) dans l'aperçu : `?scene=appel-attend`, `-ecoute`, `-reflechit`, `-parle`, `-carte`, `-coupe`. Rien n'est entendu ni dit. */
const debut = Date.now() - 134_000;
let mots = false;

export function apercuAppel(scene: string | null, voice: UseVoiceResult, chat: ReturnType<typeof useChat>): { voice: UseVoiceResult; chat: ReturnType<typeof useChat> } {
  const vue = scene?.startsWith('appel-') ? scene.slice(6) : null;
  if (!vue) return { voice, chat };
  if (vue === 'parle' && !mots) {
    mots = true;
    window.setInterval(() => voixSortante.motDit(), 260);
  }
  const travaille = vue === 'reflechit' || vue === 'carte';
  return {
    voice: {
      ...voice,
      state: 'listening',
      inVoiceConversation: true,
      entend: vue === 'ecoute',
      level: vue === 'ecoute' ? 0.14 : 0.002,
      liveTranscript: vue === 'ecoute' ? 'Et si je la voulais plus large, disons 10 cm ?' : '',
      speakingText: vue === 'parle' ? '10 cm, ça tient. Compte 20 minutes de plus.' : null,
      appel: { depuis: debut, coupe: vue === 'coupe' },
    },
    chat: {
      ...chat,
      busy: travaille,
      items: travaille
        ? [
            ...chat.items,
            { kind: 'user', id: 'a1', text: 'Et si je la voulais plus large, disons 10 cm ?' },
            { kind: 'route', id: 'a2', label: 'Atelier 3D', model: '', how: 'cerveau' },
            { kind: 'tool', id: 'a3', name: 'atelier', status: 'running', content: '', summary: 'Je reprends la pièce et je refais le contrôle.' },
          ]
        : chat.items,
      confirmation: vue === 'carte' ? { requestId: 'a4', toolName: 'imprimante_lancer', details: 'Lancer l’impression ? Boîte, 2 h 10, 38 g de fil. Le plateau doit être vide.', command: 'boite-v2.gcode' } : chat.confirmation,
    },
  };
}
