import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlarmClock, Bell, Check, FolderOpen, ListTodo, NotebookPen, RotateCcw, Timer, Trash2, X } from 'lucide-react';
import type { PenseBeteAction, PenseBeteSnapshot } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirmButton';
import { Input, Select } from '@/components/ui/field';
import { cn } from '@/lib/utils';
import type { PenseBeteNote } from '../../../shared/ipc';

type Tab = 'listes' | 'rappels' | 'notes';
type Reminder = PenseBeteSnapshot['reminders'][number];

const TABS: Array<{ id: Tab; label: string; icon: typeof ListTodo }> = [
  { id: 'listes', label: 'Listes', icon: ListTodo },
  { id: 'rappels', label: 'Rappels', icon: Bell },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
];

/** Durées proposées pour décaler un rappel d'un clic. */
const POSTPONE_CHOICES: Array<{ label: string; ms: number }> = [
  { label: '+ 10 min', ms: 10 * 60_000 },
  { label: '+ 1 h', ms: 60 * 60_000 },
  { label: '+ 1 jour', ms: 24 * 60 * 60_000 },
];

/** Durées proposées pour lancer un minuteur d'un clic. */
const TIMER_CHOICES = [5, 10, 15, 30, 60];

function kindIcon(kind: Reminder['kind']) {
  return kind === 'minuteur' ? Timer : kind === 'reveil' ? AlarmClock : Bell;
}

/** « encore 9 min 12 s » pour un minuteur à l'écran. */
export function countdown(ms: number): string {
  if (ms <= 0) return 'maintenant';
  const total = Math.ceil(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `encore ${hours} h ${String(minutes).padStart(2, '0')}`;
  if (minutes > 0) return `encore ${minutes} min ${String(seconds).padStart(2, '0')} s`;
  return `encore ${seconds} s`;
}

/**
 * Bases du quotidien : les listes de choses à faire, les rappels / minuteurs / réveils et le carnet de
 * notes, visibles et modifiables à l'écran. Tout passe par les mêmes actions que la voix.
 */
export function PenseBetePanel({ compact = false }: { compact?: boolean }) {
  const [tab, setTab] = useState<Tab>('listes');
  const [snapshot, setSnapshot] = useState<PenseBeteSnapshot | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  /** Décalage entre l'horloge du PC (processus principal) et celle de la fenêtre : aucun en pratique, utile aux aperçus. */
  const [clock, setClock] = useState(() => Date.now());

  const refresh = useCallback((): void => {
    void window.jarvis.pensebete
      .get()
      .then(setSnapshot)
      .catch(() => setMessage({ ok: false, text: 'Je n’ai pas pu lire les listes, les rappels et les notes.' }));
  }, []);

  useEffect(() => {
    refresh();
    return window.jarvis.pensebete.onChanged(refresh);
  }, [refresh]);

  // Comptes à rebours : une fois par seconde, seulement sur l'onglet des rappels.
  useEffect(() => {
    if (tab !== 'rappels') return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [tab]);

  const act = useCallback(
    async (action: PenseBeteAction, quiet = false): Promise<boolean> => {
      try {
        const result = await window.jarvis.pensebete.act(action);
        if (!result.ok || !quiet) setMessage({ ok: result.ok, text: result.text.split('\n')[0] ?? result.text });
        refresh();
        return result.ok;
      } catch (error) {
        setMessage({ ok: false, text: error instanceof Error ? error.message : String(error) });
        return false;
      }
    },
    [refresh],
  );

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col gap-3 overflow-hidden', compact ? 'px-3 py-2' : 'px-5 py-4')}>
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Listes, rappels et notes">
        {TABS.map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? 'default' : 'ghost'}
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              setMessage(null);
            }}
          >
            <Icon className="size-3.5" />
            {label}
          </Button>
        ))}
      </div>

      {message ? (
        <p
          role="status"
          className={cn(
            'rounded-lg border px-3 py-2 text-xs',
            message.ok ? 'border-white/10 bg-white/5 text-slate-300' : 'border-rose-400/25 bg-rose-400/10 text-rose-100',
          )}
        >
          {message.text}
        </p>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {snapshot === null ? (
          <p className="py-6 text-sm text-slate-500">Chargement…</p>
        ) : tab === 'listes' ? (
          <ListsTab snapshot={snapshot} act={act} />
        ) : tab === 'rappels' ? (
          <RemindersTab snapshot={snapshot} act={act} now={clock} />
        ) : (
          <NotesTab snapshot={snapshot} act={act} />
        )}
      </div>
    </div>
  );
}

