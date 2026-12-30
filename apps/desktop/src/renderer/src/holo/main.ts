/**
 * Holo desk — la page de sa fenêtre : la vidéo de la webcam, les mains dessinées dessus, la pièce
 * de l'atelier dans l'image, les cotes en direct.
 *
 * Tout ce qui décide (gestes, cotes, profondeur) est dans le cœur, testé sans caméra. Ici : ouvrir
 * la caméra, faire lire chaque image par MediaPipe, dessiner, et demander au PC de faire redessiner
 * la pièce quand on la lâche. Rien n'est gardé : ni image, ni vidéo, ni points des mains.
 * Aucun geste n'imprime : cette page n'a aucun moyen de le demander.
 */
import {
  calculerReglage,
  CONSIGNES_REGLAGE,
  cotesEnDirect,
  facteurAffichage,
  lireStl,
  mainValide,
  MoteurHolo,
  placeMain,
  POSITIONS_REGLAGE,
  SuiviProfondeur,
  SuiteDessins,
  choisirWebcams,
  webcamHoloPermise,
  tailleImage,
  ajouterZones,
  teintesParTriangle,
  imageVersScene,
  rayonPiece3d,
  trianglesDe,
  direMorceau,
  morceauxDe,
  premiereParoi,
  type Morceaux,
  viser,
  ZoneMontree,
  noteZones,
  type ArrondiHolo,
  type Maillage,
  type MainVue,
  type MesureReglage,
  type ReglageProfondeur,
  type SortieHolo,
  type Vec3,
  type ZonesColoriees,
} from '@jarvis/core';
import type { PieceHolo, PontHolo, ReponseHolo } from '../../../shared/holo';
import { COULEUR_MONTREE, COULEUR_PIECE, COULEUR_REFUS, COULEUR_TENUE, OPACITE_TENUE, SceneHolo, type CouleurHolo } from './sceneHolo';
import { SuiviMains } from './suiviMains';
import type { DemandeZones, ZonesCalculees } from './zonesWorker';

declare global {
  interface Window {
    jarvisHolo: PontHolo;
  }
}

const pont = window.jarvisHolo;
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const videoCote = $<HTMLVideoElement>('videoCote');
const cadre = $<HTMLDivElement>('cadre');
const toileMains = $<HTMLCanvasElement>('mains');
const scene = new SceneHolo($<HTMLCanvasElement>('piece'));

// ── état ───────────────────────────────────────────────────────────────────────────────────────

let piece: PieceHolo | null = null;
let facteur = 1;
let arrondi: ArrondiHolo = 'dixieme';
let reglage: ReglageProfondeur | null = null;
let camFace = '';
let camGauche = '';
/** Webcams d'une chambre ou d'une salle de bain, d'après « Les yeux » : jamais allumées. */
let interdites: string[] = [];
let rapport = 16 / 9;
const moteur = new MoteurHolo({ rapport, tailleMm: [80, 50, 30], facteur: facteurAffichage([80, 50, 30]) });
let profondeur = new SuiviProfondeur(rapport);
let suivi: SuiviMains | null = null;
let suiviCote: SuiviMains | null = null;
let fluxFace: MediaStream | null = null;
let fluxCote: MediaStream | null = null;
let mainsFace: MainVue[] = [];
let mainsCote: MainVue[] = [];
let sortie: SortieHolo | null = null;
let enAttente = false;
let refus = false;
let dernierTemps = -1;
/** Quand la dernière image de la webcam a été lue. */
let derniereImage = 0;
/** La dernière image de la webcam de gauche, et quand elle est arrivée. */
let imageCote = { temps: -1, t: 0 };
/** Plus d'image neuve à gauche depuis ce temps : ses mains ne sont plus vraies, la taille prend le relais. */
const COTE_FIGE_MS = 250;
let ferme = false;
/** Mesure du coût, affichée en bas : durée moyenne du suivi et images par seconde. */
const mesure = { suiviMs: 0, images: 0, depuis: performance.now(), parSeconde: 0 };

// ── messages ───────────────────────────────────────────────────────────────────────────────────

