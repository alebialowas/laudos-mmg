# Laudos MMG

Montador de laudos de mamografia num **único arquivo offline** (`index.html`), mesmo estilo e fluxo do Laudos RX.
Nenhum dado de paciente; tudo roda no navegador. Nada publicado.

## Perfis
- **BI-RADS® v2025**: abre no laudo normal (densidade B, mamografia digital, com Comparação e Técnica). 8 laudos-base, achados por mama, conclusão por mama + avaliação global.
- **SISCAN**: abre na máscara **B2 densa**. As 18 máscaras OneLaudos são reproduzidas como *base + botões* (receitas em `tools/build.py`).

## Regras
- Achado substitui a frase normal no mesmo lugar; campos (mm, hora, quadrante, distância do mamilo) preenchem a frase ao vivo.
- Achado **sugere** categoria (★ + "Aplicar sugestão"); nunca troca sozinho.
- SISCAN: "Obs" de ultrassonografia entra automaticamente se alguma mama for densa (Predominantemente densa / Densa) e sai se nenhuma for; botão **BI-RADS 1** remove os achados benignos e ajusta categoria/recomendação.
- Copiar (RIS Mobilemed) com limpeza de espaços; Desfazer (Alt+Z); Resetar (Alt+R); edição manual preservada.

## Estrutura
- `tools/template.html`: HTML/CSS/JS. `tools/build.py`: dados + gera `index.html`, `tools/expected_siscan.json`, `source/corrections-applied.json`.
- `tools/validate.js`: testes jsdom (`node tools/validate.js`).
- `fonte/`: máscaras OneLaudos, pesquisa BI-RADS v2025/SISCAN, proposta de perfis, PDFs de referência.
- `screenshots/`: capturas dos dois perfis.

## Pendências
- Faixa etária de rastreamento 50–69 vs 50–74 (não usada no texto ainda).
- "Fez ultrassonografia?" nas máscaras b4: mantido como na máscara.
- Redações próprias (marcadas "rascunho"/"proposta" no title dos botões) para revisão: área densa, distorção, linfonodos, categorias 1/5/6, frases BI-RADS em português (tradução não oficial).
