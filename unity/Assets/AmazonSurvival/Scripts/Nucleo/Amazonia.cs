using System;
using System.Collections.Generic;

namespace AmazonSurvival
{
    /// <summary>Ajustes do mapa. As distâncias aqui usam a unidade do gerador (48 = 1 metro).</summary>
    [Serializable]
    public class AjustesMundo
    {
        public int semente = 2026;
        public double rioLargura = 300, meandros = 1, igarapes = 0.8, lagos = 0.6, varzea = 760, terraFirme = 150, serras = 1;
        public double frequencia = 0.045, persistencia = 0.45, lacunaridade = 2.1, alturaMax = 9, expoente = 1.4, escalaAltura = 1, nivelAgua = 0.8;
        public int oitavas = 5;
        public double escalaMata = 20, mata = 0.86, aguaPreta = 0.5, arvores = 1, subBosque = 1, pedras = 0.012, troncos = 0.018, frutas = 0.15;
    }

    /// <summary>Leitura de um ponto do mapa.</summary>
    public struct Ponto
    {
        public double h, e0, barra, tx, ty, d1, w1, d2, terra, serra;
    }

    /// <summary>
    /// Hidrografia e relevo da Amazônia, infinitos e determinísticos: rio principal em meandros, praias,
    /// diques, igapós, lagos em ferradura, igarapés, terra firme e serras raras. Porta fiel de
    /// game3d/src/amazonia.js. Não é seguro entre threads: cada thread usa a sua instância.
    /// </summary>
    public sealed class Amazonia
    {
        const int BL = 1024, ST = 32, N = BL / ST + 1;
        const float LONGE = 2200;
        const double CEL = 3600, ENTRE = 13000;
        const int RIO = 0, IGARAPE = 1, LAGO = 2;

        struct Seg { public double ax, ay, bx, by, wa, wb, curva; public int tipo; }
        sealed class Celula { public List<Seg> seg = new List<Seg>(); public double x0, y0, x1, y1; }
        sealed class Bloco
        {
            public float[] e0 = Cheio(LONGE), d1 = Cheio(LONGE), d2 = Cheio(LONGE), barra = new float[N * N], tx = new float[N * N], ty = new float[N * N], w1 = new float[N * N];
            static float[] Cheio(float v) { var a = new float[N * N]; for (int i = 0; i < a.Length; i++) a[i] = v; return a; }
        }

        readonly AjustesMundo p;
        readonly int semente;
        readonly Perlin n1, n2;
        readonly Dictionary<long, Celula> celulas = new Dictionary<long, Celula>();
        readonly Dictionary<long, Bloco> blocos = new Dictionary<long, Bloco>();
        Bloco ultimo;
        long ultimaChave = long.MinValue;

        public Amazonia(AjustesMundo ajustes)
        {
            p = ajustes;
            semente = p.semente;
            n1 = new Perlin(unchecked(semente * 7 + 5));
            n2 = new Perlin(unchecked(semente * 7 + 6));
        }

        static long Chave(int a, int b) => ((long)a << 32) ^ (uint)b;

        static double J0(double w)
        {
            double s = 0;
            for (int i = 0; i < 48; i++) s += Math.Cos(w * Math.Sin((i + 0.5) / 48 * Math.PI));
            return s / 48;
        }

        double Eixo(int k, double x) => k * ENTRE + 1500 + 2200 * n1.Ruido(x / 21000 + k * 7.3, k * 3.1 + 0.5);

