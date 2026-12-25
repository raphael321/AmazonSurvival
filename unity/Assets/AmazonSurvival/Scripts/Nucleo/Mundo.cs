using System;
using System.Collections.Generic;

namespace AmazonSurvival
{
    public enum Ambiente { Rio, Igarape, Lago, Praia, Igapo, Varzea, Buritizal, Clareira, Serra, Terra }

    /// <summary>Pesos do chão (somam 1): folhiço, capim, lama, areia, rocha, laterita.</summary>
    public struct Chao { public float folhas, capim, lama, areia, rocha, laterita; }

    public enum Camada { Dossel, Jovem, Meio, Chao, Solto }

    public struct Planta
    {
        public string especie;
        public float x, z, altura, escala, giro;
        public long id;
        public Camada camada;
    }

    /// <summary>O mapa em metros, no sistema do Unity: x leste, z norte, altura com a água em 0.</summary>
    public sealed class Mundo
    {
        public const double U = 48; // unidades do gerador por metro
        public const float FUNDO = 3.2f; // aprofunda os leitos (dá para mergulhar)
        public readonly AjustesMundo p;
        readonly Amazonia amz;
        readonly Perlin mata;

        public Mundo(AjustesMundo ajustes)
        {
            p = ajustes;
            amz = new Amazonia(p);
            mata = new Perlin(unchecked(p.semente * 3 + 3));
        }

        double H(double x, double y) => amz.Em(x, y).h;
        double InclinacaoU(double x, double y)
        {
            const double d = 12;
            double a = H(x + d, y) - H(x - d, y), b = H(x, y + d) - H(x, y - d);
            return Math.Sqrt(a * a + b * b) / (2 * d);
        }
        bool EhMata(double x, double y) => mata.Fbm(x / 64 / p.escalaMata, y / 64 / p.escalaMata, 4, 0.5) > 0.55 - p.mata;
        double Rocha => p.terraFirme + 260;

        static float Metros(double h) => (float)(h < 0 ? h / U * FUNDO : h / U);
        public float Altura(float x, float z) => Metros(H(x * U, -z * U));
        public float Inclinacao(float x, float z) => (float)InclinacaoU(x * U, -z * U);
        public Ponto Ponto(float x, float z) => amz.Em(x * U, -z * U);
        public Ambiente AmbienteEm(float x, float z) => Amb(x * U, -z * U);

        Ambiente Amb(double x, double y)
        {
            var o = amz.Em(x, y);
            if (o.h < -6 && (o.e0 < 0 || o.d1 < 0 || o.d2 < 0)) return o.e0 < 0 ? Ambiente.Rio : o.d2 < 0 ? Ambiente.Lago : Ambiente.Igarape;
            if (o.e0 < 215 && o.barra > 0.22 && o.h < 30) return Ambiente.Praia;
            if (o.terra < 0.5) return o.h < 5 ? Ambiente.Igapo : Ambiente.Varzea;
            if (o.d1 < 90 + o.w1 * 3 && o.h < 62) return Ambiente.Buritizal;
            if (o.serra > 0.25 && o.h > Rocha) return Ambiente.Serra;
            return EhMata(x, y) ? Ambiente.Terra : Ambiente.Clareira;
        }

        /// <summary>0 = água barrenta (Solimões), 1 = água preta/azulada (Negro).</summary>
        public float TipoAgua(float x, float z)
        {
            double n = mata.Fbm(x * U / 64 / 140 + 311.7, -z * U / 64 / 140 - 97.3, 2, 0.5);
            return (float)Mat.Suave(-0.015, 0.015, n + p.aguaPreta - 0.5);
        }

        /// <summary>Correnteza em m/s no plano (x, z).</summary>
        public (float x, float z) Correnteza(float x, float z)
        {
            var o = Ponto(x, z);
            double l = Math.Sqrt(o.tx * o.tx + o.ty * o.ty), k = o.h >= 0 ? 0 : o.e0 < 60 ? 0.8 : o.d1 < 40 ? 0.5 : 0.04;
            return l < 1e-6 ? (0, 0) : ((float)(o.tx / l * k), (float)(-o.ty / l * k));
        }

