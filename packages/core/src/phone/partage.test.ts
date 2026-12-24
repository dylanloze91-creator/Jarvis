import { describe, expect, it } from 'vitest';
import {
  PHONE_SHARE_TYPES,
  SharedPathStream,
  describeShareSize,
  phoneShareType,
  scrubSharedPaths,
  type PhoneSharedFile,
  type ScrubOptions,
} from './partage.js';

const IMAGES = 'C:\\essai\\Jarvis_images';
const ATELIER = 'C:\\essai\\jarvis-data\\atelier';
const CAPTURES = 'C:\\essai\\Mes images\\Jarvis';

/** Faux PC : ces fichiers existent, tout le reste non. */
function fakePc(existing: string[], extra: Partial<ScrubOptions> = {}) {
  const asked: string[] = [];
  const options: ScrubOptions = {
    roots: [IMAGES, ATELIER, CAPTURES],
    lookup: (path) => {
      asked.push(path);
      const index = existing.findIndex((entry) => entry.toLowerCase() === path.toLowerCase());
      if (index < 0) return null;
      const nom = path.split('\\').pop()!;
      return { id: `id-${index}`, nom, genre: phoneShareType(nom)!.kind, taille: 1000 + index } satisfies PhoneSharedFile;
    },
    ...extra,
  };
  return { options, asked };
}

describe('types permis', () => {
  it('images et fichiers de pièce seulement ; jamais de HTML ni de programme', () => {
    expect(phoneShareType('chat.PNG')).toEqual({ mime: 'image/png', kind: 'image' });
    expect(phoneShareType('photo.jpeg')?.kind).toBe('image');
    expect(phoneShareType('boite.stl')).toEqual({ mime: 'model/stl', kind: 'fichier' });
    expect(phoneShareType('boite.gcode')?.mime).toBe('text/plain; charset=utf-8');
    for (const name of ['page.html', 'outil.exe', 'script.js', 'piece.FCStd', 'archive.zip', 'sans-extension', 'image.svg', 'notes.md']) {
      expect(phoneShareType(name), name).toBeNull();
    }
    for (const type of Object.values(PHONE_SHARE_TYPES)) expect(type.mime).not.toMatch(/html|javascript|svg|xml/);
  });

  it('tailles lisibles', () => {
    expect(describeShareSize(340 * 1024)).toBe('340 Ko');
    expect(describeShareSize(2.4 * 1024 * 1024)).toBe('2,4 Mo');
    expect(describeShareSize(12)).toBe('12 octets');
  });
});

