// Laudos → RIS — service worker.
// Recebe o texto do Laudos MMG, acha a aba do RIS mais recente, foca e insere o texto no campo do laudo.
// Sempre copia o texto para a área de transferência também (documento offscreen). Nada é guardado.
'use strict';

const MAN = chrome.runtime.getManifest();
const csMatches = file => (MAN.content_scripts || []).filter(c => c.js.includes(file)).flatMap(c => c.matches);
const LAUDOS_MATCHES = csMatches('laudos.js');           // site do Laudos MMG
const RIS_PADRAO = csMatches('ris.js');                  // https://*.mobilemed.com.br/*
const PADRAO = {padroes: RIS_PADRAO, modo: 'cursor', focar: true, formato: 'p'};
const DYN_ID = 'laudos-ris-extra';

async function cfg(){
  const c = await chrome.storage.sync.get(PADRAO);
  if (!Array.isArray(c.padroes) || !c.padroes.length) c.padroes = RIS_PADRAO;
  if (c.formato !== 'br') c.formato = 'p';
  return c;
}

/* ---------- área de transferência (offscreen) ---------- */
let creating = null;
async function copiar(texto){
  try {
    if (!(await chrome.offscreen.hasDocument())){
      creating = creating || chrome.offscreen.createDocument({url: 'offscreen.html', reasons: ['CLIPBOARD'], justification: 'Copiar o laudo para a área de transferência como reserva'});
      await creating; creating = null;
    }
    const r = await chrome.runtime.sendMessage({alvo: 'offscreen', type: 'COPIAR', texto});
    return !!(r && r.ok);
  } catch (e){ creating = null; return false; }
}

/* ---------- abas do RIS ---------- */
function nomeRis(url){
  try { const h = new URL(url).hostname; return /(^|\.)mobilemed\.com\.br$/.test(h) ? 'Mobilemed' : 'RIS (' + h + ')'; } catch (e){ return 'RIS'; }
}
async function abasRis(padroes, excluir){
  let tabs = [];
  try { tabs = await chrome.tabs.query({url: padroes}); } catch (e){
    for (const p of padroes){ try { tabs.push(...await chrome.tabs.query({url: p})); } catch (x){} } // padrão inválido não derruba os outros
  }
  const seen = new Set();
  return tabs.filter(t => t.id !== excluir && !seen.has(t.id) && seen.add(t.id) && !t.discarded)
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
}
async function garantirScript(tabId){
  try { await chrome.scripting.executeScript({target: {tabId, allFrames: true}, files: ['ris.js']}); } catch (e){}
}
async function sondar(tabId){
  const res = await chrome.scripting.executeScript({target: {tabId, allFrames: true}, func: () => window.__laudosRis ? window.__laudosRis.probe() : null});
  return res.filter(r => r && r.result).map(r => Object.assign({frameId: r.frameId}, r.result));
}
// frame com o campo focado por último; sem nenhum, a frame com o maior campo editável
function escolherFrame(frames){
  const comFoco = frames.filter(f => f.lastTs > 0).sort((a, b) => b.lastTs - a.lastTs);
  if (comFoco.length) return comFoco[0];
  const ativos = frames.filter(f => f.ativo);
  if (ativos.length) return ativos[0];
  const big = frames.filter(f => f.maior > 0).sort((a, b) => b.maior - a.maior);
  return big[0] || null;
}

