// Prova da marcha dos bichos, sem navegador: node tools/estudio/marcha-bicho.mjs [onca|amazon|capivara|cutia]
// Mede pata que escorrega, tranco nas juntas, emenda do ciclo e a ordem em que as patas tocam o chão.
// RAIZ = outra versão do game3d mede o "antes" com a mesma régua. Unidades: cm e graus.
import { abre, modelo } from './cru.mjs';
import { deslize, tranco } from './verifica.mjs';

const M = await abre("export { RigBody } from './rigs.js';"), { THREE, RigBody } = M, METRO = 48, HZ = 120;
const BICHOS = {
  onca: ['bicho-onca.glb', { marcha: 'onca', length: 120, walk: 85, run: 420, galopa: true, crouch: true }, [40, 85, 130, 180, 250, 420]],
  capivara: ['bicho-capivara.glb', { length: 60, walk: 38, run: 200, galopa: true }, [38, 90, 200]],
  cutia: ['bicho-cutia.glb', { marcha: 'cutia', length: 27, walk: 27, run: 330, galopa: true }, [16, 27, 65, 110, 200, 330]],
  paca: ['bicho-paca.glb', { marcha: 'paca', length: 36, walk: 24, run: 265, galopa: true }, [14, 24, 60, 110, 180, 265]],
  amazon: ['bicho-amazonssauro.glb', { marcha: 'amazon', length: 600, walk: 55, run: 130 }, [30, 55, 90, 130]],
};
const so = process.argv[2], f1 = (x) => +x.toFixed(1);
for (const [nome, [arq, sp, vels]] of Object.entries(BICHOS)) {
  if (so && so !== nome) continue;
  const gltf = await modelo(M, `assets/${arq}`);
  for (const vel of vels) {
    const B = new RigBody(new THREE.Scene(), gltf, sp), v = new THREE.Vector3(), malhas = [];
    const d = { sp, x: 0, y: 0, z: 0, a: 0, id: 1, t: 0, speed: vel, scale: 1, rest: 0, swim: 0, state: 'walk', timer: 1, olha: null };
    B.root.traverse((o) => { if (o.isSkinnedMesh) malhas.push(o); });
    // sola: os vértices do osso do pé que ficam na faixa mais baixa, na pose de descanso
    const solas = B.legs.map((l) => {
      const L = [];
      for (const o of malhas) {
        const id = o.skeleton.bones.indexOf(l.chain[l.chain.length - 1]), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
        for (let i = 0; i < si.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === id) w += sw.getComponent(i, c); if (w > 0.6) { v.fromBufferAttribute(o.geometry.attributes.position, i); o.applyBoneTransform(i, v); L.push([o, i, v.applyMatrix4(o.matrixWorld).y]); } }
      }
      const m = Math.min(...L.map((a) => a[2])), alto = Math.max(...L.map((a) => a[2])) - m, b = L.filter((a) => a[2] < m + alto * 0.12);
      return b.filter((_, i) => i % Math.ceil(b.length / 24) === 0);
    });
    const quadros = [], erro = B.legs.map(() => 0);
    for (let k = 0; k < 9 * HZ; k++) {
      d.t += 1 / HZ; d.x += vel / HZ; B.update(d, { floorAt: () => 0 }, true, 1 / HZ);
      if (k < 3 * HZ) continue;
      B.group.updateMatrixWorld(true); for (const o of malhas) o.skeleton.update();
      B.quatro?.pernas.forEach((p, i) => { if (p.pe && !p.pe.ar) erro[i] = Math.max(erro[i], p.erro / METRO * 100); });
      const juntas = {}; for (const [n, b] of Object.entries(B.bones)) juntas[n] = b.quaternion.toArray();
      quadros.push({ juntas, x: d.x / METRO, pes: solas.map((L) => { const pontos = L.map(([o, i]) => { v.fromBufferAttribute(o.geometry.attributes.position, i); o.applyBoneTransform(i, v); return v.applyMatrix4(o.matrixWorld).toArray().map((x) => x / METRO); }); return { pontos, chao: pontos.map(() => 0) }; }) });
    }
    // toques: quando a parte mais baixa da pata encosta (até 2% da perna) vindo do ar
    const perna = (B.altPerna * B.scale) / METRO, T = perna * 0.02;
    const nomes = B.legs.map((l) => (l.front ? 'F' : 'T') + (l.left ? 'e' : 'd')), toque = nomes.map(() => []), noChao = nomes.map(() => 0);
    nomes.forEach((_, p) => { let ar = false; quadros.forEach((q, i) => { const h = Math.min(...q.pes[p].pontos.map((a) => a[1])); if (h < T) { noChao[p]++; if (ar && (!toque[p].length || i - toque[p].at(-1) > HZ * 0.12)) toque[p].push(i); ar = false; } else if (h > T * 1.6) ar = true; }); });
    const ref = nomes.indexOf('Te'), t = toque[ref], ciclo = t.length > 1 ? (t.at(-1) - t[0]) / (t.length - 1) : NaN;
    const fase = nomes.map((n, p) => { const a = toque[p].find((i) => i >= t[0]); return `${n} ${Math.round(((((a - t[0]) / ciclo) % 1) + 1) % 1 * 100)}%`; });
    const s = deslize(quadros, { perto: perna * 0.012, afunda: 1 }), tr = tranco(quadros, 1 / HZ), pior = Object.entries(tr).sort((a, b) => b[1].muda - a[1].muda)[0], onde = ((pior[1].onde - t[0]) / ciclo) % 1;
    const passada = (vel / METRO) * (ciclo / HZ);
    console.log(`${nome} ${(vel / METRO).toFixed(2)} m/s (perna ${perna.toFixed(2)} m): ciclo ${(ciclo / HZ).toFixed(2)} s, passada ${passada.toFixed(2)} m (${(passada / perna).toFixed(1)} pernas) | no chão ${noChao.map((n) => Math.round((n / quadros.length) * 100)).join('/')}% | toque ${fase.join(' ')} | escorrega meio ${f1(s.meio)} pior ${f1(s.pior)} cm, fundo ${f1(s.fundo)} | não alcança ${erro.map(f1).join('/')} cm | tranco ${pior[0]} ${f1(pior[1].muda)}° em ${Math.round(onde * 100)}%`);
  }
  // situações: arrancar, parar, virar, ladeira, girar no lugar
  const w = vels[1], r = vels.at(-1);
  const cenas = {
    'arranca e para': { v: (t) => (t < 1 ? 0 : t < 3.5 ? w : t < 4.5 ? 0 : t < 7 ? r : 0) },
    'curva andando': { v: () => w, giro: () => 0.9 }, 'curva correndo': { v: () => r, giro: (t) => Math.sin(t * 1.5) * 1.5 },
    'vira parado': { v: () => 0, giro: (t) => (t > 1 && t < 3 ? 1.2 : 0) }, 'ladeira': { v: () => w, chao: (x) => 0.35 * x }, 'desce': { v: () => w, chao: (x) => -0.35 * x },
    'ondulado': { v: () => w, chao: (x, y) => 7 * Math.sin(x / 45) + 4 * Math.sin(y / 30) }, 'atravessado': { v: () => w, chao: (x, y) => 0.3 * y },
  };
  for (const [cena, c] of Object.entries(cenas)) {
    const B = new RigBody(new THREE.Scene(), gltf, sp), chao = c.chao || (() => 0);
    const d = { sp, x: 0, y: 0, z: chao(0, 0), a: 0, id: 1, t: 0, speed: 0, scale: 1, rest: 0, swim: 0, state: 'walk', timer: 1, olha: null };
    const quadros = [], erro = B.legs.map(() => 0), tempo = B.legs.map(() => 0), quando = B.legs.map(() => 0); let bacia = 0, ant = null, tremor = 0;
    for (let k = 0; k < 8 * HZ; k++) {
      d.t += 1 / HZ; d.speed += (c.v(d.t) - d.speed) * (1 - Math.exp(-3 / HZ)); d.a += (c.giro?.(d.t) || 0) / HZ; d.x += (Math.cos(d.a) * d.speed) / HZ; d.y += (Math.sin(d.a) * d.speed) / HZ; d.z = chao(d.x, d.y);
      B.update(d, { floorAt: chao }, true, 1 / HZ);
      const juntas = {}; for (const [n, b] of Object.entries(B.bones)) juntas[n] = b.quaternion.toArray();
      quadros.push({ juntas }); B.quatro.pernas.forEach((p, i) => { if (p.pe.ar) return; const cm = (p.erro / METRO) * 100; if (cm > 5) tempo[i] += 1 / HZ; if (cm > erro[i]) { erro[i] = cm; quando[i] = d.t; } });
      const y = B.group.position.y - chao(d.x, d.y); if (ant !== null) tremor = Math.max(tremor, Math.abs(y - ant)); ant = y;
    }
    const tr = Object.entries(tranco(quadros, 1 / HZ)).sort((a, b) => b[1].muda - a[1].muda).slice(0, 2);
    console.log(`  ${nome} ${cena}: não alcança ${erro.map(f1).join('/')} cm (acima de 5 cm por ${tempo.map((x) => x.toFixed(2)).join('/')} s, pior em ${quando.map(f1).join('/')} s) | tranco ${tr.map(([n, o]) => `${n} ${f1(o.muda)}° em ${(o.onde / HZ).toFixed(2)} s`).join(', ')}`);
  }
}
