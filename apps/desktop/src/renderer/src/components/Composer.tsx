import { ArrowUp, ImagePlus, Square, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { setComposerDraftTarget } from '@/lib/composerDraft';
import { photoPourLesYeux, QUESTION_PAR_DEFAUT, QUESTION_VIDEO_PAR_DEFAUT, type VideoJointe } from '@jarvis/core';
import { prendreFichiers } from '@/lib/fichiersChoisis';
import { reduirePourLesYeux } from '@/components/yeux/reduire';
import { estVideo, lireVideoPourLesYeux, type VideoLue } from '@/components/yeux/videoYeux';
import type { ChatAttachmentInput } from '../../../shared/ipc';

/** Photo choisie, pas encore envoyée : octets en base64 pour le processus principal, aperçu pour l'écran. */
export interface PendingAttachment extends ChatAttachmentInput {
  id: string;
  previewUrl: string;
  size: number;
}

interface ComposerProps {
  busy: boolean;
  /** Nouvelle d'attente du tour en cours (« Je charge Qwen 4… ») ; absente : « Jarvis réfléchit… ». */
  waiting?: string | null;
  onSend: (text: string, attachments: ChatAttachmentInput[], video?: VideoJointe) => void;
  onCancel: () => void;
}

const MAX_HEIGHT = 140;
const MAX_ATTACHMENTS = 3;
const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];

