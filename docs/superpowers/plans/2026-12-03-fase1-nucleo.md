# Plaquinhas — Fase 1 (Núcleo de ponta a ponta) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Página web local que monta uma plaquinha retangular ou circular com textos em até 4 cores, mostra um preview 3D e exporta um `.3mf` que abre no Bambu Studio com slots do AMS e perfil da A1 já configurados.

**Architecture:** O pipeline é puro e testável:

```
Project → plateOutline → textToPolygons → buildRegions (booleanas 2D) → buildSolids (malhas fechadas) → exportBambu3mf (zip)
```

A interface (formulário + preview three.js) só chama esse pipeline. Toda a geometria 2D trabalha em mm, com o Clipper em inteiros de µm (escala 1000).

**Tech Stack:** TypeScript, Vite e `vite-plugin-singlefile` (gera um HTML único que abre via `file://`), Vitest, `clipper-lib`, `earcut`, `opentype.js`, `three`, `fflate`, e Playwright (já instalado no ambiente) para o teste de fumaça.

**Spec:** `docs/superpowers/specs/2026-12-03-plaquinhas-design.md`

## Global Constraints

- Impressora: Bambu Lab A1, área 256 × 256 mm, `printer_model` = `Bambu Lab A1`.
- No máximo 4 slots (1–4); a base usa um deles.
- Bicos: 0.2 / 0.4 / 0.6 / 0.8 mm, com camada padrão 0.10 / 0.20 / 0.30 / 0.40 mm.
- Padrões:
  - espessura total 3,0 mm;
  - profundidade da arte (nivelado) 0,6 mm;
  - relevo 1,0 mm;
  - raio de canto 3,0 mm.
- O build final é **um único `dist/index.html`**, aberto direto no navegador (`file://`), sem servidor.
- Todo texto visível ao usuário em português do Brasil, com acentuação correta; identificadores de código em inglês.
- Antes de cada `npm install` de pacote novo, aplicar a skill `supermatt:dependency-vetting`.
- Tolerância de achatamento de curvas: 0,05 mm.

## Review Focus

1. **Texto no modo nivelado precisa sair espelhado no eixo X.** A placa é vista pela face que tocou a mesa, então sem espelhar o texto fica ilegível. Teste em Task 5 (`mirrors art in flush mode`).
2. **Elementos sobrepostos de cores diferentes não podem gerar material duplicado.** O elemento posterior vence e as regiões não se sobrepõem. Teste em Task 4 (`later element wins overlap`).
3. **Texto que passa da borda é recortado pelo contorno da placa.** Teste em Task 4 (`clips art to outline`).
4. **Placa maior que 256 mm ou espessura menor ou igual à profundidade da arte bloqueia a exportação com mensagem clara.** Teste em Task 2 (`validatePlate`).
5. **Letras com furo (O, A, B) mantêm o furo.** Teste em Task 3 (`keeps counters`).

---

## Arquivos

```
package.json, tsconfig.json, vite.config.ts, index.html
src/model/types.ts        tipos do projeto
src/model/defaults.ts     valores padrão + A1_PROFILE
src/geometry/poly.ts      wrapper Clipper: union/difference/intersection/area/mirrorX
src/geometry/outline.ts   plateOutline + validatePlate
src/geometry/text.ts      textToPolygons (opentype)
src/geometry/regions.ts   buildRegions
src/geometry/solids.ts    buildSolids (extrusão → malha fechada)
src/export/bambu3mf.ts    exportBambu3mf
src/fonts/index.ts        registro de fontes embutidas + loadFontFile
src/fonts/*.ttf           pacote OFL
src/ui/main.ts            formulário, estado, download
src/ui/preview.ts         preview three.js
tests/*.test.ts           Vitest
tests/e2e/smoke.spec.ts   Playwright
tests/fixtures/reference-a1.3mf  .3mf de referência salvo pelo Bambu Studio (A1, 2+ cores)
```

---

