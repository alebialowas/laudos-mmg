// Laudos → RIS — script de conteúdo no Laudos MMG.
// Anuncia a extensão para a página e repassa ao background o pedido {type:'LAUDOS_ENVIAR_RIS', texto}.
(() => {
  'use strict';
  if (window.__laudosRisPonte) return;
  window.__laudosRisPonte = true;
  const ORIGEM = location.origin;
  const anunciar = () => {
    try { document.documentElement.dataset.laudosRis = '1'; } catch (e){}
    window.postMessage({type: 'LAUDOS_RIS_PRESENTE', versao: 1}, ORIGEM);
  };
  anunciar();
  document.addEventListener('DOMContentLoaded', anunciar);
  window.addEventListener('load', anunciar);

  window.addEventListener('message', ev => {
    if (ev.source !== window || ev.origin !== ORIGEM) return;
    const d = ev.data;
    if (!d || typeof d !== 'object' || d.type !== 'LAUDOS_ENVIAR_RIS') return;
    const id = d.id;
    if (typeof d.texto !== 'string' || !d.texto.trim()){
      window.postMessage({type: 'LAUDOS_RIS_RESULTADO', id, ok: false, status: 'vazio', msg: 'Nada para enviar'}, ORIGEM);
      return;
    }
    let respondeu = false;
    const responder = r => { if (respondeu) return; respondeu = true; window.postMessage(Object.assign({type: 'LAUDOS_RIS_RESULTADO', id}, r), ORIGEM); };
    try {
      chrome.runtime.sendMessage({type: 'ENVIAR', texto: d.texto.slice(0, 200000)}, r => {
        if (chrome.runtime.lastError || !r) responder({ok: false, status: 'erro', msg: 'Extensão Laudos → RIS não respondeu — recarregue a página (texto copiado)'});
        else responder(r);
      });
    } catch (e){
      responder({ok: false, status: 'erro', msg: 'Extensão Laudos → RIS foi atualizada — recarregue a página (texto copiado)'});
    }
  });

  // atalho global (chrome.commands): o background pede e a página envia o mesmo texto do botão
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (m && m.type === 'PEDIR_ENVIO'){ window.postMessage({type: 'LAUDOS_RIS_PEDIR'}, ORIGEM); reply({ok: true}); }
  });
})();