let finMessage = 0;
function dire(texte: string, options: { erreur?: boolean; duree?: number } = {}): void {
  const el = $('message');
  el.textContent = texte;
  el.classList.toggle('erreur', options.erreur === true);
  window.clearTimeout(finMessage);
  if (texte && options.duree !== 0) finMessage = window.setTimeout(() => (el.textContent = ''), options.duree ?? 5000);
}

function temoin(allume: boolean): void {
  $('temoin').classList.toggle('allume', allume);
  $('temoinTexte').textContent = allume ? 'Caméra allumée · rien n’est enregistré' : 'Caméra éteinte';
}

// ── la pièce ───────────────────────────────────────────────────────────────────────────────────

function poserPiece(nouvelle: PieceHolo, garderPlace: boolean): void {
  piece = nouvelle;
  maillage = null;
  morceaux = null;
  zoneMontree.oublier();
  allumerPartie(null);
  try {
    maillage = lireStl(nouvelle.stl);
    if (nouvelle.genre === 'importee') morceaux = morceauxDe(maillage.positions);
    scene.afficher(maillage);
  } catch {
    scene.afficher(null);
    dire('Le fichier de la pièce est illisible.', { erreur: true });
  }
  // Redessinée après un geste : elle garde la taille à l'écran que la main lui a donnée.
  if (!garderPlace) facteur = facteurAffichage(nouvelle.tailleMm);
  moteur.changerPiece(nouvelle.tailleMm, facteur, garderPlace);
  refus = false;
  $('nom').textContent = nouvelle.nom;
  $('sous').textContent =
    nouvelle.genre === 'essai'
      ? 'Pièce d’essai : demande une pièce à l’atelier pour la voir ici.'
      : nouvelle.genre === 'importee'
        ? 'Fichier STL importé'
        : `Version ${nouvelle.version ?? 1} de l’atelier`;
  $<HTMLButtonElement>('annuler').disabled = !nouvelle.peutAnnuler;
  if (nouvelle.avertissement) dire(nouvelle.avertissement, { duree: 9000 });
  colorierZones();
}

// ── les zones coloriées ────────────────────────────────────────────────────────────────────────

let zones: ZonesColoriees = {};
let calcul: Worker | null = null;
/** Le numéro de la dernière demande : une réponse arrivée après un changement de pièce ne compte pas. */
let numeroZones = 0;
/** Les zones de la pièce affichée, une fois calculées. */
let parois: { stl: Uint8Array; interieur: Uint8Array | null; supports: Uint8Array | null } | null = null;
/** Ce que la fenêtre a dit des zones, pour l'effacer quand elles changent. */
let noteAffichee = '';

const zonesDemandees = (): boolean => Boolean(zones.interieur || zones.exterieur || zones.supports);

function poserTeintes(): void {
  scene.colorier(avecPartie(teintesDesZones()));
}

function teintesDesZones(): (CouleurHolo | null)[] | null {
  if (!piece || parois?.stl !== piece.stl || !zonesDemandees()) return null;
  // L'ordre des triangles est celui du fichier, pour la page comme pour le calcul.
  const triangles = parois.supports?.length ?? 0;
  return triangles ? teintesParTriangle(triangles, zones, parois) : null;
}

// ── la partie montrée du doigt ─────────────────────────────────────────────────────────────────

let maillage: Maillage | null = null;
/** Les morceaux détachés d'un fichier importé ; `null` : d'un seul tenant, ou une pièce de l'atelier. */
let morceaux: Morceaux | null = null;
const zoneMontree = new ZoneMontree();
/** La partie allumée : un élément, `base`, ou rien. */
let allumee: string | null = null;

const numeroMorceau = (id: string | null): number => (id?.startsWith('morceau:') ? Number(id.slice(8)) : -1);

/** La partie allumée passe devant les couleurs. */
function avecPartie(teintes: (CouleurHolo | null)[] | null): (CouleurHolo | null)[] | null {
  const element = piece?.elements.find((e) => e.id === allumee);
  const morceau = numeroMorceau(allumee);
  if (!maillage || (!element && !(morceaux && morceau >= 0))) return teintes;
  const siens = element ? trianglesDe(element, maillage.positions) : Array.from(morceaux!.de, (m) => m === morceau);
  return siens.map((oui, t) => (oui ? COULEUR_MONTREE : (teintes?.[t] ?? null)));
}

