# Testes que rodam sem abrir o Unity

- `regras/`: sobrevivência, receitas, construção e domar (usa `Scripts/Nucleo`).
- `regras/Passos.cs`: o som do passo sai uma vez por pisada, com o pé perto do chão, usando as animações reais.
- `passo/`: roda o `RigBicho.cs` de verdade com os ossos reais e um Unity de mentira (`Falso.cs`). Reprova se o pé de apoio escorregar mais de 1 cm, se nenhum pé tocar o chão ou se a cabeça virar para o lado errado. Mudou um modelo? Rode `python3 ossos.py` nesta pasta antes.
- `modelos.py`: confere ossos, pesos, tamanho e textura dos animais (`python3 unity/tools/testes/modelos.py`, precisa do módulo `bpy`).

Os dois em C# são programas de console: compile os `.cs` da pasta com o código testado e rode de dentro dela. Terminam com "TUDO CERTO" ou "FALHAS 0".
