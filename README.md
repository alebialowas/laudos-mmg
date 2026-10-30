# Laudos MMG

Montador de laudos de mamografia num **único arquivo offline** (`index.html`), mesmo estilo e fluxo do Laudos RX.
Nenhum dado de paciente; tudo roda no navegador. Nada publicado.

## Perfis
- **BI-RADS® v2025**: abre no laudo normal (densidade B, mamografia digital, com Comparação e Técnica). 8 laudos-base, achados por mama, conclusão por mama + avaliação global.
- **SISCAN**: **máscara única** SISMAMA (abre no normal B2 densa), sem lista de máscaras. Cada mama tem seu bloco (pele, tipo de mama, achados, linfonodos axilares, achados benignos + BI-RADS 1); vários achados por mama (+ Nódulo, + Nódulo irregular, + Microcalcificações, + Assimetria focal/difusa, + Área densa, + Distorção, + Dilatação ductal), entram na ordem clínica, cada um com seus campos e ✕. As 18 máscaras OneLaudos são reproduzidas só com cliques a partir da máscara única (receitas em `tools/build.py`, provadas em `tools/validate.js`).
- **Lateralidade por achado** (BI-RADS e SISCAN): cada achado inserido tem seu seletor **D / E / Bil**. Ao trocar, o achado muda de mama no laudo (Bil = nas duas mamas no SISCAN; “em ambas as mamas” na frase BI-RADS) e a sugestão de categoria por mama se recalcula. O lado do topo vale só para novos achados; em exame unilateral o lado não radiografado fica desabilitado.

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