async function enviar(texto, origemTabId){
  const c = await cfg();
  const copiado = await copiar(texto);
  const sufixoCopia = copiado ? 'copiado para a área de transferência' : 'copie com o botão Copiar';
  const tabs = await abasRis(c.padroes, origemTabId);
  if (!tabs.length) return {ok: false, status: 'sem-aba', copiado, msg: 'Nenhuma aba do RIS aberta — ' + sufixoCopia};
  let ultimaFalha = null;
  for (const tab of tabs.slice(0, 3)){
    try {
      await garantirScript(tab.id);
      const frames = await sondar(tab.id);
      const f = escolherFrame(frames);
      if (!f){ ultimaFalha = {tab, motivo: 'sem-campo'}; continue; }
      if (c.focar){
        try { await chrome.windows.update(tab.windowId, {focused: true}); } catch (e){}
        try { await chrome.tabs.update(tab.id, {active: true}); } catch (e){}
        await new Promise(r => setTimeout(r, 120));
      }
      const alvo = {tabId: tab.id, frameIds: [f.frameId]};
      const [mk] = await chrome.scripting.executeScript({target: alvo, func: () => window.__laudosRis.marcar()});
      if (!mk || !mk.result || !mk.result.ok){ ultimaFalha = {tab, motivo: 'sem-campo'}; continue; }
      let out = null, api = null;
      const tentativas = [];
      if (mk.result.rico){
        // editor rico conhecido (TinyMCE do Mobilemed/OneLaudos, CKEditor): usar a API dele no mundo da PÁGINA (window.tinymce
        // não existe no mundo isolado), com HTML explícito (<p> por linha ou <br>) e conferindo as quebras antes de dar como certo
        try { const [r] = await chrome.scripting.executeScript({target: alvo, world: 'MAIN', func: inserirViaEditor, args: [texto, c.modo, c.formato]}); api = r && r.result; } catch (e){ api = {ok: false, erro: String(e && e.message || e)}; }
        if (api && api.tentativas) tentativas.push(...api.tentativas.map(t => Object.assign({via: api.editor}, t)));
        if (api && api.ok) out = {ok: true, campo: mk.result.campo, metodo: api.metodo};
      }
      if (!out){
        const [r] = await chrome.scripting.executeScript({target: alvo, func: (t, m, f) => window.__laudosRis.insert(t, m, f), args: [texto, c.modo, c.formato]});
        out = r && r.result;
        if (out && out.tentativas) tentativas.push(...out.tentativas.map(t => Object.assign({via: 'dom'}, t)));
        // inserido pelo DOM dentro de um editor conhecido: avisar o editor (undo, dirty, change) para o modelo da página atualizar
        if (out && out.ok && api && api.editor){ try { await chrome.scripting.executeScript({target: alvo, world: 'MAIN', func: avisarEditor}); } catch (e){} }
      }
      try { await chrome.scripting.executeScript({target: alvo, func: () => document.querySelectorAll('[data-laudos-ris-alvo]').forEach(n => n.removeAttribute('data-laudos-ris-alvo'))}); } catch (e){}
      registrar({ok: !!(out && out.ok), host: hostDe(tab.url), campo: mk.result.campo, via: mk.result.via, editor: api && api.editor || null, metodo: out && out.metodo || null, formato: c.formato, modo: c.modo, linhas: texto.split('\n').length, tentativas});
      if (out && out.ok){
        return {ok: true, status: 'enviado', copiado, campo: out.campo, metodo: out.metodo, tabId: tab.id, msg: 'Enviado ao ' + nomeRis(tab.url)};
      }
      if (out && out.motivo === 'quebras'){
        return {ok: false, status: 'sem-quebras', copiado, tabId: tab.id, tentativas,
          msg: 'O editor do ' + nomeRis(tab.url) + ' não manteve as quebras de linha — nada foi inserido (texto ' + (copiado ? 'copiado' : 'não copiado') + '). Veja Opções da extensão → Diagnóstico do campo'};
      }
      ultimaFalha = {tab, motivo: (out && out.motivo) || 'falhou', erro: out && out.erro};
      break; // achou a aba certa mas o campo recusou: não tentar outras abas
    } catch (e){ ultimaFalha = {tab, motivo: 'erro', erro: String(e && e.message || e)}; }
  }
  return {ok: false, status: 'sem-campo', copiado, erro: ultimaFalha && ultimaFalha.erro,
    msg: 'Campo do laudo não encontrado — clique no campo do laudo no RIS e tente de novo (texto ' + (copiado ? 'copiado' : 'não copiado') + ')'};
}