function allumerPartie(id: string | null): void {
  if (id === allumee) return;
  allumee = id;
  poserTeintes();
  pont.montrer(id && piece ? { id, cle: piece.cle, version: piece.version } : null);
  const element = piece?.elements.find((e) => e.id === id);
  const morceau = numeroMorceau(id);
  const nom = element?.nom ?? (morceaux && morceau >= 0 ? direMorceau(morceaux, morceau) : null);
  $('montree').textContent = nom ? `${nom} · dis « dégage ça » pour l’enlever` : id === 'base' ? (piece?.elementsSurs ? 'La forme même de la pièce : elle ne s’enlève pas' : 'Ça, je ne sais pas l’enlever en le montrant') : '';
}

/** Ce que le majeur montre à cette image. Un fichier importé n'a que ses morceaux détachés. */
function suivreDoigt(t: number): void {
  const doigt = sortie?.montre;
  if (!piece || !maillage || (piece.genre === 'importee' && !morceaux)) return;
  let vu: string | null | undefined;
  if (doigt) {
    const centre = maillage.min.map((x, i) => (x + maillage!.max[i]!) / 2) as Vec3;
    const rayon = rayonPiece3d(imageVersScene(doigt, moteur.rapport()), sortie!.pose, centre, facteur);
    if (morceaux) {
      const paroi = premiereParoi(rayon, maillage.positions);
      vu = paroi ? `morceau:${morceaux.de[paroi.triangle]}` : null;
    } else {
      const cible = viser(rayon, maillage.positions, piece.elements, maillage);
      vu = cible === null || cible === 'base' ? cible : cible.id;
    }
  }
  allumerPartie(zoneMontree.etape(vu, t));
}

function colorierZones(): void {
  numeroZones += 1;
  if (noteAffichee && $('message').textContent === noteAffichee) dire('');
  noteAffichee = '';
  poserTeintes();
  if (!piece || !zonesDemandees()) return;
  if (parois?.stl === piece.stl) return direZones();
  const { stl } = piece;
  const numero = numeroZones;
  calcul ??= new Worker(new URL('./zonesWorker.ts', import.meta.url), { type: 'module' });
  calcul.onerror = () => dire('Les couleurs n’ont pas pu être calculées.', { erreur: true });
  calcul.onmessage = ({ data }: MessageEvent<ZonesCalculees>) => {
    if (data.numero !== numero || numero !== numeroZones || piece?.stl !== stl) return;
    parois = { stl, interieur: data.interieur, supports: data.supports };
    poserTeintes();
    direZones();
  };
  calcul.postMessage({ numero, stl } satisfies DemandeZones);
}

/** Ce qui est deviné, impossible ou absent se dit : une zone sans couleur ne reste jamais sans explication. */
function direZones(): void {
  const note = parois && noteZones(zones, parois, piece?.genre === 'importee');
  if (!note) return;
  // « Version 3… », un contrôle raté : ce que l'atelier vient de dire reste, la note vient à la suite.
  const deja = $('message').textContent ?? '';
  const erreur = note.erreur || (deja !== '' && $('message').classList.contains('erreur'));
  noteAffichee = [deja, note.texte].filter(Boolean).join(' ');
  dire(noteAffichee, { erreur, duree: 9000 });
}

async function chargerPiece(garderPlace: boolean): Promise<void> {
  const recue = await pont.piece();
  if (recue) poserPiece(recue, garderPlace);
}

function recevoir(reponse: ReponseHolo, garderPlace: boolean): void {
  if (reponse.ok) {
    poserPiece(reponse.piece, garderPlace);
    dire([reponse.message, ...reponse.notes].join(' '), { duree: 9000 });
  } else {
    // Refusé : la pièce reprend la taille fabriquée, là où elle est.
    if (piece) moteur.changerPiece(piece.tailleMm, facteur, true);
    dire(reponse.raison, { erreur: true, duree: 9000 });
  }
}

