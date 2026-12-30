import * as THREE from 'three';
import './roupa.js';
import { Canoas } from '../../src/canoa.js';
import { materialDeObra, carregaTexturasDeObra } from '../../src/obra-material.js';
import { poeNivel, RIO } from '../../src/nivel.js';
// Pessoa e canoa no provador, com as contas de verdade (src/canoa.js) num rio sem margem. Quem comanda é canoa-foto.mjs.
let chao = () => -200; const agua = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4b5a48', roughness: 0.25, transparent: true, opacity: 0.55 }));
window.monta = async () => {
  await carregaTexturasDeObra(''); window.P.scene.traverse((o) => { if (o.geometry?.type === 'CircleGeometry') o.visible = false; }); window.P.scene.add(agua);
  const F = { H: (x, y) => chao(x, y), A: (x, y) => chao(x, y) - RIO.z, flow: () => [0, 0], slope: () => 0 };
  const W = (window.W = { field: F, extras: [], obras: [], cut: new Set(), streamer: { propsNear: () => [] }, physics: { bodiesNear: () => [], pushOut: () => false }, empurraDoTronco: () => false, noTronco: () => false, resolve() {}, groundZ: (x, y) => Math.max(F.H(x, y), RIO.z - 56), stepZ: (e) => { const h = F.H(e.x, e.y); e.swimming = h < RIO.z - 54; return e.swimming ? RIO.z - 56 : h; } });
  const p = (window.p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'facao', hp: 100, time: 0 });
  const vida = { get vai() { return null; }, ocupado: false, chega(x, y, ponto, f) { p.x = x; p.y = y; p.z = W.stepZ(p); p.angle = Math.atan2(ponto.y - y, ponto.x - x); assenta(0.6); setTimeout(f); } };
  const obras = { esconde() {}, geo: {}, corpos: {}, matSolto: materialDeObra(), prop: (tipo, m, d) => { const q = { m, phys: { inverse: null }, ...d }; W.obras.push(q); return q; } };
  window.C = new Canoas({ scene: window.P.scene, world: W, player: p, obras, vida, avisa: (t) => console.log(t), som() {}, tranco() {} });
};
const assenta = (s) => { for (let i = 0; i < s * 60; i++) window.passa({}); };
window.passa = (o, dt = 1 / 60) => { const { p, C, P } = window; P.chao = (x, y) => chao(x, y); C.update(dt, { quer: o.quer || [0, 0], corre: !!o.corre }); C.pose(dt); P.update(p, dt); };
/** cena: { chao: altura ou 'rampa', de: [x, y] do jogador, faz: ['entra'|'empurra'|...], quer, corre, tempos } */
window.prepara = async (q) => {
  const { C, p } = window; C.larga(); while (C.lista.length) C.tira(C.lista[0]); poeNivel(0);
  chao = q.chao === 'rampa' ? (x) => (x < 0 ? -x * 0.12 : -x * 0.2) : () => q.chao ?? -30; const c = C.nova(q.cx || 0, 0, q.ang || 0); C.fase = 0.8;
  Object.assign(p, { x: q.de?.[0] ?? -20, y: q.de?.[1] ?? -40, angle: q.olha ?? 0, vx: 0, vy: 0, swimming: false }); p.z = W.stepZ(p); assenta(0.7);
  if (q.faz === 'dentro') { C.jaDentro(c); assenta(0.5); } if (q.faz === 'entra') C.entra(c); if (q.faz === 'empurra') { C.pega(c); await new Promise((r) => setTimeout(r, 5)); }
  if (q.faz === 'sai') { C.ladoEntra = q.lado || 1; C.jaDentro(c); assenta(0.5); C.apeia(); }
};
const cam = new THREE.PerspectiveCamera(30, 1, 1, 4000);
window.foto2 = (v, w, h) => { const R = window.R, c = C.lista[0], a = v.ang + c.ang, px = v.eu ? p.x : c.x, py = v.eu ? p.y : c.y; R.setSize(w, h); agua.position.set(px, RIO.z, py); cam.aspect = w / h; cam.fov = v.fov || 30; cam.updateProjectionMatrix(); cam.position.set(px + Math.cos(a) * v.dist, c.z + v.alt, py + Math.sin(a) * v.dist); cam.lookAt(px, c.z + v.mira, py); window.SOL({ x: px, y: py, z: c.z }); agua.visible = !v.seca; R.render(window.P.scene, cam); return R.domElement; };
window.folha = async (cenas, vistas, w, h) => {
  const cv = document.createElement('canvas'), n = cenas.reduce((s, q) => s + q.tempos.length, 0); cv.width = w * n; cv.height = h * vistas.length; const x = cv.getContext('2d'); let i = 0; const L = [];
  for (const q of cenas) { await prepara(q); let t = 0, S = null; const R = P.passo.remada, m = { Left: 0, Right: 0 }; R.erro = {}; R.pico = 0;
    for (const T of q.tempos) { while (t < T - 1e-6) { t += 1 / 60; passa(q); for (const k of ['Left', 'Right']) m[k] = Math.max(m[k], R.falta[k]); if (q.serie) (S ||= []).push([+t.toFixed(2), +C.fase.toFixed(2), +C.k.toFixed(1), +R.w.toFixed(2), ...['Left', 'Right'].map((k) => Math.round(R.falta[k] * 100)), Math.round(R.deb)].join(' ')); }
      vistas.forEach((v, j) => { x.drawImage(foto2(v, w, h), w * i, h * j, w, h); if (!j) { x.fillStyle = '#fff'; x.font = '15px sans-serif'; x.fillText(`${q.nome || ''} ${t.toFixed(2)} f${C.fase.toFixed(2)}`, w * i + 6, 18); } }); i++; }
    L.push({ nome: q.nome, falta: m, fim: { ...R.falta }, erro: R.erro, pico: R.pico, u: C.lista[0].u, estado: C.estado, x: C.lista[0].x, serie: S?.filter((_, i) => i % q.serie === 0) }); }
  return [cv.toDataURL('image/jpeg', 0.9), L];
};
