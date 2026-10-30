# Laudos MMG

Montador de laudos de mamografia num **único arquivo offline** (`index.html`), mesmo estilo e fluxo do Laudos RX.
Nenhum dado de paciente; tudo roda no navegador. Nada publicado.

## Perfis
- **BI-RADS® v2025**: abre no laudo normal (densidade B, mamografia digital, com Comparação e Técnica). 8 laudos-base, achados por mama, conclusão por mama + avaliação global.
- **SISCAN**: **máscara única** SISMAMA (abre no normal B2 densa), sem lista de máscaras. Cada mama tem seu bloco (pele, tipo de mama, achados, linfonodos axilares, achados benignos + BI-RADS 1); vários achados por mama (+ Nódulo, + Microcalcificações, + Assimetria focal, + Distorção, + Dilatação ductal), entram na ordem clínica, cada um com seus campos e ✕. As 18 máscaras OneLaudos são reproduzidas só com cliques a partir da máscara única (receitas em `tools/build.py`, provadas em `tools/validate.js`).
- **Nódulo único com contorno na linha** (dois perfis): um só botão **Nódulo**; o contorno se escolhe no seletor da própria linha e a frase e a categoria automática se atualizam ao vivo (cada troca é um passo de Desfazer). SISCAN: Contorno regular (padrão) / lobulado / irregular / espiculado. BI-RADS: Forma (oval, lobulado, redondo, irregular) + Margem (circunscritas, obscurecidas, indistintas, espiculadas) + Densidade; padrão = oval circunscrito isodenso. As máscaras b4 são reproduzidas com Nódulo + contorno irregular.
- **Lateralidade por achado** (BI-RADS e SISCAN): cada achado inserido tem seu seletor **D / E / Bil**. Ao trocar, o achado muda de mama no laudo (Bil = nas duas mamas no SISCAN; “em ambas as mamas” na frase BI-RADS) e a categoria automática por mama se recalcula. O lado do topo vale só para novos achados; em exame unilateral o lado não radiografado fica desabilitado.

## Regras
- Achado substitui a frase normal no mesmo lugar; campos (mm, hora, quadrante, distância do mamilo) preenchem a frase ao vivo.
- **Categoria automática por mama** (dois perfis): cada mama recebe sozinha a categoria (e a recomendação) dos achados, pelo mapa das máscaras (SISCAN: sem achados → 2 se houver benignos, senão 1; nódulo regular/lobulado → 0; nódulo irregular/espiculado → 4; micro arredondadas/puntiformes → 3 (+ magnificação), irregulares/ramificadas → 4; assimetria focal, dilatação ductal → 0; distorção → 4) e, no BI-RADS v2025, pela regra de cada achado (ex.: benignos → 2, pleomórficas → 4B, lineares/segmentar → 4C; nódulo oval/redondo/lobulado circunscrito ou obscurecido → 0, margem indistinta ou forma irregular → 4B, margem espiculada → 4C, irregular + espiculado → 5; prévios necessários → 0). Vários achados: vale a mais grave, na hierarquia ACR (1 < 2 < 3 < 6 < 0 < 4 < 4A < 4B < 4C < 5). Recalcula ao inserir, remover, editar campo ou mudar o lado.
- **Trava manual**: clicar numa categoria (ou editar a linha de classificação no texto) fixa aquela mama (indicador "manual"; achados novos não a alteram; aviso "automática seria X" se divergir). **↺ automático** (por mama) ou **↺ Todas ao automático** (Alt+S) devolvem ao automático. Desfazer cobre tudo.
- SISCAN: "Obs" de ultrassonografia entra automaticamente se alguma mama for densa (Predominantemente densa / Densa) e sai se nenhuma for; botão **BI-RADS 1** remove os achados benignos e ajusta categoria/recomendação.
- Copiar (RIS Mobilemed) com limpeza de espaços; Desfazer (Alt+Z); Resetar (Alt+R); edição manual preservada.

## Enviar ao RIS (extensão do Chrome)
- `extensao/`: extensão privada **Laudos → RIS** (Manifest V3; instalar com “Carregar sem compactação”, ver `extensao/LEIAME.md`; zip em `extensao/laudos-ris-extensao.zip`).
- Com a extensão instalada, aparece **Enviar ao RIS** ao lado de Copiar (atalho **Alt+Shift+L**). Ele manda o mesmo texto do Copiar para o campo do laudo na aba do Mobilemed (`*.mobilemed.com.br`) e também copia para a área de transferência. Sem a extensão o botão fica oculto. Nada é guardado.

## Estrutura
- `tools/template.html`: HTML/CSS/JS. `tools/build.py`: dados + gera `index.html`, `tools/expected_siscan.json`, `source/corrections-applied.json`.
- `tools/validate.js`: testes jsdom (`node tools/validate.js`).
- `fonte/`: máscaras OneLaudos, pesquisa BI-RADS v2025/SISCAN, proposta de perfis, PDFs de referência.
- `screenshots/`: capturas dos dois perfis.

## Pendências
- Faixa etária de rastreamento 50–69 vs 50–74 (não usada no texto ainda).
- "Fez ultrassonografia?" nas máscaras b4: mantido como na máscara.
- Redações próprias (marcadas "rascunho"/"proposta" no title dos botões) para revisão: distorção, linfonodos, categorias 1/5/6, frases BI-RADS em português (tradução não oficial).
