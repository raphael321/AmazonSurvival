using System;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace AmazonSurvival.EditorTools
{
    /// <summary>Configura sozinho cada modelo e textura que entra em Modelos/ e Interface/Icones.</summary>
    public sealed class Importador : AssetPostprocessor
    {
        const string RAIZ = "Assets/AmazonSurvival/";
        bool Nosso => assetPath.StartsWith(RAIZ + "Modelos/");
        public override uint GetVersion() => 3;

        void OnPreprocessModel()
        {
            if (!Nosso) return;
            var m = (ModelImporter)assetImporter;
            bool pessoa = assetPath.Contains("/Personagem/"), bicho = assetPath.Contains("/Criaturas/");
            m.materialImportMode = ModelImporterMaterialImportMode.ImportViaMaterialDescription;
            m.importCameras = m.importLights = false;
            m.addCollider = false;
            m.isReadable = pessoa; // a roupa recorta a malha do corpo durante o jogo
            m.importNormals = ModelImporterNormals.Import;
            m.importTangents = ModelImporterTangents.CalculateMikk;
            m.animationType = pessoa || bicho ? ModelImporterAnimationType.Generic : ModelImporterAnimationType.None;
            m.importAnimation = pessoa || bicho;
            m.optimizeGameObjects = false;
            m.animationCompression = ModelImporterAnimationCompression.Optimal;
        }

        [Serializable] sealed class FichaClipes { public Ficha.Clipe[] clipes; }

        void OnPreprocessAnimation()
        {
            if (!Nosso) return;
            var m = (ModelImporter)assetImporter;
            var c = m.defaultClipAnimations;
            FichaClipes f = null;
            string json = Path.ChangeExtension(assetPath, ".json");
            if (File.Exists(json)) f = JsonUtility.FromJson<FichaClipes>(File.ReadAllText(json));
            foreach (var x in c)
            {
                x.name = x.name.Substring(x.name.LastIndexOf('|') + 1);
                var ficha = f?.clipes == null ? null : Array.Find(f.clipes, q => q.nome == x.name);
                x.loopTime = ficha == null || ficha.ciclo;
            }
            m.clipAnimations = c;
        }

        // ambiente toca do disco; o resto fica pronto na memória para responder na hora
        void OnPreprocessAudio()
        {
            if (!assetPath.StartsWith(RAIZ + "Sons/")) return;
            var a = (AudioImporter)assetImporter;
            bool amb = Path.GetFileName(assetPath).StartsWith("amb_");
            a.loadInBackground = amb;
            var s = a.defaultSampleSettings;
            s.loadType = amb ? AudioClipLoadType.Streaming : AudioClipLoadType.DecompressOnLoad;
            s.compressionFormat = AudioCompressionFormat.Vorbis;
            s.quality = 0.8f;
            s.preloadAudioData = !amb;
            a.defaultSampleSettings = s;
        }

        /// <summary>x_m = máscara do HDRP; x_dt = trama que se repete (ver tools/materiais/realismo.py).</summary>
        static bool Dados(string nome) => nome.EndsWith("_dt") || nome.EndsWith("_m") && !nome.StartsWith("cabelo_");

        void OnPreprocessTexture()
        {
            var t = (TextureImporter)assetImporter;
            if (assetPath.StartsWith(RAIZ + "Interface/Icones/"))
            {
                t.textureType = TextureImporterType.Default;
                t.mipmapEnabled = false;
                t.alphaIsTransparency = true;
                t.npotScale = TextureImporterNPOTScale.None;
                t.wrapMode = TextureWrapMode.Clamp;
                t.textureCompression = TextureImporterCompression.CompressedHQ;
                return;
            }
            if (!Nosso) return;
            string nome = Path.GetFileNameWithoutExtension(assetPath);
            bool png = assetPath.EndsWith(".png");
            if (nome.EndsWith("_n")) t.textureType = TextureImporterType.NormalMap;
            else if (Dados(nome))
            {
                // máscara e trama guardam números, não cor
                t.textureType = TextureImporterType.Default;
                t.sRGBTexture = false;
                t.alphaIsTransparency = false;
            }
            else
            {
                t.textureType = TextureImporterType.Default;
                t.sRGBTexture = true;
                t.alphaIsTransparency = png;
                if (png)
                {
                    // sem isto, a copa das árvores fica rala de longe
                    t.mipMapsPreserveCoverage = true;
                    t.alphaTestReferenceValue = 0.4f;
                }
            }
            t.mipmapEnabled = true;
            t.streamingMipmaps = true;
            t.anisoLevel = nome.StartsWith("chao_") ? 9 : 4;
            t.maxTextureSize = 2048;
            t.textureCompression = TextureImporterCompression.CompressedHQ;
        }
    }
}
