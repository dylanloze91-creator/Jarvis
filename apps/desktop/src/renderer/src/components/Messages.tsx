import { AlertTriangle, BellRing, Brain, Check, Compass, ImageIcon, ImagePlus, Megaphone, MicOff, ShieldOff, Wrench } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { splitSourcesFooterForDisplay } from '@jarvis/core';
import type { ChatItem } from '@/hooks/useChat';
import { ChatMissionBlock } from '@/components/chat/ChatMissionBlock';
import { PlanSteps } from '@/components/PlanSteps';
import { SourcesLine } from '@/components/SourcesLine';
import { toolLabel } from '@/lib/toolLabels';
import { AtelierDiscussion } from './atelier/AtelierDiscussion';
import { YeuxPhoto } from './yeux/YeuxPhoto';
import { cn } from '@/lib/utils';

export function Messages({
  items,
  scrollParentRef,
  onSend,
  busy = false,
  onFalse,
}: {
  items: ChatItem[];
  /** Conteneur unique de discussion (évite un second panneau défilant). */
  scrollParentRef?: RefObject<HTMLElement | null>;
  /** Envoi d'un message depuis une carte (bouton « Envoyer à Imager »). Absent : le bouton n'est pas montré. */
  onSend?: (text: string) => void;
  /** Jarvis répond : un message envoyé maintenant serait perdu. */
  busy?: boolean;
  /** Carte 11b — « C'était faux » sous une réponse ; `rank` : combien de réponses au même texte la suivent. Absent : pas de bouton. */
  onFalse?: (answer: string, rank: number) => Promise<{ ok: boolean; text: string }>;
}) {
  const bottom = useRef<HTMLDivElement>(null);
  const prevLength = useRef(items.length);

  useEffect(() => {
    if (items.length <= prevLength.current) {
      prevLength.current = items.length;
      return;
    }
    prevLength.current = items.length;
    const parent = scrollParentRef?.current;
    if (parent) {
      parent.scrollTo({ top: parent.scrollHeight, behavior: 'smooth' });
      return;
    }
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [items.length, scrollParentRef]);

  return (
    <div className="messages-list">
      {items.map((item, index) => (
        <Item key={item.id} item={item} onSend={onSend} busy={busy} onFalse={onFalse && ((answer) => onFalse(answer, items.slice(index + 1).filter((next) => next.kind === 'assistant' && next.text.trim() === answer.trim()).length))} />
      ))}
      <div ref={bottom} />
    </div>
  );
}

/** Discret : visible au survol, au clavier, et une fois noté. */
function FalseButton({ text, onFalse }: { text: string; onFalse: (answer: string) => Promise<{ ok: boolean; text: string }> }) {
  const [said, setSaid] = useState('');
  if (said) return <p className="mt-1 text-[11px] text-slate-400" role="status">{said}</p>;
  return (
    <button
      type="button"
      className="mt-1 text-[11px] text-slate-500 opacity-0 transition-opacity hover:text-slate-200 focus-visible:opacity-100 group-hover:opacity-100"
      title="Jarvis le note dans son journal des ratés, sur ce PC."
      onClick={() => void onFalse(text).then((result) => setSaid(result.text), () => setSaid('Je n’ai pas réussi à le noter.'))}
    >
      C’était faux
    </button>
  );
}

function Item({ item, onSend, busy, onFalse }: { item: ChatItem; onSend?: (text: string) => void; busy: boolean; onFalse?: (answer: string) => Promise<{ ok: boolean; text: string }> }) {
  if (item.kind === 'imager_offer') {
    if (!onSend) return null;
    return (
      <div className="tool-row">
        <button
          type="button"
          className="tool-chip hover:bg-white/15"
          title="Le cerveau a répondu sans passer par Jarvis Imager. Ce bouton envoie ta demande telle quelle à Imager, sans modèle de langage."
          onClick={() => onSend(`/image ${item.text}`)}
        >
          <ImagePlus className="size-3.5 text-cyan-300" />
          <span>Envoyer à Imager</span>
          <span className="tool-status">sans le cerveau</span>
        </button>
      </div>
    );
  }

  if (item.kind === 'user') {
    const row = (
      <div className="message-row user-row">
        <div className="user-bubble">
          {item.yeux ? <YeuxPhoto photo={item.yeux} /> : null}
          {item.attachments?.length ? (
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              {item.attachments.map((attachment) => (
                <button
                  key={attachment.path}
                  type="button"
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] hover:bg-white/20"
                  title={`Ouvrir ${attachment.path}`}
                  onClick={() => void window.jarvis.images.open(attachment.path)}
                >
                  <ImageIcon className="size-3" />
                  <span className="max-w-[180px] truncate">{attachment.name}</span>
                </button>
              ))}
            </div>
          ) : null}
          {item.from ? <div className="mb-0.5 text-[10px] opacity-60">{item.from}</div> : null}
          {item.text}
        </div>
      </div>
    );
    if (!item.plan) return row;
    return (
      <>
        {row}
        <PlanSteps plan={item.plan} />
      </>
    );
  }

  if (item.kind === 'assistant') {
    return (
      <div className="assistant-row group">
        <div className="assistant-avatar">J</div>
        <div className="markdown assistant-copy">
          <AssistantMarkdown text={item.text} />
          {item.streaming ? <span className="stream-caret" /> : null}
          {!item.streaming ? <SourcesLine text={item.text} /> : null}
          {!item.streaming && !busy && onFalse ? <FalseButton text={item.text} onFalse={onFalse} /> : null}
        </div>
      </div>
    );
  }

  if (item.kind === 'error') {
    return (
      <div className="error-card">
        <AlertTriangle className="size-4 shrink-0" />
        <span>{item.text}</span>
      </div>
    );
  }

  if (item.kind === 'route') {
    return <RouteItem item={item} />;
  }

  if (item.kind === 'atelier') {
    return <AtelierDiscussion etat={item.etat} {...(onSend ? { onSend } : {})} />;
  }

  if (item.kind === 'chat_mission') {
    return (
      <div className="assistant-row">
        <div className="assistant-avatar">J</div>
        <div className="assistant-copy max-w-[640px]">
          <ChatMissionBlock messageId={item.id} envelope={item.envelope} busy={false} />
        </div>
      </div>
    );
  }

  if (item.kind === 'ignored') {
    return (
      <div className="tool-row">
        <span
          className="tool-chip opacity-70"
          title="Phrase dite sans « Jarvis » pendant la discussion, jugée adressée à quelqu’un d’autre : pas de réponse. Redis « Jarvis » pour reprendre."
        >
          <MicOff className="size-3.5 text-slate-400" />
          <span className="max-w-[440px] truncate">Pas pour Jarvis : « {item.text} »</span>
          <span className="tool-status">écoute fermée</span>
        </span>
      </div>
    );
  }

  if (item.kind === 'reminder') return item.news ? <NewsItem item={item} busy={busy} {...(onSend ? { onSend } : {})} /> : <ReminderItem item={item} />;
  if (item.kind === 'retained') return <RetainedNotice item={item} />;

  return <ToolItem item={item} />;
}

