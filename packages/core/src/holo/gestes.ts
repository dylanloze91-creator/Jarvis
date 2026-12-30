/**
 * Holo desk — les gestes : des points des mains, image par image, à ce que fait la pièce.
 *
 * Pur et testé sans caméra : `MoteurHolo.etape` reçoit l'heure et les mains vues, et rend l'état
 * (main libre, pièce tenue, deux mains, étirement) avec la place, la rotation et l'étirement de la pièce.
 *
 * Règles (cahier `docs/specs/holo-desk.md`, § 3) :
 *  - on attrape en **commençant** à pincer sur la pièce (une main déjà pincée qui passe devant
 *    n'attrape rien) ;
 *  - la pièce suit la main et tourne comme la paume, par rapport au moment où elle a été attrapée ;
 *  - ouvrir la main lâche ; une main perdue ne lâche rien : la pièce reste où elle était ;
 *  - deux mains qui pincent : en ligne avec un côté de la pièce = étirer ce côté seul ;
 *    en diagonale = agrandir ou rétrécir le tout ;
 *  - main ouverte face à l'écran, tenue une seconde = revenir.
 * Aucun geste n'imprime.
 */
import { tournerAvecLaMain } from './tourner.js';
import { ECart_TRES_OUVERT, suivrePince, type EtatPince } from './lacher.js';
import type { Vec3 } from '../atelier/stl.js';
import { FiltreVecteur } from './filtre.js';
import { ecartPince, mainOuverteFace, MAJEUR_BOUT, majeurMontre, mainValide, pointPince, reperePaume, type MainVue } from './mains.js';
import { depuisEcran, DOUCEUR_Z, imageVersScene, POSE_DEPART, rayonEcran, surEcran, Z_MAX, Z_MIN, type PoseHolo } from './scene.js';
import { colonne, redresser, type Mat3 } from './vecteurs.js';

/** Une main vue à cette image, avec sa profondeur déjà calculée (`profondeur.ts`). */
export interface MainHolo extends MainVue {
  /** Profondeur dans la scène (plus grand = plus près de l'écran). */
  z: number;
  /** La profondeur d'une main posée près de l'utilisateur, si le réglage la connaît. Sinon : la plus éloignée de l'écran, parmi les prises. */
  repos?: number;
}

export interface ImageMains {
  /** Heure de l'image, en millisecondes (seules les différences comptent). */
  t: number;
  mains: readonly MainHolo[];
}

export type ModeHolo = 'libre' | 'tenue' | 'agrandir' | 'etirer';

export type EvenementHolo =
  | { type: 'attrape' }
  /** La main s'est ouverte. `change` : la taille n'est plus celle fabriquée (à redessiner). */
  | { type: 'lache'; change: boolean }
  /** La main a disparu trop longtemps : la pièce reste où elle était, rien n'est redessiné. */
  | { type: 'perdue' }
  | { type: 'deux-mains'; mode: 'agrandir' | 'etirer'; axe: 0 | 1 | 2 | null }
  /** Geste « revenir ». `dejaEnPlace` : la pièce était déjà à sa place de départ (= version d'avant). */
  | { type: 'revenir'; dejaEnPlace: boolean };

/** Ce que le dessin montre d'une main. */
export interface MainDessinee {
  /** Point de pince dans l'image « comme à l'écran » (0 à 1). */
  pince: { x: number; y: number };
  pincee: boolean;
  /** Vrai si cette main tient la pièce. */
  tient: boolean;
}

export interface SortieHolo {
  mode: ModeHolo;
  pose: PoseHolo;
  /** Côté étiré en mode `etirer` (0 = longueur, 1 = largeur, 2 = hauteur). */
  axe: 0 | 1 | 2 | null;
  /** Vrai quand une main qui tenait la pièce n'est plus vue : la pièce attend, immobile. */
  gelee: boolean;
  mains: MainDessinee[];
  evenements: EvenementHolo[];
  /** De 0 à 1 : avancement du geste « revenir » (pour le montrer à l'écran). */
  revenir: number;
  /** Où le majeur tendu montre, dans l'image « comme à l'écran ». `null` : personne ne montre, ou la pièce est tenue. */
  montre: { x: number; y: number } | null;
}