/** Un dessin à la fois ; la dernière taille lâchée entre-temps part ensuite, et rien ne change dans la main. */
const dessins = new SuiteDessins<ReponseHolo>({
  envoyer: ({ mm, cle }) => pont.redessiner(mm, cle).catch((): ReponseHolo => ({ ok: false, raison: 'Le PC n’a pas répondu.' })),
  mainLibre: async () => {
    // Image figée (webcam débranchée ou prise ailleurs) : la main n'est plus suivie, on n'attend pas.
    while (!ferme && !etalonnage && fluxFace && sortie && sortie.mode !== 'libre' && performance.now() - derniereImage < 1500) await new Promise((r) => setTimeout(r, 40));
  },
  montrer: (reponse, avant, { cle }) => {
    // Une autre pièce est venue entre-temps : elle reste à l'écran.
    if (piece?.cle !== cle) return dire('La pièce a changé entre-temps : ce geste n’est pas appliqué.', { erreur: true });
    if (avant?.ok && avant.piece.cle === cle) poserPiece(avant.piece, true);
    recevoir(reponse, true);
  },
});

/** La pièce vient d'être lâchée à une autre taille : l'atelier la redessine à ces cotes. */
function redessiner(echelle: Vec3): void {
  if (!piece) return;
  const cotes = cotesEnDirect(piece.tailleMm, echelle, { arrondi, volume: volumeDe(piece), ...(piece.minimum ? { minimum: piece.minimum } : {}) });
  if (cotes.phrase) {
    moteur.changerPiece(piece.tailleMm, facteur, true);
    dire(`${cotes.phrase} La pièce garde sa taille.`, { erreur: true, duree: 8000 });
    return;
  }
  const suite = dessins.demander({ mm: cotes.mm, cle: piece.cle });
  if (suite === 'pareil') return;
  dire(suite === 'attend' ? 'Je finis le dessin d’avant, puis je fais celui-ci…' : piece.genre === 'importee' ? 'J’agrandis le fichier…' : 'L’atelier redessine la pièce à ces cotes…', { duree: 0 });
}

async function annuler(): Promise<void> {
  if (enAttente) return;
  if (dessins.enCours()) return dire('L’atelier finit le dessin d’abord.');
  enAttente = true;
  try {
    recevoir(await pont.annuler(), true);
  } finally {
    enAttente = false;
  }
}

function remettre(): void {
  if (!piece) return;
  facteur = facteurAffichage(piece.tailleMm);
  moteur.changerPiece(piece.tailleMm, facteur, false);
  moteur.remettreEnPlace();
}

function volumeDe(p: PieceHolo): { x: number; y: number; z: number } {
  return { x: p.volume[0], y: p.volume[1], z: p.volume[2] };
}

// ── la caméra ──────────────────────────────────────────────────────────────────────────────────

function arreter(flux: MediaStream | null): void {
  for (const piste of flux?.getTracks() ?? []) piste.stop();
}

async function webcams(): Promise<MediaDeviceInfo[]> {
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
}

async function ouvrirWebcam(nom: string): Promise<MediaStream> {
  const appareil = (await webcams()).find((d) => d.label === nom);
  if (!appareil) throw new DOMException('webcam absente', 'NotFoundError');
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, deviceId: { exact: appareil.deviceId } },
  });
}

function cadrer(): void {
  const largeur = window.innerWidth;
  const hauteur = window.innerHeight;
  const l = Math.min(largeur, hauteur * rapport);
  cadre.style.width = `${Math.round(l)}px`;
  cadre.style.height = `${Math.round(l / rapport)}px`;
  cadre.style.aspectRatio = 'auto';
}

let allumage: Promise<void> = Promise.resolve();
/** L'une après l'autre : deux choix rapides ne laissent jamais une caméra allumée derrière. */
function allumerCameras(): Promise<void> {
  allumage = allumage.then(allumer, allumer);
  return allumage;
}