### Task 1: Esqueleto do projeto, tipos e padrões

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/model/types.ts`, `src/model/defaults.ts`
- Test: `tests/defaults.test.ts`

**Interfaces:**
- Produces:

```ts
export type Slot = 1 | 2 | 3 | 4;
export type Nozzle = 0.2 | 0.4 | 0.6 | 0.8;
export type Ring = [number, number][];          // mm; fechado implicitamente
export interface Polygon { outer: Ring; holes: Ring[] }   // outer CCW, holes CW
export interface PlateSpec {
  shape: 'rect' | 'circle';
  widthMm: number; heightMm: number;           // circle usa widthMm como diâmetro
  cornerRadiusMm: number; thicknessMm: number;
  mode: 'flush' | 'relief';
  artDepthMm: number; reliefHeightMm: number;
  baseSlot: Slot;
}
export interface TextElement {
  id: string; kind: 'text'; text: string; fontId: string;
  sizeMm: number;                              // altura de capitular
  xMm: number; yMm: number;                    // centro, origem no centro da placa
  slot: Slot;
}
export interface SlotColor { slot: Slot; hex: string }   // '#RRGGBB'
export interface PrintProfile { nozzleMm: Nozzle; layerHeightMm: number }
export interface Project {
  version: 1; plate: PlateSpec; elements: TextElement[];
  slots: SlotColor[]; profile: PrintProfile;
}
export interface ColorRegion { slot: Slot; polygons: Polygon[] }
export interface Mesh { vertices: number[]; triangles: number[] }  // xyz plano; índices
export interface Solid { slot: Slot; name: string; mesh: Mesh }
```

  `defaults.ts`: `A1_PROFILE = { model: 'Bambu Lab A1', bedMm: 256 }`, `LAYER_BY_NOZZLE: Record<Nozzle, number>`, `defaultProject(): Project` (retângulo 80 × 30, padrões da spec, slots `#FFFFFF #000000 #E53935 #1E88E5`, base no slot 1, bico 0.4).

- [ ] **Step 1:** Criar o `package.json` com os scripts:
  - `dev` = `vite`
  - `build` = `vite build`
  - `test` = `vitest run`
  - `e2e` = `playwright test --trace off`

  Depois instalar as dependências listadas no Tech Stack (com o vetting de cada uma). No `vite.config.ts`, usar `viteSingleFile()` e `base: './'`.
- [ ] **Step 2:** Teste `tests/defaults.test.ts`:
  - `LAYER_BY_NOZZLE` deve ser `{0.2:0.1, 0.4:0.2, 0.6:0.3, 0.8:0.4}`;
  - `defaultProject().plate.thicknessMm === 3`;
  - `artDepthMm === 0.6`;
  - `reliefHeightMm === 1`;
  - `profile.layerHeightMm === 0.2`.
- [ ] **Step 3:** Rodar `npx vitest run tests/defaults.test.ts`. Esperado: FAIL (módulo inexistente).
- [ ] **Step 4:** Implementar `types.ts` e `defaults.ts`.
- [ ] **Step 5:** Rodar `npx vitest run` (PASS) e depois `npm run build`, que deve gerar só o `dist/index.html`.
- [ ] **Step 6:** Commit `chore: esqueleto do projeto, tipos e padrões`.

### Task 2: Polígonos, contorno da placa e validação

**Files:**
- Create: `src/geometry/poly.ts`, `src/geometry/outline.ts`
- Test: `tests/poly.test.ts`, `tests/outline.test.ts`

**Interfaces:**
- Produces:
  - `union(a: Polygon[]): Polygon[]`
  - `difference(a: Polygon[], b: Polygon[]): Polygon[]`
  - `intersection(a: Polygon[], b: Polygon[]): Polygon[]`
  - `area(p: Polygon[]): number` (mm², furos descontados)
  - `mirrorX(p: Polygon[]): Polygon[]` (inverte x e corrige a orientação)
  - `plateOutline(plate: PlateSpec): Polygon`
  - `validatePlate(plate: PlateSpec): string[]` (lista de mensagens; vazia = ok)

- [ ] **Step 1:** Testes:
  - `area(difference([quadrado 10×10],[quadrado 4×4 no centro])) ≈ 84` (±0,01);
  - `union` de dois quadrados 10×10 sobrepostos pela metade dá área ≈ 150;
  - `mirrorX` preserva a área e mantém o `outer` em CCW.
- [ ] **Step 2:** Testes de `outline`:
  - retângulo 80×30 com raio 0 tem área 2400;
  - retângulo com raio 3 tem área ≈ 2400 − (4 − π)·9 (±0,5);
  - círculo de diâmetro 50 tem área ≈ π·625 (±1%).