// Roda no mundo da PÁGINA do RIS (world: 'MAIN'): só usa APIs públicas do editor. Autocontida (é serializada pelo Chrome).
// Retorna null se o campo marcado não é de um editor conhecido. Cada estratégia é conferida (as linhas do texto têm de aparecer
// como linhas separadas no editor); se perdeu as quebras, é desfeita e tenta a próxima.
function inserirViaEditor(texto, modo, formato){
  const MARCA = 'data-laudos-ris-alvo';
  formato = formato === 'br' ? 'br' : 'p';
  const outro = formato === 'br' ? 'p' : 'br';
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ {2}/g, ' &nbsp;');
  const limpo = String(texto).replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
  const toHtml = f => { const ls = limpo.split('\n'); return f === 'br' ? ls.map(l => l.trim() ? esc(l) : '').join('<br>') : ls.map(l => l.trim() ? '<p>' + esc(l) + '</p>' : '<p>&nbsp;</p>').join(''); };
  const BLOCO = /^(P|DIV|LI|H[1-6]|TR|BLOCKQUOTE|PRE|UL|OL|TABLE|SECTION|ARTICLE|HEADER|FOOTER|DD|DT|ADDRESS|FIGURE)$/;
  const linhasDe = root => { const out = ['']; (function walk(n){ for (let c = n.firstChild; c; c = c.nextSibling){ if (c.nodeType === 3) out[out.length - 1] += c.nodeValue; else if (c.nodeType === 1){ if (c.tagName === 'BR'){ out.push(''); continue; } if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName)) continue; const b = BLOCO.test(c.tagName); if (b) out.push(''); walk(c); if (b) out.push(''); } } })(root); return out.map(l => l.replace(/[\s\u00a0]+/g, ' ').trim()).filter(Boolean); };
  const w = limpo.split('\n').map(l => l.replace(/[\s\u00a0]+/g, ' ').trim()).filter(Boolean);
  const ocorr = L => { let n = 0; if (!w.length) return 0; for (let i = 0; i + w.length <= L.length; i++){ if (w.length === 1){ if (L[i].includes(w[0])) n++; continue; } let ok = L[i].endsWith(w[0]) && L[i + w.length - 1].startsWith(w[w.length - 1]); for (let k = 1; ok && k < w.length - 1; k++) ok = L[i + k] === w[k]; if (ok) n++; } return n; };
  const err = e => String(e && e.message || e);
  const tentativas = [];

  const T = window.tinymce || window.tinyMCE;
  if (T){
    const lista = Array.prototype.slice.call((T.get && T.get()) || T.editors || []);
    const marcado = e => { try { const b = e.getBody && e.getBody(); return b && (b.hasAttribute(MARCA) || !!b.querySelector('[' + MARCA + ']')); } catch (x){ return false; } };
    const ed = lista.find(marcado);
    if (ed){
      const nome = 'tinymce ' + T.majorVersion + '.' + T.minorVersion;
      const body = ed.getBody();
      try { ed.focus(); } catch (x){}
      let bm = null; try { bm = ed.selection.getBookmark(2, true); } catch (x){}
      const snap = body.innerHTML;
      const n0 = modo === 'substituir' ? 0 : ocorr(linhasDe(body));
      const desfazer = () => { try { if (body.innerHTML !== snap) body.innerHTML = snap; if (bm) ed.selection.moveToBookmark(bm); } catch (x){} };
      const temPaste = !!(ed.plugins && ed.plugins.paste) || T.majorVersion >= 6; // no 6 o paste é do núcleo
      const est = [];
      if (modo === 'substituir'){
        est.push(['setContent <' + formato + '>', () => ed.setContent(toHtml(formato))]);
        est.push(['setContent <' + outro + '>', () => ed.setContent(toHtml(outro))]);
      } else {
        est.push(['insertContent <' + formato + '>', () => ed.insertContent(toHtml(formato))]);
        est.push(['mceInsertContent <' + formato + '>', () => ed.execCommand('mceInsertContent', false, toHtml(formato))]);
        est.push(['insertContent <' + outro + '>', () => ed.insertContent(toHtml(outro))]);
        est.push(['selection.setContent <' + formato + '>', () => ed.selection.setContent(toHtml(formato))]);
      }
      if (temPaste) est.push(['colar HTML (mceInsertClipboardContent) <' + formato + '>', () => { if (modo === 'substituir') ed.setContent(''); ed.execCommand('mceInsertClipboardContent', false, {content: toHtml(formato), html: toHtml(formato)}); }]);
      for (const [n, fn] of est){
        let e1 = null;
        try { fn(); } catch (x){ e1 = err(x); }
        const ok = !e1 && ocorr(linhasDe(body)) > n0;
        tentativas.push({estrategia: n, quebrasOk: ok, mudou: body.innerHTML !== snap, erro: e1 || undefined});
        if (ok){
          try { ed.undoManager && ed.undoManager.add(); } catch (x){}
          // sem ed.save(): ele zera o "dirty" e o angular-ui-tinymce (Mobilemed) só atualiza o ng-model se isDirty();
          // o próprio ui-tinymce chama save() no evento change/ExecCommand/NodeChange
          try { ed.setDirty && ed.setDirty(true); } catch (x){}
          try { ed.fire ? ed.fire('change') : ed.dispatch('change'); } catch (x){}
          try { ed.nodeChanged(); } catch (x){}
          return {ok: true, editor: nome, metodo: nome + ': ' + n, tentativas};
        }
        desfazer();
      }
      try { ed.nodeChanged(); } catch (x){}
      return {ok: false, motivo: 'quebras', editor: nome, tentativas};
    }
  }

  const C = window.CKEDITOR;
  if (C && C.instances){
    for (const k in C.instances){
      const ed = C.instances[k];
      let el = null; try { el = ed.editable && ed.editable() && ed.editable().$; } catch (x){}
      if (!el || !(el.hasAttribute(MARCA) || el.querySelector('[' + MARCA + ']'))) continue;
      const nome = 'ckeditor ' + C.version;
      return new Promise(res => {
        const snap = ed.getData();
        const atual = () => { try { return ed.editable().$; } catch (x){ return el; } };
        const n0 = modo === 'substituir' ? 0 : ocorr(linhasDe(atual()));
        const est = [['insertHtml <' + formato + '>', () => ed.insertHtml(toHtml(formato))], ['insertHtml <' + outro + '>', () => ed.insertHtml(toHtml(outro))], ['insertText', () => ed.insertText(limpo)]];
        let i = 0;
        const proximo = () => {
          if (i >= est.length){ ed.setData(snap); return res({ok: false, motivo: 'quebras', editor: nome, tentativas}); }
          const [n, fn] = est[i++];
          const rodar = () => {
            let e1 = null;
            try { ed.focus(); fn(); } catch (x){ e1 = err(x); }
            const ok = !e1 && ocorr(linhasDe(atual())) > n0;
            tentativas.push({estrategia: n, quebrasOk: ok, erro: e1 || undefined});
            if (ok){ try { ed.fire('saveSnapshot'); ed.fire('change'); ed.updateElement(); } catch (x){} return res({ok: true, editor: nome, metodo: nome + ': ' + n, tentativas}); }
            // desfazer e tentar a próxima (no modo cursor, a seleção volta ao fim do conteúdo)
            ed.setData(modo === 'substituir' ? '' : snap, {callback: () => { if (modo !== 'substituir'){ try { const r = ed.createRange(); r.moveToElementEditEnd(ed.editable()); r.select(); } catch (x){} } proximo(); }});
          };
          rodar();
        };
        if (modo === 'substituir') ed.setData('', {callback: proximo}); else proximo();
      });
    }
  }

  // CKEditor 5 (o elemento editável expõe ckeditorInstance)
  let ck5el = document.querySelector('[' + MARCA + ']');
  while (ck5el && !ck5el.ckeditorInstance) ck5el = ck5el.parentElement;
  if (ck5el && ck5el.ckeditorInstance){
    const ed = ck5el.ckeditorInstance, nome = 'ckeditor5';
    const snap = ed.getData(), n0 = modo === 'substituir' ? 0 : ocorr(linhasDe(ck5el));
    for (const f of [formato, outro]){
      try {
        if (modo === 'substituir') ed.setData('');
        ed.model.change(() => { ed.model.insertContent(ed.data.toModel(ed.data.processor.toView(toHtml(f)))); });
      } catch (x){ tentativas.push({estrategia: 'insertContent <' + f + '>', erro: err(x)}); continue; }
      const ok = ocorr(linhasDe(ck5el)) > n0;
      tentativas.push({estrategia: 'insertContent <' + f + '>', quebrasOk: ok});
      if (ok) return {ok: true, editor: nome, metodo: nome + ': insertContent <' + f + '>', tentativas};
      try { ed.setData(snap); } catch (x){}
    }
    return {ok: false, motivo: 'quebras', editor: nome, tentativas};
  }
  return null;
}

