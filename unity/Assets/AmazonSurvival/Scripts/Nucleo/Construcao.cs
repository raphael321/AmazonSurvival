using System;
using System.Collections.Generic;
using System.Linq;

namespace AmazonSurvival
{
    /// <summary>Onde uma peça fica na casa: célula (i, j), andar e, para peças de borda, o lado.</summary>
    [Serializable]
    public struct Vaga : IEquatable<Vaga>
    {
        public int i, j, andar;
        public int lado; // -1 = ocupa a célula; 0 = borda sul (z menor); 1 = borda oeste (x menor)
        public Vaga(int i, int j, int andar, int lado = -1) { this.i = i; this.j = j; this.andar = andar; this.lado = lado; }
        public bool Equals(Vaga o) => i == o.i && j == o.j && andar == o.andar && lado == o.lado;
        public override bool Equals(object o) => o is Vaga v && Equals(v);
        public override int GetHashCode() => unchecked(((i * 397 ^ j) * 397 ^ andar) * 397 ^ lado);
        public override string ToString() => $"({i},{j},{andar},{lado})";
    }

    [Serializable]
    public class Peca
    {
        public string tipo;
        public Vaga vaga;
        public int giro; // quartos de volta (telhado, escada, porta para o outro lado)
        public float vida = 300;
        public bool aberta;
    }

    /// <summary>
    /// Regras de encaixe de uma casa, em módulos de 3 m, sem nada do Unity (dá para testar sozinho).
    /// Camadas independentes: chão (fundação/piso), borda (paredes, cercas, escada), porta, telhado.
    /// </summary>
    [Serializable]
    public class Casa
    {
        public const float LADO = 3f, ALTO = 2.8f;
        public List<Peca> pecas = new List<Peca>();

        public static string CamadaDe(string t) => t == "fundacao" || t == "piso" ? "chao" : t == "telhado" ? "telhado" : t == "porta" ? "porta" : t == "escada" ? "escada" : "borda";
        public static bool DeBorda(string t) => CamadaDe(t) == "borda" || t == "porta" || t == "escada";
        static bool EhParede(string t) => t == "parede" || t == "parede_porta" || t == "parede_janela";

        public Peca Em(Vaga v, string camada)
        {
            for (int k = 0; k < pecas.Count; k++) if (pecas[k].vaga.Equals(v) && CamadaDe(pecas[k].tipo) == camada) return pecas[k];
            return null;
        }
        bool Chao(int i, int j, int a) => Em(new Vaga(i, j, a), "chao") != null;
        bool Parede(Vaga v) { var p = Em(v, "borda"); return p != null && EhParede(p.tipo); }

        public static Vaga[] Bordas(int i, int j, int a) => new[] { new Vaga(i, j, a, 0), new Vaga(i, j, a, 1), new Vaga(i, j + 1, a, 0), new Vaga(i + 1, j, a, 1) };
        static (int i, int j)[] Vizinhas(int i, int j) => new[] { (i, j - 1), (i - 1, j), (i, j + 1), (i + 1, j) };
        /// <summary>As duas células que dividem uma borda.</summary>
        static (int i, int j)[] Lados(Vaga v) => v.lado == 0 ? new[] { (v.i, v.j), (v.i, v.j - 1) } : new[] { (v.i, v.j), (v.i - 1, v.j) };

        /// <summary>Tem apoio? (vale para pôr e para continuar de pé)</summary>
        bool Apoiada(string t, Vaga v, ISet<Peca> firmes)
        {
            bool F(Peca p) => p != null && (firmes == null || firmes.Contains(p));
            switch (CamadaDe(t))
            {
                case "chao":
                    if (t == "fundacao") return v.andar == 0 && (firmes != null || pecas.Count == 0 || Vizinhas(v.i, v.j).Any(c => Em(new Vaga(c.i, c.j, 0), "chao") != null));
                    if (v.andar < 1) return false;
                    // sobre paredes do andar de baixo, ou em balanço de um módulo a partir de um piso apoiado
                    return Bordas(v.i, v.j, v.andar - 1).Any(b => Parede(b) && F(Em(b, "borda"))) ||
                           Vizinhas(v.i, v.j).Any(c => F(Em(new Vaga(c.i, c.j, v.andar), "chao")) && Bordas(c.i, c.j, v.andar - 1).Any(b => Parede(b) && F(Em(b, "borda"))));
                case "telhado":
                    return v.andar >= 1 && (Bordas(v.i, v.j, v.andar - 1).Any(b => Parede(b) && F(Em(b, "borda"))) || Vizinhas(v.i, v.j).Any(c => F(Em(new Vaga(c.i, c.j, v.andar), "telhado")) && Bordas(c.i, c.j, v.andar - 1).Any(b => Parede(b) && F(Em(b, "borda")))));
                case "porta": { var p = Em(v, "borda"); return p != null && p.tipo == "parede_porta" && F(p); }
                case "escada": return v.andar == 0 && Lados(v).Count(c => F(Em(new Vaga(c.i, c.j, 0), "chao"))) == 1;
                default:
                    if (Lados(v).Any(c => F(Em(new Vaga(c.i, c.j, v.andar), "chao")))) return true;
                    var baixo = new Vaga(v.i, v.j, v.andar - 1, v.lado);
                    return t != "cerca" && v.andar >= 1 && Parede(baixo) && F(Em(baixo, "borda"));
            }
        }

