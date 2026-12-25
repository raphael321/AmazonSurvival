// Vento da mata. Incluído numa cópia do HDRP/Lit gerada pelo menu "Amazon Survival > Montar jogo".
// Roda igual no quadro atual e no anterior (o HDRP passa o tempo de cada um), então o TAA e o DLSS não borram.
#ifndef AMAZON_VENTO_INCLUDED
#define AMAZON_VENTO_INCLUDED

float _VentoForca;   // 0 a 2, vem do script Ceu
float4 _VentoPisa;   // posição do jogador: o mato baixo se abre

float VentoOnda(float2 p, float t)
{
    // três ondas que não se repetem juntas: rajada longa, balanço e tremor
    return sin(dot(p, float2(0.031, 0.047)) + t * 0.55) * 0.55
         + sin(dot(p, float2(0.113, -0.071)) + t * 1.27) * 0.30
         + sin(dot(p, float2(-0.29, 0.37)) + t * 2.9) * 0.15;
}

AttributesMesh ApplyMeshModification(AttributesMesh input, float3 timeParameters)
{
    float t = timeParameters.x;
    float4x4 objParaMundo = GetObjectToWorldMatrix();
    float3 posRWS = mul(objParaMundo, float4(input.positionOS, 1.0)).xyz;
    float3 pivo = GetAbsolutePositionWS(float3(objParaMundo._m03, objParaMundo._m13, objParaMundo._m23));
    float3 pos = GetAbsolutePositionWS(posRWS);
    float h = max(0.0, pos.y - pivo.y);

    // tronco: dobra com o quadrado da altura; planta baixa: dobra mais cedo
    float rajada = 0.55 + VentoOnda(pivo.xz, t);
    float dobra = (min(h, 2.0) * 0.022 + h * h * 0.0011) * _VentoForca;
    float3 desvio = float3(0.86, 0.0, 0.51) * rajada * dobra;
    desvio += float3(-0.51, 0.0, 0.86) * sin(t * 1.1 + pivo.x * 0.7 + pivo.z) * dobra * 0.28;

#ifdef _DOUBLESIDED_ON
    // folhas: tremor próprio de cada ramo
    float fase = dot(pos, float3(1.7, 2.3, 1.1));
    float treme = _VentoForca * 0.018 * saturate(h) * (0.6 + 0.4 * rajada);
    desvio += float3(sin(t * 5.1 + fase), sin(t * 6.3 + fase * 1.3) * 0.7, cos(t * 4.7 + fase * 0.8)) * treme;
#endif

    // o jogador abre caminho nas plantas de até 1,6 m
    float2 longe = pos.xz - _VentoPisa.xz;
    float d = length(longe);
    float altura = 1.0 - saturate((h - 1.0) / 0.6);
    float empurra = saturate(1.0 - d / 0.85) * saturate(h * 2.0) * altura * step(abs(pivo.y - _VentoPisa.y), 1.6) * _VentoPisa.w;
    desvio.xz += longe / max(d, 0.05) * empurra * 0.42;
    desvio.y -= empurra * 0.22 * min(h, 1.0);

    input.positionOS += mul((float3x3)GetWorldToObjectMatrix(), desvio);
    return input;
}
#endif
