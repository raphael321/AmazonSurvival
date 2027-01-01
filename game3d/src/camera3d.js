import * as THREE from 'three';

// Câmera do jogo com dois modos:
// - 'terceira': atrás do personagem, baixa, girada pelo mouse (clique trava o mouse; Esc solta;
//   sem trava, arrastar com o botão direito também gira). Roda = distância.
// - 'tatica': vista de cima 3/4, fixa a 45° (a visão anterior).
// Coordenadas do jogo: x leste, y sul, z cima; three = (x, z, y).

export class GameCamera {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.mode = 'terceira';
    this.yaw = -Math.PI * 0.75; // olhando para noroeste (mesmo lado da visão tática)
    this.pitch = 0.3; // radianos acima do horizonte
    this.dist = 270;
    this.tactical = { dist: 1150, pitch: 38 };
    this.target = new THREE.Vector3();
    this.locked = false;
    this.dragging = false;
    this.sens = 0.0026;
    this.tremor = 1; // quanto as pancadas mexem a câmera (0 a 1, no painel)
    this.peso = 0; this.fov = 55; this.vy = 0; this.baixa = 0; this.giro = 0; this.t = 0;
    this.idle = 9; // segundos sem mexer o mouse (a câmera volta para trás do personagem)
    dom.addEventListener('mousedown', (e) => {
      if (this.mode !== 'terceira') return;
      if (e.button === 2) this.dragging = true;
      // trava o mouse ao clicar (opcional: alguns ambientes recusam)
      if (e.button === 0 && !this.locked && dom.requestPointerLock) {
        try { const p = dom.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* sem trava: usa arrastar */ }
      }
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.dragging = false; });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; });
    addEventListener('mousemove', (e) => {
      if (this.mode !== 'terceira' || !(this.locked || this.dragging)) return;
      this.yaw += e.movementX * this.sens;
      this.idle = 0;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * this.sens, -0.35, 1.25);
    });
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      const k = 1 + Math.sign(e.deltaY) * 0.1;
      if (this.mode === 'terceira') this.dist = THREE.MathUtils.clamp(this.dist * k, 160, 1200);
      else this.tactical.dist = THREE.MathUtils.clamp(this.tactical.dist * k, 400, 4000);
    }, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // giro pedido por fora (direcional do controle), em radianos
  gira(dx, dy) {
    if (this.mode !== 'terceira' || (!dx && !dy)) return;
    this.yaw += dx; this.idle = 0;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy, -0.35, 1.25);
  }

  /** Câmera por cima do ombro (lado, em unidades): quem está na frente do personagem deixa de ficar atrás das costas dele. */
  porOmbro(quer, dt, pressa = 1.8) { this.ombro = (this.ombro || 0) + (quer - (this.ombro || 0)) * (1 - Math.exp(-dt * pressa)); if (Math.abs(this.ombro) < 0.05 && !quer) this.ombro = 0; }

  // pancada: empurrão curto que volta sozinho
  tranco(forca) { forca *= this.tremor; if (!(forca > 0)) return; this.vy -= 46 * forca; this.sacode = Math.min(1, (this.sacode || 0) + forca); }

  // andando para frente, sem mexer o mouse: a câmera volta devagar para trás do personagem
  follow(dt, heading, moving) {
    this.idle += dt;
    if (this.mode !== 'terceira' || !moving || this.idle < 0.8) return;
    const d = Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw));
    if (Math.abs(d) > 1.9) return; // andando de costas/de lado: não gira (evita rodar sem parar)
    this.yaw += d * (1 - Math.exp(-dt * 1.6));
  }

  // corpo da câmera: acompanha a passada, afunda ao cair, inclina na curva e abre o ângulo na corrida
  corpo(dt, { fase, veloc, vz, chao }) {
    this.t += dt;
    const k = (v) => 1 - Math.exp(-dt * v), corre = THREE.MathUtils.smoothstep(veloc, 130, 230);
    this.peso += ((chao ? Math.min(1, veloc / 90) : 0) - this.peso) * k(6);
    this.fov += (55 + 5 * corre - this.fov) * k(2.5);
    if (chao && this.caindo < -140) this.vy = Math.max(-150, this.caindo * 0.3); // aterrissagem
    this.caindo = chao ? 0 : vz;
    this.vy += (-this.baixa * 190 - this.vy * 19) * dt;
    this.baixa += this.vy * dt;
    const d = this.yaw - (this.yawAnt ?? this.yaw), gira = dt > 0 ? THREE.MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)) / dt, -3, 3) : 0;
    this.yawAnt = this.yaw;
    this.giro += (gira * 0.008 - this.giro) * k(4);
    const p = this.peso * (1 + 0.7 * corre), a = fase * Math.PI * 2;
    this.sacode = (this.sacode || 0) * Math.exp(-dt * 11);
    const s = this.sacode;
    this.bal = { y: -Math.abs(Math.sin(a)) * 2.3 * p + this.baixa + Math.sin(this.t * 0.9) * 0.35, x: Math.sin(a) * 1.3 * p + Math.sin(this.t * 0.53) * 0.4 + Math.sin(this.t * 71) * 1.1 * s, r: Math.sin(a) * 0.0022 * p + this.giro + Math.sin(this.t * 58) * 0.005 * s };
  }

  toggle() {
    this.mode = this.mode === 'terceira' ? 'tatica' : 'terceira';
    if (this.mode === 'tatica' && document.exitPointerLock && this.locked) document.exitPointerLock();
  }

  // direção "para frente" e "direita" no chão (coordenadas do jogo), para o WASD
  basis() {
    if (this.mode === 'tatica') {
      const f = [-Math.SQRT1_2, -Math.SQRT1_2];
      return { fwd: f, right: [-f[1], f[0]] };
    }
    const f = [Math.cos(this.yaw), Math.sin(this.yaw)];
    return { fwd: f, right: [-f[1], f[0]] };
  }

  // ground(x, y) = altura do chão: a câmera nunca entra no terreno
  update(dt, px, py, pz, ground) {
    const goal = new THREE.Vector3(px, pz + (this.mode === 'terceira' ? 72 - (this.agacha || 0) : 40), py);
    this.target.lerp(goal, 1 - Math.exp(-dt * (this.mode === 'terceira' ? 10 : 6)));
    const cam = this.camera;
    let pos;
    if (this.mode === 'terceira') {
      const f = [Math.cos(this.yaw), Math.sin(this.yaw)];
      // morro entre a câmera e o personagem: ela sobe por cima dele, até uns 57 graus; só depois disso se aproxima
      let morro = this.pitch;
      for (let k = 1; k <= 8; k++) {
        const t = (k / 8) * this.dist * Math.cos(this.pitch), a = Math.atan2(ground(this.target.x - f[0] * t, this.target.z - f[1] * t) + 24 - (this.target.y - 14), t);
        morro = Math.max(morro, Math.min(1, a));
      }
      this.ergue = (this.ergue || 0) + (morro - this.pitch - (this.ergue || 0)) * (1 - Math.exp(-dt * (morro - this.pitch > (this.ergue || 0) ? 7 : 2.5)));
      const ch = Math.cos(this.pitch + this.ergue), sh = Math.sin(this.pitch + this.ergue);
      let d = this.dist;
      // se um morro fica entre a câmera e o personagem, aproxima a câmera
      for (let k = 1; k <= 6; k++) {
        const t = (k / 6) * d;
        const x = this.target.x - f[0] * ch * t, y = this.target.z - f[1] * ch * t, z = this.target.y + sh * t;
        if (ground(x, y) + 18 > z) { d = Math.max(90, t * 0.85); break; }
      }
      // caverna: a câmera encosta na parede em vez de atravessar a rocha
      const om = this.ombro || 0; if (this.collide) d = this.collide(om ? new THREE.Vector3(this.target.x - f[1] * om, this.target.y, this.target.z + f[0] * om) : this.target, new THREE.Vector3(-f[0] * ch, sh, -f[1] * ch), d);
      if (om && this.collide) { // por cima do ombro a linha até o personagem é outra: um tronco no meio dela tapava a luta inteira
        const v = new THREE.Vector3(-f[0] * ch * d - f[1] * om, sh * d, -f[1] * ch * d + f[0] * om), l = v.length(), livre = this.collide(this.target, v.divideScalar(l), l); if (livre < l) d *= livre / l;
      }
      // encosta depressa quando algo tapa a vista e volta devagar: sem isso a câmera pula a cada tronco
      this.dAgora = Math.min(this.dAgora ?? d, this.dist * 1.2);
      this.dAgora += (d - this.dAgora) * (1 - Math.exp(-dt * (d < this.dAgora ? (this.duro ? 1e3 : 12) : 2.2)));
      d = this.dAgora;
      pos = new THREE.Vector3(this.target.x - f[0] * ch * d, this.target.y + sh * d, this.target.z - f[1] * ch * d);
      const g = ground(pos.x, pos.z) + 22;
      if (pos.y < g) pos.y = g;
      this.base = (this.base || cam.position.clone()).lerp(pos, 1 - Math.exp(-dt * 18));
      const b = this.bal || { x: 0, y: 0, r: 0 }, o = this.ombro || 0, lx = -f[1] * (b.x + o), lz = f[0] * (b.x + o), mx = -f[1] * (b.x * 0.6 + o), mz = f[0] * (b.x * 0.6 + o);
      cam.position.set(this.base.x + lx, o ? Math.max(this.base.y + b.y, ground(this.base.x + lx, this.base.z + lz) + 20) : this.base.y + b.y, this.base.z + lz);
      cam.lookAt(this.target.x + mx, this.target.y + 10 + b.y * 0.6, this.target.z + mz);
      cam.rotateZ(b.r);
    } else {
      const p = THREE.MathUtils.degToRad(this.tactical.pitch), D = this.tactical.dist;
      pos = new THREE.Vector3(this.target.x + Math.cos(p) * D * 0.7071, this.target.y + Math.sin(p) * D, this.target.z + Math.cos(p) * D * 0.7071);
      cam.position.copy(pos);
      cam.lookAt(this.target);
    }
  }

  // ponto de mira no chão à frente (para o golpe virar para onde a câmera olha)
  aim(px, py) {
    const { fwd } = this.basis();
    return [px + fwd[0] * 100, py + fwd[1] * 100];
  }
}