        public Chao ChaoEm(float x, float z, float inclinacao)
        {
            double X = x * U, Y = -z * U, s = inclinacao;
            var o = amz.Em(X, Y);
            bool m = EhMata(X, Y);
            double baixio = o.terra > 0.5 ? Mat.Suave(130 + o.w1 * 3, 60 + o.w1 * 3, o.d1) * Mat.Suave(80, 50, o.h) : 0;
            double areia = Mat.Suave(0.12, 0.34, o.barra) * Mat.Suave(250, 170, o.e0) * Mat.Suave(44, 26, o.h);
            double rocha = Math.Max(o.serra > 0.2 ? Mat.Suave(Rocha - 40, Rocha + 60, o.h) : 0, Mat.Suave(0.85, 1.15, s) * (0.35 + 0.65 * Math.Min(1, o.serra * 3)));
            double barranco = Mat.Suave(0.42, 0.8, s) * Mat.Suave(900, 300, o.e0) * (1 - rocha);
            double lama = Math.Max(Mat.Suave(15, 3, o.h), Math.Max(barranco, (1 - o.terra) * 0.38)) * (1 - areia);
            double capim = Math.Max(o.terra > 0.5 && !m ? 1 : 0, Math.Max(baixio, (1 - o.terra) * 0.3 * Mat.Suave(6, 14, o.h))) * (1 - areia) * (1 - rocha) * (1 - barranco);
            double laterita = barranco * Mat.Suave(14, 40, o.h);
            // mistura em camadas, da de baixo para a de cima
            double r = 1, wR = rocha; r -= wR;
            double wA = areia * r; r -= wA;
            double wV = Math.Min(1, laterita) * r; r -= wV;
            double wL = Math.Min(1, lama) * r; r -= wL;
            double wC = Math.Min(1, capim) * r; r -= wC;
            return new Chao { folhas = (float)r, capim = (float)wC, lama = (float)wL, areia = (float)wA, rocha = (float)wR, laterita = (float)wV };
        }

        // ---------- vegetação por ambiente (docs/09-bioma-amazonico.md) ----------
        sealed class Tab
        {
            public double chance; public string[] nomes; public double[] pesos; public double total;
            public Tab(double c, params object[] v)
            {
                chance = c; nomes = new string[v.Length / 2]; pesos = new double[v.Length / 2];
                for (int i = 0; i < nomes.Length; i++) { nomes[i] = (string)v[i * 2]; pesos[i] = Convert.ToDouble(v[i * 2 + 1]); total += pesos[i]; }
            }
            public string Escolhe(double r)
            {
                r *= total;
                for (int i = 0; i < nomes.Length; i++) if ((r -= pesos[i]) <= 0) return nomes[i];
                return nomes[0];
            }
        }
        static readonly Dictionary<Ambiente, Tab> DOSSEL = new Dictionary<Ambiente, Tab>
        {
            [Ambiente.Terra] = new Tab(0.6, "angelim", 3, "matamata", 3, "castanheira", 0.9, "ipe", 0.16, "sumauma", 0.1, "acai", 0.7, "paxiuba", 1.3, "embauba", 0.12),
            [Ambiente.Varzea] = new Tab(0.52, "sumauma", 0.42, "matamata", 1.7, "igapo", 0.8, "angelim", 0.8, "acai", 2, "embauba", 1.1, "paxiuba", 0.7, "buriti", 0.15),
            [Ambiente.Igapo] = new Tab(0.5, "igapo", 4, "acai", 0.7, "buriti", 0.3),
            [Ambiente.Buritizal] = new Tab(0.5, "buriti", 3, "acai", 1.3, "embauba", 0.4, "paxiuba", 0.3),
            [Ambiente.Clareira] = new Tab(0.1, "embauba", 3, "angelim", 1, "ipe", 0.6, "acai", 0.6),
            [Ambiente.Serra] = new Tab(0.1, "matamata", 1, "ipe", 0.6),
        };
        static readonly Dictionary<Ambiente, Tab> JOVEM = new Dictionary<Ambiente, Tab>
        {
            [Ambiente.Terra] = new Tab(0.27, "arvoreta", 1.2, "arvoreta2", 1), [Ambiente.Varzea] = new Tab(0.2, "arvoreta", 1, "arvoreta2", 1), [Ambiente.Igapo] = new Tab(0.1, "arvoreta2", 1),
            [Ambiente.Buritizal] = new Tab(0.12, "arvoreta", 1), [Ambiente.Clareira] = new Tab(0.05, "arvoreta2", 1), [Ambiente.Serra] = new Tab(0.12, "arvoreta2", 1),
        };
        static readonly Dictionary<Ambiente, Tab> MEIO = new Dictionary<Ambiente, Tab>
        {
            [Ambiente.Terra] = new Tab(0.42, "muda", 5, "ubim", 3.2, "mamorana", 0.9, "heliconia", 0.35), [Ambiente.Varzea] = new Tab(0.4, "muda", 3, "heliconia", 3, "mamorana", 1.6, "ubim", 1),
            [Ambiente.Igapo] = new Tab(0.12, "mamorana", 3, "muda", 1), [Ambiente.Buritizal] = new Tab(0.36, "heliconia", 3, "mamorana", 1.4, "muda", 1), [Ambiente.Clareira] = new Tab(0.24, "heliconia", 3, "muda", 2, "mamorana", 1),
        };
        static readonly Dictionary<Ambiente, Tab> BAIXO = new Dictionary<Ambiente, Tab>
        {
            [Ambiente.Terra] = new Tab(0.36, "feto", 3, "anturio", 1.8, "calateia", 1.3, "taja", 0.5), [Ambiente.Varzea] = new Tab(0.42, "taja", 2, "capim", 3, "feto", 1.2, "anturio", 1), [Ambiente.Igapo] = new Tab(0.1, "taja", 2, "capim", 1),
            [Ambiente.Buritizal] = new Tab(0.6, "capim", 6, "taja", 1.6, "feto", 0.6), [Ambiente.Clareira] = new Tab(0.62, "capim", 7, "feto", 1, "anturio", 0.3), [Ambiente.Serra] = new Tab(0.2, "capim", 3, "feto", 1), [Ambiente.Praia] = new Tab(0.03, "capim", 1),
        };
        static readonly string[] PEDRAS = { "pedra_a", "pedra_b", "pedra_c", "matacao" };
        const double B = 1024;
        /// <summary>Lado do quadrado de plantio, em metros.</summary>
        public const float LOTE = (float)(B / U);

