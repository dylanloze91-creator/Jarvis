/** Ils se lèvent, marchent jusqu'à la table, s'assoient, parlent, et rentrent. Aucune décision ici : on leur dit qui et quand. */
import { doux } from './pose.js';
import { aCote, longueur } from './plan.js';

const VITESSE = 1.15; // mètres par seconde
const LEVER = 0.9; // secondes
const DECALAGE = 1.4; // ils ne partent pas tous d'un bloc
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Le trajet le plus court d'un siège à un autre, en essayant les deux côtés de chaque chaise. */
export function trajet(plan, de, a) {
  let mieux = null;
  for (const x of aCote(de))
    for (const y of aCote(a)) {
      const c = plan.chemin(x, y);
      if (c && (!mieux || longueur(c) < longueur(mieux))) mieux = c;
    }
  return mieux;
}

export class Acteur {
  constructor(plan, cle, poste) {
    this.plan = plan;
    this.cle = cle;
    this.poste = poste;
    this.g = poste.perso;
    this.vie = this.g.userData.vie;
    this.maison = { x: poste.x, z: poste.z, ry: poste.ry };
    this.ici = this.maison;
    this.etapes = [];
    this.debout = 0;
    this.pas = 0;
    this.geste = 0;
  }

  get aSonBureau() {
    return this.ici === this.maison && !this.etapes.length;
  }

  aller(siege, attente = 0) {
    const route = trajet(this.plan, this.ici, siege);
    if (!route) return false;
    const depart = this.ici;
    this.ici = siege;
    const cap = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
    const sortie = cap(route[0], route[1]);
    this.etapes = [
      { genre: 'attendre', reste: attente },
      { genre: 'lever', k: 0, de: depart, a: { ...route[0], ry: sortie } },
      ...route.slice(1).map((p) => ({ genre: 'marcher', vers: p })),
      { genre: 'asseoir', k: 0, a: siege },
    ];
    return true;
  }

  maj(dt) {
    const e = this.etapes[0];
    if (!e) return false;
    const { position, rotation } = this.g;
    let allure = 0;
    if (e.genre === 'attendre') {
      e.reste -= dt;
      if (e.reste <= 0) this.etapes.shift();
      return false;
    }
    if (e.genre === 'lever' || e.genre === 'asseoir') {
      e.de ??= { x: position.x, z: position.z, ry: rotation.y };
      e.k = Math.min(1, e.k + dt / LEVER);
      const k = doux(e.k);
      position.x = e.de.x + (e.a.x - e.de.x) * k;
      position.z = e.de.z + (e.a.z - e.de.z) * k;
      rotation.y = e.de.ry + angle(e.a.ry - e.de.ry) * k;
      this.debout = e.genre === 'lever' ? e.k : 1 - e.k;
      if (e.k >= 1) this.etapes.shift();
    } else {
      const dx = e.vers.x - position.x;
      const dz = e.vers.z - position.z;
      const d = Math.hypot(dx, dz);
      const avance = Math.min(d, VITESSE * dt);
      if (d > 1e-6) {
        position.x += (dx / d) * avance;
        position.z += (dz / d) * avance;
        rotation.y += angle(Math.atan2(dx, dz) - rotation.y) * Math.min(1, dt * 8);
      }
      this.pas += (avance / this.vie.taille) * (Math.PI / 0.56);
      this.marche = Math.min(1, (this.marche ?? 0) + dt * 5);
      allure = this.marche;
      if (d - avance < 1e-3) this.etapes.shift();
      if (this.etapes[0]?.genre !== 'marcher') this.marche = 0;
    }
    this.vie.poser({ debout: this.debout, pas: this.pas, allure });
    return true;
  }
}

export class Table {
  /** `surBouge(cle, aSonBureau)` : quelqu'un quitte sa place ou la retrouve. */
  constructor(plan, postes, surBouge) {
    this.plan = plan;
    this.acteurs = Object.fromEntries(Object.entries(postes).filter(([, p]) => p.perso && !p.chef).map(([cle, p]) => [cle, new Acteur(plan, cle, p)]));
    this.surBouge = surBouge;
    this.presents = [];
    this.reste = 0;
    this.temps = 0;
  }

  get libre() {
    return !this.presents.length && Object.values(this.acteurs).every((a) => a.aSonBureau);
  }

  get tousAssis() {
    return this.presents.length > 0 && this.presents.every((a) => !a.etapes.length);
  }

  /** `secondes` : le temps passé à table, une fois tous assis. */
  reunir(cles, secondes) {
    const libres = [...this.plan.SIEGES];
    this.presents = [];
    for (const cle of cles) {
      const a = this.acteurs[cle];
      const loin = (s) => Math.hypot(s.x - a.ici.x, s.z - a.ici.z);
      const siege = a && libres.sort((x, y) => loin(x) - loin(y)).find((s) => a.aller(s, this.presents.length * DECALAGE));
      if (!siege) continue;
      libres.splice(libres.indexOf(siege), 1);
      this.presents.push(a);
      this.surBouge(cle, false);
    }
    this.reste = secondes;
    this.temps = 0;
    return this.presents.length > 0;
  }

  /** Un nouveau : il se lève de la table et va s'asseoir à son bureau pour la première fois. */
  arriver(cle) {
    const a = this.acteurs[cle];
    const siege = a && [...this.plan.SIEGES].sort((x, y) => Math.hypot(y.x - a.ici.x, y.z - a.ici.z) - Math.hypot(x.x - a.ici.x, x.z - a.ici.z)).find((s) => trajet(this.plan, s, a.maison));
    if (!siege) return;
    a.ici = siege;
    Object.assign(a.g.position, { x: siege.x, z: siege.z });
    a.g.rotation.y = siege.ry;
    a.aller(a.maison, 0.6);
    this.surBouge(cle, false);
  }

  separer() {
    this.presents.forEach((a, i) => {
      a.geste = 0;
      a.vie.regard = 0;
      a.vie.poser({ debout: 0 });
      a.aller(a.maison, i * DECALAGE);
    });
    this.presents = [];
  }

  /** Avance de `dt` secondes. Vrai si quelqu'un a changé de place. */
  maj(dt) {
    let bouge = false;
    for (const a of Object.values(this.acteurs)) {
      const loin = !a.aSonBureau;
      bouge = a.maj(dt) || bouge;
      if (loin && a.aSonBureau) this.surBouge(a.cle, true);
    }
    if (!this.tousAssis) return bouge;
    this.temps += dt;
    this.reste -= dt;
    // Un seul explique à la fois : le premier surtout, puisque c'est lui qui apporte la carte.
    const parle = this.presents[Math.floor(this.temps / 6) % this.presents.length];
    for (const a of this.presents) {
      a.geste += ((a === parle ? 0.75 + 0.25 * Math.sin(this.temps * 2.6) : 0) - a.geste) * Math.min(1, dt * 4);
      const vers = a === parle ? (this.presents.length > 1 ? this.presents.find((x) => x !== a).g.position : this.plan.TABLE) : parle.g.position;
      const but = angle(Math.atan2(vers.x - a.g.position.x, vers.z - a.g.position.z) - a.g.rotation.y);
      a.vie.regard += (Math.max(-0.95, Math.min(0.95, but)) - a.vie.regard) * Math.min(1, dt * 4);
      a.vie.poser({ debout: 0, geste: a.geste });
    }
    if (this.reste <= 0) this.separer();
    return bouge;
  }
}
