using System;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace AmazonSurvival.EditorTools
{
    /// <summary>Compila o jogo para Windows em unity/Builds/Windows (fora do Git).</summary>
    public static class Compilador
    {
        [MenuItem("Amazon Survival/Compilar para Windows", priority = 2)]
        public static void Compila()
        {
            bool antes = PlayerSettings.enableFrameTimingStats;
            PlayerSettings.enableFrameTimingStats = true; // o Medidor separa processador e placa
            try
            {
                var r = BuildPipeline.BuildPlayer(new BuildPlayerOptions
                {
                    scenes = new[] { "Assets/AmazonSurvival/Jogo.unity" },
                    locationPathName = "Builds/Windows/Amazon Survival.exe",
                    target = BuildTarget.StandaloneWindows64,
                });
                var s = r.summary;
                Debug.Log($"[Amazon Survival] Compilação: {s.result}, {s.totalErrors} erro(s), {s.totalTime.TotalMinutes:0.0} min, {s.totalSize / 1048576} MB.");
                if (s.result != BuildResult.Succeeded && Application.isBatchMode) EditorApplication.Exit(1);
            }
            finally { PlayerSettings.enableFrameTimingStats = antes; }
        }
    }
}
