# Fase 4: exportação OrcaSlicer e arquivo de projeto — plano de implementação

> **Para agentes:** sub-skill obrigatória: superpowers:executing-plans. Passos com checkbox (`- [ ]`).

**Objetivo:** escolher na hora da exportação entre Bambu Studio e OrcaSlicer, e salvar/abrir o projeto em `.plaquinha.json`.

**Arquitetura:**
- `src/export/bambu3mf.ts` ganha o parâmetro `target`: muda só os metadados de aplicativo e versão. Malhas, partes e presets são os mesmos, porque o OrcaSlicer usa os mesmos presets BBL e lê o formato de projeto do Bambu.
- O novo `src/project/file.ts` serializa e valida o arquivo de projeto, que é um JSON com as fontes enviadas embutidas em base64.
- A UI ganha a escolha do slicer e os botões Salvar e Abrir.

**Stack:** TypeScript, Vitest, Playwright, fflate.

**Spec:** `docs/superpowers/specs/2026-12-03-plaquinhas-design.md` (Q15/Q16/Q17 e a Fase 4).

## Restrições globais

- Sem servidor nem API do Google: o arquivo é baixado ou salvo pelo navegador numa pasta que o Google Drive para computador sincroniza.
- Textos da interface em pt-BR.
- Funciona via `file://`.

## Foco de revisão

1. **Arquivo inválido ou de outro app:** mostra uma mensagem e não altera o projeto aberto. Teste na Task 2 (`rejects foreign files`).
2. **Projeto com fonte enviada (.ttf):** reabrir em outro computador mantém a fonte. Teste na Task 2 (`round-trips uploaded fonts`).
3. **Fonte enviada ausente no arquivo:** o texto cai na fonte padrão com aviso, sem travar. Teste na Task 2 (`missing uploaded font falls back`).
4. **Arquivo de versão futura:** é recusado com uma mensagem clara. Teste na Task 2 (`rejects newer versions`).
5. **Arquivo antigo sem campos novos** (`marginMm`, `fixes`): é completado com os padrões. Teste na Task 2 (`fills missing fields with defaults`).

---

### Task 1: variante OrcaSlicer do .3mf

**Arquivos:** `src/export/bambu3mf.ts`, `tests/bambu3mf.test.ts`

**Interfaces:**
- Produz:
  - `type SlicerTarget = 'bambu' | 'orca'`;
  - `export3mf(project, solids, target: SlicerTarget): Uint8Array`;
  - `exportBambu3mf(project, solids)` continua existindo e equivale a `export3mf(..., 'bambu')`.

- [ ] Testes:
  - `orca variant identifies OrcaSlicer`: `Application` começa com `OrcaSlicer-`, existe `<metadata name="OrcaSlicer">` e as presets são as mesmas da variante Bambu.
  - `bambu variant unchanged`: `Application` começa com `BambuStudio-` e não há a tag OrcaSlicer.
- [ ] Implementar. A variante OrcaSlicer usa `OrcaSlicer-2.3.1`, a tag `OrcaSlicer` = `2.3.1` e, no `project_settings`, `version` = `2.3.1`.
- [ ] Commit: `feat: exportação .3mf para OrcaSlicer`.

### Task 2: arquivo de projeto `.plaquinha.json`

**Arquivos:** `src/project/file.ts`, `tests/projectFile.test.ts`

**Interfaces:**
- Produz:
  - `interface StoredFont { id: string; label: string; data: ArrayBuffer }`;
  - `serializeProject(project: Project, fonts: StoredFont[]): string`. Grava `{format:'plaquinha', version:1, savedAt, project, fonts:[{id,label,base64}]}` e embute só as fontes `upload:` usadas por textos;
  - `parseProjectFile(text: string): { project: Project; fonts: StoredFont[]; warnings: string[] }`. Erros lançam `ProjectFileError` com mensagem em pt-BR;
  - `projectFileName(date: Date): string` → `plaquinha-AAAA-MM-DD.plaquinha.json`.
- [ ] Testes: `round-trips a project`, `round-trips uploaded fonts`, `rejects foreign files`, `rejects newer versions`, `fills missing fields with defaults`, `missing uploaded font falls back`.
- [ ] Implementar.
- [ ] Commit: `feat: arquivo de projeto .plaquinha.json`.

### Task 3: interface

**Arquivos:** `index.html`, `src/ui/main.ts`, `src/ui/style.css`, `tests/e2e/project.spec.ts`

- [ ] Grupo de rádio "Slicer" no rodapé (Bambu Studio / OrcaSlicer):
  - o rótulo do botão de exportar muda;
  - a escolha fica no `localStorage`.
- [ ] Seção "Projeto" no topo do painel com os botões "Salvar projeto" e "Abrir projeto":
  - salvar usa `showSaveFilePicker` quando existir e, senão, baixa o arquivo;
  - abrir usa um input de arquivo.
- [ ] Ao abrir:
  - registra as fontes do arquivo;
  - troca o projeto inteiro;
  - sincroniza todos os campos e recalcula;
  - em caso de erro, mostra a mensagem e não muda nada.
- [ ] E2E `salva e reabre projeto; exporta para OrcaSlicer`: muda o texto, salva, recarrega a página, abre o arquivo salvo, confere o texto e exporta na variante OrcaSlicer.
- [ ] Commit: `feat: salvar/abrir projeto e escolher slicer`.
