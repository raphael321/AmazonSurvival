using System;
using AmazonSurvival;

/// <summary>
/// O som do passo tem que sair uma vez por pisada e com o pé perto do chão. As curvas são as animações reais do personagem
/// (posição do pé para a frente e altura, 30 quadros por segundo, um ciclo).
/// </summary>
static class Passos
{
    static readonly (string nome, float[] z, float[] y)[] PES =
    {
            ("andar_m_e", new[] { -0.341f, -0.385f, -0.428f, -0.462f, -0.484f, -0.475f, -0.442f, -0.390f, -0.330f, -0.263f, -0.185f, -0.096f, 0.001f, 0.110f, 0.218f, 0.314f, 0.369f, 0.371f, 0.336f, 0.313f, 0.275f, 0.227f, 0.174f, 0.124f, 0.073f, 0.021f, -0.052f, -0.119f, -0.175f, -0.226f, -0.269f, -0.306f },
                new[] { 0.119f, 0.137f, 0.151f, 0.171f, 0.194f, 0.230f, 0.264f, 0.286f, 0.287f, 0.274f, 0.248f, 0.213f, 0.177f, 0.148f, 0.133f, 0.138f, 0.153f, 0.146f, 0.130f, 0.129f, 0.129f, 0.127f, 0.125f, 0.125f, 0.124f, 0.124f, 0.118f, 0.115f, 0.110f, 0.109f, 0.107f, 0.106f }),
            ("andar_m_d", new[] { 0.327f, 0.316f, 0.286f, 0.252f, 0.210f, 0.158f, 0.108f, 0.059f, 0.010f, -0.038f, -0.088f, -0.133f, -0.181f, -0.228f, -0.272f, -0.316f, -0.360f, -0.400f, -0.436f, -0.466f, -0.476f, -0.465f, -0.437f, -0.392f, -0.334f, -0.272f, -0.171f, -0.068f, 0.040f, 0.142f, 0.227f, 0.288f },
                new[] { 0.132f, 0.119f, 0.110f, 0.110f, 0.111f, 0.112f, 0.112f, 0.112f, 0.113f, 0.117f, 0.118f, 0.122f, 0.127f, 0.131f, 0.136f, 0.141f, 0.151f, 0.165f, 0.181f, 0.199f, 0.216f, 0.251f, 0.288f, 0.317f, 0.326f, 0.314f, 0.263f, 0.210f, 0.165f, 0.137f, 0.124f, 0.120f }),
            ("correr_m_e", new[] { 0.176f, 0.077f, -0.017f, -0.109f, -0.203f, -0.287f, -0.357f, -0.402f, -0.440f, -0.480f, -0.515f, -0.532f, -0.527f, -0.488f, -0.428f, -0.353f, -0.281f, -0.215f, -0.136f, -0.048f, 0.060f, 0.154f, 0.204f, 0.209f },
                new[] { 0.121f, 0.113f, 0.113f, 0.109f, 0.118f, 0.141f, 0.176f, 0.206f, 0.240f, 0.284f, 0.333f, 0.377f, 0.419f, 0.449f, 0.464f, 0.462f, 0.441f, 0.402f, 0.344f, 0.283f, 0.211f, 0.168f, 0.143f, 0.119f }),
            ("correr_m_d", new[] { -0.467f, -0.426f, -0.365f, -0.296f, -0.230f, -0.162f, -0.086f, -0.000f, 0.090f, 0.170f, 0.210f, 0.201f, 0.148f, 0.052f, -0.040f, -0.132f, -0.226f, -0.314f, -0.376f, -0.420f, -0.467f, -0.503f, -0.517f, -0.508f },
                new[] { 0.393f, 0.419f, 0.428f, 0.423f, 0.401f, 0.361f, 0.308f, 0.253f, 0.206f, 0.174f, 0.154f, 0.139f, 0.120f, 0.109f, 0.112f, 0.114f, 0.126f, 0.154f, 0.192f, 0.223f, 0.265f, 0.311f, 0.349f, 0.373f }),
            ("andar_f_e", new[] { -0.281f, -0.320f, -0.359f, -0.389f, -0.409f, -0.402f, -0.373f, -0.327f, -0.274f, -0.215f, -0.146f, -0.067f, 0.019f, 0.117f, 0.214f, 0.300f, 0.349f, 0.351f, 0.320f, 0.299f, 0.265f, 0.222f, 0.175f, 0.131f, 0.086f, 0.040f, -0.025f, -0.084f, -0.134f, -0.179f, -0.218f, -0.249f },
                new[] { 0.109f, 0.125f, 0.137f, 0.155f, 0.176f, 0.209f, 0.240f, 0.260f, 0.262f, 0.249f, 0.226f, 0.194f, 0.162f, 0.136f, 0.121f, 0.126f, 0.140f, 0.133f, 0.119f, 0.118f, 0.118f, 0.116f, 0.115f, 0.114f, 0.114f, 0.115f, 0.109f, 0.106f, 0.102f, 0.101f, 0.099f, 0.097f }),
            ("andar_f_d", new[] { 0.311f, 0.302f, 0.275f, 0.244f, 0.207f, 0.161f, 0.116f, 0.073f, 0.030f, -0.013f, -0.058f, -0.098f, -0.140f, -0.181f, -0.221f, -0.260f, -0.298f, -0.334f, -0.365f, -0.392f, -0.402f, -0.393f, -0.369f, -0.330f, -0.278f, -0.224f, -0.134f, -0.042f, 0.055f, 0.146f, 0.222f, 0.277f },
                new[] { 0.121f, 0.109f, 0.100f, 0.100f, 0.102f, 0.103f, 0.103f, 0.103f, 0.104f, 0.107f, 0.108f, 0.113f, 0.116f, 0.120f, 0.124f, 0.129f, 0.138f, 0.150f, 0.164f, 0.180f, 0.196f, 0.228f, 0.262f, 0.289f, 0.296f, 0.285f, 0.239f, 0.191f, 0.151f, 0.125f, 0.114f, 0.110f }),
            ("correr_f_e", new[] { 0.177f, 0.089f, 0.005f, -0.078f, -0.162f, -0.236f, -0.298f, -0.338f, -0.371f, -0.407f, -0.439f, -0.454f, -0.450f, -0.416f, -0.363f, -0.297f, -0.234f, -0.176f, -0.105f, -0.026f, 0.072f, 0.157f, 0.203f, 0.208f },
                new[] { 0.111f, 0.104f, 0.103f, 0.101f, 0.109f, 0.130f, 0.161f, 0.188f, 0.218f, 0.258f, 0.302f, 0.341f, 0.379f, 0.407f, 0.420f, 0.418f, 0.399f, 0.363f, 0.311f, 0.256f, 0.191f, 0.153f, 0.131f, 0.110f }),
            ("correr_f_d", new[] { -0.396f, -0.361f, -0.307f, -0.246f, -0.189f, -0.129f, -0.061f, 0.017f, 0.099f, 0.171f, 0.207f, 0.200f, 0.153f, 0.067f, -0.015f, -0.098f, -0.182f, -0.260f, -0.314f, -0.353f, -0.395f, -0.427f, -0.440f, -0.432f },
                new[] { 0.356f, 0.380f, 0.388f, 0.383f, 0.363f, 0.326f, 0.279f, 0.228f, 0.187f, 0.158f, 0.141f, 0.127f, 0.110f, 0.100f, 0.102f, 0.105f, 0.115f, 0.141f, 0.174f, 0.203f, 0.240f, 0.281f, 0.316f, 0.338f }),
    };