- [ ] **Step 3:** Testes de `validatePlate`:
  - largura 300 devolve uma mensagem contendo `"256 mm"`;
  - `thicknessMm` 0,5 com `artDepthMm` 0,6 no modo `flush` devolve uma mensagem contendo `"espessura"`, e o mesmo vale para `thicknessMm` 1 com `reliefHeightMm` 1 no modo `relief`;
  - `defaultProject().plate` devolve `[]`.
- [ ] **Step 4:** Rodar e ver todos falharem.
- [ ] **Step 5:** Implementar:
  - Clipper com escala 1000 e `PolyTree` para separar `outer`/`holes`;
  - canto arredondado com 16 segmentos por quarto de círculo;
  - círculo com 128 segmentos;
  - validação:
    - largura ou altura > 256 → `Plaquinha maior que a área da A1 (256 mm).`;
    - `flush` com `thicknessMm <= artDepthMm`, ou `relief` com `thicknessMm <= reliefHeightMm` → `A espessura precisa ser maior que a profundidade da arte.`;
    - medidas ≤ 0 → `Medidas precisam ser maiores que zero.`
- [ ] **Step 6:** Rodar `npx vitest run` → PASS.
- [ ] **Step 7:** Commit `feat: polígonos, contorno da placa e validação`.

### Task 3: Fontes e texto → polígonos

**Files:**
- Create: `src/fonts/index.ts` e `src/fonts/*.ttf`. O pacote OFL tem 12 fontes:
  - Roboto Bold;
  - Montserrat Bold;
  - Oswald Bold;
  - Bebas Neue;
  - Anton;
  - Merriweather Bold;
  - Playfair Display Bold;
  - Lobster;
  - Pacifico;
  - Dancing Script Bold;
  - Fredoka Bold;
  - Black Ops One.

  Copiar também o arquivo OFL.txt de cada uma para `src/fonts/licenses/`.
- Create: `src/geometry/text.ts`
- Test: `tests/text.test.ts`

**Interfaces:**
- Produces:
  - `BUILTIN_FONTS: { id: string; label: string; url: string }[]`, com as fontes importadas via `?url` e embutidas pelo singlefile;
  - `loadFont(id: string): Promise<opentype.Font>` (com cache);
  - `loadFontFile(file: ArrayBuffer, name: string): { id: string; font: opentype.Font }` (registra a fonte enviada pelo usuário);
  - `textToPolygons(font: opentype.Font, el: TextElement): Polygon[]`.

  A função escala o texto para que a altura de capitular (`font.tables.os2.sCapHeight`, ou 0,7 × `unitsPerEm` quando ausente) fique igual a `sizeMm`. O texto sai centrado em (`xMm`, `yMm`), com o y para cima. Os contornos passam por `union` com regra *nonzero*, o que resolve sobreposições de glifos e as letras script ligadas.

- [ ] **Step 1:** Testes (carregar Roboto Bold do disco com `opentype.parse(fs.readFileSync(...))`):
  - `keeps counters`: o resultado de "O" tem `holes.length === 1`, e `area(O) < area` do `outer` sem furo;
  - "H" com `sizeMm` 10 tem bounding box de altura 10 (±0,2);
  - texto centrado em (5, −3) tem centro da bounding box em (5, −3) (±0,2);
  - texto vazio devolve `[]`.
