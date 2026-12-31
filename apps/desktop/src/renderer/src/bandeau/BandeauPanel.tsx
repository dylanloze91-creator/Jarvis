import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Brush, EyeOff, FolderOpen, ImageUp, Move, Save, Undo2 } from 'lucide-react';
import { bordDuBandeau, coinsImpossibles, rangerCoins, type Coins, type PointPhoto, type ZonePhoto } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { Field, Input, Range, Select, Toggle } from '@/components/ui/field';
import { cn } from '@/lib/utils';
import { composer, enPixels, MONTAGE_DEPART, peindre, POLICES, tailleFinale, type Lettrage, type Montage } from './composer';

/**
 * L'aperçu d'un bandeau sur la photo d'un client (carte 15e) : quatre coins à placer, un texte, deux couleurs. La photo reste
 * dans la fenêtre ; seul « Enregistrer » écrit un fichier, dans Documents, sur ce PC.
 */
type Outil = 'coins' | 'devant' | 'derriere' | 'flou';
interface Photo {
  image: ImageBitmap;
  width: number;
  height: number;
  /** L'aperçu à l'écran. */
  vue: { width: number; height: number };
}
interface Peinture {
  image: Uint8Array;
  width: number;
  height: number;
}

const LARGEUR_VUE = 1280;
const PINCEAU = 0.008;
/** À combien de pixels d'un point on l'attrape encore. */
const PRISE = 32;
/** Un geste plus court est un clic. */
const CLIC = 5;
const rectangle = (a: PointPhoto, b: PointPhoto): ZonePhoto => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
const COINS = ['en haut à gauche', 'en haut à droite', 'en bas à droite', 'en bas à gauche'] as const;
const OUTILS: { id: Outil; label: string; aide: string; icon: typeof Move }[] = [
  { id: 'coins', label: 'Placer', aide: 'Fais glisser les quatre points sur le haut du pare-brise. Les flèches du clavier les déplacent finement.', icon: Move },
  { id: 'devant', label: 'Passe devant', aide: 'Peins ce qui passe devant le bandeau : un essuie-glace, un rétroviseur, une main.', icon: Brush },
  { id: 'derriere', label: 'Passe derrière', aide: 'Peins ce que Jarvis a laissé devant par erreur : le bandeau le recouvre.', icon: Undo2 },
  { id: 'flou', label: 'Cacher', aide: 'Trace un rectangle sur la plaque ou un visage : il est recouvert d’une couleur unie. Un clic sur un rectangle l’enlève.', icon: EyeOff },
];

/** Le travail en cours, gardé tant que Jarvis est ouvert : aller lire un message ou agrandir la fenêtre ne fait rien perdre. */
const enCours: { photo: Photo | null; montage: Montage; peinture: Peinture | null } = { photo: null, montage: MONTAGE_DEPART, peinture: null };

