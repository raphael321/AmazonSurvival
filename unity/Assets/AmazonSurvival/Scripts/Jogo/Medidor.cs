using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>
    /// Mede o FPS do jogo compilado: "Amazon Survival.exe" -mede pasta. Começa um jogo novo às 11h, mede em 1080p e 1440p,
    /// grava fps.txt e uma foto de cada na pasta e sai sem tocar no jogo salvo. Sem o parâmetro, não existe.
    /// </summary>
    public sealed class Medidor : MonoBehaviour
    {
        string pasta;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Liga()
        {
            if (Application.isEditor) return;
            var args = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(args, "-mede");
            if (i < 0 || i + 1 >= args.Length || !Jogo.I) return;
            Jogo.I.gameObject.AddComponent<Medidor>().pasta = args[i + 1];
        }

        IEnumerator Start()
        {
            Application.runInBackground = true;
            Directory.CreateDirectory(pasta);
            string saida = Path.Combine(pasta, "fps.txt");
            File.WriteAllText(saida, SystemInfo.graphicsDeviceName + " | " + SystemInfo.processorType + "\n");
            var j = Jogo.I;
            yield return new WaitForSecondsRealtime(2);
            j.Comeca(true, new Aparencia());
            while (j.fase == Fase.Carregando) yield return null;
            foreach (var (l, a) in new[] { (1920, 1080), (2560, 1440) })
                {
                    // não mexer em vSyncCount aqui: desligar no meio do jogo congela o desenho por segundos com o DLSS ligado
                    Screen.SetResolution(l, a, FullScreenMode.FullScreenWindow);
                    // a mata termina de nascer e os shaders terminam de compilar antes da conta
                    for (float t = 0; t < 8; t += Time.unscaledDeltaTime) { j.relogio.hora = 11; yield return null; }
                    var q = new List<float>(); var ft = new FrameTiming[1];
                    double cpu = 0, gpu = 0, principal = 0, desenho = 0; int n = 0;
                    for (float t = 0; t < 8; t += Time.unscaledDeltaTime)
                    {
                        j.relogio.hora = 11;
                        FrameTimingManager.CaptureFrameTimings();
                        yield return null;
                        q.Add(Time.unscaledDeltaTime * 1000);
                        if (FrameTimingManager.GetLatestTimings(1, ft) == 0) continue;
                        cpu += ft[0].cpuFrameTime; gpu += ft[0].gpuFrameTime; principal += ft[0].cpuMainThreadFrameTime; desenho += ft[0].cpuRenderThreadFrameTime; n++;
                    }
                    q.Sort(); n = Mathf.Max(1, n);
                    File.AppendAllText(saida, $"{Screen.width}x{Screen.height}: {q.Count / q.Sum() * 1000:0.0} FPS | 5% piores {q[(int)(q.Count * 0.95f)]:0.0} ms | " +
                        $"processador {cpu / n:0.0} ms (jogo {principal / n:0.0}, desenho {desenho / n:0.0}) | placa {gpu / n:0.0} ms\n");
                    ScreenCapture.CaptureScreenshot(Path.Combine(pasta, a + "p.png"));
                    yield return new WaitForSecondsRealtime(1);
                }
            // fora de "Jogando" o jogo não salva ao sair
            j.fase = Fase.Menu;
            Application.Quit();
        }
    }
}
