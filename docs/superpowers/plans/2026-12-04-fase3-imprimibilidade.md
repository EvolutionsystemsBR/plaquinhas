# Plaquinhas — Fase 3 (Imprimibilidade) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Encontrar os pontos que o bico não consegue imprimir (traço fino, ilha minúscula, vão estreito), marcá-los no preview e oferecer correções:
- **parâmetros** (bico/camada ou tamanho da plaquinha), aplicados com 1 clique;
- **geometria** (engrossar, remover ilha, alargar vão), uma por vez, com antes/depois e aceitar/recusar.

**Architecture:**

```
buildRegions → applyFixes(project.fixes) → detectIssues(regions, outline, nozzle) → Issue[]
                                         ↘ suggestParameters(project, …) → Suggestion[]
Issue → proposeFix(issue, regions, nozzle) → GeometryFix → (prévia antes/depois) → project.fixes
```

As correções de geometria são guardadas no projeto como edições em mm, no sistema das regiões (antes do espelhamento), e aplicadas depois do `buildRegions`.

**Spec:** `docs/superpowers/specs/2026-12-03-plaquinhas-design.md` (Q10/Q13 e valores padrão).

## Global Constraints

- Largura mínima de traço = 1,5 × bico. Vão mínimo entre cores = 1,0 × bico. Ilha mínima: área < (2 × bico)².
- O que é "impresso" em cada modo:
  - **nivelado:** toda região de cor, inclusive a base, conta como traço na face;
  - **relevo:** só as regiões com altura > 0;
  - **vão:** é o espaço que sobra entre as artes (`outline − união das artes`), avaliado contra o vão mínimo.
- Correções de parâmetro trocam o bico (e a camada pela tabela) ou escalam a plaquinha inteira; nunca ultrapassar 256 mm.
- Correções de geometria são aplicadas uma por vez, só depois do "Aplicar".
- Textos em pt-BR.

## Review Focus

1. **Bordas arredondadas de letras não podem virar falsos "traços finos".** Só contam peças com área relevante (> 0,05 × largura mínima²). Teste em Task 1 (`ignores rounding slivers`).
2. **Duas cores encostadas (sem base entre elas) não são vão.** Teste em Task 1 (`touching colors are not a gap`).
3. **Correção de geometria não pode criar sobreposição entre cores.** As regiões continuam ladrilhando o contorno. Teste em Task 2 (`fixes keep regions tiling`).
4. **A sugestão de tamanho não pode passar de 256 mm.** Teste em Task 3 (`scale suggestion respects the bed`).
5. **Correções guardadas não podem quebrar quando o usuário remove o elemento.** Elas continuam válidas por serem só edições de área. Teste em Task 2 (`fixes survive without elements`).

---

### Task 1: Detecção

**Files:** Create `src/printability/detect.ts`. Test `tests/detect.test.ts`.

**Produces:**

```ts
export type IssueKind = 'thin' | 'island' | 'gap';
export interface Issue { id: string; kind: IssueKind; slot: Slot | null; center: [number, number]; widthMm?: number; areaMm2: number; polygons: Polygon[] }
export const limits = (nozzle: number) => ({ minLineMm: 1.5 * nozzle, minGapMm: nozzle, minIslandMm2: (2 * nozzle) ** 2 });
export function detectIssues(project: Project, regions: ColorRegion[]): Issue[]
```

- **Traço fino:** `thin = P − abertura(P, minLine/2)`, onde a abertura é `offset(offset(P, −r), +r)`. Cada peça com área > 0,05·minLine² vira um `Issue`, com largura estimada `2·área/perímetro`.
- **Ilha:** polígono da região com área < minIsland.
- **Vão:** o mesmo processo de traço fino aplicado ao espaço entre artes com minGap; `slot: null`.
- O outline vem de `union(regiões)` e as artes são as regiões que não são base (nivelado) ou que têm altura > 0 (relevo).
- O `id` é determinístico (`kind:slot:cx,cy`).

- [ ] Testes:
  - faixa de 0,4 mm com bico 0,4 → `thin` com largura ≈ 0,4;
  - faixa de 1,0 mm com bico 0,4 → nada;
  - quadrado 0,5×0,5 → `island`;
  - duas faixas separadas por 0,2 mm → `gap`;
  - `touching colors are not a gap`;
  - `ignores rounding slivers` (texto Roboto 10 mm com bico 0,4 → 0 traços finos);
  - texto 3 mm com bico 0,8 → há `thin`.
- [ ] RED → GREEN → commit `feat: detecção de pontos inimprimíveis`.

### Task 2: Correções de geometria

**Files:**
- Create `src/printability/fixes.ts`;
- Modify `src/model/types.ts` (`Project.fixes?: GeometryFix[]`) e `src/geometry/regions.ts`, que aplica as correções no fim;
- Test `tests/fixes.test.ts`.

