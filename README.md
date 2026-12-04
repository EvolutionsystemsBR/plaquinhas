# Plaquinhas

App local, num único arquivo HTML, para desenhar plaquinhas multicoloridas (até 4 cores, AMS lite) para a **Bambu Lab A1**. Ele exporta um `.3mf` pronto para o Bambu Studio ou o OrcaSlicer.

## Como usar

1. Gere o app com `npm install` e depois `npm run build`.
2. Abra `dist/index.html` direto no navegador. Não precisa de servidor.
3. Monte a plaquinha:
   - formato: retangular, circular ou contorno;
   - textos, imagens (PNG/JPG/SVG) e ícones;
   - cor de cada slot do AMS.
4. Confira a seção **Imprimibilidade**: corrija os pontos marcados ou aplique uma sugestão (bico menor ou plaquinha maior).
5. Escolha o slicer (Bambu Studio ou OrcaSlicer) e clique em **Exportar .3mf**.
6. Use **Salvar projeto** para gravar um `.plaquinha.json`. Salve numa pasta sincronizada pelo Google Drive para computador para abrir o projeto em outra máquina. As fontes enviadas vão dentro do arquivo.

## Desenvolvimento

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento (Vite) |
| `npm test` | testes de unidade (Vitest) |
| `npm run build` | gera `dist/index.html` (arquivo único) |
| `npm run e2e` | testes de ponta a ponta no HTML gerado (Playwright) |

Documentação:
- desenho: `docs/superpowers/specs/2026-12-03-plaquinhas-design.md`;
- planos de cada fase: `docs/superpowers/plans/`.

## Licenças de terceiros

- Fontes: OFL (`src/fonts/licenses/`).
- Ícones: Phosphor, MIT (`src/icons/licenses/`).
