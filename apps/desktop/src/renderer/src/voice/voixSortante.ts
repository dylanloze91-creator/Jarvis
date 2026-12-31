/**
 * Le niveau de la voix de Jarvis pendant qu'il parle, pour la sphère (carte 18b). **Ne touche jamais au son** : le fichier
 * est lu à côté, en copie, et suivi avec l'heure de lecture ; rien n'est branché entre lui et le haut-parleur. La voix de
 * Windows ne donne pas son signal : seuls ses débuts de mots sont connus, et chacun fait une petite vague.
 */
const PAS_S = 0.04;

/** Le volume, tous les quarantièmes de seconde, de 0 à 1 (1 : le moment le plus fort de la phrase). */
export function enveloppe(son: Float32Array, frequence: number): Float32Array {
  const pas = Math.max(1, Math.round(frequence * PAS_S));
  const out = new Float32Array(Math.ceil(son.length / pas));
  for (let i = 0; i < out.length; i += 1) {
    let somme = 0;
    const fin = Math.min(son.length, (i + 1) * pas);
    for (let k = i * pas; k < fin; k += 1) somme += son[k]! * son[k]!;
    out[i] = Math.sqrt(somme / (fin - i * pas));
  }
  const max = out.reduce((a, b) => Math.max(a, b), 0);
  return max < 0.002 ? out.fill(0) : out.map((x) => Math.sqrt(x / max));
}

export class VoixSortante {
  private audio: Pick<HTMLAudioElement, 'currentTime' | 'paused'> | null = null;
  private courbe: Float32Array | null = null;
  private mot = 0;

  constructor(private readonly maintenant: () => number = () => performance.now()) {}

  /** Un son commence. S'il ne se lit pas, la sphère reste calme et la voix sort quand même. */
  suivre(audio: Pick<HTMLAudioElement, 'currentTime' | 'paused'>, octets: Uint8Array): void {
    this.audio = audio;
    this.courbe = null;
    if (typeof OfflineAudioContext === 'undefined') return;
    void new OfflineAudioContext(1, 1, 16_000)
      .decodeAudioData(Uint8Array.from(octets).buffer)
      .then((lu) => {
        if (this.audio === audio) this.courbe = enveloppe(lu.getChannelData(0), lu.sampleRate);
      })
      .catch(() => undefined);
  }

  /** La voix de Windows commence un mot. */
  motDit(): void {
    this.mot = this.maintenant();
  }

  /** De 0 à 1, à cet instant. */
  niveau(): number {
    if (this.audio && !this.audio.paused && this.courbe) return this.courbe[Math.floor(this.audio.currentTime / PAS_S)] ?? 0;
    return this.mot ? 0.75 * Math.exp(-(this.maintenant() - this.mot) / 130) : 0;
  }
}

export const voixSortante = new VoixSortante();
