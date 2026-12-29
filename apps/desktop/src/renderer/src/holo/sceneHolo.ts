/**
 * Holo desk — le dessin de la pièce par-dessus la vidéo. WebGL sans bibliothèque : les aides
 * (compilation, tampons, éclairage de la pièce, traits) sont celles de la visionneuse de l'atelier.
 *
 * Ici, la pièce n'est pas posée sur le plateau : elle flotte dans l'image, à la place, la rotation
 * et l'étirement que donnent les gestes (`PoseHolo`, calculée dans le cœur).
 */
import { areteBoite, matriceCameraHolo, matricePiece, multiplier, type Maillage, type PoseHolo, type Vec3 } from '@jarvis/core';
import { compiler, FS_LIGNE, FS_PIECE, tampon, VS_LIGNE, type Programme } from '../components/atelier/visionneuse';

const VS_PIECE_HOLO = `
attribute vec3 aPosition;
attribute vec3 aNormale;
uniform mat4 uMatrice;
uniform mat3 uNormales;
varying vec3 vNormale;
void main() {
  vNormale = uNormales * aNormale;
  gl_Position = uMatrice * vec4(aPosition, 1.0);
}`;

/** Celui de l'atelier, avec une transparence : on voit ses doigts derrière la pièce tenue. */
const FS_PIECE_HOLO = FS_PIECE.replace('uniform vec3 uCouleur;', 'uniform vec3 uCouleur;\nuniform float uOpacite;').replace(/, 1\.0\);\s*\}\s*$/, ', uOpacite);\n}');
/** Pièce tenue : la part qu'elle cache de la vidéo. */
export const OPACITE_TENUE = 0.55;

export type CouleurHolo = [number, number, number];
export const COULEUR_PIECE: CouleurHolo = [0.32, 0.78, 0.9];
export const COULEUR_TENUE: CouleurHolo = [0.98, 0.82, 0.3];
export const COULEUR_REFUS: CouleurHolo = [0.95, 0.3, 0.3];

export class SceneHolo {
  readonly disponible: boolean;
  private readonly gl: WebGLRenderingContext | null;
  private readonly piece: Programme | null = null;
  private readonly ligne: Programme | null = null;
  private maillage: { positions: WebGLBuffer; normales: WebGLBuffer; n: number; centre: Vec3; boite: WebGLBuffer; nBoite: number } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    } catch {
      gl = null;
    }
    this.gl = gl;
    if (!gl) {
      this.disponible = false;
      return;
    }
    try {
      this.piece = compiler(gl, VS_PIECE_HOLO, FS_PIECE_HOLO, ['aPosition', 'aNormale'], ['uMatrice', 'uNormales', 'uCouleur', 'uOpacite', 'uVersCamera']);
      this.ligne = compiler(gl, VS_LIGNE, FS_LIGNE, ['aPosition'], ['uMatrice', 'uDecalage', 'uCouleur']);
    } catch {
      this.disponible = false;
      return;
    }
    this.disponible = true;
  }

  /** Le centre de la pièce affichée, en mm (pour `matricePiece`). */
  afficher(maillage: Maillage | null): void {
    const gl = this.gl;
    if (!gl || !this.disponible) return;
    if (this.maillage) {
      gl.deleteBuffer(this.maillage.positions);
      gl.deleteBuffer(this.maillage.normales);
      gl.deleteBuffer(this.maillage.boite);
      this.maillage = null;
    }
    if (!maillage || maillage.triangles === 0) return;
    const boite = areteBoite(maillage.min, maillage.max);
    this.maillage = {
      positions: tampon(gl, maillage.positions),
      normales: tampon(gl, maillage.normales),
      n: maillage.triangles * 3,
      centre: [(maillage.min[0] + maillage.max[0]) / 2, (maillage.min[1] + maillage.max[1]) / 2, (maillage.min[2] + maillage.max[2]) / 2],
      boite: tampon(gl, boite),
      nBoite: boite.length / 3,
    };
  }

  dessiner(pose: PoseHolo, facteur: number, couleur: CouleurHolo, contour: boolean, opacite = 1): void {
    const gl = this.gl;
    if (!gl || !this.piece || !this.ligne) return;
    const ratio = window.devicePixelRatio || 1;
    const largeur = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    const hauteur = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width !== largeur || this.canvas.height !== hauteur) {
      this.canvas.width = largeur;
      this.canvas.height = hauteur;
    }
    gl.viewport(0, 0, largeur, hauteur);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.maillage) return;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const m = multiplier(matriceCameraHolo(largeur / hauteur), matricePiece(pose, this.maillage.centre, facteur));

    gl.useProgram(this.piece.programme);
    gl.uniformMatrix4fv(this.piece.uniformes.uMatrice!, false, m);
    // Normales : rotation × (1 ÷ étirement), en colonnes pour WebGL.
    const r = pose.rotation;
    const e = pose.echelle;
    gl.uniformMatrix3fv(
      this.piece.uniformes.uNormales!,
      false,
      Float32Array.from([r[0]! / e[0], r[3]! / e[0], r[6]! / e[0], r[1]! / e[1], r[4]! / e[1], r[7]! / e[1], r[2]! / e[2], r[5]! / e[2], r[8]! / e[2]]),
    );
    gl.uniform3fv(this.piece.uniformes.uCouleur!, couleur);
    gl.uniform1f(this.piece.uniformes.uOpacite!, opacite);
    gl.uniform3f(this.piece.uniformes.uVersCamera!, 0, 0, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.maillage.positions);
    gl.enableVertexAttribArray(this.piece.attributs.aPosition!);
    gl.vertexAttribPointer(this.piece.attributs.aPosition!, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.maillage.normales);
    gl.enableVertexAttribArray(this.piece.attributs.aNormale!);
    gl.vertexAttribPointer(this.piece.attributs.aNormale!, 3, gl.FLOAT, false, 0, 0);
    // D'abord la profondeur seule, puis la face la plus proche : ses parois arrière ne se voient pas à travers.
    // Sans mélange : la transparence écrite est celle que la page montre sur la vidéo.
    gl.disable(gl.BLEND);
    gl.depthFunc(gl.LEQUAL);
    if (opacite < 1) {
      gl.colorMask(false, false, false, false);
      gl.drawArrays(gl.TRIANGLES, 0, this.maillage.n);
      gl.colorMask(true, true, true, true);
    }
    gl.drawArrays(gl.TRIANGLES, 0, this.maillage.n);
    gl.enable(gl.BLEND);
    gl.disableVertexAttribArray(this.piece.attributs.aNormale!);

    if (contour) {
      gl.useProgram(this.ligne.programme);
      gl.uniformMatrix4fv(this.ligne.uniformes.uMatrice!, false, m);
      gl.uniform3f(this.ligne.uniformes.uDecalage!, 0, 0, 0);
      gl.uniform4f(this.ligne.uniformes.uCouleur!, couleur[0], couleur[1], couleur[2], 0.9);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.maillage.boite);
      gl.enableVertexAttribArray(this.ligne.attributs.aPosition!);
      gl.vertexAttribPointer(this.ligne.attributs.aPosition!, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, this.maillage.nBoite);
    }
  }
}