export interface ReglageGestes {
  /** Rapport largeur ÷ hauteur de l'image de la webcam. */
  rapport: number;
  /** Taille de la pièce fabriquée, en mm. */
  tailleMm: Vec3;
  /** Unités de scène par mm (`facteurAffichage`). */
  facteur: number;
}

/** Doigts qui se rapprochent en dessous : c'est une pince. */
export const PINCE_ENTREE = 0.28;
/** Doigts qui s'écartent au-dessus : la pince est ouverte. Entre les deux, rien ne change. */
export const PINCE_SORTIE = 0.45;
/** La pince doit durer ce temps pour compter (un tremblement ne dure pas). */
export const PINCE_DELAI_MS = 60;
export const OUVERTURE_DELAI_MS = 120;
/** Une main qui tenait la pièce et qu'on ne voit plus : on l'attend ce temps-là. */
export const PERTE_MS = 1000;
/** Le geste « revenir » : main ouverte tenue ce temps. */
export const REVENIR_MS = 1000;
/** Après avoir lâché, la même main ne peut pas faire « revenir » tout de suite. */
export const REVENIR_APRES_PINCE_MS = 1500;
/** Une pince est « sur la pièce » dans ce rayon (en rayons de la pièce), au moins `PRISE_RAYON_MIN`. */
export const PRISE_MARGE = 1.15;
export const PRISE_RAYON_MIN = 0.14;
/** Pour étirer : la ligne entre les mains à moins de cet angle d'un côté de la pièce. */
export const ETIRER_ANGLE = 25;
/** Un côté vu presque de face (pointé vers la caméra) ne peut pas être étiré. */
export const ETIRER_VISIBLE = 0.5;
export const ECHELLE_MIN = 0.02;
export const ECHELLE_MAX = 50;
/** Attrapée à une autre profondeur que la sienne : la pièce rejoint la main en douceur, sans saut. */
const REJOINDRE_MS = 600;
/** Deux images de la même main sont rapprochées en dessous de cette distance (largeur d'image). */
const MEME_MAIN = 0.3;

interface Piste {
  id: number;
  vueA: number;
  /** Vraie à cette image. */
  visible: boolean;
  /** Vraie si la piste vient de revenir après une absence (il faut repartir de sa nouvelle place). */
  revenue: boolean;
  poignet: { x: number; y: number };
  pince: { x: number; y: number };
  z: number;
  repos: number | undefined;
  repere: Mat3 | null;
  pincee: boolean;
  /** Depuis quand l'écart des doigts contredit `pincee`. */
  contraireDepuis: number | null;
  /** Le suivi de l'ouverture des doigts (`lacher.ts`), tant que la main pince. */
  lacher: EtatPince | null;
  /** La pince a commencé sur la pièce. */
  surPiece: boolean;
  dernierePince: number;
  ouverteDepuis: number | null;
  /** Le geste « revenir » a déjà été donné : il faut refermer la main avant de le refaire. */
  revenirDonne: boolean;
  montre: { x: number; y: number } | null;
  filtreMontre: FiltreVecteur;
  filtrePoint: FiltreVecteur;
  filtreRepere: FiltreVecteur;
}

interface PriseUne {
  piste: number;
  ecran0: [number, number];
  /** Écart de profondeur entre la pièce et la main au moment de la prise, et l'heure de cette prise. */
  ecartZ: number;
  t0: number;
  repere0: Mat3 | null;
  pose0: PoseHolo;
}

interface PriseDeux {
  a: number;
  b: number;
  ecart0: number;
  milieu0: [number, number];
  pose0: PoseHolo;
}

function memeTaille(echelle: Vec3): boolean {
  return echelle.every((e) => Math.abs(e - 1) < 1e-3);
}

function poseEgale(a: PoseHolo, b: PoseHolo): boolean {
  return (
    a.position.every((x, i) => Math.abs(x - b.position[i]!) < 1e-3) &&
    a.rotation.every((x, i) => Math.abs(x - b.rotation[i]!) < 1e-3) &&
    a.echelle.every((x, i) => Math.abs(x - b.echelle[i]!) < 1e-3)
  );
}

