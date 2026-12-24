import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Announcement } from '@jarvis/core';
import { PenseBeteService, type AnnounceChannel } from './service.js';
import { windowAnnounceChannel } from './channels.js';

/**
 * Bases du quotidien, service du processus principal : vrais fichiers dans un dossier temporaire,
 * horloge et minuterie factices (aucune attente réelle, aucun son).
 */
const root = mkdtempSync(join(tmpdir(), 'jarvis-pensebete-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Mercredi 23 décembre 2026, 14 h. */
const START = new Date(2026, 11, 23, 14, 0, 0).getTime();
const MIN = 60_000;
let folders = 0;

function setup(name = `essai-${(folders += 1)}`) {
  const dir = join(root, name, 'etat');
  const notes = join(root, name, 'Notes de Jarvis');
  const clock = { now: START };
  const timers: Array<{ run: () => void; at: number; live: boolean }> = [];
  let ids = 0;
  let current: PenseBeteService | null = null;
  const make = () =>
    (current = new PenseBeteService({
      dir,
      notesDir: () => notes,
      now: () => clock.now,
      makeId: () => `id${(ids += 1)}`,
      timers: {
        set: (run, ms) => {
          const timer = { run, at: clock.now + ms, live: true };
          timers.push(timer);
          return timer;
        },
        clear: (handle) => {
          (handle as { live: boolean }).live = false;
        },
      },
    }));
  const said: Announcement[] = [];
  let quiet = 0;
  const channel: AnnounceChannel = { id: 'essai', announce: (announcement) => void said.push(announcement), quiet: () => void (quiet += 1) };
  /** Avance l'horloge et lance les minuteries arrivées à échéance, comme le ferait le temps réel. */
  const advance = async (ms: number): Promise<void> => {
    const end = clock.now + ms;
    for (let guard = 0; guard < 5_000; guard += 1) {
      const next = timers.filter((timer) => timer.live && timer.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      next.live = false;
      clock.now = Math.max(clock.now, next.at);
      next.run();
      await current?.idle();
    }
    clock.now = end;
  };
  return { dir, notes, clock, make, said, channel, advance, quiets: () => quiet };
}

describe('listes de choses à faire', () => {
  it('ajoute, coche, retire, reprend : tout reste dans le fichier, et survit à un redémarrage', async () => {
    const { make, dir } = setup();
    const service = make();
    let changes = 0;
    service.onChange(() => void (changes += 1));
    expect((await service.act({ type: 'task-add', texts: ['acheter des inserts M3'] })).text).toBe("C'est ajouté à ta liste : acheter des inserts M3.");
    await service.act({ type: 'task-add', texts: ['acheter du pain', 'acheter du pain complet'], list: 'courses' });
    expect(changes).toBe(2);
    // La tâche au nom exact l'emporte sur celle qui le contient.
    expect((await service.act({ type: 'task-check', query: 'acheter du pain', list: 'courses' })).ok).toBe(true);
    await service.act({ type: 'task-delete', query: 'inserts' });

    const again = make();
    const snapshot = await again.snapshot();
    expect(snapshot.lists.map((list) => [list.name, list.open.map((item) => item.text), list.past.map((item) => `${item.text}:${item.state}`)])).toEqual([
      ['Perso', [], ['acheter des inserts M3:gone']],
      ['courses', ['acheter du pain complet'], ['acheter du pain:done']],
    ]);
    expect((await again.act({ type: 'task-uncheck', query: 'inserts' })).ok).toBe(true);
    expect((await again.snapshot()).lists[0]!.open.map((item) => item.text)).toEqual(['acheter des inserts M3']);
    expect(JSON.parse(readFileSync(join(dir, 'taches.json'), 'utf8')).lists).toHaveLength(2);
    expect((await again.context()).lists).toEqual(['Perso', 'courses']);
  });

  it('supprimer une liste : d’abord la question, rien n’est fait sans le oui ; ensuite elle se reprend', async () => {
    const { make } = setup();
    const service = make();
    await service.act({ type: 'task-add', texts: ['des roues'], list: 'rover' });
    const asked = await service.act({ type: 'list-delete', name: 'rover' });
    expect(asked.text).toBe('Tu veux vraiment supprimer la liste « rover » ? Il y reste une chose à faire. Oui ou non ?');
    expect(asked.confirm).toEqual({ type: 'list-delete', name: 'rover' });
    expect((await service.snapshot()).lists.map((list) => list.name)).toEqual(['Perso', 'rover']);
    const done = await service.act({ type: 'list-delete', name: 'rover', confirmed: true });
    expect(done.ok).toBe(true);
    expect((await service.snapshot()).lists.map((list) => list.name)).toEqual(['Perso']);
    expect((await service.act({ type: 'list-restore', name: 'rover' })).ok).toBe(true);
    expect((await service.snapshot()).lists[1]!.open.map((item) => item.text)).toEqual(['des roues']);
    expect((await service.act({ type: 'list-delete', name: 'vacances' })).ok).toBe(false);
  });

  it('un fichier abîmé (coupure de courant) est mis de côté, la sauvegarde est reprise', async () => {
    const { make, dir } = setup();
    const service = make();
    await service.act({ type: 'task-add', texts: ['un'] });
    await service.act({ type: 'task-add', texts: ['deux'] });
    writeFileSync(join(dir, 'taches.json'), Buffer.alloc(64));
    const snapshot = await make().snapshot();
    expect(snapshot.lists[0]!.open.map((item) => item.text)).toEqual(['un']);
  });
});

describe('rappels, minuteurs, réveils', () => {
  it('un minuteur sonne à l’heure sur chaque canal, se répète, puis se tait', async () => {
    const { make, said, channel, advance } = setup();
    const service = make();
    service.addChannel(channel);
    await service.start();
    const made = await service.act({ type: 'reminder-create', kind: 'minuteur', durationMs: 10 * MIN, text: 'les pâtes' });
    expect(made.text).toBe('Minuteur de 10 minutes lancé pour les pâtes. Il sonnera à 14 h 10.');
    await advance(9 * MIN);
    expect(said).toEqual([]);
    await advance(MIN + 1_000);
    expect(said.map((announcement) => [announcement.text, announcement.repeat])).toEqual([['Ton minuteur de 10 minutes est terminé : les pâtes.', 0]]);
    expect(await service.isRinging()).toBe(true);
    await advance(2 * MIN);
    expect(said.map((announcement) => announcement.repeat)).toEqual([0, 1, 2]);
    await advance(30 * MIN);
    expect(said).toHaveLength(3);
    service.stop();
  });

  it('« c’est bon » arrête la sonnerie et prévient les canaux ; parler à Jarvis arrête les répétitions', async () => {
    const { make, said, channel, advance, quiets } = setup();
    const service = make();
    service.addChannel(channel);
    await service.start();
    await service.act({ type: 'reminder-create', kind: 'reveil', when: '14h05' });
    await advance(5 * MIN + 500);
    expect(said).toHaveLength(1);
    expect((await service.context()).ringing).toBe(true);
    await service.hush();
    expect(quiets()).toBe(1);
    await advance(5 * MIN);
    expect(said).toHaveLength(1);
    // Encore affiché « a sonné, sans réponse » tant que personne n'a répondu.
    expect((await service.snapshot()).reminders[0]).toMatchObject({ state: 'sonne' });

    await service.act({ type: 'reminder-create', kind: 'minuteur', durationMs: MIN });
    await advance(MIN + 500);
    expect(said).toHaveLength(2);
    const ack = await service.act({ type: 'reminder-ack' });
    expect(ack.changed).toBe(true);
    expect(quiets()).toBe(2);
    await advance(10 * MIN);
    expect(said).toHaveLength(2);
    expect((await service.act({ type: 'reminder-ack' })).nothing).toBe(true);
    service.stop();
  });

  it('survit à un redémarrage ; PC éteint à l’heure prévue : annoncé une fois au rallumage', async () => {
    const { make, said, channel, clock, advance, dir } = setup();
    const first = make();
    await first.start();
    await first.act({ type: 'reminder-create', kind: 'rappel', when: 'demain à 8 h', text: 'sortir les poubelles' });
    await first.act({ type: 'reminder-create', kind: 'rappel', when: 'dans 3 jours', text: 'payer le loyer' });
    first.stop();
    expect(JSON.parse(readFileSync(join(dir, 'rappels.json'), 'utf8')).reminders).toHaveLength(2);

    // Le PC est rallumé le lendemain à 10 h 30.
    clock.now = new Date(2026, 11, 24, 10, 30).getTime();
    const second = make();
    second.addChannel(channel);
    await second.start(8_000);
    expect(said).toEqual([]);
    await advance(8_500);
    expect(said.map((announcement) => [announcement.text, announcement.missed])).toEqual([
      ['Pendant que le PC était éteint ou en veille, tu avais un rappel à 8 h : sortir les poubelles.', true],
    ]);
    await advance(60 * MIN);
    expect(said).toHaveLength(1);
    const snapshot = await second.snapshot();
    expect(snapshot.reminders.map((reminder) => [reminder.text, reminder.state, reminder.missed])).toEqual([
      ['sortir les poubelles', 'sonne', true],
      ['payer le loyer', 'attente', false],
    ]);
    second.stop();
  });

  it('sortie de veille : `resync` regarde tout de suite ; l’horloge ne dort jamais plus d’une minute', async () => {
    const { make, said, channel, clock } = setup();
    const service = make();
    service.addChannel(channel);
    await service.start();
    await service.act({ type: 'reminder-create', kind: 'rappel', when: 'dans 2 heures', text: 'appeler le garage' });
    // Le PC s'endort 3 heures : aucune minuterie n'a tourné.
    clock.now += 180 * MIN;
    await service.resync();
    expect(said.map((announcement) => announcement.missed)).toEqual([true]);
    service.stop();
  });

  it('lister, annuler, décaler, et les moments mal dits', async () => {
    const { make } = setup();
    const service = make();
    await service.act({ type: 'reminder-create', kind: 'rappel', when: 'demain à 8 h', text: 'appeler le garage' });
    await service.act({ type: 'reminder-create', kind: 'minuteur', when: '10 minutes' });
    expect((await service.act({ type: 'reminders-read' })).text).toContain('Tu en as 2 en attente');
    expect((await service.act({ type: 'reminder-postpone', kind: 'minuteur', when: 'de 5 minutes' })).text).toContain('14 h 15');
    expect((await service.act({ type: 'reminder-postpone', query: 'garage', when: 'demain à 9 h 30' })).text).toContain('demain à 9 h 30');
    expect((await service.act({ type: 'reminder-cancel', kind: 'minuteur' })).ok).toBe(true);
    expect((await service.act({ type: 'reminder-cancel', kind: 'minuteur' })).nothing).toBe(true);
    expect((await service.act({ type: 'reminder-create', kind: 'rappel', when: 'un de ces jours', text: 'x' })).text).toContain("Je n'ai pas compris le moment");
    expect((await service.act({ type: 'reminder-create', kind: 'rappel', text: 'x' })).ok).toBe(false);
    expect((await service.act({ type: 'reminder-create', kind: 'rappel', when: 'demain', text: 'x' })).text).toContain('9 h');
    const snapshot = await service.snapshot();
    expect(snapshot.reminders.filter((reminder) => reminder.state === 'attente')).toHaveLength(2);
    expect(snapshot.reminders.some((reminder) => reminder.state === 'annule')).toBe(true);
  });
});

describe('carnet de notes', () => {
  it('écrit de vrais fichiers texte dans le dossier des notes, les relit, cherche dedans', async () => {
    const { make, notes } = setup();
    const service = make();
    expect((await service.act({ type: 'note-read' })).text).toContain("Tu n'as encore aucune note");
    const first = await service.act({ type: 'note-write', text: 'le filament ASA est rangé en bas' });
    expect(first).toMatchObject({ ok: true, changed: true, spoken: "C'est noté dans tes notes." });
    await service.act({ type: 'note-write', text: 'changer les roulements avant', note: 'rover' });
    await service.act({ type: 'note-write', text: 'vérifier la courroie', note: 'le Rover' });
    expect(readdirSync(notes).sort()).toEqual(['Notes rapides.txt', 'rover.txt']);
    expect(readFileSync(join(notes, 'rover.txt'), 'utf8')).toBe('23/12/2026 14:00 — changer les roulements avant\n23/12/2026 14:00 — vérifier la courroie\n');
    expect((await service.act({ type: 'note-read', note: 'rover' })).spoken).toBe('Dans ta note « rover » : changer les roulements avant ; vérifier la courroie.');
    expect((await service.act({ type: 'notes-search', query: 'filament' })).text).toContain('le filament ASA est rangé en bas');
    // « relis mes notes sur la courroie » : pas de note à ce nom, ce qui en parle ailleurs.
    expect((await service.act({ type: 'note-read', note: 'courroie' })).text).toContain('vérifier la courroie');
    expect((await service.readNote('rover'))?.content).toContain('roulements');
    expect(await service.readNote('inconnue')).toBeNull();
    expect((await service.snapshot()).notes.map((note) => note.name).sort()).toEqual(['Notes rapides', 'rover']);
    expect((await service.context()).notes.sort()).toEqual(['Notes rapides', 'rover']);
  });

  it('une note écrite à la main dans le dossier est lue comme les autres', async () => {
    const { make, notes } = setup();
    mkdirSync(notes, { recursive: true });
    writeFileSync(join(notes, 'recettes.txt'), '\uFEFFpâte à crêpes : 250 g de farine\n');
    const service = make();
    expect((await service.act({ type: 'note-read', note: 'recettes' })).text).toBe('Note « recettes » :\npâte à crêpes : 250 g de farine');
    await service.act({ type: 'note-write', text: '3 œufs', note: 'recettes' });
    expect(readFileSync(join(notes, 'recettes.txt'), 'utf8')).toContain('pâte à crêpes : 250 g de farine\n23/12/2026 14:00 — 3 œufs\n');
  });

  it('l’écriture reste dans le dossier des notes, quel que soit le nom demandé', async () => {
    const { make, notes } = setup();
    const service = make();
    for (const name of ['..\\..\\evasion', '../../evasion', 'C:\\Windows\\System32\\evasion', '/etc/evasion', 'sous/dossier', 'CON', 'nul.txt', 'a:b']) {
      const result = await service.act({ type: 'note-write', text: 'essai', note: name });
      expect(result.ok, name).toBe(true);
    }
    const written = readdirSync(notes);
    expect(written.every((file) => file.endsWith('.txt') && !file.includes('..'))).toBe(true);
    expect(written).toContain('note CON.txt');
    // Rien n'a été écrit ailleurs que dans le dossier des notes.
    expect(readdirSync(join(notes, '..')).sort()).toEqual(['Notes de Jarvis']);
    expect(existsSync(join(notes, '..', '..', 'evasion.txt'))).toBe(false);
    expect((await service.act({ type: 'note-write', text: 'essai', note: '...' })).ok).toBe(false);
  });

  it('un lien posé à la place d’une note n’est pas suivi', async () => {
    const { make, notes } = setup();
    const outside = join(notes, '..', 'ailleurs');
    mkdirSync(notes, { recursive: true });
    mkdirSync(outside, { recursive: true });
    try {
      symlinkSync(outside, join(notes, 'piege.txt'), 'junction');
    } catch {
      return; // Pas de droit de créer un lien sur cette machine : rien à vérifier.
    }
    const result = await make().act({ type: 'note-write', text: 'essai', note: 'piege' });
    expect(result.ok).toBe(false);
    expect(readdirSync(outside)).toEqual([]);
  });

  it('une note supprimée va dans la corbeille des notes et se reprend', async () => {
    const { make, notes } = setup();
    const service = make();
    await service.act({ type: 'note-write', text: 'changer les roulements', note: 'rover' });
    const gone = await service.act({ type: 'note-delete', note: 'rover' });
    expect(gone.text).toContain('Rien n\'est perdu');
    expect(existsSync(join(notes, 'rover.txt'))).toBe(false);
    expect(readFileSync(join(notes, 'Corbeille', 'rover.txt'), 'utf8')).toContain('changer les roulements');
    expect((await service.snapshot()).notes).toEqual([]);
    expect((await service.act({ type: 'note-delete', note: 'rover' })).nothing).toBe(true);
    // Une seconde note du même nom, supprimée à son tour, ne remplace pas la première.
    await service.act({ type: 'note-write', text: 'autre', note: 'rover' });
    await service.act({ type: 'note-delete', note: 'rover' });
    expect(readdirSync(join(notes, 'Corbeille')).sort()).toEqual(['rover 2.txt', 'rover.txt']);
    expect((await service.act({ type: 'note-restore', note: 'rover' })).ok).toBe(true);
    expect(existsSync(join(notes, 'rover.txt'))).toBe(true);
  });
});

describe('canal de la fenêtre du PC', () => {
  it('envoie chaque annonce à la fenêtre, une notification par rappel (pas par répétition), et sait se taire', () => {
    const sent: unknown[] = [];
    const notified: string[] = [];
    let quiet = 0;
    const channel = windowAnnounceChannel({ send: (payload) => sent.push(payload), quiet: () => void (quiet += 1), notify: (title, body) => notified.push(`${title} : ${body}`) });
    const reminder = { id: 'r1', kind: 'minuteur' as const, text: 'les pâtes', dueAt: 1, createdAt: 0, state: 'sonne' as const };
    void channel.announce({ reminder, text: 'Ton minuteur est terminé.', title: 'Minuteur', missed: false, repeat: 0 });
    void channel.announce({ reminder, text: 'Ton minuteur est terminé.', title: 'Minuteur', missed: false, repeat: 1 });
    channel.quiet?.();
    expect(sent).toEqual([
      { id: 'r1', kind: 'minuteur', title: 'Minuteur', text: 'Ton minuteur est terminé.', missed: false, repeat: 0 },
      { id: 'r1', kind: 'minuteur', title: 'Minuteur', text: 'Ton minuteur est terminé.', missed: false, repeat: 1 },
    ]);
    expect(notified).toEqual(['Minuteur : Ton minuteur est terminé.']);
    expect(quiet).toBe(1);
    expect(channel.id).toBe('fenetre');
  });
});