// MAIN world: depois de uma inserção pelo DOM dentro de um editor conhecido, avisar o editor (undo/dirty/change)
function avisarEditor(){
  const MARCA = 'data-laudos-ris-alvo';
  const T = window.tinymce || window.tinyMCE;
  if (T){
    for (const ed of Array.prototype.slice.call((T.get && T.get()) || [])){
      let b = null; try { b = ed.getBody(); } catch (x){}
      if (b && (b.hasAttribute(MARCA) || b.querySelector('[' + MARCA + ']'))){
        try { ed.undoManager.add(); } catch (x){} try { ed.setDirty(true); } catch (x){}
        try { ed.fire ? ed.fire('change') : ed.dispatch('change'); } catch (x){} try { ed.nodeChanged(); } catch (x){}
        return true;
      }
    }
  }
  const C = window.CKEDITOR;
  if (C && C.instances) for (const k in C.instances){
    const ed = C.instances[k]; let el = null; try { el = ed.editable().$; } catch (x){}
    if (el && el.hasAttribute(MARCA)){ try { ed.fire('saveSnapshot'); ed.fire('change'); ed.updateElement(); } catch (x){} return true; }
  }
  return false;
}

/* ---------- registro do último envio (só estrutura: métodos e resultado; nunca o texto) ---------- */
function hostDe(u){ try { return new URL(u).origin; } catch (e){ return ''; } }
async function registrar(info){
  try { await chrome.storage.session.set({ultimoEnvio: Object.assign({quando: new Date().toISOString()}, info)}); } catch (e){}
}