async function allumer(): Promise<void> {
  arreter(fluxFace);
  arreter(fluxCote);
  fluxFace = null;
  fluxCote = null;
  temoin(false);
  // Les noms sont lus sans rien allumer.
  interdites = (await pont.reglages())?.interdites ?? interdites;
  const choix = choisirWebcams((await webcams()).map((d) => d.label), { camFace, camGauche }, interdites);
  if ('raison' in choix) {
    dire(choix.raison, { erreur: true, duree: 0 });
    await remplirListes();
    return;
  }
  try {
    fluxFace = await ouvrirWebcam(choix.face);
  } catch (error) {
    const nom = error instanceof DOMException ? error.name : '';
    dire(
      nom === 'NotAllowedError'
        ? 'Windows refuse la caméra : Paramètres → Confidentialité → Caméra, autorise les applications de bureau.'
        : nom === 'NotFoundError'
          ? 'Je ne trouve aucune webcam sur ce PC.'
          : nom === 'NotReadableError'
            ? 'La webcam est prise par une autre application. Ferme-la, puis rouvre le Holo desk.'
            : `La webcam ne s’ouvre pas (${nom || String(error)}).`,
      { erreur: true, duree: 0 },
    );
    return;
  }
  if (ferme) return arreter(fluxFace);
  video.srcObject = fluxFace;
  await video.play().catch(() => undefined);
  temoin(true);
  const reglages = fluxFace.getVideoTracks()[0]?.getSettings();
  if (reglages?.width && reglages.height) rapport = reglages.width / reglages.height;
  moteur.changerRapport(rapport);
  profondeur = new SuiviProfondeur(rapport);
  cadrer();

  const perdue = 'La webcam de gauche ne s’ouvre pas : je continue avec celle d’en face seule (profondeur moins précise).';
  if (choix.gaucheManque) dire(perdue, { erreur: true, duree: 9000 });
  if (choix.gauche) {
    try {
      fluxCote = await ouvrirWebcam(choix.gauche);
      videoCote.srcObject = fluxCote;
      await videoCote.play().catch(() => undefined);
      suiviCote ??= await SuiviMains.creer();
      const flux = fluxCote;
      // Débranchée : c'est dit, et la taille de la main prend le relais.
      flux.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (fluxCote !== flux) return;
        fluxCote = null;
        mainsCote = [];
        dire('La webcam de gauche ne répond plus : je continue avec celle d’en face seule (profondeur moins précise).', { erreur: true, duree: 9000 });
        void remplirListes();
      });
    } catch {
      arreter(fluxCote);
      fluxCote = null;
      dire(perdue, { erreur: true, duree: 9000 });
    }
  }
  await remplirListes();
}

async function remplirListes(): Promise<void> {
  const noms = (await webcams()).map((d) => d.label).filter((nom) => webcamHoloPermise(nom, interdites));
  const face = fluxFace?.getVideoTracks()[0]?.label ?? '';
  const remplir = (id: string, choisi: string, vide: string | null) => {
    const liste = $<HTMLSelectElement>(id);
    liste.replaceChildren();
    if (vide !== null) liste.append(new Option(vide, ''));
    for (const nom of noms) liste.append(new Option(nom, nom));
    liste.value = noms.includes(choisi) ? choisi : '';
  };
  remplir('camFace', face, face ? null : 'À choisir');
  remplir('camGauche', fluxCote ? camGauche : '', 'Aucune (une seule webcam)');
  $('profondeurEtat').textContent = !fluxCote
    ? 'Profondeur : une seule webcam, d’après la taille de ta main. Moins précis.'
    : reglage
      ? `Profondeur : deux webcams, réglage du ${reglage.faitLe || 'jour'}.`
      : 'Profondeur : deux webcams, mais le réglage n’est pas fait. En attendant : la taille de ta main (moins précis).';
  $<HTMLButtonElement>('regler').disabled = !fluxCote;
  $<HTMLButtonElement>('oublier').disabled = !reglage;
}

// ── le réglage de profondeur ───────────────────────────────────────────────────────────────────

let etalonnage: { etape: number; debut: number; mesures: MesureReglage[]; face: number[]; cote: number[] } | null = null;
const ATTENTE_MS = 3500;
const MESURE_MS = 1200;

function commencerReglage(): void {
  if (!fluxCote) return;
  // Les gestes ne sont plus lus pendant le réglage : ni « pincé », ni pièce tenue à l'écran.
  sortie = null;
  etalonnage = { etape: 0, debut: performance.now(), mesures: [], face: [], cote: [] };
  $('reglages').classList.remove('ouvert');
  $('etalonnage').classList.add('ouvert');
}

