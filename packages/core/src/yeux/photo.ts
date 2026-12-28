/** Une photo montrée à Jarvis. Elle n'existe qu'en mémoire : rien n'est écrit sur le disque. */
export type TypeImage = 'image/jpeg' | 'image/png';

export interface PhotoYeux {
  octets: Uint8Array;
  type: TypeImage;
  /** Heure de la prise (millisecondes depuis 1970), toujours montrée avec l'image. */
  prisA: number;
  /** D'où elle vient : « Photo jointe », le nom d'une webcam, l'iPhone. */
  camera: string;
}

/** Une photo de 20 Mo au plus, comme une photo jointe. */
export const YEUX_IMAGE_MAX = 20 * 1024 * 1024;

/** Type réel d'une image d'après ses premiers octets : le type annoncé ne suffit pas. */
export function typeDesOctets(octets: Uint8Array): TypeImage | null {
  if (octets.length >= 3 && octets[0] === 0xff && octets[1] === 0xd8 && octets[2] === 0xff) return 'image/jpeg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return octets.length >= png.length && png.every((octet, i) => octets[i] === octet) ? 'image/png' : null;
}

/** « 21 h 14 min 05 s », affiché sous l'image. */
export function heurePhoto(prisA: number): string {
  const d = new Date(prisA);
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${d.getHours()} h ${deux(d.getMinutes())} min ${deux(d.getSeconds())} s`;
}