/* ---------- diagnóstico do campo (sem texto do laudo nem dados do paciente) ---------- */
// MAIN world, todas as frames: que editor existe e como está configurado
function diagMain(){
  const MARCA = 'data-laudos-ris-alvo';
  const tipo = v => v === undefined ? undefined : (typeof v === 'function' ? 'função' : (v && typeof v === 'object' ? 'objeto' : v));
  const out = {origem: location.origin, frameTopo: window === window.top};
  const contar = (root, sels) => { const r = {}; sels.forEach(s => { try { r[s] = root.querySelectorAll(s).length; } catch (e){ r[s] = null; } }); return r; };
  const T = window.tinymce || window.tinyMCE;
  if (T){
    const eds = Array.prototype.slice.call((T.get && T.get()) || T.editors || []);
    const amostra = 'linha 1\nlinha 2\n\nlinha 4';
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const html = {p: amostra.split('\n').map(l => l ? '<p>' + esc(l) + '</p>' : '<p>&nbsp;</p>').join(''), br: amostra.split('\n').map(esc).join('<br>')};
    out.tinymce = {versao: T.majorVersion + '.' + T.minorVersion, editorAtivo: T.activeEditor ? T.activeEditor.id : null, editores: eds.map(ed => {
      const get = k => { try { if (ed.options && ed.options.isRegistered){ return ed.options.isRegistered(k) ? tipo(ed.options.get(k)) : undefined; } } catch (e){} try { return tipo(ed.getParam(k)); } catch (e){ return undefined; } };
      let body = null; try { body = ed.getBody(); } catch (e){}
      const conv = {};
      for (const f of ['p', 'br']){
        try { const ser = new T.html.Serializer({}, ed.schema).serialize(ed.parser.parse(html[f])); conv[f] = {p: (ser.match(/<p[\s>]/g) || []).length, br: (ser.match(/<br/g) || []).length}; } catch (e){ conv[f] = 'erro: ' + e.message; }
      }
      const ouv = {}; ['PastePreProcess', 'PastePostProcess', 'BeforeSetContent', 'BeforeExecCommand', 'paste', 'input'].forEach(n => { try { ouv[n] = ed.hasEventListeners(n); } catch (e){} });
      return {id: ed.id, campoEscolhido: !!(body && (body.hasAttribute(MARCA) || body.querySelector('[' + MARCA + ']'))), inline: !!ed.inline,
        somenteLeitura: (() => { try { return ed.mode ? ed.mode.isReadOnly() : !!ed.readonly; } catch (e){ return null; } })(),
        plugins: Object.keys(ed.plugins || {}).sort(),
        forced_root_block: get('forced_root_block'), force_br_newlines: get('force_br_newlines'), force_p_newlines: get('force_p_newlines'), newline_behavior: get('newline_behavior'),
        paste: {paste_as_text: get('paste_as_text'), paste_preprocess: get('paste_preprocess'), paste_postprocess: get('paste_postprocess'), paste_remove_styles: get('paste_remove_styles'), paste_retain_style_properties: get('paste_retain_style_properties'), paste_data_images: get('paste_data_images'), paste_merge_formats: get('paste_merge_formats'), paste_block_drop: get('paste_block_drop'), smart_paste: get('smart_paste'), paste_tab_spaces: get('paste_tab_spaces')},
        valid_elements: get('valid_elements'), extended_valid_elements: get('extended_valid_elements'), invalid_elements: get('invalid_elements'), verify_html: get('verify_html'), format_empty_lines: get('format_empty_lines'),
        ouvintes: ouv, conversaoDeTeste: conv, estrutura: body ? contar(body, ['p', 'br', 'div', 'span', 'table']) : null};
    })};
  }
  const C = window.CKEDITOR;
  if (C && C.instances){
    out.ckeditor4 = {versao: C.version, instancias: Object.keys(C.instances).map(k => { const ed = C.instances[k], cf = ed.config || {}; let el = null; try { el = ed.editable().$; } catch (e){}
      return {nome: k, campoEscolhido: !!(el && el.hasAttribute(MARCA)), enterMode: cf.enterMode, shiftEnterMode: cf.shiftEnterMode, forcePasteAsPlainText: tipo(cf.forcePasteAsPlainText), pasteFilter: tipo(cf.pasteFilter), plugins: Object.keys(ed.plugins || {}).sort()}; })};
  }
  const ck5 = Array.from(document.querySelectorAll('.ck-editor__editable')).filter(e => e.ckeditorInstance);
  if (ck5.length) out.ckeditor5 = {versao: window.CKEDITOR_VERSION || null, editores: ck5.map(e => ({campoEscolhido: e.hasAttribute(MARCA), plugins: (() => { try { return Array.from(e.ckeditorInstance.plugins).map(p => (p[0] && p[0].pluginName) || (p.constructor && p.constructor.pluginName)).filter(Boolean).slice(0, 80); } catch (x){ return null; } })()}))};
  const outros = contar(document, ['.ql-editor', '.ProseMirror', '.fr-element', '.note-editable', '[data-slate-editor]', '.cke_editable', '.mce-content-body', '[contenteditable]', 'textarea', 'iframe']);
  out.elementos = Object.fromEntries(Object.entries(outros).filter(([, v]) => v));
  return out;
}