    static float Em(float[] v, float q) { int n = v.Length - 1; q = q % n; int i = (int)q; return v[i] + (v[i + 1] - v[i]) * (q - i); }

    public static int Testa()
    {
        int falhas = 0;
        foreach (var (nome, z, y) in PES)
        {
            float chao = float.MaxValue, alto = float.MinValue, pior = 0;
            foreach (var h in y) { chao = Math.Min(chao, h); alto = Math.Max(alto, h); }
            foreach (int fps in new[] { 30, 60, 144 })
                foreach (float vel in new[] { 0.6f, 1, 1.35f })
                {
                    var p = new Pegada();
                    int ciclos = 12, passos = 0;
                    float dur = (z.Length - 1) / 30f / vel;
                    // o primeiro ciclo só prepara
                    for (float t = 0; t < dur * (ciclos + 1); t += 1f / fps)
                    {
                        float q = t * vel * 30;
                        if (!p.Pisou(Em(z, q)) || t < dur) continue;
                        passos++;
                        pior = Math.Max(pior, (Em(y, q) - chao) / (alto - chao));
                    }
                    if (Math.Abs(passos - ciclos) > 1) { falhas++; Console.WriteLine($"FALHOU passo {nome} a {fps} qps x{vel}: {passos} sons em {ciclos} pisadas"); }
                }
            if (pior > 0.45f) { falhas++; Console.WriteLine($"FALHOU passo {nome}: som com o pé a {pior:P0} da altura"); }
            Console.WriteLine($"passo {nome}: um som por pisada, pé a no máximo {pior:P0} da subida");
        }
        return falhas;
    }
}