        Celula PegaCelula(int k, int n)
        {
            long chave = Chave(k, n);
            if (celulas.TryGetValue(chave, out var c)) return c;
            c = new Celula();
            var seg = c.seg;
            double H(int s) => Mat.Hash(k, n, semente, s);
            double W0 = p.rioLargura, om = Mat.Prende(1.0 + 0.62 * H(1), 0.2, 1.7) * p.meandros;
            int sg = ((n % 2) + 2) % 2 != 0 ? 1 : -1;
            const int P = 64;
            double M = CEL / Math.Max(0.3, J0(om)), x = 0, y = 0;
            var pts = new (double x, double y)[P + 1];
            for (int i = 0; i <= P; i++)
            {
                pts[i] = (x, y);
                double th = om * Math.Sin((i + 0.5) / P * Math.PI * 2);
                x += Math.Cos(th) * M / P;
                y += Math.Sin(th) * M * sg / P;
            }
            double kx = CEL / pts[P].x;
            var w = new (double x, double y)[P + 1];
            for (int i = 0; i <= P; i++) { double X = n * CEL + pts[i].x * kx; w[i] = (X, Eixo(k, X) + pts[i].y); }
            for (int i = 0; i < P; i++)
            {
                double curva = sg * Math.Cos((i + 0.5) / P * Math.PI * 2) * Math.Min(1, om / 1.2);
                seg.Add(new Seg { ax = w[i].x, ay = w[i].y, bx = w[i + 1].x, by = w[i + 1].y, tipo = RIO, wa = W0, wb = W0, curva = curva });
            }
            if (H(2) < p.lagos) // lago em ferradura no pescoço do meandro
            {
                double r = 380 + 190 * H(3), cx = n * CEL + CEL / 2 + (H(4) - 0.5) * 300, cy = Eixo(k, cx) + sg * (250 + 500 * H(5)), a0 = -sg * Math.PI / 2 + (H(6) - 0.5);
                double qx = 0, qy = 0;
                for (int i = 0; i <= 22; i++)
                {
                    double a = a0 + 0.85 + i / 22.0 * (Math.PI * 2 - 1.7), zx = cx + Math.Cos(a) * r * 1.15, zy = cy + Math.Sin(a) * r;
                    double lw = 105 * Math.Pow(Math.Sin((i + 1.2) / 24.4 * Math.PI), 0.5);
                    if (i > 0) seg.Add(new Seg { ax = qx, ay = qy, bx = zx, by = zy, tipo = LAGO, wa = lw, wb = lw });
                    qx = zx; qy = zy;
                }
            }
            const int im = P >> 1;
            if (H(10) < p.igarapes) Igarape(seg, H, w[im].x, w[im].y, sg * Math.PI / 2 + (H(11) - 0.5) * 0.5, 3000 + 2200 * H(12), 62 + 34 * H(13), 20, 0);
            if (H(14) < p.igarapes) Igarape(seg, H, w[0].x, w[0].y, -sg * Math.PI / 2 + (H(15) - 0.5) * 0.6, 3000 + 2200 * H(16), 58 + 34 * H(17), 40, 0);
            c.x0 = c.y0 = double.PositiveInfinity;
            c.x1 = c.y1 = double.NegativeInfinity;
            foreach (var s in seg)
            {
                c.x0 = Math.Min(c.x0, Math.Min(s.ax, s.bx)); c.x1 = Math.Max(c.x1, Math.Max(s.ax, s.bx));
                c.y0 = Math.Min(c.y0, Math.Min(s.ay, s.by)); c.y1 = Math.Max(c.y1, Math.Max(s.ay, s.by));
            }
            if (celulas.Count > 600) celulas.Clear();
            celulas[chave] = c;
            return c;
        }

        // um igarapé de cada lado, com dois braços, perdendo largura até a nascente
        static void Igarape(List<Seg> seg, Func<int, double> H, double sx, double sy, double dir, double comp, double w0, int id, int nivel)
        {
            double px = sx, py = sy, a = dir, ph = H(id) * 9;
            int passos = (int)Math.Floor(comp / 130 + 0.5);
            var bracos = new List<(double x, double y, double w)>();
            for (int i = 0; i < passos; i++)
            {
                double t = (double)i / passos, na = dir + 0.75 * Math.Sin(i * 0.55 + ph) + 0.5 * Math.Sin(i * 0.23 + ph * 2);
                a += (na - a) * 0.6;
                double qx = px + Math.Cos(a) * 130, qy = py + Math.Sin(a) * 130;
                seg.Add(new Seg { ax = px, ay = py, bx = qx, by = qy, tipo = IGARAPE, wa = w0 * (1 - 0.72 * t), wb = w0 * (1 - 0.72 * (i + 1) / passos) });
                px = qx; py = qy;
                if (nivel == 0 && (i == (int)Math.Floor(passos * 0.38) || i == (int)Math.Floor(passos * 0.66))) bracos.Add((px, py, w0 * (1 - 0.72 * t) * 0.7));
            }
            for (int j = 0; j < bracos.Count; j++)
                Igarape(seg, H, bracos[j].x, bracos[j].y, dir + (j != 0 ? -1 : 1) * (0.8 + 0.4 * H(id + 3 + j)), comp * (0.42 + 0.25 * H(id + 5 + j)), bracos[j].w, id + 7 + j, 1);
        }

