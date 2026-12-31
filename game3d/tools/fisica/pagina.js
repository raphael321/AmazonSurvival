// Prova pequena: o motor carrega numa página do Claude, com a política de segurança dela? Uma caixa cai de 2 m.
import { init, World, RigidBodyDesc, ColliderDesc } from '../../src/vendor/rapier.js';
const diz = (t) => { document.body.append(Object.assign(document.createElement('p'), { textContent: t })); console.error('PROVA ' + t); };
document.addEventListener('securitypolicyviolation', (e) => diz('barrado: ' + e.violatedDirective + ' ' + e.blockedURI));
try {
  const t = performance.now(), r = await fetch('assets/rapier.wasm');
  await init(await r.arrayBuffer());
  const w = new World({ x: 0, y: -9.81, z: 0 });
  w.createCollider(ColliderDesc.cuboid(5, 0.1, 5));
  const c = w.createRigidBody(RigidBodyDesc.dynamic().setTranslation(0, 2, 0)); w.createCollider(ColliderDesc.cuboid(0.2, 0.2, 0.2), c);
  for (let i = 0; i < 180; i++) w.step();
  diz('o motor carregou (' + r.headers.get('content-type') + ') e a caixa parou a ' + c.translation().y.toFixed(2) + ' m, em ' + (performance.now() - t).toFixed(0) + ' ms');
} catch (e) { diz('falhou: ' + e); }