async function diagnostico(){
  const c = await cfg();
  const r = {extensao: 'Laudos → RIS ' + MAN.version, quando: new Date().toISOString(), chrome: (navigator.userAgent.match(/Chrome\/[\d.]+/) || [''])[0],
    opcoes: {formato: c.formato, modo: c.modo, focar: c.focar, enderecos: c.padroes}};
  const tabs = await abasRis(c.padroes, -1);
  if (!tabs.length){ r.erro = 'Nenhuma aba do RIS aberta (' + c.padroes.join(', ') + ')'; return r; }
  const tab = tabs[0];
  r.aba = {origem: hostDe(tab.url), abasDoRis: tabs.length};
  try {
    await garantirScript(tab.id);
    const frames = await sondar(tab.id);
    r.frames = frames.map(f => ({frameId: f.frameId, origem: hostDe(f.url), topo: f.top, focoRecente: f.lastTs ? Math.round((Date.now() - f.lastTs) / 1000) + ' s atrás' : null, campoAtivo: f.ativo, maiorCampo: Math.round(f.maior)}));
    const f = escolherFrame(frames);
    if (!f){ r.campo = 'nenhum campo editável encontrado'; }
    else {
      const alvo = {tabId: tab.id, frameIds: [f.frameId]};
      const [mk] = await chrome.scripting.executeScript({target: alvo, func: () => { const m = window.__laudosRis.marcar(); return Object.assign(m, {detalhe: window.__laudosRis.descrever()}); }});
      r.campo = Object.assign({frameId: f.frameId}, mk && mk.result);
      if (r.campo && r.campo.detalhe){ Object.assign(r.campo, r.campo.detalhe); delete r.campo.detalhe; }
    }
    const main = await chrome.scripting.executeScript({target: {tabId: tab.id, allFrames: true}, world: 'MAIN', func: diagMain});
    r.paginas = main.filter(x => x && x.result).map(x => Object.assign({frameId: x.frameId}, x.result));
    await chrome.scripting.executeScript({target: {tabId: tab.id, allFrames: true}, func: () => document.querySelectorAll('[data-laudos-ris-alvo]').forEach(n => n.removeAttribute('data-laudos-ris-alvo'))});
    r.estrategiaPrevista = prever(r, c);
  } catch (e){ r.erro = String(e && e.message || e); }
  try { const s = await chrome.storage.session.get('ultimoEnvio'); if (s.ultimoEnvio) r.ultimoEnvio = s.ultimoEnvio; } catch (e){}
  return r;
}
function prever(r, c){
  const fm = '<' + c.formato + '>';
  if (!r.campo || !r.campo.ok) return 'nenhuma (campo não encontrado; clique no campo do laudo e rode de novo)';
  const pg = (r.paginas || []).find(p => p.frameId === r.campo.frameId) || {};
  const tiny = pg.tinymce && pg.tinymce.editores.find(e => e.campoEscolhido);
  if (tiny) return 'TinyMCE ' + pg.tinymce.versao + ' (editor "' + tiny.id + '"): ' + (c.modo === 'substituir' ? 'setContent ' : 'insertContent ') + fm + ' pela API do editor, conferindo as quebras; se perder, tenta as alternativas e depois o DOM';
  const ck = pg.ckeditor4 && pg.ckeditor4.instancias.find(e => e.campoEscolhido);
  if (ck) return 'CKEditor ' + pg.ckeditor4.versao + ' (' + ck.nome + '): insertHtml ' + fm + ', conferindo as quebras';
  if (pg.ckeditor5 && pg.ckeditor5.editores.some(e => e.campoEscolhido)) return 'CKEditor 5: model.insertContent ' + fm;
  if (/^(textarea|input)$/.test(r.campo.campo)) return r.campo.campo + ': execCommand insertText / setRangeText (texto puro com \\n)';
  return r.campo.campo + ': execCommand insertHTML ' + fm + ' → inserção por Range → colar sintético → insertText, conferindo as quebras';
}

