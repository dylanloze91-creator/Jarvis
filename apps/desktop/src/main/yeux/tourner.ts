/** Tourne d'un quart de tour des pixels de 4 octets, rangés ligne par ligne. Rend une image `height` × `width`. Pur. */
export function tournerPixels(depart: Uint8Array, width: number, height: number, quart: 1 | 3): Buffer {
  const pixels = new Uint32Array(new Uint8Array(depart).buffer);
  const arrivee = new Uint32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const colonne = quart === 1 ? height - 1 - y : y;
      const ligne = quart === 1 ? x : width - 1 - x;
      arrivee[ligne * height + colonne] = pixels[y * width + x]!;
    }
  }
  return Buffer.from(arrivee.buffer);
}
