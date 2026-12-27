import { CLIMA } from './clima.js';
import { tempoSettings } from './tempo3d.js';

// Pontos de foto fixos, para comparar antes e depois: câmera, hora, clima e bicho sempre iguais.
// No console: __game.ponto('rio')  ·  __game.ponto() devolve o jogo ao normal.
// cam e alvo em coordenadas do mundo do jogo [x leste, y sul, altura]; 'chao' soma a altura do terreno no lugar.
export const PONTOS = {
  trilha: { cam: [-660, 448, 78], alvo: [-240, 666, 34], jogador: [-352, 608, 0.48], hora: 14.75, clima: 'chuva' },
  rio: { cam: [470, 985, 95], alvo: [850, 1330, -10], jogador: [555, 1010, 0.7], hora: 16.6, clima: 'sol' },
  cachoeira: { cam: [640, 1230, 75], alvo: [1200, 1435, 95], jogador: [310, 1196, 0.2], hora: 10, clima: 'abrindo' },
  campo: { cam: [330, 215, 85], alvo: [640, 330, 45], jogador: [470, 262, 0.4], hora: 15.5, clima: 'sol' },
  retrato: { cam: [-268, 640, 84], alvo: [-352, 608, 70], jogador: [-352, 608, 0.42], hora: 14.75, clima: 'nublado' },
  onca: { cam: [420, 180, 62], alvo: [530, 250, 26], jogador: [100, 100, 0], bicho: ['onca', 530, 250, 2.4], hora: 15.5, clima: 'sol' },
  noite: { cam: [-655, 610, 78], alvo: [-470, 728, 40], jogador: [-545, 700, 0.5], hora: 20.5, clima: 'sol' },
};

export function criaPonto(g) {
  const camUpdate = g.gameCam.update.bind(g.gameCam), corpo = g.gameCam.corpo.bind(g.gameCam);
  let antes = null, bicho = null;
  return (nome) => {
    if (bicho) { bicho.x += 1e5; bicho = null; } // longe, a lista o recolhe sozinha
    const p = PONTOS[nome];
    if (!p) {
      g.view.semRecorte = false;
      g.gameCam.update = camUpdate; g.gameCam.corpo = corpo;
      if (antes) { Object.assign(tempoSettings, antes); antes = null; }
      return Object.keys(PONTOS);
    }
    g.view.semRecorte = true;
    g.pos.novo = true; // exposição e histórico recomeçam: a foto não depende da anterior
    antes ||= { ...tempoSettings };
    tempoSettings.automatico = tempoSettings.relogio = false;
    g.tempo.pula(p.clima, p.hora);
    Object.assign(g.player, { x: p.jogador[0], y: p.jogador[1], z: g.world.groundZ(...p.jogador), vx: 0, vy: 0, angle: p.jogador[2] ?? 0 });
    if (p.jogador[2] !== undefined) g.player.angle = p.jogador[2];
    // os outros bichos saem do quadro
    for (const d of g.dinos.list) if (!d.sp.cave && d.x < 5e4) d.x += 1e5;
    if (p.capivara === undefined) g.capy.x += 1e4;
    const F = g.world.field, z = (q) => F.H(q[0], q[1]) + q[2];
    if (p.bicho) {
      bicho = g.dinos.spawn(p.bicho[0], p.bicho[1], p.bicho[2]);
      bicho.think = () => {}; bicho.a = p.bicho[3]; bicho.want = 0; bicho.state = 'idle';
    }
    g.gameCam.corpo = () => {};
    g.gameCam.update = () => {
      const c = g.camera;
      if (c.fov !== 55) { c.fov = 55; c.updateProjectionMatrix(); }
      c.position.set(p.cam[0], z(p.cam), p.cam[1]);
      c.lookAt(p.alvo[0], z(p.alvo), p.alvo[1]);
      g.gameCam.target.set(g.player.x, g.player.z + 72, g.player.y);
    };
    return CLIMA.estado;
  };
}