function finirReglage(texte: string, erreur: boolean): void {
  etalonnage = null;
  $('etalonnage').classList.remove('ouvert');
  dire(texte, { erreur, duree: 9000 });
  void remplirListes();
}

function avancerReglage(t: number): void {
  const e = etalonnage;
  if (!e) return;
  const position = POSITIONS_REGLAGE[e.etape]!;
  const ecoule = t - e.debut;
  $('etalonnageTexte').textContent = `${e.etape + 1} sur 4 — ${CONSIGNES_REGLAGE[position]}`;
  if (ecoule < ATTENTE_MS) {
    $('etalonnageSous').textContent = `Une seule main, ouverte. Je mesure dans ${Math.ceil((ATTENTE_MS - ecoule) / 1000)} s…`;
    return;
  }
  $('etalonnageSous').textContent = 'Ne bouge plus…';
  const face = mainsFace.filter(mainValide)[0];
  const cote = [...mainsCote.filter(mainValide)].sort((a, b) => tailleImage(b, rapport) - tailleImage(a, rapport))[0];
  if (face && cote) {
    e.face.push(placeMain(face));
    e.cote.push(placeMain(cote));
  }
  if (ecoule < ATTENTE_MS + MESURE_MS) return;
  if (e.face.length < 5) {
    // Les deux webcams doivent voir la main : on refait cette position.
    e.debut = t;
    e.face = [];
    e.cote = [];
    dire('Je ne vois pas ta main dans les deux webcams à la fois. On refait cette position.', { erreur: true });
    return;
  }
  const moyenne = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  e.mesures.push({ position, face: moyenne(e.face), cote: moyenne(e.cote) });
  e.etape += 1;
  e.debut = t;
  e.face = [];
  e.cote = [];
  if (e.etape < POSITIONS_REGLAGE.length) return;
  const d = new Date();
  const jour = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const calcul = calculerReglage(e.mesures, jour);
  if (!calcul.ok) return finirReglage(calcul.raison, true);
  reglage = calcul.reglage;
  etalonnage = null;
  void pont.garderProfondeur(reglage).catch(() => false).then((garde) =>
    garde
      ? finirReglage('Réglage de profondeur enregistré. Avance et recule la main en tenant la pièce pour voir.', false)
      : finirReglage('Le réglage marche, mais je n’ai pas pu l’enregistrer : il sera à refaire à la prochaine ouverture.', true),
  );
}

// ── le dessin ──────────────────────────────────────────────────────────────────────────────────

const OS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

function dessinerMains(): void {
  const ratio = window.devicePixelRatio || 1;
  const largeur = Math.max(1, Math.round(toileMains.clientWidth * ratio));
  const hauteur = Math.max(1, Math.round(toileMains.clientHeight * ratio));
  if (toileMains.width !== largeur || toileMains.height !== hauteur) {
    toileMains.width = largeur;
    toileMains.height = hauteur;
  }
  const c = toileMains.getContext('2d');
  if (!c) return;
  c.clearRect(0, 0, largeur, hauteur);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  mainsFace.forEach((main, i) => {
    const etat = sortie?.mains[i];
    c.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    c.lineWidth = 2 * ratio;
    c.beginPath();
    for (const [a, b] of OS) {
      c.moveTo(main.points[a]!.x * largeur, main.points[a]!.y * hauteur);
      c.lineTo(main.points[b]!.x * largeur, main.points[b]!.y * hauteur);
    }
    c.stroke();
    // Le pouce et l'index, par-dessus la pièce : gris ouverts, verts pincés, jaunes quand ils la tiennent.
    const couleur = etat?.tient ? '#ffd45c' : etat?.pincee ? '#63e6a0' : 'rgba(200, 220, 240, 0.9)';
    for (const [epais, trait] of [[8, 'rgba(0, 0, 0, 0.55)'], [4.5, couleur]] as const) {
      c.strokeStyle = trait;
      c.lineWidth = epais * ratio;
      for (const doigt of [[2, 3, 4], [5, 6, 7, 8]]) {
        c.beginPath();
        doigt.forEach((point, rang) => c[rang ? 'lineTo' : 'moveTo'](main.points[point]!.x * largeur, main.points[point]!.y * hauteur));
        c.stroke();
      }
    }
    c.fillStyle = couleur;
    for (const bout of [4, 8]) {
      c.beginPath();
      c.arc(main.points[bout]!.x * largeur, main.points[bout]!.y * hauteur, (etat?.pincee ? 9 : 6) * ratio, 0, Math.PI * 2);
      c.fill();
    }
    if (!etat) return;
    // Ce que Jarvis croit de cette main, écrit à côté des doigts, jamais hors de l'image.
    const mot = etat.pincee ? 'pincé' : 'ouvert';
    c.font = `600 ${15 * ratio}px system-ui, sans-serif`;
    c.textBaseline = 'middle';
    const large = c.measureText(mot).width;
    const x = Math.max(4 * ratio, Math.min(largeur - large - 8 * ratio, etat.pince.x * largeur + 22 * ratio));
    const y = Math.max(14 * ratio, Math.min(hauteur - 14 * ratio, etat.pince.y * hauteur - 24 * ratio));
    c.lineWidth = 4 * ratio;
    c.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    c.strokeText(mot, x, y);
    c.fillText(mot, x, y);
  });
}

