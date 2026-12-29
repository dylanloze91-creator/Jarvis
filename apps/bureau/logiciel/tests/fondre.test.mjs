import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { fondre } from '../src/fondre.js';

test('les pièces immobiles d’une même matière ne font plus qu’un objet, à la même place', () => {
  const bois = new THREE.MeshStandardMaterial();
  const verre = new THREE.MeshStandardMaterial({ transparent: true });
  const scene = new THREE.Group();
  scene.position.x = 100;
  const meuble = new THREE.Group();
  meuble.position.set(2, 0, 0);
  meuble.rotation.y = Math.PI / 2;
  scene.add(meuble);
  const piece = (parent, x, matiere = bois) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), matiere);
    m.position.x = x;
    parent.add(m);
    return m;
  };
  piece(scene, -3);
  piece(meuble, 4);
  const vitre = piece(meuble, 0, verre);
  const quelquUn = new THREE.Group();
  scene.add(quelquUn);
  const main = piece(quelquUn, 9);
  const avant = new THREE.Box3().setFromObject(scene);
  fondre(scene, (x) => x === quelquUn);
  const bois2 = [];
  scene.traverse((x) => x.isMesh && x.material === bois && bois2.push(x));
  assert.equal(bois2.length, 2, 'le meuble et le mur ensemble, la main à part');
  assert.equal(main.parent, quelquUn);
  assert.equal(vitre.parent, meuble);
  const apres = new THREE.Box3().setFromObject(scene);
  assert.ok(avant.min.distanceTo(apres.min) + avant.max.distanceTo(apres.max) < 1e-5);
});
