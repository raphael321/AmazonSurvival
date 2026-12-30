// Tranco das pernas ao arrancar e parar com a aceleração do jogo, em 48 fases. uso: node tools/estudio/arrancada.mjs [cutia|onca] [mostra os casos acima deste valor]
import { abre, modelo } from './cru.mjs';
import { tranco } from './verifica.mjs';
const M = await abre("export { RigBody } from './rigs.js'; export { SPECIES } from './dinos.js';"), { THREE, RigBody, SPECIES } = M, qual = process.argv[2] || 'cutia', g = await modelo(M, `assets/bicho-${qual}.glb`), HZ = 120;
const sp = { ...SPECIES[qual], pelo: null, pele: null, escamas: null }, run = sp.run, sobe = sp.presa ? sp.arranque || 1100 : 260, R = { arranca: [], para: [] };
for (let n = 0; n < 48; n++) {
  const B = new RigBody(new THREE.Scene(), g, sp), d = { sp, x: 0, y: 0, z: 0, a: 0, id: 1, t: n * 0.37, speed: 0, scale: 1, rest: 0, swim: 0, state: 'walk', timer: 1, olha: null }, Q = [], log = [];
  const t1 = 1 + n * 0.05, t2 = t1 + 2.5 + n * 0.021;
  for (let i = 0; i < 9 * HZ; i++) { const t = i / HZ, quer = t < 0.6 ? 0 : t < t1 ? sp.walk : t < t2 ? run : 0; d.t += 1 / HZ; d.speed += Math.max(-380 / HZ, Math.min((quer > d.speed ? sobe : 380) / HZ, quer - d.speed)); d.x += d.speed / HZ;
    B.update(d, { floorAt: () => 0 }, true, 1 / HZ); const j = {}; for (const [k, b] of Object.entries(B.bones)) j[k] = b.quaternion.toArray(); Q.push({ juntas: j }); log.push(B.quatro.pernas.map((p) => `${p.nome}${p.pe.ar ? 'ar' : 'ch'} t${p.pe.t.toFixed(2)} u${p.pe.u.toFixed(2)} D${p.estica.toFixed(2)}`).join(' | ') + ` gal ${B.quatro.galope.toFixed(2)} v ${d.speed | 0} ciclo ${B.quatro.ciclo.toFixed(2)}`); }
  for (const [nome, a, b] of [['arranca', t1, t1 + 1], ['para', t2, t2 + 1.4]]) { const i0 = Math.round(a * HZ), r = Object.entries(tranco(Q.slice(i0, Math.round(b * HZ)), 1 / HZ)).filter(([k]) => /Limb/.test(k)).sort((x, y) => y[1].muda - x[1].muda)[0]; R[nome].push(r[1].muda);
    if (process.argv[3] && r[1].muda > +process.argv[3]) { console.log(nome, 'caso', n, r[0], r[1].muda.toFixed(0)); for (let k = -3; k <= 2; k++) console.log('   ', log[i0 + r[1].onde + k]); } }
}
for (const k in R) { const s = R[k].sort((a, b) => a - b); console.log(qual, k, 'mediana', s[24].toFixed(0), 'pior', s[47].toFixed(0)); }