/** Lot 5b — Jarvis vient de retenir quelque chose tout seul : discret, et repris d'un clic. */
function RetainedNotice({ item }: { item: Extract<ChatItem, { kind: 'retained' }> }) {
  const [said, setSaid] = useState<string | null>(null);
  const what = item.facts.map((fact) => fact.content).join(' ; ');
  return (
    <div className="tool-row">
      <span className="tool-chip" title={`${what}. Tout se voit et se corrige dans Réglages → Moi → Ce que Jarvis sait de moi.`}>
        <Brain className="size-3.5 text-cyan-300" />
        <span className="max-w-[440px] truncate">{said ?? `Retenu : ${what}`}</span>
      </span>
      {said ? null : (
        <button
          type="button"
          className="tool-chip hover:bg-white/15"
          onClick={() => {
            void Promise.all(item.facts.map((fact) => window.jarvis.memory.act({ type: 'forget', id: fact.id }))).then((results) => {
              setSaid(results.find((result) => !result.ok)?.text ?? 'C’est oublié.');
            });
          }}
        >
          Oublie ça
        </button>
      )}
    </div>
  );
}

/** Lot 6 — une nouvelle de Jarvis (« L'impression est finie »). Une question se répond d'un clic, ou en parlant. */
export function NewsItem({ item, onSend, busy }: { item: Extract<ChatItem, { kind: 'reminder' }>; busy: boolean; onSend?: (text: string) => void }) {
  const [answered, setAnswered] = useState<'non' | 'oui' | 'trop tard'>('non');
  const answers = (
    <>
      {item.news === 'question' && onSend && answered === 'non'
        ? ['Oui', 'Non'].map((reply) => (
            <button
              key={reply}
              type="button"
              className="tool-chip hover:bg-white/15"
              disabled={busy}
              onClick={() => {
                setAnswered('oui');
                // La question a pu tomber : un « Oui » tout seul répondrait à autre chose.
                void window.jarvis.initiative
                  .claim(item.reminderId)
                  .catch(() => false)
                  .then((open) => (open ? onSend(reply) : setAnswered('trop tard')));
              }}
            >
              {reply}
            </button>
          ))
        : null}
      {answered === 'trop tard' ? <span className="tool-status">cette question n’attend plus de réponse</span> : null}
    </>
  );
  // Plusieurs lignes (le point de la semaine) : comme une réponse, une ligne par valeur et des liens courts.
  if (item.text.includes('\n')) {
    return (
      <div className="assistant-row" title="Ce que Jarvis annonce se règle dans Réglages → Parler → Initiative.">
        <div className="assistant-avatar">
          <Megaphone className="size-3.5" />
        </div>
        <div className="markdown assistant-copy min-w-0 [overflow-wrap:anywhere]">
          <AssistantMarkdown text={item.text} />
          <div className="tool-row">{answers}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="tool-row">
      <span className="tool-chip" title={`${item.text} Ce que Jarvis annonce se règle dans Réglages → Parler → Initiative.`}>
        <Megaphone className="size-3.5 text-cyan-300" />
        <span className="max-w-[440px] whitespace-normal">{item.text}</span>
        <span className="tool-status">{item.title.toLowerCase()}</span>
      </span>
      {answers}
    </div>
  );
}

/** Un rappel, un minuteur ou un réveil qui vient de sonner. « C'est vu » le range et arrête les répétitions. */
function ReminderItem({ item }: { item: Extract<ChatItem, { kind: 'reminder' }> }) {
  const [seen, setSeen] = useState(false);
  return (
    <div className="tool-row">
      <span className="tool-chip" title={item.missed ? 'L’heure est passée pendant que le PC était éteint ou en veille.' : 'Dis « stop » ou « c’est bon » pour l’arrêter, ou « rappelle-moi dans 10 minutes » pour le décaler.'}>
        <BellRing className={cn('size-3.5', item.missed ? 'text-amber-300' : 'text-cyan-300')} />
        <span className="max-w-[440px] truncate">{item.text}</span>
        <span className="tool-status">{item.missed ? 'manqué' : item.title.toLowerCase()}</span>
      </span>
      {!seen && !item.missed ? (
        <button
          type="button"
          className="tool-chip hover:bg-white/15"
          onClick={() => {
            setSeen(true);
            void window.jarvis.pensebete.act({ type: 'reminder-ack', id: item.reminderId });
          }}
        >
          C’est vu
        </button>
      ) : null}
    </div>
  );
}

/**
 * Module images : un chemin de fichier du dossier des images (`C:\…\Jarvis_images\…\x.png`)
 * devient un lien qui ouvre le fichier dans la visionneuse, par le processus principal.
 */
const IMAGE_PATH_PATTERN = /(?<![\w(])([A-Za-z]:\\[^\s"'()<>*?|]+?\.(?:png|jpe?g|webp|txt))(?![\w\\])/g;
const FILE_LINK_PREFIX = 'jarvis-file:';

export function linkifyImagePaths(text: string): string {
  return text.replace(IMAGE_PATH_PATTERN, (path) => {
    const name = path.slice(path.lastIndexOf('\\') + 1);
    return `[${name}](${FILE_LINK_PREFIX}${encodeURIComponent(path)})`;
  });
}

const MARKDOWN_COMPONENTS: Components = {
  a: ({ href, children, ...rest }) => {
    if (href?.startsWith(FILE_LINK_PREFIX)) {
      const path = decodeURIComponent(href.slice(FILE_LINK_PREFIX.length));
      const open = (event: MouseEvent<HTMLAnchorElement>): void => {
        event.preventDefault();
        void window.jarvis.images.open(path);
      };
      return (
        <a href={href} title={`Ouvrir ${path}`} onClick={open} className="inline-flex items-center gap-1 underline decoration-cyan-300/50">
          <ImageIcon className="inline size-3.5" />
          {children}
        </a>
      );
    }
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
};

function AssistantMarkdown({ text }: { text: string }) {
  const { body } = splitSourcesFooterForDisplay(text);
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
      {linkifyImagePaths(body)}
    </Markdown>
  );
}

const ROUTE_HOW: Record<Extract<ChatItem, { kind: 'route' }>['how'], string> = {
  calcul: 'calcul exact',
  express: 'express',
  ordre: 'ordre direct',
  cerveau: 'choisi par le cerveau',
  trieur: 'choisi par le trieur',
  'mission-directe': 'mission directe',
  direct: 'Imager direct, sans modèle',
  changement: 'demande passée',
};

function RouteItem({ item }: { item: Extract<ChatItem, { kind: 'route' }> }) {
  const validation = item.validation;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saved, setSaved] = useState<'confirme' | 'corrige' | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = (chosenTeam: string): void => {
    if (!validation || saved || busy) return;
    setBusy(true);
    void window.jarvis.orchestra
      .validateTeam({
        phrase: validation.phrase,
        context: validation.context,
        proposedTeam: validation.proposedTeam,
        chosenTeam,
        path: validation.path,
      })
      .then((result) => {
        if (result.ok) {
          setSaved(chosenTeam === validation.proposedTeam ? 'confirme' : 'corrige');
          setPickerOpen(false);
        }
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="tool-row route-validation-row">
      <span className="tool-chip" title={`Chef d’orchestre : l’équipe qui a répondu. Détail : ${item.model}`}>
        <Compass className="size-3.5 text-cyan-300" />
        <span className="max-w-[440px] truncate">
          {item.label}
        </span>
        <span className="tool-status">
          {item.how === 'changement' && item.from ? `demande passée par ${item.from}` : ROUTE_HOW[item.how]}
        </span>
      </span>
      {validation && !saved ? (
        pickerOpen ? (
          <span className="route-team-picker" role="group" aria-label="Choisir l’équipe">
            {validation.teams.map((team) => (
              <button
                key={team.id}
                type="button"
                className="route-team-option"
                disabled={busy}
                onClick={() => submit(team.id)}
              >
                {team.label}
              </button>
            ))}
            <button type="button" className="route-val-btn ghost" disabled={busy} onClick={() => setPickerOpen(false)}>
              Annuler
            </button>
          </span>
        ) : (
          <span className="route-validation-actions">
            <button
              type="button"
              className="route-val-btn"
              disabled={busy}
              title="Confirmer cette équipe"
              aria-label="Confirmer l’équipe"
              onClick={() => submit(validation.proposedTeam)}
            >
              ✓
            </button>
            <button type="button" className="route-val-btn" disabled={busy} onClick={() => setPickerOpen(true)}>
              Changer
            </button>
          </span>
        )
      ) : null}
      {saved ? (
        <span className="route-validation-done">{saved === 'confirme' ? 'Équipe validée' : 'Équipe corrigée'}</span>
      ) : null}
    </div>
  );
}

function ToolItem({ item }: { item: Extract<ChatItem, { kind: 'tool' }> }) {
  const [open, setOpen] = useState(false);
  const denied = item.status === 'denied';
  const failed = item.status === 'error';

  return (
    <div className="tool-row">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={item.content.length === 0 && !item.progress}
        className={cn('tool-chip', denied && 'denied', failed && 'failed')}
        title={toolTooltip(item)}
      >
        {denied ? (
          <ShieldOff className="size-3.5" />
        ) : item.status === 'ok' ? (
          <Check className="size-3.5 text-cyan-300" />
        ) : (
          <Wrench className={cn('size-3.5', item.status === 'running' && 'animate-pulse')} />
        )}
        <span className="max-w-[440px] truncate">{toolTitle(item)}</span>
        <span className="tool-status">{statusLabel(item.status)}</span>
      </button>
      {open && item.content ? <pre className="tool-detail">{item.content}</pre> : null}
    </div>
  );
}

function toolTitle(item: Extract<ChatItem, { kind: 'tool' }>): string {
  if (item.status === 'running' && item.progress) return item.progress;
  if (item.summary) return item.summary;
  return toolLabel(item.name);
}

/** Infobulle : libellé, nom technique, et ce que montre le clic. */
function toolTooltip(item: Extract<ChatItem, { kind: 'tool' }>): string {
  const head = `${toolLabel(item.name)} (${item.name})`;
  if (item.content.length > 0) return `${head} — cliquer pour voir le détail`;
  return head;
}

function statusLabel(status: Extract<ChatItem, { kind: 'tool' }>['status']): string {
  switch (status) {
    case 'running':
      return 'en cours';
    case 'ok':
      return 'terminé';
    case 'error':
      return 'échec';
    case 'denied':
      return 'refusé';
  }
}