        Bloco PegaBloco(int bi, int bj)
        {
            long chave = Chave(bi, bj);
            if (chave == ultimaChave) return ultimo;
            if (!blocos.TryGetValue(chave, out var b))
            {
                double X = (double)bi * BL, Y = (double)bj * BL;
                b = new Bloco();
                int k0 = (int)Math.Floor((Y - 7500 - 1500) / ENTRE), k1 = (int)Math.Ceiling((Y + BL + 7500) / ENTRE), c0 = (int)Math.Floor((X - 6000) / CEL), c1 = (int)Math.Floor((X + BL + 6000) / CEL);
                for (int k = k0; k <= k1; k++)
                    for (int n = c0; n <= c1; n++)
                    {
                        var c = PegaCelula(k, n);
                        if (c.x1 < X - LONGE || c.x0 > X + BL + LONGE || c.y1 < Y - LONGE || c.y0 > Y + BL + LONGE) continue;
                        foreach (var s in c.seg)
                            if (Math.Max(s.ax, s.bx) > X - LONGE && Math.Min(s.ax, s.bx) < X + BL + LONGE && Math.Max(s.ay, s.by) > Y - LONGE && Math.Min(s.ay, s.by) < Y + BL + LONGE) Risca(b, s, X, Y);
                    }
                if (blocos.Count > 900) blocos.Clear();
                blocos[chave] = b;
            }
            ultimo = b; ultimaChave = chave;
            return b;
        }

        static void Risca(Bloco b, in Seg s, double X, double Y)
        {
            double ex = s.bx - s.ax, ey = s.by - s.ay, L2 = ex * ex + ey * ey;
            if (L2 == 0) L2 = 1;
            double L = Math.Sqrt(L2);
            var D = s.tipo == RIO ? b.e0 : s.tipo == IGARAPE ? b.d1 : b.d2;
            for (int j = 0, o = 0; j < N; j++)
            {
                double y = Y + j * ST - s.ay;
                for (int i = 0; i < N; i++, o++)
                {
                    double x = X + i * ST - s.ax, t = (x * ex + y * ey) / L2;
                    t = t < 0 ? 0 : t > 1 ? 1 : t;
                    double dx = x - ex * t, dy = y - ey * t, w = s.wa + (s.wb - s.wa) * t, d = Math.Sqrt(dx * dx + dy * dy) - w;
                    if (d >= D[o]) continue;
                    D[o] = (float)d;
                    if (s.tipo == RIO)
                    {
                        double lado = (ex * dy - ey * dx) / (L * Math.Max(40, d + w));
                        b.barra[o] = (float)Mat.Prende(lado * s.curva * 1.6, -1, 1);
                        b.tx[o] = (float)(ex / L); b.ty[o] = (float)(ey / L);
                    }
                    else if (s.tipo == IGARAPE)
                    {
                        b.w1[o] = (float)w;
                        if (b.e0[o] > 0) { b.tx[o] = (float)(-ex / L); b.ty[o] = (float)(-ey / L); }
                    }
                }
            }
        }

        static double Sino(double x, double c, double l) { double v = (x - c) / l; return Math.Exp(-(v * v)); }