        static long Id(int camada, int i, int j) => ((long)camada << 60) ^ ((long)(i & 0x3FFFFFFF) << 30) ^ (long)(j & 0x3FFFFFFF);

        /// <summary>Plantas de um lote (ci, cj). Cada camada sai separada: as altas aparecem de longe, as baixas só de perto.</summary>
        public void Plantas(int ci, int cj, Camada camada, List<Planta> saida)
        {
            switch (camada)
            {
                case Camada.Dossel: Planta(ci, cj, 4, DOSSEL, 1101, p.arvores, 0.8, camada, saida); break;
                case Camada.Jovem: Planta(ci, cj, 6, JOVEM, 1151, p.arvores, 0.95, camada, saida); break;
                case Camada.Meio: Planta(ci, cj, 8, MEIO, 1201, p.subBosque, 0.95, camada, saida); break;
                case Camada.Chao: Planta(ci, cj, 16, BAIXO, 1301, p.subBosque, 1, camada, saida); break;
                default: Soltos(ci, cj, saida); break;
            }
        }

        void Planta(int ci, int cj, int n, Dictionary<Ambiente, Tab> tab, int s, double dens, double solto, Camada camada, List<Planta> saida)
        {
            double cel = B / n;
            int sem = p.semente;
            for (int b = 0; b < n; b++)
                for (int a = 0; a < n; a++)
                {
                    int i = ci * n + a, j = cj * n + b;
                    double r = Mat.Hash(i, j, sem + s);
                    if (r >= 0.62 * dens) continue;
                    double x = (i + 0.5 + (Mat.Hash(i, j, sem + s + 1) - 0.5) * solto) * cel, y = (j + 0.5 + (Mat.Hash(i, j, sem + s + 2) - 0.5) * solto) * cel;
                    if (!tab.TryGetValue(Amb(x, y), out var t) || r >= t.chance * dens) continue;
                    string e = t.Escolhe(Mat.Hash(i, j, sem + s + 3));
                    double r1 = Mat.Hash(i, j, sem + s + 4), r2 = Mat.Hash(i, j, sem + s + 5), h = H(x, y), esc, min, afunda, inc;
                    switch (camada)
                    {
                        case Camada.Dossel: min = e == "igapo" ? -26 : e == "buriti" || e == "acai" ? 0 : 3; esc = 0.8 + r1 * 0.38; afunda = 6; inc = 0.75; break;
                        case Camada.Jovem: min = 2; esc = 0.7 + r1 * 0.75; afunda = 4; inc = 0.8; break;
                        case Camada.Meio: min = e == "mamorana" ? -8 : 3; esc = 0.75 + r1 * 0.55; afunda = 2; inc = 0.9; if (e == "mamorana" && r1 > 0.5) e = "mamorana2"; break;
                        default: min = 2.5; esc = 0.7 + r1 * 0.6; afunda = 1.5; inc = 0.95; if (r2 > 0.5 && (e == "feto" || e == "anturio")) e += "2"; break;
                    }
                    if (h < min || InclinacaoU(x, y) > inc) continue;
                    saida.Add(new Planta { especie = e, x = (float)(x / U), z = (float)(-y / U), altura = Metros(h) - (float)(afunda / U), escala = (float)esc, giro = (float)(r2 * 360), id = Id((int)camada + 1, i, j), camada = camada });
                }
        }

