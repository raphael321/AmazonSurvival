// Prova da animação das pessoas, sem navegador: node tools/estudio/anda.mjs [m|f] [--tudo] [--so=corrida]
// Simula o personagem andando, trotando, correndo, arrancando, freando, virando, em ladeira e em degrau, e mede pé
// deslizando, tranco nas juntas, emenda do ciclo e limites. Sai com erro se algo passar do combinado.
// PERTO=0.02 conta como encostado o pé a até 2 cm do chão (para medir animação que flutua).
// RAIZ=outra versão do game3d mede o "antes" com a mesma régua (sem a parte de limites, se ela não existir lá).
import { abre, modelo, raiz } from './cru.mjs';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { deslize, tranco, emenda } from './verifica.mjs';

const novo = existsSync(path.join(raiz, 'src/passo.js'));
const M = await abre(`export { PersonMesh } from './pessoa3d.js'; ${existsSync(path.join(raiz, 'src/arco.js')) ? "export { Tiro } from './arco.js';" : ''}${existsSync(path.join(raiz, 'src/golpes.js')) ? "export { GOLPES } from './golpes.js';" : ''}${existsSync(path.join(raiz, 'src/reacao.js')) ? "export { Cambaleio } from './reacao.js';" : ''}${novo ? " export { Esqueleto, LIMITES, angulos, nomeDaJunta, ladoDoOsso, PAI } from './esqueleto.js'; export { ficha } from './marcha.js';" : ''}`);
const { THREE, PersonMesh } = M, METRO = 48, tudo = process.argv.includes('--tudo'), so = process.argv.find((a) => a.startsWith('--so='))?.slice(5);
const JUNTAS = ['Hips', 'Spine', 'Spine2', 'Neck', 'Head', ...['Left', 'Right'].flatMap((L) => ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'Arm', 'ForeArm', 'Hand'].map((n) => L + n))];
// combinado: centímetros por apoio, graus por quadro de 1/60 s
const TETO = { meio: 0.3, pior: 2.5, fundo: 1.5, emenda: 0.5, muda: 12, limite: 0.5 };

async function pessoa(corpo) {
  const cena = new THREE.Scene(), P = new PersonMesh(cena), gltf = await modelo(M, `assets/pessoa-${corpo}.glb`), itens = new THREE.Group();
  for (const n of ['facao', 'machado', 'espada', 'arco']) { const o = new THREE.Object3D(); o.name = n; itens.add(o); }
  P.pedido = corpo;
  P.monta(gltf, { scene: itens });
  // sola: calcanhar preso ao osso do pé, bola e ponta presas ao dos dedos, tirados da pose em pé
  P.acoes.parado.cima.setEffectiveWeight(1); P.acoes.parado.baixo.setEffectiveWeight(1); P.mixer.update(0);
  P.group.updateMatrixWorld(true);
  const v = new THREE.Vector3(), pes = ['Left', 'Right'].map((L) => {
    const pe = P.raiz.getObjectByName(L + 'Foot'), dedo = P.raiz.getObjectByName(L + 'ToeBase'), a = pe.getWorldPosition(new THREE.Vector3()), b = dedo.getWorldPosition(new THREE.Vector3());
    const sola = corpo === 'm' ? -0.011 : -0.016, dir = b.clone().sub(a).setY(0).normalize(), tras = corpo === 'm' ? 0.075 : 0.028;
    return [[pe, pe.worldToLocal(a.clone().addScaledVector(dir, -tras * METRO).setY(sola * METRO))], [dedo, dedo.worldToLocal(b.clone().setY(sola * METRO))], [dedo, dedo.worldToLocal(b.clone().addScaledVector(dir, 0.05 * METRO).setY(sola * METRO))]];
  });
  const le = (chao) => {
    P.group.updateMatrixWorld(true);
    const juntas = {};
    for (const n of JUNTAS) juntas[n] = P.raiz.getObjectByName(n).quaternion.toArray();
    return { juntas, pes: pes.map((L) => { const w = L.map(([o, p]) => v.copy(p).applyMatrix4(o.matrixWorld).toArray()); return { pontos: w.map((q) => q.map((x) => x / METRO)), chao: w.map((q) => chao(q[0], q[2]) / METRO) }; }) };
  };
  return { P, le };
}