export function BandeauPanel({ photoDepart = null }: { photoDepart?: string | null }) {
  const [photo, setPhoto] = useState<Photo | null>(enCours.photo);
  const [montage, setMontage] = useState<Montage>(enCours.montage);
  const [outil, setOutil] = useState<Outil>('coins');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [accord, setAccord] = useState(false);
  const [cache, setCache] = useState(false);
  const [avant, setAvant] = useState(false);
  const [trait, setTrait] = useState<ZonePhoto | null>(null);
  const [tire, setTire] = useState<number | null>(null);
  const [peintures, setPeintures] = useState(0);
  const toile = useRef<HTMLCanvasElement>(null);
  const cadre = useRef<HTMLDivElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const fichier = useRef<HTMLInputElement>(null);
  const peinture = useRef<Peinture | null>(enCours.peinture);
  const dernier = useRef<PointPhoto | null>(null);
  /** Le coin tenu, lu par les gestes : un geste rapide n'attend pas que l'écran soit redessiné. */
  const tenu = useRef<number | null>(null);

  const ouvrir = useCallback(async (blob: Blob): Promise<void> => {
    try {
      // L'orientation du téléphone est appliquée ici ; lieu et date de la photo ne sont pas repris dans l'aperçu.
      const image = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      const part = Math.min(1, LARGEUR_VUE / image.width);
      const vue = { width: Math.round(image.width * part), height: Math.round(image.height * part) };
      peinture.current = null;
      enCours.peinture = null;
      // La mémoire de la photo d'avant est rendue une fois la nouvelle à l'écran.
      const ancienne = enCours.photo?.image;
      setTimeout(() => ancienne?.close(), 1000);
      enCours.photo = { image, width: image.width, height: image.height, vue };
      setPhoto(enCours.photo);
      setMontage((avantCa) => ({ ...avantCa, coins: MONTAGE_DEPART.coins, flous: [] }));
      setOutil('coins');
      setAccord(false);
      setCache(false);
      setMessage(null);
    } catch {
      setMessage({ ok: false, text: 'Je n’arrive pas à ouvrir cette image. Une photo d’iPhone en HEIC doit d’abord être enregistrée en JPEG.' });
    }
  }, []);

  useEffect(() => {
    if (photoDepart) void fetch(photoDepart).then(async (reponse) => ouvrir(await reponse.blob())).catch(() => undefined);
  }, [photoDepart, ouvrir]);
  useEffect(() => {
    enCours.montage = montage;
  }, [montage]);

  const coinsVue = useMemo(() => (photo ? enPixels(montage.coins, photo.vue.width, photo.vue.height) : null), [montage.coins, photo]);
  const probleme = coinsVue ? coinsImpossibles(coinsVue) : null;

  // Redessiné à l'image suivante : un coin qu'on tire ne fait pas la queue.
  useEffect(() => {
    if (!photo) return;
    const image = requestAnimationFrame(() => {
      const canvas = toile.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      canvas.width = photo.vue.width;
      canvas.height = photo.vue.height;
      if (avant || probleme) ctx.drawImage(photo.image, 0, 0, canvas.width, canvas.height);
      else ctx.drawImage(composer(photo.image, photo.vue, photo.vue, montage, peinture.current?.image ?? null), 0, 0);
    });
    return () => cancelAnimationFrame(image);
  }, [photo, montage, avant, probleme, peintures]);

  // La loupe : le bord d'un pare-brise se place au pixel, pas au doigt.
  useEffect(() => {
    const ctx = loupe.current?.getContext('2d');
    const coin = tire === null ? null : montage.coins[tire];
    if (!ctx || !photo || !coin) return;
    const cote = photo.width * 0.06;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 132, 132);
    ctx.drawImage(photo.image, coin.x * photo.width - cote / 2, coin.y * photo.height - cote / 2, cote, cote, 0, 0, 132, 132);
    ctx.strokeStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(66, 46);
    ctx.lineTo(66, 86);
    ctx.moveTo(46, 66);
    ctx.lineTo(86, 66);
    ctx.stroke();
  }, [tire, montage.coins, photo]);

  const lieu = (event: { clientX: number; clientY: number }): PointPhoto => {
    const boite = cadre.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - boite.left) / boite.width)), y: Math.min(1, Math.max(0, (event.clientY - boite.top) / boite.height)) };
  };
  const deplacer = (index: number, vers: PointPhoto): void => setMontage((one) => ({ ...one, coins: one.coins.map((coin, place) => (place === index ? vers : coin)) as unknown as Coins }));
  const lettrage = (change: Partial<Lettrage>): void => setMontage((one) => ({ ...one, lettrage: { ...one.lettrage, ...change } }));

  const poserLeDoigt = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!photo || event.button !== 0) return;
    const point = lieu(event);
    if (outil === 'coins') {
      // Le plus proche du doigt : sur un bandeau fin, deux points se touchent presque.
      const boite = event.currentTarget.getBoundingClientRect();
      const loin = montage.coins.map((coin) => Math.hypot((coin.x - point.x) * boite.width, (coin.y - point.y) * boite.height));
      const proche = loin.indexOf(Math.min(...loin));
      if (loin[proche]! > PRISE) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      tenu.current = proche;
      setTire(proche);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dernier.current = point;
    if (outil === 'flou') setTrait({ ...point, width: 0, height: 0 });
    else etaler(point);
  };
  const etaler = (point: PointPhoto): void => {
    const { width, height } = photo!.vue;
    peinture.current ??= { image: new Uint8Array(width * height), width, height };
    enCours.peinture = peinture.current;
    const de = dernier.current ?? point;
    peindre(peinture.current, { x: de.x * width, y: de.y * height }, { x: point.x * width, y: point.y * height }, Math.max(2, width * PINCEAU), outil === 'devant' ? 1 : 2);
    dernier.current = point;
    setPeintures((nombre) => nombre + 1);
  };
  const bouger = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (tenu.current !== null) return deplacer(tenu.current, lieu(event));
    if (!dernier.current || !photo) return;
    const point = lieu(event);
    if (outil === 'flou') setTrait(rectangle(dernier.current, point));
    else if (outil !== 'coins') etaler(point);
  };
  // Remis dans l'ordre à chaque fois qu'on lâche : une forme acceptée peut aussi être numérotée d'un cran à côté, texte couché.
  const ranger = (): void => setMontage((one) => ({ ...one, coins: rangerCoins(one.coins) }));
  /** `null` : le geste a été coupé, rien n'est ajouté ni enlevé. */
  const lever = (event: ReactPointerEvent<HTMLDivElement> | null): void => {
    if (tenu.current !== null) {
      if (event) deplacer(tenu.current, lieu(event));
      ranger();
    } else if (event && dernier.current && outil === 'flou') {
      const debut = dernier.current;
      const zone = rectangle(debut, lieu(event));
      const boite = event.currentTarget.getBoundingClientRect();
      if (Math.max(zone.width * boite.width, zone.height * boite.height) < CLIC) {
        // Une zone découverte : la plaque se revoit peut-être, la case est à relire.
        setCache(false);
        setMontage((one) => ({ ...one, flous: one.flous.filter((une) => !(debut.x >= une.x && debut.x <= une.x + une.width && debut.y >= une.y && debut.y <= une.y + une.height)) }));
      } else setMontage((one) => ({ ...one, flous: [...one.flous, zone] }));
    }
    tenu.current = null;
    dernier.current = null;
    setTire(null);
    setTrait(null);
  };

  const enregistrer = async (publier: boolean): Promise<void> => {
    if (!photo || occupe) return;
    setOccupe(true);
    setMessage(null);
    try {
      const finale = tailleFinale(photo.width, photo.height);
      const image = composer(photo.image, finale, photo.vue, montage, peinture.current?.image ?? null);
      const blob = await new Promise<Blob | null>((resolve) => image.toBlob(resolve, 'image/jpeg', 0.95));
      if (!blob) throw new Error('image vide');
      const rendu = await window.jarvis.bandeau.enregistrer(await blob.arrayBuffer(), publier);
      setMessage({ ok: rendu.ok, text: `${rendu.text}${rendu.ok && finale.reduite ? ' La photo était très grande : l’aperçu est un peu réduit.' : ''}` });
    } catch {
      setMessage({ ok: false, text: 'L’aperçu n’a pas pu être enregistré. Rien n’a été écrit.' });
    } finally {
      setOccupe(false);
    }
  };

  const { lettrage: lettres } = montage;
  const aide = OUTILS.find((one) => one.id === outil)!.aide;
  const peutPublier = accord && cache;
  const bord = coinsVue && photo ? bordDuBandeau(coinsVue, montage.courbure).map((one) => `${(one.x / photo.vue.width) * 100},${(one.y / photo.vue.height) * 100}`).join(' ') : '';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-semibold text-slate-100">Aperçu d’un bandeau</h2>
        <input ref={fichier} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Photo de la voiture" onChange={(event) => { const [un] = event.target.files ?? []; if (un) void ouvrir(un); event.target.value = ''; }} />
        <Button onClick={() => fichier.current?.click()}>
          <ImageUp className="size-4" /> {photo ? 'Autre photo' : 'Choisir la photo'}
        </Button>
        <Button onClick={() => void window.jarvis.bandeau.ouvrirDossier()}>
          <FolderOpen className="size-4" /> Mes aperçus
        </Button>
      </div>

      {message ? <p role="status" className={cn('rounded-lg px-3 py-2 text-sm', message.ok ? 'bg-emerald-400/10 text-emerald-200' : 'bg-rose-400/10 text-rose-200')}>{message.text}</p> : null}

      {!photo ? (
        <button
          type="button"
          onClick={() => fichier.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); const [un] = event.dataTransfer.files; if (un) void ouvrir(un); }}
          className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/15 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]"
        >
          <ImageUp className="size-10 text-accent" />
          <span className="text-base">Dépose ici la photo de la voiture, ou clique pour la choisir</span>
          <span className="max-w-md text-center text-sm text-slate-400">Le pare-brise entier, vu de face ou un peu de côté. La photo reste sur ce PC.</span>
        </button>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_220px] lg:grid-cols-[minmax(0,1fr)_300px] gap-4">
          <div className="flex min-h-0 flex-col gap-2">
            <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="Outils">
              {OUTILS.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-pressed={outil === id} onClick={() => setOutil(id)} className={cn('no-drag flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm', outil === id ? 'border-accent/60 bg-accent/15 text-slate-50' : 'border-white/10 text-slate-300 hover:bg-white/[0.06]')}>
                  <Icon className="size-4" /> {label}
                </button>
              ))}
              <button type="button" className="no-drag ml-auto rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-300 hover:bg-white/[0.06]" onPointerDown={() => setAvant(true)} onPointerUp={() => setAvant(false)} onPointerLeave={() => setAvant(false)} onKeyDown={(event) => event.key === ' ' && setAvant(true)} onKeyUp={() => setAvant(false)}>
                Voir sans (maintenir)
              </button>
            </div>
            {/* La place de l'aide reste réservée : un message plus court faisait sauter la photo sous le doigt. */}
            <div className="grid text-sm text-slate-400">
              <p aria-hidden className="invisible col-start-1 row-start-1">{aide}</p>
              <p className="col-start-1 row-start-1">{probleme ?? aide}</p>
            </div>
            <div className="flex min-h-0 flex-1 items-start justify-center overflow-hidden" style={{ containerType: 'size' }}>
              <div
                ref={cadre}
                className={cn('relative touch-none select-none overflow-hidden rounded-lg', outil !== 'coins' && 'cursor-crosshair')}
                style={{ aspectRatio: `${photo.vue.width} / ${photo.vue.height}`, width: `min(100cqw, ${(100 * photo.vue.width) / photo.vue.height}cqh)` }}
                onPointerDown={poserLeDoigt}
                onPointerMove={bouger}
                onPointerUp={lever}
                onPointerCancel={() => lever(null)}
              >
                <canvas ref={toile} className="block size-full" />
                {!avant ? (
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
                    {outil === 'coins' ? <polygon points={bord} fill="none" stroke="#22d3ee" strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" /> : null}
                    {outil === 'flou' ? montage.flous.map((zone, index) => <rect key={index} x={zone.x * 100} y={zone.y * 100} width={zone.width * 100} height={zone.height * 100} fill="none" stroke="#fbbf24" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />) : null}
                    {trait ? <rect x={trait.x * 100} y={trait.y * 100} width={trait.width * 100} height={trait.height * 100} fill="rgba(251,191,36,.15)" stroke="#fbbf24" strokeWidth={1.5} vectorEffect="non-scaling-stroke" /> : null}
                  </svg>
                ) : null}
                {outil === 'coins' && !avant
                  ? montage.coins.map((coin, index) => (
                      <button
                        key={index}
                        type="button"
                        aria-label={`Coin ${COINS[index]}`}
                        className="no-drag absolute size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full outline-none after:absolute after:inset-0.5 after:rounded-full after:border-2 after:border-white after:bg-accent after:shadow-[0_0_0_2px_rgba(0,0,0,.55)] focus-visible:ring-2 focus-visible:ring-accent active:cursor-grabbing"
                        style={{ left: `${coin.x * 100}%`, top: `${coin.y * 100}%` }}
                        onKeyUp={ranger}
                        onKeyDown={(event) => {
                          const pas = event.shiftKey ? 0.01 : 0.001;
                          const sens = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[event.key];
                          if (!sens) return;
                          event.preventDefault();
                          deplacer(index, { x: Math.min(1, Math.max(0, coin.x + sens[0]!)), y: Math.min(1, Math.max(0, coin.y + sens[1]!)) });
                        }}
                      />
                    ))
                  : null}
                <canvas ref={loupe} width={132} height={132} className={cn('pointer-events-none absolute top-2 size-[132px] rounded-full border-2 border-white/70 shadow-xl', tire === null && 'hidden', tire !== null && montage.coins[tire]!.x < 0.5 ? 'right-2' : 'left-2')} />
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
            <Field label="Texte">
              <Input value={lettres.texte} maxLength={60} onChange={(event) => lettrage({ texte: event.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Lettres">
                <input type="color" aria-label="Couleur des lettres" value={lettres.couleurTexte} onChange={(event) => lettrage({ couleurTexte: event.target.value })} className="no-drag h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-black/25" />
              </Field>
              <Field label="Bandeau">
                <input type="color" aria-label="Couleur du bandeau" disabled={lettres.sansFond} value={lettres.couleurFond} onChange={(event) => lettrage({ couleurFond: event.target.value })} className="no-drag h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-black/25 disabled:opacity-40" />
              </Field>
            </div>
            <Toggle label="Lettres seules" hint="Sans bande derrière." checked={lettres.sansFond} onChange={(sansFond) => lettrage({ sansFond })} />
            <Field label="Écriture">
              <Select value={lettres.police} onChange={(event) => lettrage({ police: event.target.value })}>
                {POLICES.map(({ nom, famille }) => <option key={nom} value={famille}>{nom}</option>)}
              </Select>
            </Field>
            <Field label="Taille des lettres">
              <Range min={0.3} max={0.95} step={0.01} value={lettres.taille} onChange={(event) => lettrage({ taille: Number(event.target.value) })} />
            </Field>
            <Field label="Largeur des lettres">
              <Range min={0.6} max={1.6} step={0.01} value={lettres.etirement} onChange={(event) => lettrage({ etirement: Number(event.target.value) })} />
            </Field>
            <Field label="Arrondi du pare-brise">
              <Range min={0} max={0.8} step={0.01} value={montage.courbure} onChange={(event) => setMontage((one) => ({ ...one, courbure: Number(event.target.value) }))} />
            </Field>
            <Field label="Reflets">
              <Range min={0} max={1} step={0.01} value={montage.reflets} onChange={(event) => setMontage((one) => ({ ...one, reflets: Number(event.target.value) }))} />
            </Field>
            <Toggle label="Garder les essuie-glaces devant" hint="Jarvis les repère. « Passe devant » et « Passe derrière » corrigent." checked={montage.essuieGlaces} onChange={(essuieGlaces) => setMontage((one) => ({ ...one, essuieGlaces }))} />
            <div className="mt-auto flex flex-col gap-2 border-t border-white/10 pt-3">
              <Button variant="default" disabled={occupe || Boolean(probleme) || !lettres.texte.trim()} onClick={() => void enregistrer(false)}>
                <Save className="size-4" /> {occupe ? 'J’enregistre…' : 'Enregistrer pour le client'}
              </Button>
              <details className="rounded-lg border border-white/8 px-3 py-2 text-sm text-slate-300">
                <summary className="cursor-pointer">Pour la publier</summary>
                <div className="flex flex-col gap-2 pt-2">
                  <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={accord} onChange={(event) => setAccord(event.target.checked)} /> Le client est d’accord pour qu’on voie sa voiture.</label>
                  <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={cache} onChange={(event) => setCache(event.target.checked)} /> La plaque et les visages sont cachés, ou n’y sont pas.</label>
                  <Button disabled={!peutPublier || occupe || Boolean(probleme) || !lettres.texte.trim()} onClick={() => void enregistrer(true)}>Enregistrer pour publier</Button>
                </div>
              </details>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
