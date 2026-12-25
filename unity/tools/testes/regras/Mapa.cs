using System; using System.IO; using System.Globalization; using System.Collections.Generic; using AmazonSurvival;
static partial class T {
  static int falhas;
  public static void Ok(bool c, string m) { Console.WriteLine((c ? "ok   " : "FALHA ") + m); if (!c) falhas++; }
  static int Main(string[] a) {
    var C = CultureInfo.InvariantCulture; var m = new Mundo(new AjustesMundo()); var amz = new Amazonia(m.p); double pior = 0; int n = 0, dif = 0;
    foreach (var l in File.ReadAllLines(a[0])) { var t = l.Split(' '); double x = double.Parse(t[0], C), y = double.Parse(t[1], C), h = double.Parse(t[2], C); pior = Math.Max(pior, Math.Abs(amz.Em(x, y).h - h)); if (m.AmbienteEm((float)(x / 48), (float)(-y / 48)).ToString().ToLower() != t[3]) dif++; n++; }
    Ok(n > 1000 && pior < 0.01, $"mapa igual ao do navegador: {n} pontos, maior diferença {pior:0.00000} (48 = 1 m)"); Ok(dif <= n / 200, $"ambientes iguais (diferentes: {dif}, por arredondamento na borda)");
    var L = new List<Planta>(); var sw = System.Diagnostics.Stopwatch.StartNew(); for (int i = -4; i < 4; i++) for (int j = -4; j < 4; j++) foreach (Camada c in Enum.GetValues(typeof(Camada))) m.Plantas(i, j, c, L);
    var ids = new HashSet<long>(); foreach (var p in L) ids.Add(p.id); Ok(L.Count > 500 && ids.Count == L.Count, $"plantas em 64 lotes: {L.Count}, ids únicos, {sw.ElapsedMilliseconds} ms");
    sw.Restart(); for (int i = 0; i < 131 * 131; i++) m.Altura(i % 131, i / 131); Console.WriteLine($"     ladrilho de 128 m: {sw.ElapsedMilliseconds} ms");
    var s = m.PontoInicial(); Ok(m.Altura(s.x, s.z) > 0.2f, $"início em ({s.x:0}, {s.z:0}), {m.AmbienteEm(s.x, s.z)}, altura {m.Altura(s.x, s.z):0.0} m");
    float lo = 9, hi = -9; object tr = new object(); System.Threading.Tasks.Parallel.For(0, 8, k => { var mk = new Mundo(new AjustesMundo()); float l = 9, g = -9; for (int i = k * 25; i < k * 25 + 25; i++) for (int j = 0; j < 200; j++) { float h = mk.Altura(i * 20 - 2000, j * 20 - 2000); l = Math.Min(l, h); g = Math.Max(g, h); } lock (tr) { lo = Math.Min(lo, l); hi = Math.Max(hi, g); } }); Ok(lo > -7.5f && hi < 40, $"alturas de {lo:0.0} a {hi:0.0} m (cabem no terreno)");
    Chao ch = m.ChaoEm(s.x, s.z, .1f); Ok(Math.Abs(ch.folhas + ch.capim + ch.lama + ch.areia + ch.rocha + ch.laterita - 1) < 1e-4, "pesos do chão somam 1");
    Regras(); Console.WriteLine(falhas == 0 ? "TUDO CERTO" : falhas + " FALHAS"); return falhas;
  }
  static partial void Regras();
}