describe('un texte qui part vers le téléphone ne montre plus le chemin du PC', () => {
  it('le fichier est joint et seul son nom reste dans le texte', () => {
    const file = `${IMAGES}\\perso\\2026-12-24\\chat-001.png`;
    const { options } = fakePc([file]);
    const result = scrubSharedPaths(`Image générée (1024×1024, projet perso) :\n- ${file} — graine 42\nDurée : 60 s.`, options);
    expect(result.text).toBe('Image générée (1024×1024, projet perso) :\n- chat-001.png — graine 42\nDurée : 60 s.');
    expect(result.files).toEqual([{ id: 'id-0', nom: 'chat-001.png', genre: 'image', taille: 1000 }]);
    expect(result.text).not.toMatch(/C:\\|Jarvis_images|essai/);
  });

  it('plusieurs fichiers sur une ligne, un dossier, et le même fichier cité deux fois', () => {
    const a = `${ATELIER}\\boite-80\\boite-v1.stl`;
    const b = `${ATELIER}\\boite-80\\boite-v1.png`;
    const { options } = fakePc([a, b]);
    const result = scrubSharedPaths(`La pièce est dans ${ATELIER}\\boite-80. Fichiers : ${a}, ${b}. Encore : ${a}.`, options);
    expect(result.text).toBe('La pièce est dans le dossier « boite-80 » du PC. Fichiers : boite-v1.stl, boite-v1.png. Encore : boite-v1.stl.');
    expect(result.files.map((file) => file.nom)).toEqual(['boite-v1.stl', 'boite-v1.png']);
  });

  it('un nom avec des espaces est retrouvé quand le fichier existe', () => {
    const file = `${CAPTURES}\\Capture du 24 décembre.png`;
    const { options } = fakePc([file]);
    const result = scrubSharedPaths(`Capture enregistrée : ${file}`, options);
    expect(result.text).toBe('Capture enregistrée : Capture du 24 décembre.png');
    expect(result.files).toHaveLength(1);
  });

  it('écrit avec des barres obliques, en minuscules ou avec des barres doublées : reconnu aussi', () => {
    const file = `${IMAGES}\\vx\\miniature.png`;
    const { options } = fakePc([file]);
    expect(scrubSharedPaths('Voir c:/essai/jarvis_images/vx/miniature.png.', options).text).toBe('Voir miniature.png.');
    expect(scrubSharedPaths('Voir C:\\\\essai\\\\Jarvis_images\\\\vx\\\\miniature.png !', options).text).toBe('Voir miniature.png !');
  });

  it('fichier absent, type refusé ou refus du PC : le nom seul, rien de joint', () => {
    const { options } = fakePc([]);
    const result = scrubSharedPaths(`Voir ${IMAGES}\\perso\\absent.png, ${ATELIER}\\boite\\boite.FCStd et ${ATELIER}\\boite\\notes.md.`, options);
    expect(result.text).toBe('Voir absent.png, boite.FCStd et notes.md.');
    expect(result.files).toEqual([]);
  });

  it('un dossier voisin au nom proche n’est pas un dossier de la liste', () => {
    const { options, asked } = fakePc([]);
    const text = 'Le dossier C:\\essai\\Jarvis_images2\\x.png et C:\\autre\\chemin\\y.png restent tels quels.';
    expect(scrubSharedPaths(text, options).text).toBe(text);
    expect(asked).toEqual([]);
  });

  it('un chemin hors de la liste n’est jamais demandé au PC, même collé à un chemin de la liste', () => {
    const { options, asked } = fakePc([]);
    scrubSharedPaths(`C:\\Users\\quelquun\\Documents\\cv.png puis ${IMAGES}\\..\\..\\Windows\\win.png`, options);
    // Le second est demandé tel quel : c'est le PC qui refuse ce qui sort du dossier.
    expect(asked).toEqual([`${IMAGES}\\..\\..\\Windows\\win.png`]);
  });

  it('relecture : un fichier qui n’est plus offert est dit « à revoir sur le PC »', () => {
    const { options } = fakePc([], { expiredNote: true });
    expect(scrubSharedPaths(`Image : ${IMAGES}\\perso\\vieux.png`, options).text).toBe('Image : vieux.png (à revoir sur le PC)');
    expect(scrubSharedPaths(`Dossier : ${IMAGES}\\perso`, options).text).toBe('Dossier : le dossier « perso » du PC');
  });

  it('sans dossier dans la liste, le texte ne change pas', () => {
    const text = `Image : ${IMAGES}\\a.png`;
    expect(scrubSharedPaths(text, { roots: [], lookup: () => null }).text).toBe(text);
    expect(scrubSharedPaths(text, { roots: ['C:', ''], lookup: () => null }).text).toBe(text);
  });
});

describe('une réponse qui arrive par morceaux', () => {
  const file = `${IMAGES}\\perso\\2026-12-24\\chat-001.png`;
  const full = `Voilà ton image : ${file}, elle est réussie.\nBonne soirée.`;

  it('quel que soit l’endroit où le texte est coupé, le chemin ne part jamais, même à moitié', () => {
    for (let cut = 1; cut < full.length; cut += 1) {
      const { options } = fakePc([file]);
      const stream = new SharedPathStream(options);
      const parts = [stream.push(full.slice(0, cut)), stream.push(full.slice(cut)), stream.flush()];
      const text = parts.map((part) => part.text).join('');
      expect(text, `coupure à ${cut}`).toBe('Voilà ton image : chat-001.png, elle est réussie.\nBonne soirée.');
      for (const part of parts) expect(part.text, `coupure à ${cut}`).not.toMatch(/C:|essai|Jarvis_images|2026-12-24\\/);
      expect(parts.flatMap((part) => part.files).map((entry) => entry.id)).toEqual(['id-0']);
    }
  });

  it('lettre par lettre aussi', () => {
    const { options } = fakePc([file]);
    const stream = new SharedPathStream(options);
    let text = '';
    const files: string[] = [];
    for (const letter of full) {
      const part = stream.push(letter);
      expect(part.text).not.toMatch(/C:|essai/);
      text += part.text;
      files.push(...part.files.map((entry) => entry.nom));
    }
    text += stream.flush().text;
    expect(text).toBe('Voilà ton image : chat-001.png, elle est réussie.\nBonne soirée.');
    expect(files).toEqual(['chat-001.png']);
  });

  it('un texte sans chemin passe tout de suite, sans attendre la fin de la ligne', () => {
    const { options } = fakePc([]);
    const stream = new SharedPathStream(options);
    expect(stream.push('Bonjour, il est ').text).toBe('Bonjour, il est ');
    expect(stream.push('14 h.').text).toBe('14 h.');
    expect(stream.flush().text).toBe('');
  });

  it('une ligne qui ne finit pas ne retient pas le texte sans fin', () => {
    const { options } = fakePc([]);
    const stream = new SharedPathStream(options);
    const first = stream.push(`Dossier ${IMAGES}\\perso`);
    expect(first.text).toBe('Dossier ');
    const long = stream.push(` ${'mot '.repeat(120)}`);
    expect(long.text.startsWith('le dossier « perso » du PC mot mot')).toBe(true);
  });
});