/* ---------- mensagens ---------- */
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!m || m.alvo === 'offscreen') return;
  if (m.type === 'DIAGNOSTICO'){
    if (sender.id !== chrome.runtime.id || !String(sender.url || '').startsWith(chrome.runtime.getURL('options.html'))) return;
    diagnostico().then(reply, e => reply({erro: String(e && e.message || e)}));
    return true;
  }
  if (m.type === 'ENVIAR' && sender.tab && typeof m.texto === 'string'){
    const url = sender.url || sender.tab.url || '';
    if (!ehLaudos(url)){ reply({ok: false, status: 'origem', msg: 'Origem não autorizada'}); return; }
    enviar(m.texto, sender.tab.id).then(reply, e => reply({ok: false, status: 'erro', msg: 'Erro na extensão: ' + e.message}));
    return true;
  }
});
function patternToRegex(p){
  if (p === '<all_urls>') return /^(https?|file):/;
  const m = /^(\*|https?|file):\/\/(\*|\*\.[^/*]+|[^/*]+)?(\/.*)$/.exec(p);
  if (!m) return null;
  const esc = s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const scheme = m[1] === '*' ? 'https?' : m[1];
  let host = m[2] || '';
  host = host === '*' ? '[^/]*' : host.startsWith('*.') ? '([^/]*\\.)?' + esc(host.slice(2)) : esc(host);
  return new RegExp('^' + scheme + '://' + host + '(:\\d+)?' + esc(m[3]).replace(/\\\*/g, '.*').replace(/\*/g, '.*') + '$');
}
function ehLaudos(url){ return LAUDOS_MATCHES.some(p => { const r = patternToRegex(p); return r && r.test(url); }); }