**Produces:**

```ts
export interface GeometryFix { id: string; kind: 'add' | 'remove'; slot: Slot | null; polygons: Polygon[]; label: string }
export function proposeFix(issue: Issue, regions: ColorRegion[], project: Project): GeometryFix | null
export function applyFixes(regions: ColorRegion[], fixes: GeometryFix[], baseSlot: Slot): ColorRegion[]
```

- `thin` → `add` no slot da issue: `offset(peça, (minLine − largura)/2 + 0,02)`, recortado ao outline.
- `island` → `remove` da ilha; a área volta para a base.
- `gap` → `remove` das artes vizinhas: `offset(peça, (minGap − largura)/2 + 0,02)`, aplicado como `remove` em todas as regiões de arte; a área vai para a base.
- `applyFixes`:
  - `add` une a área ao slot e subtrai de todas as outras regiões;
  - `remove` subtrai a área do slot (ou de todas as artes, se `slot` for null) e une à região base de altura 0 (ou à base do nivelado).

- [ ] Testes:
  - aplicar a correção de `thin` faz `detectIssues` não achar mais aquele traço;
  - correção de ilha remove a ilha;
  - correção de vão remove o vão;
  - `fixes keep regions tiling` (soma das áreas = área do outline e interseção entre slots ≈ 0);
  - `fixes survive without elements`.
- [ ] RED → GREEN → commit `feat: correções de geometria`.

### Task 3: Sugestões de parâmetro

**Files:** Create `src/printability/suggest.ts`. Test `tests/suggest.test.ts`.

**Produces:**

```ts
export interface Suggestion { id: 'nozzle' | 'scale'; label: string; apply: (p: Project) => void; remaining: number }
export function suggestParameters(project: Project, build: (p: Project) => ColorRegion[]): Suggestion[]
export function scaleProject(project: Project, factor: number): void
```

- **Bico:** testa os bicos menores que o atual, do maior para o menor, e sugere o primeiro com 0 problemas. Exemplo de label: "Trocar para bico 0.2 mm (camada 0.10 mm)". Se nenhum zerar, sugere o que deixa menos problemas, desde que reduza.
- **Tamanho:** testa fatores de 1,1 a 3,0 (passo 0,1) e escolhe o primeiro com 0 problemas. Só sugere se a peça couber em 256 mm. Exemplo de label: "Aumentar a plaquinha em 30%".
- `scaleProject` escala a largura, a altura, o raio e a margem da placa, e o tamanho e a posição de todos os elementos. As correções salvas são descartadas.

- [ ] Testes:
  - texto pequeno com bico 0,8 → sugestão de bico menor, com `remaining` 0;
  - sugestão de escala resolve;
  - `scale suggestion respects the bed`;
  - sem problemas → `[]`.
- [ ] RED → GREEN → commit `feat: sugestões de bico e tamanho`.

### Task 4: Interface e marcadores no preview

**Files:**
- Modify `src/ui/main.ts`, `src/ui/preview.ts` (parâmetro `markers`), `index.html` e `style.css`;
- Test `tests/e2e/printability.spec.ts`.

**Interface:**
- Seção **"Imprimibilidade"**:
  - resumo "Tudo imprimível com o bico X mm." ou "N pontos com problema";
  - lista de problemas, cada um com o texto e os botões "Mostrar" e "Corrigir":
    - "Traço fino (0,3 mm) no Slot 2";
    - "Ilha minúscula (0,1 mm²) no Slot 3";
    - "Vão estreito (0,2 mm)";
  - bloco **"Sugestões"**, com botão "Aplicar" em cada uma;
  - **"Correções aplicadas: N"** com o botão "Desfazer correções".
- "Corrigir" mostra a prévia da peça corrigida:
  - a barra de prévia tem "Antes" / "Depois", "Aplicar" e "Recusar";
  - nesse estado a exportação fica desabilitada.
- **Preview:** um marcador vermelho (esfera de 0,6 mm + anel) em cada problema, na face visível. "Mostrar" pisca o marcador e centraliza a câmera nele.
- Problemas **não bloqueiam** a exportação (o usuário decide).

- [ ] Teste e2e:
  - texto "Oi" com tamanho 2 mm e bico 0.8 → aparece "Traço fino";
  - "Aplicar" na sugestão de bico → o bico vira 0.2 ou 0.4 e o resumo diz "Tudo imprimível";
  - texto com tamanho 2 mm → "Corrigir" → "Aplicar" → a contagem de correções vira 1.
- [ ] RED → GREEN (`npm test`, `npm run build`, `npm run e2e`) → commit `feat: painel de imprimibilidade com correções`.