        /// <summary>Tudo sobre um ponto (x leste, y sul, na unidade do gerador).</summary>
        public Ponto Em(double x, double y)
        {
            var o = new Ponto();
            int bi = (int)Math.Floor(x / BL), bj = (int)Math.Floor(y / BL);
            var b = PegaBloco(bi, bj);
            double gx = (x - (double)bi * BL) / ST, gy = (y - (double)bj * BL) / ST;
            int i = Math.Min(N - 2, (int)gx), j = Math.Min(N - 2, (int)gy), q = j * N + i;
            double fx = gx - i, fy = gy - j, a = (1 - fx) * (1 - fy), c = fx * (1 - fy), d = (1 - fx) * fy, e = fx * fy;
            double S(float[] F) => F[q] * a + F[q + 1] * c + F[q + N] * d + F[q + N + 1] * e;

            double wob = n2.Ruido(x / 210, y / 210) * 26 + n2.Ruido(x / 70, y / 70) * 8;
            double e0 = o.e0 = S(b.e0) + wob, barra = o.barra = S(b.barra), d1 = o.d1 = S(b.d1) + wob * 0.45, w1 = o.w1 = S(b.w1), d2 = o.d2 = S(b.d2) + wob * 0.6;
            o.tx = S(b.tx); o.ty = S(b.ty);

            // várzea: dique junto do rio, cordões na praia, igapó atrás
            double dentro = Math.Max(0, barra), micro = n2.Ruido(x / 160 + 9, y / 160) * 7 + n2.Ruido(x / 46, y / 46) * 2.2;
            double hv = 13 + micro + 22 * Sino(e0, 95, 105) * (1 - dentro) + dentro * 8 * Math.Sin(e0 / 36) * Mat.Suave(800, 250, e0) * Mat.Suave(60, 160, e0);
            hv -= Mat.Suave(-0.12, 0.2, n1.Ruido(x / 1500 + 31, y / 1500)) * Mat.Suave(230, 520, e0) * 27;
            if (d2 < 400) hv += 14 * Sino(d2, 60, 70);

            // terra firme: platô ondulado que começa num barranco irregular
            double larg = Math.Max(40, p.varzea * (0.72 + 1.35 * n1.Ruido(x / 2700, y / 2700 + 5)));
            double terra = o.terra = Mat.Suave(larg, larg + (larg < 200 ? 120 + larg : 330), e0), h = hv;
            if (terra > 0)
            {
                double n = Mat.Prende(0.5 + n1.Fbm(x / 64 * p.frequencia, y / 64 * p.frequencia, p.oitavas, p.persistencia, p.lacunaridade) * 1.5, 0, 1);
                double ht = p.terraFirme + Math.Pow(n, p.expoente) * p.alturaMax * 30 * p.escalaAltura * 0.42;
                double sr = o.serra = Mat.Suave(0.22, 0.38, n1.Ruido(x / 9500 + 77, y / 9500 + 13)) * p.serras;
                if (sr > 0) { double f = 1 - Math.Abs(n2.Fbm(x / 2300, y / 2300, 4, 0.5)) * 1.9; ht += sr * (120 + 560 * f * f); }
                double vw = 320 + w1 * 8, k = Mat.Suave(18 + w1 * 0.9, 18 + w1 * 0.9 + vw, d1);
                ht = (12 + micro) * (1 - k) + ht * k;
                h = hv + (ht - hv) * terra;
            }
            // leitos
            double ai = 40 + 130 * dentro, bi2 = 34 + 135 * dentro;
            if (e0 < bi2) { double k = Mat.Suave(-ai, bi2, e0); h = -62 + (h + 62) * k; }
            if (d1 < 34) { double k = Mat.Suave(-w1 * 0.75 - 4, 34, d1); h = Math.Min(h, -30 + (h + 30) * k); }
            if (d2 < 60) { double k = Mat.Suave(-70, 60, d2); h = Math.Min(h, -44 + (h + 44) * k); }
            o.h = h - (p.nivelAgua - 0.8) * 30;
            return o;
        }
    }
}