/* ---------- atalho Alt+Shift+L (chrome.commands) ---------- */
async function comando(nome){
  if (nome !== 'enviar-laudo') return;
  const [ativa] = await chrome.tabs.query({active: true, lastFocusedWindow: true});
  let alvo = ativa && ehLaudos(ativa.url || '') ? ativa : null;
  if (!alvo){ const ts = await chrome.tabs.query({url: LAUDOS_MATCHES}); ts.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0)); alvo = ts[0]; }
  if (!alvo){ sinal('!', '#b91c1c'); return {ok: false, motivo: 'sem-laudos'}; }
  try { await chrome.tabs.sendMessage(alvo.id, {type: 'PEDIR_ENVIO'}); return {ok: true, tabId: alvo.id}; }
  catch (e){ sinal('!', '#b91c1c'); return {ok: false, motivo: 'sem-script'}; }
}
chrome.commands.onCommand.addListener(n => { comando(n); });
function sinal(txt, cor){ try { chrome.action.setBadgeBackgroundColor({color: cor}); chrome.action.setBadgeText({text: txt}); setTimeout(() => chrome.action.setBadgeText({text: ''}), 3000); } catch (e){} }

/* ---------- hosts extras de RIS (opções) ---------- */
async function sincronizarScripts(){
  const c = await cfg();
  const extras = c.padroes.filter(p => !RIS_PADRAO.includes(p));
  const ok = [];
  for (const p of extras){ try { if (await chrome.permissions.contains({origins: [p]})) ok.push(p); } catch (e){} }
  try { await chrome.scripting.unregisterContentScripts({ids: [DYN_ID]}); } catch (e){}
  if (ok.length){
    try { await chrome.scripting.registerContentScripts([{id: DYN_ID, matches: ok, js: ['ris.js'], allFrames: true, runAt: 'document_idle', persistAcrossSessions: true}]); } catch (e){ console.warn('registerContentScripts', e); }
  }
  return ok;
}
chrome.runtime.onInstalled.addListener(() => { sincronizarScripts(); });
chrome.runtime.onStartup.addListener(() => { sincronizarScripts(); });
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.padroes) sincronizarScripts(); });
chrome.permissions.onAdded.addListener(() => sincronizarScripts());
chrome.permissions.onRemoved.addListener(() => sincronizarScripts());
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

// exposto para testes e para a página de opções
self.__laudosRis = {enviar, copiar, comando, cfg, sincronizarScripts, patternToRegex, escolherFrame, diagnostico};
