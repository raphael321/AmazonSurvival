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

/** Malha que projeta sombra com menos triângulos: o índice traz primeiro os da imagem (vistos) e, no fim, os da sombra. */
export function sombraLeve(malha, vistos) {
  const g = malha.geometry, sombra = g.index.count - vistos;
  g.setDrawRange(0, vistos);
  malha.onBeforeShadow = () => g.setDrawRange(vistos, sombra);
  malha.onAfterShadow = () => g.setDrawRange(0, vistos);
}
