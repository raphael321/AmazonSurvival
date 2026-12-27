import * as THREE from 'three';
import { afinaMaterial } from './real.js';

// Materiais dos personagens e modelos pintados. Nasceu como estilo HQ (3 tons + contorno de
// tinta); hoje é material físico comum (docs/12-padrao-visual.md)
// e o contorno fica desligado (INK_MATERIAL).

export const INK = new THREE.Color('#1d1a12');

const cache = new Map();
export function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!cache.has(key)) cache.set(key, afinaMaterial(new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...opts })));
  return cache.get(key);
}

// Contorno por casco invertido: cópia da malha um pouco inflada, só faces de trás, em tinta.
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, visible: false });
export function inkHull(geometry, thickness) {
  const g = geometry.clone();
  const pos = g.attributes.position, nor = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) + nor.getX(i) * thickness, pos.getY(i) + nor.getY(i) * thickness, pos.getZ(i) + nor.getZ(i) * thickness);
  }
  return new THREE.Mesh(g, inkMat);
}

export const INK_MATERIAL = inkMat;