- [ ] **Step 2:** Rodar e ver falhar.
- [ ] **Step 3:** Implementar. O achatamento das curvas quadráticas e cúbicas deve respeitar a tolerância de 0,05 mm.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat: fontes embutidas e texto em polígonos`.

### Task 4: Regiões de cor

**Files:**
- Create: `src/geometry/regions.ts`
- Test: `tests/regions.test.ts`

**Interfaces:**
- Consumes: `plateOutline`, `textToPolygons`, `union`, `difference`, `intersection`.
- Produces: `buildRegions(project: Project, fonts: Map<string, opentype.Font>): ColorRegion[]`.

  A função devolve uma região por slot usado, com a base incluída. As regiões não se sobrepõem, e a união de todas é igual ao contorno da placa.

  Algoritmo: percorrer `elements` **de trás para frente**. Para cada elemento:
  1. calcular `polys = intersection(textToPolygons(...), outline)`;
  2. calcular `own = difference(polys, jaOcupado)`;
  3. somar `own` à região do slot do elemento;
  4. fazer `jaOcupado = union(jaOcupado ∪ polys)`.

  No fim, a base é `difference([outline], jaOcupado)` e vai para o slot `baseSlot`. Um elemento com o mesmo slot da base apenas se funde a ela. Slots com área zero são omitidos.

- [ ] **Step 1:** Testes (usar Roboto Bold):
  - a soma de `area` de todas as regiões ≈ `area(outline)` (±0,5 mm²);
  - `later element wins overlap`: dois textos sobrepostos em slots 2 e 3 têm `area(intersection(r2, r3)) < 0.01`, e o texto posterior (índice maior) mantém a área completa;
  - `clips art to outline`: texto em `xMm = 60` numa placa de 80 tem toda a região do slot dentro da bounding box da placa;
  - projeto sem elementos devolve exatamente 1 região, no slot base.
- [ ] **Step 2:** Rodar e ver falhar.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat: regiões de cor sem sobreposição`.

### Task 5: Sólidos (extrusão para malhas fechadas)

**Files:**
- Create: `src/geometry/solids.ts`
- Test: `tests/solids.test.ts`

**Interfaces:**
- Consumes: `ColorRegion[]`, `mirrorX`, `plateOutline`, `union`.
- Produces:
  - `extrude(polys: Polygon[], z0: number, z1: number): Mesh`
  - `buildSolids(project: Project, regions: ColorRegion[]): Solid[]`

  `extrude` gera tampas triangularizadas com `earcut` e paredes laterais por aresta, com normais para fora.

  Montagem em `buildSolids`, chamando `T = thicknessMm`:
  - **flush:**
    - todas as regiões são espelhadas com `mirrorX`;
    - cada região de arte vira `extrude(r, 0, artDepthMm)`;
    - a base vira `extrude(regiãoBase, 0, artDepthMm)` mais `extrude([outline espelhado], artDepthMm, T)`, num único `Solid` de malha concatenada;
  - **relief:**
    - a base vira `extrude([outline], 0, T − reliefHeightMm)` mais `extrude(regiãoBase, T − reliefHeightMm, T)`;
    - cada região de arte vira `extrude(r, T − reliefHeightMm, T)`.

    Neste modo `T` é a altura total e o relevo fica dentro dela.

  O `name` de cada sólido é `"Cor <slot>"`.

- [ ] **Step 1:** Testes:
  - `extrude` de um quadrado 10×10 de 0 a 2 tem toda aresta compartilhada por exatamente 2 triângulos;
  - o volume assinado (teorema da divergência) da mesma malha ≈ +200, o que confirma as normais para fora;
  - quadrado com furo 4×4 tem volume ≈ 168 e continua *manifold*;
  - soma dos volumes de `buildSolids` ≈ `area(outline) × T` (±1%) nos dois modos;
  - `mirrors art in flush mode`: um texto em `xMm = +20` no modo `flush` gera um sólido de arte com centroide x < 0, e no modo `relief` > 0;
  - no `flush`, a arte vai de z = 0 até z = 0,6.