export function Composer({ busy, waiting, onSend, onCancel }: ComposerProps) {
  const [value, setValue] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Les yeux sont allumés : une photo avec une question est regardée. */
  const [yeux, setYeux] = useState(false);
  /** Une vidéo jointe, déjà lue par la fenêtre ; `lecture` : elle est en train de l'être. */
  const [video, setVideo] = useState<VideoLue | null>(null);
  const [lecture, setLecture] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const node = textarea.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, MAX_HEIGHT)}px`;
  }, [value]);

  useEffect(() => {
    // Nuée : un outil ouvert à côté de la discussion garde le clavier quand la fenêtre revient devant.
    const focus = (): void => {
      if (!document.activeElement?.closest('[data-nuee-volet]')) textarea.current?.focus();
    };
    focus();
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
  }, []);

  // 5.0.64 : une carte « à compléter » pose son texte ici, curseur à la fin.
  useEffect(() => {
    setComposerDraftTarget((text) => {
      setValue(text);
      const node = textarea.current;
      if (!node) return;
      node.focus();
      window.requestAnimationFrame(() => node.setSelectionRange(text.length, text.length));
    });
    return () => setComposerDraftTarget(null);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const canSend = !lecture && (value.trim().length > 0 || attachments.length > 0 || video !== null);

  const submit = (): void => {
    if (busy || !canSend) return;
    if (video) {
      setValue('');
      setVideo(null);
      onSend(value.trim() || QUESTION_VIDEO_PAR_DEFAUT, [], video.video);
      return;
    }
    const text = value.trim() || (attachments.length ? (yeux ? QUESTION_PAR_DEFAUT : 'Voici une photo.') : '');
    const photos = attachments.map(({ name, mime, dataBase64 }) => ({ name, mime, dataBase64 }));
    setValue('');
    setAttachments([]);
    // Pour Imager, la photo part telle quelle.
    if (yeux && photos.length && photoPourLesYeux(text)) void Promise.all(photos.map(reduirePourLesYeux)).then((prets) => onSend(text, prets));
    else onSend(text, photos);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const joindreVideo = async (film: File, autres: boolean): Promise<void> => {
    if (autres || video || lecture) return setNotice('Une vidéo se joint seule, une à la fois.');
    setLecture(true);
    try {
      setVideo(await lireVideoPourLesYeux(film, setNotice));
      setNotice(null);
    } catch (error) {
      setNotice(`Je n’ai pas pu lire « ${film.name} » : ${error instanceof Error ? error.message : String(error)}.`);
    } finally {
      setLecture(false);
    }
  };

  const addFiles = async (files: FileList | File[]): Promise<void> => {
    // Copiée avant toute attente : la liste du navigateur se vide avec le champ.
    let list = Array.from(files);
    const allumes = await window.jarvis.yeux.actif().catch(() => false);
    setYeux(allumes);
    const film = list.find(estVideo);
    if (film && allumes) return joindreVideo(film, list.length > 1 || attachments.length > 0);
    if (film) {
      // Yeux coupés : les photos du lot se joignent comme avant.
      setNotice('Pour que je regarde une vidéo, allume « Les yeux » dans les réglages.');
      list = list.filter((file) => !estVideo(file));
    }
    if (video || lecture) return setNotice('Une vidéo se joint seule, sans photo.');
    const next: PendingAttachment[] = [];
    for (const file of list) {
      if (attachments.length + next.length >= MAX_ATTACHMENTS) {
        setNotice(`Au plus ${MAX_ATTACHMENTS} photos par message.`);
        break;
      }
      if (!ACCEPTED.includes(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
        setNotice(`« ${file.name} » n’est pas une image (PNG, JPEG ou WebP).`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setNotice(`« ${file.name} » dépasse 20 Mo.`);
        continue;
      }
      const dataUrl = await readAsDataUrl(file);
      const comma = dataUrl.indexOf(',');
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        mime: file.type || 'image/jpeg',
        dataBase64: dataUrl.slice(comma + 1),
        previewUrl: dataUrl,
        size: file.size,
      });
    }
    if (next.length) setAttachments((current) => [...current, ...next]);
  };

  const onPick = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = prendreFichiers(event.target);
    if (files.length) void addFiles(files);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    if (event.dataTransfer.files?.length) void addFiles(event.dataTransfer.files);
  };

  return (
    <div className="no-drag composer-wrap">
      {attachments.length ? (
        <div className="mb-2 flex flex-wrap gap-2">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] py-1 pr-1 pl-1 text-xs text-slate-200"
            >
              <img src={attachment.previewUrl} alt="" className="size-9 rounded-md object-cover" />
              <span className="max-w-[160px] truncate">{attachment.name}</span>
              <button
                type="button"
                className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100"
                onClick={() => setAttachments((current) => current.filter((item) => item.id !== attachment.id))}
                title="Retirer cette photo"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {video ? (
        <div className="mb-2 flex w-fit items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] p-1 text-xs text-slate-200">
          <img src={`data:image/jpeg;base64,${video.apercuBase64}`} alt="" className="size-9 rounded-md object-cover" />
          <span className="max-w-[160px] truncate">{video.video.nom}</span>
          <button type="button" className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100" onClick={() => setVideo(null)} title="Retirer cette vidéo">
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}
      <div
        className={`composer-box${dragging ? ' ring-1 ring-cyan-300/60' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <Sparkles className="composer-spark" />
        <textarea
          ref={textarea}
          rows={1}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={video ? 'Ta question sur cette vidéo' : attachments.length ? yeux ? 'Ta question sur cette photo (ou « fais-en un sticker »)' : 'Que faire avec cette photo ? (ex. « fais-en un sticker »)' : 'Demande quelque chose à Jarvis…'}
        />
        <div className="composer-meta">
          <span>{notice ?? 'Entrée pour envoyer · Maj + Entrée pour une nouvelle ligne · glisse une photo ici'}</span>
          {busy ? <span className="composer-thinking">{waiting ?? 'Jarvis réfléchit…'}</span> : null}
        </div>
        <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,video/x-matroska" multiple hidden onChange={onPick} />
        <Button
          variant="subtle"
          size="icon"
          onClick={() => fileInput.current?.click()}
          disabled={busy || lecture || attachments.length >= MAX_ATTACHMENTS}
          title="Joindre une photo ou une vidéo"
        >
          <ImagePlus className="size-4" />
        </Button>
        {busy ? (
          <Button variant="subtle" size="icon" onClick={onCancel} title="Interrompre">
            <Square className="size-3.5 fill-current" />
          </Button>
        ) : (
          <Button variant="default" size="icon" onClick={submit} disabled={!canSend} title="Envoyer (Entrée)">
            <ArrowUp className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}
