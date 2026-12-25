using System;

namespace AmazonSurvival
{
    /// <summary>Ruído de Perlin 2D + fBm, idêntico ao da versão do navegador (mesma semente, mesmo mapa).</summary>
    public sealed class Perlin
    {
        readonly byte[] p = new byte[512];

        public Perlin(int semente)
        {
            unchecked
            {
                var perm = new int[256];
                for (int i = 0; i < 256; i++) perm[i] = i;
                uint s = (uint)semente;
                if (s == 0) s = 1;
                for (int i = 255; i > 0; i--)
                {
                    s = (s ^ (s >> 15)) * 2246822507u + 0x9e3779b9u;
                    int j = (int)Math.Floor(s / 4294967296.0 * (i + 1));
                    (perm[i], perm[j]) = (perm[j], perm[i]);
                }
                for (int i = 0; i < 512; i++) p[i] = (byte)perm[i & 255];
            }
        }

        static double Grad(int h, double x, double y)
        {
            switch (h & 7)
            {
                case 0: return x + y;
                case 1: return -x + y;
                case 2: return x - y;
                case 3: return -x - y;
                case 4: return x;
                case 5: return -x;
                case 6: return y;
                default: return -y;
            }
        }

        public double Ruido(double x, double y)
        {
            double fx = Math.Floor(x), fy = Math.Floor(y), xf = x - fx, yf = y - fy;
            int X = (int)fx & 255, Y = (int)fy & 255;
            double u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
            int aa = p[p[X] + Y], ab = p[p[X] + Y + 1], ba = p[p[X + 1] + Y], bb = p[p[X + 1] + Y + 1];
            double g1 = Grad(aa, xf, yf), g2 = Grad(ab, xf, yf - 1);
            double x1 = g1 + u * (Grad(ba, xf - 1, yf) - g1), x2 = g2 + u * (Grad(bb, xf - 1, yf - 1) - g2);
            return (x1 + v * (x2 - x1)) * 0.7071 * 1.41;
        }

        public double Fbm(double x, double y, int oitavas = 4, double persistencia = 0.5, double lacunaridade = 2)
        {
            double amp = 1, freq = 1, soma = 0, norma = 0;
            for (int o = 0; o < oitavas; o++)
            {
                soma += Ruido(x * freq + o * 17.3, y * freq - o * 9.1) * amp;
                norma += amp;
                amp *= persistencia;
                freq *= lacunaridade;
            }
            return soma / norma;
        }
    }

    public static class Mat
    {
        public static double Prende(double v, double a, double b) => v < a ? a : v > b ? b : v;

        public static double Suave(double a, double b, double x)
        {
            double t = Prende((x - a) / (b - a), 0, 1);
            return t * t * (3 - 2 * t);
        }

        /// <summary>Sorteio determinístico em [0, 1) a partir de inteiros.</summary>
        public static double Hash(int i, int j, int s)
        {
            unchecked
            {
                uint h = (uint)(i * 374761393 ^ j * 668265263 ^ s * 1274126177);
                h = (h ^ (h >> 13)) * 1274126177u;
                h = (h ^ (h >> 16)) * 2246822507u;
                return (h ^ (h >> 15)) / 4294967296.0;
            }
        }

        public static double Hash(int a, int b, int c, int d)
        {
            unchecked
            {
                uint h = (uint)(a * 374761393 ^ b * 668265263 ^ c * 2147483647 ^ d * 1274126177);
                h = (h ^ (h >> 13)) * 1274126177u;
                h = (h ^ (h >> 16)) * 2246822507u;
                return (h ^ (h >> 15)) / 4294967296.0;
            }
        }
    }
}