function afficherCotes(): void {
  if (!piece || !sortie) return;
  const cotes = cotesEnDirect(piece.tailleMm, sortie.pose.echelle, { arrondi, volume: volumeDe(piece), ...(piece.minimum ? { minimum: piece.minimum } : {}) });
  refus = cotes.phrase !== null;
  cotes.cotes.forEach((cote, i) => {
    const ligne = $(`cote${i}`);
    ligne.lastElementChild!.textContent = cote.texte;
    ligne.classList.toggle('refus', cote.etat !== 'ok');
    ligne.classList.toggle('actif', sortie!.mode === 'agrandir' || (sortie!.mode === 'etirer' && sortie!.axe === i));
  });
  $('alerte').textContent = cotes.phrase ?? '';
}

function afficherEtat(): void {
  const maintenant = performance.now();
  if (maintenant - mesure.depuis >= 1000) {
    mesure.parSeconde = Math.round((mesure.images * 1000) / (maintenant - mesure.depuis));
    mesure.images = 0;
    mesure.depuis = maintenant;
  }
  const mode =
    !sortie || !fluxFace
      ? ''
      : sortie.gelee
        ? 'Je ne vois plus ta main : la pièce t’attend.'
        : sortie.mode === 'tenue'
          ? 'Pièce tenue : bouge et tourne la main. Ouvre-la pour lâcher.'
          : sortie.mode === 'agrandir'
            ? 'Deux mains : écarte pour agrandir, rapproche pour rétrécir.'
            : sortie.mode === 'etirer'
              ? `Deux mains : tu étires ${['la longueur', 'la largeur', 'la hauteur'][sortie.axe ?? 0]}.`
              : mainsFace.length
                ? 'Pince la pièce (pouce et index) pour l’attraper.'
                : 'Montre tes mains à la webcam.';
  const cout = suivi ? ` · ${mesure.parSeconde} images/s · suivi ${mesure.suiviMs.toFixed(0)} ms (${suivi.calcul})` : '';
  $('etat').textContent = `${mode}${cout}`;
  $('revenir').style.width = `${Math.round((sortie?.revenir ?? 0) * 100)}%`;
}

/** La webcam de gauche, lue à chaque image de celle d'en face : les deux voient la main au même moment. */
function lireCote(t: number): void {
  if (suiviCote && fluxCote && videoCote.readyState >= 2 && videoCote.currentTime !== imageCote.temps) {
    imageCote = { temps: videoCote.currentTime, t };
    try {
      mainsCote = suiviCote.detecter(videoCote, t);
    } catch {
      mainsCote = [];
    }
  } else if (t - imageCote.t > COTE_FIGE_MS) mainsCote = [];
}