- [ ] **Step 2:** Rodar e ver falhar.
- [ ] **Step 3:** Implementar. Os pontos das tampas passam ao `earcut` com os furos indicados pelo índice inicial de cada um.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat: extrusão das regiões em sólidos fechados`.

### Task 6: Exportação `.3mf` para o Bambu Studio

**Files:**
- Create: `src/export/bambu3mf.ts`
- Fixture: `tests/fixtures/reference-a1.3mf`. É **pré-requisito do usuário**: no Bambu Studio, com a impressora A1 e o bico 0.4, colocar 2 cubos em filamentos diferentes e usar "Salvar projeto". O implementador deve abrir o zip e espelhar nomes de arquivo, namespaces e chaves de metadados exatamente como aparecem ali. Se a fixture não existir, parar e pedir ao usuário.
- Test: `tests/bambu3mf.test.ts`

**Interfaces:**
- Consumes: `Solid[]`, `Project`, `A1_PROFILE`, `LAYER_BY_NOZZLE`.
- Produces: `exportBambu3mf(project: Project, solids: Solid[]): Uint8Array` (zip via `fflate.zipSync`).

  Conteúdo esperado, a confirmar contra a fixture:
  - `[Content_Types].xml`, `_rels/.rels`;
  - `3D/3dmodel.model`: um `<object>` por `Solid`, com `<mesh>` e o atributo `name`, agrupados como partes de um único objeto montado;
  - `Metadata/model_settings.config`: uma `metadata key="extruder"` com o valor do slot em cada parte;
  - `Metadata/project_settings.config` (JSON) contendo:
    - `printer_model`: `"Bambu Lab A1"`;
    - `nozzle_diameter`: `["<bico>"]`;
    - `layer_height`: `"<camada>"`;
    - `filament_colour`: os 4 hex em ordem de slot.
  - A peça deve sair centralizada na mesa: transform de build com (128, 128).

- [ ] **Step 1:** Testes:
  - o zip contém todos os caminhos de arquivo presentes na fixture que o exportador declara suportar;
  - o número de partes no `3dmodel.model` é igual a `solids.length`;
  - cada parte no `model_settings.config` tem `extruder` igual ao seu slot;
  - o `project_settings.config` faz parse como JSON com `printer_model === 'Bambu Lab A1'`, `nozzle_diameter[0] === '0.4'`, `layer_height === '0.2'` e `filament_colour` igual aos hex do projeto;
  - com bico 0.6, `layer_height === '0.3'`.
- [ ] **Step 2:** Rodar e ver falhar.
- [ ] **Step 3:** Implementar, tomando a fixture como fonte da verdade do formato. Partir das chaves que ela já traz em `project_settings.config` e sobrescrever só as quatro acima.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5 (manual, no PC do usuário):** abrir o `.3mf` gerado no Bambu Studio e conferir:
  - a impressora A1 vem selecionada;
  - cada parte está no filamento certo;
  - o bico e a camada estão corretos;
  - a peça fatia sem erro.

  Anotar o resultado no commit.
- [ ] **Step 6:** Commit `feat: exportação .3mf para Bambu Studio`.

### Task 7: Interface, preview 3D e teste de fumaça

**Files:**
- Create: `src/ui/main.ts`, `src/ui/preview.ts`, `index.html` (layout)
- Test: `tests/e2e/smoke.spec.ts`, `playwright.config.ts`

**Interfaces:**
- Consumes: todo o pipeline anterior.
- Produces:
  - `renderPreview(container: HTMLElement, solids: Solid[], slots: SlotColor[]): void` (three.js com OrbitControls e uma cor por slot);
  - a página com os controles abaixo.

  Controles (rótulos exatos):
  - **Formato:** "Retangular" / "Circular"
  - **Largura (mm)**, **Altura (mm)**, **Raio do canto (mm)**, **Espessura (mm)**
  - **Modo:** "Nivelado (face para a mesa)" / "Relevo"
  - **Bico:** 0.2 / 0.4 / 0.6 / 0.8, que preenche a **Camada (mm)** pela tabela
  - **4 slots** com seletor de cor, mais o seletor "Cor da base"
  - **Lista de textos:** campos texto, fonte, tamanho, X, Y e slot; botões "Adicionar texto" e "Remover"
  - **"Carregar fonte (.ttf/.otf)"**
  - **"Exportar .3mf (Bambu Studio)"**

  Comportamento:
  - O preview recalcula com debounce de 200 ms.
  - Os erros de `validatePlate` aparecem em vermelho acima do botão de exportar e o desabilitam.
  - O nome do download é `plaquinha-<AAAA-MM-DD>.3mf`.

- [ ] **Step 1:** Teste Playwright: abrir `dist/index.html` via `file://`, digitar "TESTE" no primeiro texto, clicar em "Exportar .3mf (Bambu Studio)". O download deve ter nome terminado em `.3mf` e tamanho > 1 KB. Em seguida, mudar a largura para 300: o botão fica desabilitado e o texto "256 mm" aparece.
- [ ] **Step 2:** `npm run build && npm run e2e` → FAIL.
- [ ] **Step 3:** Implementar a interface.
- [ ] **Step 4:** `npm run build && npm run e2e` → PASS, e `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: interface, preview 3D e exportação`.