export class MoteurHolo {
  private mode: ModeHolo = 'libre';
  private pose: PoseHolo = POSE_DEPART;
  private depart: PoseHolo = POSE_DEPART;
  private axe: 0 | 1 | 2 | null = null;
  private pistes: Piste[] = [];
  private prochaine = 1;
  private une: PriseUne | null = null;
  private deux: PriseDeux | null = null;
  /**
   * Sans réglage : la profondeur de la main où la pièce a sa taille normale, c'est-à-dire la prise faite le plus
   * près de l'utilisateur. Gardée d'une prise à l'autre : rien ne dérive.
   */
  private zNormale: number | null = null;
  /** Les mains de la dernière image, dans l'ordre où elles ont été données. */
  private vues: Piste[] = [];

  constructor(private reglage: ReglageGestes) {}

  /** La pose courante (pour dessiner avant la première image). */
  poseCourante(): PoseHolo {
    return this.pose;
  }

  /**
   * Une nouvelle pièce (ou la pièce redessinée) : sa taille fabriquée devient l'étirement 1.
   * `garderPlace` : elle reste où l'utilisateur l'a laissée (pièce redessinée après un geste).
   */
  changerPiece(tailleMm: Vec3, facteur: number, garderPlace: boolean): void {
    this.reglage = { ...this.reglage, tailleMm, facteur };
    this.pose = garderPlace ? { ...this.pose, echelle: [1, 1, 1] } : POSE_DEPART;
    this.depart = POSE_DEPART;
    if (!garderPlace) this.zNormale = null;
    this.lacherTout();
  }

  rapport(): number {
    return this.reglage.rapport;
  }

  changerRapport(rapport: number): void {
    this.reglage = { ...this.reglage, rapport };
    // Une autre webcam : les mains n'y ont pas la même taille.
    this.zNormale = null;
  }

  /** Bouton ou voix : la pièce revient à sa place de départ, à sa taille fabriquée. */
  remettreEnPlace(): void {
    this.pose = this.depart;
    this.zNormale = null;
    this.lacherTout();
  }

  private lacherTout(): void {
    this.mode = 'libre';
    this.axe = null;
    this.une = null;
    this.deux = null;
    // Une main encore pincée ne doit pas rattraper la pièce toute seule : il faut repincer.
    for (const p of this.pistes) p.surPiece = false;
  }

  etape(image: ImageMains): SortieHolo {
    const t = image.t;
    const evenements: EvenementHolo[] = [];
    this.suivre(image);

    const piste = (id: number | undefined) => this.pistes.find((p) => p.id === id);
    const tient = (p: Piste | undefined): p is Piste => Boolean(p) && p!.visible && p!.pincee && p!.surPiece;
    const perdue = (p: Piste | undefined) => !p || (!p.visible && t - p.vueA > PERTE_MS);
    let gelee = false;

    if (this.mode === 'libre') {
      const prises = this.pistes.filter((p) => tient(p));
      if (prises.length >= 2) this.prendreDeux(prises[0]!, prises[1]!, evenements);
      else if (prises.length === 1) {
        this.prendreUne(prises[0]!);
        evenements.push({ type: 'attrape' });
      }
    } else if (this.mode === 'tenue' && this.une) {
      const p = piste(this.une.piste);
      const autre = this.pistes.find((q) => q.id !== this.une!.piste && tient(q));
      if (perdue(p)) {
        this.lacherTout();
        evenements.push({ type: 'perdue' });
      } else if (!p!.visible) {
        gelee = true;
      } else if (!p!.pincee) {
        const change = !memeTaille(this.pose.echelle);
        this.lacherTout();
        evenements.push({ type: 'lache', change });
      } else if (autre) {
        this.prendreDeux(p!, autre, evenements);
      } else {
        if (p!.revenue) this.prendreUne(p!);
        // Les doigts commencent à s'ouvrir : la pièce ne bouge plus (sinon elle saute au moment de lâcher).
        if (p!.contraireDepuis === null) this.suivreUne(p!, t);
      }
    } else if ((this.mode === 'agrandir' || this.mode === 'etirer') && this.deux) {
      const a = piste(this.deux.a);
      const b = piste(this.deux.b);
      const lacheA = Boolean(a?.visible && !a.pincee);
      const lacheB = Boolean(b?.visible && !b.pincee);
      if (lacheA && lacheB) {
        const change = !memeTaille(this.pose.echelle);
        this.lacherTout();
        evenements.push({ type: 'lache', change });
      } else if (perdue(a) && perdue(b)) {
        this.lacherTout();
        evenements.push({ type: 'perdue' });
      } else if (lacheA || perdue(a)) {
        // Une main reste : elle tient la pièce seule, à la taille où on en était.
        if (tient(b)) this.prendreUne(b);
        else gelee = true;
      } else if (lacheB || perdue(b)) {
        if (tient(a)) this.prendreUne(a);
        else gelee = true;
      } else if (!a!.visible || !b!.visible) {
        gelee = true;
      } else {
        if (a!.revenue || b!.revenue) this.reprendreDeux(a!, b!);
        if (a!.contraireDepuis === null && b!.contraireDepuis === null) this.suivreDeux(a!, b!);
      }
    }

    const revenir = this.mode === 'libre' ? this.gesteRevenir(t, evenements) : 0;
    const tenues = new Set<number>([...(this.une ? [this.une.piste] : []), ...(this.deux ? [this.deux.a, this.deux.b] : [])]);
    return {
      mode: this.mode,
      pose: this.pose,
      axe: this.axe,
      gelee,
      mains: this.vues.map((p) => ({ pince: p.pince, pincee: p.pincee, tient: tenues.has(p.id) })),
      evenements,
      revenir,
      montre: this.mode === 'libre' ? (this.vues.find((p) => p.montre)?.montre ?? null) : null,
    };
  }

