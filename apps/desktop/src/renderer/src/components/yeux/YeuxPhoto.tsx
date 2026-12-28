import { useEffect, useState } from 'react';
import { heurePhoto, type PhotoDiscussion } from '@jarvis/core';

/** La photo montrée à Jarvis, demandée au processus principal par sa référence : elle n'existe qu'en mémoire (30 minutes). */
export function YeuxPhoto({ photo }: { photo: PhotoDiscussion }) {
  const [src, setSrc] = useState<string | null>(null);
  const [absente, setAbsente] = useState(false);

  useEffect(() => {
    let fini = false;
    let url = '';
    void window.jarvis.yeux
      .photo(photo.photoId)
      .then((r) => {
        if (fini) return;
        if (!r.ok) return setAbsente(true);
        url = URL.createObjectURL(new Blob([new Uint8Array(r.data)], { type: r.type }));
        setSrc(url);
      })
      .catch(() => setAbsente(true));
    return () => {
      fini = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo.photoId]);

  return (
    <figure className="mb-1.5 max-w-[260px]">
      {src ? <img src={src} alt="Photo montrée à Jarvis" className="block w-full rounded-lg" /> : null}
      <figcaption className="mt-0.5 text-[10px] opacity-60">
        {photo.camera}, {heurePhoto(photo.prisA)}
        {absente ? ' · effacée, elle n’est gardée que 30 minutes' : ''}
      </figcaption>
    </figure>
  );
}
