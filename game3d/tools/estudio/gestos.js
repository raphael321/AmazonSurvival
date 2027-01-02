import { gesto, CORTAR, LASCAR, FISGAR, SOLTAR } from '../../src/gestos-vida.js';
import './roupa.js';
import * as THREE from 'three';
// quadros de um gesto de vida lado a lado. Quem comanda é gestos.mjs
window.gesto = (nome, arma, tempos, v, w, h, extra = {}) => {
  const p = (window.p ||= { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true }); p.weapon = arma; p.attack = null;
  const P = window.P; for (let i = 0; i < 90; i++) P.update(p, 1 / 60);
  const g = { cortar: CORTAR, lascar: LASCAR, fisgar: FISGAR, soltar: SOLTAR }[nome] || gesto(nome, arma), c = document.createElement('canvas'), n = tempos.length; c.width = w * n; c.height = h; const x = c.getContext('2d');
  const s = (q) => ({ ...q, de: q.de + g.comeco, ate: q.ate + g.comeco, mordidas: q.mordidas?.map((t) => t + g.comeco), bebe: q.bebe?.map((t) => t + g.comeco) });
  p.attack = { t: 0, golpe: g, ponto: extra.alvo, mira: extra.mira, segura: extra.segura?.map(s) };
  let t = 0; const erro = {};
  tempos.forEach((q, i) => {
    const ate = q < 0 ? g.dura + q : q;
    if (ate - t > 1000) t = p.attack.t = ate - 1.6; // sentar: pula a espera
    while (t < ate) { t += 1 / 60; p.attack.t = t; P.update(p, 1 / 60); }
    const alvo = document.querySelector('canvas'); window.foto({ ...v, quadros: 0 }, w, h); x.drawImage(alvo, w * i, 0, w, h); x.fillStyle = '#fff'; x.font = '16px sans-serif'; x.fillText(t.toFixed(2) + ' s', w * i + 8, 20);
    P.group.updateMatrixWorld(true); const m = new THREE.Vector3(); for (const o of ['pega_d', 'pega_e', 'Head']) erro[t.toFixed(2) + ' ' + o] = P.raiz.getObjectByName(o).getWorldPosition(m).toArray().map((k) => +(k / 48).toFixed(2)).join(' ');
  });
  if (g.dura > 1000) t = g.dura - 0.1;
  while (t < g.dura + 0.5) { t += 1 / 60; p.attack = t < g.dura ? p.attack : null; if (p.attack) p.attack.t = t; P.update(p, 1 / 60); }
  return [c.toDataURL('image/jpeg', 0.9), erro, g.dura];
};
