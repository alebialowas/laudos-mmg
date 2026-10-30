# Laudos → RIS (extensão privada do Chrome)

Envia o texto do laudo do **Laudos MMG** (https://laudos-mmg-online.vercel.app) direto para o **campo do laudo do RIS** (Mobilemed / OneLaudos ou outro) aberto em outra aba do Chrome. Uso pessoal — não está (e não deve ser publicada) na Chrome Web Store.

## Instalar
1. Descompacte `laudos-ris-extensao.zip` numa pasta fixa (ex.: `Documentos\laudos-ris-extensao`). Não apague a pasta depois: o Chrome carrega a extensão dali.
2. Abra `chrome://extensions`.
3. Ligue **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e escolha a pasta descompactada (a que contém `manifest.json`).
5. Recarregue as abas do Laudos MMG e do RIS que já estavam abertas (F5).

Para atualizar: substitua os arquivos da pasta e clique em **↻ Recarregar** no cartão da extensão em `chrome://extensions`.

> **Computadores corporativos/da clínica** podem bloquear o Modo do desenvolvedor ou extensões fora da Web Store (política do administrador). Nesse caso a extensão não instala ou é desativada ao reiniciar o Chrome; continue usando o botão **Copiar** + Ctrl+V, ou peça liberação à TI.

## Usar
1. Abra o RIS (ex.: `https://onelaudos.mobilemed.com.br`) e o exame; **clique no campo do laudo** onde o texto deve entrar.
2. No Laudos MMG monte o laudo e clique **Enviar ao RIS** (aparece ao lado de *Copiar laudo* só quando a extensão está instalada) ou use **Alt+Shift+L**.
3. A extensão vai para a aba do RIS usada mais recentemente, foca a aba e insere o texto no campo clicado (na posição do cursor). Se você não clicou em nenhum campo, usa o maior campo de texto visível da página.
4. O texto **sempre** vai também para a área de transferência: se algo falhar, é só Ctrl+V no RIS.

Mensagens:
- **Enviado ao Mobilemed** — pronto, confira o texto no RIS.
- **Nenhuma aba do RIS aberta — copiado para a área de transferência** — abra o RIS (ou adicione o endereço nas opções).
- **Campo do laudo não encontrado — clique no campo do laudo no RIS e tente de novo (texto copiado)**.

O atalho **Alt+Shift+L** funciona em qualquer aba (inclusive com o RIS na frente): ele pega o laudo da aba do Laudos MMG. Para trocar o atalho: `chrome://extensions/shortcuts`.

## Opções
Clique no ícone da extensão (ou *Detalhes → Opções da extensão*):
- **Endereços do RIS**: padrão `https://*.mobilemed.com.br/*`. Para outro RIS, adicione o endereço (ex.: `https://ris.minhaclinica.com.br/*`); o Chrome pede permissão para aquele site. Recarregue a aba do RIS depois.
- **Inserir na posição do cursor** (padrão) ou **Substituir todo o conteúdo do campo**.
- **Focar a aba do RIS após enviar** (ligado por padrão).

## Privacidade
Nada é guardado nem enviado para a internet: o texto passa da aba do Laudos MMG para a aba do RIS dentro do seu Chrome, no momento do clique. A extensão só guarda as opções acima (endereços, modo, foco). Permissões: `scripting`, `tabs`, `storage`, `clipboardWrite`, `offscreen` (para copiar como reserva) e acesso só ao Laudos MMG e a `*.mobilemed.com.br` (outros sites só se você adicionar).

## Limitações
- O editor do laudo dentro do Mobilemed logado não foi testado. Pelo código público do OneLaudos, ele é **TinyMCE 5.6.2** (AngularJS, `ui-tinymce`, plugin `paste`). A extensão usa a própria API do TinyMCE (o mesmo caminho de um Ctrl+V de texto) e avisa o editor da mudança. Isso foi testado com o mesmo TinyMCE 5.6.2 numa página de teste, não no Mobilemed de verdade. Outros campos usam inserção genérica (textarea, `contenteditable`, iframe, CKEditor 4). **Confira o texto no RIS antes de assinar.** Se não entrar ou entrar sem as quebras de linha, use Ctrl+V (o texto já está copiado) e avise.
- Editores dentro de iframe de **outro domínio** só funcionam se esse domínio também estiver na lista de endereços do RIS.
- Campos dentro de Shadow DOM fechado não são alcançados.

## Testes (desenvolvimento; não vão no zip)
`extensao/teste/`: RIS falso (textarea, contenteditable, iframe estilo CKEditor, editor rico, iframe de outra origem, TinyMCE 5.6.2, CKEditor 4).
- `node extensao/teste/e2e.js`: Chrome headless com uma cópia da extensão apontando para localhost.
- `LOCAL=1 node extensao/teste/e2e-prod.js`: manifest distribuído, com o Laudos na URL de produção e um RIS falso em `teste.mobilemed.com.br` (requisições interceptadas). Sem `LOCAL=1`, usa o site ao vivo.
- Precisa de `google-chrome` e `playwright-core`, mais TinyMCE/CKEditor 4 via `npm pack tinymce@5.6.2` / `ckeditor4@4.22.1` (`TINYMCE_DIR`, `CKEDITOR4_DIR`).