  /** Rapproche les mains vues des mains déjà suivies, lisse, et met à jour les pinces. */
  private suivre(image: ImageMains): void {
    const t = image.t;
    const { rapport } = this.reglage;
    for (const p of this.pistes) {
      p.visible = false;
      p.revenue = false;
    }
    this.vues = [];
    const libres = new Set(this.pistes);
    for (const main of image.mains.filter(mainValide).slice(0, 2)) {
      const poignet = { x: main.points[0]!.x, y: main.points[0]!.y };
      let proche: Piste | null = null;
      let ecart = MEME_MAIN;
      for (const p of libres) {
        const d = Math.hypot(p.poignet.x - poignet.x, p.poignet.y - poignet.y);
        if (d < ecart) {
          proche = p;
          ecart = d;
        }
      }
      const p: Piste =
        proche ??
        ({
          id: this.prochaine++,
          vueA: t,
          visible: true,
          revenue: false,
          poignet,
          pince: pointPince(main),
          z: main.z,
          repos: main.repos,
          repere: null,
          pincee: false,
          contraireDepuis: null,
          lacher: null,
          surPiece: false,
          dernierePince: -Infinity,
          ouverteDepuis: null,
          revenirDonne: false,
          montre: null,
          filtreMontre: new FiltreVecteur(2),
          filtrePoint: new FiltreVecteur(3),
          filtreRepere: new FiltreVecteur(9),
        } satisfies Piste);
      if (proche) libres.delete(proche);
      else this.pistes.push(p);
      // Revenue après une absence : le lissage repart de la nouvelle place (pas de glissade).
      // De même quand la profondeur ne vient plus de la même source (réglage oublié, webcam de gauche coupée).
      if (proche && (t - p.vueA > 250 || (p.repos === undefined) !== (main.repos === undefined))) {
        p.revenue = true;
        p.filtrePoint.oublier();
        p.filtreRepere.oublier();
      }
      this.vues.push(p);
      p.repos = main.repos;
      p.visible = true;
      p.vueA = t;
      p.poignet = poignet;
      const brut = pointPince(main);
      const [x, y, z] = p.filtrePoint.filtrer([brut.x, brut.y, main.z], t);
      p.pince = { x, y };
      p.z = z;
      const repere = reperePaume(main, rapport);
      p.repere = repere ? redresser(p.filtreRepere.filtrer([...repere], t) as Mat3) : null;

      // La pince, avec deux seuils et un délai : un tremblement ne la fait ni entrer ni sortir.
      const e = ecartPince(main, rapport);
      // Le majeur qui montre n'attrape pas, même si le pouce touche l'index replié ; une prise déjà faite continue.
      const montre = !p.pincee && majeurMontre(main, rapport);
      const bout = main.points[MAJEUR_BOUT]!;
      if (montre) {
        const [mx, my] = p.filtreMontre.filtrer([bout.x, bout.y], t);
        p.montre = { x: mx!, y: my! };
      } else {
        p.montre = null;
        p.filtreMontre.oublier();
      }
      const veut = p.pincee ? e <= PINCE_SORTIE : e < PINCE_ENTREE && !montre;
      if (veut === p.pincee) p.contraireDepuis = null;
      else {
        p.contraireDepuis ??= t;
        if (t - p.contraireDepuis >= (p.pincee ? OUVERTURE_DELAI_MS : PINCE_DELAI_MS)) {
          p.pincee = veut;
          p.contraireDepuis = null;
          // C'est au moment où la pince commence qu'on regarde si elle est sur la pièce.
          p.surPiece = veut && this.surLaPiece(p.pince);
          p.lacher = veut ? { pincee: true, sousSeuilDepuis: null, plancher: e, netDepuis: null, precedent: { ecart: e, t } } : null;
        }
      }
      // Le lâcher part aussi dès que les doigts s'ouvrent nettement, vite ou lentement, sans attendre le grand écart
      // (carte 08a ; calcul de `lacher.ts`, écrit par Qwen 4, mission 6). Une image seule ne lâche jamais : l'écart est
      // borné juste sous « très ouvert », la règle qui lâchait sur une seule image (limite relevée par le testeur).
      if (p.pincee && p.lacher) {
        p.lacher = suivrePince(p.lacher, { ecart: Math.min(e, ECart_TRES_OUVERT - 0.01), t });
        if (!p.lacher.pincee) {
          p.pincee = false;
          p.contraireDepuis = null;
          p.surPiece = false;
          p.lacher = null;
        }
      }
      if (p.pincee) p.dernierePince = t;
      const ouverte = !p.pincee && mainOuverteFace(main, rapport);
      p.ouverteDepuis = ouverte ? (p.ouverteDepuis ?? t) : null;
      if (!ouverte) p.revenirDonne = false;
    }
    // Une main qu'on n'a plus vue depuis longtemps est oubliée.
    this.pistes = this.pistes.filter((p) => p.visible || t - p.vueA <= Math.max(PERTE_MS, 2000));
  }

