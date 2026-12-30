// Prova do comportamento da paca, sem navegador: node tools/estudio/paca.mjs
// De dia dorme, de noite anda e come; foge para o rio, mergulha, não fica presa e volta à terra; nasce só no escuro e perto da água.
import { abre } from './cru.mjs';
const { THREE, World3D, Dinos, CLIMA } = await abre("export { World3D } from './world3d.js'; export { Dinos } from './dinos.js'; export { CLIMA } from './clima.js';"), HZ = 60;
const mundo = { groundZ: () => 40, floorAt: () => 40, naRocha: () => false, streamer: { propsNear: () => [] }, field: { H: () => 40, A: () => 40, slope: () => 0, forest: () => true } }, f0 = Math.round;
let falhou = 0; const confere = (nome, ok, txt) => { if (!ok) falhou++; console.log(`${ok ? 'ok ' : 'NÃO'} ${nome}: ${txt}`); };
const D1 = (W) => { const D = new Dinos(null, W); D.spotFor = () => null; return D; };
CLIMA.noite = 1;
for (const [nome, vel, max] of [['devagarinho', 40, 200], ['andando', 90, 260], ['correndo', 190, 420]]) {
  let s = 0; const N = 12; for (let n = 0; n < N; n++) { const D = D1(mundo), c = D.spawn('paca', 0, 0), P = { x: 1100, y: 0, z: 40 }; for (let i = 0; i < 40 * HZ; i++) { const d = Math.hypot(c.x - P.x, c.y - P.y); P.x += (c.x - P.x) / d * vel / HZ; P.y += (c.y - P.y) / d * vel / HZ; D.update(1 / HZ, P, []); if (c.state === 'flee') break; } s += Math.hypot(c.x - P.x, c.y - P.y); }
  confere(nome, s / N < max && s / N > 60, `corre a ${(s / N / 48).toFixed(1)} m`);
}
for (const [nome, noite] of [['de dia', 0], ['de noite', 1]]) {
  CLIMA.noite = noite; const D = D1(mundo), c = D.spawn('paca', 0, 0), t = {}, P = { x: 1500, y: 0, z: 40 }; let ruim = 0;
  for (let i = 0; i < 900 * HZ; i++) { P.x = c.x + 1500; P.y = c.y; D.update(1 / HZ, P, []); t[c.state] = (t[c.state] || 0) + 1; if (![c.x, c.y, c.a, c.senta, c.fundo, c.rest].every(Number.isFinite)) ruim++; }
  const p = (s) => (t[s] || 0) / 9 / HZ; confere(nome, !ruim && !c.senta && (noite ? p('come') > 15 && p('walk') > 15 && p('rest') < 10 : p('rest') > 75), Object.keys(t).map((k) => `${k} ${f0(p(k))}%`).join(', '));
}
CLIMA.noite = 1;
{ const W = new World3D(new THREE.Scene(), {}), f = W.field, beira = []; let presas = 0, rio = 0, volta = 0, fundo = 0, some = 0, tempo = 0; const casos = 60;
  for (let y = -2600; y <= 3000; y += 60) for (let x = -2600; x <= 3000; x += 60) { const h = f.H(x, y); if (h < 10 || h > 60) continue; const k = [0, 1, 2, 3, 4, 5, 6, 7].find((k) => f.H(x + Math.cos(k * 0.785) * 300, y + Math.sin(k * 0.785) * 300) < -40); if (k !== undefined) beira.push([x, y, k * 0.785]); }
  for (let n = 0; n < casos; n++) {
    const [x, y, rumo] = beira[Math.floor((n + 0.5) * beira.length / casos)], D = D1(W), c = D.spawn('paca', x, y), a = rumo + Math.PI + ((n % 5) - 2) * 0.35, // o perigo vem do lado da terra
       P = { x: x + Math.cos(a) * 500, y: y + Math.sin(a) * 500, z: 40 }; let ant = [x, y], s = 0, m = 0, entrou = 0, mf = 0;
    for (let i = 0; i < 25 * HZ; i++) { const dx = c.x - P.x, dy = c.y - P.y, d = Math.hypot(dx, dy); if (d > 60) { P.x += dx / d * 120 / HZ; P.y += dy / d * 120 / HZ; } D.update(1 / HZ, P, []); if (f.H(c.x, c.y) < -30 && !entrou) entrou = i / HZ; mf = Math.max(mf, c.fundo || 0);
      if (i % HZ === HZ - 1) { s = c.state === 'flee' && Math.hypot(c.x - ant[0], c.y - ant[1]) < 6 ? s + 1 : 0; m = Math.max(m, s); ant = [c.x, c.y]; } }
    if (m >= 4) presas++; if (entrou) { rio++; tempo += entrou; if (mf > 0.8) fundo++; }
    P.x = 1e5; for (let i = 0; i < 90 * HZ; i++) { P.x = c.x + 4500; P.y = c.y; D.update(1 / HZ, P, []); if (i > 5 * HZ && f.H(c.x, c.y) > 2) { if (entrou) volta++; break; } }
    if (D.todos.length !== 1 || !Number.isFinite(c.x)) some++; }
  confere('fuga para o rio', rio > casos * 0.6 && fundo > rio * 0.9, `${rio} de ${casos} chegaram à água (em ${(tempo / rio).toFixed(1)} s em média), ${fundo} mergulharam`);
  confere('presa', !presas && !some, `${presas} de ${casos} paradas por 4 s ou mais enquanto fugiam`); confere('volta à terra', volta >= rio * 0.95, `${volta} de ${rio} em até 90 s`);
  const D = new Dinos(null, W); let perto = 0, n = 0, vezes = 0; for (let k = 0; k < 300 && n < 30; k++) { const s = D.spotFor('paca', 0, 0, 1950, 3100); if (!s) continue; vezes = k + 1; n++; if ([...Array(16)].some((_, i) => f.H(s[0] + Math.cos(i * 0.39) * 440, s[1] + Math.sin(i * 0.39) * 440) < -30)) perto++; } confere('onde nasce', n > 25 && perto >= n * 0.8, `${perto} de ${n} lugares a menos de 9 m da água, em ${vezes} buscas`); }