        public bool Cabe(string t, Vaga v)
        {
            if (DeBorda(t) != (v.lado >= 0) || Em(v, CamadaDe(t)) != null) return false;
            if (t == "telhado" && Em(v, "chao") != null) return false;
            if (t == "piso" && Em(v, "telhado") != null) return false;
            return Apoiada(t, v, null);
        }

        public Peca Poe(string t, Vaga v, int giro)
        {
            if (!Cabe(t, v)) return null;
            var p = new Peca { tipo = t, vaga = v, giro = ((giro % 4) + 4) % 4, vida = t == "telhado" ? 180 : t == "fundacao" ? 600 : 300 };
            pecas.Add(p);
            return p;
        }

        /// <summary>Tira uma peça e devolve tudo o que caiu junto por falta de apoio.</summary>
        public List<Peca> Tira(Peca p)
        {
            pecas.Remove(p);
            var firmes = new HashSet<Peca>(pecas.Where(x => x.tipo == "fundacao"));
            for (bool mudou = true; mudou;)
            {
                mudou = false;
                foreach (var x in pecas) if (!firmes.Contains(x) && Apoiada(x.tipo, x.vaga, firmes)) { firmes.Add(x); mudou = true; }
            }
            var caiu = pecas.Where(x => !firmes.Contains(x)).ToList();
            pecas.RemoveAll(x => !firmes.Contains(x));
            return caiu;
        }

        /// <summary>Centro da vaga no espaço da casa (x, altura, z) e giro em graus.</summary>
        public static (float x, float y, float z, float graus) Lugar(Vaga v, string tipo, int giro)
        {
            float x = v.i * LADO, z = v.j * LADO, y = v.andar * ALTO, g = 0;
            if (v.lado == 0) { z -= LADO / 2; g = giro % 2 * 180; }
            else if (v.lado == 1) { x -= LADO / 2; g = 90 + giro % 2 * 180; }
            else if (tipo == "telhado") g = giro * 90;
            return (x, y, z, g);
        }

        /// <summary>A escada sempre desce para fora do assoalho em que se apoia.</summary>
        public float GrausEscada(Vaga v) => v.lado == 0 ? (Chao(v.i, v.j, 0) ? 180 : 0) : (Chao(v.i, v.j, 0) ? 270 : 90);

        /// <summary>A melhor vaga para a peça perto do ponto mirado (no espaço da casa). Falso se nenhuma serve.</summary>
        public bool Procura(string t, float x, float y, float z, out Vaga melhor, float alcance = 2.6f)
        {
            melhor = default;
            float dm = alcance * alcance;
            bool achou = false;
            int ci = (int)Math.Round(x / LADO), cj = (int)Math.Round(z / LADO), ca = (int)Math.Round((y - (DeBorda(t) ? ALTO / 2 : 0)) / ALTO);
            for (int a = Math.Max(0, ca - 1); a <= ca + 1; a++)
                for (int i = ci - 1; i <= ci + 2; i++)
                    for (int j = cj - 1; j <= cj + 2; j++)
                        for (int l = DeBorda(t) ? 0 : -1; l <= (DeBorda(t) ? 1 : -1); l++)
                        {
                            var v = new Vaga(i, j, a, l);
                            var c = Lugar(v, t, 0);
                            float dx = c.x - x, dy = c.y + (DeBorda(t) ? ALTO / 2 : 0) - y, dz = c.z - z, d = dx * dx + dy * dy * 0.6f + dz * dz;
                            if (d < dm && Cabe(t, v)) { dm = d; melhor = v; achou = true; }
                        }
            return achou;
        }
    }
}
