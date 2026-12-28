// Fotografa as árvores feitas por código para a folha tex/longe.webp: só a cor, sem luz (a luz é a do jogo).
// Roda no navegador; ver tools/foto-longe.mjs.
import * as THREE from 'three';
import { copas } from '../src/copas.js';
import { mudas } from '../src/mudas.js';
import { palmeiras } from '../src/palmeiras.js';
import { loadFlora } from '../src/assets.js';

// ubim e buriti ainda são do GLB, mas usam o atlas: repintou o atlas, a foto deles também muda
const LADRILHOS = { ubim: [22, 1], buriti: [13, 1], acai: [12, 1], paxiuba: [14, 1], sumauma: [0, 2], castanheira: [2, 2], angelim: [4, 2], matamata: [6, 2], ipe: [8, 2], igapo: [10, 2], embauba: [15, 1], muda: [23, 1], arvoreta: [24, 2], arvoreta2: [26, 2], angelim2: [28, 2], matamata2: [30, 2], heliconia: [21, 1], cortina: [34, 2], capim: [36, 1], sororoca: [37, 1], filodendro: [38, 1], arvoreta3: [39, 1] };
const K = 4, W = 256, H = 512, srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const tex = (n) => new Promise((k, e) => new THREE.TextureLoader().load(`assets/tex/${n}.webp`, (t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (n !== 'folhagem') t.wrapS = t.wrapT = THREE.RepeatWrapping; k(t); }, undefined, e));
window.fotografa = async () => {
  const r = new THREE.WebGLRenderer({ antialias: false }), partes = { ...(await loadFlora('')), ...mudas(), ...copas(), ...palmeiras() }, mats = {}, saida = { tam: {}, tris: {}, fotos: [] };
  const rt = new THREE.WebGLRenderTarget(W * K, H * K, { type: THREE.FloatType }), px = new Float32Array(W * K * H * K * 4);
  r.setClearColor(0, 0);
  for (const n of ['folhagem', 'casca_clara', 'casca_rugosa', 'casca_escura', 'casca_palmeira', 'casca_anel']) { const m = (mats[n] = new THREE.MeshBasicMaterial({ map: await tex(n), vertexColors: true, side: THREE.DoubleSide, alphaTest: n === 'folhagem' ? 0.42 : 0, toneMapped: false })); m.color.setRGB(3, 3, 3); }
  for (const [sp, [lad, vistas]] of Object.entries(LADRILHOS)) {
    const g = new THREE.Group(); let alt = 0, raio = 0, tris = 0;
    for (const t of ['T', 'F']) { const p = partes[`${sp}__${t}`]; if (!p) continue; p.geometry.computeBoundingBox(); const b = p.geometry.boundingBox; alt = Math.max(alt, b.max.y); raio = Math.max(raio, b.max.x, -b.min.x, b.max.z, -b.min.z); tris += (p.geometry.index || p.geometry.attributes.position).count / 3; g.add(new THREE.Mesh(p.geometry, mats[p.matName])); }
    const meia = Math.max(raio * 1.03, alt * 0.2), h = alt * 1.02, cam = new THREE.OrthographicCamera(-meia, meia, h, 0, 0.1, 200), cena = new THREE.Scene(); cam.position.z = 90; cena.add(g);
    saida.tam[sp] = [+(2 * meia).toFixed(3), +h.toFixed(3), lad, vistas]; saida.tris[sp] = tris;
    for (let v = 0; v < vistas; v++) {
      g.rotation.y = v * 1.9; r.setRenderTarget(rt); r.clear(); r.render(cena, cam); r.readRenderTargetPixels(rt, 0, 0, W * K, H * K, px);
      const o = new Uint8Array(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let R = 0, G = 0, B = 0, A = 0;
        for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const q = (((H - 1 - y) * K + j) * W * K + x * K + i) * 4; if (px[q + 3] > 0) { R += px[q]; G += px[q + 1]; B += px[q + 2]; A++; } }
        const q = (y * W + x) * 4; if (A) { o[q] = Math.min(255, srgb(R / A) * 255); o[q + 1] = Math.min(255, srgb(G / A) * 255); o[q + 2] = Math.min(255, srgb(B / A) * 255); o[q + 3] = (A / (K * K)) * 255; }
      }
      let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768));
      saida.fotos.push([lad + v, btoa(s)]);
    }
  }
  return saida;
};
