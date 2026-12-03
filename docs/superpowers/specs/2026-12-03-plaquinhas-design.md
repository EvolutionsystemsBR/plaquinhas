# Plaquinhas 3D — Especificação

Data: 2026-12-03 · Origem: sessão de perguntas Q1–Q17.

## Objetivo

App para uso pessoal que desenha plaquinhas multicoloridas (até 4 cores) para impressão 3D numa **Bambu Lab A1 com AMS lite**. Ele entrega um `.3mf` pronto para abrir no Bambu Studio ou no OrcaSlicer, já com cores, slots do AMS e perfil de impressão configurados.

## Decisões

| # | Tema | Decisão |
|---|---|---|
| Q1 | Origem da arte | Upload de imagem (PNG/JPG) ou SVG, mais elementos de texto e ícones de uma biblioteca |
| Q2 | Slicer | O app gera o `.3mf` com cores, slots e perfil embutidos; o usuário abre no slicer e imprime. Sem controle direto da impressora |
| Q3 | Usuários | Só o dono; sem login, contas nem servidor |
| Q4 | Método de cor | AMS lite, 4 slots; cada região do desenho é um objeto/parte com seu filamento |
| Q5 | Plataforma | Página web local aberta no navegador (arquivo HTML único, funciona via `file://`), todo o processamento no cliente |
| Q6/Q9 | Impressora | Bambu Lab A1, área de 256 × 256 mm. Sugestões de bico podem incluir qualquer diâmetro (0.2 / 0.4 / 0.6 / 0.8), mesmo que o usuário não o tenha |
| Q7 | Construção | Por plaquinha, o usuário escolhe **nivelado** (arte nas primeiras camadas, face para a mesa, texto espelhado) ou **relevo** (arte saltada sobre a base). No relevo, a espessura é só a da placa e **cada elemento tem a própria altura sobre a placa** |
| Q8 | Cores | Até 4, **incluindo a base**. A arte usa no máximo 3 cores além da base |
| Q10/Q13 | Imprimibilidade | Detecta traço fino demais para o bico, ilha minúscula e vão estreito entre cores. Marca os pontos no preview e sugere correções. Ajustes de parâmetro (bico, altura de camada, tamanho) são aplicados com 1 clique. Correções de geometria (engrossar traço, remover ilha, alargar vão) são aplicadas **uma por vez, com antes/depois**, e o usuário aceita ou recusa |
| Q11 | Fixação | Nenhuma: placa lisa |
| Q12 | Cores → slots | O app reduz a arte para até 4 cores, e o usuário atribui o slot (1–4) de cada cor e pode juntar cores |
| Q14 | Fontes | Pacote de fontes livres (OFL) embutido, mais upload de `.ttf`/`.otf` |
| Q15/Q17 | Salvar | Arquivo de projeto (`.plaquinha.json`) salvo e aberto numa pasta sincronizada pelo Google Drive para computador. Sem API do Google |
| Q16 | Exportação | O usuário escolhe na hora: variante **Bambu Studio** ou **OrcaSlicer** |
| — | Formato | Circular, retangular (com raio de canto) ou **contorno** que acompanha o desenho com margem; medidas em mm informadas pelo usuário |

## Valores padrão (ajustáveis no app)

- Espessura: 3,0 mm (total no nivelado; só a placa no relevo).
- Profundidade da arte no modo nivelado: 0,6 mm.
- Altura sobre a placa (relevo, padrão de cada elemento novo): 1,0 mm.
- Margem do contorno: 3,0 mm.
- Raio de canto: 3,0 mm.
- Altura de camada por bico:

| Bico (mm) | Camada (mm) |
|---|---|
| 0.2 | 0.10 |
| 0.4 | 0.20 |
| 0.6 | 0.30 |
| 0.8 | 0.40 |

- Largura mínima de traço imprimível: 1,5 × diâmetro do bico.
- Vão mínimo entre cores: 1,0 × diâmetro do bico.
- Ilha mínima: área < (2 × bico)².

## Fases

1. **Núcleo de ponta a ponta:**
   - placa retangular ou circular;
   - texto com fontes embutidas e upload;
   - slots e cores;
   - modos nivelado e relevo;
   - preview 3D;
   - exportação `.3mf` para Bambu Studio.
2. **Arte:**
   - upload de PNG/JPG/SVG;
   - quantização para ≤ 4 cores;
   - vetorização;
   - formato contorno;
   - biblioteca de ícones.
3. **Imprimibilidade:**
   - detecção dos problemas;
   - sugestões de parâmetro com 1 clique;
   - correções de geometria com antes/depois.
4. **Exportação e projeto:**
   - variante OrcaSlicer;
   - salvar e abrir `.plaquinha.json`.

Cada fase tem um plano próprio em `docs/superpowers/plans/`.
