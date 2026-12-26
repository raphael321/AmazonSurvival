using System;
using System.Collections.Generic;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>Tudo o que o jogo precisa dos arquivos. Preenchido pelo menu "Amazon Survival > Montar jogo".</summary>
    public sealed class Acervo : ScriptableObject
    {
        [Serializable] public class Par { public string nome; public GameObject prefab; public Vector3 tamanho; public AnimationClip clipe; }
        [Serializable] public class Corpo { public string id; public GameObject prefab; public AnimationClip[] clipes; public TextAsset ficha; public Material[] peles; }

        public Par[] flora, pecas, bichos;
        public Corpo[] corpos;
        public Texture2D[] icones;
        public AudioClip[] sons;
        public TerrainLayer[] chao; // folhas, capim, lama, areia, rocha, laterita
        public Material terreno, fantasma, proibido, fogo, fumaca, lasca;

        [NonSerialized] Dictionary<string, Par> mapa;
        [NonSerialized] Dictionary<string, Texture2D> mapaIcones;

        public Par Acha(string nome)
        {
            if (mapa == null)
            {
                mapa = new Dictionary<string, Par>();
                foreach (var l in new[] { flora, pecas, bichos }) if (l != null) foreach (var p in l) mapa[p.nome] = p;
            }
            return mapa.TryGetValue(nome, out var r) ? r : null;
        }

        public Texture2D Icone(string id)
        {
            if (mapaIcones == null)
            {
                mapaIcones = new Dictionary<string, Texture2D>();
                if (icones != null) foreach (var t in icones) if (t) mapaIcones[t.name] = t;
            }
            return mapaIcones.TryGetValue(id, out var r) ? r : null;
        }
    }

    // ficha do personagem (Modelos/Personagem/personagem_*.json)
    [Serializable] public class Ficha
    {
        public string corpo;
        public string[] peles;
        public PecaRoupa[] pecas;
        public Zona[] zonas;
        public Clipe[] clipes;
        [Serializable] public class PecaRoupa { public string nome, encaixe, cor, normal; public bool alfa; public string canelaSomeCom; }
        [Serializable] public class Zona { public string nome; public string[] somecom; }
        [Serializable] public class Clipe { public string nome; public bool ciclo; public float duracao; }
    }

    public struct Golpe
    {
        public float dano;
        public Item item; // nulo = mãos
        public float torpor;
        public Vector3 ponto, direcao;
        public bool doJogador;
        public Criatura criatura;
    }
    /// <summary>Tudo o que pode levar pancada.</summary>
    public interface IAlvo { void Leva(Golpe g); }
    /// <summary>Tudo o que responde à tecla E.</summary>
    public interface IInterage { string Dica(); void Interage(); }
}