  private surLaPiece(pince: { x: number; y: number }): boolean {
    const { rapport, tailleMm, facteur } = this.reglage;
    const [x, y] = imageVersScene(pince, rapport);
    const [cx, cy] = surEcran(this.pose.position);
    const rayon = Math.max(PRISE_RAYON_MIN, rayonEcran(this.pose, tailleMm, facteur) * PRISE_MARGE);
    return Math.hypot(x - cx, y - cy) <= rayon;
  }

  /** La profondeur de la pièce pour cette main : douce, et comptée depuis la main posée près de lui. */
  private profondeurVoulue(p: Piste): number {
    const normale = p.repos ?? (this.zNormale ??= p.z);
    return Math.min(Z_MAX, Math.max(Z_MIN, DOUCEUR_Z * (p.z - normale)));
  }

  private prendreUne(p: Piste): void {
    this.mode = 'tenue';
    this.axe = null;
    this.deux = null;
    // Première prise bras tendu, puis une autre près de lui : c'est la seconde qui dit la taille normale.
    if (p.repos === undefined) this.zNormale = Math.min(this.zNormale ?? p.z, p.z);
    this.une = { piste: p.id, ecran0: imageVersScene(p.pince, this.reglage.rapport), ecartZ: this.pose.position[2] - this.profondeurVoulue(p), t0: p.vueA, repere0: p.repere, pose0: this.pose };
  }

  private suivreUne(p: Piste, t: number): void {
    const prise = this.une!;
    const ecran = imageVersScene(p.pince, this.reglage.rapport);
    const depart = surEcran(prise.pose0.position);
    const z = Math.min(Z_MAX, Math.max(Z_MIN, this.profondeurVoulue(p) + prise.ecartZ * Math.exp(-(t - prise.t0) / REJOINDRE_MS)));
    const position = depuisEcran([depart[0] + ecran[0] - prise.ecran0[0], depart[1] + ecran[1] - prise.ecran0[1]], z);
    // La pièce tourne deux fois plus que la paume, d'une image à l'autre (tâche 08a) : un poignet ne fait qu'un quart de
    // tour. Une main qui tremble ne compte pas, et lâcher puis reprendre continue d'où la pièce en était.
    let rotation = this.pose.rotation;
    if (p.repere && prise.repere0) {
      const tourne = tournerAvecLaMain({ repere: prise.repere0, rotation }, p.repere);
      prise.repere0 = tourne.repere;
      rotation = tourne.rotation;
    } else if (p.repere && !prise.repere0) prise.repere0 = p.repere;
    this.pose = { position, rotation, echelle: prise.pose0.echelle };
  }