// pedras e raízes de até 25 cm espalhadas, com quina, num terreno inclinado
const sorte = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5; return s - Math.floor(s); };
const pedras = (x, y) => { const c = 46, i = Math.floor(x / c), j = Math.floor(y / c); let h = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const u = sorte(i + a, j + b); if (u < 0.55) continue; const px = (i + a + sorte(j + b, i + a)) * c, py = (j + b + sorte(i + a + 9, j + b)) * c, r = 8 + 14 * u, d = Math.hypot(x - px, y - py); if (d < r) h = Math.max(h, 12 * u * Math.sqrt(1 - (d / r) ** 2 * 0.8)); } return h + 0.12 * x; };
const plano = () => 0, perto = (t, a) => Math.abs(t - a) < 1 / 121;
// um golpe por segundo, trocando de arma
const golpes = (P, p, t) => { // cada golpe de cada arma, emendando os da mesma arma
  if (t < 0.5) { P.fila = Object.entries(M.GOLPES).flatMap(([a, L]) => [...L.slice(0, 2).map((g) => [a, g]), null]); p.attack = null; return; }
  if (p.attack && (p.attack.t += 1 / 60) > (P.fila[0] ? p.attack.golpe.solta : p.attack.golpe.dura)) p.attack = null;
  if (!p.attack && P.fila.length) { const g = P.fila.shift(); if (g) { p.weapon = g[0]; p.attack = { t: 0, golpe: g[1] }; } }
};
// pancada de bicho como em main.js: o empurrão sai de Cambaleio e os passos de reacao.js. vezes: quando ele leva
const bate = (x, y, vezes = [1]) => (P, p, t) => {
  if (!M.Cambaleio) { if (vezes.some((q) => perto(t, q))) { p.vx += x * 620; p.vy += y * 620; p.dor = { x, y, forca: 1.1 }; } return; } // versão antiga, para o "antes"
  const C = (p.cambaleia ||= new M.Cambaleio());
  if (vezes.some((q) => perto(t, q))) { C.comeca(p, x, y, 1); p.dor = { x, y, forca: 1.1, cai: true, firme: C.firme, soltaEm: C.soltaEm }; }
  C.passo(p, 1 / 60);
};
// 'teto' da cena: virando parado, o pé gira no lugar sobre a sola, e isso conta como deslize
// cenas: v(t) em m/s, giro(t) em rad, chão em unidades do jogo; 'desde' ignora o começo
// morro de 31 graus: mais que o tornozelo dobra. O calcanhar ou a ponta entra alguns centímetros no barro
const morro = { meio: 2, pior: 13, fundo: 9, muda: 42 };
const cenas = {
  'andar 0,8': { v: () => 0.8, desde: 2 }, 'andar 1,3': { v: () => 1.3, desde: 2 }, 'andar 1,8': { v: () => 1.8, desde: 2 },
  'trote 2,4 (velocidade normal do jogo)': { v: () => 2.4, desde: 2 }, 'corrida 3,5': { v: () => 3.5, desde: 2 }, 'corrida 4,8 (Shift)': { v: () => 4.8, desde: 2, teto: { muda: 14, pior: 3 } },
  'arranca, corre e para': { v: (t) => (t < 0.7 ? 0 : t < 2.2 ? 2.4 : t < 4 ? 4.8 : 0), solto: true }, 'curvas trotando': { v: () => 2.4, giro: (t) => Math.sin(t * 1.3) * 1.2, desde: 1, solto: true },
  'meia-volta': { v: () => 2.4, giro: (t) => (t < 2 ? 0 : 2.8), solto: true }, 'vira parado': { v: () => 0, giro: (t) => (t < 1 ? 0 : 1.7), solto: true, teto: { meio: 8 } },
  'ladeira': { v: () => 2.4, chao: (x, y) => 0.22 * x, desde: 1.5, solto: true }, 'degraus': { v: () => 1.3, chao: (x) => 9 * Math.floor(x / 70), desde: 1.5, solto: true, teto: { muda: 31 } }, // degraus de 19 cm; conforme onde o pé cai na quina, 17 a 36 graus
  'desce morro': { v: () => 2.4, chao: (x) => -0.6 * x, desde: 1.5, solto: true, teto: morro }, 'desce morro correndo': { v: () => 4.8, chao: (x) => -0.6 * x, desde: 1.5, solto: true, teto: morro },
  'sobe morro': { v: () => 2.4, chao: (x) => 0.6 * x, desde: 1.5, solto: true, teto: morro }, 'terreno ondulado': { v: () => 3.5, chao: (x, y) => 9 * Math.sin(x / 55) + 5 * Math.sin(y / 31), desde: 1, solto: true, teto: { muda: 20 } },
  'vai e volta': { v: () => 4.8, giro: (t) => (Math.floor(t / 0.4) % 2 ? 3.1 : 0), solto: true, teto: { muda: 42, fundo: 10 } }, 'pulo parado': { v: () => 0, solto: true, faz: (P, p, t) => { const s = t - 2; p.grounded = !(s > 0 && s < 0.48); p.vz = p.grounded ? 0 : 360 - 1500 * s; p.z = p.grounded ? 0 : Math.max(0, 360 * s - 750 * s * s); }, teto: { muda: 45 } },
  // golpe: a mão para de repente quando a lâmina chega, por isso o tranco maior; o pé de trás gira na bola e a ponta anda junto
  'golpes parado': { v: () => 0, solto: true, faz: golpes, teto: { muda: 55, meio: 8 } }, 'golpes trotando': { v: () => 2.4, solto: true, faz: golpes, teto: { muda: 55 } },
  'arco e coleta': { v: () => 0, solto: true, faz: (P, p, t) => { p.weapon = 'arco'; p.tiro ||= new M.Tiro(); p.mira = new THREE.Vector3(1, 0, 0); if (p.t0 === undefined || t < p.t0) p.tiro = new M.Tiro(); p.t0 = t; p.tiro.passo(1 / 60, { segura: t < 2, aperta: perto(t, 0.8), pode: true }); if (perto(t, 3)) P.faz('coletar'); }, teto: { muda: 32 } },
  'pulo correndo': { v: () => 4.8, solto: true, faz: (P, p, t) => { const s = t - 2; p.grounded = !(s > 0 && s < 0.48); p.vz = p.grounded ? 0 : 360 - 1500 * s; p.z = p.grounded ? 0 : Math.max(0, 360 * s - 750 * s * s); }, teto: { muda: 45 } }, // o pulo do jogo cai a 7 m/s: as pernas dobram depressa
  'mordida por trás': { v: () => 0, giro: () => 0, solto: true, fixo: true, faz: bate(1, 0), teto: { muda: 24 } }, 'mordida pela frente': { v: () => 0, giro: () => 0, solto: true, fixo: true, faz: bate(-1, 0), teto: { muda: 24 } },
  'mordida de lado': { v: () => 0, giro: () => 0, solto: true, fixo: true, faz: bate(0, 1), teto: { muda: 24 } }, 'mordida na diagonal': { v: () => 0, giro: () => 0, solto: true, fixo: true, faz: bate(-0.707, -0.707), teto: { muda: 24 } },
  'mordidas seguidas': { v: () => 0, giro: () => 0, solto: true, fixo: true, faz: bate(0, -1, [1, 1.5, 3]), teto: { muda: 30, meio: 2 } }, 'mordida e foge': { v: (t) => (t < 1.2 ? 0 : 4.8), giro: () => 0, solto: true, fixo: true, faz: bate(1, 0), teto: { muda: 30 } },
  'mordidas de dois bichos e foge': { v: (t) => (t < 1.6 ? 0 : 4.8), giro: () => 0, solto: true, fixo: true, faz: bate(0.8, 0.6, [1, 1.5]), teto: { muda: 30 } },
  'mordida correndo': { v: () => 4.8, giro: () => 0, solto: true, faz: bate(0, 1), teto: { muda: 24 } }, 'mordida na ladeira': { v: () => 0, giro: () => 0, chao: (x, y) => 0.25 * x + 0.1 * y, solto: true, fixo: true, faz: bate(-1, 0), teto: { muda: 24 } },
  'pega e sai andando': { v: (t) => (t < 1.72 ? 0 : t < 3 ? 2.4 : t < 4.6 ? 0 : 2.4), giro: (t) => (t < 3 ? 0 : 1.2), solto: true, faz: (P, p, t) => { if (perto(t, 1) || perto(t, 3.9)) P.faz('coletar', { x: 30, y: t < 2 ? 6 : -10, z: t < 2 ? 4 : 20 }); }, teto: { muda: 24 } },
  'trote em chão de pedras': { v: () => 2.4, giro: (t) => 0.5 * Math.sin(t), chao: pedras, desde: 0.5, solto: true, teto: { muda: 40, pior: 40, meio: 12, fundo: 12 } }, // aqui importa o tranco: passando rente à pedra o pé conta como encostado
  'colhe fruta alta': { v: () => 0, giro: () => 0, solto: true, faz: (P, p, t) => { if (perto(t, 1) || perto(t, 3)) P.faz('coletar', { x: 30, y: t < 2 ? 6 : -14, z: t < 2 ? 62 : 90 }); }, teto: { muda: 30 } },
  'pega do chão': { v: () => 0, giro: () => 0, solto: true, faz: (P, p, t) => { if (perto(t, 1) || perto(t, 3)) P.faz('coletar', { x: 30, y: t < 2 ? 6 : -10, z: t < 2 ? 4 : 38 }); }, teto: { muda: 24 } }, 'pega com a mão na árvore': { v: () => 0, giro: () => 0, solto: true, faz: (P, p, t) => { p.apoio ||= { ponto: new THREE.Vector3(0.45, 1.25, -0.4), normal: new THREE.Vector3(0, 0, 1), id: 1 }; if (perto(t, 2)) P.faz('coletar', { x: 42, y: 0, z: 6 }); }, teto: { muda: 24 } }, 'pega trotando': { v: () => 2.4, giro: () => 0, solto: true, faz: (P, p, t) => { if (perto(t, 2)) P.faz('coletar', { x: p.x + 50, y: 6, z: 4 }); }, teto: { muda: 24 } },
  'nada': { v: () => 1.3, solto: true, faz: (P, p, t) => { p.swimming = t > 1 && t < 4.5; p.grounded = !p.swimming; }, teto: { muda: 25 }, semPe: true },
};
const r1 = (x, n = 1) => x.toFixed(n).replace('.', ',');
let ruim = 0;
for (const corpo of process.argv.slice(2).filter((a) => /^[mf]$/.test(a)).concat(process.argv.some((a) => /^[mf]$/.test(a)) ? [] : ['m', 'f'])) {
  console.log(`\n== ${corpo === 'm' ? 'homem' : 'mulher'} ==`);
  for (const [nome, c] of Object.entries(cenas)) {
    if (so && !nome.includes(so)) continue;
    const { P, le } = await pessoa(corpo), chao = c.chao || plano, dt = 1 / 60;
    if (novo) P.chao = chao;
    const p = { x: 0, y: 0, z: chao(0, 0), vx: 0, vy: 0, vz: 0, angle: 0, grounded: true, weapon: 'facao' }, Q = [];
    const desl = []; let passa = {}, fases = [];
    for (let t = 0; t < 6; t += dt) {
      p.running = c.v(t) > 3;
      const v = c.v(t) * METRO * (p.cambaleia?.trava ?? 1), g = c.giro ? c.giro(t) : 0.4, k = 1 - Math.exp(-dt * 14);
      if (c.fixo) c.faz(P, p, t);
      p.vx += (Math.cos(g) * v - p.vx) * k; p.vy += (Math.sin(g) * v - p.vy) * k;
      const vira = Math.atan2(Math.sin(g - p.angle), Math.cos(g - p.angle)); p.angle += vira * (t === 0 ? 1 : 1 - Math.exp(-dt * 12));
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += (chao(p.x, p.y) - p.z) * (1 - Math.exp(-dt * 22));
      if (c.faz && !c.fixo) c.faz(P, p, t);
      P.update(p, dt);
      if (t < (c.desde ?? 0.4)) { if (P.passo) P.passo.passou = {}; continue; }
      Q.push(le(chao)); fases.push(P.fase);
      if (novo) for (const n of Object.keys(M.PAI)) { // limite medido na pose final, não no que o código diz
        const L = M.LIMITES[M.nomeDaJunta(n)]; if (!L || L.balanco) continue;
        const a = M.angulos(P.passo.e.junta(n, new THREE.Quaternion()), M.ladoDoOsso(n));
        for (const e of ['x', 'y', 'z']) passa[n] = Math.max(passa[n] || 0, L[e][0] - a[e], a[e] - L[e][1]);
      }
    }
    const d = deslize(Q, { perto: +(process.env.PERTO || 0.0025), olha: tudo && ((q, i, cm) => cm > 0.3 && desl.push(`${'ed'[q]}${fases[i].toFixed(2)}:${cm.toFixed(1)}`)) }), T = tranco(Q, dt), [pj, pt] = Object.entries(T).sort((a, b) => b[1].muda - a[1].muda)[0], lim = Math.max(0, ...Object.values(passa));
    // ciclo exato: ajusta o passo de tempo para caber um número inteiro de quadros
    let em = null;
    if (!c.solto && novo) {
      const v = c.v(0), f = M.ficha(v, v > 2.05 ? 1 : 0, P.passo.e.pernaToda), T0 = (f.passada * P.passo.k) / v, N = 60, h = T0 / N, q = { ...p }, R = [];
      const { P: B, le: leB } = await pessoa(corpo); B.chao = chao; q.x = q.y = 0; q.angle = 0.4;
      for (let i = 0; i < N * 9; i++) { q.vx = Math.cos(0.4) * v * METRO; q.vy = Math.sin(0.4) * v * METRO; q.x += q.vx * h; q.y += q.vy * h; B.update(q, h); if (i >= N * 6) R.push(leB(chao)); }
      em = emenda(R, N);
    }
    const max = c.solto ? { ...TETO, meio: 1.5, pior: 9, fundo: 3, muda: 18, ...c.teto } : { ...TETO, ...c.teto };
    const falha = [!c.semPe && !d.apoios && 'o pé nunca encosta no chão', !c.semPe && d.meio > max.meio && 'desliza no meio do apoio', !c.semPe && d.pior > max.pior && 'desliza (pior)', !c.semPe && d.fundo > max.fundo && 'afunda', pt.muda > max.muda && `tranco ${pj}`, em && em.pose > max.emenda && `emenda ${em.junta}`, lim > max.limite && `limite ${Object.entries(passa).sort((a, b) => b[1] - a[1])[0][0]}`].filter(Boolean);
    if (falha.length) ruim++;
    console.log(`${falha.length ? 'FALHOU' : 'ok    '} ${nome.padEnd(38)} ${c.semPe ? 'sem chão' : `desliza ${r1(d.meio)} cm (com toque e saída ${r1(d.pior)}) · afunda ${r1(d.fundo)} cm`} · tranco ${r1(pt.muda)}° ${pj}${em ? ` · emenda ${r1(em.pose, 2)}°` : ''}${novo ? ` · fora do limite ${r1(lim)}°` : ''}${falha.length ? ' ← ' + falha.join(', ') : ''}`);
    if (tudo) console.log('       pediu além do limite:', JSON.stringify(P.passo?.passou, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)), 'desliza em', desl.slice(0, 24).join(' '), 'trancos', Object.entries(T).filter(([, x]) => x.muda > 5).map(([n, x]) => `${n} ${r1(x.muda)}@${x.onde}(fase ${r1(fases[x.onde], 2)}) vel ${r1(x.vel)}`).join(', '));
  }
}
console.log(ruim ? `\n${ruim} cena(s) fora do combinado` : '\ntudo dentro do combinado');
process.exitCode = ruim ? 1 : 0;