type Act = (action: PenseBeteAction, quiet?: boolean) => Promise<boolean>;

function ListsTab({ snapshot, act }: { snapshot: PenseBeteSnapshot; act: Act }) {
  const [listId, setListId] = useState<string>(snapshot.lists[0]?.id ?? '');
  const [text, setText] = useState('');
  const [newList, setNewList] = useState('');
  const [showPast, setShowPast] = useState(false);
  const list = snapshot.lists.find((other) => other.id === listId) ?? snapshot.lists[0];

  if (!list) return <p className="py-6 text-sm text-slate-500">Aucune liste.</p>;

  const add = (event: FormEvent): void => {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    void act({ type: 'task-add', texts: [value], list: list.name }, true);
  };

  const create = (event: FormEvent): void => {
    event.preventDefault();
    const name = newList.trim();
    if (!name) return;
    setNewList('');
    void act({ type: 'list-create', name }).then((ok) => {
      if (ok) void window.jarvis.pensebete.get().then((next) => setListId(next.lists.find((other) => other.name.toLowerCase() === name.toLowerCase())?.id ?? list.id));
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {snapshot.lists.map((other) => (
          <Button key={other.id} size="sm" variant={other.id === list.id ? 'subtle' : 'ghost'} onClick={() => setListId(other.id)}>
            {other.name}
            <span className="text-[11px] text-slate-500">{other.open.length}</span>
          </Button>
        ))}
        <form onSubmit={create} className="flex items-center gap-1.5">
          <Input
            value={newList}
            onChange={(event) => setNewList(event.target.value)}
            placeholder="Nouvelle liste…"
            aria-label="Nom d’une nouvelle liste"
            maxLength={40}
            className="h-8 w-36 text-[13px]"
          />
          {newList.trim() ? (
            <Button size="sm" type="submit">
              Créer
            </Button>
          ) : null}
        </form>
      </div>

      <form onSubmit={add} className="flex items-center gap-2">
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={`Ajouter à « ${list.name} »…`}
          aria-label={`Ajouter une chose à faire à la liste ${list.name}`}
          maxLength={200}
        />
        <Button type="submit" variant="default" disabled={!text.trim()}>
          Ajouter
        </Button>
      </form>

      {list.open.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">
          Rien à faire sur cette liste. À la voix : « ajoute acheter du pain à ma liste ».
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {list.open.map((item) => (
            <li key={item.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/6">
              <button
                type="button"
                className="no-drag flex size-5 shrink-0 items-center justify-center rounded border border-white/25 text-transparent hover:border-accent hover:text-accent"
                aria-label={`Cocher : ${item.text}`}
                onClick={() => void act({ type: 'task-check', query: item.text, list: list.name }, true)}
              >
                <Check className="size-3.5" />
              </button>
              <span className="min-w-0 flex-1 text-sm break-words text-slate-100 select-text">{item.text}</span>
              <button
                type="button"
                className="no-drag text-slate-500 opacity-0 group-hover:opacity-100 hover:text-rose-200 focus-visible:opacity-100"
                aria-label={`Retirer : ${item.text}`}
                onClick={() => void act({ type: 'task-delete', query: item.text, list: list.name }, true)}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {list.past.length > 0 ? (
        <div className="flex flex-col gap-1">
          <button type="button" className="no-drag self-start text-xs text-slate-500 hover:text-slate-300" onClick={() => setShowPast(!showPast)}>
            {showPast ? 'Cacher' : 'Voir'} ce qui est coché ou retiré ({list.past.length})
          </button>
          {showPast ? (
            <ul className="flex flex-col gap-1">
              {list.past.map((item) => (
                <li key={item.id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-slate-500">
                  <span className="min-w-0 flex-1 text-sm break-words line-through">{item.text}</span>
                  <span className="text-[11px]">{item.state === 'done' ? 'cochée' : 'retirée'}</span>
                  <Button size="sm" variant="ghost" onClick={() => void act({ type: 'task-uncheck', query: item.text, list: list.name }, true)}>
                    <RotateCcw className="size-3.5" />
                    Reprendre
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="flex justify-end pt-1">
        <ConfirmButton
          key={list.id}
          label={list.main ? 'Vider cette liste' : 'Supprimer cette liste'}
          confirmLabel={list.main ? 'Sûr ? Vider' : 'Sûr ? Supprimer'}
          onConfirm={() => void act({ type: 'list-delete', name: list.name, clear: list.main, confirmed: true })}
        />
      </div>
    </div>
  );
}

function RemindersTab({ snapshot, act, now }: { snapshot: PenseBeteSnapshot; act: Act; now: number }) {
  const [text, setText] = useState('');
  const [when, setWhen] = useState('');
  const live = snapshot.reminders.filter((reminder) => reminder.state === 'attente' || reminder.state === 'sonne');
  const past = snapshot.reminders.filter((reminder) => reminder.state === 'fini' || reminder.state === 'annule');
  // L'écran suit l'horloge du PC donnée avec la liste, avancée par celle de la fenêtre.
  const [base] = useState(() => ({ at: Date.now(), now: snapshot.now }));
  const current = base.now + (now - base.at);

  const create = (event: FormEvent): void => {
    event.preventDefault();
    const moment = when.trim();
    if (!moment) return;
    void act({ type: 'reminder-create', kind: 'rappel', when: moment, ...(text.trim() ? { text: text.trim() } : {}) }).then((ok) => {
      if (ok) {
        setText('');
        setWhen('');
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={create} className="flex flex-wrap items-center gap-2">
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Me rappeler de…"
          aria-label="Ce qu’il faut te rappeler"
          maxLength={200}
          className="min-w-40 flex-1"
        />
        <Input
          value={when}
          onChange={(event) => setWhen(event.target.value)}
          placeholder="demain à 8 h, dans 1 heure…"
          aria-label="Quand"
          maxLength={60}
          className="w-52"
        />
        <Button type="submit" variant="default" disabled={!when.trim()}>
          Créer
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Timer className="size-3.5" />
        Minuteur :
        {TIMER_CHOICES.map((minutes) => (
          <Button key={minutes} size="sm" variant="ghost" onClick={() => void act({ type: 'reminder-create', kind: 'minuteur', durationMs: minutes * 60_000 })}>
            {minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`}
          </Button>
        ))}
      </div>

      {live.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">
          Aucun rappel, minuteur ni réveil en attente. À la voix : « rappelle-moi dans une heure d’appeler le garage », « minuteur 10 minutes »,
          « réveille-moi à 7 h ».
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {live.map((reminder) => {
            const Icon = kindIcon(reminder.kind);
            const ringing = reminder.state === 'sonne';
            return (
              <li
                key={reminder.id}
                className={cn('flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2', ringing ? 'border-amber-300/40 bg-amber-300/10' : 'border-white/10 bg-white/5')}
              >
                <Icon className={cn('size-4 shrink-0', ringing ? 'text-amber-200' : 'text-slate-400')} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm break-words text-slate-100 select-text">{reminder.label}</p>
                  <p className="text-[11px] text-slate-500">
                    {ringing ? (reminder.missed ? 'Manqué pendant que le PC était éteint ou en veille' : 'A sonné, sans réponse') : countdown(reminder.dueAt - current)}
                  </p>
                </div>
                {ringing ? (
                  <Button size="sm" variant="default" onClick={() => void act({ type: 'reminder-ack', id: reminder.id }, true)}>
                    <Check className="size-3.5" />
                    C’est bon
                  </Button>
                ) : null}
                {POSTPONE_CHOICES.map((choice) => (
                  <Button key={choice.label} size="sm" variant="ghost" onClick={() => void act({ type: 'reminder-postpone', id: reminder.id, byMs: choice.ms })}>
                    {choice.label}
                  </Button>
                ))}
                {ringing ? null : (
                  <Button size="sm" variant="ghost" aria-label={`Annuler : ${reminder.label}`} onClick={() => void act({ type: 'reminder-cancel', id: reminder.id })}>
                    <X className="size-3.5" />
                    Annuler
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {past.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">Derniers passés</p>
          <ul className="flex flex-col gap-0.5">
            {past.map((reminder) => (
              <li key={reminder.id} className="flex items-center gap-2 px-2 py-0.5 text-xs text-slate-500">
                <span className="min-w-0 flex-1 break-words">{reminder.label}</span>
                <span>{reminder.state === 'annule' ? 'annulé' : reminder.missed ? 'manqué' : 'fait'}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-[11px] leading-snug text-slate-500">
        Un rappel sonne seulement si le PC est allumé et pas en veille. S’il était éteint à l’heure prévue, Jarvis te prévient au rallumage.
      </p>
    </div>
  );
}

function NotesTab({ snapshot, act }: { snapshot: PenseBeteSnapshot; act: Act }) {
  const [name, setName] = useState<string>(snapshot.notes[0]?.name ?? '');
  const [note, setNote] = useState<PenseBeteNote | null>(null);
  const [line, setLine] = useState('');
  const [newName, setNewName] = useState('');
  const chosen = snapshot.notes.find((other) => other.name === name) ?? snapshot.notes[0];
  const chosenName = chosen?.name ?? '';
  const stamp = chosen?.updatedAt ?? 0;

  useEffect(() => {
    let cancelled = false;
    if (!chosenName) {
      setNote(null);
      return;
    }
    void window.jarvis.pensebete.readNote(chosenName).then((loaded) => {
      if (!cancelled) setNote(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [chosenName, stamp]);

  const add = (event: FormEvent): void => {
    event.preventDefault();
    const value = line.trim();
    if (!value) return;
    const target = newName.trim() || chosenName;
    setLine('');
    void act({ type: 'note-write', text: value, ...(target ? { note: target } : {}) }, true).then((ok) => {
      if (ok && newName.trim()) {
        setName(newName.trim());
        setNewName('');
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {snapshot.notes.length > 0 ? (
          <Select value={chosenName} onChange={(event) => setName(event.target.value)} aria-label="Choisir une note" className="w-56">
            {snapshot.notes.map((other) => (
              <option key={other.name} value={other.name}>
                {other.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Input
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="Nouvelle note (nom)…"
          aria-label="Nom d’une nouvelle note"
          maxLength={60}
          className="h-9 w-48"
        />
        <Button size="sm" variant="ghost" onClick={() => void window.jarvis.pensebete.openNotesFolder()} title={snapshot.notesFolder}>
          <FolderOpen className="size-3.5" />
          Ouvrir le dossier
        </Button>
      </div>

      <form onSubmit={add} className="flex items-center gap-2">
        <Input
          value={line}
          onChange={(event) => setLine(event.target.value)}
          placeholder={newName.trim() ? `Écrire dans la nouvelle note « ${newName.trim()} »…` : chosenName ? `Ajouter à « ${chosenName} »…` : 'Écrire une note…'}
          aria-label="Texte à noter"
          maxLength={1000}
        />
        <Button type="submit" variant="default" disabled={!line.trim()}>
          Noter
        </Button>
      </form>

      {snapshot.notes.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">
          Aucune note pour l’instant. À la voix : « note que le filament ASA est rangé en bas », « ajoute à ma note rover : changer les roulements ».
        </p>
      ) : note ? (
        <div className="flex flex-col gap-2">
          <pre className="max-h-[45vh] overflow-y-auto rounded-lg border border-white/10 bg-black/25 px-3 py-2 font-sans text-sm break-words whitespace-pre-wrap text-slate-100 select-text">
            {note.content.trim() || 'Cette note est vide.'}
          </pre>
          <div className="flex justify-end">
            <ConfirmButton
              key={note.name}
              label="Mettre à la corbeille des notes"
              confirmLabel="Sûr ? Mettre à la corbeille"
              onConfirm={() => void act({ type: 'note-delete', note: note.name })}
            />
          </div>
        </div>
      ) : (
        <p className="py-3 text-sm text-slate-500">Chargement de la note…</p>
      )}

      <p className="text-[11px] leading-snug text-slate-500 select-text">
        Tes notes sont de vrais fichiers texte dans « {snapshot.notesFolder} ». Ce carnet est à part de ce que Jarvis retient sur toi.
      </p>
    </div>
  );
}
