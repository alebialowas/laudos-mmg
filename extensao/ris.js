// Laudos → RIS — script de conteúdo nas abas do RIS (roda em todas as frames).
// Lembra o último campo editável focado e, quando o background pede, insere o texto do laudo nele.
// Não guarda nada: o texto só passa por aqui no momento do envio.
(() => {
  'use strict';
  if (window.__laudosRis) return; // idempotente (pode ser injetado de novo pelo background)
  // iframe do mesmo domínio (about:blank do CKEditor/TinyMCE etc.): a frame-mãe já cuida dele via contentDocument
  let coberto = false;
  try { coberto = window !== window.top && !!window.frameElement; } catch (e){}
  if (coberto){ window.__laudosRis = {versao: 1, passivo: true, probe: () => null, insert: async () => ({ok: false, motivo: 'passivo'})}; return; }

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
  const normLines = s => String(s).replace(/\u00a0/g, ' ').replace(/\r/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  const occ = (hay, needle) => { if (!needle) return 0; let n = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1){ n++; i += needle.length; } return n; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const toHtml = t => t.split('\n').map(l => l ? esc(l) : '').join('<br>');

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

  async function insertEditable(root, text, mode, via){
    const doc = root.ownerDocument, W = doc.defaultView, sel = W.getSelection();
    try { root.focus({preventScroll: false}); } catch (e){ try { root.focus(); } catch (x){} }
    if (root === doc.body){ try { W.focus(); } catch (e){} }
    let range;
    if (mode === 'substituir'){ range = doc.createRange(); range.selectNodeContents(root); }
    else if (last && last.el === root && last.range && root.contains(last.range.startContainer)) range = last.range;
    else if (via !== 'maior' && sel && sel.rangeCount && root.contains(sel.anchorNode)) range = sel.getRangeAt(0);
    else { range = doc.createRange(); range.selectNodeContents(root); range.collapse(false); }
    const select = () => { const s = W.getSelection(); s.removeAllRanges(); s.addRange(range.cloneRange()); };
    select();
    const want = normLines(text), beforeTxt = root.innerText, beforeN = occ(normLines(beforeTxt), want);
    const good = () => { const n = normLines(root.innerText); return mode === 'substituir' ? n.includes(want) : occ(n, want) > beforeN; };
    const changed = () => root.innerText !== beforeTxt;

    // 1) colar sintético: editores ricos (CKEditor, TinyMCE, Quill, ProseMirror…) tratam o paste e chamam preventDefault
    try {
      const dt = new W.DataTransfer(); dt.setData('text/plain', text); dt.setData('text/html', toHtml(text));
      const ev = new W.ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true, composed: true});
      const tgt = (sel && sel.anchorNode && sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel && sel.anchorNode && sel.anchorNode.parentElement) || root;
      (root.contains(tgt) ? tgt : root).dispatchEvent(ev);
      if (ev.defaultPrevented){
        for (let i = 0; i < 8 && !good(); i++) await sleep(60);
        if (good()) return {ok: true, metodo: 'paste'};
        if (changed()) return {ok: true, metodo: 'paste', aviso: 'texto inserido pelo editor, confira as quebras de linha'};
        select();
      }
    } catch (e){}
    // 2) insertText nativo (Chrome converte \n em parágrafos; dispara beforeinput/input)
    let ok = false;
    try { ok = doc.execCommand('insertText', false, text); } catch (e){}
    if (ok && good()) return {ok: true, metodo: 'insertText'};
    if (ok && changed()){ await sleep(80); if (good()) return {ok: true, metodo: 'insertText'}; return {ok: true, metodo: 'insertText', aviso: 'confira as quebras de linha'}; }
    // 3) insertHTML com <br>
    select();
    try { ok = doc.execCommand('insertHTML', false, toHtml(text)); } catch (e){ ok = false; }
    if (ok && changed()) return {ok: true, metodo: 'insertHTML'};
    // 4) inserção manual via Range
    try {
      select();
      const r = W.getSelection().getRangeAt(0); r.deleteContents();
      const frag = doc.createDocumentFragment(); let lastNode = null;
      text.split('\n').forEach((l, i) => { if (i) frag.appendChild(lastNode = doc.createElement('br')); if (l) frag.appendChild(lastNode = doc.createTextNode(l)); });
      r.insertNode(frag);
      if (lastNode){ r.setStartAfter(lastNode); r.collapse(true); const s = W.getSelection(); s.removeAllRanges(); s.addRange(r); }
      fire(root, 'input', {inputType: 'insertFromPaste', data: text});
      if (changed()) return {ok: true, metodo: 'range'};
    } catch (e){}
    return {ok: false, erro: 'o editor não aceitou o texto'};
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
    versao: 1,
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
    async insert(text, mode){
      try {
        hook(document);
        text = String(text).replace(/\r\n?/g, '\n');
        const c = pendente && pendente.el.isConnected ? pendente : escolher();
        pendente = null;
        if (!c) return {ok: false, motivo: 'sem-campo'};
        const el = c.el, via = c.via;
        try { el.removeAttribute(MARCA); } catch (e){}
        // campo nunca clicado: o cursor "natural" é o início; inserir no fim é mais seguro
        if (via === 'maior' && isTextControl(el) && mode !== 'substituir' && document.activeElement !== el){ try { el.setSelectionRange(el.value.length, el.value.length); } catch (e){} }
        const r = isTextControl(el) ? insertTextControl(el, text, mode) : await insertEditable(el, text, mode, via);
          if (r.ok){ last = {el, ts: Date.now(), range: null}; saveRange(el.ownerDocument); }
        return Object.assign({campo: kind(el), via}, r, r.ok ? {} : {motivo: 'falhou'});
      } catch (e){ return {ok: false, motivo: 'erro', erro: String(e && e.message || e)}; }
    },
  };
})();
