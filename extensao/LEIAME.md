# Laudos → RIS (extensão privada do Chrome)

Envia o texto do laudo do **Laudos MMG** (https://laudos-mmg-online.vercel.app) direto para o **campo do laudo do RIS** (Mobilemed / OneLaudos ou outro) aberto em outra aba do Chrome. Uso pessoal — não está (e não deve ser publicada) na Chrome Web Store.

## Instalar
1. Descompacte `laudos-ris-extensao.zip` numa pasta fixa (ex.: `Documentos\laudos-ris-extensao`). Não apague a pasta depois: o Chrome carrega a extensão dali.
2. Abra `chrome://extensions`.
3. Ligue **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e escolha a pasta descompactada (a que contém `manifest.json`).
5. Recarregue as abas do Laudos MMG e do RIS que já estavam abertas (F5).

Para atualizar (ex.: 1.0 → 1.1.0): descompacte o zip novo **na mesma pasta**, substituindo os arquivos (ou apague a pasta antiga e use a nova no mesmo lugar). Depois, em `chrome://extensions`, clique em **↻ Recarregar** no cartão *Laudos → RIS* e confira se a versão mostrada é a nova. Por fim, recarregue (F5) as abas do RIS e do Laudos MMG.

> **Computadores corporativos/da clínica** podem bloquear o Modo do desenvolvedor ou extensões fora da Web Store (política do administrador). Nesse caso a extensão não instala ou é desativada ao reiniciar o Chrome; continue usando o botão **Copiar** + Ctrl+V, ou peça liberação à TI.

## Usar
1. Abra o RIS (ex.: `https://onelaudos.mobilemed.com.br`) e o exame; **clique no campo do laudo** onde o texto deve entrar.
2. No Laudos MMG monte o laudo e clique **Enviar ao RIS** (aparece ao lado de *Copiar laudo* só quando a extensão está instalada) ou use **Alt+Shift+L**.
3. A extensão vai para a aba do RIS usada mais recentemente, foca a aba e insere o texto no campo clicado (na posição do cursor). Se você não clicou em nenhum campo, usa o maior campo de texto visível da página.
4. O texto **sempre** vai também para a área de transferência: se algo falhar, é só Ctrl+V no RIS.

Mensagens:
- **Enviado ao Mobilemed** — pronto, confira o texto no RIS.
- **Nenhuma aba do RIS aberta — copiado para a área de transferência** — abra o RIS (ou adicione o endereço nas opções).
- **O editor do Mobilemed não manteve as quebras de linha — nada foi inserido (texto copiado)** — a extensão testou todas as formas de inserir e o editor juntou as linhas; ela desfaz e não insere texto embolado. Use Ctrl+V e mande o *Diagnóstico do campo* (abaixo).
- **Campo do laudo não encontrado — clique no campo do laudo no RIS e tente de novo (texto copiado)**.

O atalho **Alt+Shift+L** funciona em qualquer aba (inclusive com o RIS na frente): ele pega o laudo da aba do Laudos MMG. Para trocar o atalho: `chrome://extensions/shortcuts`.

## Opções
Clique no ícone da extensão (ou *Detalhes → Opções da extensão*):
- **Endereços do RIS**: padrão `https://*.mobilemed.com.br/*`. Para outro RIS, adicione o endereço (ex.: `https://ris.minhaclinica.com.br/*`); o Chrome pede permissão para aquele site. Recarregue a aba do RIS depois.
- **Inserir na posição do cursor** (padrão) ou **Substituir todo o conteúdo do campo**.
- **Focar a aba do RIS após enviar** (ligado por padrão).
- **Formato da quebra de linha**: **parágrafos (`<p>`)** (padrão, cada linha vira um parágrafo; linha vazia vira parágrafo vazio) ou **quebras (`<br>`)**. Se o formato escolhido não mantiver as quebras, a extensão tenta o outro sozinha.
- **Diagnóstico do campo**: com a aba do RIS aberta no exame (clique no campo do laudo antes), clique **Diagnosticar a aba do RIS** e depois **Copiar**. O relatório mostra só a estrutura: qual editor (versão do TinyMCE, ids, plugins, `forced_root_block`, configurações de colagem; CKEditor; ou tag/`contenteditable`/iframes), a origem do frame, a estratégia que a extensão vai usar e o resultado do último envio (estratégias tentadas, número de linhas). **Não inclui texto do laudo nem dados do paciente.**

## Privacidade
Nada é guardado nem enviado para a internet: o texto passa da aba do Laudos MMG para a aba do RIS dentro do seu Chrome, no momento do clique. A extensão só guarda as opções acima (endereços, modo, foco). Permissões: `scripting`, `tabs`, `storage`, `clipboardWrite`, `offscreen` (para copiar como reserva) e acesso só ao Laudos MMG e a `*.mobilemed.com.br` (outros sites só se você adicionar).

## Limitações
- Pelo código público do OneLaudos, o editor do laudo é **TinyMCE 5.6.2** (AngularJS, `ui-tinymce`, plugins `paste`/`fullpage`, com tratamento próprio de colagem que pode achatar parágrafos). Desde a 1.1.0 a extensão **não usa mais o caminho de colagem**: converte o texto em HTML (`<p>` ou `<br>`), insere com `insertContent`/`setContent` do TinyMCE no mundo da página, **confere se cada linha ficou numa linha do editor** e, se não ficou, desfaz e tenta a próxima forma. Depois avisa o editor (`change`) para o AngularJS salvar. Testado com TinyMCE 5.6.2 e 6.8.5 em páginas de teste que imitam o OneLaudos e configurações que costumam perder quebras (`paste_as_text`, `forced_root_block` `div`/`false`), não no Mobilemed de verdade. **Confira o texto no RIS antes de assinar.**
- Editores dentro de iframe de **outro domínio** só funcionam se esse domínio também estiver na lista de endereços do RIS.
- Campos dentro de Shadow DOM fechado não são alcançados.

## Testes (desenvolvimento; não vão no zip)
`extensao/teste/`: RIS falso (textarea, contenteditable, iframe estilo CKEditor, editor rico, iframe de outra origem, TinyMCE 5.6.2 e 6 em várias configurações, editores que tiram `<p>`/`<br>`, CKEditor 4).
- `node extensao/teste/e2e.js`: Chrome headless com uma cópia da extensão apontando para localhost.
- `LOCAL=1 node extensao/teste/e2e-prod.js`: manifest distribuído, com o Laudos na URL de produção e um RIS falso em `teste.mobilemed.com.br` (requisições interceptadas). Sem `LOCAL=1`, usa o site ao vivo.
- Precisa de `google-chrome` e `playwright-core`, mais TinyMCE/CKEditor 4 via `npm pack tinymce@5.6.2` / `tinymce@6.8.5` (`TINYMCE6_DIR`) / `ckeditor4@4.22.1` (`TINYMCE_DIR`, `CKEDITOR4_DIR`).
