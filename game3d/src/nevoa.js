import * as THREE from 'three';

// Profundidade do ar: a névoa do three trocada por uma de distância e altura, mais densa junto do
// chão, que tinge primeiro de azul e acende na direção do sol. Vale para todo material com névoa,
// inclusive os shaders próprios que incluem fog_vertex e fog_fragment; ninguém precisa mudar nada.
// scene.fog continua mandando na cor e na densidade (a gruta usa isso).

// Objetos simples de propósito: o three copia Vector3 e Color por material, e estes são de todos.
// Mude os campos (x, y, z), nunca o objeto.
export const AR = {
  uArSol: { value: { x: 0, y: 1, z: 0 } }, // direção do sol ou da lua
  uArCor: { value: { x: 0, y: 0, z: 0 } }, // luz espalhada perto dele
  uArBruma: { value: { x: 0, y: 700, z: 0 } }, // densidade junto do chão, altura em que cai, nível do chão
};
Object.assign(THREE.UniformsLib.fog, AR);
for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms.fogColor) Object.assign(s.uniforms, AR);

/** Espalhamento em volta do sol; o domo do céu usa a mesma conta, para o horizonte casar. */
export const AR_GLSL = /* glsl */ `
float arFase(float s) { s = max(s, 0.0); float a = s * s; a *= a; return 0.35 * a + 0.65 * a * a * a; }`;

THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogRaio;
#endif`;
THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogRaio = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor, uArSol, uArCor, uArBruma;
  uniform float fogDensity;
  varying float vFogDepth;
  varying vec3 vFogRaio;
  ${AR_GLSL}
  vec3 arNevoa( vec3 cor ) {
    float dist = length( vFogRaio );
    // média da densidade ao longo do raio, com a queda exponencial pela altura
    float k = clamp( vFogRaio.y / uArBruma.y, -8.0, 8.0 );
    float media = abs( k ) < 0.01 ? 1.0 : ( 1.0 - exp( - k ) ) / k;
    media *= exp( - max( cameraPosition.y - uArBruma.z, 0.0 ) / uArBruma.y );
    media = min( media, 4.0 );
    float longe = fogDensity * max( dist - 450.0, 0.0 ); // o primeiro plano (uns 9 m) fica limpo
    float t = longe * longe * mix( 0.6, 1.0, min( media, 1.0 ) ) + uArBruma.x * max( dist - 700.0, 0.0 ) * media;
    vec3 passa = exp( - t * vec3( 0.86, 1.0, 1.16 ) );
    // debaixo das copas o ar recebe menos luz: a névoa é mais funda e fria, azul-esverdeada; ao longe volta à cor do céu
    float alto = cameraPosition.y + vFogRaio.y - uArBruma.z;
    vec3 sob = mix( vec3( 0.36, 0.47, 0.47 ), vec3( 1.0 ), max( smoothstep( 500.0, 2600.0, alto ), smoothstep( 5000.0, 14000.0, dist ) ) );
    return cor * passa + ( fogColor * sob + uArCor * arFase( dot( vFogRaio / max( dist, 0.001 ), uArSol ) ) ) * ( 1.0 - passa );
  }
#endif`;
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  gl_FragColor.rgb = arNevoa( gl_FragColor.rgb );
#endif`;
