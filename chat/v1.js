/*! Chat de SimpliaSpain v1 · https://www.simpliaspain.com
 * Uso: <script src="https://www.simpliaspain.com/chat/v1.js" data-clave="wc_…" async></script>
 * Sin cookies: la conversación se guarda solo en esta pestaña (sessionStorage) y se borra al cerrarla.
 * Si está puesto Cloudflare Turnstile, el primer mensaje lleva un token que da nuestra página
 * /chat/verificar/ en un marco invisible (SQL 294).
 * Si la conversación la toma una persona del equipo desde el panel (SQL 629), sus mensajes llegan preguntando cada 5 s.
 * Si se va antes de que le contesten y ha dejado su correo, le llega ahí con un enlace que abre la conversación (SQL 632).
 * Fuente: este archivo (public/chat/v1.js del repositorio websimpliaspain).
 */
(function () {
  'use strict';
  if (window.__simpliaChat) return;
  window.__simpliaChat = true;

  var SUPA = 'https://gwibsjohvfxasslcrxuq.supabase.co/rest/v1/rpc/mt_chat_web_config';
  var NUEVOS = SUPA.replace('mt_chat_web_config', 'mt_chat_web_nuevos');   // ¿ha escrito el equipo? (SQL 629)
  var CORREO = SUPA.replace('mt_chat_web_config', 'mt_chat_web_correo');   // dónde avisarle si se va (SQL 632)
  var VOLVER = SUPA.replace('mt_chat_web_config', 'mt_chat_web_volver');   // el enlace de ese correo
  var LLAVE = 'sb_publishable_FAdZnCbOMYQTDJY-5ysSBg_FryJ_Z81'; // pública por diseño
  var API = 'https://simpliaspain-n8n.mruvi8.easypanel.host/webhook/mt/chat-web';
  var MAX = 1000;

  var yo = document.currentScript || document.querySelector('script[data-clave][src*="/chat/v1"]');
  var clave = yo && yo.getAttribute('data-clave');
  if (!clave || !/^wc_[0-9a-f]{24}$/.test(clave)) return;
  // La página de verificación (Turnstile) se sirve desde el mismo sitio que este script.
  var BASE = 'https://www.simpliaspain.com';
  try { BASE = new URL(yo.src, location.href).origin; } catch (e) { /* navegador viejo: la de siempre */ }

  // ---- memoria de la pestaña (sin cookies) ----
  var K = 'simplia_chat_' + clave;
  function leer(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function guardar(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado */ } }
  var est = leer(K) || {};
  if (!est.sesion) {
    var a = new Uint8Array(18);
    (window.crypto || window.msCrypto).getRandomValues(a);
    est.sesion = 'w' + Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  est.mensajes = Array.isArray(est.mensajes) ? est.mensajes.slice(-60) : [];
  function persistir() { guardar(K, est); }
  if (est.leido == null) est.leido = est.ultimo || 0;   // hasta qué mensaje del equipo ha leído (con el chat abierto y a la vista)

  // El enlace del correo: …#simplia-chat-<llave>. Se quita de la barra en cuanto se lee.
  var vuelve = (/^#simplia-chat-([0-9a-f]{64})$/.exec(location.hash) || [])[1] || '';
  if (vuelve) try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { /* se queda en la barra */ }

  // ---- configuración (desde Supabase; solo contesta en los dominios del cliente) ----
  function conCfg(cb) {
    var c = leer(K + '_cfg');
    if (c && c.t > Date.now() - 600000) return cb(c.v);
    fetch(SUPA, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: LLAVE }, body: JSON.stringify({ p_clave: clave }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { if (v && v.ok) { guardar(K + '_cfg', { t: Date.now(), v: v }); cb(v); } })
      .catch(function () {});
  }

  function claro(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    var l = function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
    return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b) > 0.45;
  }

  function rpc(url, datos, ms) {
    var ctl = window.AbortController ? new AbortController() : null, reloj = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 12000);
    return fetch(url, { method: 'POST', signal: ctl ? ctl.signal : undefined, headers: { 'Content-Type': 'application/json', apikey: LLAVE }, body: JSON.stringify(datos) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { clearTimeout(reloj); return d; }, function (e) { clearTimeout(reloj); throw e; });
  }

  // Trae la conversación del enlace antes de pintar el chat. cb('si' | 'caducado' | 'fallo')
  function volver(cb, otra) {
    rpc(VOLVER, { p_clave: clave, p_llave: vuelve }).then(function (d) {
      if (!d || !d.ok) return 'caducado';
      est = { sesion: d.sesion, ultimo: d.ultimo || 0, leido: d.ultimo || 0, equipo: d.tomada === true, correo: d.correo || '', verificada: true,
        mensajes: (Array.isArray(d.mensajes) ? d.mensajes : []).map(function (m) { return { r: m.rol === 'visitante' ? 'v' : m.rol === 'equipo' ? 'e' : 'a', t: m.texto }; }) };
      persistir();
      return 'si';
    }).catch(function () { return otra ? 'fallo' : ''; }).then(function (r) { if (r) cb(r); else setTimeout(function () { volver(cb, true); }, 1500); });
  }

  function pintar(cfg, vuelta) {
    var color = /^#[0-9a-fA-F]{6}$/.test(cfg.color) ? cfg.color : '#0080FF';
    var tinta = claro(color) ? '#0A0E1A' : '#FFFFFF';
    var titulo = String(cfg.titulo || 'Chat').slice(0, 60);

    var host = document.createElement('div');
    host.setAttribute('data-simplia-chat', '');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483000;bottom:0;right:0;width:0;height:0;';
    document.body.appendChild(host);
    if (!host.attachShadow) { host.parentNode.removeChild(host); return; }   // sin Shadow DOM, sin chat
    var raiz = host.attachShadow({ mode: 'open' });

    var css = ':host{all:initial}*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}' +
      '.boton{position:fixed;right:20px;bottom:20px;width:58px;height:58px;border-radius:50%;border:0;cursor:pointer;background:' + color + ';color:' + tinta +
      ';box-shadow:0 6px 20px rgba(10,14,26,.25);display:flex;align-items:center;justify-content:center;transition:transform .15s ease}' +
      '.boton:hover{transform:scale(1.05)}.boton:focus-visible,.cerrar:focus-visible,.enviar:focus-visible{outline:3px solid ' + color + ';outline-offset:3px}' +
      '.boton svg{width:28px;height:28px}' +
      '.caja{position:fixed;right:20px;bottom:90px;width:370px;height:min(580px,calc(100vh - 110px));background:#fff;color:#0A0E1A;border-radius:16px;' +
      'box-shadow:0 12px 40px rgba(10,14,26,.22);display:none;flex-direction:column;overflow:hidden;font-size:15px;line-height:1.45}' +
      '.caja.abierta{display:flex;animation:entra .18s ease-out}@keyframes entra{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
      '.cab{background:' + color + ';color:' + tinta + ';padding:14px 14px 14px 16px;display:flex;align-items:center;gap:10px;flex:none}' +
      '.logo{width:34px;height:34px;border-radius:50%;background:#fff;object-fit:contain;flex:none}' +
      '.ini{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;font-weight:700;flex:none}' +
      '.nom{font-weight:700;font-size:15px;line-height:1.2}.sub{font-size:12px;opacity:.85}.tit{flex:1;min-width:0}.tit div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.cerrar{background:transparent;border:0;color:inherit;cursor:pointer;width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center}' +
      '.cerrar:hover{background:rgba(0,0,0,.08)}' +
      '.lista{flex:1;overflow-y:auto;padding:16px 14px;display:flex;flex-direction:column;gap:8px;background:#F6F7F9;overscroll-behavior:contain}' +
      '.m{max-width:85%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word;overflow-wrap:anywhere}' +
      '.v{align-self:flex-end;background:' + color + ';color:' + tinta + ';border-bottom-right-radius:4px}' +
      '.a{align-self:flex-start;background:#fff;color:#0A0E1A;border:1px solid #E4E6EA;border-bottom-left-radius:4px}' +
      '.e{align-self:flex-start;background:#0A0E1A;color:#fff;border-bottom-left-radius:4px}.e a{color:inherit}.e .quien{display:block;font-size:12px;font-weight:700;margin-bottom:2px}' +
      '.boton.nuevo::after{content:"";position:absolute;top:2px;right:2px;width:14px;height:14px;border-radius:50%;background:#0A0E1A;border:2px solid #fff}' +
      '.a a{color:inherit;text-decoration:underline}.v a{color:inherit}' +
      '.aviso{align-self:center;font-size:13px;color:#6B7080;text-align:center}.aviso button{font:inherit;color:#0A0E1A;text-decoration:underline;background:none;border:0;cursor:pointer}' +
      '.sug{display:flex;flex-wrap:wrap;gap:6px;align-self:flex-start;max-width:92%}.sug button{font:inherit;font-size:13.5px;color:' + (claro(color) ? '#0A0E1A' : color) + ';background:#fff;border:1px solid ' + color + ';border-radius:999px;padding:6px 12px;cursor:pointer;text-align:left}.sug button:hover{background:#F0F4FA}.sug button:focus-visible{outline:3px solid ' + color + ';outline-offset:2px}' +
      '.escribe{align-self:flex-start;display:flex;gap:4px;padding:12px;background:#fff;border:1px solid #E4E6EA;border-radius:14px}' +
      '.escribe i{width:7px;height:7px;border-radius:50%;background:#9AA0AE;animation:p 1s infinite}.escribe i:nth-child(2){animation-delay:.15s}.escribe i:nth-child(3){animation-delay:.3s}' +
      '@keyframes p{0%,60%,100%{opacity:.3}30%{opacity:1}}' +
      '.pie{border-top:1px solid #E4E6EA;padding:10px;display:flex;gap:8px;align-items:flex-end;background:#fff;flex:none}' +
      'textarea{flex:1;resize:none;border:1px solid #D5D8DE;border-radius:12px;padding:9px 12px;font-size:16px;line-height:1.35;max-height:110px;min-height:40px;color:#0A0E1A;background:#fff;outline:none}' +
      'textarea:focus{border-color:' + color + '}' +
      '.enviar{width:40px;height:40px;border-radius:50%;border:0;background:' + color + ';color:' + tinta + ';cursor:pointer;display:flex;align-items:center;justify-content:center;flex:none}' +
      '.enviar:disabled{opacity:.45;cursor:default}' +
      '.marca{text-align:center;font-size:11.5px;color:#6B7080;padding:0 0 8px;background:#fff;flex:none}.marca a{color:#6B7080;text-decoration:none}.marca a:hover{text-decoration:underline}.marca span{margin:0 6px}' +
      '.marca button{font:inherit;color:inherit;background:none;border:0;margin:0;padding:6px 2px;cursor:pointer}.marca button:hover{text-decoration:underline}.marca button[aria-disabled=true]{cursor:default;text-decoration:none}.marca button:focus-visible{outline:2px solid #0A0E1A;outline-offset:1px;border-radius:4px}' +
      '.avis{border-top:1px solid #E4E6EA;padding:8px 12px;background:#fff;flex:none;font-size:13px;color:#4A5060}.avis[hidden],.avis [hidden]{display:none!important}' +
      '.avis label{display:block;margin-bottom:6px}.avis .fila{display:flex;gap:8px}.avis input{flex:1;min-width:0;border:1px solid #D5D8DE;border-radius:10px;padding:7px 10px;font-size:16px;color:#0A0E1A;background:#fff;outline:none}' +
      '.avis input:focus{border-color:' + color + '}.avis input[aria-invalid=true]{border-color:#B3261E}.avis .mal{margin-top:6px;color:#B3261E}' +
      '.avis button{font:inherit;font-weight:600;color:#0A0E1A;background:#fff;border:1px solid #D5D8DE;border-radius:10px;padding:7px 12px;cursor:pointer;flex:none}.avis button:hover{background:#F6F7F9}.avis button:disabled{opacity:.5;cursor:default}' +
      '.avis .dicho{display:flex;gap:8px;align-items:center;justify-content:space-between}.avis .dicho span{min-width:0;overflow-wrap:anywhere}.avis .dicho button{border:0;padding:4px 2px;font-weight:400;text-decoration:underline;background:none}' +
      '.avis button:focus-visible{outline:2px solid #0A0E1A;outline-offset:1px}' +
      '@media (max-width:480px){.caja{right:0;bottom:0;width:100vw;height:100vh;height:100dvh;border-radius:0}.boton{right:16px;bottom:16px}}' +
      '@media (prefers-reduced-motion:reduce){.caja.abierta,.escribe i{animation:none}.boton{transition:none}}';

    var icoChat = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
    var icoX = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    var icoEnviar = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

    raiz.innerHTML = '<style>' + css + '</style>' +
      '<button class="boton" type="button" aria-label="Abrir el chat" aria-expanded="false">' + icoChat + '</button>' +
      '<div class="caja" role="dialog" aria-label="Chat"><div class="cab"><span class="av"></span><div class="tit"><div class="nom"></div><div class="sub">Asistente con IA</div></div>' +
      '<button class="cerrar" type="button" aria-label="Cerrar el chat">' + icoX + '</button></div>' +
      '<div class="lista" aria-live="polite"></div>' +
      '<form class="avis" novalidate hidden><div class="pon"><label for="simplia-correo"></label><div class="fila"><input id="simplia-correo" type="email" inputmode="email" autocomplete="email" maxlength="200" aria-describedby="simplia-mal">' +
      '<button type="submit"></button></div><div class="mal" id="simplia-mal" role="alert"></div></div><div class="dicho" hidden><span role="status"></span><button type="button"></button></div></form>' +
      '<form class="pie"><textarea rows="1" maxlength="' + MAX + '" placeholder="Escribe tu pregunta" aria-label="Tu mensaje"></textarea>' +
      '<button class="enviar" type="submit" aria-label="Enviar" disabled>' + icoEnviar + '</button></form>' +
      '<div class="marca" hidden></div></div>';

    var $ = function (s) { return raiz.querySelector(s); };
    var boton = $('.boton'), caja = $('.caja'), lista = $('.lista'), area = $('textarea'), enviar = $('.enviar'), form = $('.pie');
    $('.nom').textContent = titulo;

    // Pie: la política de privacidad del cliente (si la ha dado) y, en Gratis, la marca.
    var pie = $('.marca'), enlaces = [];
    var priv = String(cfg.privacidad || '');
    if (/^https:\/\/[^\s"'<>]+$/.test(priv)) enlaces.push(['Privacidad', priv]);
    if (cfg.marca) enlaces.push(['Funciona con SimpliaSpain', 'https://www.simpliaspain.com/?utm_source=chat_web&utm_medium=referral']);
    enlaces.forEach(function (e, i) {
      if (i) { var sep = document.createElement('span'); sep.textContent = '·'; sep.setAttribute('aria-hidden', 'true'); pie.appendChild(sep); }
      var a = document.createElement('a'); a.href = e[1]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = e[0]; pie.appendChild(a);
    });
    if (enlaces.length) pie.hidden = false;
    // «Hablar con una persona» (SQL 630 y 631): va delante, igual de discreto. Lo enseña pintaPide().
    var pide = document.createElement('button'), sepPide = document.createElement('span');
    pide.type = 'button'; pide.hidden = sepPide.hidden = true; sepPide.textContent = '·'; sepPide.setAttribute('aria-hidden', 'true');
    pie.insertBefore(sepPide, pie.firstChild); pie.insertBefore(pide, sepPide);
    caja.setAttribute('aria-label', 'Chat de ' + titulo);
    var av = $('.av');
    if (/^https:\/\//.test(cfg.logo || '')) {
      var img = document.createElement('img'); img.className = 'logo'; img.alt = ''; img.src = cfg.logo; av.replaceWith(img);
    } else { av.className = 'ini'; av.textContent = titulo.charAt(0).toUpperCase(); }

    var en = /^en\b/i.test(document.documentElement.lang || '') && !/^es\b/i.test(navigator.language || '');
    // Texto con enlaces: solo http(s), sin HTML. Rol: v = visitante, a = asistente, e = una persona del equipo.
    function burbuja(rol, texto) {
      var d = document.createElement('div');
      d.className = 'm ' + (rol === 'v' || rol === 'e' ? rol : 'a');
      if (rol === 'e') { var q = document.createElement('span'); q.className = 'quien'; q.textContent = en ? titulo + ' team' : 'Equipo de ' + titulo; d.appendChild(q); }
      String(texto).split(/(https?:\/\/[^\s<>"']+)/g).forEach(function (t, i) {
        if (i % 2) {
          var limpio = t.replace(/[.,;:!?)]+$/, ''), resto = t.slice(limpio.length);
          var a = document.createElement('a'); a.href = limpio; a.textContent = limpio; a.target = '_blank'; a.rel = 'noopener nofollow';
          d.appendChild(a); if (resto) d.appendChild(document.createTextNode(resto));
        } else if (t) d.appendChild(document.createTextNode(t));
      });
      lista.appendChild(d);
      lista.scrollTop = lista.scrollHeight;
      return d;
    }
    function aviso(texto, reintentar) {
      var d = document.createElement('div'); d.className = 'aviso'; d.textContent = texto + ' ';
      if (reintentar) { var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Reintentar'; b.onclick = function () { d.remove(); reintentar(); }; d.appendChild(b); }
      lista.appendChild(d); lista.scrollTop = lista.scrollHeight;
      return d;
    }

    // Aviso de IA (art. 50 del Reglamento de IA, 03/12/2026): fijo, encima de la bienvenida, en cada
    // conversación (el chat no recuerda a nadie entre pestañas, así que siempre es la primera vez).
    // El centro no lo puede quitar; la bienvenida sí la cambia.
    (function () {
      var d = document.createElement('div'); d.className = 'aviso';
      d.textContent = (en ? 'You are chatting with an AI assistant from ' + titulo + '. It can make mistakes: please confirm anything important with the team.'
                          : 'Hablas con un asistente de inteligencia artificial de ' + titulo + '. Puede equivocarse: confirma con el equipo lo importante.') + ' ';
      if (/^https:\/\/[^\s"'<>]+$/.test(priv)) {
        var a = document.createElement('a'); a.href = priv; a.target = '_blank'; a.rel = 'noopener'; a.textContent = en ? 'Privacy' : 'Privacidad';
        a.style.color = '#0A0E1A'; d.appendChild(a);
      }
      lista.appendChild(d);
    })();
    burbuja('a', String(cfg.bienvenida || 'Hola, ¿en qué te puedo ayudar?'));
    est.mensajes.forEach(function (m) { if (m.r === 'n') aviso(m.t); else burbuja(m.r, m.t); });

    var ocupado = false;
    var eq = { puede: cfg.equipo === true, reloj: 0, ultima: Date.now(), pidiendo: false, intentos: 0, fallos: 0, estaba: false, avisa: null };   // avisa: el servidor sabe avisar por correo (SQL 632)

    // Preguntas sugeridas (las pone el cliente en su panel, hasta 4): solo antes de la primera pregunta.
    var sugs = Array.isArray(cfg.sugeridas) ? cfg.sugeridas.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 4) : [];
    var cajaSug = null;
    if (sugs.length && !est.mensajes.length) {
      cajaSug = document.createElement('div'); cajaSug.className = 'sug';
      sugs.forEach(function (x) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = x.trim().slice(0, 80);
        b.addEventListener('click', function () { if (ocupado) return; area.value = b.textContent; mandar(); });
        cajaSug.appendChild(b);
      });
      lista.appendChild(cajaSug);
    }

    // ---- Cloudflare Turnstile (si está puesto): marco invisible con nuestra página de verificación ----
    var ts = /^[0-9A-Za-z_-]{10,100}$/.test(cfg.turnstile || '') ? cfg.turnstile : '';
    var ver = { marco: null, token: '', esperan: [] };
    function verificarYa() {
      if (!ts || ver.marco || est.verificada) return;
      var f = document.createElement('iframe');
      f.src = BASE + '/chat/verificar/#k=' + encodeURIComponent(ts);
      f.title = 'Verificación'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
      f.setAttribute('referrerpolicy', 'origin');   // la página de verificación tiene que saber en qué web está
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
      raiz.appendChild(f); ver.marco = f;
    }
    function avisarEsperan() { var l = ver.esperan; ver.esperan = []; l.forEach(function (f) { f(); }); }
    window.addEventListener('message', function (e) {
      if (!ver.marco || e.source !== ver.marco.contentWindow || e.origin !== BASE || !e.data || typeof e.data !== 'object') return;
      if (typeof e.data.simpliaToken === 'string' && e.data.simpliaToken) { ver.token = e.data.simpliaToken; avisarEsperan(); }
      else if (e.data.simpliaCaduco) ver.token = '';
      else if (e.data.simpliaFallo) avisarEsperan();
    });
    // Da el token, o '' si no hay o tarda más de 8 s (entonces decide el servidor). Cada token vale una vez:
    // después de usarlo se pide otro, por si hay que reintentar.
    function conToken(cb) {
      if (!ts || est.verificada) return cb('');
      verificarYa();
      var hecho = false;
      function dar() {
        if (hecho) return;
        hecho = true;
        var t = ver.token; ver.token = '';
        if (t && ver.marco && ver.marco.contentWindow) ver.marco.contentWindow.postMessage({ simpliaOtro: true }, BASE);
        cb(t);
      }
      if (ver.token) return dar();
      ver.esperan.push(dar); setTimeout(dar, 8000);
    }

    function abrir(si) {
      caja.classList.toggle('abierta', si);
      boton.setAttribute('aria-expanded', String(si));
      boton.setAttribute('aria-label', si ? 'Cerrar el chat' : 'Abrir el chat');
      if (window.innerWidth <= 480) boton.style.display = si ? 'none' : '';
      est.abierto = si; persistir();
      if (si) { boton.classList.remove('nuevo'); eq.ultima = Date.now(); leido(); }
      escuchar(500);
      if (si) { verificarYa(); lista.scrollTop = lista.scrollHeight; setTimeout(function () { area.focus(); }, 50); } else boton.focus();
    }
    boton.addEventListener('click', function () { abrir(!caja.classList.contains('abierta')); });
    $('.cerrar').addEventListener('click', function () { abrir(false); });
    caja.addEventListener('keydown', function (e) { if (e.key === 'Escape') abrir(false); });
    function ajustar() {
      area.style.height = 'auto';
      var h = area.scrollHeight + 2;   // + el borde: sin él sale una barra de desplazamiento
      area.style.height = Math.min(h, 110) + 'px';
      area.style.overflowY = h > 110 ? 'auto' : 'hidden';
      enviar.disabled = ocupado || !area.value.trim();
    }
    area.addEventListener('input', ajustar);
    area.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : mandar(); } });
    form.addEventListener('submit', function (e) { e.preventDefault(); mandar(); });

    function mandar() {
      var texto = area.value.trim().slice(0, MAX);
      if (!texto || ocupado) return;
      area.value = ''; ajustar();
      if (cajaSug) { cajaSug.remove(); cajaSug = null; }
      burbuja('v', texto);
      est.mensajes.push({ r: 'v', t: texto }); persistir();
      eq.ultima = Date.now(); eq.intentos = 0;
      pedir(texto);
      pintaPide();
    }
    // seguir: el asistente ha vuelto y contesta lo que el visitante preguntó mientras le atendía el equipo.
    // persona: ha pulsado «Hablar con una persona» (sin IA; puede ser lo primero que hace).
    function pedir(texto, reintento, seguir, persona) {
      ocupado = true; enviar.disabled = true;
      var punto = document.createElement('div'); punto.className = 'escribe'; punto.innerHTML = '<i></i><i></i><i></i>';
      punto.setAttribute('aria-label', 'Escribiendo');
      if (!est.equipo && !persona) { lista.appendChild(punto); lista.scrollTop = lista.scrollHeight; }   // con una persona no se sabe si está escribiendo
      conToken(function (token) {
        var ctl = window.AbortController ? new AbortController() : null;
        var reloj = setTimeout(function () { if (ctl) ctl.abort(); }, persona ? 20000 : 60000);
        var cuerpo = { clave: clave, sesion: est.sesion, texto: texto, pagina: location.origin + location.pathname };
        if (token) cuerpo.token = token;
        if (seguir) cuerpo.seguir = true;
        if (persona) cuerpo.persona = true;
        fetch(API, { method: 'POST', keepalive: persona === true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, signal: ctl ? ctl.signal : undefined,
          body: JSON.stringify(cuerpo) })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (d && d.ok && d.avisado) avisado();
            else if (d && d.ok && d.humano) { if (d.tomada) atiende(true); }   // lo ha recibido el equipo
            else if (d && d.ok && d.texto) { est.verificada = true; burbuja('a', d.texto); est.mensajes.push({ r: 'a', t: d.texto }); persistir(); }
            else if (seguir) noSigue();
            else if (d && d.rechazo === 'verificar' && !reintento) { est.verificada = false; return 'otra vez'; }
            else if (d && d.rechazo === 'verificar') aviso('No he podido comprobar la conexión. ' + (typeof d.contacto === 'string' && d.contacto ? d.contacto : 'Recarga la página o usa los datos de contacto de esta web.'));
            else if (persona && d && d.rechazo === 'persona_no') { eq.puede = false; atiende(false); aviso(en ? 'This is not available right now.' : 'Ahora mismo no se puede pedir.'); }
            else if (persona) sinAviso();
            else if (d && d.rechazo === 'ritmo') aviso('Vas muy rápido. Espera unos segundos.', function () { pedir(texto); });
            else aviso('El chat no está disponible ahora mismo.');
          })
          .catch(function () { if (seguir) return noSigue(); if (persona) return sinAviso(); aviso('No he podido enviar el mensaje.', function () { pedir(texto); }); })
          .then(function (otra) {
            clearTimeout(reloj); punto.remove(); ocupado = false; ajustar();
            if (persona && otra !== 'otra vez') { pidiendo = false; if (!saliendo) { est.pidePend = false; persistir(); } }
            pintaPide();
            if (otra === 'otra vez') return pedir(texto, true, false, persona);   // un segundo intento con un token nuevo
            eq.ultima = Date.now(); escuchar(1000);
            if (pidiendo) mandaPersona();   // lo pulsó mientras contestaba el asistente
          });
      });
    }

    // ---- El equipo puede tomar el control desde su panel (SQL 629) ----
    // Solo si el servidor lo permite (cfg.equipo) y con una conversación empezada: cada 5 s con el chat abierto o si
    // le atiende una persona; cada 15 s si lo ha minimizado o mira otra pestaña. Tras 10 minutos sin usarlo deja de
    // preguntar, y lo dice (para que nadie le escriba), hasta que se vuelva a usar.
    function empezada() { return est.mensajes.some(function (m) { return m.r === 'v'; }); }
    function toca() {
      return eq.puede && empezada() && (est.equipo || Date.now() - eq.ultima < 600000);
    }
    function escuchar(ms) {
      clearTimeout(eq.reloj);
      if (!toca()) { if (eq.estaba && eq.puede) meVoy(); eq.estaba = false; return; }
      eq.estaba = true;
      var cada = est.equipo || (caja.classList.contains('abierta') && !document.hidden) ? 5000 : 15000;
      if (eq.fallos) ms = Math.min(60000, cada * Math.pow(2, eq.fallos - 1));   // si no contesta, cada vez más despacio
      eq.reloj = setTimeout(preguntar, ms || cada);
    }
    function meVoy() { try { llamar(true).catch(function () {}); } catch (e) { /* navegador viejo */ } }
    // Leído es tenerlo delante: con el chat cerrado o la pestaña detrás solo ha llegado, y le irá por correo.
    function leido() {
      if (!caja.classList.contains('abierta') || document.hidden || !((est.ultimo || 0) > est.leido)) return;
      est.leido = est.ultimo; persistir();
    }
    function nota(t) { aviso(t); est.mensajes.push({ r: 'n', t: t }); persistir(); }
    function rotulo() { $('.sub').textContent = est.equipo ? (en ? 'You are talking to the team' : 'Te atiende el equipo') : 'Asistente con IA'; pintaPide(); pintaCorreo(); }
    function atiende(si) {
      if (Boolean(est.equipo) === si) return;
      est.equipo = si; if (si) { est.pide = 0; est.pidePend = false; } else est.pidio = false; persistir(); rotulo();
      nota(si ? (en ? 'You are now talking to a person from the team.' : 'Ahora te atiende una persona del equipo.')
              : (en ? 'The AI assistant is back.' : 'Vuelve a atenderte el asistente con IA.'));
    }
    // ---- Avisarle por correo si se va antes de que le contesten (SQL 632) ----
    // Solo cuando ha pedido una persona o le está atendiendo. Si ya dejó su correo hablando, se le dice cuál es.
    var avis = $('.avis'), pon = $('.avis .pon'), dicho = $('.avis .dicho'), campo = $('.avis input'), mal = $('.avis .mal'), bAvis = $('.avis .fila button'), bCambia = $('.dicho button');
    var cambiando = false;
    $('.avis label').textContent = en ? 'Leaving? We will email you when they reply.' : '¿Te vas? Te avisamos por correo cuando te contesten.';
    campo.placeholder = en ? 'Your email' : 'Tu correo'; bAvis.textContent = en ? 'Notify me' : 'Avisarme'; bCambia.textContent = en ? 'Change' : 'Cambiar';
    bCambia.setAttribute('aria-label', en ? 'Change the email' : 'Cambiar el correo');
    function pintaCorreo() {
      var abajo = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 40;
      avis.hidden = !(eq.puede && eq.avisa && (est.pidio || est.equipo));
      pon.hidden = Boolean(est.correo) && !cambiando; dicho.hidden = !pon.hidden;
      if (est.correo) $('.dicho span').textContent = (en ? 'We will email you at ' : 'Si te vas, te avisamos en ') + est.correo;
      if (abajo) lista.scrollTop = lista.scrollHeight;   // que no tape el último mensaje
    }
    function falla(t) { mal.textContent = t; campo.setAttribute('aria-invalid', String(Boolean(t))); }
    campo.addEventListener('input', function () { if (mal.textContent) falla(''); });
    bCambia.addEventListener('click', function () { cambiando = true; campo.value = est.correo || ''; falla(''); pintaCorreo(); campo.focus(); campo.select(); });
    avis.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = campo.value.trim();
      if (bAvis.disabled) return;
      if (cambiando && c.toLowerCase() === est.correo) { cambiando = false; pintaCorreo(); return area.focus(); }
      if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(c)) { falla(en ? 'Check the address.' : 'Revisa el correo, parece que le falta algo.'); return campo.focus(); }
      bAvis.disabled = true; falla(''); eq.ultima = Date.now();
      rpc(CORREO, { p_clave: clave, p_sesion: est.sesion, p_correo: c }).then(function (d) {
        if (d && d.ok) { est.correo = d.correo; cambiando = false; persistir(); pintaCorreo(); return area.focus(); }
        falla(d && d.rechazo === 'correo' ? (en ? 'Check the address.' : 'Revisa el correo, parece que le falta algo.')
          : d && d.rechazo === 'cambios' ? (en ? 'You cannot change it again.' : 'Ya no se puede cambiar más veces.')
          : (en ? 'It could not be saved. Try again.' : 'No se ha podido guardar. Inténtalo otra vez.'));
      }).catch(function () { falla(en ? 'It could not be saved. Try again.' : 'No se ha podido guardar. Inténtalo otra vez.'); })
        .then(function () { bAvis.disabled = false; });
    });
    // ---- «Hablar con una persona» (SQL 630) ----
    // Siempre a la vista: puede ser lo primero que hace el visitante. Avisa al equipo una vez cada 10 minutos; el asistente sigue contestando hasta
    // que alguien toma el control. Si en 3 minutos no ha entrado nadie, se dice y se le pide el contacto.
    var PIDE_ESPERA = 180000, PIDE_OTRA = 600000, relojPide = 0, pidiendo = false, saliendo = false, falloPide = null;
    var PIDE_TEXTO = en ? 'I want to talk to a person' : 'Quiero hablar con una persona';
    function pintaPide() {
      clearTimeout(relojPide);
      var pasado = est.pide ? Date.now() - est.pide : 0;
      if (est.pide && est.pideDicho && pasado >= PIDE_OTRA) { est.pide = 0; persistir(); }
      pide.textContent = est.pide ? (en ? 'Team notified' : 'Equipo avisado') : (en ? 'Talk to a person' : 'Hablar con una persona');
      pide.setAttribute('aria-disabled', String(Boolean(est.pide) || pidiendo));
      var foco = raiz.activeElement === pide;
      pide.hidden = !eq.puede || Boolean(est.equipo);
      if (foco && pide.hidden) area.focus();   // que el teclado no se quede en ninguna parte
      sepPide.hidden = pide.hidden || !enlaces.length;
      pie.hidden = pide.hidden && !enlaces.length;
      if (est.pide && est.pideDicho) relojPide = setTimeout(pintaPide, Math.max(1000, PIDE_OTRA - pasado));
    }
    // Solo cuando el servidor acaba de decir que nadie la lleva: si alguien ha entrado, no se dice.
    function nadieLibre() {
      if (!est.pide || est.pideDicho || est.equipo || Date.now() - est.pide < PIDE_ESPERA) return;
      est.pideDicho = true;
      nota(eq.avisa && est.correo ? (en ? 'Nobody is free right now. We will email you as soon as they reply.' : 'Ahora mismo no hay nadie libre. Te avisamos por correo en cuanto te contesten.')
        : eq.avisa ? (en ? 'Nobody is free right now. Leave your email below and we will let you know when they reply. If you prefer a call, write your phone number here.'
                         : 'Ahora mismo no hay nadie libre. Deja tu correo aquí abajo y te avisamos cuando te contesten. Si prefieres que te llamen, escribe tu teléfono.')
        : (en ? 'Nobody is free right now. If you have not already, leave your email or phone number here and we will get back to you.'
              : 'Ahora mismo no hay nadie libre. Si no lo has hecho ya, deja aquí tu correo o tu teléfono y te contactamos.'));
      pintaPide();
    }
    // Queda como un mensaje suyo y va por el mismo sitio que los demás. ya = true: el mensaje ya está puesto.
    function pedirPersona(ya) {
      if (pidiendo || est.pide || est.equipo || !eq.puede) return;
      pidiendo = true; pintaPide(); eq.ultima = Date.now();
      if (falloPide) { falloPide.remove(); falloPide = null; }
      if (cajaSug) { cajaSug.remove(); cajaSug = null; }
      var ult = est.mensajes[est.mensajes.length - 1];
      if (ya !== true && !(ult && ult.r === 'v' && ult.t === PIDE_TEXTO)) { burbuja('v', PIDE_TEXTO); est.mensajes.push({ r: 'v', t: PIDE_TEXTO }); }
      est.pidePend = true; persistir();   // si cambia de página antes de que salga, la siguiente lo manda (el servidor no lo repite)
      if (!ocupado) mandaPersona();   // si el asistente está contestando, sale al acabar
    }
    function mandaPersona() {
      if (est.equipo) { pidiendo = false; est.pidePend = false; persistir(); return pintaPide(); }   // han entrado mientras tanto
      pedir(PIDE_TEXTO, false, false, true);
    }
    function avisado() {
      est.verificada = true;
      if (est.equipo) return;   // han entrado mientras se avisaba
      est.pide = Date.now(); est.pideDicho = false; est.pidio = true;
      nota(en ? 'We have let the team know. If someone is free, they will answer you here. Meanwhile, you can keep asking.'
              : 'Hemos avisado al equipo. Si alguien está libre, te contesta aquí. Mientras, puedes seguir preguntando.');
      pintaCorreo();
    }
    function sinAviso() { falloPide = aviso(en ? 'We could not notify the team.' : 'No hemos podido avisar al equipo.', function () { pedirPersona(true); }); }
    pide.addEventListener('click', pedirPersona);
    // Como mucho 3 veces por pregunta, conteste lo que conteste (vuelve a 0 cuando el visitante escribe).
    function seguir() { if (!ocupado && eq.intentos < 3) { eq.intentos++; pedir('', false, true); } }
    function noSigue() {
      if (eq.intentos >= 3 || !eq.puede) aviso('No he podido contestar a tu último mensaje. Escríbelo otra vez, por favor.');
    }
    function llamar(fuera, senal) {
      return fetch(NUEVOS, { method: 'POST', keepalive: fuera, signal: senal, headers: { 'Content-Type': 'application/json', apikey: LLAVE },
        body: JSON.stringify({ p_clave: clave, p_sesion: est.sesion, p_desde: est.ultimo || 0, p_fuera: fuera, p_leido: est.leido }) });
    }
    function preguntar() {
      if (eq.pidiendo) return escuchar();
      eq.pidiendo = true;
      var ctl = window.AbortController ? new AbortController() : null, reloj = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
      llamar(false, ctl ? ctl.signal : undefined).then(function (r) {
        if (r.status === 404 && eq.fallos >= 2) return { ok: false };   // esa función ya no existe
        return r.ok ? r.json() : null;
      }).then(function (d) {
        if (!d) { eq.fallos++; return; }   // un fallo suelto: se vuelve a preguntar
        eq.fallos = 0;
        if (!d.ok || d.apagado) {   // ya no se puede: se deja de preguntar (y si esperaba respuesta, se la da el asistente)
          eq.puede = false; atiende(false); pintaPide();
          if (d.seguir) seguir();
          return;
        }
        eq.avisa = 'correo' in d;
        if (eq.avisa && (d.correo || '') !== (est.correo || '')) { est.correo = d.correo || ''; persistir(); }
        if (d.tomada) atiende(true);
        (Array.isArray(d.mensajes) ? d.mensajes : []).forEach(function (m) {
          if (!(m.id > (est.ultimo || 0))) return;
          est.ultimo = m.id; burbuja('e', m.texto); est.mensajes.push({ r: 'e', t: m.texto }); persistir();
          eq.ultima = Date.now();
          if (!caja.classList.contains('abierta')) { boton.classList.add('nuevo'); boton.setAttribute('aria-label', 'Abrir el chat: tienes un mensaje nuevo'); }
        });
        leido(); pintaCorreo();
        if (!d.tomada) { atiende(false); nadieLibre(); }
        if (d.seguir) seguir();
      }).catch(function () { eq.fallos++; }).then(function () { clearTimeout(reloj); eq.pidiendo = false; escuchar(); });
    }
    if (!eq.puede) est.equipo = false;
    rotulo();
    if (est.pidePend) { if (eq.puede && !est.equipo && !est.pide) pedirPersona(true); else { est.pidePend = false; persistir(); } }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { eq.ultima = Date.now(); leido(); escuchar(300); } });
    // Al irse se dice, para que el equipo no le escriba a nadie. Si solo cambia de página, la siguiente vuelve a preguntar.
    window.addEventListener('pagehide', function () { saliendo = true; clearTimeout(eq.reloj); if (eq.puede && empezada()) meVoy(); });
    window.addEventListener('pageshow', function (e) { saliendo = false; if (e.persisted) escuchar(300); });
    escuchar(500);

    // En el móvil el chat ocupa toda la pantalla: al cambiar de página empieza cerrado.
    // Si viene del correo, abierto siempre: a eso ha venido.
    if (vuelta) {
      abrir(true);
      if (vuelta === 'caducado') aviso(en ? 'That link no longer works. Write to us here.' : 'Ese enlace ya no vale. Escríbenos aquí y te atendemos.');
      if (vuelta === 'fallo') aviso(en ? 'We could not open your conversation. Open the link in the email again.' : 'No hemos podido abrir tu conversación. Vuelve a abrir el enlace del correo.');
    } else if (est.abierto && !(window.matchMedia && window.matchMedia('(max-width: 480px)').matches)) abrir(true);
  }

  function empezar() { conCfg(function (cfg) { if (vuelve) volver(function (r) { pintar(cfg, r); }); else pintar(cfg); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', empezar); else empezar();
})();
