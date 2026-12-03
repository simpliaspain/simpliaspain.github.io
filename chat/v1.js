/*! Chat de SimpliaSpain v1 · https://www.simpliaspain.com
 * Uso: <script src="https://www.simpliaspain.com/chat/v1.js" data-clave="wc_…" async></script>
 * Sin cookies: la conversación se guarda solo en esta pestaña (sessionStorage) y se borra al cerrarla.
 * Si está puesto Cloudflare Turnstile, el primer mensaje lleva un token que da nuestra página
 * /chat/verificar/ en un marco invisible (SQL 294).
 * Fuente: entregas/2026-12-02-chat-web/chat/v1.js (repositorio de contexto de SimpliaSpain).
 */
(function () {
  'use strict';
  if (window.__simpliaChat) return;
  window.__simpliaChat = true;

  var SUPA = 'https://gwibsjohvfxasslcrxuq.supabase.co/rest/v1/rpc/mt_chat_web_config';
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

  function pintar(cfg) {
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
      '<form class="pie"><textarea rows="1" maxlength="' + MAX + '" placeholder="Escribe tu pregunta" aria-label="Tu mensaje"></textarea>' +
      '<button class="enviar" type="submit" aria-label="Enviar" disabled>' + icoEnviar + '</button></form>' +
      '<div class="marca" hidden></div></div>';

    var $ = function (s) { return raiz.querySelector(s); };
    var boton = $('.boton'), caja = $('.caja'), lista = $('.lista'), area = $('textarea'), enviar = $('.enviar'), form = $('form');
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
    caja.setAttribute('aria-label', 'Chat de ' + titulo);
    var av = $('.av');
    if (/^https:\/\//.test(cfg.logo || '')) {
      var img = document.createElement('img'); img.className = 'logo'; img.alt = ''; img.src = cfg.logo; av.replaceWith(img);
    } else { av.className = 'ini'; av.textContent = titulo.charAt(0).toUpperCase(); }

    // Texto con enlaces: solo http(s), sin HTML.
    function burbuja(rol, texto) {
      var d = document.createElement('div');
      d.className = 'm ' + (rol === 'v' ? 'v' : 'a');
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
    }

    // Aviso de IA (art. 50 del Reglamento de IA, 03/12/2026): fijo, encima de la bienvenida, en cada
    // conversación (el chat no recuerda a nadie entre pestañas, así que siempre es la primera vez).
    // El centro no lo puede quitar; la bienvenida sí la cambia.
    (function () {
      var en = /^en\b/i.test(document.documentElement.lang || '') && !/^es\b/i.test(navigator.language || '');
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
    est.mensajes.forEach(function (m) { burbuja(m.r, m.t); });

    var ocupado = false;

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
      pedir(texto);
    }
    function pedir(texto, reintento) {
      ocupado = true; enviar.disabled = true;
      var punto = document.createElement('div'); punto.className = 'escribe'; punto.innerHTML = '<i></i><i></i><i></i>';
      punto.setAttribute('aria-label', 'Escribiendo'); lista.appendChild(punto); lista.scrollTop = lista.scrollHeight;
      conToken(function (token) {
        var ctl = window.AbortController ? new AbortController() : null;
        var reloj = setTimeout(function () { if (ctl) ctl.abort(); }, 60000);
        var cuerpo = { clave: clave, sesion: est.sesion, texto: texto, pagina: location.origin + location.pathname };
        if (token) cuerpo.token = token;
        fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, signal: ctl ? ctl.signal : undefined,
          body: JSON.stringify(cuerpo) })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (d && d.ok && d.texto) { est.verificada = true; burbuja('a', d.texto); est.mensajes.push({ r: 'a', t: d.texto }); persistir(); }
            else if (d && d.rechazo === 'verificar' && !reintento) { est.verificada = false; return 'otra vez'; }
            else if (d && d.rechazo === 'verificar') aviso('No he podido comprobar la conexión. Recarga la página y vuelve a intentarlo.');
            else if (d && d.rechazo === 'ritmo') aviso('Vas muy rápido. Espera unos segundos.', function () { pedir(texto); });
            else aviso('El chat no está disponible ahora mismo.');
          })
          .catch(function () { aviso('No he podido enviar el mensaje.', function () { pedir(texto); }); })
          .then(function (otra) {
            clearTimeout(reloj); punto.remove(); ocupado = false; ajustar();
            if (otra === 'otra vez') pedir(texto, true);   // un segundo intento con un token nuevo
          });
      });
    }

    // En el móvil el chat ocupa toda la pantalla: al cambiar de página empieza cerrado.
    if (est.abierto && !(window.matchMedia && window.matchMedia('(max-width: 480px)').matches)) abrir(true);
  }

  function empezar() { conCfg(pintar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', empezar); else empezar();
})();