// depois da fuga, com alguém parado na margem: sai uma vez, sem ficar indo e voltando; no raso pisa o leito; abatida no mergulho, boia
{ const W = new World3D(new THREE.Scene(), {}), f = W.field, casos = 30, B = []; let cruza = 0, pior = 0, raso = 0, boia = 0, mortas = 0, sumiu = 0, lento = 0;
  for (let y = -2600; y <= 3000; y += 60) for (let x = -2600; x <= 3000; x += 60) { const h = f.H(x, y); if (h < 10 || h > 60) continue; const k = [0, 1, 2, 3, 4, 5, 6, 7].find((k) => f.H(x + Math.cos(k * 0.785) * 300, y + Math.sin(k * 0.785) * 300) < -40); if (k !== undefined) B.push([x, y, k * 0.785]); }
  for (let n = 0; n < casos; n++) { const [x, y, r] = B[Math.floor((n + 0.5) * B.length / casos)], D = D1(W), c = D.spawn('paca', x, y), P = { x: x - Math.cos(r) * 250, y: y - Math.sin(r) * 250, z: 40, ritmo: 190 }; let v = 0, dentro = false;
    c.setState('flee', 3); c.deQuem = P; for (let i = 0; i < 120 * HZ; i++) { D.update(1 / HZ, P, []); const h = f.H(c.x, c.y), d = dentro ? h < 4 : h < -20; if (d !== dentro) { v++; dentro = d; } if (h < -2 && h > -9 && c.swim < 0.05 && c.speed < 60) raso = Math.max(raso, Math.abs(c.z - h)); }
    cruza += v; pior = Math.max(pior, v); if (D.todos.length !== 1) sumiu++;
    const E = D1(W), m = E.spawn('paca', x, y), Q = { ...P }; m.setState('flee', 3); m.deQuem = Q; for (let i = 0; i < 25 * HZ && !((m.fundo || 0) > 0.8); i++) E.update(1 / HZ, Q, []); if ((m.fundo || 0) > 0.8) { mortas++; m.damage(50); for (let i = 0; i < 6 * HZ; i++) E.update(1 / HZ, Q, []); if (m.fundo < 0.05) boia++; } }
  confere('margem', cruza / casos < 3 && !sumiu, `cruzou a margem ${(cruza / casos).toFixed(1)} vezes em média em 2 min, no máximo ${pior}`); confere('raso', raso < 3, `patas a ${(raso / 0.48).toFixed(1)} cm do leito no pior caso`); confere('boia', mortas > 0 && boia === mortas, `${boia} de ${mortas} corpos voltaram à superfície`);
  const D = new Dinos(null, W); let t = 0; for (let k = 0; k < 5; k++) D.spotFor('paca', 9000, 9000, 1950, 3100); for (let k = 0; k < 20; k++) { const a = performance.now(), s = D.spotFor('paca', -20000, -20000, 1950, 3100); t += (performance.now() - a) / 20; if (s) lento++; } confere('longe de rio', t < 4, `${t.toFixed(1)} ms por busca, ${lento} de 20 acharam rio`); }
{ const D = D1(mundo), c = D.spawn('paca', 0, 0); c.damage(12); const v = !c.dead; c.damage(12); confere('golpes', v && c.dead, `aguenta um e cai no segundo, carne ${c.sp.carne}`); }
process.exit(falhou ? 1 : 0);