  private prendreDeux(a: Piste, b: Piste, evenements: EvenementHolo[]): void {
    const { rapport } = this.reglage;
    const pa = imageVersScene(a.pince, rapport);
    const pb = imageVersScene(b.pince, rapport);
    const ligne: [number, number] = [pb[0] - pa[0], pb[1] - pa[1]];
    const longueur = Math.hypot(ligne[0], ligne[1]) || 1;
    // Le côté de la pièce le plus proche de la ligne entre les deux mains, s'il est bien en ligne.
    let axe: 0 | 1 | 2 | null = null;
    let meilleur = Math.cos((ETIRER_ANGLE * Math.PI) / 180);
    for (const i of [0, 1, 2] as const) {
      const c = colonne(this.pose.rotation, i);
      const vu = Math.hypot(c[0], c[1]);
      if (vu < ETIRER_VISIBLE) continue;
      const aligne = Math.abs((c[0] * ligne[0] + c[1] * ligne[1]) / (vu * longueur));
      if (aligne >= meilleur) {
        meilleur = aligne;
        axe = i;
      }
    }
    this.mode = axe === null ? 'agrandir' : 'etirer';
    this.axe = axe;
    this.une = null;
    this.deux = { a: a.id, b: b.id, ecart0: 0, milieu0: [0, 0], pose0: this.pose };
    this.reprendreDeux(a, b);
    evenements.push({ type: 'deux-mains', mode: this.mode, axe });
  }

  /** Repart de la place actuelle des deux mains (au début, ou quand une main revient). */
  private reprendreDeux(a: Piste, b: Piste): void {
    const { rapport } = this.reglage;
    const pa = imageVersScene(a.pince, rapport);
    const pb = imageVersScene(b.pince, rapport);
    this.deux = {
      a: a.id,
      b: b.id,
      ecart0: Math.max(1e-3, Math.hypot(pb[0] - pa[0], pb[1] - pa[1])),
      milieu0: [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2],
      pose0: this.pose,
    };
  }

  private suivreDeux(a: Piste, b: Piste): void {
    const prise = this.deux!;
    const { rapport } = this.reglage;
    const pa = imageVersScene(a.pince, rapport);
    const pb = imageVersScene(b.pince, rapport);
    const f = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) / prise.ecart0;
    const borne = (x: number) => Math.min(ECHELLE_MAX, Math.max(ECHELLE_MIN, x));
    const e0 = prise.pose0.echelle;
    const echelle: Vec3 = this.axe === null ? [borne(e0[0] * f), borne(e0[1] * f), borne(e0[2] * f)] : [e0[0], e0[1], e0[2]];
    if (this.axe !== null) echelle[this.axe] = borne(e0[this.axe] * f);
    // La pièce suit le milieu des deux mains.
    const depart = surEcran(prise.pose0.position);
    const milieu: [number, number] = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
    const position = depuisEcran([depart[0] + milieu[0] - prise.milieu0[0], depart[1] + milieu[1] - prise.milieu0[1]], prise.pose0.position[2]);
    this.pose = { position, rotation: prise.pose0.rotation, echelle };
  }

  private gesteRevenir(t: number, evenements: EvenementHolo[]): number {
    let avancement = 0;
    for (const p of this.pistes) {
      if (!p.visible || p.ouverteDepuis === null || p.revenirDonne) continue;
      // Juste après avoir lâché, la main est souvent encore ouverte : ça ne compte pas.
      const debut = Math.max(p.ouverteDepuis, p.dernierePince + REVENIR_APRES_PINCE_MS);
      const part = (t - debut) / REVENIR_MS;
      if (part >= 1) {
        // Les deux mains ouvertes ensemble : un seul geste, pas « remettre » puis « version d'avant ».
        for (const autre of this.pistes) if (autre.ouverteDepuis !== null) autre.revenirDonne = true;
        const dejaEnPlace = poseEgale(this.pose, this.depart);
        this.pose = this.depart;
        this.zNormale = null;
        evenements.push({ type: 'revenir', dejaEnPlace });
        return 0;
      }
      avancement = Math.max(avancement, part);
    }
    return Math.max(0, avancement);
  }
}
