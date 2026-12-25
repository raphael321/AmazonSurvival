using System;
using System.Collections.Concurrent;
using System.Threading;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>
    /// Duas threads de fundo que calculam terreno e plantas sem travar o jogo.
    /// Cada uma tem o seu Mundo, porque o gerador guarda cache e não pode ser dividido.
    /// </summary>
    public sealed class Oficina : IDisposable
    {
        readonly BlockingCollection<Action<Mundo>> fila = new BlockingCollection<Action<Mundo>>();
        readonly CancellationTokenSource fim = new CancellationTokenSource();

        public Oficina(AjustesMundo ajustes, int threads = 2)
        {
            for (int i = 0; i < threads; i++)
                new Thread(() =>
                {
                    var mundo = new Mundo(ajustes);
                    try
                    {
                        foreach (var tarefa in fila.GetConsumingEnumerable(fim.Token))
                            try { tarefa(mundo); } catch (Exception e) { Debug.LogException(e); }
                    }
                    catch (OperationCanceledException) { }
                }) { IsBackground = true, Name = "Oficina " + i, Priority = System.Threading.ThreadPriority.BelowNormal }.Start();
        }

        public void Pede(Action<Mundo> tarefa) { if (!fim.IsCancellationRequested) fila.Add(tarefa); }
        public void Dispose() => fim.Cancel();
    }
}
