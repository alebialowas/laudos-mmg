// Laudos → RIS — script de conteúdo nas abas do RIS (roda em todas as frames).
// Lembra o último campo editável focado e, quando o background pede, insere o texto do laudo nele.
// Não guarda nada: o texto só passa por aqui no momento do envio.
(() => {
  'use strict';
  if (window.__laudosRis) return; // idempotente (pode ser injetado de novo pelo background)
  // iframe do mesmo domínio (about:blank do CKEditor/TinyMCE etc.): a frame-mãe já cuida dele via contentDocument
  let coberto = false;
  try { coberto = window !== window.top && !!window.frameElement; } catch (e){}
  if (coberto){ window.__laudosRis = {versao: 2, passivo: true, probe: () => null, insert: async () => ({ok: false, motivo: 'passivo'})}; return; }

  const hooked = new WeakMap(); // document -> handlers (addEventListener com a mesma função não duplica)
  let last = null;               // {el, ts, range}

  /* ---------- o que é um campo de laudo ---------- */
  const TEXT_INPUT = /^(text|search|)$/i;
  function isTextControl(el){
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'TEXTAREA') return true;
    return el.tagName === 'INPUT' && TEXT_INPUT.test(el.getAttribute('type') || '');
  }
  function usable(el){ return !el.disabled && !el.readOnly && el.getAttribute('aria-readonly') !== 'true'; }
  // raiz editável que contém el (textarea/input, host contenteditable, ou body em designMode)
  function editableRoot(el){
    if (!el || el.nodeType !== 1) el = el && el.parentElement;
    if (!el) return null;
    if (isTextControl(el)) return usable(el) ? el : null;
    const doc = el.ownerDocument;
    if (doc && doc.designMode === 'on') return doc.body;
    if (el.isContentEditable){
      let r = el;
      while (r.parentElement && r.parentElement.isContentEditable) r = r.parentElement;
      return r.getAttribute('aria-readonly') === 'true' ? null : r;
    }
    return null;
  }
  function frameDoc(f){ try { return f.contentDocument || null; } catch (e){ return null; } }
  // elemento ativo atravessando iframes do mesmo domínio
  function deepActive(doc){
    let a = doc.activeElement;
    for (let i = 0; a && /^I?FRAME$/.test(a.tagName) && i < 8; i++){ const d = frameDoc(a); if (!d) break; a = d.activeElement || d.body; }
    return a;
  }
  function visible(el){
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = el.ownerDocument.defaultView.getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0;
  }
  // área visível do elemento, recortada pelo iframe que o contém
  function area(el){
    const r = el.getBoundingClientRect();
    let w = r.width, h = r.height;
    const fe = el.ownerDocument.defaultView.frameElement; // null se for a frame do próprio script
    if (fe && el.ownerDocument !== document){ try { const fr = fe.getBoundingClientRect(); w = Math.min(w, fr.width); h = Math.min(h, fr.height); } catch (e){} }
    return Math.max(0, w) * Math.max(0, h);
  }

  /* ---------- acompanhar o foco (documento e iframes do mesmo domínio) ---------- */
  function note(target){
    let t = target;
    if (t && /^I?FRAME$/.test(t.tagName)){ const d = frameDoc(t); if (d){ hook(d); t = deepActive(d); } }
    const el = editableRoot(t);
    if (el){ last = {el, ts: Date.now(), range: null}; saveRange(el.ownerDocument); }
  }
  function saveRange(doc){
    if (!last || isTextControl(last.el) || last.el.ownerDocument !== doc) return;
    const sel = doc.getSelection && doc.getSelection();
    if (sel && sel.rangeCount && last.el.contains(sel.anchorNode)) last.range = sel.getRangeAt(0).cloneRange();
  }
  function hook(doc){
    if (!doc) return;
    let h = hooked.get(doc);
    if (!h){
      h = {
        focus: e => note(e.target),
        sel: () => saveRange(doc),
        load: e => { const d = frameDoc(e.target); if (d) hook(d); },
      };
      hooked.set(doc, h);
    }
    try {
      // repetir addEventListener é inofensivo e repõe ouvintes apagados por document.open() (editores que reescrevem o iframe)
      doc.addEventListener('focusin', h.focus, true);
      doc.addEventListener('selectionchange', h.sel, true);
      doc.addEventListener('keyup', h.sel, true);
      doc.addEventListener('mouseup', h.sel, true);
      doc.addEventListener('load', h.load, true); // load de iframes (capture)
      doc.querySelectorAll('iframe,frame').forEach(f => { const d = frameDoc(f); if (d && d !== doc) hook(d); });
    } catch (e){}
  }
  hook(document);
  setInterval(() => hook(document), 1500);
  // se a página já está com o cursor num campo (foco real, não o body padrão)
  try { const a = deepActive(document); if (document.hasFocus() && a && a !== a.ownerDocument.body && editableRoot(a)) note(a); } catch (e){}

  /* ---------- candidatos ---------- */
  const SEL = 'textarea, input:not([type]), input[type=text], input[type=search], [contenteditable]:not([contenteditable=false])';
  function collect(doc, out, depth){
    if (!doc || depth > 6) return out;
    try {
      if (doc.designMode === 'on' && doc.body) out.push(doc.body);
      doc.querySelectorAll(SEL).forEach(n => { const r = editableRoot(n); if (r && !out.includes(r)) out.push(r); });
      doc.querySelectorAll('iframe,frame').forEach(f => collect(frameDoc(f), out, depth + 1));
    } catch (e){}
    return out;
  }
  function score(el){ const a = area(el); return isTextControl(el) && el.tagName === 'INPUT' ? a * 0.05 : a; } // input de 1 linha raramente é o laudo
  function largest(){
    let best = null, bs = 0;
    collect(document, [], 0).forEach(el => { if (!visible(el)) return; const s = score(el); if (s > bs){ bs = s; best = el; } });
    return best ? {el: best, score: bs} : null;
  }
  function lastAlive(){ return last && last.el.isConnected && visible(last.el) && editableRoot(last.el) === last.el ? last : null; }
  function kind(el){ return isTextControl(el) ? el.tagName.toLowerCase() : (el.ownerDocument !== document ? 'iframe-contenteditable' : 'contenteditable'); }

  /* ---------- inserção ---------- */
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ {2}/g, ' &nbsp;');
  // texto -> HTML explícito: cada linha um <p> (linha vazia = <p>&nbsp;</p>), ou linhas separadas por <br>
  function toHtml(t, formato){
    const ls = t.replace(/^\n+|\n+$/g, '').split('\n');
    if (formato === 'br') return ls.map(l => l.trim() ? esc(l) : '').join('<br>');
    return ls.map(l => l.trim() ? '<p>' + esc(l) + '</p>' : '<p>&nbsp;</p>').join('');
  }
  // linhas visuais do conteúdo (blocos e <br> quebram linha; \n dentro de texto NÃO quebra, como no navegador)
  const BLOCO = /^(P|DIV|LI|H[1-6]|TR|BLOCKQUOTE|PRE|UL|OL|TABLE|SECTION|ARTICLE|HEADER|FOOTER|DD|DT|ADDRESS|FIGURE)$/;
  function linhasDe(root){
    const out = [''];
    (function walk(n){
      for (let c = n.firstChild; c; c = c.nextSibling){
        if (c.nodeType === 3) out[out.length - 1] += c.nodeValue;
        else if (c.nodeType === 1){
          if (c.tagName === 'BR'){ out.push(''); continue; }
          if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName)) continue;
          const b = BLOCO.test(c.tagName);
          if (b) out.push('');
          walk(c);
          if (b) out.push('');
        }
      }
    })(root);
    return out.map(l => l.replace(/[\s\u00a0]+/g, ' ').trim()).filter(Boolean);
  }
  const linhasTexto = t => t.split('\n').map(l => l.replace(/[\s\u00a0]+/g, ' ').trim()).filter(Boolean);
  // quantas vezes as linhas w aparecem em sequência (a 1ª pode completar uma linha existente e a última pode continuar)
  function ocorr(L, w){
    if (!w.length) return 0;
    let n = 0;
    for (let i = 0; i + w.length <= L.length; i++){
      if (w.length === 1){ if (L[i].includes(w[0])) n++; continue; }
      let ok = L[i].endsWith(w[0]) && L[i + w.length - 1].startsWith(w[w.length - 1]);
      for (let k = 1; ok && k < w.length - 1; k++) ok = L[i + k] === w[k];
      if (ok) n++;
    }
    return n;
  }

  function fire(el, type, extra){
    const W = el.ownerDocument.defaultView;
    let ev;
    try { ev = type === 'input' ? new W.InputEvent('input', Object.assign({bubbles: true, cancelable: false}, extra)) : new W.Event(type, {bubbles: true}); }
    catch (e){ ev = new W.Event(type, {bubbles: true}); }
    el.dispatchEvent(ev);
  }

  function insertTextControl(el, text, mode){
    const doc = el.ownerDocument;
    if (el.tagName === 'INPUT') text = text.replace(/\r?\n+/g, ' ');
    try { el.focus({preventScroll: false}); } catch (e){ el.focus(); }
    const before = el.value;
    let s = mode === 'substituir' ? 0 : (el.selectionStart ?? before.length);
    let e = mode === 'substituir' ? before.length : (el.selectionEnd ?? s);
    const expected = before.slice(0, s) + text + before.slice(e);
    try { el.setSelectionRange(s, e); } catch (x){}
    let ok = false;
    try { ok = doc.execCommand('insertText', false, text); } catch (x){}
    if (ok && el.value === expected){ fire(el, 'change'); return {ok: true, metodo: 'execCommand'}; }
    // plano B: setRangeText + eventos (também funciona com React/Angular/Vue)
    if (el.value !== before){ el.value = before; }
    el.setRangeText(text, s, e, 'end');
    fire(el, 'input', {inputType: 'insertFromPaste', data: text});
    fire(el, 'change');
    return el.value === expected ? {ok: true, metodo: 'setRangeText'} : {ok: false, erro: 'o campo não aceitou o texto'};
  }

  // posição do cursor como caminho de índices a partir da raiz (sobrevive a restaurar o innerHTML)
  function caminho(root, node, off){
    const p = [];
    for (let n = node; n && n !== root; n = n.parentNode){ if (!n.parentNode) return null; p.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n)); }
    return {p, off};
  }
  function deCaminho(root, c){
    if (!c) return null;
    let n = root;
    for (const i of c.p){ n = n.childNodes[i]; if (!n) return null; }
    return {node: n, off: Math.min(c.off, n.nodeType === 3 ? n.length : n.childNodes.length)};
  }

  async function insertEditable(root, text, mode, via, formato){
    const doc = root.ownerDocument, W = doc.defaultView, sel = W.getSelection();
    formato = formato === 'br' ? 'br' : 'p';
    const outro = formato === 'br' ? 'p' : 'br';
    try { root.focus({preventScroll: false}); } catch (e){ try { root.focus(); } catch (x){} }
    if (root === doc.body){ try { W.focus(); } catch (e){} }
    let range;
    if (mode === 'substituir'){ range = doc.createRange(); range.selectNodeContents(root); }
    else if (last && last.el === root && last.range && root.contains(last.range.startContainer)) range = last.range;
    else if (via !== 'maior' && sel && sel.rangeCount && root.contains(sel.anchorNode)) range = sel.getRangeAt(0);
    else { range = doc.createRange(); range.selectNodeContents(root); range.collapse(false); }
    const ini = caminho(root, range.startContainer, range.startOffset), fim = caminho(root, range.endContainer, range.endOffset);
    const snap = root.innerHTML;
    const select = () => { const s = W.getSelection(); s.removeAllRanges(); s.addRange(range.cloneRange()); };
    const restaurar = () => {
      if (root.innerHTML !== snap) root.innerHTML = snap;
      const a = deCaminho(root, ini), b = deCaminho(root, fim);
      range = doc.createRange();
      if (a && b){ try { range.setStart(a.node, a.off); range.setEnd(b.node, b.off); } catch (e){ range.selectNodeContents(root); range.collapse(false); } }
      else { range.selectNodeContents(root); if (mode !== 'substituir') range.collapse(false); }
      select();
    };
    select();
    const w = linhasTexto(text);
    const n0 = mode === 'substituir' ? 0 : ocorr(linhasDe(root), w);
    const good = () => ocorr(linhasDe(root), w) > n0;
    const changed = () => root.innerHTML !== snap;
    const tentativas = [];

    const insertHTML = f => doc.execCommand('insertHTML', false, toHtml(text, f));
    const porRange = f => {
      const r = W.getSelection().getRangeAt(0); r.deleteContents();
      const frag = doc.createDocumentFragment(); let lastNode = null;
      const ls = text.replace(/^\n+|\n+$/g, '').split('\n');
      if (f === 'p') ls.forEach(l => { const p = doc.createElement('p'); if (l.trim()) p.textContent = l; else p.innerHTML = '&nbsp;'; frag.appendChild(lastNode = p); });
      else ls.forEach((l, i) => { if (i) frag.appendChild(lastNode = doc.createElement('br')); if (l) frag.appendChild(lastNode = doc.createTextNode(l)); });
      r.insertNode(frag);
      if (lastNode){ r.setStartAfter(lastNode); r.collapse(true); const s = W.getSelection(); s.removeAllRanges(); s.addRange(r); }
      fire(root, 'input', {inputType: 'insertFromPaste'});
      return true;
    };
    const colar = f => {
      const dt = new W.DataTransfer(); dt.setData('text/plain', text); dt.setData('text/html', toHtml(text, f));
      const ev = new W.ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true, composed: true});
      const s = W.getSelection(), an = s && s.anchorNode;
      const tgt = (an && an.nodeType === 1 ? an : an && an.parentElement) || root;
      (root.contains(tgt) ? tgt : root).dispatchEvent(ev);
      return ev.defaultPrevented; // só vale se um editor tratou o paste
    };
    // ordem: o primeiro que comprovadamente mantém as quebras ganha; os outros são desfeitos
    const estrategias = [
      ['insertHTML <' + formato + '>', () => insertHTML(formato)],
      ['range <' + formato + '>', () => porRange(formato)],
      ['insertHTML <' + outro + '>', () => insertHTML(outro)],
      ['paste (editor)', () => colar(formato), true],
      ['insertText', () => doc.execCommand('insertText', false, text)],
    ];
    for (const [nome, fn, assinc] of estrategias){
      let r = false;
      try { r = fn(); } catch (e){ r = false; }
      if (r && assinc) for (let i = 0; i < 8 && !good(); i++) await sleep(60);
      const ok = r && good();
      tentativas.push({estrategia: nome, executou: !!r, mudou: changed(), quebrasOk: !!ok});
      if (ok) return {ok: true, metodo: nome, tentativas};
      restaurar();
    }
    return {ok: false, motivo: 'quebras', erro: 'o editor não manteve as quebras de linha', tentativas};
  }

  const MARCA = 'data-laudos-ris-alvo';
  let pendente = null;
  function escolher(){
    const l = lastAlive();
    if (l) return {el: l.el, via: 'ultimo'};
    const a = deepActive(document), ar = editableRoot(a);
    if (ar && visible(ar) && document.hasFocus()) return {el: ar, via: 'ativo'};
    const b = largest();
    return b ? {el: b.el, via: 'maior'} : null;
  }

  /* ---------- API usada pelo background (chrome.scripting.executeScript, mesmo mundo isolado) ---------- */
  window.__laudosRis = {
    versao: 2,
    probe(){
      hook(document);
      const a = deepActive(document), ar = editableRoot(a), l = lastAlive(), big = largest();
      return {
        url: location.href, top: window === window.top,
        lastTs: l ? l.ts : 0,
        ativo: !!ar && document.hasFocus(),
        maior: big ? big.score : 0,
      };
    },
    // escolhe o campo e o marca (atributo no DOM, visível também no mundo da página) para a API do editor (TinyMCE/CKEditor)
    marcar(){
      hook(document);
      const c = escolher();
      document.querySelectorAll('[' + MARCA + ']').forEach(n => n.removeAttribute(MARCA));
      if (!c) return {ok: false, motivo: 'sem-campo'};
      pendente = c;
      try { c.el.setAttribute(MARCA, '1'); } catch (e){}
      return {ok: true, campo: kind(c.el), via: c.via, rico: !isTextControl(c.el)};
    },
    // estrutura do campo escolhido (sem conteúdo), para o diagnóstico
    descrever(){
      hook(document);
      const c = escolher();
      if (!c) return {campo: null};
      const el = c.el, cad = [];
      for (let w = el.ownerDocument.defaultView, i = 0; w && w !== window && i < 8; i++){
        let fe = null; try { fe = w.frameElement; } catch (e){}
        if (!fe) break;
        cad.unshift((fe.tagName.toLowerCase()) + (fe.id ? '#' + fe.id : '') + (fe.name ? '[name=' + fe.name + ']' : ''));
        w = fe.ownerDocument.defaultView;
      }
      const conta = sel => { try { return el.querySelectorAll(sel).length; } catch (e){ return 0; } };
      return {campo: kind(el), via: c.via, tag: el.tagName.toLowerCase(), id: el.id || '', classes: String(el.className || '').split(/\s+/).filter(Boolean).slice(0, 6),
        contenteditable: el.getAttribute('contenteditable'), designMode: el.ownerDocument.designMode, dentroDeIframes: cad,
        estrutura: isTextControl(el) ? {linhas: String(el.value).split('\n').length} : {p: conta('p'), br: conta('br'), div: conta('div'), span: conta('span'), table: conta('table')}};
    },
    async insert(text, mode, formato){
      try {
        hook(document);
        text = String(text).replace(/\r\n?/g, '\n');
        const c = pendente && pendente.el.isConnected ? pendente : escolher();
        pendente = null;
        if (!c) return {ok: false, motivo: 'sem-campo'};
        const el = c.el, via = c.via;
        // campo nunca clicado: o cursor "natural" é o início; inserir no fim é mais seguro
        if (via === 'maior' && isTextControl(el) && mode !== 'substituir' && document.activeElement !== el){ try { el.setSelectionRange(el.value.length, el.value.length); } catch (e){} }
        const r = isTextControl(el) ? insertTextControl(el, text, mode) : await insertEditable(el, text, mode, via, formato);
          if (r.ok){ last = {el, ts: Date.now(), range: null}; saveRange(el.ownerDocument); }
        return Object.assign({campo: kind(el), via}, r.ok ? {} : {motivo: 'falhou'}, r);
      } catch (e){ return {ok: false, motivo: 'erro', erro: String(e && e.message || e)}; }
    },
  };
})();