        // pedras, troncos caídos e arbustos de camu-camu
        void Soltos(int ci, int cj, List<Planta> saida)
        {
            int sem = p.semente;
            for (int b = 0; b < 16; b++)
                for (int a = 0; a < 16; a++)
                {
                    int i = ci * 16 + a, j = cj * 16 + b;
                    double r = Mat.Hash(i, j, sem + 1401);
                    if (r > 0.3) continue;
                    double x = (i + Mat.Hash(i, j, sem + 1402)) * 64, y = (j + Mat.Hash(i, j, sem + 1403)) * 64, r1 = Mat.Hash(i, j, sem + 1404), h = H(x, y);
                    var amb = Amb(x, y);
                    double pedra = amb == Ambiente.Serra ? 0.05 : amb == Ambiente.Igarape ? 0.03 : amb == Ambiente.Buritizal ? 0.012 : amb == Ambiente.Terra ? 0.008 : amb == Ambiente.Praia ? 0.006 : 0;
                    string e = null; double esc = 1, giro = r1 * 360 * 7 % 360, afunda = 4;
                    if (r < pedra * (p.pedras / 0.012)) { e = PEDRAS[Math.Min(3, (int)(r1 * 4))]; esc = 0.5 + r1 * 0.9; afunda = 6; }
                    else if (h >= 4)
                    {
                        bool m = amb == Ambiente.Terra || amb == Ambiente.Varzea;
                        double r2 = Mat.Hash(i, j, sem + 1405);
                        if (m && r2 < p.troncos) { e = r1 < 0.55 ? "tronco_a" : "tronco_b"; esc = 0.8 + r1 * 0.5; }
                        else if (r2 > 1 - (amb == Ambiente.Varzea || amb == Ambiente.Buritizal ? 0.13 : 0.02) * (p.frutas / 0.1)) { e = "camu"; esc = 0.8 + r1 * 0.5; afunda = 1; }
                    }
                    if (e != null) saida.Add(new Planta { especie = e, x = (float)(x / U), z = (float)(-y / U), altura = Metros(h) - (float)(afunda / U), escala = (float)esc, giro = (float)giro, id = Id(6, i, j), camada = Camada.Solto });
                }
        }

        /// <summary>Um bom lugar para começar: praia ou margem seca, com rio e mata por perto.</summary>
        public (float x, float z) PontoInicial()
        {
            for (int raio = 0; raio < 400; raio += 4)
                for (int k = 0; k < Math.Max(1, raio); k++)
                {
                    double a = k * Math.PI * 2 / Math.Max(1, raio);
                    float x = (float)(Math.Cos(a) * raio * 2), z = (float)(Math.Sin(a) * raio * 2), h = Altura(x, z);
                    var amb = AmbienteEm(x, z);
                    if (h > 0.25f && h < 1.2f && (amb == Ambiente.Praia || amb == Ambiente.Varzea) && Ponto(x, z).e0 < 220 && Inclinacao(x, z) < 0.3f) return (x, z);
                }
            return (0, 0);
        }
    }
}
