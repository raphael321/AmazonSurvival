// O tiro com arco no corpo de verdade, sem navegador: node tools/estudio/arco.mjs [m|f]
// Puxa e solta parado e andando, com a mira de -50 a 50 graus, e mede: a flecha aponta para a mira? a mão está na corda?
// o punho do arco dobra quanto? o arco entra no corpo? algum osso salta? E a conta do tempo: clique curto não gasta flecha.
import { abre, modelo } from './cru.mjs';
const M = await abre("export { PersonMesh } from './pessoa3d.js'; export { Tiro, ERGUE, PUXA } from './arco.js';"), { THREE, PersonMesh, Tiro } = M, V = THREE.Vector3, G = 180 / Math.PI;
let ruim = 0; const diz = (ok, t) => { if (!ok) ruim++; console.log(ok ? 'ok  ' : 'RUIM', t); };
{ // tempo e força, igual a 30 e a 144 quadros
  const corre = (hz, solta) => { const T = new Tiro(), dt = 1 / hz; let r = null; for (let t = 0; t < 2; t += dt) if (T.passo(dt, { segura: t < solta, aperta: t === 0, pode: true })) r = T.forca; return r; };
  diz(corre(60, 0.1) === null && corre(60, 0.4) === null, 'clique curto baixa o arco e não gasta flecha');
  diz(corre(60, 1.5) === 1 && corre(144, 1.5) === 1 && Math.abs(corre(30, 0.65) - corre(144, 0.65)) < 0.12, `força: meia ${corre(60, 0.65)?.toFixed(2)}, cheia ${corre(60, 1.5)}, igual a 30 e a 144 quadros por segundo`);
  const T = new Tiro(); T.passo(0.016, { segura: true, aperta: true, pode: true }); for (let i = 0; i < 60; i++) T.passo(0.016, { segura: true, aperta: false, pode: true }); T.passo(0.016, { segura: true, aperta: false, pode: false });
  diz(T.fase === 'baixa' && T.passo(0.016, { segura: false, aperta: false, pode: true }) === null, 'mordida, troca de arma ou mochila aberta baixam o arco sem atirar');
}
const CORPO = [['Hips', 'Spine1', 0.14], ['Spine1', 'Neck', 0.15], ['Head', null, 0.1], ['LeftUpLeg', 'LeftLeg', 0.09], ['RightUpLeg', 'RightLeg', 0.09], ['LeftLeg', 'LeftFoot', 0.06], ['RightLeg', 'RightFoot', 0.06]];
for (const corpo of process.argv[2] ? [process.argv[2]] : ['m', 'f']) {
  const itens = (await modelo(M, 'assets/ferramentas.glb')).scene, g = await modelo(M, `assets/pessoa-${corpo}.glb`), P = new PersonMesh(new THREE.Scene());
  P.pedido = corpo; P.monta(g, { scene: itens }); P.chao = () => 0;
  const w = (n) => P.raiz.getObjectByName(n).getWorldPosition(new V());
  for (const [nome, v, lado] of [['parado', 0, 0], ['andando', 60, 0], ['de lado', 60, 1.57], ['de costas', 60, 3.14]]) {
    const pior = { mira: 0, mao: 0, punho: 0, dentro: 0, salto: 0 }, onde = {};
    for (const alto of [-50, -25, 0, 25, 50]) {
      const T = new Tiro(), p = { x: 0, y: 0, z: 0, vx: Math.cos(lado) * v, vy: Math.sin(lado) * v, vz: 0, angle: 0, grounded: true, weapon: 'arco', tiro: T, mira: new V(Math.cos(alto / G), Math.sin(alto / G), 0) }, dt = 1 / 60; let antes = null;
      for (let t = 0; t < 3.2; t += dt) {
        T.passo(dt, { segura: t > 0.6 && t < 2.3, aperta: Math.abs(t - 0.6) < dt / 2 + 1e-9, pode: true }); p.x += p.vx * dt; p.y += p.vy * dt; P.update(p, dt); P.group.updateMatrixWorld(true);
        const C = P.corpoArco, junto = ['LeftHand', 'RightHand', 'Head'].map((n) => w(n).sub(P.group.position)), nota = (k, x) => { if (x > pior[k]) { pior[k] = x; onde[k] = `${alto}° ${t.toFixed(2)}s`; } };
        if (antes && t > 0.3) junto.forEach((a, i) => nota('salto', a.distanceTo(antes[i]) / 48 / dt)); antes = junto;
        if (!T.mirando || T.puxa < 0.6) continue;
        const F = C.flecha, d = new V(0, 1, 0).transformDirection(F.matrixWorld); nota('mira', d.angleTo(p.mira) * G);
        const no = C.arco.localToWorld(new V(0, C.no, 0)); nota('mao', no.distanceTo(w('RightHandIndex2').add(w('RightHandMiddle2')).multiplyScalar(0.5)) / 48 * 100); nota('punho', w('LeftHand').sub(w('LeftForeArm')).angleTo(w('LeftHandMiddle1').sub(w('LeftHand'))) * G);
        for (const z of [-0.95, -0.7, -0.4, -0.2, 0.2, 0.4, 0.7, 0.95]) { const q = C.arco.localToWorld(new V(0, 0.04 - 0.14 * z * z - 0.135 * C.k * Math.abs(z) ** 2.3, z)); for (const [a, b, r] of CORPO) { const A = w(a), B = b ? w(b) : A.clone().add(new V(0, 5, 0)); nota('dentro', r * 100 - new THREE.Line3(A, B).closestPointToPoint(q, true, new V()).distanceTo(q) / 48 * 100); } }
        pior.estica = Math.max(pior.estica || 0, -C.no);
      }
    }
    diz(pior.mira < 4 && pior.mao < 3 && pior.punho < 75 && pior.dentro < 1.5 && pior.salto < 11 && pior.estica > 0.45, `${corpo} ${nome}: flecha x mira ${pior.mira.toFixed(1)}° | mão x corda ${pior.mao.toFixed(1)} cm (${onde.mao}) | punho ${pior.punho.toFixed(0)}° (${onde.punho}) | arco no corpo ${pior.dentro.toFixed(1)} cm (${onde.dentro || '-'}) | junta ${pior.salto.toFixed(1)} m/s (${onde.salto}) | corda a ${(pior.estica * 100).toFixed(0)} cm`);
  }
}
// tiros seguidos, mirando e virando: nenhum osso do braço pode saltar num quadro (antes: 180 graus)
for (const corpo of process.argv[2] ? [process.argv[2]] : ['m', 'f']) { const itens = (await modelo(M, 'assets/ferramentas.glb')).scene, P = new PersonMesh(new THREE.Scene()); P.pedido=corpo; P.monta(await modelo(M, `assets/pessoa-${corpo}.glb`), { scene: itens }); P.chao=()=>0;
 const nomes=['Shoulder','Arm','ForeArm','Hand'].flatMap(n=>['Left'+n,'Right'+n]), O=nomes.map(n=>P.raiz.getObjectByName(n)); let pior=[0,''];
 for (const giro of [0,-4,8]) for (const ciclo of [0.5,0.9,1.3,2]) { const T=new Tiro(),dt=1/60,p={x:0,y:0,z:0,vx:0,vy:0,vz:0,angle:0,grounded:true,weapon:'arco',tiro:T,mira:new V(1,0,0)}; let an=null,max=0,q='',em=0,arma0;
  for(let t=0;t<6;t+=dt){ const f=(t%(ciclo+0.35)), seg=t>0.5&&f<ciclo; p.angle+=giro*dt*Math.sin(t*1.7); const el=0.3*Math.sin(t*2); p.mira.set(Math.cos(p.angle)*Math.cos(el),Math.sin(el),Math.sin(p.angle)*Math.cos(el)); T.passo(dt,{segura:seg,aperta:seg&&f<dt+1e-9,pode:true}); if(t<1)p.vx=60;else p.vx=0; p.x+=p.vx*dt; P.update(p,dt);
   const n=O.map(o=>o.quaternion.clone()); if(an&&t>0.4) n.forEach((a,i)=>{const g=a.angleTo(an[i])*G; if(g>max){max=g;q=nomes[i];em=t;arma0=T.fase+T.t.toFixed(2)+' p'+T.puxa.toFixed(2);}}); an=n; }
  if(max>pior[0]) pior=[max,`${q}, giro ${giro}, segurando ${ciclo} s, aos ${em.toFixed(2)} s, ${arma0}`]; }
 diz(pior[0]<30,`${corpo} tiros seguidos: maior giro ${pior[0].toFixed(0)}° (${pior[1]})`); }
process.exit(ruim ? 1 : 0);
