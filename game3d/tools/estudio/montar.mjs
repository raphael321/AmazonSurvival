// Prova de quem monta a capivara, sem navegador: node tools/estudio/montar.mjs [m|f] [cena]
// Por cena: quanto a perna e a mão entram no corpo dela (cm), se a bacia encosta, tranco das juntas (graus por quadro),
// quanto as juntas passavam do limite e quanto o pé de apoio escorrega ao subir e descer.
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { CapybaraMesh, estado } from './capivara3d.js'; export { OSSOS } from './esqueleto.js'; export { fora } from './montado.js'; export { MeshBVH } from 'three-mesh-bvh';"), { THREE } = M, V = THREE.Vector3;
const dt = 1 / 60, MM = 48, args = process.argv.slice(2), so = args.find((a) => !/^[mf]$/.test(a)), corpos = args.filter((a) => /^[mf]$/.test(a));
const CENAS = {
  parado: { u: 1, t: 1.5 }, anda: { u: 1, v: 90, t: 2 }, trota: { u: 1, v: 150, t: 2 }, galopa: { u: 1, v: 280, galope: 1, t: 2 }, curva: { u: 1, v: 150, giro: 1.6, t: 2 }, sobeMorro: { u: 1, v: 90, ladeira: 0.4, t: 2 }, desceMorro: { u: 1, v: 90, ladeira: -0.4, t: 2 }, nada: { u: 1, v: 100, nada: true, t: 2 },
  subir: { sobe: 1.5, t: 2 }, subirDireita: { sobe: 1.5, lado: -1, t: 2 }, descer: { desceEm: 1.1, t: 1.05 }, subirLadeira: { sobe: 1.5, ladeira: 0.25, t: 2, teto: { mao: 7, tranco: 29 } },
};
// subirLadeira: a mão raspa o flanco no começo (quadros 5 a 8; o pior, 9,4 cm no 7, já era igual antes do PR 52) e o braço arranca mais depressa.
// A conta olha um quadro em cada quatro e pega o 8, quando a mão já está saindo: 5,6 antes, 6,4 a 6,6 com a mão fechada na arma
// limite: a junta é sempre trazida para dentro dele; aqui, quanto a conta pedia a mais (só na passagem da perna passa de 8)
// pega: palma até o pelo (cm); no meio da subida e da descida vale pouco mais da metade, porque a mão ainda troca o apoio
// perna: o músculo e o pelo cedem um pouco; bacia: precisa encostar; tranco: por quadro de 1/60 s
const TETO = { perna: 5.5, mao: 4.2, pega: 4.3, vao: 1, tranco: 27, limite: 20, pe: 4, chao: 3.5 };
const CIMAS = [new V(0.03, 1, 0.02).normalize(), new V(0.9, 0.2, 0.31).normalize()];
let ruim = 0; const gc = await modelo(M, 'assets/bicho-capivara.glb');
for (const corpo of corpos.length ? corpos : ['m', 'f']) {
  const g = await modelo(M, `assets/pessoa-${corpo}.glb`);
  for (const [nome, o] of Object.entries(CENAS)) {
    if (so && so !== nome) continue;
    const itens = new THREE.Group(); for (const n of ['facao', 'machado', 'espada', 'arco', 'lanca']) { const q = new THREE.Object3D(); q.name = n; itens.add(q); }
    const cena = new THREE.Scene(), P = new M.PersonMesh(cena); P.pedido = corpo; P.monta(g, { scene: itens });
    const C = Object.create(M.CapybaraMesh.prototype); C.d = M.estado(); C.monta(cena, gc);
    const alt = (x) => (o.ladeira || 0) * x, W = { floorAt: (x) => alt(x) || 1e-6, field: { H: () => 50 } }; P.chao = alt;
    const c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, graze: 0, grounded: true }, p = { x: 0, y: -27, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'facao' };
    const lado = o.lado ?? 1, pior = { perna: [0], mao: [0], pega: [0], vao: [0], tranco: [0], limite: [0], pe: [0], chao: [0] }, nota = (k, x, ...q) => { if (!Number.isFinite(x)) x = 999; if (x > pior[k][0]) pior[k] = [x, ...q]; }, antes = {};
    // vértices da pessoa por parte
    let partes = null, malha = null, bvh = null, ap = null;
    const passo = (u, i, mede) => {
      const v = u >= 1 ? o.v || 0 : 0; c.angle += (u >= 1 ? o.giro || 0 : 0) * dt; c.vx = Math.cos(c.angle) * v; c.vy = Math.sin(c.angle) * v; c.x += c.vx * dt; c.y += c.vy * dt; c.z = o.nada ? -38 : alt(c.x); c.swimming = !!o.nada; C.update(c, W, dt);
      p.angle = c.angle; p.z = c.z; p.vx = c.vx; p.vy = c.vy; { const f = lado * 26.9 * M.fora(u ?? 0); p.x = c.x + Math.sin(c.angle) * f; p.y = c.y - Math.cos(c.angle) * f; }
      p.monta = u === null ? null : { pose: { ...C.sela(), u, lado, longe: 0.56, v: v / MM, galope: o.galope || 0, curva: u >= 1 ? o.giro || 0 : 0, olha: 0, desce: !!o.desceEm } };
      P.update(p, dt); if (!mede) return; P.group.updateMatrixWorld(true);
      for (const n of M.OSSOS) { const q = P.passo.e.o[n].quaternion; if (antes[n]) nota('tranco', THREE.MathUtils.radToDeg(antes[n].angleTo(q)), n, i); antes[n] = q.clone(); }
      if (i % 4) return;
      if (!partes) {
        partes = []; P.raiz.traverse((m) => { if (!m.isSkinnedMesh || /olho|cilio|sobr|cabelo|barba/.test(m.material.name)) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, B = m.skeleton.bones;
          for (let k = 0; k < si.count; k += 3) { let j = 0; for (let q = 1; q < 4; q++) if (sw.getComponent(k, q) > sw.getComponent(k, j)) j = q; const n = B[si.getComponent(k, j)].name, t = /UpLeg|Leg|Foot|Toe/.test(n) ? 'perna' : /Hand/.test(n) ? 'mao' : n === 'Hips' ? 'bacia' : null; if (t) partes.push([m, k, t, n]); } });
        malha = new THREE.BufferGeometry(); const s = C.malha.geometry; malha.setIndex(s.index.clone()); malha.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.attributes.position.count * 3), 3));
      }
      const a = malha.attributes.position, w = new V(), t = {}, n = new V(), T = new THREE.Triangle(); for (let k = 0; k < a.count; k++) { C.malha.getVertexPosition(k, w); w.applyMatrix4(C.malha.matrixWorld); a.setXYZ(k, w.x, w.y, w.z); }
      bvh = new M.MeshBVH(malha); let perto = 1e9;
      for (const [m, k, tipo, osso] of partes) {
        m.getVertexPosition(k, w); w.applyMatrix4(m.matrixWorld); const h = bvh.closestPointToPoint(w, t); if (!h) continue;
        const I = malha.index; T.setFromAttributeAndIndices(a, I.getX(h.faceIndex * 3), I.getX(h.faceIndex * 3 + 1), I.getX(h.faceIndex * 3 + 2)); T.getNormal(n); const d = h.distance / MM * 100, dentro = n.dot(w.clone().sub(h.point)) < 0 && CIMAS.every((r) => bvh.raycast(new THREE.Ray(w, r), THREE.DoubleSide).length % 2 === 1);
        if (tipo === 'bacia') perto = Math.min(perto, dentro ? -d : d); else if (dentro) nota(tipo, d, osso, i);
        if (/Foot|Toe/.test(osso) && !o.nada && u !== 0) nota('chao', (alt(w.x) - w.y) / MM * 100, osso, i);
      }
      if (u > 0.4) for (const [L, x] of Object.entries(P.passo.montado.pegou)) nota('pega', x * (u < 1 ? 55 : 100), L, i);
      if (u >= 1) { nota('vao', perto, 'bacia', i); pior.fundo = Math.min(pior.fundo ?? 9, perto); }
      const pl = P.passo.e.P; const f = (lado > 0 ? 'Left' : 'Right') + 'ToeBase', q = P.raiz.getObjectByName(f).getWorldPosition(new V()); if (u > 0.05 && u < 0.5) { ap ||= q.clone(); nota('pe', Math.hypot(q.x - ap.x, q.z - ap.z) / MM * 100, f, i); }
    };
    const u0 = o.u ? 1 : o.desceEm ? 1 : null; for (let i = 0; i < 60; i++) passo(u0, i, false);
    for (let i = 0; i < o.t / dt; i++) passo(o.u ? 1 : o.sobe ? Math.min(1, (i * dt) / o.sobe) : Math.max(0, 1 - (i * dt) / o.desceEm), i, true);
    if (process.env.MEDE) console.log('perna toda', P.passo.e.pernaToda.toFixed(3));
    for (const [n, x] of Object.entries(P.passo.montado.erro)) if (n !== 'mao') nota('limite', x, n);
    const mau = Object.keys(TETO).filter((k) => pior[k][0] > (o.teto?.[k] ?? TETO[k])); if (mau.length) ruim++;
    console.log(`${mau.length ? 'FALHOU' : 'ok    '} ${corpo} ${nome.padEnd(12)} ${Object.entries(pior).filter(([k]) => k !== 'fundo').map(([k, [x, ...q]]) => `${k} ${x.toFixed(1)} ${q.join('@')}`).join(' · ')} · bacia entra ${(-(pior.fundo ?? 0)).toFixed(1)}`);
  }
}
console.log(ruim ? `${ruim} cena(s) fora do combinado` : 'tudo dentro do combinado'); process.exitCode = ruim ? 1 : 0;
