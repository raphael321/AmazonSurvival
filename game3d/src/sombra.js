import * as THREE from 'three';

// Filtro da sombra do sol. O PCF do three soma 17 leituras sem interpolar: a borda anda de texel em texel
// e as manchas de sol viram uma grade de quadradinhos. Aqui são 16 leituras alinhadas aos texels, com o peso
// das bordas correndo com a posição: uma caixa de 3 texels que desliza sem degrau, pelo mesmo custo.
export const MAPA = 3072; // lado do mapa (medido na RTX 4050: 0,2 a 0,4 ms a mais que 2048)
export const LARGURA = 2200; // trecho do mundo coberto, em unidades

const FILTRO = /* glsl */ `
      vec2 pT = shadowCoord.xy * shadowMapSize - 0.5, iT = floor( pT ), fT = pT - iT;
      vec4 wx = vec4( 1.0 - fT.x, 1.0, 1.0, fT.x ), wy = vec4( 1.0 - fT.y, 1.0, 1.0, fT.y );
      shadow = 0.0;
      for ( int j = 0; j < 4; j ++ ) {
        vec4 linha;
        for ( int i = 0; i < 4; i ++ ) linha[ i ] = texture2DCompare( shadowMap, ( iT + vec2( float( i ) - 0.5, float( j ) - 0.5 ) ) / shadowMapSize, shadowCoord.z );
        shadow += dot( linha, wx ) * wy[ j ];
      }
      shadow /= 9.0;
`;

/** Troca o filtro em todos os materiais. Chamar antes de compilar o primeiro. */
export function filtroDaSombra() {
  const nome = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[nome], ini = src.indexOf('#if defined( SHADOWMAP_TYPE_PCF )', src.indexOf('float getShadow(')), fim = src.indexOf('#elif', ini);
  if (ini < 0 || fim < 0) return console.warn('sombra: o three mudou, fica o filtro dele');
  const linha = src.indexOf('\n', ini) + 1;
  THREE.ShaderChunk[nome] = src.slice(0, linha) + FILTRO + src.slice(fim);
}

const _c = new THREE.Vector3(), FOLGA = 15;
/**
 * Malha com vários detalhes no mesmo índice. faixas: [até que distância da câmera, início, quantos], do mais fino ao mais
 * simples; sombra: [início, quantos]. A folga evita que quem para bem no limite veja a troca indo e voltando.
 */
export function porDistancia(malha, faixas, sombra) {
  const g = malha.geometry; let n = 0; malha.userData.faixas = faixas; // para as provas
  const usa = () => g.setDrawRange(faixas[n][1], faixas[n][2]);
  if (!g.boundingSphere) g.computeBoundingSphere();
  malha.onBeforeRender = (r, cena, camera) => {
    if (camera.userData.reflexo) return g.setDrawRange(...faixas[faixas.length - 1].slice(1)); // na água o mais simples basta
    const d = _c.copy(g.boundingSphere.center).applyMatrix4(malha.matrixWorld).distanceTo(camera.getWorldPosition(_p)) - g.boundingSphere.radius;
    while (n + 1 < faixas.length && d > faixas[n][0] + FOLGA) n++;
    while (n > 0 && d < faixas[n - 1][0] - FOLGA) n--;
    usa();
  };
  if (sombra) { malha.onBeforeShadow = () => g.setDrawRange(...sombra); malha.onAfterShadow = usa; }
  usa();
}
const _p = new THREE.Vector3();
