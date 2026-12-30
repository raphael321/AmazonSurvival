import * as THREE from 'three';
import './roupa.js';
import { fora } from '../../src/montado.js';
import { CapybaraMesh } from '../../src/capivara3d.js';
// Pessoa e capivara no provador, quadro a quadro. Quem comanda é montado.mjs. Sem o mundo: chão plano ou inclinado.
window.monta = async () => { const C = (window.C = new CapybaraMesh(window.P.scene, '')); while (!C.body) await new Promise((r) => setTimeout(r, 50)); };
window.zera = () => { window.c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, graze: 0, grounded: true }; window.p = Object.assign(window.p || {}, { x: 0, y: -26.9, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'facao', monta: null }); };
const alt = (o, x) => (o.ladeira || 0) * x, mundo = (o) => ({ floorAt: (x) => alt(o, x) + 1000 - 1000, groundZ: (x) => alt(o, x), field: { H: (x) => alt(o, x) + 50 } });
/** um quadro. o: { v, u (nulo = em pé), lado, giro, galope, olha, ladeira, nada, desce } */
window.quadro = (o, dt) => {
  const { c, p, C, P } = window, v = o.v || 0; c.angle += (o.giro || 0) * dt; c.vx = Math.cos(c.angle) * v; c.vy = Math.sin(c.angle) * v; c.x += c.vx * dt; c.y += c.vy * dt; c.z = o.nada ? -38 : alt(o, c.x); c.swimming = !!o.nada;
  const W = mundo(o); P.chao = (x) => alt(o, x); C.update(c, W, dt);
  const lado = o.lado ?? 1, k = o.u == null ? 0 : o.u, s = Math.cos(c.angle), n = Math.sin(c.angle);
  p.angle = c.angle; { const f = lado * 26.9 * fora(k); p.x = c.x + n * f; p.y = c.y - s * f; } p.z = c.z; p.vx = c.vx; p.vy = c.vy;
  p.monta = o.u == null ? null : { pose: { ...C.sela(), u: k, lado, longe: 0.56, z0: 0, v: v / 48, galope: o.galope || 0, curva: o.giro || 0, olha: o.olha || 0, desce: o.desce } };
  P.update(p, dt);
};
const cam = new THREE.PerspectiveCamera(30, 1, 1, 2000);
window.foto2 = (v, w, h) => { const R = window.R; R.setSize(w, h); const a = v.ang + (v.solta ? 0 : -window.c.angle), t = window.c; cam.aspect = w / h; cam.updateProjectionMatrix(); cam.position.set(t.x + Math.cos(a) * v.dist, t.z + v.alt, t.y + Math.sin(a) * v.dist); cam.lookAt(t.x + (v.dx || 0), t.z + v.mira, t.y); window.SOL(t); R.render(window.P.scene, cam); return R.domElement; };
window.folha = (cenas, vistas, w, h) => {
  const cv = document.createElement('canvas'), n = cenas.reduce((s, q) => s + q.tempos.length, 0); cv.width = w * n; cv.height = h * vistas.length; const x = cv.getContext('2d'); let i = 0;
  for (const q of cenas) { window.zera(); for (let j = 0; j < 40; j++) window.quadro({ ...q, u: q.u && typeof q.u === 'number' ? q.u : null, v: 0 }, 1 / 60); let t = 0;
    for (const T of q.tempos) { while (t < T) { t += 1 / 60; window.quadro({ ...q, u: q.sobe ? Math.min(1, t / q.sobe) : q.desceEm ? Math.max(0, 1 - t / q.desceEm) : q.u, desce: !!q.desceEm }, 1 / 60); }
      vistas.forEach((v, j) => { x.drawImage(window.foto2(v, w, h), w * i, h * j, w, h); if (!j) { x.fillStyle = '#fff'; x.font = '15px sans-serif'; x.fillText(`${q.nome || ''} ${t.toFixed(2)}`, w * i + 6, 18); } }); i++; } }
  return cv.toDataURL('image/jpeg', 0.9);
};