function boucle(): void {
  if (ferme) return;
  requestAnimationFrame(boucle);
  const t = performance.now();
  if (suivi && fluxFace && video.readyState >= 2 && video.currentTime !== dernierTemps) {
    dernierTemps = video.currentTime;
    derniereImage = t;
    const debut = performance.now();
    try {
      mainsFace = suivi.detecter(video, t);
    } catch {
      mainsFace = [];
    }
    lireCote(t);
    mesure.suiviMs = mesure.suiviMs * 0.9 + (performance.now() - debut) * 0.1;
    mesure.images += 1;
    if (etalonnage) {
      avancerReglage(t);
    } else {
      const vues = profondeur.mains(mainsFace, fluxCote ? mainsCote : null, fluxCote ? reglage : null, t);
      sortie = moteur.etape({ t, mains: vues.mains });
      suivreDoigt(t);
      for (const evenement of sortie.evenements) {
        if (evenement.type === 'lache' && evenement.change) redessiner(sortie.pose.echelle);
        else if (evenement.type === 'perdue') dire('Je ne vois plus ta main : la pièce reste où elle était.');
        else if (evenement.type === 'revenir') {
          if (evenement.dejaEnPlace) void annuler();
          else {
            remettre();
            dire('Pièce remise en place. Refais le geste pour revenir à la version d’avant.');
          }
        }
      }
    }
  }
  const pose = sortie?.pose ?? moteur.poseCourante();
  const tenue = sortie !== null && sortie.mode !== 'libre';
  scene.dessiner(pose, facteur, refus ? COULEUR_REFUS : tenue ? COULEUR_TENUE : COULEUR_PIECE, tenue || refus, tenue ? OPACITE_TENUE : 1);
  dessinerMains();
  afficherCotes();
  afficherEtat();
}

// ── démarrage ──────────────────────────────────────────────────────────────────────────────────

function fermer(): void {
  ferme = true;
  arreter(fluxFace);
  arreter(fluxCote);
  suivi?.fermer();
  suiviCote?.fermer();
  temoin(false);
}

async function demarrer(): Promise<void> {
  window.addEventListener('resize', cadrer);
  window.addEventListener('pagehide', fermer);
  $('fermer').addEventListener('click', () => {
    fermer();
    pont.fermer();
  });
  $('annuler').addEventListener('click', () => void annuler());
  $('remettre').addEventListener('click', remettre);
  $('importer').addEventListener('click', async () => {
    const reponse = await pont.importer();
    if (reponse) recevoir(reponse, false);
  });
  $('ouvrirReglages').addEventListener('click', () => $('reglages').classList.toggle('ouvert'));
  $('regler').addEventListener('click', commencerReglage);
  $('oublier').addEventListener('click', () => {
    reglage = null;
    void pont.garderProfondeur(null);
    void remplirListes();
  });
  const choisir = async () => {
    camFace = $<HTMLSelectElement>('camFace').value;
    camGauche = $<HTMLSelectElement>('camGauche').value;
    if (camGauche === camFace) camGauche = '';
    await pont.garderWebcams({ camFace, camGauche });
    await allumerCameras();
  };
  $('camFace').addEventListener('change', () => void choisir());
  $('camGauche').addEventListener('change', () => void choisir());
  pont.surEvenement((evenement) => {
    if (evenement.type === 'piece') void chargerPiece(false);
    else if (evenement.type === 'remettre') remettre();
    else if (evenement.type === 'zones') {
      zones = evenement.demande ? ajouterZones(zones, evenement.demande) : {};
      colorierZones();
    }
    else recevoir(evenement.reponse, true);
  });

  if (!scene.disponible) dire('L’affichage 3D (WebGL) est coupé sur cet écran : la pièce ne peut pas être dessinée.', { erreur: true, duree: 0 });
  cadrer();
  const reglages = await pont.reglages();
  if (reglages) {
    arrondi = reglages.arrondi;
    reglage = reglages.profondeur;
    camFace = reglages.camFace;
    camGauche = reglages.camGauche;
  }
  await chargerPiece(false);
  requestAnimationFrame(boucle);
  $('etat').textContent = 'Je prépare le suivi des mains…';
  try {
    suivi = await SuiviMains.creer();
  } catch {
    dire('Le suivi des mains ne démarre pas : ses fichiers manquent sur ce PC (réinstalle Jarvis Test).', { erreur: true, duree: 0 });
    return;
  }
  await allumerCameras();
}

void demarrer();
