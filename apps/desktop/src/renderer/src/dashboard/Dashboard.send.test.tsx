import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Composer } from '@/components/Composer';
import { UnifiedJarvisChat } from '@/components/UnifiedJarvisChat';
import { Dashboard } from './Dashboard';

// Ce que la zone de saisie envoie doit arriver entier à la session, dans les deux fenêtres.
let envoyer: Parameters<typeof Composer>[0]['onSend'];
vi.mock('@/components/Composer', () => ({
  Composer: (props: Parameters<typeof Composer>[0]) => {
    envoyer = props.onSend;
    return null;
  },
}));

const photo = { name: 'ticket.jpg', mime: 'image/jpeg', dataBase64: 'AAAA' };
const film = { nom: 'clip.mp4', images: [] } as never;
const voice = { state: 'sleeping', level: 0, mic: { phase: 'open', muted: false, opens: 0, inputs: [], timings: {} } } as never;
const send = vi.fn();
const chat = { items: [], busy: false, waiting: null, confirmation: null, conversationId: null, send, cancel: vi.fn(), respond: vi.fn() } as never;
const rien = (): void => undefined;

const fenetres = {
  grande: (): void => {
    renderToStaticMarkup(
      <Dashboard
        view="chat"
        setView={rien}
        settings={null}
        status={null}
        tools={[]}
        booting={false}
        bootError={null}
        chat={chat}
        voice={voice}
        onSaved={rien}
        onOpenConversation={rien}
        onNew={rien}
        onAnalyzeMachine={rien}
        onOpenDeveloper={rien}
        pendingDevVoice={null}
        onPendingDevVoiceConsumed={rien}
      />,
    );
  },
  // La petite fenêtre passe la discussion telle quelle (App.tsx).
  petite: (): void => {
    renderToStaticMarkup(
      <UnifiedJarvisChat settings={null} voice={voice} onSaved={rien} chat={chat} compact booting={false} bootError={null} />,
    );
  },
};

describe.each(Object.entries(fenetres))('envoi depuis la %s fenêtre', (_nom, afficher) => {
  beforeEach(() => {
    send.mockClear();
    afficher();
  });

  it('la photo jointe part avec la phrase', () => {
    envoyer('range ce ticket', [photo]);
    expect(send).toHaveBeenCalledWith('range ce ticket', 'text', { attachments: [photo] });
  });

  it('la vidéo jointe part avec la phrase', () => {
    envoyer('que vois-tu ?', [], film);
    expect(send).toHaveBeenCalledWith('que vois-tu ?', 'text', { video: film });
  });
});
